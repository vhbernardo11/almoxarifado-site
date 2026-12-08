import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";
import { validateVisit, saveVisitAtomic } from "./atomic.js";
const db=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:2,idle_timeout:10});
const allowed="https://vhbernardo11.github.io";
const headers=(o:string|null)=>({"content-type":"application/json; charset=utf-8","cache-control":"no-store","vary":"Origin","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,authorization",...(o===allowed?{"access-control-allow-origin":allowed}:{})});
const reply=(data:unknown,status:number,o:string|null)=>new Response(JSON.stringify(data),{status,headers:headers(o)});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin");
 if(origin&&origin!==allowed)return reply({error:"Origem não autorizada"},403,origin);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
 if(req.method==="GET")return reply({ok:true,service:"acs-visita-v42",version:"42.4",official_esus:false},200,origin);
 if(req.method!=="POST")return reply({error:"Método não permitido"},405,origin);
 const bearer=req.headers.get("authorization")||"",token=bearer.startsWith("Bearer ")?bearer.slice(7).trim():"";
 if(token.length<24||token.length>256)return reply({error:"Acesso pessoal necessário"},401,origin);
 try{
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
  const [actor]=await db`select l.user_id from private.acs_visit_access_links l join public.acs_profiles p on p.id=l.user_id where l.token_hash=${hex} and l.active=true and p.active=true and p.role='admin' and p.microarea='01' limit 1`;
  if(!actor)return reply({error:"Acesso inválido ou revogado"},401,origin);
  const raw=await req.text();if(raw.length>2000000)return reply({error:"Registro muito grande"},413,origin);
  let b;try{b=JSON.parse(raw)}catch{return reply({error:"JSON inválido"},400,origin)}
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const part=(t:string)=>parts.find(x=>x.type===t)?.value;
  const v=validateVisit(b,[part("year"),part("month"),part("day")].join("-"));
  if(!v.ok)return reply(v,v.status||400,origin);
  const r=await db.begin(tx=>saveVisitAtomic(tx,v,String(actor.user_id),()=>crypto.randomUUID()));
  return reply(r,r.status||200,origin);
 }catch(e){console.error("ACS V42: gravação não confirmada");return reply({error:"Não foi possível confirmar a gravação. Confira o histórico antes de repetir."},500,origin)}
});
