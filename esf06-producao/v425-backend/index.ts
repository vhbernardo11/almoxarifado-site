import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";
const db=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:2,idle_timeout:10});
const allowed="https://vhbernardo11.github.io";
function validDate(v){
 const s=String(v||''); if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
 const d=new Date(s+'T00:00:00Z'); return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s:null;
}
function dateBR(v,year){
 const m=String(v||'').match(/^(\d{2})\/(\d{2})(?:\/(\d{4}))?$/);
 return m?validDate((m[3]||year)+'-'+m[2]+'-'+m[1]):null;
}
function fold(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function effective(a){
 const notes=String(a.notes||'');
 const manual=[...notes.matchAll(/\[V42\.5 DATA_EFETIVA:(\d{4}-\d{2}-\d{2})\]/g)].map(m=>validDate(m[1])).filter(Boolean);
 if(manual.length)return {date:manual.at(-1),source:'Data informada pelo ACS'};
 const blocks=[...notes.matchAll(/\[(\d{2}\/\d{2}\/\d{4})[^\]]*\]([\s\S]*?)(?=\[\d{2}\/\d{2}\/\d{4}|$)/g)];
 const claims=[];
 for(const b of blocks){
   const norm=fold(b[2]), yr=b[1].slice(-4);
   if(/data (?:e hora )?efetiv[ao]s?.{0,45}(?:nao informad|a confirmar)|baixa administrativa|completed_at refere-se a conciliacao/.test(norm))continue;
   const re=/(?:entrega antecipada realizada|realizacao antecipada|atividade efetivamente concluida|entrega concluida|entrega realizada|documento entregue|guia entregue|visita realizada|visita domiciliar ja registrada no sistema)\s*(?:em|para)\s*(\d{2}\/\d{2}(?:\/\d{4})?)/g;
   for(const m of norm.matchAll(re)){const date=dateBR(m[1],yr);if(date)claims.push(date)}
 }
 const unique=[...new Set(claims)];
 if(unique.length===1)return {date:unique[0],source:'Data explícita nas observações'};
 if(unique.length>1)return {date:null,source:'Datas conflitantes nas observações'};
 const last=blocks.at(-1);const lastText=fold(last?.[2]);
 if(/data (?:e hora )?efetiv[ao]s?.{0,45}(?:nao informad|a confirmar)|baixa administrativa|completed_at refere-se a conciliacao/.test(lastText))return {date:null,source:'Baixa administrativa; data real não informada'};
 const groupDates=(a.groups||[]).filter(g=>g&&validDate(g.date));
 const tied=groupDates.filter(g=>notes.includes('vinculada à visita '+g.id)||notes.includes('Grupo: '+g.id)||g.date===a.completed_date);
 const gd=[...new Set(tied.map(g=>g.date))];
 if(gd.length===1)return {date:gd[0],source:'Visita familiar vinculada e baixa correspondente'};
 if(gd.length>1)return {date:null,source:'Mais de uma data de visita vinculada'};
 // A confirmação de visita E entrega só recebe data quando há registro individual no mesmo dia.
 for(const b of [...blocks].reverse()){
   const date=dateBR(b[1]);const norm=fold(b[2]);
   if(date===a.completed_date&&(a.person_visit_dates||[]).includes(date)&&/visita/.test(norm)&&/entrega/.test(norm)&&/(?:acs confirmou|acs confirma|confirmadas diretamente|visita confirmada pelo acs)/.test(norm)&&!/nao (?:confirmad|presumid)|entrega.{0,22}nao confirmad/.test(norm.split('mika pendente')[0]))return {date,source:'Visita registrada e entrega confirmada pelo ACS'};
 }
 return {date:null,source:'Data efetiva não documentada'};
}
function category(a){
 const notes=String(a.notes||'');
 const manual=[...notes.matchAll(/\[V42\.5 TIPO:(entrega|aviso|outra)\]/g)];
 if(manual.length)return manual.at(-1)[1];
 const blocks=[...notes.matchAll(/\[(\d{2}\/\d{2}\/\d{4})[^\]]*\]([\s\S]*?)(?=\[\d{2}\/\d{2}\/\d{4}|$)/g)];
 for(const b of blocks.reverse()){
   const n=fold(b[2]);
   if(/baixa administrativa|entrega fisica.{0,30}nao (?:confirmada|presumida)|entrega (?:do comprovante )?nao confirmada/.test(n)){if(/aviso.{0,80}confirmad|baixa da comunicacao/.test(n))return 'aviso';return 'outra'}
   if(/entrega antecipada realizada|entrega concluida em|entrega (?:do exame pronto )?confirmada|guia.{0,60}entregue|comprovante.{0,60}entregue|documento.{0,60}entregue|acs confirmou.{0,120}entrega|acs confirma.{0,90}entrega|entrega e visita confirmadas|atividade concluida e visita confirmada.{0,100}/.test(n)&&!/nao entregue|entrega.{0,25}nao confirmada|nenhuma entrega/.test(n))return 'entrega';
   if(/aviso.{0,80}confirmad|baixa da comunicacao/.test(n))return 'aviso';
 }
 return 'outra';
}
function makeAgenda(a){const e=effective(a);return {...a,kind:'agenda',category:category(a),effective_date:e.date,date_source:e.source,registered_date:a.completed_date||null,annulled:['cancelada','cancelado','anulada'].includes(a.status),can_annul:['concluida','concluido'].includes(a.status),official:null}}
function makeVisit(v){return {...v,kind:'visit',category:'visita',planned_date:null,effective_date:validDate(v.visit_date),date_source:'Data de visita registrada',registered_date:v.recorded_date||null,annulled:['cancelada','cancelado','anulada'].includes(v.status),can_annul:false}}
function inRange(row,mode,start,end){const d=mode==='planned'?row.planned_date:mode==='registered'?row.registered_date:row.effective_date;return mode==='unknown'?!row.effective_date:!!d&&d>=start&&d<=end}
function selectRows(agenda,visits,mode,start,end,includeAnnulled){return [...agenda.map(makeAgenda),...visits.map(makeVisit)].filter(r=>(includeAnnulled||!r.annulled)&&inRange(r,mode,start,end)).map(({notes,groups,person_visit_dates,...r})=>r)}

const headers=o=>({"content-type":"application/json; charset=utf-8","cache-control":"no-store","vary":"Origin","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,authorization",...(o===allowed?{"access-control-allow-origin":allowed}:{})});
const reply=(v,s,o)=>new Response(JSON.stringify(v),{status:s,headers:headers(o)});
const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v||''));
Deno.serve(async req=>{
 const origin=req.headers.get('origin');
 if(origin&&origin!==allowed)return reply({error:'Origem não autorizada'},403,origin);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
 const u=new URL(req.url),action=u.searchParams.get('api')||'list';
 if(req.method==='GET'&&action==='health')return reply({ok:true,version:'42.5',service:'acs-history-v425'},200,origin);
 const bearer=req.headers.get('authorization')||'',token=bearer.startsWith('Bearer ')?bearer.slice(7).trim():'';
 if(token.length<24||token.length>256)return reply({error:'Acesso pessoal necessário'},401,origin);
 try{
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 const [actor]=await db`select l.user_id from private.acs_visit_access_links l join public.acs_profiles p on p.id=l.user_id where l.token_hash=${hash} and l.active=true and p.active=true and p.role='admin' and p.microarea='01' limit 1`;
 if(!actor)return reply({error:'Acesso inválido ou revogado'},401,origin);
 if(req.method==='GET'&&action==='list'){
 const mode=u.searchParams.get('mode')||'effective',start=validDate(u.searchParams.get('start')),end=validDate(u.searchParams.get('end'));
 if(!['effective','planned','registered','unknown'].includes(mode)||!start||!end||start>end||(Date.parse(end)-Date.parse(start))/86400000>366)return reply({error:'Período inválido (máximo de 367 dias)'},400,origin);
 const agenda=await db`select a.id,a.scheduled_date::text planned_date,(a.completed_at at time zone 'America/Sao_Paulo')::date::text completed_date,a.patient_name,a.family_code,a.family_id,a.person_id,a.address_text,a.reason,a.status,a.notes,a.version,f.responsible_name family_name,coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'date',g.visit_date::text)) from public.acs_visit_groups g where g.agenda_item_id=a.id and g.status='completed'),'[]'::jsonb) groups,coalesce((select array_agg(distinct v.visit_date::text) from public.acs_visits v where v.person_id=a.person_id and v.family_id=a.family_id and v.status='realizada'),'{}'::text[]) person_visit_dates from public.acs_agenda_items a left join public.acs_families f on f.id=a.family_id where a.status in ('concluido','concluida') or (a.status in ('cancelada','cancelado','anulada') and (a.completed_at is not null or a.notes like '%[V42.5 ANULACAO]%'))`;
 const visits=mode==='planned'||mode==='unknown'?[]:await db`select v.id,v.visit_date::text visit_date,(v.created_at at time zone 'America/Sao_Paulo')::date::text recorded_date,v.patient_name,v.family_code,v.family_id,v.person_id,v.status,v.official,coalesce(nullif(v.notes,''),v.visit_type,'Visita') reason,f.responsible_name family_name,concat_ws(', ',f.street,f.number,f.neighborhood) address_text from public.acs_visits v left join public.acs_families f on f.id=v.family_id where v.status in ('realizada','anulada','cancelada','cancelado','ausente','recusada') and (case when ${mode}='registered' then (v.created_at at time zone 'America/Sao_Paulo')::date else v.visit_date end) between ${start}::date and ${end}::date`;
 const rows=selectRows(agenda,visits,mode,start,end,u.searchParams.get('annulled')==='1');
 return reply({version:'42.5',rows,unknown_count:agenda.filter(a=>!effective(a).date&&['concluido','concluida'].includes(a.status)).length},200,origin);
 }
 if(req.method==='POST'&&['complete','annul','reconcile'].includes(action)){
 const raw=await req.text();if(raw.length>12000)return reply({error:'Solicitação muito grande'},413,origin);
 let b;try{b=JSON.parse(raw)}catch{return reply({error:'JSON inválido'},400,origin)}
 if(!uuid(b.id))return reply({error:'Identificador inválido'},400,origin);
 if(action==='complete'){
 const date=validDate(b.date),parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),today=['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');
 if(!date||date>today||b.confirmed!==true||!['entrega','aviso','outra'].includes(b.category))return reply({error:'Confirme uma data efetiva válida e não futura'},400,origin);
 const [row]=await db`update public.acs_agenda_items set status='concluido',completed_at=now(),notes=concat_ws(E'\\n',notes,${'[V42.5 DATA_EFETIVA:'+date+'] [V42.5 TIPO:'+b.category+'] ACS confirmou a conclusão; nenhuma visita criada por esta baixa.'}) where id=${b.id}::uuid and status='pendente' returning id,status`;
 return row?reply({agenda:row},200,origin):reply({error:'Atividade não está pendente; atualize'},409,origin);
 }
 if(action==='reconcile'){
 const date=validDate(b.date),parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),today=['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-'),reason=String(b.reason||'').trim().replace(/[\[\]]/g,'');
 if(!date||date>today||b.confirmed!==true||!Number.isInteger(b.version)||reason.length<10||reason.length>1000||!['entrega','aviso','outra'].includes(b.category))return reply({error:'Informe data, tipo e evidência da realização (mínimo 10 caracteres)'},400,origin);
 const [row]=await db`update public.acs_agenda_items set notes=concat_ws(E'\\n',notes,${'[V42.5 DATA_EFETIVA:'+date+'] [V42.5 TIPO:'+b.category+'] Conciliação: '+reason+' | ACS '+actor.user_id+' | '+new Date().toISOString()+' | Data de planejamento, baixa e visitas preservadas.'}) where id=${b.id}::uuid and version=${b.version} and status in ('concluido','concluida') returning id,status,version`;
 return row?reply({agenda:row},200,origin):reply({error:'Registro alterado ou não concluído; atualize antes de editar'},409,origin);
 }
 const reason=String(b.reason||'').trim().replace(/[\[\]]/g,'');
 if(b.kind!=='agenda'||b.confirmed!==true||!Number.isInteger(b.version)||reason.length<10||reason.length>1000)return reply({error:'Justifique a anulação da atividade (10 a 1000 caracteres)'},400,origin);
 const [row]=await db`update public.acs_agenda_items set status='cancelada',notes=concat_ws(E'\\n',notes,${'[V42.5 ANULACAO] Motivo: '+reason+' | ACS '+actor.user_id+' | '+new Date().toISOString()+' | Visitas e histórico preservados.'}) where id=${b.id}::uuid and version=${b.version} and status in ('concluido','concluida') returning id,status`;
 return row?reply({agenda:row},200,origin):reply({error:'Atividade não está concluída; atualize'},409,origin);
 }
 return reply({error:'Rota não encontrada'},404,origin);
 }catch(_){console.error('ACS histórico V42.5: operação não confirmada');return reply({error:'Não foi possível confirmar a operação; atualize antes de repetir.'},500,origin)}
});
