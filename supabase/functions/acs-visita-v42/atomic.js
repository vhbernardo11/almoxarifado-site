// ACS 360 V42.4 - transactional visit writer; no credentials or patient data.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const outcomes={"Visita realizada":"realizada","Visita recusada":"recusada","Ausente":"ausente"};
const SRC="ACS360 V42.4 atomica";
const fail=(status,error,code)=>({ok:false,status,error,code});
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=v=>v==null?null:String(v);
function validDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===s}
export function validateVisit(b,today){
 if(!isObject(b))return fail(400,'Solicitação inválida');
 const id=String(b.group_id||''),primary=String(b.person_id||''),date=String(b.visit_date||''),time=str(b.visit_time),agenda=b.agenda_item_id?String(b.agenda_item_id):null;
 const scope=b.scope,complete=b.complete_agenda===true,notes=str(b.general_notes),signature=str(b.signature_data),signer=str(b.signer_name);
 const members=Array.isArray(b.members)?b.members:[];
 if(!UUID.test(id)||!UUID.test(primary)||!validDate(date)||(today&&date>today)||!(time==null||/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time))||(agenda&&!UUID.test(agenda)))return fail(400,'Identificação, data ou hora inválida');
 if(!['family','individual'].includes(scope)||b.confirm_visit!==true||!members.length||members.length>30)return fail(400,'Confirme a ida e selecione os participantes');
 if(notes&&notes.length>10000||signer&&signer.length>150||signature&&(!signature.startsWith('data:image/png;base64,')||signature.length>1200000))return fail(400,'Observações ou assinatura inválidas');
 const ids=members.map(m=>String(m?.person_id||''));
 if(ids.some(x=>!UUID.test(x))||new Set(ids).size!==ids.length||!ids.includes(primary))return fail(400,'Selecione o paciente em foco e apenas participantes válidos');
 for(const m of members){
  if(!isObject(m)||!Object.hasOwn(outcomes,m.outcome))return fail(400,'Desfecho inválido');
  if(m.notes!=null&&String(m.notes).length>10000)return fail(400,'Observação individual muito longa');
  if(scope==='individual'&&(!isObject(m.answers)||!Array.isArray(m.answers.official_visit?.motives)||!m.answers.official_visit.motives.length||!Array.isArray(m.questionnaire_snapshot)||JSON.stringify(m.answers).length>50000||JSON.stringify(m.questionnaire_snapshot).length>50000))return fail(400,'Questionário individual inválido');
 }
 if(scope==='family'&&(members.some(m=>m.outcome!==members[0].outcome)||(members[0].outcome!=='Visita realizada'&&members.length!==1)))return fail(400,'Para ausência ou recusa familiar, registre apenas o paciente em foco');
 if(complete&&(!agenda||members.find(m=>m.person_id===primary)?.outcome!=='Visita realizada'))return fail(422,'Não é possível concluir a atividade sem realização confirmada');
 return {ok:true,id,primary,date,time,agenda,scope,complete,notes,signature,signer,members,ids};
}
export async function saveVisitAtomic(tx,b,actor,uuid){
 const {id,primary,date,time,agenda,scope,complete,notes,signature,signer,members,ids}=b;
 const [p]=await tx`SELECT p.id,p.family_id,p.full_name,f.family_code,f.active_roster FROM public.acs_people p JOIN public.acs_families f ON f.id=p.family_id WHERE p.id=${primary}::uuid AND p.active=true`;
 if(!p||!p.active_roster)return fail(404,'Pessoa ou família ativa não localizada');
 const family=String(p.family_id),kind=scope==='family'?'familia_periodica':'cidadao';
 await tx`SELECT pg_advisory_xact_lock(hashtext(${family}),hashtext(${date}))`;
 const people=await tx`SELECT id,full_name FROM public.acs_people WHERE family_id=${family}::uuid AND active=true AND id IN ${tx(ids)}`;
 if(people.length!==ids.length)return fail(422,'Participante não pertence à família ativa');
 const [old]=await tx`SELECT id,family_id,primary_person_id,agenda_item_id,visit_date::text AS visit_date,visit_scope,status,source,created_by FROM public.acs_visit_groups WHERE id=${id}::uuid FOR UPDATE`;
 if(old){
  if(old.source!==SRC||String(old.created_by)!==String(actor)||String(old.family_id)!==family||String(old.primary_person_id)!==primary||String(old.agenda_item_id||'')!==String(agenda||'')||old.visit_date!==date||old.visit_scope!==kind||old.status!=='completed')return fail(409,'Registro anterior divergente; confira o histórico','group_conflict');
  const saved=await tx`SELECT m.person_id,vf.visit_result,v.id AS visit_id FROM public.acs_visit_group_members m JOIN public.acs_visit_forms vf ON vf.id=m.visit_form_id AND vf.person_id=m.person_id AND vf.group_id=m.group_id JOIN public.acs_visits v ON v.id=vf.visit_id AND v.person_id=m.person_id WHERE m.group_id=${id}::uuid`;
  if(saved.length!==members.length||members.some(m=>!saved.some(s=>String(s.person_id)===m.person_id&&s.visit_result===m.outcome)))return fail(409,'Participantes anteriores divergem; confira o histórico','group_conflict');
  let closed=false;
  if(agenda){const [a]=await tx`SELECT status FROM public.acs_agenda_items WHERE id=${agenda}::uuid`;closed=['concluido','concluida'].includes(a?.status)}
  if(complete&&!closed)return fail(409,'Visita já gravada, mas a agenda não está concluída. Confira sem repetir a visita','agenda_pending');
  return {ok:true,replayed:true,group_id:id,records:saved.length,agenda_completed:closed,official:false};
 }
 let planned=null;
 if(agenda){
  const [a]=await tx`SELECT id,person_id,family_id,scheduled_date::text AS scheduled_date,status,reason FROM public.acs_agenda_items WHERE id=${agenda}::uuid FOR UPDATE`;
  if(!a||String(a.family_id)!==family||String(a.person_id)!==primary||a.scheduled_date!==date||a.status!=='pendente')return fail(422,'Item do roteiro não corresponde ao paciente, à família, à data ou não está pendente');
  planned=a;
 }
 const prior=await tx`SELECT person_id,status FROM public.acs_visits WHERE person_id IN ${tx(ids)} AND visit_date=${date}::date`;
 const normalize=s=>['realizada','visita realizada','concluida','concluido'].includes(String(s).toLowerCase())?'realizada':String(s).toLowerCase();
 if(members.some(m=>prior.some(v=>String(v.person_id)===m.person_id&&normalize(v.status)===outcomes[m.outcome])))return fail(409,'Já existe registro do mesmo desfecho para um participante nesta data. Confira o histórico; nenhuma visita foi duplicada','duplicate_same_day');
 const signedAt=signature?new Date().toISOString():null;
 await tx`INSERT INTO public.acs_visit_groups(id,family_id,primary_person_id,agenda_item_id,visit_date,visit_time,visit_scope,source,general_notes,signer_name,signature_data,signed_at,status,created_by)
 VALUES (${id}::uuid,${family}::uuid,${primary}::uuid,${agenda}::uuid,${date}::date,${time}::time,${kind},${SRC},${notes},${signer},${signature},${signedAt}::timestamptz,'completed',${actor}::uuid)`;
 if(complete){
  const rows=await tx`UPDATE public.acs_agenda_items SET status='concluido',completed_at=now(),updated_at=now(),notes=concat_ws(E'\n',notes,${'V42.4: atividade confirmada pelo ACS, vinculada à visita '+id}) WHERE id=${agenda}::uuid AND status='pendente' RETURNING id`;
  if(rows.length!==1)throw new Error('agenda_write_conflict');
 }
 const present=people.filter(x=>members.some(m=>m.person_id===String(x.id)&&m.outcome==='Visita realizada')).map(x=>({id:x.id,name:x.full_name}));
 let records=0;
 for(const m of members){
  const person=people.find(x=>String(x.id)===m.person_id);
  const fid=uuid(),vid=uuid(),st=outcomes[m.outcome];
  const answer=scope==='family'?{visit_scope:'family',official_visit:{outcome:m.outcome,motives:['Visita periódica'],active_search:[],followup:[],measurements:{}},family_periodic_present:present}:{
   ...m.answers,visit_scope:'individual',official_visit:{...m.answers.official_visit,outcome:m.outcome}
  };
  Object.assign(answer,{visit_group_id:id,selected_family_members:ids,general_notes:notes,planned_reason:planned?.reason||null,standalone_visit_version:'42.4'});
  const detail=[notes,str(m.notes)].filter(Boolean).join('\n\n')|| (scope==='family'?'Visita periódica familiar. Desfecho: ':'Registro de visita. Desfecho: ')+m.outcome;
  await tx`INSERT INTO public.acs_visits(id,legacy_key,family_id,person_id,family_code,patient_name,visit_date,visit_time,status,visit_type,notes,official,source,created_by,updated_by)
  VALUES (${vid}::uuid,${'manual:questionario:'+fid},${family}::uuid,${m.person_id}::uuid,${p.family_code},${person.full_name},${date}::date,${time}::time,${st},'domiciliar',${detail},false,${SRC},${actor}::uuid,${actor}::uuid)`;
  const forms=await tx`INSERT INTO public.acs_visit_forms(id,group_id,family_id,person_id,visit_id,patient_name,family_code,visit_date,visit_time,visit_result,status,answers,questionnaire_snapshot,signer_name,signature_data,signed_at,notes,created_by,updated_by)
  VALUES (${fid}::uuid,${id}::uuid,${family}::uuid,${m.person_id}::uuid,${vid}::uuid,${person.full_name},${p.family_code},${date}::date,${time}::time,${m.outcome},'completed',${tx.json(answer)},${tx.json(scope==='family'?[]:m.questionnaire_snapshot)},${signer},${signature},${signedAt}::timestamptz,${detail},${actor}::uuid,${actor}::uuid) RETURNING id`;
  if(forms.length!==1)throw new Error('form_write_conflict');
  await tx`INSERT INTO public.acs_visit_group_members(group_id,person_id,visit_form_id,is_primary) VALUES (${id}::uuid,${m.person_id}::uuid,${forms[0].id}::uuid,${m.person_id===primary})`;
  records++;
 }
 let closed=false;
 if(agenda){const [a]=await tx`SELECT status FROM public.acs_agenda_items WHERE id=${agenda}::uuid`;closed=['concluido','concluida'].includes(a?.status);if(complete&&!closed)throw new Error('agenda_not_completed')}
 return {ok:true,group_id:id,records,agenda_completed:closed,official:false};
}
