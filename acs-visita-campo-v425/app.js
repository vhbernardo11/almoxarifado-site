(()=>{
'use strict';
const FAST='https://pvwqxpqetdxtmqqypqjk.supabase.co/functions/v1/acs-patient-fast';
const API='https://pvwqxpqetdxtmqqypqjk.supabase.co/functions/v1/acs-visita-api';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const qs=new URL(location.href).searchParams;
let key=qs.get('k')||localStorage.getItem('esf06_visit_key')||'';
if(qs.get('k')) localStorage.setItem('esf06_visit_key',key);
if(qs.has('k')){const clean=new URL(location.href);clean.searchParams.delete('k');history.replaceState(null,'',clean.pathname+clean.search+clean.hash)}
const personId=qs.get('person')||'';
const agendaId=qs.get('agenda')||'';
const routeDate=qs.get('date')||'';
let plannedReason=agendaId?'Atividade do roteiro vinculada. Confira a realização antes de concluir.':'';
const todayLocal=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'});
const source=qs.get('source')||'Gestão ACS 360';
const root=document.getElementById('root');
const topStatus=document.getElementById('top-status');
const backBtn=document.getElementById('back');
const state={person:null,family:null,members:[],selected:new Set(),scope:'individual',date:agendaId&&/^\d{4}-\d{2}-\d{2}$/.test(routeDate)?routeDate:todayLocal(),completeAgenda:false,time:'',generalNotes:'',member:{},groupId:crypto.randomUUID(),saving:false,signature:false,canvas:null,ctx:null};
state.time=(()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')})();

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title=v=>String(v||'').toLowerCase().replace(/(^|\s)\S/g,m=>m.toUpperCase());
const age=v=>{if(!v)return null;const b=new Date(String(v).slice(0,10)+'T12:00:00'),n=new Date();let a=n.getFullYear()-b.getFullYear();const m=n.getMonth()-b.getMonth();if(m<0||(m===0&&n.getDate()<b.getDate()))a--;return a};
const fmt=v=>{if(!v)return'—';const p=String(v).slice(0,10).split('-');return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:String(v)};
function toast(msg,type=''){const t=document.getElementById('toast');t.textContent=msg;t.className='toast '+type;clearTimeout(toast._t);toast._t=setTimeout(()=>t.className='toast hidden',4200)}
function goBack(){const u=new URL('../esf06-producao/v425.html',location.href);if(agendaId&&/^\d{4}-\d{2}-\d{2}$/.test(routeDate))u.searchParams.set('route',routeDate);location.href=u.href}
backBtn.onclick=goBack;

async function getJson(url,timeout=7000){const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);try{const r=await window.ACS42Offline.read(url,key,{cache:'no-store',signal:c.signal,referrerPolicy:'no-referrer'});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||`Erro ${r.status}`);return j}catch(e){if(e.name==='AbortError')throw new Error('A conexão demorou demais. Tente novamente.');throw e}finally{clearTimeout(timer)}}
async function postApi(api,body,timeout=9000){const u=new URL(API);u.searchParams.set('api',api);u.searchParams.set('k',key);const c=new AbortController(),timer=setTimeout(()=>c.abort(),timeout);try{const r=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:c.signal,cache:'no-store'});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||`Erro ${r.status}`);return j}catch(e){if(e.name==='AbortError')throw new Error('O salvamento demorou demais. Verifique a internet e tente novamente.');throw e}finally{clearTimeout(timer)}}
function detailUrl(){const u=new URL(FAST);u.searchParams.set('api','detail');u.searchParams.set('k',key);u.searchParams.set('id',personId);return u}
function familyUrl(){const u=new URL(API);u.searchParams.set('api','family_members');u.searchParams.set('k',key);u.searchParams.set('person_id',personId);return u}

function flags(m){const f=m.flags||{},out=[];if(f.hipertenso)out.push('Hipertensão');if(f.diabetico)out.push('Diabetes');if(f.gestante&&age(m.birth_date)>=10)out.push('Gestante');if(f.acamado)out.push('Acamado');if(f.domiciliado)out.push('Domiciliado');if(f.oncologia)out.push('Câncer');if(f.pcd)out.push('PCD');if(f.saudeMental||f.saude_mental)out.push('Saúde mental');const a=age(m.birth_date);if(a!=null&&a<2)out.push('Criança < 2 anos');else if(a!=null&&a<10)out.push('Criança');if(a!=null&&a>=60)out.push('Pessoa idosa');return [...new Set(out)]}
function followups(m){const f=m.flags||{},a=age(m.birth_date),x=[];if(f.hipertenso)x.push('Pessoa com hipertensão');if(f.diabetico)x.push('Pessoa com diabetes');if(f.gestante&&a>=10)x.push('Gestante');if(f.acamado||f.domiciliado)x.push('Domiciliados/acamados');if(f.oncologia)x.push('Pessoa com câncer');if(f.pcd)x.push('Pessoa em reabilitação ou com deficiência');if(f.saudeMental||f.saude_mental)x.push('Saúde mental');if(a!=null&&a<10)x.push('Criança');if(a!=null&&a>=60)x.push('Pessoa idosa');return x}
function newMember(m){return{outcome:'Visita realizada',motives:new Set(['Acompanhamento']),follow:new Set(followups(m)),active:new Set(),notes:'',support:{},weight:'',height:'',bp:'',temperature:'',glucose:'',glucoseMoment:''}}

const Q={
 general:[['mudanca_saude','Houve alguma mudança importante na saúde desde a última visita?'],['urgencia_internacao','Teve ida à urgência, pronto atendimento ou internação recentemente?'],['medicamentos_mudanca','Houve mudança, falta ou dificuldade com medicamentos?'],['acesso_servico','Há dificuldade para chegar a consultas, exames ou retirar medicamentos?'],['retorno_equipe','Precisa de retorno da equipe de saúde?']],
 htn:[['hta_medicacao','Está conseguindo usar os medicamentos da pressão como orientado?'],['hta_pa_recente','Mediu a pressão recentemente?'],['hta_sintomas','Teve tontura, desmaio, falta de ar ou dor no peito recentemente?']],
 dm:[['dm_medicacao','Está conseguindo usar os medicamentos/insulina como orientado?'],['dm_glicemia','Tem medida recente de glicemia ou HbA1c?'],['dm_pes','Tem ferida, bolha, dor ou alteração nos pés?']],
 pregnant:[['gest_pre_natal','Está realizando o pré-natal?'],['gest_proxima','Sabe quando será a próxima consulta?'],['gest_exames_vacinas','Há exame ou vacina do pré-natal pendente?'],['gest_alerta','Teve sangramento, perda de líquido, dor forte ou outro sinal de alerta?']],
 child2:[['c2_vacina','A vacinação está em dia segundo a caderneta?'],['c2_crescimento','Está acompanhando peso e crescimento?'],['c2_alimentacao','Há alguma dificuldade com amamentação ou alimentação?'],['c2_desenvolvimento','A família percebe alguma preocupação com o desenvolvimento?']],
 child:[['cr_vacina','A vacinação está em dia segundo a caderneta?'],['cr_escola','Há alguma dificuldade importante na escola, alimentação ou sono?'],['cr_desenvolvimento','Há alguma preocupação com crescimento ou desenvolvimento?']],
 elderly:[['id_quedas','Teve queda nos últimos 12 meses?'],['id_autonomia','Apareceu nova dificuldade para banho, vestir-se, caminhar, cozinhar ou cuidar dos remédios?'],['id_memoria','A família percebeu piora de memória ou confusão?'],['id_medicamentos','Houve mudança importante ou dificuldade com medicamentos?']],
 home:[['dom_cuidador','Há cuidador ou apoio suficiente no domicílio?'],['dom_pele','Há ferida, lesão de pele ou risco de pressão?'],['dom_mobilidade','Houve piora de mobilidade ou necessidade de equipamento/apoio?']]
};
function questions(m){const f=m.flags||{},a=age(m.birth_date),out=[...Q.general];if(f.hipertenso)out.push(...Q.htn);if(f.diabetico)out.push(...Q.dm);if(f.gestante&&a>=10)out.push(...Q.pregnant);if(a!=null&&a<2)out.push(...Q.child2);else if(a!=null&&a<10)out.push(...Q.child);if(a!=null&&a>=60)out.push(...Q.elderly);if(f.acamado||f.domiciliado)out.push(...Q.home);return out}
function hints(m){const f=m.flags||{},a=age(m.birth_date),x=[];if(f.hipertenso)x.push('Conferir PA, uso de medicamentos e acompanhamento periódico.');if(f.diabetico)x.push('Conferir glicemia/HbA1c quando disponíveis e cuidados com os pés.');if(f.gestante&&a>=10)x.push('Conferir pré-natal, exames, vacinação e necessidade de retorno da equipe.');if(a!=null&&a<2)x.push('Conferir puericultura, crescimento e vacinação.');if(a!=null&&a>=60)x.push('Conferir quedas, autonomia, medicamentos e vacinação.');return x}

function memberSelector(){const primary=state.person;return `<section class="card"><div class="section-title"><div><h2>👨‍👩‍👧‍👦 Quem participou?</h2><small>Uma, algumas ou todas as pessoas da casa.</small></div></div><div class="tools"><button class="tool-btn" data-select="primary">Só ${esc((primary.full_name||'Paciente').split(' ')[0])}</button><button class="tool-btn" data-select="all">Todos da casa</button><button class="tool-btn" data-select="clear">Limpar</button></div><div class="member-list">${state.members.map(m=>{const on=state.selected.has(m.id),a=age(m.birth_date);return `<label class="member ${on?'selected':''}"><input type="checkbox" data-member="${m.id}" ${on?'checked':''}><span class="member-main"><b>${esc(title(m.full_name))}${m.id===personId?' · paciente em foco':''}</b><small>${esc(m.relationship||m.role||'Membro')}${a!=null?' · '+a+' anos':''} · última visita ${fmt(m.last_visit)}</small><span class="tags">${flags(m).map(x=>`<i class="tag">${esc(x)}</i>`).join('')}</span></span></label>`}).join('')}</div><div class="notice info">Uma única ida ao domicílio, com um registro para cada pessoa selecionada e seu desfecho. Marque apenas quem efetivamente participou.</div></section>`}
function scopeCard(){return `<section class="card"><div class="section-title"><h2>🏠 Tipo da abordagem</h2></div><div class="scope-grid"><button class="scope-btn ${state.scope==='individual'?'active':''}" data-scope="individual"><b>Acompanhei pessoa(s)</b><span>Condição de saúde, busca ativa, orientação ou acompanhamento individual.</span></button><button class="scope-btn ${state.scope==='family'?'active':''}" data-scope="family"><b>Visita periódica da família</b><span>Abordagem familiar de rotina, sem acompanhamento específico.</span></button></div></section>`}
function generalCard(){return `<section class="card"><div class="section-title"><h2>🗓️ Dados da visita</h2></div>${plannedReason?`<div class="reason"><span class="eyebrow">Motivo programado</span><div>${esc(plannedReason)}</div></div>`:''}<div class="grid2" style="margin-top:14px"><div><label class="field">Data</label><input id="visit-date" type="date" value="${state.date}" ${agendaId?"readonly":""}></div><div><label class="field">Hora</label><input id="visit-time" type="time" value="${state.time}"></div></div><div style="margin-top:12px"><label class="field">Observações gerais da ida à casa</label><textarea id="general-notes" placeholder="Contexto familiar, orientações gerais, pendências, encaminhamentos ou necessidade de retorno…">${esc(state.generalNotes)}</textarea></div></section>`}
function chips(items,set,type,id){return `<div class="chips">${items.map(x=>`<button type="button" class="chip ${set.has(x)?'active':''}" data-chip="${type}" data-id="${id}" data-value="${esc(x)}">${esc(x)}</button>`).join('')}</div>`}
function supportBlock(m,s){const q=questions(m);if(!q.length)return'';return `<div class="support"><h4>💬 Perguntas de apoio</h4><p>Mostradas pelo perfil desta pessoa. Não substituem avaliação clínica.</p>${q.map(([slug,label])=>`<div class="q"><label>${esc(label)}</label><button type="button" class="yn ${s.support[slug]==='Sim'?'active':''}" data-support="${slug}" data-id="${m.id}" data-value="Sim">Sim</button><button type="button" class="yn ${s.support[slug]==='Não'?'active':''}" data-support="${slug}" data-id="${m.id}" data-value="Não">Não</button><button type="button" class="yn ${s.support[slug]==='N/I'?'active':''}" data-support="${slug}" data-id="${m.id}" data-value="N/I">N/I</button></div>`).join('')}</div>`}
function personBlock(m,i){const s=state.member[m.id],hs=hints(m);const motives=['Cadastramento/Atualização','Busca ativa','Acompanhamento','Egresso de internação','Orientação/Prevenção','Outros'];const follow=['Gestante','Puérpera','Recém-nascido','Criança','Pessoa com hipertensão','Pessoa com diabetes','Pessoa com asma','Pessoa com DPOC/enfisema','Pessoa com câncer','Pessoa com outras doenças crônicas','Pessoa em reabilitação ou com deficiência','Pessoa com hanseníase','Pessoa com tuberculose','Sintomáticos respiratórios','Tabagista','Domiciliados/acamados','Condições de vulnerabilidade social','Saúde mental','Usuário de álcool','Usuário de outras drogas','Pessoa idosa'];return `<div class="person-block" data-person-block="${m.id}"><div class="person-head"><div class="number">${i+1}</div><div><h3>${esc(title(m.full_name))}</h3><p>${age(m.birth_date)!=null?age(m.birth_date)+' anos · ':''}última visita ${fmt(m.last_visit)}</p><span class="tags">${flags(m).map(x=>`<i class="tag">${esc(x)}</i>`).join('')}</span></div></div>${hs.map(x=>`<div class="indicator">🎯 ${esc(x)}</div>`).join('')}<div class="block"><label>Desfecho</label><div class="outcomes">${['Visita realizada','Visita recusada','Ausente'].map(x=>`<button type="button" class="chip outcome ${s.outcome===x?'active':''}" data-outcome="${m.id}" data-value="${x}">${x}</button>`).join('')}</div></div><div class="block"><label>Motivo(s)</label>${chips(motives,s.motives,'motive',m.id)}</div>${s.motives.has('Busca ativa')?`<div class="block"><label>Busca ativa</label>${chips(['Consulta','Exame','Vacina','Condicionalidades do Bolsa Família'],s.active,'active',m.id)}</div>`:''}${s.motives.has('Acompanhamento')?`<div class="block"><label>Acompanhamento</label>${chips(follow,s.follow,'follow',m.id)}</div>`:''}<details class="block"><summary><b>📏 Medidas coletadas</b></summary><div class="grid2" style="margin-top:10px"><div><label class="field">Peso (kg)</label><input data-field="weight" data-id="${m.id}" value="${esc(s.weight)}"></div><div><label class="field">Altura (cm)</label><input data-field="height" data-id="${m.id}" value="${esc(s.height)}"></div><div><label class="field">Pressão arterial</label><input data-field="bp" data-id="${m.id}" value="${esc(s.bp)}" placeholder="120/80"></div><div><label class="field">Temperatura (°C)</label><input data-field="temperature" data-id="${m.id}" value="${esc(s.temperature)}"></div><div><label class="field">Glicemia</label><input data-field="glucose" data-id="${m.id}" value="${esc(s.glucose)}"></div><div><label class="field">Momento</label><select data-field="glucoseMoment" data-id="${m.id}"><option value="">Não informado</option>${['Jejum','Pós-prandial','Pré-prandial','Não especificado'].map(x=>`<option ${s.glucoseMoment===x?'selected':''}>${x}</option>`).join('')}</select></div></div></details>${supportBlock(m,s)}<div class="block"><label>📝 Observações desta pessoa</label><textarea data-field="notes" data-id="${m.id}" placeholder="Informações específicas desta pessoa…">${esc(s.notes)}</textarea></div></div>`}
function interviewCard(){const selected=state.members.filter(m=>state.selected.has(m.id));if(state.scope==='family')return `<section class="card"><div class="section-title"><h2>🏡 Visita periódica familiar</h2></div><div class="notice info">Cada participante selecionado terá seu próprio registro, vinculado à mesma visita familiar. Para ausência ou recusa, selecione apenas o paciente em foco.</div><div class="block"><label>Desfecho da visita</label><div class="outcomes">${['Visita realizada','Visita recusada','Ausente'].map(x=>`<button type="button" class="chip outcome ${state.member[personId].outcome===x?'active':''}" data-family-outcome="${x}">${x}</button>`).join('')}</div></div></section>`;return `<section class="card"><div class="section-title"><div><h2>📝 Entrevista individual</h2><small>${selected.length} pessoa(s) selecionada(s)</small></div></div>${selected.map(personBlock).join('')}</section>`}
function signatureCard(){const selected=state.members.filter(m=>state.selected.has(m.id));return `<section class="card"><div class="section-title"><h2>✍️ Assinatura</h2><small>Opcional</small></div><label class="field">Quem assina?</label><select id="signer"><option value="">Sem assinatura</option>${selected.map(m=>`<option value="${esc(m.full_name)}">${esc(title(m.full_name))}</option>`).join('')}<option value="__other">Outra pessoa responsável</option></select><div id="other-wrap" class="hidden" style="margin-top:10px"><label class="field">Nome</label><input id="other-signer" type="text"></div><div class="signbox"><canvas id="signature"></canvas></div><div class="tools"><button type="button" class="tool-btn" id="clear-sign">Limpar assinatura</button></div></section>`}
function render(){const p=state.person,f=state.family;topStatus.textContent=`Família ${f?.family_code||p.family_code||'—'}`;root.innerHTML=`<section class="card hero-card"><div class="eyebrow">Paciente em foco</div><h1>${esc(title(p.full_name))}</h1><div class="muted">Família ${esc(f?.family_code||p.family_code||'—')} · ${age(p.birth_date)!=null?age(p.birth_date)+' anos':'idade sem dado'}</div><div class="address">📍 ${esc([f?.street,f?.number,f?.neighborhood].filter(Boolean).join(', ')||'Endereço sem dado')}</div>${plannedReason?`<div class="reason"><b>${esc(plannedReason)}</b></div>`:''}</section>${memberSelector()}${scopeCard()}${generalCard()}${interviewCard()}${agendaId?`<section class="card"><label class="member"><input type="checkbox" id="confirm-agenda" ${state.completeAgenda?'checked':''}><span class="member-main"><b>Concluir esta atividade do roteiro</b><small>Marque somente se a atividade planejada foi efetivamente realizada (inclusive a entrega física, quando for o caso).</small></span></label></section>`:''}${signatureCard()}<div style="height:40px"></div><div class="footer"><div class="footer-inner"><button class="btn secondary" id="cancel">Voltar</button><button class="btn primary" id="save">Salvar visita</button></div></div>`;bind();initSignature()}
function bind(){const ca=document.getElementById('confirm-agenda');if(ca)ca.onchange=()=>state.completeAgenda=ca.checked;document.getElementById('cancel').onclick=goBack;document.getElementById('save').onclick=saveVisit;document.getElementById('visit-date').onchange=e=>state.date=e.target.value;document.getElementById('visit-time').onchange=e=>state.time=e.target.value;document.getElementById('general-notes').oninput=e=>state.generalNotes=e.target.value;document.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{if(b.dataset.select==='primary')state.selected=new Set([personId]);if(b.dataset.select==='all')state.selected=new Set(state.members.map(m=>m.id));if(b.dataset.select==='clear')state.selected=new Set();render()});document.querySelectorAll('[data-member]').forEach(x=>x.onchange=()=>{x.checked?state.selected.add(x.dataset.member):state.selected.delete(x.dataset.member);render()});document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{state.scope=b.dataset.scope;render()});document.querySelectorAll('[data-outcome]').forEach(b=>b.onclick=()=>{state.member[b.dataset.outcome].outcome=b.dataset.value;render()});document.querySelectorAll('[data-family-outcome]').forEach(b=>b.onclick=()=>{state.member[personId].outcome=b.dataset.familyOutcome;render()});document.querySelectorAll('[data-chip]').forEach(b=>b.onclick=()=>{const s=state.member[b.dataset.id],map={motive:'motives',follow:'follow',active:'active'},set=s[map[b.dataset.chip]],v=b.dataset.value;set.has(v)?set.delete(v):set.add(v);render()});document.querySelectorAll('[data-support]').forEach(b=>b.onclick=()=>{state.member[b.dataset.id].support[b.dataset.support]=b.dataset.value;render()});document.querySelectorAll('[data-field]').forEach(x=>{x.oninput=x.onchange=()=>state.member[x.dataset.id][x.dataset.field]=x.value});document.getElementById('signer').onchange=e=>document.getElementById('other-wrap').classList.toggle('hidden',e.target.value!=='__other');document.getElementById('clear-sign').onclick=clearSignature}
function initSignature(){const c=document.getElementById('signature');if(!c)return;state.canvas=c;const dpr=Math.max(1,devicePixelRatio||1),r=c.getBoundingClientRect();c.width=Math.round(r.width*dpr);c.height=Math.round(r.height*dpr);const x=c.getContext('2d');state.ctx=x;x.scale(dpr,dpr);x.lineWidth=2.4;x.lineCap='round';x.strokeStyle='#16223a';state.signature=false;let down=false,last=null;const point=e=>{const rr=c.getBoundingClientRect();return{x:e.clientX-rr.left,y:e.clientY-rr.top}};c.onpointerdown=e=>{down=true;last=point(e);c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(!down)return;const p=point(e);x.beginPath();x.moveTo(last.x,last.y);x.lineTo(p.x,p.y);x.stroke();last=p;state.signature=true};c.onpointerup=c.onpointercancel=()=>{down=false;last=null}}
function clearSignature(){if(state.ctx&&state.canvas){state.ctx.clearRect(0,0,state.canvas.width,state.canvas.height);state.signature=false}}
function signer(){const s=document.getElementById('signer')?.value||'';if(s==='__other')return document.getElementById('other-signer')?.value.trim()||'';return s}
function validate(){if(!state.selected.size||!state.selected.has(personId))return'Selecione o paciente em foco e somente os participantes.';if(state.scope==='family'&&state.member[personId].outcome!=='Visita realizada'&&state.selected.size!==1)return'Para ausência ou recusa, mantenha apenas o paciente em foco.';if(agendaId&&state.completeAgenda&&state.member[personId].outcome!=='Visita realizada')return'Não conclua a atividade se o paciente estiver ausente ou recusar a visita.';if(state.date>todayLocal())return'A data da visita não pode estar no futuro.';if(state.scope==='individual'){for(const m of state.members.filter(x=>state.selected.has(x.id))){const s=state.member[m.id];if(!s.outcome)return`Informe o desfecho de ${title(m.full_name)}.`;if(!s.motives.size)return`Marque pelo menos um motivo para ${title(m.full_name)}.`;if(s.motives.has('Busca ativa')&&!s.active.size)return`Informe a busca ativa de ${title(m.full_name)}.`}}return''}
function answersFor(m){const s=state.member[m.id];return{visit_scope:state.scope,official_visit:{outcome:s.outcome,motives:[...s.motives],active_search:[...s.active],followup:[...s.follow],measurements:{weight:s.weight||null,height:s.height||null,blood_pressure:s.bp||null,temperature:s.temperature||null,glucose:s.glucose||null,glucose_moment:s.glucoseMoment||null}},support_questions:s.support,member_notes:s.notes||null,general_notes:state.generalNotes||null,visit_group_id:state.groupId,selected_family_members:[...state.selected],planned_reason:plannedReason||null,standalone_visit_version:'42.4'}}
function saving(on){document.querySelector('.saving-mask')?.remove();if(!on)return;const d=document.createElement('div');d.className='saving-mask';d.innerHTML='<div class="saving-box"><div class="spinner"></div><b>Salvando visita…</b></div>';document.body.appendChild(d)}
async function saveVisit(){
 const problem=validate();if(problem)return toast(problem,'err');
 if(state.saving)return;
 const selected=state.members.filter(m=>state.selected.has(m.id));
 const msg=state.scope==='family'?'Desfecho familiar: '+state.member[personId].outcome: 'Os desfechos individuais serão gravados como selecionados.';
 if(!confirm('Confirma o registro de '+selected.length+' pessoa(s) nesta abordagem? '+msg+(state.completeAgenda?' A atividade vinculada será concluída.':'')))return;
 state.saving=true;saving(true);
 try{
  const sig=state.signature?state.canvas.toDataURL('image/png'):null;
  const payload={group_id:state.groupId,person_id:personId,agenda_item_id:agendaId||null,visit_date:state.date,visit_time:state.time||null,scope:state.scope,confirm_visit:true,complete_agenda:!!(agendaId&&state.completeAgenda),general_notes:state.generalNotes||null,signature_data:sig,signer_name:signer()||null,members:selected.map(m=>({person_id:m.id,outcome:state.scope==='family'?state.member[personId].outcome:state.member[m.id].outcome,notes:state.scope==='family'?null:state.member[m.id].notes||null,answers:state.scope==='individual'?answersFor(m):null,questionnaire_snapshot:state.scope==='individual'?questions(m).map(([slug,label])=>({slug,label,source:'visita-campo-v42.4'})):[]}))};
  const j=await window.ACS42Offline.submit(payload,key);
  if(j.queued){showQueued();return}
  if(!j.ok||j.records!==selected.length||payload.complete_agenda&&!j.agenda_completed)throw new Error('A gravação completa não foi confirmada. Confira o histórico antes de repetir.');
  showSuccess(j.records,j.agenda_completed);
 }catch(e){toast(e?.message||'Não foi possível salvar a visita.','err')}
 finally{state.saving=false;saving(false)}
}
function showQueued(){
 topStatus.textContent='Aguardando sincronização';
 root.innerHTML='<section class="success-card"><div class="check">📡</div><h2>Salvo neste aparelho</h2>'+
 '<p>O registro está aguardando internet para ser enviado. Ainda não é uma gravação confirmada no Supabase.</p>'+
 '<p class="muted">Não apague os dados do navegador antes de sincronizar.</p>'+
 '<button class="btn primary" id="return-route">Voltar ao roteiro</button></section>';
 document.getElementById('return-route').onclick=goBack;
}
function showSuccess(count,closed){topStatus.textContent='Visita salva';root.innerHTML=`<section class="success-card"><div class="check">✅</div><h2>Visita registrada · V42.5</h2><p>${count} registro(s) individual(is) confirmados pelo Supabase, vinculados à mesma ida.</p>${agendaId?`<p class="muted">${closed?'Atividade do roteiro concluída.':'Atividade do roteiro permanece pendente.'}</p>`:''}<p class="muted">MIKA/e-SUS: lançamento oficial não realizado por este salvamento.</p><button class="btn primary" id="return-route">Voltar ao roteiro</button></section>`;document.getElementById('return-route').onclick=goBack}
function showError(msg){topStatus.textContent='Não foi possível abrir';root.innerHTML=`<section class="error-card"><h2>Não consegui abrir esta visita</h2><p>${esc(msg)}</p><div class="error-actions"><button class="btn secondary" id="try-again">Tentar novamente</button><button class="btn primary" id="go-route">Voltar ao roteiro</button></div></section>`;document.getElementById('try-again').onclick=init;document.getElementById('go-route').onclick=goBack}

function recoverAccess(message=''){
 topStatus.textContent='Acesso pessoal';
 root.innerHTML='<section class="card" style="margin-top:24px"><span class="eyebrow">Gestão ACS 360 · V42.5</span>'+
  '<h2>Acesso à visita domiciliar</h2><p class="muted">Informe a sua chave pessoal de acesso para continuar neste aparelho. Não é a senha do e-SUS ou do MIKA.</p>'+
  (message?'<div class="notice warn">'+esc(message)+'</div>':'')+
  '<label class="field" for="access-key">Chave pessoal</label>'+
  '<input id="access-key" type="password" autocomplete="off" spellcheck="false" placeholder="Cole sua chave de acesso">'+
  '<button type="button" id="unlock-visit" class="btn primary" style="margin-top:12px;width:100%">Acessar o ACS 360</button>'+
  '<p class="muted" style="font-size:12px;margin-top:12px">A chave fica armazenada neste navegador. Não compartilhe capturas que mostrem sua chave.</p>'+
  '<button type="button" id="open-main" class="btn secondary" style="width:100%">Abrir sistema principal</button></section>';
 document.getElementById('open-main').onclick=goBack;
 document.getElementById('unlock-visit').onclick=async()=>{
  const candidate=document.getElementById('access-key').value.trim();
  if(candidate.length<24)return toast('Informe sua chave pessoal completa.','err');
  const btn=document.getElementById('unlock-visit');btn.disabled=true;btn.textContent='Conferindo acesso…';
  try{
   const u=new URL(API);u.searchParams.set('api','profile');u.searchParams.set('k',candidate);
   await getJson(u,9000);
   key=candidate;
   localStorage.setItem('esf06_visit_key',key);
   const clean=new URL(location.href);
   if(clean.searchParams.has('k')){clean.searchParams.delete('k');history.replaceState(null,'',clean.pathname+clean.search+clean.hash)}
   init();
  }catch(e){toast(e.message||'Acesso não reconhecido.','err');btn.disabled=false;btn.textContent='Acessar o ACS 360'}
 };
}
async function choosePatient(){
 topStatus.textContent='Escolher paciente';
 root.innerHTML='<section class="card" style="margin-top:12px"><span class="eyebrow">Gestão ACS 360 · V42.5</span>'+
  '<h1 style="margin:8px 0 8px">Visita domiciliar</h1>'+
  '<p class="muted">Pesquise uma pessoa cadastrada para abrir a visita dela e dos integrantes da família.</p>'+
  '<label class="field" for="field-search">Buscar paciente</label>'+
  '<input id="field-search" type="search" autocapitalize="words" placeholder="Digite pelo menos 2 letras do nome">'+
  '<div id="field-patient-results" style="margin-top:14px" aria-live="polite"><div class="notice info">Digite um nome para procurar.</div></div>'+
  '<button type="button" id="field-main" class="btn secondary" style="margin-top:14px;width:100%">Abrir Gestão ACS 360 principal</button></section>';
 document.getElementById('field-main').onclick=goBack;
 const search=document.getElementById('field-search'),results=document.getElementById('field-patient-results');
 let timer=0,sequence=0;
 search.oninput=()=>{
  clearTimeout(timer);const q=search.value.trim(),n=++sequence;
  if(q.length<2){results.innerHTML='<div class="notice info">Digite pelo menos 2 letras.</div>';return}
  results.innerHTML='<div class="notice info">Procurando…</div>';
  timer=setTimeout(async()=>{
   const u=new URL(API);u.searchParams.set('api','patients');u.searchParams.set('q',q);
   u.searchParams.set('limit','30');u.searchParams.set('k',key);
   try{
    const data=await getJson(u,10000);
    if(n!==sequence)return;
    const rows=(data.rows||[]).filter(p=>UUID.test(String(p.id||'')));
    if(!rows.length){results.innerHTML='<div class="notice warn">Nenhum paciente encontrado. Confira a grafia.</div>';return}
    results.innerHTML=rows.map(p=>'<div class="member" style="margin:8px 0;align-items:center">'+
      '<div class="member-main"><b>'+esc(title(p.full_name))+'</b>'+
      '<small>Família '+esc(p.family_code||'—')+'</small></div>'+
      '<button type="button" class="btn primary" data-pick-person="'+esc(p.id)+'">Visitar</button></div>').join('')+
      (rows.length>=30?'<div class="notice info">Mostrando os primeiros 30 resultados. Refine a busca.</div>':'');
    results.querySelectorAll('[data-pick-person]').forEach(b=>b.onclick=()=>{
      const u=new URL(location.href);u.searchParams.set('person',b.dataset.pickPerson);u.searchParams.delete('k');location.href=u.href;
    });
   }catch(e){
    if(n!==sequence)return;
    if(/acesso inv[aá]lido|401/i.test(e.message||'')){key='';localStorage.removeItem('esf06_visit_key');recoverAccess('Sua chave precisa ser validada novamente.')}
    else results.innerHTML='<div class="notice warn">'+esc(e.message||'Não foi possível pesquisar.')+'</div>';
   }
  },300);
 };
 search.focus();
}
async function init(){if(!key)return recoverAccess();window.ACS42Offline.start(key);if(agendaId&&(!UUID.test(agendaId)||!/^\d{4}-\d{2}-\d{2}$/.test(routeDate)))return showError('Atividade do roteiro inválida. Volte ao roteiro e abra novamente.');if(!personId)return choosePatient();if(!UUID.test(personId))return showError('O paciente não foi identificado corretamente.');root.innerHTML='<section class="boot"><div class="spinner"></div><h2>Abrindo visita…</h2><p>Carregando paciente e família.</p></section>';topStatus.textContent='Carregando paciente e família…';try{const [d,f]=await Promise.all([getJson(detailUrl()),getJson(familyUrl())]);if(!d.person)throw new Error('Paciente não localizado.');if(agendaId){try{const u=new URL('https://pvwqxpqetdxtmqqypqjk.supabase.co/functions/v1/acs-planner-v32');u.searchParams.set('api','route');u.searchParams.set('date',routeDate);u.searchParams.set('k',key);const plan=await getJson(u,6500);const item=(plan.rows||[]).find(x=>String(x.id)===agendaId&&String(x.person_id)===personId);if(!item)return showError('O item já foi concluído ou não pertence a este roteiro. Atualize a agenda.');plannedReason=item.reason||plannedReason}catch(e){plannedReason+=' Não foi possível conferir a descrição atual no servidor.'}}state.person=d.person;state.family=f.family;state.members=f.rows||[];if(!state.members.some(m=>m.id===personId))state.members.unshift(d.person);state.selected=new Set([personId]);state.member={};state.members.forEach(m=>state.member[m.id]=newMember(m));render()}catch(e){if(/acesso inv[aá]lido|401/i.test(e.message||'')){key='';localStorage.removeItem('esf06_visit_key');recoverAccess('Sua chave precisa ser validada novamente.')}else showError(e.message||'Falha ao carregar a família.')}}
init();
})();