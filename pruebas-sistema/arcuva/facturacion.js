// ARCUVA / pruebas — V22: formulario personal, clientes, borradores e historial fiscal; autorización V21 conservada.
(()=>{
'use strict';
const base=window.ArcuvaPortalBase,root=document.getElementById('facturacionRoot');
if(!base||!root)return;
const EMP='b59ddc55-40f0-48d0-842a-2bee9ea26a41',TABLE='pruebas_arcuva_facturacion_borradores';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pesos=n=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'}).format(n);
const money=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
const dateToday=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
let expRecord=null,expChecked=false,expBusy=false,qrLoading=null,homoHistory=null,homoHistoryBusy=false;
let clients=[],campaigns=[],drafts=[],items=[],currentId=null,ready=false,busy=false,baseline='',isDirty=false;
function formSnapshot(){return JSON.stringify({cliente:$('factCliente')?.value||'',campanias:selectedCampaignIds(),tipo:$('factTipo')?.value||'',fecha:$('factFecha')?.value||'',items});}
function rememberSaved(){baseline=formSnapshot();isDirty=false;updateDirty();}
function updateDirty(){if(!ready)return;isDirty=formSnapshot()!==baseline;const indicator=$('factDirty');if(indicator){indicator.textContent=isDirty?'Cambios sin guardar':currentId?'Borrador guardado':'Nuevo borrador';indicator.classList.toggle('pending',isDirty);} }
function allowReplace(){return !isDirty||confirm('Tenés cambios sin guardar. Si continuás se perderán. ¿Querés continuar?');}
function blankItem(){return {concepto:'Servicio de publicidad en pantalla LED',cantidad:1,precio:100000,iva:21};}
function selectedCampaignIds(){return [...document.querySelectorAll('#factCampanias input[data-campaign-id]:checked')].map(el=>el.dataset.campaignId);}
function optionList(ids=null){
 const clientId=$('factCliente')?.value||'';
 const preserve=new Set(Array.isArray(ids)?ids:selectedCampaignIds());
 campaigns=(base.getModel()?.campaigns||[]).filter(c=>c.cliente_id===clientId&&c.eliminada!==true);
 const el=$('factCampanias');if(!el)return;
 el.innerHTML=campaigns.length?campaigns.map(c=>'<label class="fact-campaign-option"><input type="checkbox" data-campaign-id="'+esc(c.id)+'" '+(preserve.has(c.id)?'checked':'')+'><span>'+esc(c.campania||'Campaña sin nombre')+'</span></label>').join(''):'<span class="fact-campaign-empty">Este cliente no tiene campañas disponibles para vincular.</span>';
 el.querySelectorAll('input[data-campaign-id]').forEach(input=>input.addEventListener('change',preview));
}
function selectedCampaigns(){const ids=new Set(selectedCampaignIds());return campaigns.filter(c=>ids.has(c.id));}


 // V22 etapa 1: presentación únicamente. Se preservan nodos, IDs y eventos fiscales.
function v22Fold(label,nodes,open=false){
 const list=nodes.filter(Boolean);if(!list.length)return;
 const d=document.createElement('details');d.className='fact-card';d.style.marginBottom='12px';d.open=open;
 const summary=document.createElement('summary');summary.textContent=label;summary.style.cssText='cursor:pointer;font-weight:700;color:#18365c;padding:8px 0';
 list[0].before(d);d.append(summary);list.forEach(n=>d.append(n));return d;
}

const V22C='fact_v22_clientes',V22D='fact_v22_borradores';

const V22K='fact_v22_conceptos';
let v22Concepts=[],v22ConceptEdit=null,v22ConceptBusy=false;
const v22Code=value=>{const s=String(value??'');return s==='001'||(/^\d{3,6}$/.test(s)&&Number(s)>=101&&Number(s)<=999999&&String(Number(s))===s)?s:'001';};
function v22ConceptOptions(row){
 const input=row.querySelector('[data-p="code"]');if(!input)return;
 const code=v22Code(input.value||row.dataset.conceptCode||'001');
 const active=v22Concepts.filter(x=>x.activo);
 input.innerHTML='<option value="001">001 · Texto libre</option>'+active.map(x=>'<option value="'+esc(x.codigo)+'">'+esc(x.codigo+' · '+x.descripcion)+'</option>').join('');
 if(code!=='001'&&!active.some(x=>String(x.codigo)===code)){const opt=document.createElement('option');opt.value=code;opt.textContent=code+' · Leyenda guardada';input.append(opt);}
 input.value=code;row.dataset.conceptCode=code;row.querySelector('[data-p="description"]').readOnly=code!=='001';
}
function v22ConceptSelect(row){
 const input=row.querySelector('[data-p="code"]'),desc=row.querySelector('[data-p="description"]'),old=row.dataset.conceptCode||'001',code=v22Code(input.value);
 if(code==='001'){if(old!=='001')desc.value='';}
 else{const item=v22Concepts.find(x=>x.activo&&String(x.codigo)===code);if(item)desc.value=item.descripcion;}
 row.dataset.conceptCode=code;desc.readOnly=code!=='001';desc.dispatchEvent(new Event('input',{bubbles:true}));
}
async function v22LoadConcepts(){
 if(!v22Allowed())return;
 try{let all=[];for(let start=0;;start+=200){const {data,error}=await base.db.from(V22K).select('codigo,descripcion,activo').order('codigo').range(start,start+199);if(error)throw error;all.push(...(data||[]));if(data.length<200)break;}v22Concepts=all;document.querySelectorAll('#fpRows > .fact-item').forEach(v22ConceptOptions);v22RenderConcepts();}
 catch(e){v22Msg('v22ConceptStatus','No se pudo cargar el catálogo: '+(e.message||e));}
}
function v22RenderConcepts(){
 const box=$('v22ConceptList');if(!box)return;
 const showInactive=$('v22ConceptInactive').checked,filter=String($('v22ConceptFilter').value||'').toLocaleLowerCase('es');
 const records=v22Concepts.filter(x=>(showInactive||x.activo)&&String(x.codigo+' '+x.descripcion).toLocaleLowerCase('es').includes(filter));
 box.innerHTML='<div class="fact-draft"><div class="fact-draft-meta"><strong>001 · Texto libre</strong><small>Reservado · no editable</small></div></div>'+records.map(x=>'<div class="fact-draft"><div class="fact-draft-meta"><strong>'+esc(x.codigo+' · '+x.descripcion)+'</strong><small>'+(x.activo?'Activo':'Inactivo')+'</small></div><div class="fact-actions"><button type="button" class="secondary" data-kedit="'+x.codigo+'">Editar</button><button type="button" class="secondary" data-ktoggle="'+x.codigo+'">'+(x.activo?'Desactivar':'Reactivar')+'</button></div></div>').join('');
 box.querySelectorAll('[data-kedit]').forEach(b=>b.onclick=()=>v22EditConcept(v22Concepts.find(x=>String(x.codigo)===b.dataset.kedit)));
 box.querySelectorAll('[data-ktoggle]').forEach(b=>b.onclick=async()=>{const x=v22Concepts.find(x=>String(x.codigo)===b.dataset.ktoggle);if(v22ConceptBusy||!x)return;v22ConceptBusy=true;b.disabled=true;try{const {error}=await base.db.from(V22K).update({activo:!x.activo,actualizado_en:new Date().toISOString()}).eq('codigo',x.codigo).select('codigo').single();if(error)throw error;await v22LoadConcepts();}catch(e){v22Msg('v22ConceptStatus',e.message||e);}finally{v22ConceptBusy=false;b.disabled=false;}});
 v22Msg('v22ConceptStatus',v22Concepts.filter(x=>x.activo).length+' leyendas predeterminadas activas');
}
function v22EditConcept(x=null){
 v22ConceptEdit=x?.codigo??null;const box=$('v22ConceptEditor');box.hidden=false;
 $('v22ConceptCode').disabled=!!x;$('v22ConceptCode').value=x?x.codigo:Math.max(100,...v22Concepts.map(i=>i.codigo))+1;
 $('v22ConceptText').value=x?.descripcion||'';$('v22ConceptText').focus();
}
async function v22SaveConcept(){
 if(v22ConceptBusy)return;const codigo=Number($('v22ConceptCode').value),descripcion=$('v22ConceptText').value.trim();
 if(!Number.isInteger(codigo)||codigo<101||codigo>999999||!descripcion||descripcion.length>250){v22Msg('v22ConceptStatus','Ingresá código desde 101 y una leyenda de hasta 250 caracteres.');return;}
 v22ConceptBusy=true;const b=$('v22ConceptSave');b.disabled=true;
 try{const row={descripcion,actualizado_en:new Date().toISOString()};const q=v22ConceptEdit!==null?base.db.from(V22K).update(row).eq('codigo',v22ConceptEdit):base.db.from(V22K).insert({...row,codigo});const {error}=await q.select('codigo').single();if(error)throw error;$('v22ConceptEditor').hidden=true;await v22LoadConcepts();}
 catch(e){v22Msg('v22ConceptStatus',e.code==='23505'?'Ese código ya existe. Editá la leyenda existente.':e.message||e);}finally{b.disabled=false;v22ConceptBusy=false;}
}
async function v22FiscalCodes(record){
 // The authorized record remains the source of fiscal text and amounts. Only use codes
 // from a matching linked draft; legacy invoices do not acquire invented codes.
 try{
  const {data,error}=await base.db.from(V22D).select('datos').eq('operation_id',record.id).maybeSingle();if(error||!data)return [];
  const a=data.datos?.rows,b=record.datos?.items;
  if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return [];
  if(!a.every((x,i)=>String(x.description||'').trim()===String(b[i].description||'').trim()&&Math.round(Number(x.qty)*1000)===b[i].qtyMilli&&Math.round(Number(x.price)*100)===b[i].priceCents))return [];
  return a.map(x=>x.code?v22Code(x.code):'');
 }catch{return [];}
}

const v22Fields=['fpName','fpCond','fpDocType','fpDoc','fpClientAddress','fpSale','fpDate','fpConcept','fpFrom','fpTo','fpDue'];
let v22LinkedOperation=null,v22Clients=[],v22DraftId=null,v22Base='',v22ClientId=null,v22History=[],v22Drafts=[],v22SaveBusy=false,v22HistSeq=0;
const v22Allowed=()=>{const p=base.getProfile();return !!(p?.activo&&p?.es_superadmin);};
const v22Btn=(id,label,primary=false)=>'<button type="button" class="'+(primary?'primary':'secondary')+'" id="'+id+'">'+label+'</button>';
const v22Input=(id,label,type='text')=>'<label class="fact-field"><span>'+label+'</span><input id="'+id+'" type="'+type+'"></label>';
const v22Select=(id,label,options)=>'<label class="fact-field"><span>'+label+'</span><select id="'+id+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select></label>';
const v22Msg=(id,s)=>{if($(id))$(id).textContent=s;};
const v22Norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const v22Match=(row,q)=>v22Norm([row.nombre,row.alias,row.doc_number].join(' ')).includes(v22Norm(q))|| (!!q.replace(/\D/g,'')&&/^[\d\s-]+$/.test(q)&&String(row.doc_number).includes(q.replace(/\D/g,'')));
function v22Snapshot(){
 const fields=Object.fromEntries(v22Fields.map(id=>[id,$(id).value]));
 const rows=[...$('fpRows').children].map(r=>Object.fromEntries(['code','description','qty','price'].map(k=>[k,r.querySelector('[data-p="'+k+'"]').value])));
 return {fields,rows};
}
function v22Dirty(){return JSON.stringify(v22Snapshot())!==v22Base;}
function v22Reset(){
 const today=personalDate();const defaults={fpName:'',fpCond:'',fpDocType:'CUIT',fpDoc:'',fpClientAddress:'',fpSale:'Cuenta corriente',fpDate:today,fpConcept:'2',fpFrom:today,fpTo:today,fpDue:today};
 v22Apply({fields:defaults,rows:[{description:'',qty:'1',price:''}]});v22DraftId=null;v22LinkedOperation=null;v22Base=JSON.stringify(v22Snapshot());v22Msg('v22DraftStatus','Nueva factura');if($('v22ClientSearch'))$('v22ClientSearch').value='';v22RenderPicker();
}
function v22Apply(data){
 for(const id of v22Fields)$(id).value=String(data.fields?.[id]??'');
 $('fpDocType').onchange();$('fpConcept').onchange();$('fpRows').replaceChildren();
 for(const row of (Array.isArray(data.rows)&&data.rows.length?data.rows:[{}]).slice(0,30)){
  addPersonalRow();const el=$('fpRows').lastElementChild;for(const k of ['description','qty','price'])el.querySelector('[data-p="'+k+'"]').value=String(row[k]??(k==='qty'?'1':''));el.dataset.conceptCode=v22Code(row.code);el.querySelector('[data-p="code"]').value='';v22ConceptOptions(el);
 }
 updatePersonalTotal();$('fpName').dispatchEvent(new Event('input',{bubbles:true}));
}
function v22Personal(){
 const host=$('factPersonalRoot'),panel=host?.querySelector('details');if(!panel)return;
 panel.open=true;panel.querySelector('summary').hidden=true;
 const intro=panel.querySelector(':scope > p');if(intro)intro.hidden=true;
 const notice=panel.querySelector(':scope > .fact-notice');if(notice)notice.hidden=true;
 const issuer=$('fpIssuerLoad')?.closest('.fact-items-head');
 if(issuer)v22Fold('Datos fiscales del emisor',[issuer,$('fpIssuerStatus'),$('fpIssuer')?.closest('.fact-grid')]);
 const receptor=$('fpName').closest('.fact-grid'),receptorTitle=receptor.previousElementSibling;
 receptorTitle.innerHTML='<h3>Cliente</h3>';
 const picker=document.createElement('div');picker.innerHTML='<div class="fact-actions">'+v22Input('v22ClientSearch','Buscar por nombre o CUIT','search')+v22Btn('v22ClientNew','+ Nuevo cliente')+'</div><div id="v22Picker"></div><p class="fact-arca-caption" id="v22Chosen">Seleccioná un cliente registrado o completá sus datos.</p>';
 receptor.before(picker);
 const sale=$('fpSale').closest('label');const invoice=$('fpDate').closest('.fact-grid');invoice.prepend(sale);
 v22Fold('Datos fiscales del cliente',[receptor],true);
 const period=v22Fold('Período del servicio y vencimiento',['fpFrom','fpTo','fpDue'].map(id=>$(id).closest('label')));if(period)period.style.gridColumn='1/-1';
 const technical=v22Fold('Validaciones y herramientas de conexión',[...['fpValidate','fpServerValidate','fpFiscalCheck','fpCheckSequence'].map($),$('fpV18Result')?.closest('.fact-notice'),$('fpV20Result')?.closest('.fact-notice')]);if(technical)technical.id='v22PersonalTech';
 $('fpV21New').textContent='Cerrar operación anterior';
 const title=$('fpV21Result')?.closest('.fact-notice')?.querySelector('strong');if(title)title.textContent='Emisión fiscal · Factura C';
 const p=$('fpV21Result')?.closest('.fact-notice')?.querySelector('p');if(p)p.textContent='Comprobá los datos antes de emitir. La emisión requiere habilitación y confirmación expresa.';
 $('fpPrint').textContent='Vista previa / PDF';$('fpPrint').className='secondary';$('fpClear').textContent='Nueva / limpiar';
 $('fpClear').onclick=()=>{if(!v22SaveBusy&&(!v22Dirty()||confirm('¿Descartar cambios sin guardar?')))v22Reset();};
 $('fpPrint').before(Object.assign(document.createElement('button'),{id:'v22SaveDraft',type:'button',className:'primary',textContent:'Guardar borrador'}));
 $('v22SaveDraft').onclick=()=>v22SaveDraft().catch(e=>v22Msg('v22DraftStatus',e.message||String(e)));
 $('fpResult').before(Object.assign(document.createElement('p'),{id:'v22DraftStatus',className:'fact-arca-caption',textContent:'Nueva factura'}));
 $('v22ClientSearch').oninput=v22RenderPicker;$('v22ClientNew').onclick=()=>{v22EditClient(null,true);v22Tab('clientes');};
 $('fpSale').value='Cuenta corriente';v22Base=JSON.stringify(v22Snapshot());
}
function v22Tab(name){
 for(const el of root.querySelectorAll('[data-v22-panel]'))el.hidden=el.dataset.v22Panel!==name;
 for(const el of root.querySelectorAll('[data-v22-tab]')){const selected=el.dataset.v22Tab===name;el.className=selected?'primary':'secondary';el.setAttribute('aria-selected',String(selected));}
 if(name==='conceptos')v22LoadConcepts();if(name==='clientes')v22LoadClients();if(name==='borradores')v22LoadDrafts();if(name==='emitidas')v22LoadHistory();
}
function v22Layout(){
 const head=root.querySelector('.fact-head');if(head){head.querySelector('p').textContent='';head.querySelector('p').hidden=true;head.querySelector('.fact-status').textContent='V22 · PRUEBAS';}
 const tabs=document.createElement('nav');tabs.className='fact-actions';tabs.setAttribute('aria-label','Facturación');tabs.style.marginBottom='16px';head.after(tabs);
 const allowed=v22Allowed();
 const add=(id,title,nodes)=>{const section=document.createElement('section');section.dataset.v22Panel=id;section.hidden=true;for(const n of nodes.filter(Boolean))section.append(n);root.append(section);const b=document.createElement('button');b.type='button';b.dataset.v22Tab=id;b.textContent=title;b.onclick=()=>v22Tab(id);tabs.append(b);return section;};
 const main=$('factPersonalRoot');const technical=[root.querySelector(':scope > .fact-notice'),root.querySelector(':scope > .fact-arca-status'),$('factExpHistory')?.closest('.fact-history'),$('v22PersonalTech')];
 if(allowed){
  add('nueva','Nueva factura',[main]);
  const h=add('emitidas','Facturas emitidas',[]);h.innerHTML='<div class="fact-card"><div class="fact-items-head"><h3>Facturas emitidas</h3>'+v22Btn('v22HistRefresh','Actualizar')+'</div><div class="fact-grid">'+v22Select('v22Range','Período',[['all','Todas'],['month','Este mes'],['year','Este año'],['custom','Rango de fechas']])+v22Input('v22HistFrom','Desde','date')+v22Input('v22HistTo','Hasta','date')+v22Input('v22HistSearch','Buscar cliente, CUIT, número o CAE','search')+v22Select('v22HistSort','Orden',[['desc','Más recientes'],['asc','Más antiguas'],['client','Cliente A–Z']])+'</div><div class="fact-actions">'+v22Btn('v22Excel','Excel')+v22Btn('v22Pdf','Listado / PDF')+'</div><p id="v22HistStatus" role="status"></p><div id="v22HistList" style="overflow:auto"></div></div>';
  const d=add('borradores','Borradores',[]);d.innerHTML='<div class="fact-card"><div class="fact-items-head"><h3>Borradores personales</h3>'+v22Btn('v22DraftRefresh','Actualizar')+'</div><p id="v22DraftListStatus" role="status"></p><div id="v22DraftList"></div></div>';
  const c=add('clientes','Clientes',[]);c.innerHTML='<div class="fact-card"><div class="fact-items-head"><h3>Clientes personales</h3>'+v22Btn('v22AddClient','+ Nuevo cliente',true)+'</div>'+v22Input('v22ClientFilter','Buscar nombre o CUIT','search')+'<label><input id="v22Inactive" type="checkbox"> Mostrar inactivos</label><p id="v22ClientStatus" role="status"></p><div id="v22ClientEditor" hidden></div><div id="v22ClientList"></div></div>';
  const k=add('conceptos','Conceptos / códigos',[]);k.innerHTML='<div class="fact-card"><div class="fact-items-head"><h3>Catálogo de leyendas</h3>'+v22Btn('v22ConceptAdd','+ Nueva leyenda',true)+'</div>'+v22Input('v22ConceptFilter','Buscar código o leyenda','search')+'<label><input id="v22ConceptInactive" type="checkbox"> Mostrar inactivos</label><div id="v22ConceptEditor" hidden><div class="fact-grid">'+v22Input('v22ConceptCode','Código (desde 101)','number')+'<label class="fact-field fact-full"><span>Leyenda predeterminada</span><textarea id="v22ConceptText" maxlength="250" rows="3" style="width:100%;padding:10px;border:1px solid #d0dced;border-radius:10px"></textarea></label></div><div class="fact-actions">'+v22Btn('v22ConceptSave','Guardar leyenda',true)+v22Btn('v22ConceptCancel','Cancelar')+'</div></div><p id="v22ConceptStatus" role="status"></p><div id="v22ConceptList"></div></div>';
  $('v22ConceptAdd').onclick=()=>v22EditConcept();$('v22ConceptSave').onclick=v22SaveConcept;$('v22ConceptCancel').onclick=()=>$('v22ConceptEditor').hidden=true;$('v22ConceptFilter').oninput=v22RenderConcepts;$('v22ConceptInactive').onchange=v22RenderConcepts;
  add('tecnica','Configuración técnica',technical);
  $('v22HistRefresh').onclick=v22LoadHistory;$('v22Range').onchange=()=>{v22Range();v22LoadHistory();};for(const id of ['v22HistFrom','v22HistTo'])$(id).onchange=v22LoadHistory;
  $('v22HistSearch').oninput=v22RenderHistory;$('v22HistSort').onchange=v22RenderHistory;$('v22Excel').onclick=v22ExportExcel;$('v22Pdf').onclick=v22ExportPDF;v22Range();
  $('v22DraftRefresh').onclick=v22LoadDrafts;$('v22AddClient').onclick=()=>v22EditClient();$('v22ClientFilter').oninput=v22RenderClients;$('v22Inactive').onchange=v22RenderClients;
 }else{main.hidden=true;technical.filter(Boolean).forEach(n=>n.hidden=true);}
 add('arcuva','Arcuva · Comercial',[root.querySelector(':scope > .fact-layout'),$('factHistory')?.closest('.fact-history')]);
 v22Tab(allowed?'nueva':'arcuva');if(allowed){v22LoadClients();v22LoadConcepts();}
}
async function v22LoadClients(){
 if(!v22Allowed())return;
 try{let all=[];for(let start=0;;start+=200){const {data,error}=await base.db.from(V22C).select('*').order('nombre').order('id').range(start,start+199);if(error)throw error;all.push(...(data||[]));if(data.length<200)break;}v22Clients=all;v22RenderPicker();v22RenderClients();v22Msg('v22ClientStatus',all.filter(c=>c.activo).length+' clientes activos');}
 catch(e){v22Msg('v22ClientStatus','No se pudieron cargar: '+(e.message||e));v22Msg('v22Chosen','No se pudo cargar el registro de clientes.');}
}
function v22RenderPicker(){
 const box=$('v22Picker');if(!box)return;const q=$('v22ClientSearch').value.trim();box.replaceChildren();if(!q)return;
 const list=v22Clients.filter(c=>c.activo&&v22Match(c,q)).slice(0,30);
 for(const c of list){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=c.nombre+' · '+(c.doc_number||'Sin documento');b.onclick=()=>v22Choose(c);box.append(b);}
 if(!list.length)box.textContent='Sin coincidencias. Podés registrar un cliente nuevo.';
}
function v22Choose(c){
 for(const [id,v] of Object.entries({fpName:c.nombre,fpCond:c.condicion,fpDocType:c.doc_type,fpDoc:c.doc_number,fpClientAddress:c.domicilio}))$(id).value=v;
 $('fpDocType').onchange();$('fpName').dispatchEvent(new Event('input',{bubbles:true}));$('v22ClientSearch').value='';v22RenderPicker();v22Msg('v22Chosen',c.nombre+' · '+c.doc_type+' '+c.doc_number+' · '+c.condicion);$('fpName').closest('details').open=false;
}
function v22RenderClients(){
 const box=$('v22ClientList');if(!box)return;const q=$('v22ClientFilter').value.trim();
 const list=v22Clients.filter(c=>($('v22Inactive').checked||c.activo)&&v22Match(c,q));box.innerHTML=list.length?list.map(c=>'<div class="fact-draft"><div class="fact-draft-meta"><strong>'+esc(c.nombre)+'</strong><small>'+esc(c.doc_type+' '+c.doc_number+' · '+c.condicion+(c.activo?'':' · Inactivo'))+'</small></div><div class="fact-actions"><button type="button" class="secondary" data-edit="'+esc(c.id)+'">Editar</button><button type="button" class="secondary" data-toggle="'+esc(c.id)+'">'+(c.activo?'Desactivar':'Reactivar')+'</button>'+(c.activo?'<button type="button" class="primary" data-use="'+esc(c.id)+'">Facturar</button>':'')+'</div></div>').join(''):'No hay clientes para mostrar.';
 box.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>v22EditClient(v22Clients.find(c=>c.id===b.dataset.edit)));
 box.querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{v22Choose(v22Clients.find(c=>c.id===b.dataset.use));v22Tab('nueva');});
 box.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=async()=>{const c=v22Clients.find(c=>c.id===b.dataset.toggle);if(!confirm((c.activo?'¿Desactivar ':'¿Reactivar ')+c.nombre+'?'))return;try{const {error}=await base.db.from(V22C).update({activo:!c.activo,actualizado_en:new Date().toISOString()}).eq('id',c.id);if(error)throw error;await v22LoadClients();}catch(e){v22Msg('v22ClientStatus',e.message||e);}});
}
function v22EditClient(c=null,fromInvoice=false){
 const box=$('v22ClientEditor');if(!box)return;v22ClientId=c?.id||null;box.hidden=false;box.innerHTML='<div class="fact-card"><h3>'+(c?'Editar cliente':'Registrar cliente')+'</h3><div class="fact-grid">'+v22Input('v22CName','Nombre / Razón social *')+v22Input('v22CAlias','Nombre comercial')+v22Select('v22CDocType','Documento',[['CUIT','CUIT'],['DNI','DNI'],['Sin identificar','Sin identificar']])+v22Input('v22CDoc','Número de documento')+v22Select('v22CCond','Condición IVA',[['','Seleccionar'],...['Responsable Inscripto','Monotributista','IVA exento','Consumidor final'].map(x=>[x,x])])+v22Input('v22CAddress','Domicilio')+v22Input('v22CEmail','Correo','email')+v22Input('v22CPhone','Teléfono','tel')+'</div><div class="fact-actions">'+v22Btn('v22CImport','Copiar datos de Arcuva')+v22Btn('v22CSave','Guardar cliente',true)+v22Btn('v22CCancel','Cancelar')+'</div><div id="v22CImportBox" hidden></div><p id="v22CMsg" role="status"></p></div>';
 const fields={v22CName:'nombre',v22CAlias:'alias',v22CDocType:'doc_type',v22CDoc:'doc_number',v22CCond:'condicion',v22CAddress:'domicilio',v22CEmail:'email',v22CPhone:'telefono'};
 for(const [id,k] of Object.entries(fields))if(c)$(id).value=c[k]??'';
 $('v22CCancel').onclick=()=>box.hidden=true;
 $('v22CImport').onclick=()=>{const out=$('v22CImportBox');out.hidden=false;out.innerHTML='<p>Copiar a un registro personal independiente (no modifica Arcuva).</p><select id="v22ImportSelect"><option value="">Seleccionar cliente de Arcuva</option>'+clients.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.razon_social||x.nombre)+'</option>').join('')+'</select>';$('v22ImportSelect').onchange=()=>{const x=clients.find(c=>c.id===$('v22ImportSelect').value);if(!x)return;for(const [id,v] of Object.entries({v22CName:x.razon_social||x.nombre,v22CAlias:x.nombre,v22CDocType:'CUIT',v22CDoc:x.cuit,v22CCond:x.condicion_iva,v22CAddress:x.direccion,v22CEmail:x.email,v22CPhone:x.telefono}))$(id).value=v??'';};};
 $('v22CSave').onclick=async()=>{const b=$('v22CSave');if(b.disabled)return;b.disabled=true;try{const row=Object.fromEntries(Object.entries(fields).map(([id,k])=>[k,$(id).value.trim()]));row.doc_number=row.doc_number.replace(/[-\s]/g,'');if(row.doc_type==='Sin identificar')row.doc_number='';if(!row.nombre||!row.condicion||!$('v22CEmail').validity.valid|| (row.doc_type==='CUIT'&&!cuitValid(row.doc_number))||(row.doc_type==='DNI'&&!/^\d{7,8}$/.test(row.doc_number))||(row.condicion!=='Consumidor final'&&row.doc_type!=='CUIT'))throw Error('Revisá nombre, documento, condición IVA y correo.');row.actualizado_en=new Date().toISOString();
 const q=v22ClientId?base.db.from(V22C).update(row).eq('id',v22ClientId):base.db.from(V22C).insert(row);const {data,error}=await q.select().single();if(error)throw error;box.hidden=true;await v22LoadClients();if(fromInvoice){v22Choose(data);v22Tab('nueva');}}
 catch(e){v22Msg('v22CMsg',e.code==='23505'?'Ya existe un cliente con este documento. Editalo desde el listado.':e.message||e);}finally{b.disabled=false;}};
}
async function v22SaveDraft(operationId=null){
 if(v22SaveBusy)throw Error('Esperá a que termine el guardado.');v22SaveBusy=true;const button=$('v22SaveDraft');if(button)button.disabled=true;
 try{const snapshot=v22Snapshot(),row={datos:snapshot,actualizado_en:new Date().toISOString()};if(operationId)row.operation_id=operationId;
 const q=v22DraftId?base.db.from(V22D).update(row).eq('id',v22DraftId).is('operation_id',null).eq('archivado',false):base.db.from(V22D).insert(row);
 const {data,error}=await q.select('id').single();if(error)throw error;v22DraftId=data.id;if(operationId)v22LinkedOperation=operationId;v22Base=JSON.stringify(snapshot);v22Msg('v22DraftStatus',operationId?'Borrador vinculado a operación fiscal':'Borrador guardado');return data.id;
 }finally{v22SaveBusy=false;if(button)button.disabled=false;}
}
async function v22LoadDrafts(){
 try{const {data:states,error:se}=await base.db.rpc('fact_v22_estado_borradores');if(se)throw se;const map=new Map((states||[]).map(x=>[x.id,x.estado]));let all=[];for(let start=0;;start+=200){const {data,error}=await base.db.from(V22D).select('*').eq('archivado',false).order('actualizado_en',{ascending:false}).order('id').range(start,start+199);if(error)throw error;all.push(...data);if(data.length<200)break;}
 v22Drafts=all.filter(x=>map.get(x.id)!=='APROBADO').map(x=>({...x,fiscal:map.get(x.id)||null}));const box=$('v22DraftList');if(!box)return;box.innerHTML=v22Drafts.length?v22Drafts.map(d=>'<div class="fact-draft"><div class="fact-draft-meta"><strong>'+esc(d.datos?.fields?.fpName||'Sin cliente')+'</strong><small>'+esc(d.datos?.fields?.fpDate||'Sin fecha')+(d.operation_id?' · '+esc(d.fiscal||'Operación a verificar'):'')+'</small></div><div class="fact-actions">'+(!d.operation_id||d.fiscal==='RECHAZADO'?'<button class="secondary" data-open="'+d.id+'">Abrir</button><button class="secondary" data-delete="'+d.id+'">Eliminar</button>':'')+(!d.operation_id||d.fiscal==='RECHAZADO'?'<button class="secondary" data-copy="'+d.id+'">Duplicar</button>':'')+'</div></div>').join(''):'No hay borradores pendientes.';
 v22Msg('v22DraftListStatus',v22Drafts.length+' borradores pendientes');
 const open=async(id,copy)=>{if(v22Dirty()&&!confirm('¿Descartar cambios sin guardar?'))return;const d=v22Drafts.find(x=>x.id===id);if(!copy&&d.fiscal==='RECHAZADO'){const {error}=await base.db.from(V22D).update({operation_id:null}).eq('id',id).eq('operation_id',d.operation_id);if(error){v22Msg('v22DraftListStatus',error.message);return;}}v22DraftId=copy?null:id;v22LinkedOperation=null;v22Apply(d.datos);v22Base=copy?'':JSON.stringify(v22Snapshot());v22Msg('v22Chosen','Datos del cliente del borrador');v22Msg('v22DraftStatus',copy?'Copia sin guardar':'Borrador guardado');v22Tab('nueva');};
 box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>open(b.dataset.open,false));box.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>open(b.dataset.copy,true));
 box.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('¿Eliminar este borrador? No elimina ninguna factura emitida.'))return;const d=v22Drafts.find(x=>x.id===b.dataset.delete);let q=base.db.from(V22D).delete().eq('id',d.id);q=d.operation_id?q.eq('operation_id',d.operation_id):q.is('operation_id',null);const {error}=await q;if(error){v22Msg('v22DraftListStatus',error.message);return;}if(v22DraftId===d.id)v22DraftId=null;v22LoadDrafts();});
 }catch(e){v22Msg('v22DraftListStatus','No se pudo cargar: '+(e.message||e));}
}
function v22Range(){
 const mode=$('v22Range').value,today=dateToday(),year=today.slice(0,4),month=today.slice(0,7);const a=$('v22HistFrom'),b=$('v22HistTo');
 a.disabled=b.disabled=mode!=='custom';if(mode==='month'){a.value=month+'-01';const [y,m]=month.split('-').map(Number);b.value=month+'-'+new Date(y,m,0).getDate();}if(mode==='year'){a.value=year+'-01-01';b.value=year+'-12-31';}if(mode==='all'){a.value=b.value='';}
}
async function v22LoadHistory(){
 const seq=++v22HistSeq;v22History=[];v22RenderHistory();v22Msg('v22HistStatus','Consultando comprobantes autorizados…');const a=$('v22HistFrom').value||null,b=$('v22HistTo').value||null;
 if(a&&b&&a>b){v22Msg('v22HistStatus','El rango de fechas no es válido.');return;}
 try{let all=[];for(let offset=0;;offset+=200){const {data,error}=await base.db.rpc('fact_v22_historial',{p_desde:a,p_hasta:b,p_offset:offset});if(error)throw error;if(seq!==v22HistSeq)return;all.push(...data);if(data.length<200)break;}v22History=all;v22RenderHistory();}
 catch(e){if(seq===v22HistSeq)v22Msg('v22HistStatus','No se pudo consultar: '+(e.message||e));}
}
const v22Number=r=>'00002-'+String(r.numero).padStart(8,'0');
const v22Date=r=>String(r.datos?.date||'').replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
function v22Filtered(){
 const q=v22Norm($('v22HistSearch').value.trim()),sort=$('v22HistSort').value;
 return v22History.filter(r=>v22Norm([v22Number(r),r.datos?.receiver?.name,r.datos?.docNumber,r.respuesta?.cae,v22Date(r)].join(' ')).includes(q)).sort((a,b)=>sort==='client'?String(a.datos?.receiver?.name||'').localeCompare(String(b.datos?.receiver?.name||''),'es'):sort==='asc'?v22Date(a).localeCompare(v22Date(b))||a.numero-b.numero:v22Date(b).localeCompare(v22Date(a))||b.numero-a.numero);
}
const v22Total=rows=>rows.reduce((s,r)=>s+Number(r.datos?.totalCents||0),0)/100;
const v22Headers=['Fecha','Factura C','Cliente','Documento','Importe','CAE'];
const v22Cells=r=>[v22Date(r),v22Number(r),r.datos?.receiver?.name||'',r.datos?.docNumber||'',Number(r.datos?.totalCents||0)/100,r.respuesta?.cae||''];
function v22Table(rows,buttons=false){return '<table style="width:100%;border-collapse:collapse;text-align:left"><thead><tr>'+v22Headers.map(x=>'<th style="padding:8px">'+x+'</th>').join('')+(buttons?'<th></th>':'')+'</tr></thead><tbody>'+rows.map(r=>'<tr style="border-bottom:1px solid #ddd">'+v22Cells(r).map((x,i)=>'<td style="padding:8px">'+esc(i===4?pesos(x):x)+'</td>').join('')+(buttons?'<td><button type="button" class="secondary" data-fiscal="'+esc(r.id)+'">PDF</button></td>':'')+'</tr>').join('')+'</tbody></table>';}
function v22RenderHistory(){
 const rows=v22Filtered();$('v22HistList').innerHTML=rows.length?v22Table(rows,true):'No hay comprobantes para mostrar.';
 v22Msg('v22HistStatus',rows.length+' facturas · Total: '+pesos(v22Total(rows)));
 $('v22Excel').disabled=$('v22Pdf').disabled=!rows.length;
 $('v22HistList').querySelectorAll('[data-fiscal]').forEach(b=>b.onclick=()=>printFiscalV21(rows.find(r=>r.id===b.dataset.fiscal),$('v22HistStatus')));
}
function v22Zip(files){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0;
 const crc=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 const header=(len,fields)=>{const a=new Uint8Array(len),v=new DataView(a.buffer);for(const [pos,n,size] of fields)size===4?v.setUint32(pos,n,true):v.setUint16(pos,n,true);return a;};
 for(const [name,xml] of Object.entries(files)){
  const n=enc.encode(name),b=enc.encode(xml),c=crc(b);
  const local=header(30,[[0,0x04034b50,4],[4,20,2],[14,c,4],[18,b.length,4],[22,b.length,4],[26,n.length,2]]);
  const dir=header(46,[[0,0x02014b50,4],[4,20,2],[6,20,2],[16,c,4],[20,b.length,4],[24,b.length,4],[28,n.length,2],[42,offset,4]]);
  parts.push(local,n,b);central.push(dir,n);offset+=local.length+n.length+b.length;
 }
 const size=central.reduce((t,b)=>t+b.length,0),count=Object.keys(files).length;
 return new Blob([...parts,...central,header(22,[[0,0x06054b50,4],[8,count,2],[10,count,2],[12,size,4],[16,offset,4]])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function v22Workbook(rows){
 const xml=s=>esc(String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,''));
 const data=[v22Headers,...rows.map(v22Cells),['','','','TOTAL',v22Total(rows),'']];
 const sheet=data.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'"'+(typeof v==='number'?'><v>'+v+'</v>':' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is>')+'</c>').join('')+'</row>').join('');
 return v22Zip({
 '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Facturas emitidas" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':'<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="2" width="20" customWidth="1"/><col min="3" max="3" width="42" customWidth="1"/><col min="4" max="6" width="20" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData></worksheet>'
 });
}
function v22ExportExcel(){
 const url=URL.createObjectURL(v22Workbook(v22Filtered()));const a=document.createElement('a');a.href=url;a.download='facturas-emitidas.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function v22ExportPDF(){
 const rows=v22Filtered(),win=window.open('','_blank');if(!win){v22Msg('v22HistStatus','El navegador bloqueó la ventana de impresión.');return;}
 win.document.write('<!doctype html><html lang="es"><meta charset="utf-8"><title>Facturas emitidas</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial;color:#111}th{background:#eee}tr{break-inside:avoid}@media print{button{display:none}}</style><h1>Facturas emitidas · Factura C</h1><p>'+esc($('v22HistFrom').value||'Sin límite')+' a '+esc($('v22HistTo').value||'Sin límite')+' · '+rows.length+' comprobantes · Total: '+esc(pesos(v22Total(rows)))+'</p>'+v22Table(rows)+'<button onclick="window.print()">Imprimir / Guardar PDF</button></html>');win.document.close();try{win.opener=null;}catch{}
}

function init(){
 root.innerHTML='<div class="fact-head"><div><span class="kicker">Administración comercial</span><h2>Facturación</h2><p>Borradores de facturación vinculados a clientes y campañas de Arcuva.</p></div><span class="fact-status">PRUEBAS · HOMOLOGACIÓN · V19</span></div>'+
 '<div class="fact-notice"><strong>Modo borrador.</strong> No genera una factura válida, número fiscal ni CAE. Los borradores no se envían a ARCA. La emisión experimental es exclusivamente de homologación. Los importes son estimativos; el tratamiento tributario definitivo debe validarse antes de emitir.</div>'+
 '<div class="fact-card fact-arca-status"><div class="fact-arca-header"><div><h3>Conexión ARCA · Homologación</h3><p class="fact-arca-caption">Consultas y comprobante experimental de homologación. Sin validez fiscal.</p></div><div class="fact-arca-actions"><button type="button" class="secondary" id="factCheckARCA">Verificar configuración</button><button type="button" class="secondary" id="factTestWSAA">Probar autenticación WSAA</button><button type="button" class="secondary" id="factWSFEStatus">Estado WSFEv1</button><button type="button" class="secondary" id="factWSFETypes">Tipos de comprobante</button><button type="button" class="secondary" id="factWSFEPoints">Puntos de venta</button><button type="button" class="secondary" id="factWSFELast">Último comprobante</button></div></div><div class="fact-arca-grid"><label for="factPtoVta">Punto de venta de prueba</label><input id="factPtoVta" type="number" min="1" max="99999" step="1" value="1"><label for="factCbteTipo">Tipo de comprobante</label><select id="factCbteTipo"><option value="1">Factura A</option><option value="6">Factura B</option><option value="11" selected>Factura C</option></select></div><div class="fact-arca-grid"><strong>Factura C experimental · SIN VALIDEZ FISCAL</strong><span>Punto 00001 · Consumidor final · Servicio de prueba · $1.000,00</span><button type="button" class="secondary" id="factExpEmit" disabled>Solicitar CAE de prueba</button><button type="button" class="secondary" id="factExpRecover">Recuperar comprobante de prueba</button><button type="button" class="secondary" id="factExpStatus">Estado de factura de prueba</button></div><div id="factExpResult" role="status"></div><div id="factARCAResult" role="status">Sin verificar. Las credenciales y el certificado deben configurarse exclusivamente en Supabase.</div></div>'+
 '<div class="fact-card fact-history" style="margin:0 0 20px"><div class="fact-topline"><h3>Historial de comprobantes · Homologación</h3><button type="button" class="secondary" id="factExpRefresh">Actualizar historial</button></div><p class="fact-arca-caption">Registros de prueba guardados en Supabase. Solo lectura · Sin validez fiscal. Los borradores no forman parte de este historial.</p><div class="fact-history-tools"><label class="fact-field"><span>Buscar por número, fecha o CAE</span><input type="search" id="factHomoSearch" placeholder="Buscar comprobante…"></label><label class="fact-field"><span>Estado</span><select id="factHomoFilter"><option value="">Todos</option><option value="autorizado">Autorizado</option><option value="enviando">En proceso</option><option value="incierto">Incierto</option><option value="rechazado">Rechazado</option></select></label><span id="factHomoCount" class="fact-history-count" role="status"></span></div><p id="factHomoSecond" class="fact-arca-caption"></p><div id="factExpHistory" class="fact-history-list" aria-live="polite">Consultando…</div></div>'+
 '<div id="factPersonalRoot"></div>'+
 '<div class="fact-layout"><div class="fact-card"><div class="fact-topline"><h3 id="factTitle">Nuevo borrador</h3><span id="factDirty" class="fact-dirty">Nuevo borrador</span><span id="factMessage" role="status"></span></div><div class="fact-grid">'+
 '<label class="fact-field fact-full"><span>Cliente *</span><select id="factCliente"><option value="">Cargando clientes…</option></select></label>'+
 '<div class="fact-client-info fact-full" id="factClienteInfo">Seleccioná un cliente.</div>'+
 '<div class="fact-field fact-full"><span>Campañas asociadas (opcional · podés elegir varias)</span><div id="factCampanias" class="fact-campaign-picker" role="group" aria-label="Campañas del cliente"></div></div>'+
 '<label class="fact-field"><span>Tipo orientativo</span><select id="factTipo"><option value="A">Factura A</option><option value="B">Factura B</option></select></label>'+
 '<label class="fact-field"><span>Fecha de borrador</span><input id="factFecha" type="date"></label>'+
 '</div><div class="fact-items-head"><h3>Conceptos</h3><button type="button" class="secondary" id="factAddItem">+ Agregar concepto</button></div>'+
 '<div id="factItems"></div><div class="fact-actions"><button class="primary" type="button" id="factSave">Guardar borrador</button><button class="secondary" type="button" id="factPrint">Imprimir / PDF</button><button class="secondary" type="button" id="factNew">Nuevo</button></div></div>'+
 '<aside class="fact-card fact-preview"><div class="fact-preview-top"><span>VISTA PREVIA · SIN VALIDEZ FISCAL</span><strong id="factPreviewType">TIPO A</strong></div><h3>ARCUVA</h3><p>Responsable Inscripto · Sin autorización de ARCA</p><hr>'+
 '<div class="fact-preview-data"><span>Cliente / Razón social</span><strong id="factPreviewClient">—</strong></div><div class="fact-preview-data"><span>CUIT</span><strong id="factPreviewCuit">—</strong></div><div class="fact-preview-data"><span>Condición IVA</span><strong id="factPreviewIVACond">—</strong></div><div class="fact-preview-data" id="factPreviewCampaignRow" hidden><span>Campañas</span><strong id="factPreviewCampaign">—</strong></div><div id="factPreviewRows"></div><hr>'+
 '<div class="fact-preview-data"><span>Subtotal</span><strong id="factSubtotal">—</strong></div><div class="fact-preview-data"><span>Subtotal Neto</span><strong id="factNet">—</strong></div><div id="factTaxLines"></div>'+
 '<div class="fact-total"><span>Importe Total</span><strong id="factTotal">—</strong></div><p class="fact-disclaimer">NO VÁLIDO COMO FACTURA. Sin CAE, numeración ni autorización de ARCA. No incluye percepciones, retenciones ni regímenes especiales.</p></aside></div>'+
 '<div class="fact-card fact-history"><div class="fact-items-head"><h3>Borradores guardados</h3><button class="secondary" type="button" id="factRefresh">Actualizar lista</button></div><div class="fact-history-tools"><label class="fact-field"><span>Buscar por cliente, CUIT o concepto</span><input type="search" id="factSearch" placeholder="Buscar borrador…"></label><label class="fact-field"><span>Orden</span><select id="factSort"><option value="recent">Más recientes</option><option value="old">Más antiguos</option><option value="client">Cliente A–Z</option></select></label><span id="factHistoryCount" class="fact-history-count"></span></div><div id="factHistory">Cargando…</div></div>';
 $('factCliente').addEventListener('change',()=>{optionList();preview();});
 $('factTipo').addEventListener('change',preview);
 $('factFecha').addEventListener('input',preview);
 $('factAddItem').addEventListener('click',()=>{if(items.length>=30)return message('Máximo 30 conceptos.',true);items.push(blankItem());renderItems();});
 $('factSave').addEventListener('click',save);
 $('factPrint').addEventListener('click',()=>printDraft());
 $('factNew').addEventListener('click',()=>{if(allowReplace())reset();});
 $('factRefresh').addEventListener('click',loadDrafts);
 $('factSearch').addEventListener('input',renderHistory);
 $('factSort').addEventListener('change',renderHistory);
 $('factCheckARCA').addEventListener('click',checkARCA);
 $('factTestWSAA').addEventListener('click',testWSAA);
 $('factExpRefresh').addEventListener('click',loadHomoHistory);
 $('factHomoSearch').addEventListener('input',renderExperimental);
 $('factHomoFilter').addEventListener('change',renderExperimental);
 ['factExpEmit','factExpRecover','factExpStatus'].forEach((id,i)=>$(id).addEventListener('click',()=>experimentalInvoice(['experimental-emit','experimental-recover','experimental-status'][i])));
 $('factWSFELast').addEventListener('click',()=>queryWSFE('wsfe-last','factWSFELast'));
 ['factWSFEStatus','factWSFETypes','factWSFEPoints'].forEach((id,i)=>$(id).addEventListener('click',()=>queryWSFE(['wsfe-dummy','wsfe-types','wsfe-points'][i],id)));
 reset();
 if(v22Allowed())initPersonal();
 v22Layout();
 ready=true;
 rememberSaved();
}
function reset(){
 currentId=null;items=[blankItem()];
 $('factTitle').textContent='Nuevo borrador';$('factCliente').value='';$('factTipo').value='A';$('factFecha').value=dateToday();optionList();renderItems();message('');rememberSaved();
}
function message(s,error=false){const e=$('factMessage');e.textContent=s;e.style.color=error?'#a1263e':'#236c4e';}
function renderItems(){
 const el=$('factItems');el.innerHTML=items.map((it,i)=>'<div class="fact-item" data-index="'+i+'"><label class="fact-field fact-full"><span>Descripción del concepto *</span><input data-field="concepto" maxlength="250" value="'+esc(it.concepto)+'"></label>'+
 '<label class="fact-field"><span>Cantidad</span><input data-field="cantidad" type="number" min="0.01" step="0.01" value="'+esc(it.cantidad)+'"></label>'+
 '<label class="fact-field"><span>Precio neto unitario ($)</span><input data-field="precio" type="number" min="0.01" step="0.01" value="'+esc(it.precio)+'"></label>'+
 '<label class="fact-field"><span>IVA estimado</span><select data-field="iva">'+[21,10.5,27,0].map(x=>'<option value="'+x+'"'+(Number(it.iva)===x?' selected':'')+'>'+String(x).replace('.',',')+' %</option>').join('')+'</select></label>'+
 '<button type="button" class="secondary fact-remove" data-remove="'+i+'"'+(items.length===1?' disabled':'')+'>Quitar</button></div>').join('');
 el.querySelectorAll('[data-field]').forEach(x=>x.addEventListener('input',()=>{const idx=Number(x.closest('[data-index]').dataset.index);items[idx][x.dataset.field]=x.dataset.field==='concepto'?x.value:Number(x.value);preview();}));
 el.querySelectorAll('[data-remove]').forEach(x=>x.addEventListener('click',()=>{items.splice(Number(x.dataset.remove),1);renderItems();}));
 preview();
}
function totals(){
 let net=0,tax=0;const taxes=new Map();
 for(const i of items){
   const sub=money(Number(i.cantidad)*Number(i.precio)),rate=Number(i.iva),vat=money(sub*rate/100);
   net=money(net+sub);tax=money(tax+vat);taxes.set(rate,money((taxes.get(rate)||0)+vat));
 }
 return {net,tax,total:money(net+tax),taxes};
}
function valid(){
 if(!clients.some(c=>c.id===$('factCliente').value))return 'Seleccioná un cliente válido de Arcuva.';
 if(!$('factFecha').value)return 'Seleccioná una fecha.';
 if(!items.length||items.length>30)return 'Ingresá entre 1 y 30 conceptos.';
 for(const it of items)if(!it.concepto.trim()||it.concepto.length>250||!Number.isFinite(Number(it.cantidad))||Number(it.cantidad)<=0||!Number.isFinite(Number(it.precio))||Number(it.precio)<=0||![0,10.5,21,27].includes(Number(it.iva)))return 'Revisá las descripciones, cantidades, precios e IVA de los conceptos.';
 if(totals().total>1e12)return 'El importe total supera el máximo permitido para un borrador.';
 return '';
}
function preview(){
 const client=clients.find(c=>c.id===$('factCliente').value),selected=selectedCampaigns();
 if(!$('factNet'))return;
 $('factPreviewType').textContent='TIPO '+$('factTipo').value;
 $('factPreviewClient').textContent=client?(client.razon_social||client.nombre):'Sin seleccionar';
 $('factPreviewCampaignRow').hidden=selected.length===0;
 $('factPreviewCampaign').textContent=selected.map(c=>c.campania).join(' · ');
 $('factPreviewCuit').textContent=client?.cuit||'Pendiente';
 $('factPreviewIVACond').textContent=client?.condicion_iva||'Sin registrar';
 $('factClienteInfo').textContent=client?'CUIT: '+(client.cuit||'Pendiente')+' · Razón social: '+(client.razon_social||'Pendiente')+' · IVA: '+(client.condicion_iva||'Pendiente'):'Seleccioná un cliente.';
 $('factPreviewRows').innerHTML=items.map(it=>'<div class="fact-preview-data"><span>'+esc(it.concepto||'Sin descripción')+' ('+esc(it.cantidad)+' × '+esc(pesos(it.precio))+', IVA '+esc(it.iva)+'%)</span><strong>'+esc(pesos(money(it.cantidad*it.precio)))+'</strong></div>').join('');
 const t=totals();$('factSubtotal').textContent=pesos(t.net);$('factNet').textContent=pesos(t.net);
 $('factTaxLines').innerHTML=[...t.taxes.entries()].sort((a,b)=>b[0]-a[0]).map(([rate,tax])=>'<div class="fact-preview-data"><span>Importe IVA ('+esc(String(rate).replace('.',','))+' %)</span><strong>'+esc(pesos(tax))+'</strong></div>').join('');
 $('factTotal').textContent=pesos(t.total);
 updateDirty();
}

function validExperimental(r){
 return r?.estado==='autorizado'&&Number(r.numero)===1&&/^\d{8}$/.test(String(r.fecha))&&/^\d{14}$/.test(String(r.respuesta?.cae))&&/^\d{8}$/.test(String(r.respuesta?.vencimiento));
}
function isoExperimental(v){return String(v).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');}
function loadLocalQR(){
 if(typeof window.qrcode==='function')return Promise.resolve();
 if(!qrLoading)qrLoading=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=new URL('./qrcode-local.js',document.baseURI).href;
  script.onload=()=>typeof window.qrcode==='function'?resolve():reject(Error('Biblioteca QR no disponible.'));
  script.onerror=()=>{script.remove();reject(Error('No se pudo cargar la biblioteca QR local.'));};
  document.head.appendChild(script);
 }).catch(e=>{qrLoading=null;throw e;});
 return qrLoading;
}
function renderExperimental(){
 const box=$('factExpHistory'),count=$('factHomoCount'),second=$('factHomoSecond');
 if(!box||!count||!second)return;
 count.textContent='';second.textContent='';
 if(homoHistoryBusy){box.textContent='Consultando registros guardados…';return;}
 if(!homoHistory){box.textContent='No se pudo verificar el historial. Presioná Actualizar historial.';return;}
 const records=[homoHistory.primera,homoHistory.segunda].filter(Boolean);
 const labels={autorizado:'Autorizado en homologación',enviando:'En proceso',incierto:'Incierto · no reenviar',rechazado:'Rechazado'};
 const query=$('factHomoSearch').value.trim().toLowerCase(),filter=$('factHomoFilter').value;
 const number=r=>'00001-'+String(r.numero).padStart(8,'0');
 const rows=records.filter(r=>(!filter||r.estado===filter)&&(!query||[number(r),String(r.numero),r.fecha?isoExperimental(r.fecha):'',r.respuesta?.cae||'',labels[r.estado]||''].join(' ').toLowerCase().includes(query))).sort((a,b)=>Number(b.numero)-Number(a.numero));
 count.textContent=rows.length+' de '+records.length+' registros · '+records.filter(validExperimental).length+' con PDF disponible';
 second.textContent=homoHistory.segunda?'Segunda prueba: registro existente. La impresión del nuevo formato está pendiente de integración.':'Segunda prueba personal: sin registro disponible para esta sesión.';
 if(!rows.length){box.textContent='No hay comprobantes que coincidan con el filtro.';return;}
 box.innerHTML=rows.map((r,i)=>{
 const printable=validExperimental(r);
 return '<div class="fact-draft"><div class="fact-draft-meta"><strong>Factura C · '+esc(number(r))+' · '+esc(labels[r.estado]||'Estado no reconocido')+'</strong><small>'+esc(r.fecha?isoExperimental(r.fecha):'Fecha de comprobante no disponible')+(printable?' · CAE '+esc(r.respuesta.cae)+' · Vence '+esc(isoExperimental(r.respuesta.vencimiento)):'')+' · SIN VALIDEZ FISCAL</small><span class="fact-draft-total">'+(printable?esc(pesos(1000)):'Importe no disponible')+'</span></div><div class="fact-draft-actions">'+(printable?'<button class="secondary" type="button" data-homo-print="'+i+'" disabled>Ver / Imprimir / PDF</button>':'<small>PDF no disponible</small>')+'</div></div>';
 }).join('');
 const buttons=[...box.querySelectorAll('[data-homo-print]')];
 if(buttons.length)loadLocalQR().then(()=>{for(const btn of buttons){const r=rows[Number(btn.dataset.homoPrint)];if(!validExperimental(r)||!btn.isConnected)continue;btn.disabled=false;btn.onclick=()=>printDraft(r);}}).catch(()=>{if(buttons.some(b=>b.isConnected)){const msg=document.createElement('small');msg.textContent='No se pudo cargar el QR. Actualizá el historial.';box.appendChild(msg);}});
}
async function loadHomoHistory(){
 if(homoHistoryBusy)return;
 homoHistoryBusy=true;homoHistory=null;
 const button=$('factExpRefresh');button.disabled=true;renderExperimental();
 try{
 const {data,error}=await base.db.functions.invoke('facturacion-historial-homo-test',{body:{action:'historial'}});
 if(error||data?.ok!==true||data.ambiente!=='homologacion')throw Error('Historial no confirmado');
 homoHistory=data;
 }catch{homoHistory=null;}
 finally{homoHistoryBusy=false;button.disabled=expBusy;renderExperimental();}
}
async function experimentalInvoice(action){
 if(expBusy)return;
 const target=$('factExpResult'),ids=['factExpEmit','factExpRecover','factExpStatus'];
 if(action==='experimental-emit'&&!confirm('Solicitar CAE exclusivamente en ARCA HOMOLOGACIÓN para una Factura C experimental de $1.000,00, punto 00001, CUIT personal de pruebas. SIN VALIDEZ FISCAL. ¿Continuar?'))return;
 expBusy=true;ids.forEach(id=>$(id).disabled=true);$('factExpRefresh').disabled=true;target.textContent='Procesando operación de homologación…';
 try{
 const {data,error}=await base.db.functions.invoke('arca-homologacion-arcuva-test',{body:{action,confirmacion:action==='experimental-emit'?'EMITIR-HOMOLOGACION':undefined}});
 if(error)throw error;
 const r=data?.registro,d=r?.respuesta||{},diag=d.diagnosticos||data?.diagnosticos||[];
 if(data?.ok===true||r){expRecord=r||null;expChecked=true;}else{expChecked=false;expRecord=null;}
 target.textContent=[data?.ok?'':'No se confirmó la operación.',data?.error||data?.mensaje||'',r?'Estado: '+r.estado+' · Comprobante 00001-'+String(r.numero).padStart(8,'0'):'Sin registro informado.',d.cae?'CAE de homologación: '+d.cae+' · Vencimiento: '+d.vencimiento:'',...diag.map(x=>x.codigo+' · '+x.mensaje), 'SIN VALIDEZ FISCAL. Si hay incertidumbre, usar Recuperar; no reenviar.'].filter(Boolean).join(' | ');
 }catch(e){expChecked=false;expRecord=null;target.textContent='No se confirmó la operación. Consultar Estado o Recuperar, sin reenviar. '+(e.message||e);}
 finally{expBusy=false;ids.forEach(id=>$(id).disabled=false);$('factExpRefresh').disabled=false;$('factExpEmit').disabled=!expChecked||!!expRecord;loadHomoHistory();}
}

async function queryWSFE(action,id){
 const btn=$(id),target=$('factARCAResult');
 const body={action};
 if(action==='wsfe-last'){body.ptoVta=Number($('factPtoVta').value);body.cbteTipo=Number($('factCbteTipo').value);if(!Number.isInteger(body.ptoVta)||body.ptoVta<1||body.ptoVta>99999||![1,6,11].includes(body.cbteTipo)){target.textContent='Ingresá un punto de venta válido y un tipo de factura.';return;}}
 btn.disabled=true;target.textContent='Consultando WSFEv1 de homologación…';
 try{
   const {data,error}=await base.db.functions.invoke('arca-homologacion-arcuva-test',{body});
   if(error){
     const context=error.context;
     let diagnostic='';
     if(context&&typeof context.json==='function'){try{const detail=await context.json();diagnostic=detail?.detalle||detail?.error||'';}catch{}}
     throw Error(diagnostic||error.message||'Error de conexión');
   }
   if(!data?.ok){target.textContent='No se pudo completar la consulta: '+(data?.error||data?.mensaje||'')+(data?.codigo?' ['+data.codigo+']':'')+(data?.detalle?' · '+data.detalle:'')+' '+(data?.errores||[]).map(e=>e.codigo+': '+e.mensaje).join('; ');return;}
   if(action==='wsfe-dummy'){
     target.innerHTML='<strong>Infraestructura WSFEv1 de homologación</strong>'+
      '<div class="fact-arca-grid"><span>Aplicación</span><strong>'+esc(data.servidor||'Sin dato')+'</strong>'+
      '<span>Base de datos</span><strong>'+esc(data.bd||'Sin dato')+'</strong>'+
      '<span>Autenticación</span><strong>'+esc(data.autenticacion||'Sin dato')+'</strong></div>';
   }else if(action==='wsfe-types'){
     const list=data.comprobantes||[];
     target.innerHTML='<strong>Tipos de comprobante ('+list.length+' resultados)</strong>'+
       '<div class="fact-arca-grid">'+list.map(x=>'<span>'+esc(x.id)+'</span><strong>'+esc(x.nombre)+'</strong>').join('')+'</div>';
   }else if(action==='wsfe-last'){
     target.innerHTML='<strong>Último comprobante autorizado · Homologación</strong><div class="fact-arca-grid"><span>Punto de venta</span><strong>'+esc(data.ptoVta)+'</strong><span>Tipo de comprobante (código)</span><strong>'+esc(data.cbteTipo)+'</strong><span>Último número autorizado</span><strong>'+esc(String(data.ultimo))+'</strong></div><p>Consulta de lectura. No habilita emisión ni genera comprobantes.</p>';
   }else{
     const list=data.puntos||[];
     target.innerHTML='<strong>Puntos de venta de homologación ('+list.length+')</strong>'+
       '<div class="fact-arca-grid">'+list.map(x=>'<span>Punto '+esc(x.numero)+'</span><strong>'+esc(x.tipo)+'</strong>').join('')+'</div>'+
       (list.length?'':'<p><strong>Sin puntos de venta informados.</strong> '+esc(data.advertencia||'ARCA no devolvió registros de puntos de venta para este CUIT en homologación.')+'</p><p>La comunicación y la autenticación funcionan; esto no habilita un punto de venta ni permite emitir comprobantes. No se alteraron puntos de venta reales.</p>');
   }
 }catch(e){target.textContent='No se pudo consultar WSFEv1: '+(e.message||e);}
 finally{btn.disabled=false;}
}
async function testWSAA(){
 const target=$('factARCAResult'),btn=$('factTestWSAA');
 if(!confirm('Se realizará una autenticación real contra ARCA HOMOLOGACIÓN con tu certificado personal de pruebas. No se emitirán facturas. ¿Continuar?'))return;
 btn.disabled=true;target.textContent='Solicitando ticket de acceso de homologación WSAA…';
 try{
 const {data,error}=await base.db.functions.invoke('arca-homologacion-arcuva-test',{body:{action:'login-test'}});
 if(error)throw error;
 if(!data?.ok){target.textContent='No se pudo autenticar: '+(data?.codigo?data.codigo+' · ':'')+(data?.mensaje||'Respuesta no válida');return;}
 target.innerHTML='<strong>Autenticación WSAA correcta</strong><p>Ambiente: Homologación · Servicio: wsfe · CUIT: 20-29399906-7.</p>'+
 '<p>Ticket válido hasta: '+esc(data.expira||'No informado')+'</p><p>Token y Sign permanecen en el servidor. No se emitieron comprobantes.</p>';
 }catch(err){target.textContent='La prueba WSAA no se completó: '+(err.message||err);}
 finally{btn.disabled=false;}
}
async function checkARCA(){
 const el=$('factARCAResult'),btn=$('factCheckARCA');
 if(!base.getProfile())return;
 el.textContent='Consultando configuración de homologación…';btn.disabled=true;
 try{
   const {data,error}=await base.db.functions.invoke('arca-homologacion-arcuva-test',{body:{action:'status'}});
   if(error)throw error;
   if(!data?.ok)throw Error(data?.error||'No se pudo verificar la configuración.');
   const yes=x=>x?'Configurado':'Pendiente';
   el.innerHTML='<div class="fact-arca-grid"><span>Ambiente</span><strong>Homologación</strong>'+
      '<span>Certificado digital</span><strong>'+yes(data.certificadoConfigurado)+'</strong>'+
      '<span>Clave privada (servidor)</span><strong>'+yes(data.clavePrivadaConfigurada)+'</strong>'+
      '<span>CUIT emisor</span><strong>'+yes(data.cuitConfigurado)+'</strong>'+
      '<span>Autenticación WSAA</span><strong>Implementado · verificar conexión</strong>'+
      '<span>Servicio WSFEv1</span><strong>Implementado · verificar conexión</strong>'+
      '<span>Emisión fiscal</span><strong>Bloqueada</strong></div><p>'+esc(data.mensaje||'')+'</p>';
 }catch(e){el.textContent='No se pudo verificar el backend de pruebas: '+(e.message||String(e));}
 finally{btn.disabled=false;}
}
async function loadClients(){
 const {data:gs,error:ge}=await base.db.from('grupos').select('id').eq('empresa_id',EMP).eq('activo',true);
 if(ge)throw ge;
 const ids=(gs||[]).map(g=>g.id);
 if(!ids.length)clients=[];
 else{
 const {data,error}=await base.db.from('clientes').select('id,nombre,razon_social,cuit,condicion_iva,direccion,condiciones_venta,grupo_id,email,telefono').in('grupo_id',ids).order('nombre');
 if(error)throw error;clients=(data||[]).filter(c=>ids.includes(c.grupo_id));
 }
 const selected=$('factCliente').value;
 $('factCliente').innerHTML='<option value="">Seleccionar cliente…</option>'+clients.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.nombre)+'</option>').join('');
 if(clients.some(c=>c.id===selected))$('factCliente').value=selected;optionList();preview();
}
async function loadDrafts(){
 try{
 const {data,error}=await base.db.from(TABLE).select('id,cliente_id,campania_id,campania_ids,tipo,fecha,items,creado_en,actualizado_en').eq('empresa_id',EMP).order('actualizado_en',{ascending:false}).limit(100);
 if(error)throw error;drafts=data||[];
 renderHistory();
 }catch(e){$('factHistory').textContent='No se pudieron consultar los borradores: '+(e.message||e);}
}
function draftTotal(d){
 return (Array.isArray(d.items)?d.items:[]).reduce((sum,it)=>money(sum+money(Number(it.cantidad||0)*Number(it.precio||0)*(1+Number(it.iva||0)/100))),0);
}
function renderHistory(){
 const box=$('factHistory');if(!box)return;
 const search=($('factSearch')?.value||'').trim().toLocaleLowerCase('es');
 const name=d=>clients.find(c=>c.id===d.cliente_id)?.nombre||'Cliente no encontrado';
 const filtered=drafts.filter(d=>{
   const client=clients.find(c=>c.id===d.cliente_id);
   return [name(d),client?.razon_social,client?.cuit,...(Array.isArray(d.items)?d.items.map(it=>it.concepto):[])].join(' ').toLocaleLowerCase('es').includes(search);
 });
 const sort=$('factSort')?.value||'recent';
 filtered.sort((a,b)=>sort==='client'?name(a).localeCompare(name(b),'es'):sort==='old'?String(a.actualizado_en).localeCompare(String(b.actualizado_en)):String(b.actualizado_en).localeCompare(String(a.actualizado_en)));
 $('factHistoryCount').textContent=filtered.length+' de '+drafts.length+' borradores';
 box.innerHTML=filtered.length?'<div class="fact-history-list">'+filtered.map(d=>'<div class="fact-draft"><div class="fact-draft-meta"><strong>'+esc(name(d))+'</strong><small>Tipo '+esc(d.tipo)+' · '+esc(d.fecha)+' · '+esc(Array.isArray(d.items)?d.items.length:0)+' concepto(s)</small><span class="fact-draft-total">'+esc(pesos(draftTotal(d)))+'</span></div><div class="fact-draft-actions"><button class="secondary" type="button" data-edit="'+esc(d.id)+'">Abrir</button><button class="secondary" type="button" data-copy="'+esc(d.id)+'">Duplicar</button><button class="secondary" type="button" data-delete="'+esc(d.id)+'">Descartar</button></div></div>').join('')+'</div>':'<div class="empty">'+(drafts.length?'No hay borradores que coincidan con la búsqueda.':'Todavía no hay borradores guardados.')+'</div>';
 box.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>openDraft(b.dataset.edit)));
 box.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',()=>duplicateDraft(b.dataset.copy)));
 box.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>discard(b.dataset.delete)));
}
function openDraft(id){
 const d=drafts.find(x=>x.id===id);if(!d||!allowReplace())return;
 currentId=d.id;$('factTitle').textContent='Editar borrador';
 $('factCliente').value=d.cliente_id;$('factTipo').value=d.tipo;$('factFecha').value=d.fecha;
 optionList(Array.isArray(d.campania_ids)&&d.campania_ids.length?d.campania_ids:(d.campania_id?[d.campania_id]:[]));
 items=structuredClone(d.items);renderItems();rememberSaved();message('Borrador recuperado.');root.scrollIntoView({behavior:'smooth',block:'start'});
}
function duplicateDraft(id){
 const d=drafts.find(x=>x.id===id);
 if(!d||!allowReplace())return;
 currentId=null;
 $('factTitle').textContent='Nuevo borrador (copia)';
 $('factCliente').value=d.cliente_id;
 $('factTipo').value=d.tipo;
 $('factFecha').value=dateToday();
 optionList(Array.isArray(d.campania_ids)&&d.campania_ids.length?d.campania_ids:(d.campania_id?[d.campania_id]:[]));
 items=structuredClone(d.items);
 renderItems();
 // La copia nunca reutiliza el ID original: el primer guardado genera una fila nueva.
 isDirty=true;
 baseline='';updateDirty();
 message('Copia preparada. Revisá los datos y presioná Guardar borrador para crear uno nuevo.');
 root.scrollIntoView({behavior:'smooth',block:'start'});
}
async function save(){
 if(busy)return;const error=valid();if(error)return message(error,true);
 busy=true;$('factSave').disabled=true;message('Guardando…');
 try{
 const {data:{user},error:authError}=await base.db.auth.getUser();if(authError||!user)throw Error('La sesión no está activa.');
 const selectedIds=selectedCampaignIds();
 const data={empresa_id:EMP,creado_por:user.id,cliente_id:$('factCliente').value,campania_id:selectedIds[0]||null,campania_ids:selectedIds,tipo:$('factTipo').value,fecha:$('factFecha').value,items:items.map(i=>({concepto:i.concepto.trim(),cantidad:Number(i.cantidad),precio:Number(i.precio),iva:Number(i.iva)})),actualizado_en:new Date().toISOString()};
 let result;
 if(currentId){result=await base.db.from(TABLE).update(data).eq('id',currentId).eq('empresa_id',EMP).select('id').single();}
 else result=await base.db.from(TABLE).insert(data).select('id').single();
 if(result.error)throw result.error;
 currentId=result.data?.id||currentId;$('factTitle').textContent='Editar borrador';rememberSaved();message('Borrador guardado correctamente.');await loadDrafts();
 }catch(e){message('No se pudo guardar: '+(e.message||e),true);}
 finally{busy=false;$('factSave').disabled=false;}
}
async function discard(id){
 if(!confirm('¿Descartar este borrador de prueba? Esta acción no se puede deshacer.'))return;
 const {error}=await base.db.from(TABLE).delete().eq('id',id).eq('empresa_id',EMP);
 if(error){message('No se pudo descartar: '+error.message,true);return;}
 if(currentId===id)reset();await loadDrafts();
}

// V18: the existing personal draft remains separate from explicitly confirmed homologación.
function personalDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function cuitValid(value){const n=String(value).replace(/[-\s]/g,'');if(!/^\d{11}$/.test(n))return false;const w=[5,4,3,2,7,6,5,4,3,2];return (11-w.reduce((a,v,i)=>a+v*Number(n[i]),0)%11)%11===Number(n[10]);}
function personalField(id,label,type='text',extra=''){return '<label class="fact-field"><span>'+label+'</span><input id="'+id+'" type="'+type+'" '+extra+'></label>';}
function personalSelect(id,label,opts){return '<label class="fact-field"><span>'+label+'</span><select id="'+id+'">'+opts.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('')+'</select></label>';}
function initPersonal(){
 const host=$('factPersonalRoot');
 host.innerHTML='<details class="fact-card" style="margin-bottom:20px"><summary style="font-weight:800;color:#18365c;cursor:pointer">Facturación personal · Preparar factura C (V19)</summary><p class="fact-arca-caption">Separada de Arcuva. Borrador temporal. La validación de servidor envía únicamente los identificadores fiscales, fechas e importes necesarios; no guarda el borrador ni solicita CAE. La operación V18 es independiente y exige confirmación expresa. Usá datos ficticios para las primeras pruebas.</p><div class="fact-notice">La factura C corresponde a monotributistas o sujetos exentos de IVA. Confirmá tu condición fiscal antes de continuar. Los datos todavía no se contrastan con ARCA.</div><div class="fact-items-head"><h3>Datos del emisor</h3><button type="button" class="secondary" id="fpIssuerLoad">Recargar datos fiscales</button></div><p id="fpIssuerStatus" role="status" class="fact-arca-caption">Cargando datos fiscales del emisor…</p><div class="fact-grid">'+
 personalField('fpIssuer','Nombre y apellido / Razón social *','text','maxlength="150" autocomplete="off"')+personalField('fpCuit','CUIT del emisor *','text','maxlength="15" inputmode="numeric" autocomplete="off"')+
 personalSelect('fpIva','Condición IVA del emisor *',[['','Seleccionar'],['Monotributista','Monotributista'],['IVA exento','IVA exento']])+personalField('fpAddress','Domicilio fiscal *','text','maxlength="200" autocomplete="off"')+
 personalField('fpIibb','Ingresos Brutos / condición','text','maxlength="80"')+personalField('fpStart','Inicio de actividades','date')+'</div><div class="fact-items-head"><h3>Datos del receptor</h3></div><div class="fact-grid">'+
 personalField('fpName','Nombre / Razón social *','text','maxlength="150" autocomplete="off"')+personalSelect('fpCond','Condición IVA *',[['','Seleccionar'],['Responsable Inscripto','Responsable Inscripto'],['Monotributista','Monotributista'],['IVA exento','IVA exento'],['Consumidor final','Consumidor final']])+
 personalSelect('fpDocType','Tipo de documento',[['CUIT','CUIT'],['DNI','DNI'],['Sin identificar','Sin identificar (solo borrador de consumidor final)']])+personalField('fpDoc','Número de documento','text','maxlength="15" inputmode="numeric" autocomplete="off"')+personalField('fpClientAddress','Domicilio del receptor','text','maxlength="200" autocomplete="off"')+
 personalSelect('fpSale','Condición de venta *',[['','Seleccionar'],['Contado','Contado'],['Transferencia','Transferencia bancaria'],['Cuenta corriente','Cuenta corriente'],['Tarjeta','Tarjeta'],['Otra','Otra']])+'</div><div class="fact-items-head"><h3>Comprobante</h3><span class="fact-dirty">Factura C · PES</span></div><div class="fact-grid">'+
 personalField('fpDate','Fecha del comprobante *','date')+personalSelect('fpConcept','Concepto',[['2','Servicios'],['1','Productos'],['3','Productos y servicios']])+personalField('fpFrom','Servicio desde *','date')+personalField('fpTo','Servicio hasta *','date')+personalField('fpDue','Vencimiento de pago *','date')+'</div><div class="fact-items-head"><h3>Detalle</h3><button type="button" class="secondary" id="fpAdd">+ Agregar concepto</button></div><div id="fpRows"></div><div class="fact-total"><span>Importe total estimado (sin IVA discriminado)</span><strong id="fpTotal">$ 0,00</strong></div><div class="fact-actions"><button type="button" class="secondary" id="fpClear">Limpiar</button><button type="button" class="secondary" id="fpValidate">Validar borrador</button><button type="button" class="secondary" id="fpServerValidate">Validar en servidor</button><button type="button" class="secondary" id="fpFiscalCheck">Verificar parámetros ARCA</button><button type="button" class="secondary" id="fpCheckSequence">Consultar numeración de homologación</button><button type="button" class="primary" id="fpPrint">Vista previa / Imprimir PDF</button></div><p id="fpResult" role="status" class="fact-arca-caption">Sin validar. El borrador no es una factura autorizada.</p><div class="fact-notice"><strong>V19 · Autorización controlada en homologación</strong><p>Sin validez fiscal. Solo superadministradores. Comprobá el borrador con la nueva función antes de solicitar un CAE. La emisión depende del interruptor del servidor y de una confirmación expresa.</p><div class="fact-actions"><button type="button" class="secondary" id="fpV18Status">Consultar estado V19</button><button type="button" class="secondary" id="fpV19Preflight" disabled>Comprobar autorización (sin emitir)</button><button type="button" class="primary" id="fpV18Emit" disabled>Solicitar CAE de homologación</button><button type="button" class="secondary" id="fpV18Recover" disabled>Recuperar operación</button><button type="button" class="secondary" id="fpV18New" disabled>Nueva operación</button></div><p id="fpV18Result" role="status">Consultá el estado para verificar la nueva conexión con el servidor. No solicita CAE.</p></div></details>';
 const today=personalDate();for(const id of ['fpDate','fpFrom','fpTo','fpDue'])$(id).value=today;
 $('fpAdd').onclick=()=>{if($('fpRows').children.length<30)addPersonalRow();};
 $('fpRows').addEventListener('input',updatePersonalTotal);
 host.oninput=()=>{$('fpResult').textContent='Cambios sin validar. No se emitirá ningún comprobante.';};
 $('fpConcept').onchange=()=>{for(const id of ['fpFrom','fpTo','fpDue']){$(id).disabled=$('fpConcept').value==='1';}};
 $('fpDocType').onchange=()=>{$('fpDoc').disabled=$('fpDocType').value==='Sin identificar';if($('fpDoc').disabled)$('fpDoc').value='';};
 $('fpClear').onclick=()=>{if(confirm('¿Limpiar los datos personales de este borrador?'))initPersonal();};
 $('fpValidate').onclick=()=>{const d=personalRead();$('fpResult').textContent=d.error||'Validación local correcta. Total: '+pesos(d.total)+'. Pendiente de verificación fiscal y autorización de ARCA.';};
 $('fpServerValidate').onclick=async()=>{
 const d=personalRead(),output=$('fpResult'),btn=$('fpServerValidate');
 if(d.error){output.textContent=d.error;return;}
 const payload={cuit:d.cuit,doc:d.doc,docType:d.docType,iva:d.iva,condition:d.condition,date:d.date,concept:d.concept,from:d.from,to:d.to,due:d.due,sale:d.sale,rows:d.rows.map(r=>({qty:r.qty,price:r.price})),total:d.total};
 const snapshot=JSON.stringify(d);
 btn.disabled=true;output.textContent='Validando datos y calculando importes en el servidor. Sin emisión ni consulta a ARCA.';
 try{
 const {data,error}=await base.db.functions.invoke('facturacion-validacion-borrador-test',{body:payload});
 if(output!==$('fpResult'))return;
 if(JSON.stringify(personalRead())!==snapshot){output.textContent='Los datos cambiaron. Volvé a validar.';return;}
 if(error){let msg=error.message||'Error de conexión';try{const detail=await error.context?.json();if(detail?.error)msg=detail.error;}catch{}throw Error(msg);}
 if(!data?.ok)throw Error(data?.error||'Validación no confirmada');
 output.textContent='Validación de servidor correcta · '+data.conceptos+' concepto(s) · Total recalculado: '+pesos(data.total)+'. Sin CAE. No se verificó condición fiscal en ARCA.';
 }catch(e){if(output===$('fpResult'))output.textContent='Validación de servidor no completada: '+(e.message||e);}
 finally{btn.disabled=false;}
 };
 $('fpFiscalCheck').onclick=async()=>{
 const d=personalRead(),output=$('fpResult'),btn=$('fpFiscalCheck');
 if(d.error){output.textContent=d.error;return;}
 if(d.docType!=='CUIT'||d.cuit.replace(/[-\s]/g,'')!=='20293999067'){output.textContent='Esta etapa de prueba requiere el emisor personal de homologación y un receptor identificado por CUIT.';return;}
 const snapshot=JSON.stringify(d),conditionIds={'Responsable Inscripto':'1','IVA exento':'4','Consumidor final':'5','Monotributista':'6'};
 btn.disabled=true;output.textContent='Consultando catálogos de ARCA en homologación. No se envían los datos del cliente ni se solicita CAE.';
 try{
 const {data,error}=await base.db.functions.invoke('facturacion-catalogos-homo-test',{body:{action:'catalogos-c'}});
 if(output!==$('fpResult'))return;
 if(JSON.stringify(personalRead())!==snapshot){output.textContent='Los datos cambiaron. Volvé a verificar.';return;}
 if(error){let msg=error.message||'Error de conexión';try{const detail=await error.context?.json();if(detail?.error)msg=detail.error;}catch{}throw Error(msg);}
 const c=data?.catalogos;
 if(!data?.ok||!c){const issues=c?Object.entries(c).filter(([,v])=>!v?.ok).map(([k,v])=>k+': '+(v.error||v.errores?.map(e=>e.codigo+' '+e.mensaje).join('; ')||'sin respuesta válida')).join(' | '):data?.error;throw Error(issues||'No se completaron los catálogos');}
 const date=d.date.replace(/-/g,'');
 const valid=(row,id)=>(function valid(row,id,date){const from=String(row.desde??"").trim(),to=String(row.hasta??"").trim().toUpperCase();return String(row.id).trim()===id&&(!from||(/^\d{8}$/.test(from)&&from<=date))&&(["","NULL","00000000"].includes(to)||(/^\d{8}$/.test(to)&&to>=date));})(row,id,date);
 const type=c.tipos.items.find(r=>valid(r,'11')),concept=c.conceptos.items.find(r=>valid(r,d.concept)),doc=c.documentos.items.find(r=>valid(r,'80')),cond=c.condiciones.items.find(r=>String(r.id)===conditionIds[d.condition]&&r.clase==='C');
 if(!type||!concept||!doc||!cond){
 const detail=(key,id)=>{const r=c[key].items.find(x=>String(x.id).trim()===id);return key+' '+id+(r?' (desde '+(r.desde||'sin dato')+', hasta '+(r.hasta||'sin dato')+')':' (no figura en catálogo)');};
 throw Error('Parámetro no admitido para fecha '+d.date+': '+[!type&&detail('tipos','11'),!concept&&detail('conceptos',d.concept),!doc&&detail('documentos','80'),!cond&&detail('condiciones',conditionIds[d.condition])].filter(Boolean).join(' | '));
 }
 const n=c.numeracion.ultimo;if(!Number.isSafeInteger(n)||n<0||n>=99999999)throw Error('Numeración inválida');
 output.textContent='Parámetros ARCA compatibles · '+type.nombre+' (11) · '+concept.nombre+' ('+concept.id+') · '+doc.nombre+' (80) · '+cond.nombre+' ('+cond.id+') · Último: 00001-'+String(n).padStart(8,'0')+' · Próximo orientativo: '+String(n+1).padStart(8,'0')+'. Solo catálogo; no verifica padrón del receptor, no reserva número ni solicita CAE.';
 }catch(e){if(output===$('fpResult'))output.textContent='Verificación ARCA no completada: '+(e.message||e);}
 finally{btn.disabled=false;}
 };
 $('fpCheckSequence').onclick=async()=>{
  const d=personalRead(),output=$('fpResult'),button=$('fpCheckSequence');
  if(d.error){output.textContent=d.error;return;}
  button.disabled=true;output.textContent='Consultando numeración de Factura C en homologación. No se envían datos del cliente.';
  try{
   const {data,error}=await base.db.functions.invoke('arca-homologacion-arcuva-test',{body:{action:'wsfe-last',ptoVta:1,cbteTipo:11}});
   if(error||!data?.ok||!Number.isSafeInteger(data.ultimo)||data.ultimo<0)throw Error('No se obtuvo numeración válida.');
   output.textContent='Última factura C autorizada en homologación: 00001-'+String(data.ultimo).padStart(8,'0')+'. Próximo número orientativo: '+String(data.ultimo+1).padStart(8,'0')+'. Consulta de lectura, sin reserva ni emisión de CAE.';
  }catch(e){output.textContent='No se pudo verificar numeración: '+(e.message||e);}
  finally{button.disabled=false;}
 };
 $('fpPrint').onclick=()=>{const d=personalRead();if(d.error){$('fpResult').textContent=d.error;return;}printPersonal(d);};
 addPersonalRow();
 // V18: explicit confirmation, opaque operation identifier, no automatic resend.
 initVariableHomo();
 initProductionCheck();
 initPersonalIssuer();
 initProductionIssue();
 v22Personal();
}




function initProductionIssue(){
 const panel=$('fpV20Result')?.closest('.fact-notice');if(!panel)return;
 panel.insertAdjacentHTML('afterend','<div class="fact-notice" style="border:1px solid #a2b9cf;background:#eaf3fb;margin-top:14px"><strong>V21 · Emisión fiscal de Factura C · Producción</strong><p>Solo emisor personal, punto 00002. Comprobá el borrador antes de emitir. Una factura aprobada tiene validez fiscal. No reenvíes una operación incierta.</p><div class="fact-actions"><button type="button" class="secondary" id="fpV21Status">Consultar estado V21</button><button type="button" class="secondary" id="fpV21Check" disabled>Comprobar borrador para emitir</button><button type="button" class="primary" id="fpV21Emit" disabled>Emitir factura real</button><button type="button" class="secondary" id="fpV21Recover" disabled>Recuperar operación</button><button type="button" class="secondary" id="fpV21Print" disabled>Factura autorizada / PDF</button><button type="button" class="secondary" id="fpV21New" disabled>Nueva factura</button></div><p id="fpV21Result" role="status" class="fact-arca-caption">Consultá el estado. No se emitirá ninguna factura automáticamente.</p></div>');
 const status=$('fpV21Status'),verify=$('fpV21Check'),emit=$('fpV21Emit'),recover=$('fpV21Recover'),print=$('fpV21Print'),fresh=$('fpV21New'),out=$('fpV21Result');
 let id=null,key=null,record=null,checked=false,enabled=false,busy=false,uncertain=false,preflight=null;
 const pending=()=>record&&['PENDIENTE','ERROR'].includes(record.estado);
 const terminal=()=>record&&['APROBADO','RECHAZADO'].includes(record.estado);
 const isId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
 const remember=v=>{id=v;try{if(key){if(v)localStorage.setItem(key,v);else localStorage.removeItem(key);}}catch{}};
 async function owner(){
  const {data,error}=await base.db.auth.getUser();if(error||!data?.user?.id)throw Error('Sesión requerida.');
  const k='nextwork.produccion.v21.operacion.'+data.user.id;
  if(key===k)return;key=k;id=null;record=null;checked=false;enabled=false;preflight=null;uncertain=false;
  try{const old=localStorage.getItem(k);if(isId(old))id=old;}catch{}
 }
 function controls(){
  status.disabled=busy;verify.disabled=busy||!checked||!!record||uncertain;emit.disabled=busy||!checked||!enabled||!preflight||!!record||uncertain;
  recover.disabled=busy||!pending();print.disabled=busy||record?.estado!=='APROBADO';fresh.disabled=busy||!terminal();
 }
 function draftPayload(){
  const d=personalRead();if(d.error)throw Error(d.error);
  return {cuit:d.cuit,iva:d.iva,name:d.name,clientAddress:d.clientAddress,condition:d.condition,docType:d.docType,doc:d.doc,date:d.date,concept:d.concept,from:d.from,to:d.to,due:d.due,sale:d.sale,rows:d.rows.map(r=>({description:r.description,qty:r.qty,price:r.price})),total:d.total};
 }
 async function invoke(body){
  const {data,error}=await base.db.functions.invoke('facturacion-autorizacion-prod',{body});
  if(error){let message='La operación no pudo confirmarse. Consultá estado; no reenvíes.';try{const j=await error.context?.json();if(j?.error)message=j.error;}catch{}throw Error(message);}
  if(!data?.ok||data.version!=='V21'||data.ambiente!=='produccion'||typeof data.configuracionCompleta!=='boolean'||typeof data.emisionHabilitada!=='boolean')throw Error('Respuesta de producción no confirmada.');
  return data;
 }
 function show(data){
  checked=data.configuracionCompleta;enabled=data.emisionHabilitada===true&&checked;record=data.registro||null;
  if(record){if(!isId(record.id)||record.ptoVta!==2||record.tipo!==11||!Number.isSafeInteger(record.numero)||!['PENDIENTE','ERROR','APROBADO','RECHAZADO'].includes(record.estado))throw Error('Registro fiscal no confirmado.');remember(record.id);preflight=null;}
  const parts=['V21: '+(checked?'configuración completa':'configuración pendiente'),enabled?'Emisión real habilitada mediante confirmación':'Emisión desactivada en el servidor'];
  if(record){
   parts.push('Estado: '+record.estado,'Comprobante 00002-'+String(record.numero).padStart(8,'0'));
   if(Number.isSafeInteger(record.datos?.totalCents))parts.push('Total: '+pesos(record.datos.totalCents/100));
   if(record.estado==='APROBADO'){
    const r=record.respuesta;if(!/^\d{14}$/.test(r?.cae||'')||!/^\d{8}$/.test(r?.vencimiento||''))throw Error('Resultado autorizado incompleto; consultá estado.');
    parts.push('CAE de producción: '+r.cae,'Vencimiento: '+r.vencimiento,'Factura autorizada');
    if(v22DraftId&&v22LinkedOperation===record.id){v22DraftId=null;v22LinkedOperation=null;v22Msg('v22DraftStatus','Factura autorizada. El borrador vinculado ya no figura entre pendientes.');}
   }
   if(pending())parts.push('Operación sin resolver. No reenviar. Usá Recuperar operación.');
   if(record.estado==='RECHAZADO')parts.push('Rechazo definitivo. Corregí los datos antes de una nueva operación.');
   for(const x of [...(record.respuesta?.errores||[]),...(record.respuesta?.observaciones||[])].slice(0,10))if(x?.codigo)parts.push(String(x.codigo)+' '+String(x.mensaje||''));
   if(data.consulta?.motivo)parts.push('Recuperación: '+data.consulta.motivo);
  }else parts.push('Sin operación registrada para este identificador.');
  out.textContent=parts.join(' · ');
 }
 async function run(action,payload=null){
  if(busy)return;busy=true;controls();
  try{
   await owner();
   if(action==='status'){preflight=null;show(await invoke({action,...(id?{requestId:id}:{})}));uncertain=false;}
   if(action==='preflight'){
    if(record||uncertain)throw Error('Consultá o recuperá la operación actual.');
    await loadLocalQR();if(typeof window.qrcode!=='function')throw Error('No se confirmó el generador QR.');
    if(!id)remember(crypto.randomUUID());
    preflight=null;
    const data=await invoke({action,requestId:id,borrador:payload});show(data);
    if(record)return;
    const p=data.preflight;
    if(!p?.ok||p.ptoVta!==2||!Number.isSafeInteger(p.numero)||p.numero<1||p.numero>99999999||p.totalCents!==Math.round(payload.total*100)||typeof p.huella!=='string'||!/^\w{64}$/.test(p.huella)||p.emisionSolicitada!==false||p.reservaCreada!==false)throw Error('Comprobación de borrador incompleta.');
    preflight={...p,snapshot:JSON.stringify(payload)};
    out.textContent='Borrador listo para emisión fiscal · 00002-'+String(p.numero).padStart(8,'0')+' · Total: '+pesos(p.totalCents/100)+' · '+(enabled?'Emisión disponible con confirmación expresa.':'Emisión desactivada. No se solicitó CAE ni se reservó el número.');
   }
   if(action==='emit'){
    if(!checked||!enabled||!preflight||record||uncertain||preflight.snapshot!==JSON.stringify(payload))throw Error('Comprobá nuevamente el mismo borrador.');
    if(JSON.stringify(draftPayload())!==JSON.stringify(payload))throw Error('Los datos cambiaron. Comprobá nuevamente.');
    await v22SaveDraft(id);
    const p=preflight;if(!p||p.snapshot!==JSON.stringify(payload)){const {error}=await base.db.from(V22D).update({operation_id:null}).eq('id',v22DraftId).eq('operation_id',id);if(!error)v22LinkedOperation=null;throw Error(error?'El borrador quedó vinculado. Consultá estado; no reenvíes.':'El borrador cambió durante el guardado. Comprobá nuevamente.');}preflight=null;uncertain=true;out.textContent='Reservando y solicitando autorización fiscal. No cierres la página ni reenvíes.';
    const data=await invoke({action,requestId:id,borrador:payload,huella:p.huella,numeroEsperado:p.numero,confirmacion:'EMITIR-FACTURA-C-PRODUCCION'});
    show(data);uncertain=!record;
   }
   if(action==='recover'){
    if(!pending())throw Error('No hay una operación sin resolver.');
    show(await invoke({action,requestId:id}));uncertain=false;
   }
  }catch(e){preflight=null;out.textContent='V21: '+(e.message||'No se confirmó la operación.');}
  finally{busy=false;controls();}
 }
 status.onclick=()=>run('status');
 verify.onclick=()=>{try{run('preflight',draftPayload());}catch(e){out.textContent=e.message;}};
 emit.onclick=()=>{
  try{const d=draftPayload();if(!preflight||preflight.snapshot!==JSON.stringify(d)){preflight=null;controls();throw Error('El borrador cambió. Volvé a comprobarlo.');}
   if(!confirm('ATENCIÓN: vas a emitir una FACTURA C REAL con validez fiscal.\nComprobante: 00002-'+String(preflight.numero).padStart(8,'0')+'\nCliente: '+d.name+'\nTotal: '+pesos(d.total)+'\nConfirmá que los datos son correctos y que esta operación no fue facturada por otro medio. ¿Emitir ahora?'))return;
   run('emit',d);
  }catch(e){out.textContent=e.message;}
 };
 recover.onclick=()=>run('recover');print.onclick=()=>printFiscalV21(record,out);
 fresh.onclick=()=>{if(!terminal()||!confirm('¿Iniciar una nueva factura? El comprobante anterior queda guardado.'))return;record=null;preflight=null;uncertain=false;remember(null);out.textContent='Nueva operación. Cargá otro borrador y comprobalo; no se ha reservado número.';controls();};
 const host=panel.closest('details');if(host){host.addEventListener('input',()=>{if(preflight){preflight=null;controls();out.textContent='El borrador cambió. Comprobalo nuevamente.';}});host.addEventListener('change',()=>{if(preflight){preflight=null;controls();out.textContent='El borrador cambió. Comprobalo nuevamente.';}});}
 controls();run('status');
}
async function printFiscalV21(record,out){
 if(record?.estado!=='APROBADO'||record.ptoVta!==2||record.tipo!==11||!/^\d{14}$/.test(record.respuesta?.cae||'')||!/^\d{8}$/.test(record.respuesta?.vencimiento||'')){out.textContent='No hay un comprobante aprobado y completo para imprimir.';return;}
 const d=record.datos,r=record.respuesta,n=String(record.numero).padStart(8,'0'),date=String(d.date).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
 const target=window.open('','_blank');
 try{
  await loadLocalQR();
  const qrData={ver:1,fecha:date,cuit:Number(d.issuer.cuit),ptoVta:2,tipoCmp:11,nroCmp:record.numero,importe:d.totalCents/100,moneda:'PES',ctz:1,tipoDocRec:d.docType,nroDocRec:Number(d.docNumber),tipoCodAut:'E',codAut:Number(r.cae)};
  const code=window.qrcode(0,'M');code.addData('https://www.arca.gob.ar/fe/qr/?p='+encodeURIComponent(btoa(JSON.stringify(qrData))));code.make();const qr=code.createDataURL(4,16);
  const dt=x=>esc(String(x||'').replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3').split('-').reverse().join('/'));
  const field=(k,v)=>'<div><b>'+esc(k)+': </b>'+esc(String(v??''))+'</div>';
  const codes=await v22FiscalCodes(record);
  const itemRows=d.items.map((a,i)=>'<tr><td>'+esc(codes[i]||'')+'</td><td>'+esc(a.description)+'</td><td>'+esc(String(a.qtyMilli/1000))+'</td><td>'+esc(pesos(a.priceCents/100))+'</td><td>'+esc(pesos(a.lineCents/100))+'</td></tr>').join('');
  const title='Factura-C-00002-'+n;
  const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><style>@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;background:#eef2f7;color:#111;font:12px Arial,sans-serif}.toolbar{max-width:210mm;margin:12px auto;padding:8px}button{background:#163859;color:white;padding:12px 18px;border:0;border-radius:5px;cursor:pointer}.sheet{max-width:210mm;min-height:297mm;margin:0 auto;background:white;padding:12mm;display:flex;flex-direction:column;line-height:1.5}.top{text-align:center;font-size:13px;letter-spacing:.08em;border-bottom:1px solid #555;padding-bottom:5px}.head{display:grid;grid-template-columns:1fr 64px 1fr;gap:14px;border-bottom:1px solid #333;padding:12px 0;overflow-wrap:anywhere}.letter{text-align:center;border:1px solid #222;align-self:start}.letter strong{font-size:35px;display:block}.letter small{border-top:1px solid #222;display:block}h1{margin:0;font-size:23px}h2{font-size:13px;margin:0 0 9px}.block{border:1px solid #777;margin-top:14px;padding:10px;overflow-wrap:anywhere}.grid{display:grid;grid-template-columns:1fr 1fr;gap:5px 12px}table{border-collapse:collapse;width:100%;margin-top:12px;table-layout:fixed}th,td{border-bottom:1px solid #bbb;padding:8px;text-align:right;overflow-wrap:anywhere}th{background:#eee}th:first-child,td:first-child{text-align:center;width:10%}th:nth-child(2),td:nth-child(2){text-align:left;width:40%}tr{break-inside:avoid}.total{align-self:end;min-width:50%;border:1px solid #555;margin-top:16px;padding:10px;display:flex;justify-content:space-between;font-size:16px;font-weight:700;gap:12px}.spacer{flex:1;min-height:20px}footer{border-top:1px solid #333;padding-top:10px;display:grid;grid-template-columns:100px 1fr;gap:16px;break-inside:avoid}footer img{width:100px;height:100px}.note{font-size:10px;margin-top:5px}@media(max-width:650px){.sheet{padding:18px;min-height:0}.head{grid-template-columns:1fr 48px 1fr;gap:7px}.grid{grid-template-columns:1fr}.total{min-width:0;width:100%}}@media print{body{background:white}.toolbar{display:none}.sheet{padding:0;margin:0;min-height:267mm;max-width:none}.head,.block,.total,footer{break-inside:avoid}}</style></head><body><div class="toolbar"><button onclick="window.print()">Imprimir / Guardar como PDF</button></div><main class="sheet"><div class="top">ORIGINAL</div><header class="head"><div><h2>NEXT WORK</h2>'+field('Razón social',d.issuer.name)+field('Domicilio fiscal',d.issuer.address)+field('Condición IVA','Responsable Monotributo')+'</div><div class="letter"><strong>C</strong><small>COD. 011</small></div><div><h1>FACTURA</h1>'+field('Punto de venta','00002')+field('Comp. Nro.',n)+field('Fecha de emisión',dt(date))+field('CUIT',d.issuer.cuit)+field('Ingresos Brutos',d.issuer.iibb)+field('Inicio de actividades',dt(d.issuer.start))+'</div></header><section class="block"><div class="grid">'+field('Nombre / Razón social',d.receiver.name)+field('CUIT',d.docNumber)+field('Domicilio',d.receiver.address)+field('Condición IVA',d.receiver.condition)+field('Condición de venta',d.sale)+'</div></section><section class="block"><h2>'+esc(({1:'Productos',2:'Servicios',3:'Productos y servicios'})[d.concept])+'</h2>'+(d.concept!==1?'<div class="grid">'+field('Período desde',dt(d.from))+field('Hasta',dt(d.to))+field('Vencimiento de pago',dt(d.due))+'</div>':'')+'<table><thead><tr><th>Código</th><th>Producto / Servicio</th><th>Cantidad</th><th>Precio unitario</th><th>Subtotal</th></tr></thead><tbody>'+itemRows+'</tbody></table></section><div class="total"><span>Importe total (PES)</span><span>'+esc(pesos(d.totalCents/100))+'</span></div><div class="spacer"></div><footer><img src="'+qr+'" alt="Código QR de ARCA"><div><h2>Comprobante autorizado</h2>'+field('CAE',r.cae)+field('Vencimiento CAE',dt(r.vencimiento))+'<div class="note">La autorización de ARCA se refiere a los aspectos formales del comprobante y no implica reconocimiento de la existencia o legitimidad de la operación.</div></div></footer></main></body></html>';
  const uri=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  if(target){try{target.opener=null;}catch{}target.location.replace(uri);}else{out.textContent='El navegador bloqueó la ventana. ';const link=document.createElement('a');link.href=uri;link.target='_blank';link.rel='noopener';link.textContent='Abrir factura autorizada';out.appendChild(link);}
  setTimeout(()=>URL.revokeObjectURL(uri),30*60*1000);
 }catch(e){try{target?.close();}catch{}out.textContent='Factura autorizada guardada. No se pudo generar la vista de impresión: '+(e.message||'error de QR')+'. No emitas otra factura; recuperá el comprobante.';}
}

function initPersonalIssuer(){
 const status=$('fpIssuerStatus'),btn=$('fpIssuerLoad');
 const name=$('fpIssuer'),cuit=$('fpCuit'),iva=$('fpIva'),dom=$('fpAddress'),iibb=$('fpIibb'),start=$('fpStart');
 if(!status||!btn||!name||!cuit||!iva||!dom||!iibb||!start)return;
 let busy=false;
 async function load(){
  if(busy)return;busy=true;btn.disabled=true;status.textContent='Cargando datos fiscales del emisor…';
  try{
   const {data,error}=await base.db.functions.invoke('facturacion-conexion-prod',{body:{action:'issuer-profile'}});
   const p=data?.emisor;
   if(error||!data?.ok||data.version!=='V20'||data.ambiente!=='produccion'||data.soloLectura!==true||!p||typeof p.nombre!=='string'||!p.nombre||typeof p.domicilio!=='string'||!p.domicilio||typeof p.cuit!=='string'||!/^\d{11}$/.test(p.cuit)||!cuitValid(p.cuit)||p.condicion!=='Monotributista')throw Error('No se pudo comprobar el perfil fiscal.');
   if(!status.isConnected)return;
   name.value=p.nombre;cuit.value=p.cuit;iva.value=p.condicion;dom.value=p.domicilio;
   name.readOnly=cuit.readOnly=dom.readOnly=true;iva.disabled=true;
   if(typeof p.iibb==='string'&&p.iibb){iibb.value=p.iibb;iibb.readOnly=true;}
   if(typeof p.inicio==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(p.inicio)&&!start.value)start.value=p.inicio;
   status.textContent='Datos fiscales cargados automáticamente desde la configuración del servidor. '+(!p.iibb||!p.inicio?'Ingresos Brutos e inicio de actividades: pendientes de completar en el perfil si corresponden.':'');
  }catch(e){if(status.isConnected)status.textContent='No se pudo recuperar el perfil fiscal. Usá Recargar datos fiscales; no se modificó el borrador.';}
  finally{busy=false;btn.disabled=false;}
 }
 btn.onclick=load;load();
}

function initProductionCheck(){
 const homoOut=$('fpV18Result'),panel=homoOut?.closest('.fact-notice');
 if(!panel)return;
 panel.insertAdjacentHTML('afterend','<div class="fact-notice" style="border:1px solid #b9cadf;background:#f1f6fc;margin-top:14px"><strong>V20 · ARCA producción · Verificación de conexión</strong><p>Solo superadministradores. Consulta real del punto de venta 00002, numeración y validación del borrador personal. Para esta etapa: emisor monotributista, receptor con CUIT y máximo $1.000.000. No solicita CAE ni reserva comprobantes; la emisión permanece desactivada.</p><div class="fact-actions"><button type="button" class="secondary" id="fpV20Status">Consultar configuración V20</button><button type="button" class="primary" id="fpV20Check">Verificar conexión con ARCA</button><button type="button" class="secondary" id="fpV20Preflight">Comprobar factura real (sin emitir)</button></div><p id="fpV20Result" role="status" class="fact-arca-caption">Sin verificar. No se emitieron comprobantes desde esta función.</p></div>');
 const status=$('fpV20Status'),check=$('fpV20Check'),preflight=$('fpV20Preflight'),out=$('fpV20Result');
 async function run(action){
  let borrador=null;
  if(action==='preflight'){
   const d=personalRead();if(d.error){out.textContent='Completá el borrador personal: '+d.error;return;}
   borrador={cuit:d.cuit,iva:d.iva,condition:d.condition,docType:d.docType,doc:d.doc,date:d.date,concept:d.concept,from:d.from,to:d.to,due:d.due,sale:d.sale,rows:d.rows.map(r=>({description:r.description,qty:r.qty,price:r.price})),total:d.total};
  }
  status.disabled=check.disabled=preflight.disabled=true;
  out.textContent=action==='status'?'Consultando configuración…':'Comprobando conexión real con ARCA, sin solicitar CAE…';
  try{
   const {data,error}=await base.db.functions.invoke('facturacion-conexion-prod',{body:borrador?{action,borrador}:{action}});
   if(error){let msg='No se pudo confirmar la consulta de producción.';try{const d=await error.context?.json();if(d?.error){msg=d.error+(d.codigoWSAA?' · Código WSAA: '+d.codigoWSAA:'');const p=d.puntoDiagnostico;if(p&&typeof p.estado==='string'){const parts=[p.estado];if(Number.isSafeInteger(p.cantidadPuntos))parts.push('Puntos encontrados: '+p.cantidadPuntos);if(Array.isArray(p.puntos))parts.push('Puntos informados: '+(p.puntos.join(', ')||'ninguno'));if(p.tipoEmision)parts.push('Tipo informado: '+p.tipoEmision);if(p.bloqueado)parts.push('Bloqueado: '+p.bloqueado);if(p.fechaBaja)parts.push('Fecha de baja: '+p.fechaBaja);if(Array.isArray(p.codigos)&&p.codigos.length)parts.push('Códigos ARCA: '+p.codigos.join(', '));if(Array.isArray(p.eventos)&&p.eventos.length)parts.push('Eventos ARCA: '+p.eventos.join(', '));if(p.codigoFault)parts.push('Código SOAP: '+p.codigoFault);if(d.numeracionConfirmada===true&&Number.isSafeInteger(d.ultimo)&&d.ultimo>=0){parts.push('Numeración confirmada: último '+d.ultimo);if(Number.isSafeInteger(d.proximo)&&d.proximo===d.ultimo+1)parts.push('Próximo orientativo: 00002-'+String(d.proximo).padStart(8,'0'));}else if(d.numeracionConfirmada===false){parts.push('Numeración no confirmada');}msg+=' · '+parts.join(' · ');}}}catch{}throw Error(msg);}
   if(!data?.ok||data.version!=='V20'||data.ambiente!=='produccion'||data.soloLectura!==true||data.emisionHabilitada!==false||data.emisionSolicitada!==false)throw Error('Respuesta V20 no confirmada.');
   const diag=data.diagnostico||{},labels={ambiente:'Ambiente',cuit:'CUIT emisor',puntoVenta:'Punto de venta',certificado:'Certificado',clave:'Clave privada',interruptor:'Interruptor de emisión desactivado'};
   const parts=['Conexión V20 confirmada','Ambiente: producción','Configuración: '+(data.configuracionCompleta?'completa':'pendiente')];
   for(const k of Object.keys(labels))if(['CORRECTO','PRESENTE','AUSENTE','INVALIDO'].includes(diag[k]))parts.push(labels[k]+': '+diag[k].toLowerCase());
   if(action==='check'||action==='preflight'){
    if(data.wsaa!==true||data.puntoHabilitado!==true||data.ptoVta!==2||data.tipo!==11||!Number.isSafeInteger(data.ultimo)||data.ultimo<0||data.ultimo>99999999)throw Error('ARCA no confirmó autenticación y numeración.');
    parts.push('WSAA: autenticación correcta','Punto 00002: habilitado para CAE',data.ultimo===0?'Sin Facturas C autorizadas en este punto de venta':'Última Factura C: 00002-'+String(data.ultimo).padStart(8,'0'));
    if(data.ultimo<99999999&&data.proximo===data.ultimo+1)parts.push('Próximo número orientativo: 00002-'+String(data.proximo).padStart(8,'0'));
   }
   if(action==='preflight'){
    const pf=data.preflight;
    if(!pf?.ok||pf.catalogoConfirmado!==true||pf.reservaCreada!==false||pf.padronVerificado!==false||!Number.isSafeInteger(pf.totalCents)||pf.totalCents!==Math.round(borrador.total*100)||pf.netCents!==pf.totalCents||pf.ivaCents!==0)throw Error('Validación de borrador no confirmada.');
    parts.push('Borrador comprobado', 'Total recalculado: '+pesos(pf.totalCents/100),'Factura C: IVA $0,00','Condición IVA del receptor: catálogo compatible (no se verificó padrón)');
   }
   parts.push('Solo lectura. Sin reserva. Emisión desactivada. No se solicitó CAE.');
   out.textContent=parts.join(' · ');
  }catch(e){out.textContent='Verificación V20 no completada: '+(e.message||'Error de conexión')+' · No se solicitó CAE.';}
  finally{status.disabled=check.disabled=preflight.disabled=false;}
 }
 status.onclick=()=>run('status');check.onclick=()=>run('check');preflight.onclick=()=>run('preflight');
}

function initVariableHomo(){
 // V19: the server flag and a preflight of the identical draft are required for emission.
 const PUBLICACION_CONTROLADA_V18=false;
 const statusBtn=$('fpV18Status'),preflightBtn=$('fpV19Preflight'),emitBtn=$('fpV18Emit'),recoverBtn=$('fpV18Recover'),newBtn=$('fpV18New'),out=$('fpV18Result');
 let storeKey=null,id=null, record=null, enabled=false, checked=false, busy=false,preflightAvailable=false,preflightKey=null;
 async function bindOwner(){
  const {data,error}=await base.db.auth.getUser();
  if(error||!data?.user?.id)throw Error('Sesión requerida.');
  const k='nextwork.homologacion.v18.operacion.'+data.user.id;
  if(k===storeKey)return;
  storeKey=k;record=null;checked=false;enabled=false;preflightAvailable=false;preflightKey=null;id=null;
  try{id=localStorage.getItem(k);}catch{}
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id||''))id=null;
 }
 const keepId=v=>{id=v;try{if(storeKey){if(v)localStorage.setItem(storeKey,v);else localStorage.removeItem(storeKey);}}catch{}};
 const unresolved=()=>record&&['PENDIENTE','ERROR'].includes(record.estado);
 const terminal=()=>record&&['APROBADO','RECHAZADO'].includes(record.estado);
 function controls(){
  statusBtn.disabled=busy;preflightBtn.disabled=busy||!checked||!preflightAvailable||!!record;emitBtn.disabled=PUBLICACION_CONTROLADA_V18||busy||!checked||!enabled||!preflightKey||!!record;
  recoverBtn.disabled=PUBLICACION_CONTROLADA_V18||busy||!checked||!unresolved();newBtn.disabled=PUBLICACION_CONTROLADA_V18||busy||!checked||!terminal();
 }
 async function invoke(body){
  if(PUBLICACION_CONTROLADA_V18&&!['status','preflight'].includes(body.action))throw Error('Publicación controlada: solo consulta de estado.');
  const {data,error}=await base.db.functions.invoke('facturacion-autorizacion-homo-test',{body});
  if(error){let msg='Operación no confirmada. Consultá estado antes de volver a intentar.';try{const d=await error.context?.json();if(d?.error)msg=d.error;}catch{}throw Error(msg);}
  if(!data?.ok||data.ambiente!=='homologacion'||data.emisionFiscal!==false||typeof data.emisionHabilitada!=='boolean'||typeof data.configuracionCompleta!=='boolean')throw Error(data?.error||'Respuesta de homologación no confirmada.');
  return data;
 }
 function show(data){
  preflightAvailable=data.preflightDisponible===true&&data.configuracionCompleta===true;enabled=!PUBLICACION_CONTROLADA_V18&&preflightAvailable&&data.emisionHabilitada===true;checked=true;record=data.registro||null;
  if(PUBLICACION_CONTROLADA_V18||!preflightAvailable){
   const parts=['Conexión de homologación confirmada','Ambiente: homologación',data.configuracionCompleta?'Configuración del servidor: completa':'Configuración del servidor: pendiente de completar',data.emisionHabilitada?'Advertencia: el servidor informa emisión habilitada; la interfaz sigue bloqueada':'Emisión bloqueada en el servidor y en esta interfaz'];
   if(record){keepId(record.id);parts.push('Operación registrada: '+record.estado);}
   else parts.push('Sin operación V18 registrada');
   const labels={
    ARCA_AMBIENTE:'Ambiente',
    ARCA_HOMO_CUIT:'CUIT emisor',
    ARCA_HOMO_PTO_VTA:'Punto de venta',
    ARCA_HOMO_CERT_PEM:'Certificado',
    ARCA_HOMO_PRIVATE_KEY_PEM:'Clave privada',
    ARCA_HOMO_EMISION_VARIABLE_ENABLED:'Interruptor de emisión'
   };
   const states={CORRECTO:'correcto',AUSENTE:'ausente',INVALIDO:'inválido',PRESENTE_NO_VALIDADO:'presente (sin validar)',DESACTIVADO:'desactivado',ACTIVADO:'activado (publicación bloqueada)',AUSENTE_DESACTIVADO:'ausente (desactivado por defecto)'};
   // Render only fixed field names and statuses, never arbitrary response values.
   const diag=data.diagnostico;
   if(diag&&typeof diag==='object'){
    const details=Object.keys(labels).map(k=>labels[k]+' ('+k+'): '+(typeof diag[k]==='string'&&Object.hasOwn(states,diag[k])?states[diag[k]]:'no informado'));
    parts.push('Diagnóstico: '+details.join(' · '));
   }else parts.push('Diagnóstico detallado todavía no disponible');
   out.textContent=parts.join(' · ')+'. No se solicitó CAE.';
   return;
  }
  if(record){
   keepId(record.id);const parts=['Estado: '+record.estado,'Comprobante '+String(record.ptoVta).padStart(5,'0')+'-'+String(record.numero).padStart(8,'0'),'Total: '+pesos(record.total)];
   if(record.estado==='APROBADO'&&record.respuesta?.cae)parts.push('CAE de homologación: '+record.respuesta.cae+' · Vencimiento: '+record.respuesta.vencimiento);
   if(unresolved())parts.push('No reenviar. Recuperá la operación antes de solicitar otro número.');
   if(record.estado==='RECHAZADO')parts.push('Corregí los datos antes de iniciar una nueva operación.');
   for(const group of [record.respuesta?.errores,record.respuesta?.observaciones,data.consulta?.errores,data.consulta?.observaciones])if(Array.isArray(group))for(const item of group)parts.push(String(item.codigo||'')+' '+String(item.mensaje||''));
   if(data.consulta?.motivo)parts.push(data.consulta.motivo);
   out.textContent=parts.join(' · ');
  }else if(data.preflight?.ok===true){
   const p=data.preflight;
   out.textContent='Comprobación V19 correcta · Total recalculado: '+pesos(p.totalCents/100)+' · Último: '+String(p.ptoVta).padStart(5,'0')+'-'+String(p.ultimo).padStart(8,'0')+' · Próximo orientativo: '+String(p.proximo).padStart(8,'0')+' · Sin reserva ni solicitud de CAE. · '+(enabled?'Emisión de prueba disponible con confirmación expresa.':'Emisión desactivada en el servidor.');
  }else out.textContent='Conexión V19 confirmada · Ambiente: homologación · Configuración: '+(data.configuracionCompleta?'completa':'pendiente')+' · '+(enabled?'Emisión disponible después de comprobar el borrador.':'Emisión desactivada. No se solicitará CAE.')+' · '+(preflightAvailable?'Usá Comprobar autorización (sin emitir).':'Comprobación V19 no disponible.');
 }
 async function run(body){
  busy=true;controls();out.textContent='Procesando V19 en homologación…';
  try{
   const data=await invoke(body);
   if(body.action==='preflight'){
    const p=data.preflight;
    if(!p?.ok||p.emisionSolicitada!==false||p.reservaCreada!==false||!Number.isInteger(p.ultimo)||p.proximo!==p.ultimo+1||!Number.isInteger(p.ptoVta)||p.totalCents!==Math.round(body.borrador.total*100))throw Error('No se confirmó la comprobación de solo lectura de V19.');
    preflightKey=JSON.stringify(body.borrador);
   }
   show(data);
  }
  catch(e){checked=false;enabled=false;preflightKey=null;out.textContent=String(e.message||'Operación incierta')+' · No reenvíes automáticamente.';}
  finally{busy=false;controls();}
 }
 statusBtn.onclick=async()=>{
  if(busy)return;
  busy=true;controls();
  try{await bindOwner();const data=await invoke({action:'status'});if(data.registro&&['PENDIENTE','ERROR'].includes(data.registro.estado))show(data);else if(id)show(await invoke({action:'status',requestId:id}));else show(data);}
  catch(e){checked=false;enabled=false;out.textContent=String(e.message||'No se confirmó el estado.');}
  finally{busy=false;controls();}
 };
 recoverBtn.onclick=()=>{if(!PUBLICACION_CONTROLADA_V18&&unresolved()&&id)run({action:'recover',requestId:id});};
 newBtn.onclick=()=>{
  if(PUBLICACION_CONTROLADA_V18||!terminal()||!checked||busy||!confirm('Iniciar otra operación de homologación. Si la anterior fue aprobada, será un comprobante distinto. ¿Continuar?'))return;
  keepId(crypto.randomUUID()); record=null;preflightKey=null;checked=false;controls();run({action:'status',requestId:id});
 };
 const draftPayload=d=>({cuit:d.cuit,iva:d.iva,condition:d.condition,docType:d.docType,doc:d.doc,concept:d.concept,date:d.date,from:d.from,to:d.to,due:d.due,sale:d.sale,rows:d.rows.map(r=>({description:r.description,qty:r.qty,price:r.price})),total:d.total});
 preflightBtn.onclick=()=>{
  if(busy||!checked||!preflightAvailable||record)return;
  const d=personalRead();if(d.error){out.textContent=d.error;return;}
  preflightKey=null;
  run({action:'preflight',...(id?{requestId:id}:{}),borrador:draftPayload(d)});
 };
 const invalidatePreflight=()=>{if(preflightKey){preflightKey=null;controls();out.textContent='Borrador modificado. Comprobá nuevamente antes de emitir.';}};
 const formHost=preflightBtn.closest('details');
 formHost?.addEventListener('input',invalidatePreflight);
 formHost?.addEventListener('change',invalidatePreflight);
 emitBtn.onclick=()=>{
  if(PUBLICACION_CONTROLADA_V18||busy||!enabled||!checked||record||!preflightKey)return;
  const d=personalRead();if(d.error){out.textContent=d.error;return;}
  const payload=draftPayload(d);
  if(JSON.stringify(payload)!==preflightKey){invalidatePreflight();return;}
  if(!confirm('Solicitar autorización de Factura C por '+pesos(d.total)+' exclusivamente en ARCA HOMOLOGACIÓN. SIN VALIDEZ FISCAL. ¿Continuar?'))return;
  if(!id)keepId(crypto.randomUUID());
  run({action:'emit',requestId:id,confirmacion:'EMITIR-FACTURA-C-HOMOLOGACION',borrador:payload});
 };
 controls();
}

function addPersonalRow(){const row=document.createElement('div');row.className='fact-item';row.innerHTML='<label class="fact-field fact-full"><span>Código</span><select data-p="code" aria-label="Código de concepto"><option value="001">001 · Texto libre</option></select></label><label class="fact-field fact-full"><span>Descripción *</span><input data-p="description" maxlength="250"></label><label class="fact-field"><span>Cantidad</span><input data-p="qty" type="number" min="0.001" max="1000000" step="0.001" value="1"></label><label class="fact-field"><span>Precio unitario final ($)</span><input data-p="price" type="number" min="0.01" max="1000000000" step="0.01" value=""></label><button class="secondary" type="button">Quitar</button>';v22ConceptOptions(row);row.querySelector('[data-p="code"]').onchange=()=>v22ConceptSelect(row);row.querySelector('button').onclick=()=>{if($('fpRows').children.length>1){row.remove();updatePersonalTotal();$('fpRows').dispatchEvent(new Event('input',{bubbles:true}));$('fpResult').textContent='Cambios sin validar.';}};$('fpRows').appendChild(row);updatePersonalTotal();$('fpRows').dispatchEvent(new Event('input',{bubbles:true}));}
function personalLineCents(qty,price){
 const q=Math.round(qty*1000),p=Math.round(price*100);
 if(!Number.isSafeInteger(q)||!Number.isSafeInteger(p)||q<=0||p<=0)return NaN;
 const line=(BigInt(q)*BigInt(p)+500n)/1000n;
 return line<=BigInt(Number.MAX_SAFE_INTEGER)?Number(line):NaN;
}
function personalRows(){return [...$('fpRows').children].map(r=>{const read=k=>r.querySelector('[data-p="'+k+'"]').value;const qty=Number(read('qty')),price=Number(read('price'));return {code:v22Code(read('code')),description:read('description').trim(),qty,price,cents:personalLineCents(qty,price),valid:r.querySelector('[data-p="qty"]').validity.valid&&r.querySelector('[data-p="price"]').validity.valid};});}
function updatePersonalTotal(){const total=personalRows().reduce((a,r)=>a+(Number.isFinite(r.cents)?r.cents:0),0)/100;$('fpTotal').textContent=pesos(total);}
function personalRead(){const v=id=>$(id).value.trim(),err=error=>({error});const d={issuer:v('fpIssuer'),cuit:v('fpCuit'),iva:v('fpIva'),address:v('fpAddress'),iibb:v('fpIibb'),start:v('fpStart'),name:v('fpName'),condition:v('fpCond'),docType:v('fpDocType'),doc:v('fpDoc'),clientAddress:v('fpClientAddress'),sale:v('fpSale'),date:v('fpDate'),concept:v('fpConcept'),from:v('fpFrom'),to:v('fpTo'),due:v('fpDue'),rows:personalRows()};
 if(!d.issuer||!cuitValid(d.cuit)||!d.iva||!d.address)return err('Completá el emisor: nombre, CUIT válido, condición IVA y domicilio fiscal.');
 if(!d.name||!d.condition||!d.sale)return err('Completá nombre, condición IVA del receptor y condición de venta.');
 if(d.docType==='CUIT'&&!cuitValid(d.doc))return err('El CUIT del receptor no es válido.');
 if(d.docType==='DNI'&&!/^\d{7,8}$/.test(d.doc.replace(/\s/g,'')))return err('Ingresá un DNI de 7 u 8 dígitos.');
 if(d.condition!=='Consumidor final'&&d.docType!=='CUIT')return err('Para un receptor que no es consumidor final, ingresá su CUIT.');
 if(d.docType==='CUIT'&&d.doc.replace(/[-\s]/g,'')===d.cuit.replace(/[-\s]/g,''))return err('El CUIT emisor y receptor deben ser diferentes.');
 if(!d.date||!['1','2','3'].includes(d.concept))return err('Seleccioná la fecha y el concepto.');
 if(d.concept!=='1'&&(!d.from||!d.to||!d.due||d.from>d.to||d.due<d.date))return err('Revisá el período del servicio y vencimiento de pago.');
 if(!d.rows.length||d.rows.some(r=>!r.description||!r.valid||!Number.isFinite(r.qty)||!Number.isFinite(r.price)||r.qty<=0||r.price<=0||!Number.isSafeInteger(r.cents)||r.cents<=0))return err('Completá descripción, cantidad y precio positivo en todos los conceptos.');
 const cents=d.rows.reduce((a,r)=>a+r.cents,0);if(!Number.isSafeInteger(cents)||cents>1e14)return err('Importe fuera del límite admitido para el borrador.');d.total=cents/100;return d;}
function printPersonal(d){
 // PDF generado localmente con biblioteca versionada alojada en el portal de pruebas.
 const dt=x=>x?esc(x.split('-').reverse().join('/')):'No informado';const field=(k,v)=>'<div><b>'+esc(k)+':</b> '+esc(v||'No informado')+'</div>';
 const rows=d.rows.map(r=>'<tr><td>'+esc(r.code||'001')+'</td><td>'+esc(r.description)+'</td><td>'+esc(r.qty)+'</td><td>'+esc(pesos(r.price))+'</td><td>'+esc(pesos(r.cents/100))+'</td></tr>').join('');
 const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Borrador-personal-C</title><style>@page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#222;margin:0;background:#eef1f4}.toolbar{max-width:210mm;margin:12px auto;display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:8px}.toolbar button{background:#193a5a;color:white;border:0;border-radius:5px;padding:10px 16px}.sheet{width:210mm;max-width:100%;min-height:297mm;background:white;margin:0 auto;padding:12mm;display:flex;flex-direction:column;line-height:1.5}header{display:grid;grid-template-columns:1fr 58px 1fr;gap:12px;border-bottom:1px solid #333;padding-bottom:12px;overflow-wrap:anywhere}.type{text-align:center;border:1px solid #555;align-self:start}.type strong{font-size:34px;display:block}.type small{border-top:1px solid #555;display:block}h1{font-size:22px;margin:0}h3{font-size:12px;margin:0 0 8px}section{border:1px solid #666;padding:10px;margin-top:14px;overflow-wrap:anywhere}.data{display:grid;grid-template-columns:1fr 1fr;gap:10px}table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{padding:8px;border-bottom:1px solid #ccc;text-align:right;overflow-wrap:anywhere}th:first-child,td:first-child{text-align:center;width:10%}th:nth-child(2),td:nth-child(2){text-align:left;width:40%}th{background:#eee}tr{break-inside:avoid}.total{margin-left:auto;width:48%;font-weight:bold;display:flex;justify-content:space-between;background:#eee;gap:10px}.spacer{flex:1;min-height:25px}footer{border-top:1px solid #555;padding-top:12px;break-inside:avoid}.warning{text-align:center;border:1px solid #555;padding:10px;font-weight:bold}@media(max-width:600px){.sheet{padding:16px;min-height:0}header{grid-template-columns:1fr 48px 1fr;gap:6px}.data{grid-template-columns:1fr}.total{width:100%}}@media print{body{background:white}.toolbar{display:none}.sheet{width:auto;min-height:267mm;padding:0;margin:0}.total,header,footer{break-inside:avoid}} .toolbar [hidden]{display:none!important}.toolbar a{border:1px solid #193a5a;border-radius:5px;color:#193a5a;padding:9px 12px;text-decoration:none;font-weight:bold}.toolbar button:disabled{opacity:.6}#pdfStatus{flex-basis:100%}.pdf-export .sheet{width:210mm!important;max-width:none!important;min-height:291mm!important;padding:12mm!important;margin:0!important}.pdf-export header{grid-template-columns:1fr 58px 1fr;gap:12px}.pdf-export .data{grid-template-columns:1fr 1fr}.pdf-export .total{width:48%}</style></head><body><div class="toolbar"><strong>Borrador · sin validez fiscal</strong><button id="pdfGenerate">Generar PDF</button><button id="nativePrint">Imprimir</button><a id="pdfOpen" target="_blank" rel="noopener" hidden>Abrir PDF</a><a id="pdfDownload" hidden>Descargar PDF</a><button id="pdfShare" hidden>Compartir / Guardar PDF</button><span id="pdfStatus" role="status" aria-live="polite"></span></div><main class="sheet"><header><div><h3>NEXT WORK</h3>'+field('Razón social',d.issuer)+field('Domicilio fiscal',d.address)+field('Condición frente al IVA',d.iva)+'</div><div class="type"><strong>C</strong><small>011</small></div><div><h1>FACTURA</h1><b>BORRADOR</b>'+field('Fecha',dt(d.date))+field('Punto de venta','Sin asignar')+field('Número','Sin asignar')+field('CUIT',d.cuit)+field('Ingresos Brutos',d.iibb)+field('Inicio de actividades',d.start?dt(d.start):'')+'</div></header><section><div class="data"><div>'+field('Nombre / Razón social',d.name)+field(d.docType,d.doc)+'</div><div>'+field('IVA',d.condition)+field('Domicilio',d.clientAddress)+field('Condición de venta',d.sale)+'</div></div></section><section><h3>CONCEPTO: '+({'1':'Productos','2':'Servicios','3':'Productos y servicios'}[d.concept])+'</h3>'+(d.concept==='1'?'':field('Desde',dt(d.from))+field('Hasta',dt(d.to))+field('Vencimiento de pago',dt(d.due)))+'<table><thead><tr><th>Código</th><th>Producto / Servicio</th><th>Cant.</th><th>Precio unit.</th><th>Importe</th></tr></thead><tbody>'+rows+'</tbody></table></section><section class="total"><span>Importe total</span><span>'+esc(pesos(d.total))+'</span></section><div class="spacer"></div><footer><p>CAE: No emitido. No se solicitó autorización ni se generó un número fiscal.</p><p class="warning">BORRADOR — SIN VALIDEZ FISCAL</p></footer></main></body></html>';
 const pdfScript="(function(){\n const $=id=>document.getElementById(id);\n const status=$('pdfStatus'),generate=$('pdfGenerate'),open=$('pdfOpen'),share=$('pdfShare');\n let file=null,objectUrl=null,loading=null;\n function loadLibrary(){\n  if(typeof window.html2pdf==='function')return Promise.resolve();\n  if(!loading)loading=new Promise((resolve,reject)=>{\n   const s=document.createElement('script');\n   s.src='https://pantallas.nextwork.com.ar/pruebas-sistema/arcuva/html2pdf.bundle.min.js?v=0.14.0';\n   s.referrerPolicy='no-referrer';\n   s.onload=()=>typeof window.html2pdf==='function'?resolve():reject(Error('Biblioteca PDF no disponible.'));\n   s.onerror=()=>{s.remove();reject(Error('No se pudo cargar el generador PDF. Revisá la conexión.'));};\n   document.head.appendChild(s);\n  }).catch(e=>{loading=null;throw e;});\n  return loading;\n }\n $('nativePrint').addEventListener('click',()=>window.print());\n generate.addEventListener('click',async()=>{\n  generate.disabled=true;status.textContent='Generando PDF…';\n  const sheet=document.querySelector('.sheet');\n  try{\n   await loadLibrary();\n   await Promise.all([...sheet.querySelectorAll('img')].map(img=>img.decode?img.decode().catch(()=>{}):Promise.resolve()));\n   document.documentElement.classList.add('pdf-export');\n   const worker=window.html2pdf().set({\n    margin:0,filename:'Borrador-personal-C.pdf',image:{type:'jpeg',quality:0.97},\n    html2canvas:{scale:1.5,useCORS:true,backgroundColor:'#ffffff',windowWidth:1000,scrollX:0,scrollY:0},\n    jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},\n    pagebreak:{mode:['css'],avoid:['.header','.section','.details tr','.totals','.footer']}\n   }).from(sheet).toCanvas();\n   const canvas=await worker.get('canvas');\n   const pdf=await worker.toPdf().get('pdf');\n   // html2pdf rounds the A4 slice height down to whole pixels. Remove only trailing slices that contain no visible content.\n   const pageSize=await worker.get('pageSize');\n   const sliceHeight=Math.floor(canvas.width*pageSize.inner.ratio);\n   if(sliceHeight>0&&pdf.getNumberOfPages()>1){\n    try{\n     const ctx=canvas.getContext('2d');\n     while(pdf.getNumberOfPages()>1){\n      const n=pdf.getNumberOfPages(),y=(n-1)*sliceHeight;\n      const h=Math.min(sliceHeight,canvas.height-y);\n      let blank=true;\n      for(let dy=0;dy<h&&blank;dy+=128){\n       const pixels=ctx.getImageData(0,y+dy,canvas.width,Math.min(128,h-dy)).data;\n       for(let i=0;i<pixels.length;i+=4){\n        if(pixels[i+3]>0&&(pixels[i]<250||pixels[i+1]<250||pixels[i+2]<250)){blank=false;break;}\n       }\n      }\n      if(!blank)break;\n      pdf.deletePage(n);\n     }\n    }catch(e){console.warn('No se pudo verificar la última página PDF.',e);}\n   }\n   const blob=pdf.output('blob');\n   if(!blob||blob.size<100)throw Error('No se generó un archivo válido.');\n   const filename='Borrador-personal-C.pdf';\n   if(objectUrl)URL.revokeObjectURL(objectUrl);\n   objectUrl=URL.createObjectURL(blob);\n   file=typeof File==='function'?new File([blob],filename,{type:'application/pdf'}):null;\n   open.href=objectUrl;open.hidden=false;\n   $('pdfDownload').href=objectUrl;$('pdfDownload').download=filename;$('pdfDownload').hidden=false;\n   share.hidden=!(file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[file]}));\n   status.textContent='PDF listo. Abrilo, descargalo o compartilo para guardar en Archivos.';\n  }catch(e){status.textContent='No se pudo generar el PDF: '+(e.message||e)+'. Podés intentar imprimir desde el navegador.';}\n  finally{document.documentElement.classList.remove('pdf-export');generate.disabled=false;}\n });\n share.addEventListener('click',async()=>{\n  if(!file)return;\n  try{await navigator.share({files:[file],title:'Borrador personal C'});}\n  catch(e){if(e.name!=='AbortError')status.textContent='No se pudo compartir. Usá Abrir PDF o Descargar PDF.';}\n });\n})();";
 const previewHtml=html.replace('</body>','<script>'+pdfScript+'</'+'script></body>');
 const url=URL.createObjectURL(new Blob([previewHtml],{type:'text/html;charset=utf-8'}));const win=window.open(url,'_blank');if(win){try{win.opener=null;}catch{}}else{const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';link.textContent='Abrir vista previa';$('fpResult').textContent='El navegador bloqueó la ventana. ';$('fpResult').appendChild(link);}setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
}

function printDraft(record=null){
 const experimental=record!==null;
 if(experimental&&!validExperimental(record)){message('Registro de homologación incompleto.',true);return;}
 const warning=experimental?'':valid();if(warning){message(warning,true);return;}
 const client=experimental?{nombre:'Consumidor final',condicion_iva:'Consumidor final'}:clients.find(c=>c.id===$('factCliente').value);
 const selected=experimental?[]:selectedCampaigns();
 const values=experimental?{net:1000,total:1000}:totals(),type=experimental?'C':$('factTipo').value,date=experimental?isoExperimental(record.fecha):$('factFecha').value;
 const printItems=experimental?[{concepto:'Servicio de prueba',cantidad:1,precio:1000,iva:0}]:items;
 let qr='';
 if(experimental){try{
  // Datos del único comprobante experimental definido por el backend. No hay emisión aquí.
  const payload={ver:1,fecha:date,cuit:20293999067,ptoVta:1,tipoCmp:11,nroCmp:Number(record.numero),importe:1000,moneda:'PES',ctz:1,tipoCodAut:'E',codAut:Number(record.respuesta.cae)};
  const code=window.qrcode(0,'M');code.addData('https://www.arca.gob.ar/fe/qr/?p='+encodeURIComponent(btoa(JSON.stringify(payload))));code.make();qr=code.createDataURL(4,16);
 }catch(e){message('No se pudo generar el QR local. Actualizá el historial.',true);return;}}
 const logo=$('sidebarLogo')?.currentSrc||$('sidebarLogo')?.src||'';
 const logoSafe=!experimental&&/^https:\/\/qkstdmskuiclbcrncfun\.supabase\.co\/storage\/v1\/object\/public\/company-branding\//i.test(logo)?logo:'';
 // Datos fiscales no suministrados: nunca se inventan domicilio, CAE, número ni QR.
 const issuer=experimental?{name:'Emisor personal de homologación',cuit:'20-29399906-7',iva:'No verificada · prueba'}:{name:'ARCUVA',cuit:'30-71680941-9',iva:'Responsable Inscripto'};
 const show=v=>esc(String(v??'').trim()||'No informado');
 const showDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)?v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4):show(v);
 const taxGroups=new Map();
 for(const item of printItems){
   const rate=Number(item.iva);
   const net=money(Number(item.cantidad)*Number(item.precio));
   taxGroups.set(rate,money((taxGroups.get(rate)||0)+money(net*rate/100)));
 }
 const taxRows=experimental?'':[...taxGroups.entries()].sort((a,b)=>b[0]-a[0]).map(([rate,tax])=>'<div class="total-row"><span>Importe IVA ('+esc(String(rate).replace('.',','))+' %)</span><strong>'+esc(pesos(tax))+'</strong></div>').join('');
 const rows=printItems.map(item=>{
   const subtotal=money(Number(item.cantidad)*Number(item.precio));
   return '<tr><td>'+show(item.concepto)+'</td><td class="num">'+show(item.cantidad)+'</td><td class="num">'+esc(pesos(item.precio))+'</td><td class="num">'+(experimental?'—':esc(String(item.iva).replace('.',','))+' %')+'</td><td class="num">'+esc(pesos(subtotal))+'</td></tr>';
 }).join('');
 const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<title>'+(experimental?'Homologacion-Factura-C-00001-00000001':'Borrador Arcuva - '+esc(client.nombre))+'</title>'+
 '<style>'+
 '@page{size:A4 portrait;margin:12mm}*{box-sizing:border-box}body{margin:0;background:#eef1f4;font-family:Arial,Helvetica,sans-serif;color:#171717;font-size:11px;line-height:1.36}'+
 '.toolbar{max-width:210mm;margin:16px auto 10px;display:flex;justify-content:space-between;align-items:center;gap:14px;font-size:12px}'+
 '.toolbar button{border:1px solid #1e3c5e;background:#1e3c5e;color:white;border-radius:5px;padding:10px 17px;cursor:pointer;font-weight:bold}'+
 '.sheet{width:210mm;min-height:297mm;margin:0 auto 24px;background:white;padding:12mm;display:flex;flex-direction:column;box-shadow:0 5px 24px #0002}'+
 '.header{display:grid;grid-template-columns:1fr 66px 1fr;gap:16px;min-height:111px;padding-bottom:13px;border-bottom:1px solid #292929;align-items:start}'+
 '.brand img{display:block;max-width:165px;max-height:75px;object-fit:contain;object-position:left center;margin:0 0 12px}.brand strong{font-size:14px}'+
 '.data-line{margin:4px 0;overflow-wrap:anywhere}.data-line b{display:inline-block;min-width:85px}'+
 '.type{text-align:center;border:1px solid #444;margin-top:2px;align-self:start}.type strong{display:block;font-size:36px;line-height:1.1;padding:6px 12px}.type small{display:block;border-top:1px solid #555;padding:4px 6px;white-space:nowrap}'+
 '.receipt{padding-left:6px}.receipt h1{font-size:22px;margin:0 0 2px;font-weight:700}.receipt h2{font-size:13px;margin:0 0 16px;font-weight:normal}.receipt .data-line b{min-width:103px}'+
 '.section{border:1px solid #555;margin-top:16px;padding:10px 12px;break-inside:avoid}.section-title{font-size:11px;font-weight:bold;text-transform:uppercase;border-bottom:1px solid #ddd;padding-bottom:6px;margin-bottom:6px}'+
 '.customer-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:16px}.customer-grid .data-line b{min-width:98px}'+
 '.details{margin-top:19px;border:1px solid #555;min-height:220px;display:flex;flex-direction:column}.details table{border-collapse:collapse;width:100%;table-layout:fixed}'+
 '.details th{background:#ededed;font-size:10px;text-align:left;font-weight:bold;padding:10px 7px;border-bottom:1px solid #666}.details td{padding:9px 7px;border-bottom:1px solid #d9d9d9;vertical-align:top;overflow-wrap:anywhere}'+
 '.details th+th,.details td+td{border-left:1px solid #ddd}.details th:first-child{width:43%}.details th:nth-child(2){width:10%}.details th:nth-child(3){width:20%}.details th:nth-child(4){width:10%}.details th:nth-child(5){width:17%}.num{text-align:right;white-space:nowrap}'+
 '.campaign-note{padding:10px 8px;margin-top:auto;border-top:1px solid #eee;color:#555;font-size:10px}'+
 '.totals{width:48%;margin:15px 0 16px auto;border:1px solid #666;break-inside:avoid}.total-row{display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #ddd;padding:9px 11px}.total-row:last-child{border-bottom:0}.total-row strong{white-space:nowrap}.grand{background:#ededed;font-size:14px;font-weight:bold}'+
 '.spacer{flex:1;min-height:23px}.footer{border-top:1px solid #555;padding-top:12px;break-inside:avoid}.footer-grid{display:grid;grid-template-columns:98px 1fr;gap:16px;align-items:center;min-height:88px}.qr-placeholder{width:87px;height:87px;border:1px solid #aaa;display:flex;align-items:center;justify-content:center;text-align:center;font-size:10px;color:#555;padding:7px}.footer p{margin:4px 0}.nonfiscal{border:1px solid #999;padding:8px;text-align:center;font-weight:bold;margin:12px 0 0;letter-spacing:.04em}'+
 '@media screen and (max-width:820px){.sheet{width:100%;min-height:0;padding:24px 15px}.header{grid-template-columns:1fr 60px 1fr;gap:9px}.receipt h1{font-size:17px}.customer-grid{grid-template-columns:1fr}.totals{width:100%}.details{overflow-x:auto}.details table{min-width:590px}.toolbar{padding:0 14px}}'+
 '.toolbar{flex-wrap:wrap}.toolbar [hidden]{display:none!important}.toolbar a{display:inline-block;border:1px solid #1e3c5e;border-radius:5px;padding:10px 12px;color:#1e3c5e;text-decoration:none;font-weight:bold}.toolbar button:disabled{opacity:.6}.toolbar #pdfStatus{flex-basis:100%;font-size:12px}.pdf-export .sheet{width:210mm!important;min-height:291mm!important;margin:0!important;padding:12mm!important;box-shadow:none!important}.pdf-export .header{grid-template-columns:1fr 66px 1fr;gap:16px}.pdf-export .receipt h1{font-size:22px}.pdf-export .customer-grid{grid-template-columns:1fr 1fr}.pdf-export .totals{width:48%}.pdf-export .details{overflow:visible}.pdf-export .details table{min-width:0}'+
 '@media print{html,body{background:#fff}.toolbar{display:none}.sheet{margin:0;width:auto;min-height:267mm;padding:0;box-shadow:none}.header,.section,.totals,.footer{break-inside:avoid}.details tr{break-inside:avoid}.spacer{min-height:10px}}'+
 '</style></head><body><div class="toolbar"><strong>'+(experimental?'Factura C · Homologación · Sin validez fiscal':'Vista previa de borrador · Arcuva')+'</strong><button type="button" id="pdfGenerate">Generar PDF</button><button type="button" id="nativePrint">Imprimir</button><a id="pdfOpen" target="_blank" rel="noopener" hidden>Abrir PDF</a><a id="pdfDownload" hidden>Descargar PDF</a><button type="button" id="pdfShare" hidden>Compartir / Guardar PDF</button><span id="pdfStatus" role="status" aria-live="polite"></span></div>'+
 '<main class="sheet"><header class="header"><div class="brand">'+(logoSafe?'<img src="'+esc(logoSafe)+'" alt="Logo oficial de Arcuva">':'<strong>'+(experimental?'NEXTWORK · PRUEBAS':'ARCUVA')+'</strong>')+
 '<div class="data-line"><b>Emisor:</b> '+issuer.name+'</div><div class="data-line"><b>CUIT:</b> '+issuer.cuit+'</div><div class="data-line"><b>IVA:</b> '+issuer.iva+'</div>'+
 '<div class="data-line"><b>Domicilio fiscal:</b> Pendiente de configuración</div></div>'+
 '<div class="type"><strong>'+esc(type)+'</strong><small>Código '+(experimental?'011':type==='A'?'01':'06')+'</small></div>'+
 '<div class="receipt"><h1>FACTURA</h1><h2>'+(experimental?'HOMOLOGACIÓN · SIN VALIDEZ FISCAL':'Modelo de borrador')+'</h2>'+
 '<div class="data-line"><b>Punto de venta:</b> '+(experimental?'00001':'No asignado')+'</div><div class="data-line"><b>Comprobante N.º:</b> '+(experimental?'00000001':'No asignado')+'</div>'+
 '<div class="data-line"><b>Fecha:</b> '+showDate(date)+'</div></div></header>'+
 '<section class="section"><div class="section-title">Datos del cliente</div><div class="customer-grid"><div>'+
 '<div class="data-line"><b>Cliente:</b> '+show(client.nombre)+'</div><div class="data-line"><b>Razón social:</b> '+show(client.razon_social)+'</div>'+
 '<div class="data-line"><b>CUIT:</b> '+show(client.cuit)+'</div></div><div>'+
 '<div class="data-line"><b>Condición IVA:</b> '+show(client.condicion_iva)+'</div>'+
 '<div class="data-line"><b>Domicilio:</b> '+show(client.direccion)+'</div>'+
 '<div class="data-line"><b>Condición de venta:</b> '+show(Array.isArray(client.condiciones_venta)?client.condiciones_venta.join(', '):'')+'</div></div></div></section>'+
 '<section class="details"><table><thead><tr><th>Descripción</th><th class="num">Cantidad</th><th class="num">Precio unit.</th><th class="num">IVA</th><th class="num">Importe</th></tr></thead>'+
 '<tbody>'+rows+'</tbody></table>'+(selected.length?'<div class="campaign-note">Campañas asociadas: '+selected.map(c=>show(c.campania)).join(' · ')+'</div>':'')+'</section>'+
 '<section class="totals"><div class="total-row"><span>Subtotal</span><strong>'+esc(pesos(values.net))+'</strong></div><div class="total-row"><span>Subtotal Neto</span><strong>'+esc(pesos(values.net))+'</strong></div>'+taxRows+
 '<div class="total-row grand"><span>Importe Total</span><strong>'+esc(pesos(values.total))+'</strong></div></section>'+
 '<div class="spacer"></div><footer class="footer"><div class="footer-grid">'+(experimental?'<img alt="QR de homologación" width="98" height="98" src="'+esc(qr)+'">':'<div class="qr-placeholder">QR disponible solo con comprobante autorizado</div>')+
 '<div><p><b>CAE:</b> '+(experimental?esc(record.respuesta.cae):'No emitido')+'</p><p><b>Vencimiento CAE:</b> '+(experimental?showDate(isoExperimental(record.respuesta.vencimiento)):'No corresponde')+'</p>'+
 '<p>'+(experimental?'Autorizado en homologación. El QR no acredita validez fiscal en producción.':'Estos datos se completarán únicamente después de recibir autorización de ARCA.')+'</p></div></div>'+
 '<p class="nonfiscal">'+(experimental?'HOMOLOGACIÓN – SIN VALIDEZ FISCAL':'BORRADOR – SIN VALIDEZ FISCAL')+'</p></footer></main></body></html>';
 const previewScript="(function(){\n const $=id=>document.getElementById(id);\n const status=$('pdfStatus'),generate=$('pdfGenerate'),open=$('pdfOpen'),share=$('pdfShare');\n let file=null,objectUrl=null,loading=null;\n function loadLibrary(){\n  if(typeof window.html2pdf==='function')return Promise.resolve();\n  if(!loading)loading=new Promise((resolve,reject)=>{\n   const s=document.createElement('script');\n   s.src='https://pantallas.nextwork.com.ar/pruebas-sistema/arcuva/html2pdf.bundle.min.js?v=0.14.0';\n   s.crossOrigin='anonymous';\n   s.onload=()=>typeof window.html2pdf==='function'?resolve():reject(Error('Biblioteca PDF no disponible.'));\n   s.onerror=()=>{s.remove();reject(Error('No se pudo cargar el generador PDF. Revisá la conexión.'));};\n   document.head.appendChild(s);\n  }).catch(e=>{loading=null;throw e;});\n  return loading;\n }\n $('nativePrint').addEventListener('click',()=>window.print());\n generate.addEventListener('click',async()=>{\n  generate.disabled=true;status.textContent='Generando PDF…';\n  const sheet=document.querySelector('.sheet');\n  try{\n   await loadLibrary();\n   await Promise.all([...sheet.querySelectorAll('img')].map(img=>img.decode?img.decode().catch(()=>{}):Promise.resolve()));\n   document.documentElement.classList.add('pdf-export');\n   const worker=window.html2pdf().set({\n    margin:0,filename:'Borrador-Arcuva.pdf',image:{type:'jpeg',quality:0.97},\n    html2canvas:{scale:1.5,useCORS:true,backgroundColor:'#ffffff',windowWidth:1000,scrollX:0,scrollY:0},\n    jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},\n    pagebreak:{mode:['css'],avoid:['.header','.section','.details tr','.totals','.footer']}\n   }).from(sheet).toCanvas();\n   const canvas=await worker.get('canvas');\n   const pdf=await worker.toPdf().get('pdf');\n   // html2pdf rounds the A4 slice height down to whole pixels. Remove only trailing slices that contain no visible content.\n   const pageSize=await worker.get('pageSize');\n   const sliceHeight=Math.floor(canvas.width*pageSize.inner.ratio);\n   if(sliceHeight>0&&pdf.getNumberOfPages()>1){\n    try{\n     const ctx=canvas.getContext('2d');\n     while(pdf.getNumberOfPages()>1){\n      const n=pdf.getNumberOfPages(),y=(n-1)*sliceHeight;\n      const h=Math.min(sliceHeight,canvas.height-y);\n      let blank=true;\n      for(let dy=0;dy<h&&blank;dy+=128){\n       const pixels=ctx.getImageData(0,y+dy,canvas.width,Math.min(128,h-dy)).data;\n       for(let i=0;i<pixels.length;i+=4){\n        if(pixels[i+3]>0&&(pixels[i]<250||pixels[i+1]<250||pixels[i+2]<250)){blank=false;break;}\n       }\n      }\n      if(!blank)break;\n      pdf.deletePage(n);\n     }\n    }catch(e){console.warn('No se pudo verificar la última página PDF.',e);}\n   }\n   const blob=pdf.output('blob');\n   if(!blob||blob.size<100)throw Error('No se generó un archivo válido.');\n   const filename='Borrador-Arcuva-'+document.title.replace(/^Borrador Arcuva - /,'').replace(/[^\\p{L}\\p{N}_-]+/gu,'-').slice(0,80)+'.pdf';\n   if(objectUrl)URL.revokeObjectURL(objectUrl);\n   objectUrl=URL.createObjectURL(blob);\n   file=typeof File==='function'?new File([blob],filename,{type:'application/pdf'}):null;\n   open.href=objectUrl;open.hidden=false;\n   $('pdfDownload').href=objectUrl;$('pdfDownload').download=filename;$('pdfDownload').hidden=false;\n   share.hidden=!(file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[file]}));\n   status.textContent='PDF listo. Abrilo, descargalo o compartilo para guardar en Archivos.';\n  }catch(e){status.textContent='No se pudo generar el PDF: '+(e.message||e)+'. Podés intentar imprimir desde el navegador.';}\n  finally{document.documentElement.classList.remove('pdf-export');generate.disabled=false;}\n });\n share.addEventListener('click',async()=>{\n  if(!file)return;\n  try{await navigator.share({files:[file],title:'Borrador Arcuva'});}\n  catch(e){if(e.name!=='AbortError')status.textContent='No se pudo compartir. Usá Abrir PDF o Descargar PDF.';}\n });\n})();";
 const script=experimental?previewScript.replaceAll('Borrador-Arcuva','Homologacion-Factura-C').replaceAll('Borrador Arcuva','Homologación Factura C').replace(/const filename=.*?;\n/,"const filename='Homologacion-Factura-C-00001-00000001.pdf';\n"):previewScript;
 const previewHtml=html.replace('</body>','<script>'+script+'</'+'script></body>');
 const url=URL.createObjectURL(new Blob([previewHtml],{type:'text/html;charset=utf-8'}));
 const windowRef=window.open(url,'_blank');
 if(windowRef){try{windowRef.opener=null;}catch{}}
 else{
  message('El navegador bloqueó la vista previa. ',true);
  const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';link.textContent='Abrir comprobante';$('factMessage').appendChild(link);
 }
 // Mantener disponible la vista previa para el enlace manual y para recargarla.
 setTimeout(()=>URL.revokeObjectURL(url),30*60*1000);
}
window.addEventListener('arcuva-page-facturacion',async()=>{
 if(!base.getProfile())return;if(!ready)init();
 if(v22Allowed())v22LoadClients();
 try{await loadClients();await loadDrafts();}catch(e){message('No se pudieron cargar los datos: '+(e.message||e),true);}
});
})();