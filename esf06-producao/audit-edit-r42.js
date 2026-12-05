(function(){
'use strict';
const API='https://pvwqxpqetdxtmqqypqjk.supabase.co/functions/v1/acs-record-edit-v1';
function accessKey(){return new URL(location.href).searchParams.get('k')||localStorage.getItem('esf06_visit_key')||''}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function title(v){return String(v||'').toLowerCase().replace(/(^|\s)\S/g,m=>m.toUpperCase())}
async function api(action,body){const u=API+'?api='+encodeURIComponent(action)+'&k='+encodeURIComponent(accessKey());const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{}),cache:'no-store'});const j=await r.json().catch(()=>({error:'Resposta inválida do servidor'}));if(!r.ok)throw new Error(j.error||'Falha ao salvar alteração');return j}
function style(){if(document.getElementById('audit-r6-style'))return;const s=document.createElement('style');s.id='audit-r6-style';s.textContent=`
.audit-editable{cursor:pointer!important;position:relative!important;border-color:#9cc7ff!important;background:#f6faff!important}.audit-editable:after{content:'✎ editar';position:absolute;right:10px;bottom:8px;font-size:10px;font-weight:900;color:#246bfd;background:#e8f1ff;border-radius:999px;padding:4px 7px}.audit-tools{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.audit-tools .btn:last-child:nth-child(odd){grid-column:1/-1}.audit-back{position:fixed;inset:0;z-index:800;background:rgba(7,26,49,.78);display:flex;align-items:flex-end;justify-content:center;padding:12px}.audit-sheet{width:min(100%,650px);max-height:92vh;overflow:auto;background:#fff;border-radius:24px;padding:18px;box-shadow:0 22px 65px #0018}.audit-sheet h2{margin:0 48px 4px 0}.audit-sheet .x{float:right;border:0;background:#eef2f6;border-radius:50%;width:44px;height:44px;font-size:20px}.audit-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}.audit-save{width:100%;border:0;border-radius:14px;background:#079b88;color:#fff;font-weight:900;min-height:50px;margin-top:14px}.audit-danger{width:100%;border:0;border-radius:14px;background:#ffe7e7;color:#a43137;font-weight:900;min-height:46px;margin-top:10px}.audit-item{border:1px solid #dfe6ed;border-radius:14px;padding:11px;margin-top:9px}.audit-item b{display:block}.audit-item small{display:block;color:#708096;margin-top:4px}.audit-oldnew{margin-top:7px;font-size:12px;color:#526176;word-break:break-word}.audit-note{padding:10px 12px;border-radius:13px;background:#eef8f5;color:#236b58;font-size:12px;line-height:1.4;margin:10px 0}.audit-condition{border:1px solid #dfe6ed;border-radius:14px;padding:12px;margin-top:9px}.audit-condition .row{margin-top:8px}.audit-loading{padding:20px;text-align:center;color:#708096}
@media(min-width:720px){.audit-back{align-items:center}}@media(max-width:520px){.audit-grid,.audit-tools{grid-template-columns:1fr}}
`;document.head.appendChild(s)}
function sheet(html){style();const back=document.createElement('div');back.className='audit-back';back.innerHTML='<div class="audit-sheet">'+html+'</div>';document.body.appendChild(back);const box=back.firstElementChild;const close=()=>back.remove();back.addEventListener('click',e=>{if(e.target===back)close()});const x=box.querySelector('[data-audit-close]');if(x)x.onclick=close;return {back,box,close}}
function setVal(el,v){if(el)el.value=v==null?'':String(v)}
function fmtDateTime(v){try{return new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(v))}catch{return String(v||'')}}
function fmtAuditVal(v){if(v===null||v===undefined)return 'vazio';if(typeof v==='string')return v||'vazio';try{return JSON.stringify(v)}catch{return String(v)}}
const labels={full_name:'Nome',birth_date:'Nascimento',sex:'Sexo',phone:'Telefone',relationship:'Vínculo',occupation:'Ocupação',education:'Escolaridade',cns:'CNS',cpf:'CPF',rg:'RG',notes:'Observações',street:'Rua',number:'Número',neighborhood:'Bairro',postal_code:'CEP',reference:'Referência',contact_name:'Contato da família',contact_phone:'Telefone da família',condition_name:'Condição',status:'Status',recorded_on:'Data de registro',clinical_status:'Situação clínica',verification_status:'Confirmação',onset_on:'Início',ended_on:'Término',geo_walk_distance_esf_m:'Distância a pé',geo_walk_duration_s:'Tempo a pé'};
function auditHtml(rows){if(!rows||!rows.length)return '<div class="audit-note">Ainda não há alterações registradas para este cadastro.</div>';return rows.map(a=>`<div class="audit-item"><b>${esc(labels[a.field_name]||a.field_name)}</b><small>${esc(fmtDateTime(a.changed_at))} · ${esc(a.changed_by_name||'alteração técnica')} · ${esc(a.change_source||'')}</small><div class="audit-oldnew"><strong>Antes:</strong> ${esc(fmtAuditVal(a.old_value))}<br><strong>Depois:</strong> ${esc(fmtAuditVal(a.new_value))}</div></div>`).join('')}
async function openHistory(type,id){const s=sheet('<button class="x" data-audit-close>×</button><h2>Histórico de alterações</h2><div class="audit-loading">Carregando auditoria…</div>');try{const j=await api(type==='person'?'person_get':'family_get',{id});s.box.querySelector('.audit-loading').outerHTML=auditHtml(j.audit||[])}catch(e){s.box.querySelector('.audit-loading').textContent=e.message}}
function personForm(p,quickBirth=false){const s=sheet(`<button class="x" data-audit-close>×</button><h2>${quickBirth?'Corrigir nascimento':'Editar cadastro'}</h2><div class="audit-note">A alteração será salva no Supabase e ficará registrada no histórico com valor anterior, valor novo, data e responsável pela edição.</div>${quickBirth?`<label>Data de nascimento</label><input id="ae-birth" type="date">`:`<div class="audit-grid"><div><label>Nome completo</label><input id="ae-name"></div><div><label>Data de nascimento</label><input id="ae-birth" type="date"></div><div><label>Sexo</label><input id="ae-sex" placeholder="Ex.: feminino"></div><div><label>Telefone</label><input id="ae-phone" inputmode="tel"></div><div><label>Vínculo familiar</label><input id="ae-rel"></div><div><label>Ocupação</label><input id="ae-occ"></div><div><label>Escolaridade</label><input id="ae-edu"></div><div><label>CNS</label><input id="ae-cns" inputmode="numeric"></div><div><label>CPF</label><input id="ae-cpf" inputmode="numeric"></div><div><label>RG</label><input id="ae-rg"></div></div><label>Observações</label><textarea id="ae-notes" rows="3"></textarea>`}<button class="audit-save" id="ae-save">Salvar no Supabase</button>`);
setVal(s.box.querySelector('#ae-birth'),p.birth_date);if(!quickBirth){setVal(s.box.querySelector('#ae-name'),p.full_name);setVal(s.box.querySelector('#ae-sex'),p.sex);setVal(s.box.querySelector('#ae-phone'),p.phone);setVal(s.box.querySelector('#ae-rel'),p.relationship);setVal(s.box.querySelector('#ae-occ'),p.occupation);setVal(s.box.querySelector('#ae-edu'),p.education);setVal(s.box.querySelector('#ae-cns'),p.cns);setVal(s.box.querySelector('#ae-cpf'),p.cpf);setVal(s.box.querySelector('#ae-rg'),p.rg);setVal(s.box.querySelector('#ae-notes'),p.notes)}
s.box.querySelector('#ae-save').onclick=async()=>{const btn=s.box.querySelector('#ae-save');btn.disabled=true;btn.textContent='Salvando…';try{const fields=quickBirth?{birth_date:s.box.querySelector('#ae-birth').value||null}:{full_name:s.box.querySelector('#ae-name').value,birth_date:s.box.querySelector('#ae-birth').value||null,sex:s.box.querySelector('#ae-sex').value||null,phone:s.box.querySelector('#ae-phone').value||null,relationship:s.box.querySelector('#ae-rel').value||null,occupation:s.box.querySelector('#ae-occ').value||null,education:s.box.querySelector('#ae-edu').value||null,cns:s.box.querySelector('#ae-cns').value||null,cpf:s.box.querySelector('#ae-cpf').value||null,rg:s.box.querySelector('#ae-rg').value||null,notes:s.box.querySelector('#ae-notes').value||null};await api('person_update',{id:p.id,fields});btn.textContent='Salvo ✓';setTimeout(()=>location.reload(),450)}catch(e){btn.disabled=false;btn.textContent='Salvar no Supabase';alert(e.message)}};return s}
function familyForm(f){const s=sheet(`<button class="x" data-audit-close>×</button><h2>Editar dados da família</h2><div class="audit-note">Mudanças de endereço invalidam automaticamente GPS e distância antigos para evitar rota incorreta. Depois, a nova distância pode ser recalculada.</div><div class="audit-grid"><div><label>Rua</label><input id="af-street"></div><div><label>Número</label><input id="af-number"></div><div><label>Bairro</label><input id="af-neigh"></div><div><label>CEP</label><input id="af-cep"></div><div><label>Contato</label><input id="af-contact"></div><div><label>Telefone</label><input id="af-phone" inputmode="tel"></div></div><label>Referência</label><input id="af-ref"><label>Observações da família</label><textarea id="af-notes" rows="3"></textarea><button class="audit-save" id="af-save">Salvar no Supabase</button>`);setVal(s.box.querySelector('#af-street'),f.street);setVal(s.box.querySelector('#af-number'),f.number);setVal(s.box.querySelector('#af-neigh'),f.neighborhood);setVal(s.box.querySelector('#af-cep'),f.postal_code);setVal(s.box.querySelector('#af-contact'),f.contact_name);setVal(s.box.querySelector('#af-phone'),f.contact_phone);setVal(s.box.querySelector('#af-ref'),f.reference);setVal(s.box.querySelector('#af-notes'),f.notes);s.box.querySelector('#af-save').onclick=async()=>{const btn=s.box.querySelector('#af-save');btn.disabled=true;btn.textContent='Salvando…';try{await api('family_update',{id:f.id,fields:{street:s.box.querySelector('#af-street').value||null,number:s.box.querySelector('#af-number').value||null,neighborhood:s.box.querySelector('#af-neigh').value||null,postal_code:s.box.querySelector('#af-cep').value||null,contact_name:s.box.querySelector('#af-contact').value||null,contact_phone:s.box.querySelector('#af-phone').value||null,reference:s.box.querySelector('#af-ref').value||null,notes:s.box.querySelector('#af-notes').value||null}});btn.textContent='Salvo ✓';setTimeout(()=>location.reload(),450)}catch(e){btn.disabled=false;btn.textContent='Salvar no Supabase';alert(e.message)}};return s}
async function legacyConditionsSheet(personId){const s=sheet('<button class="x" data-audit-close>×</button><h2>Outras condições e registros não padronizados</h2><div class="audit-loading">Carregando…</div>');async function render(){const j=await api('person_get',{id:personId});const rows=(j.conditions||[]).filter(c=>!V42_PRESETS.some(p=>p.key===c.condition_key));s.box.querySelector('.audit-loading')?.remove();let area=s.box.querySelector('#ac-area');if(!area){area=document.createElement('div');area.id='ac-area';s.box.appendChild(area)}area.innerHTML='<div class="audit-note">Para grupos prioritários, utilize o editor V42. Aqui ficam registros sem chave ou condições adicionais. Arquivar preserva o histórico.</div>'+rows.map(c=>`<div class="audit-condition"><b>${esc(c.condition_name)}</b><small>${esc(c.clinical_status||c.status||'')}</small><div class="row"><button class="btn soft" data-cond-edit="${esc(c.id)}">Editar</button><button class="btn red" data-cond-archive="${esc(c.id)}">Arquivar</button></div></div>`).join('')+'<button class="btn teal block" id="ac-add" style="margin-top:12px">＋ Adicionar condição</button>';area.querySelectorAll('[data-cond-edit]').forEach(b=>b.onclick=()=>editCondition(rows.find(x=>x.id===b.dataset.condEdit)));area.querySelectorAll('[data-cond-archive]').forEach(b=>b.onclick=async()=>{if(!confirm('Arquivar esta condição? O histórico será preservado.'))return;await api('condition_archive',{id:b.dataset.condArchive});await render()});area.querySelector('#ac-add').onclick=()=>editCondition(null)}
function editCondition(c){const e=sheet(`<button class="x" data-audit-close>×</button><h2>${c?'Editar condição':'Nova condição'}</h2><label>Condição</label><input id="ce-name"><div class="audit-grid"><div><label>Situação clínica</label><select id="ce-clin"><option value="ativa">Ativa</option><option value="controlada">Controlada</option><option value="inativa">Inativa</option></select></div><div><label>Confirmação</label><select id="ce-ver"><option value="autorreferida">Autorreferida</option><option value="confirmada">Confirmada</option><option value="nao_confirmada">Não confirmada</option></select></div><div><label>Data de registro</label><input id="ce-rec" type="date"></div><div><label>Início</label><input id="ce-on" type="date"></div><div><label>Término</label><input id="ce-end" type="date"></div></div><label>Observações</label><textarea id="ce-notes" rows="3"></textarea><button class="audit-save" id="ce-save">Salvar</button>`);setVal(e.box.querySelector('#ce-name'),c?.condition_name);setVal(e.box.querySelector('#ce-clin'),c?.clinical_status||'ativa');setVal(e.box.querySelector('#ce-ver'),c?.verification_status||'autorreferida');setVal(e.box.querySelector('#ce-rec'),c?.recorded_on);setVal(e.box.querySelector('#ce-on'),c?.onset_on);setVal(e.box.querySelector('#ce-end'),c?.ended_on);setVal(e.box.querySelector('#ce-notes'),c?.notes);e.box.querySelector('#ce-save').onclick=async()=>{const btn=e.box.querySelector('#ce-save');btn.disabled=true;try{if(c)await api('condition_update',{id:c.id,fields:{condition_name:e.box.querySelector('#ce-name').value,clinical_status:e.box.querySelector('#ce-clin').value,verification_status:e.box.querySelector('#ce-ver').value,recorded_on:e.box.querySelector('#ce-rec').value||null,onset_on:e.box.querySelector('#ce-on').value||null,ended_on:e.box.querySelector('#ce-end').value||null,notes:e.box.querySelector('#ce-notes').value||null}});else await api('condition_add',{person_id:personId,condition_name:e.box.querySelector('#ce-name').value,onset_on:e.box.querySelector('#ce-on').value||null,notes:e.box.querySelector('#ce-notes').value||null});e.close();await render()}catch(err){btn.disabled=false;alert(err.message)}}}
try{await render()}catch(e){s.box.querySelector('.audit-loading').textContent=e.message}}

const V42_PRESETS=[
  {key:'gestante',flag:'gestante',label:'Gestante'},
  {key:'puerpera',flag:'puerpera',label:'Puérpera'},
  {key:'hipertensao',flag:'hipertenso',label:'Hipertensão arterial'},
  {key:'diabetes',flag:'diabetico',label:'Diabetes'},
  {key:'acamado',flag:'acamado',label:'Acamado(a)'},
  {key:'domiciliado',flag:'domiciliado',label:'Domiciliado(a)'},
  {key:'cancer',flag:'oncologia',label:'Oncologia'},
  {key:'saude_mental',flag:'saude_mental',label:'Saúde mental'},
  {key:'deficiencia',flag:'pcd',label:'Pessoa com deficiência'},
  {key:'asma',flag:'asma',label:'Asma'},
  {key:'tabagista',flag:'tabagista',label:'Tabagismo'},
  {key:'alcool',flag:'alcool',label:'Uso de álcool'},
  {key:'outras_drogas',flag:'outrasDrogas',label:'Uso de outras drogas'}
];
const V42_API=API.replace('/acs-record-edit-v1','/acs-conditions-v42');
async function v42request(action,data){
  const token=accessKey();
  if(!token)throw Error('Abra o sistema no navegador autorizado.');
  const r=await fetch(V42_API,{method:'POST',headers:{'content-type':'application/json','x-acs-access':token},body:JSON.stringify({action,...data}),cache:'no-store',referrerPolicy:'no-referrer'});
  const j=await r.json().catch(()=>({error:'Resposta inválida do servidor.'}));
  if(!r.ok)throw Object.assign(Error(j.error||'Não foi possível realizar a operação.'),{status:r.status,code:j.code||''});
  return j;
}
function v42day(v){return v?String(v).slice(0,10):''}
function v42active(c){return ['ativa','latente','controlada'].includes(c.clinical_status)&&!c.ended_on}
function v42model(data){
  return V42_PRESETS.map(p=>{
    const keyed=(data.conditions||[]).filter(c=>c.condition_key===p.key&&v42active(c));
    const candidates=(data.conditions||[]).filter(c=>c.suggested_key===p.key&&v42active(c));
    const ambiguous=candidates.length>1||(candidates.length>0&&keyed.length>0);
    const unkeyed=!keyed.length&&candidates.length===1;
    const a=(keyed.length?keyed:candidates).slice().sort((x,y)=>String(y.recorded_on||'').localeCompare(String(x.recorded_on||''))||String(y.id).localeCompare(String(x.id)))[0];
    const flag=data.person.flags?.[p.flag]===true||(p.key==='saude_mental'&&data.person.flags?.saudeMental===true);
    return {...p,active:!!a||flag,legacy:flag&&!a,needsSync:!!a&&!flag,unkeyed,ambiguous,record:a||null,verification:['autorreferida','confirmada','nao_confirmada'].includes(a?.verification_status)?a.verification_status:'autorreferida',onset:v42day(a?.onset_on),dpp:v42day(a?.details?.expected_delivery_on),notes:String(a?.notes||'').trim()};
  });
}
function v42diff(model,items){
  const out=[];
  for(const m of model){
    const n=items.find(x=>x.key===m.key);if(!n||m.ambiguous)continue;
    if(n.active===m.active&&!n.regularize&&(!n.active||(n.verification===m.verification&&n.onset===m.onset&&n.dpp===m.dpp&&n.notes===m.notes)))continue;
    if((m.legacy||m.unkeyed)&&n.active&&!n.regularize)continue;
    out.push({key:m.key,active:n.active,verification_status:n.verification,onset_on:n.onset||null,expected_delivery_on:m.key==='gestante'?(n.dpp||null):null,ended_on:!n.active?(n.end||null):null,notes:n.notes||null,regularize:!!n.regularize});
  }
  return out;
}
async function conditionsSheet(personId){
  const s=sheet('<button class="x" data-audit-close aria-label="Voltar à ficha">×</button><h2>Condições e grupos prioritários · V42.2</h2><div class="audit-loading">Consultando cadastro…</div>');
  let data,model,saving=false,dirty=false;
  try{data=await v42request('current',{person_id:personId});model=v42model(data)}
  catch(e){s.box.querySelector('.audit-loading').textContent=e.message;return}
  if(!s.back.isConnected)return;
  const area=document.createElement('div');s.box.querySelector('.audit-loading')?.remove();s.box.appendChild(area);
  area.innerHTML='<div class="sub">'+esc(title(data.person.full_name))+' · Família '+esc(data.person.family_code||'')+'</div><div class="audit-note">Marque somente as condições informadas ou verificadas. Desmarcar encerra a condição, sem apagar o histórico. Datas desconhecidas podem ficar vazias.</div><div id="v42-list"></div><p id="v42-status" role="status" aria-live="polite" style="font-size:13px"></p><button class="audit-save" id="v42-save" disabled>Salvar e voltar à ficha</button><button class="btn soft block" id="v42-back" style="margin-top:10px">Voltar sem gravar</button><button class="btn soft block" id="v42-other" style="margin-top:10px">Outras condições / registros não padronizados</button><details style="margin-top:12px"><summary>Histórico de condições</summary><div id="v42-history"></div></details>';
  const list=area.querySelector('#v42-list'),save=area.querySelector('#v42-save'),status=area.querySelector('#v42-status');
  const hist=area.querySelector('#v42-history');
  for(const c of data.conditions||[]){
    const d=document.createElement('div');d.className='audit-condition';
    d.innerHTML='<b>'+esc(c.condition_name)+'</b><small>'+esc(c.clinical_status||'')+' · Registro: '+esc(v42day(c.recorded_on)||'não informado')+' · Início: '+esc(v42day(c.onset_on)||'não informado')+' · Término: '+esc(v42day(c.ended_on)||'não informado')+'</small>';
    hist.appendChild(d);
  }
  if(!hist.children.length)hist.textContent='Nenhuma condição estruturada.';
  function items(){return model.map(m=>{
    const r=list.querySelector('[data-v42-key="'+m.key+'"]');
    return {key:m.key,active:r.querySelector('.v42-check').checked,verification:r.querySelector('.v42-verify').value,onset:r.querySelector('.v42-onset').value,dpp:r.querySelector('.v42-dpp')?.value||'',end:r.querySelector('.v42-end').value,notes:r.querySelector('.v42-notes').value.trim(),regularize:r.querySelector('.v42-regularize')?.checked||false};
  })}
  function update(){const n=v42diff(model,items()).length;dirty=n>0;save.disabled=saving||!dirty;status.textContent=n?n+' alteração(ões) aguardando sua confirmação.':'Nenhuma alteração pendente.'}
  for(const m of model){
    const d=document.createElement('div');d.className='audit-condition';d.dataset.v42Key=m.key;
    const id='v42-'+m.key;
    d.innerHTML='<label style="display:flex;align-items:center;gap:10px;font-size:16px;font-weight:800;cursor:pointer"><input type="checkbox" class="v42-check" style="width:22px;height:22px;flex:0 0 auto" id="'+id+'"> <span>'+esc(m.label)+'</span></label>'+
      ((m.ambiguous)?'<div class="audit-note">Mais de um registro ativo corresponde a este marcador. Revise em Outras condições antes de editar.</div>':(m.legacy||m.needsSync||m.unkeyed)?'<div class="audit-note">'+(m.unkeyed?'Condição ativa já registrada, mas sem chave padronizada. Regularizar mantém a ficha, as datas e as observações existentes; para editar detalhes, reabra a ficha após salvar.':m.legacy?'Marcador legado sem condição ativa padronizada. Mantido até sua revisão explícita.':'Condição ativa sem marcador correspondente. Confirme a regularização para sincronizar.')+'</div><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" class="v42-regularize" style="width:20px;height:20px"> Sincronizar registro existente</label>':'')+
      '<details class="v42-details"><summary style="font-size:13px;color:#526176;cursor:pointer">Detalhes e datas</summary><div class="audit-grid"><div><label>Confirmação</label><select class="v42-verify"><option value="autorreferida">Autorreferida</option><option value="confirmada">Confirmada</option><option value="nao_confirmada">Não confirmada</option></select></div><div><label>Início (se conhecido)</label><input class="v42-onset" type="date"></div>'+
      (m.key==='gestante'?'<div><label>Data provável do parto (opcional)</label><input class="v42-dpp" type="date"></div>':'')+
      '<div class="v42-end-wrap" hidden><label>Encerramento (se conhecido)</label><input type="date" class="v42-end"></div></div><label>Observações</label><textarea class="v42-notes" rows="2" maxlength="1000"></textarea></details>';
    const chk=d.querySelector('.v42-check'),detail=d.querySelector('.v42-details'),end=d.querySelector('.v42-end-wrap'),reg=d.querySelector('.v42-regularize');
    chk.checked=m.active;d.querySelector('.v42-verify').value=['autorreferida','confirmada','nao_confirmada'].includes(m.verification)?m.verification:'autorreferida';
    d.querySelector('.v42-onset').value=m.onset;d.querySelector('.v42-notes').value=m.notes;
    if(d.querySelector('.v42-dpp'))d.querySelector('.v42-dpp').value=m.dpp;
    if(m.ambiguous){chk.disabled=true;d.querySelectorAll('select,input[type=date],textarea').forEach(x=>x.disabled=true)}
    if(m.unkeyed&&!m.ambiguous){d.querySelectorAll('.v42-verify,.v42-onset,.v42-dpp,.v42-notes').forEach(x=>x.disabled=true)}
    chk.onchange=()=>{end.hidden=chk.checked||!m.active;detail.open=true;if(reg&&!chk.checked)reg.checked=false;update()};
    if(reg)reg.onchange=()=>{if(reg.checked){chk.checked=true;end.hidden=true;detail.open=true}update()};
    d.querySelectorAll('select,input[type=date],textarea').forEach(x=>{x.oninput=update;x.onchange=update});
    list.appendChild(d);
  }
  const close=()=>{if(saving)return;if(!dirty||confirm('Descartar alterações não salvas?'))s.close()};
  area.querySelector('#v42-back').onclick=close;
  s.box.querySelector('[data-audit-close]').onclick=close;
  s.back.addEventListener('click',e=>{if(e.target===s.back){e.stopImmediatePropagation();close()}},true);
  area.querySelector('#v42-other').onclick=()=>{if(saving)return;if(dirty&&!confirm('Descartar alterações não salvas e abrir outras condições?'))return;s.close();legacyConditionsSheet(personId)};
  save.onclick=async()=>{
    if(saving)return;
    const changes=v42diff(model,items());if(!changes.length)return;
    if(!confirm('Confirma gravar '+changes.length+' alteração(ões) neste cadastro? O histórico será preservado.'))return;
    saving=true;save.disabled=true;save.textContent='Salvando…';status.textContent='Aguardando confirmação do Supabase.';
    let result;
    try{
      result=await v42request('save',{person_id:personId,snapshot:data.snapshot,changes});
      if(!result.ok)throw Error('Gravação não confirmada.');
    }catch(err){
      saving=false;save.textContent='Salvar e voltar à ficha';save.disabled=false;
      status.textContent=err.message+(err.code?' ['+err.code+']':'')+' Nenhuma gravação foi confirmada nesta tentativa.';
      if(err.code==='STALE_CONDITION'){
        save.disabled=true;
        const retry=document.createElement('button');retry.type='button';retry.className='btn soft block';retry.style.marginTop='10px';retry.textContent='Reabrir ficha atualizada';
        retry.onclick=()=>{s.close();conditionsSheet(personId)};status.after(retry);
      }
      return;
    }
    // Saving and refreshing are independent. A failed refresh must never be reported as a failed save.
    dirty=false;status.textContent='Gravação confirmada. Voltando à ficha…';save.textContent='Salvo ✓';
    const parent=Array.from(document.querySelectorAll('[data-person-record-id]')).find(x=>x.dataset.personRecordId===String(personId));
    try{
      await loadPopulation();
      await renderPage();
      parent?.closest('.back')?.remove();
      s.close();
      await openPerson(personId);
      toast('Condições salvas com sucesso.');
    }catch(err){
      saving=false;save.disabled=true;
      if(s.back.isConnected){status.textContent='Gravação confirmada. Não foi possível atualizar a tela; volte e abra a ficha novamente.';area.querySelector('#v42-back').textContent='Voltar à ficha'}
      else toast('Gravação confirmada. Abra a ficha novamente para atualizar a tela.');
    }
  };
  update();
}
async function setupPerson(modal){const marker=modal.querySelector('[data-person-record-id]');if(!marker||modal.dataset.auditPersonReady)return;modal.dataset.auditPersonReady='loading';try{const j=await api('person_get',{id:marker.dataset.personRecordId});const p=j.person;modal.__auditPerson=p;const grid=modal.querySelector('.grid-kpi');const birth=grid&&grid.querySelector('.kpi');if(birth){birth.classList.add('audit-editable');birth.setAttribute('role','button');birth.setAttribute('tabindex','0');birth.onclick=()=>personForm(modal.__auditPerson,true);birth.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();birth.click()}}}let tools=modal.querySelector('#audit-person-tools');if(!tools){tools=document.createElement('div');tools.id='audit-person-tools';tools.className='audit-tools';tools.innerHTML='<button class="btn soft" data-ae-person>✏️ Editar cadastro</button><button class="btn soft" data-ae-cond>🩺 Editar condições</button><button class="btn gray" data-ae-history>🕘 Histórico de alterações</button>';const firstSection=Array.from(modal.querySelectorAll('.section')).find(x=>(x.textContent||'').includes('Condições registradas'));if(firstSection)firstSection.insertAdjacentElement('beforebegin',tools);else modal.appendChild(tools)}tools.querySelector('[data-ae-person]').onclick=()=>personForm(modal.__auditPerson,false);tools.querySelector('[data-ae-cond]').onclick=()=>conditionsSheet(p.id);tools.querySelector('[data-ae-history]').onclick=()=>openHistory('person',p.id);modal.dataset.auditPersonReady='1'}catch(e){modal.dataset.auditPersonReady='error';console.error(e)}}
async function setupFamily(modal){const marker=modal.querySelector('[data-family-record-id]');if(!marker||modal.dataset.auditFamilyReady)return;modal.dataset.auditFamilyReady='loading';try{const j=await api('family_get',{id:marker.dataset.familyRecordId});const f=j.family;modal.__auditFamily=f;let tools=modal.querySelector('#audit-family-tools');if(!tools){tools=document.createElement('div');tools.id='audit-family-tools';tools.className='audit-tools';tools.innerHTML='<button class="btn soft" data-af-edit>✏️ Editar dados da família</button><button class="btn gray" data-af-history>🕘 Histórico de alterações</button>';const geo=modal.querySelector('.geo-panel');if(geo)geo.insertAdjacentElement('afterend',tools);else modal.appendChild(tools)}tools.querySelector('[data-af-edit]').onclick=()=>familyForm(modal.__auditFamily);tools.querySelector('[data-af-history]').onclick=()=>openHistory('family',f.id);modal.dataset.auditFamilyReady='1'}catch(e){modal.dataset.auditFamilyReady='error';console.error(e)}}
function scan(){document.querySelectorAll('.modal [data-person-record-id]').forEach(x=>setupPerson(x.closest('.modal')));document.querySelectorAll('.modal [data-family-record-id]').forEach(x=>setupFamily(x.closest('.modal')))}
style();new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true});scan();
})();