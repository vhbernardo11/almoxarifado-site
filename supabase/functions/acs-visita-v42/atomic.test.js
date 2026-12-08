import {validateVisit,saveVisitAtomic} from './atomic.js';
const makeId=i=>"00000000-0000-4000-8000-"+String(i).padStart(12,"0");
const ids=[makeId(1),makeId(2),makeId(3)],family=makeId(10),actor=makeId(11),agenda=makeId(12),group=makeId(13);
const payload={"group_id":"00000000-0000-4000-8000-000000000013","person_id":"00000000-0000-4000-8000-000000000001","agenda_item_id":"00000000-0000-4000-8000-000000000012","visit_date":"2026-12-08","visit_time":"09:00","scope":"family","confirm_visit":true,"complete_agenda":true,"members":[{"person_id":"00000000-0000-4000-8000-000000000001","outcome":"Visita realizada"},{"person_id":"00000000-0000-4000-8000-000000000002","outcome":"Visita realizada"},{"person_id":"00000000-0000-4000-8000-000000000003","outcome":"Visita realizada"}]};
function fixture(){
 let db={group:null,visits:[],forms:[],links:[],agenda:{id:agenda,person_id:ids[0],family_id:family,scheduled_date:"2026-12-08",status:"pendente",reason:"Teste fictício"}},seq=20;
 function tx(strings,...vals){
  if(!Array.isArray(strings)||!strings.raw)return strings;
  const s=strings.join("?").trim();
  if(s.startsWith("SELECT p.id,p.family_id"))return [{id:ids[0],family_id:family,family_code:"TESTE",active_roster:true}];
  if(s.startsWith("SELECT pg_advisory"))return [];
  if(s.startsWith("SELECT id,full_name"))return ids.filter(x=>vals[1].includes(x)).map((x,i)=>({id:x,full_name:"Fictício "+i}));
  if(s.startsWith("SELECT id,family_id,primary_person_id"))return db.group?[db.group]:[];
  if(s.startsWith("SELECT m.person_id"))return db.links.map(l=>({person_id:l[1],visit_result:db.forms.find(f=>f[0]===l[2])[9],visit_id:db.forms.find(f=>f[0]===l[2])[4]}));
  if(s.startsWith("SELECT id,person_id,family_id,scheduled_date"))return [{...db.agenda}];
  if(s.startsWith("SELECT person_id,status"))return db.visits.map(v=>({person_id:v[3],status:v[8]}));
  if(s.startsWith("INSERT INTO public.acs_visit_groups")){db.group={id:vals[0],family_id:vals[1],primary_person_id:vals[2],agenda_item_id:vals[3],visit_date:vals[4],visit_scope:vals[6],source:vals[7],created_by:vals[12],status:"completed"};return []}
  if(s.startsWith("UPDATE public.acs_agenda_items")){db.agenda.status="concluido";return [{id:agenda}]}
  if(s.startsWith("INSERT INTO public.acs_visits")){db.visits.push(vals);return []}
  if(s.startsWith("INSERT INTO public.acs_visit_forms")){db.forms.push(vals);return [{id:vals[0]}]}
  if(s.startsWith("INSERT INTO public.acs_visit_group_members")){db.links.push(vals);return []}
  if(s.startsWith("SELECT status FROM public.acs_agenda_items"))return [{status:db.agenda.status}];
  throw Error("SQL inesperado no teste: "+s.slice(0,100));
 }
 tx.json=x=>x;
 return {db,run:b=>saveVisitAtomic(tx,validateVisit(b,"2026-12-08"),actor,()=>makeId(seq++))};
}
Deno.test('familia atomica, reenvio, agenda e selecao',async()=>{const f=fixture();const r=await f.run(payload);if(!r.ok||r.records!==3||!r.agenda_completed||f.db.links.length!==3)throw Error('gravação familiar');const replay=await f.run(payload);if(!replay.ok||!replay.replayed||f.db.visits.length!==3)throw Error('reenvio');const g=fixture();const p=await g.run({...payload,complete_agenda:false,members:payload.members.slice(0,2)});if(!p.ok||p.records!==2||g.db.agenda.status!=='pendente')throw Error('seleção/pendência');const h=fixture();h.db.agenda.person_id=ids[2];if((await h.run(payload)).ok||h.db.visits.length)throw Error('agenda incorreta');});
