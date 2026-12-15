import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";
const db=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:2,idle_timeout:8,connect_timeout:5});
const allowed="https://vhbernardo11.github.io";
const headers=(origin)=>({"content-type":"application/json; charset=utf-8","cache-control":"no-store","vary":"Origin","access-control-allow-methods":"GET,OPTIONS","access-control-allow-headers":"authorization,content-type",...(origin===allowed?{"access-control-allow-origin":allowed}:{})});
const reply=(data,status,origin)=>new Response(JSON.stringify(data),{status,headers:headers(origin)});
const isUuid=(s)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s||""));
Deno.serve(async req=>{
 const origin=req.headers.get("origin");
 if(origin&&origin!==allowed)return reply({error:"Origem não autorizada"},403,origin);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
 if(req.method!=="GET")return reply({error:"Método não permitido"},405,origin);
 const url=new URL(req.url),action=url.searchParams.get("api")||"list";
 if(action==="health")return reply({ok:true,service:"acs-caderno-v1",version:1},200,origin);
 const auth=req.headers.get("authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7).trim():"";
 if(token.length<24||token.length>256)return reply({error:"Acesso pessoal necessário"},401,origin);
 try{
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,"0")).join("");
 const [actor]=await db`select l.user_id from private.acs_visit_access_links l join public.acs_profiles p on p.id=l.user_id where l.token_hash=${hash} and l.active=true and p.active=true and p.role='admin' and p.microarea='01' limit 1`;
 if(!actor)return reply({error:"Acesso inválido ou revogado"},401,origin);
 if(action==="list"){
 const rows=await db`select distinct h.family_id::text family_id from public.acs_health_profile_updates h join public.acs_people p on p.id=h.person_id and p.family_id=h.family_id and p.active=true join public.acs_families f on f.id=h.family_id and f.active_roster=true where jsonb_typeof(h.responses->'caderno_acompanhamento')='object' order by 1`;
 return reply({rows},200,origin);
 }
 if(action==="detail"){
 const id=url.searchParams.get("family_id");if(!isUuid(id))return reply({error:"Família inválida"},400,origin);
 const [family]=await db`select family_code,responsible_name from public.acs_families where id=${id}::uuid and active_roster=true limit 1`;
 if(!family)return reply({error:"Família não localizada"},404,origin);
 const rows=await db`select p.full_name,p.birth_date::text birth_date,h.recorded_on::text recorded_on,h.responses->'caderno_acompanhamento'->'peso_kg' peso_kg,h.responses->'caderno_acompanhamento'->'altura_cm' altura_cm,h.responses->'caderno_acompanhamento'->>'pct_put_raw' pct_put_raw,h.responses->'caderno_acompanhamento'->>'vac_raw' vac_raw,h.responses->'caderno_acompanhamento'->>'data_status' data_status from public.acs_health_profile_updates h join public.acs_people p on p.id=h.person_id and p.family_id=h.family_id and p.active=true where h.family_id=${id}::uuid and jsonb_typeof(h.responses->'caderno_acompanhamento')='object' order by h.recorded_on desc,p.full_name,h.created_at desc limit 1000`;
 return reply({family,rows},200,origin);
 }
 return reply({error:"Rota não encontrada"},404,origin);
 }catch{ return reply({error:"Não foi possível consultar o acompanhamento"},500,origin); }
});
