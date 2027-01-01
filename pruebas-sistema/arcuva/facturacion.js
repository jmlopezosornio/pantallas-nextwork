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
  const codes=await v22FiscalCodes(record),title='Factura-C-00002-'+n;
  const html=v22InvoiceMarkup({
   authorized:true,title,point:String(record.ptoVta).padStart(5,'0'),number:n,date,concept:Number(d.concept),from:d.from,to:d.to,due:d.due,sale:d.sale,
   issuer:{name:d.issuer.name,address:d.issuer.address,cuit:d.issuer.cuit,iva:'Responsable Monotributo',iibb:d.issuer.iibb,start:d.issuer.start},
   receiver:{name:d.receiver.name,address:d.receiver.address,docLabel:Number(d.docType)===80?'CUIT':Number(d.docType)===96?'DNI':'Documento',doc:d.docNumber,condition:d.receiver.condition},
   rows:d.items.map((a,i)=>({code:codes[i]||'',description:a.description,qty:a.qtyMilli/1000,price:a.priceCents/100,subtotal:a.lineCents/100})),total:d.totalCents/100,qr,cae:r.cae,caeDue:r.vencimiento
  },v22PdfToolbar(true));
  const uri=URL.createObjectURL(new Blob([v22PdfDocument(html,title+'.pdf','Factura C NextWork')],{type:'text/html;charset=utf-8'}));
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
   if(typeof p.iibb==='string'&&p.iibb){iibb.value=v22InvoiceIibb(p.cuit,p.iibb);iibb.readOnly=true;}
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

const v22InvoiceLogo='data:image/webp;base64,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';
function v22InvoiceDate(value){
 const s=String(value||'').trim().replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3');
 return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('/'):(s||'—');
}
function v22InvoiceIibb(cuit,value){
 // Display the registration number verified in the issuer's supplied original invoice.
 // Do not change the issuer configuration or immutable authorized fiscal record.
 return String(cuit||'').replace(/\D/g,'')==='20293999067'?'871116':String(value||'');
}
const v22InvoiceAmount=n=>new Intl.NumberFormat('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(n)||0);
const v22InvoiceQty=n=>new Intl.NumberFormat('es-AR',{minimumFractionDigits:2,maximumFractionDigits:3}).format(Number(n)||0);
function v22InvoiceMarkup(m,toolbar){
 const field=(label,value)=>'<div class="inv-field"><b>'+esc(label)+'</b> <span>'+esc(value??'')+'</span></div>';
 const date=v22InvoiceDate,amount=v22InvoiceAmount;
 const draft=!m.authorized,copy=draft?'VISTA PREVIA · SIN VALIDEZ FISCAL':'ORIGINAL';
 const items=m.rows.map(r=>'<tr><td>'+esc(r.code||'')+'</td><td>'+esc(r.description)+'</td><td>'+esc(v22InvoiceQty(r.qty))+'</td><td>unidades</td><td>'+esc(amount(r.price))+'</td><td>0,00</td><td>0,00</td><td>'+esc(amount(r.subtotal))+'</td></tr>').join('');
 const period=m.concept===1?'':'<div class="inv-period">'+field('Período Facturado Desde:',date(m.from))+field('Hasta:',date(m.to))+field('Fecha de Vto. para el pago:',date(m.due))+'</div>';
 const auth=draft?'<div class="inv-qr-placeholder">QR ARCA<br><small>AL EMITIR</small></div>':'<img class="inv-qr" src="'+esc(m.qr)+'" alt="Código QR de ARCA">';
 const footerText=draft?'<b>Comprobante pendiente de emisión</b><p>El CAE y el QR se incorporarán únicamente al autorizar el comprobante.</p>':'<b>Comprobante Autorizado</b><p>Esta Agencia no se responsabiliza por los datos ingresados en el detalle de la operación.</p>';
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(m.title)+'</title><style>'+
 '@page{size:A4 portrait;margin:0 0 5mm;@bottom-right{content:"Pág. " counter(page) "/" counter(pages);font:8pt Arial;color:#555461;margin-right:9.5mm}}*{box-sizing:border-box}body{margin:0;background:#eef1f4;color:#22212a;font:8.5pt Arial,Helvetica,sans-serif;line-height:1.38}'+
 '.toolbar{max-width:210mm;margin:12px auto;padding:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font:13px Arial,sans-serif}.toolbar button{background:#5528d9;color:#fff;padding:10px 16px;border:0;border-radius:5px;cursor:pointer;font-weight:600}.toolbar a{border:1px solid #5528d9;border-radius:5px;color:#5528d9;padding:9px;text-decoration:none;font-weight:600}.toolbar [hidden]{display:none!important}.toolbar button:disabled{opacity:.6}#pdfStatus{flex-basis:100%}'+
 '.sheet{width:210mm;max-width:100%;min-height:296.5mm;background:white;margin:0 auto;padding:9.5mm;display:flex;flex-direction:column}.inv-copy{border-top:1.4mm solid #5528d9;background:#f2effb;color:#5528d9;text-align:center;font-size:9.5pt;font-weight:700;padding:2.5mm 2mm}.inv-head{position:relative;display:grid;grid-template-columns:1fr 1fr;border:1px solid #d5d3dc;min-height:51mm;break-inside:avoid}.inv-head>div{min-width:0}.inv-issuer{padding:3mm 3.4mm 3mm;border-right:1px solid #d5d3dc;display:flex;flex-direction:column;justify-content:space-between;gap:3mm}.inv-logo{width:72.3mm;max-width:89%;height:24mm;object-fit:contain;object-position:left center}.inv-emitter-lines{display:grid;gap:3mm}.inv-letter{position:absolute;top:2.5mm;left:50%;transform:translateX(-50%);width:15.5mm;min-height:16.2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px solid #5528d9;background:white;line-height:1.18}.inv-letter strong{font-size:22pt;color:#5528d9}.inv-letter small{font-size:7.5pt;font-weight:700}.inv-receipt{padding:3mm 3mm 2.6mm 11.5mm}.inv-receipt h1{margin:0 0 4.5mm;font-size:21pt;line-height:1.1}.inv-receipt-lines{display:grid;gap:1mm}.inv-field{overflow-wrap:anywhere;min-width:0}.inv-field b{font-weight:700}.inv-field span{font-weight:400}.inv-period{display:grid;grid-template-columns:1.42fr .8fr 1.3fr;gap:3mm;padding:3.4mm;border:1px solid #d5d3dc;border-top:0;background:#f7f7fa;font-size:8pt;break-inside:avoid}.inv-client{border:1px solid #d5d3dc;border-top:0;display:grid;grid-template-columns:1fr 1.04fr;gap:2mm 5mm;align-content:start;padding:2.5mm 3.4mm;break-inside:avoid}.inv-client-col{display:grid;align-content:start;gap:.9mm;min-width:0}.inv-items{flex:1;min-height:82mm;margin-top:4.5mm}.inv-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:7.7pt}.inv-table th{background:#f2effb;border:1px solid #d5d3dc;padding:2.6mm 1.15mm;text-align:center;line-height:1.2;font-size:7.5pt}.inv-table th:nth-child(2),.inv-table td:nth-child(2){text-align:left}.inv-table td{padding:3mm 1.4mm;border-bottom:1px solid #d5d3dc;text-align:right;overflow-wrap:anywhere;vertical-align:top}.inv-table td:nth-child(1),.inv-table td:nth-child(4){text-align:center}.inv-table tr{break-inside:avoid}.inv-table thead{display:table-header-group}'+
 '.inv-totals{border:1px solid #d5d3dc;break-inside:avoid;font-size:9pt;margin-top:3.5mm}.inv-total-line{display:grid;grid-template-columns:1fr minmax(40mm,auto);gap:4mm;padding:2.8mm 3.5mm;text-align:right}.inv-total-line.final{background:#f2effb;color:#5528d9;font-size:12.5pt;font-weight:700;padding:4mm 3.5mm}.inv-footer{margin-top:7mm;padding-top:4mm;border-top:1px solid #d5d3dc;display:grid;grid-template-columns:23mm 1fr minmax(48mm,auto);gap:4mm;break-inside:avoid;color:#555461}.inv-footer .inv-qr,.inv-qr-placeholder{width:22.5mm;height:22.5mm;object-fit:contain}.inv-qr-placeholder{border:1px solid #d5d3dc;background:#f7f7fa;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;font-weight:bold;font-size:7.4pt}.inv-qr-placeholder small{font-size:6.8pt;font-weight:400}.inv-arca{font-size:17pt;font-weight:700;margin:0 0 1mm}.inv-footer p{font-size:7.5pt;margin:1mm 0}.inv-cae{text-align:right;color:#22212a;font-size:8.5pt;display:flex;flex-direction:column;gap:1mm}.inv-page{margin-top:5mm;font-weight:700;color:#555461}.inv-note{font-size:7.5pt;text-align:center;color:#555461;margin-top:7mm}'+
 '@media screen and (max-width:620px){.sheet{min-height:0;padding:14px}.inv-head{grid-template-columns:1fr}.inv-issuer{border-right:0;border-bottom:1px solid #d5d3dc;padding:12px}.inv-letter{left:auto;right:10px;transform:none}.inv-logo{max-width:78%}.inv-receipt{padding:12px}.inv-period,.inv-client{grid-template-columns:1fr}.inv-items{min-height:40mm;overflow:auto}.inv-table{min-width:580px}.inv-footer{grid-template-columns:23mm 1fr}.inv-cae{grid-column:1/-1;text-align:left}.inv-total-line{grid-template-columns:1fr auto}.inv-note{margin-bottom:2mm}}'+
 '@media print{body{background:white}.toolbar{display:none!important}.sheet{width:210mm;max-width:none;min-height:291mm;margin:0;padding:9.5mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.inv-head,.inv-client,.inv-period,.inv-totals,.inv-footer{break-inside:avoid}}'+
 '.pdf-export .sheet{width:210mm!important;max-width:none!important;min-height:296mm!important;padding:9.5mm!important;margin:0!important}.pdf-export .inv-head{grid-template-columns:1fr 1fr}.pdf-export .inv-issuer{border-right:1px solid #d5d3dc;border-bottom:0;padding:3mm 3.4mm}.pdf-export .inv-letter{left:50%;right:auto;transform:translateX(-50%)}.pdf-export .inv-receipt{padding:3mm 3mm 2.6mm 11.5mm}.pdf-export .inv-client{grid-template-columns:1fr 1.04fr}.pdf-export .inv-period{grid-template-columns:1.42fr .8fr 1.3fr}.pdf-export .inv-table{min-width:0}.pdf-export .inv-footer{grid-template-columns:23mm 1fr minmax(48mm,auto)}.pdf-export .inv-cae{grid-column:auto;text-align:right}'+
 '</style></head><body>'+toolbar+'<main class="sheet"><div class="inv-copy">'+esc(copy)+'</div>'+
 '<header class="inv-head"><div class="inv-issuer"><img class="inv-logo" src="'+v22InvoiceLogo+'" alt="NextWork"><div class="inv-emitter-lines">'+field('Razón Social:',m.issuer.name)+field('Domicilio Comercial:',m.issuer.address)+field('Condición frente al IVA:',m.issuer.iva)+'</div></div><div class="inv-letter"><strong>C</strong><small>COD. 011</small></div><div class="inv-receipt"><h1>FACTURA</h1><div class="inv-receipt-lines">'+field('Punto de Venta:',m.point)+field('Comp. Nro:',m.number)+field('Fecha de Emisión:',date(m.date))+field('CUIT:',m.issuer.cuit)+field('Ingresos Brutos:',v22InvoiceIibb(m.issuer.cuit,m.issuer.iibb))+field('Fecha de Inicio de Actividades:',date(m.issuer.start))+'</div></div></header>'+period+
 '<section class="inv-client"><div class="inv-client-col">'+field(m.receiver.docLabel+':',m.receiver.doc)+field('Condición frente al IVA:',m.receiver.condition)+field('Condición de venta:',m.sale)+'</div><div class="inv-client-col">'+field('Apellido y Nombre / Razón Social:',m.receiver.name)+field('Domicilio:',m.receiver.address)+'</div></section>'+
 '<section class="inv-items"><table class="inv-table"><colgroup><col style="width:7.7%"><col style="width:28.4%"><col style="width:8.9%"><col style="width:9.4%"><col style="width:14%"><col style="width:7.9%"><col style="width:11.5%"><col style="width:12.2%"></colgroup><thead><tr><th>Código</th><th>Producto / Servicio</th><th>Cantidad</th><th>U. Medida</th><th>Precio Unit.</th><th>% Bonif.</th><th>Imp. Bonif.</th><th>Subtotal</th></tr></thead><tbody>'+items+'</tbody></table></section>'+
 '<section class="inv-totals"><div class="inv-total-line"><b>Subtotal: $</b><span>'+esc(amount(m.total))+'</span></div><div class="inv-total-line"><b>Importe Otros Tributos: $</b><span>0,00</span></div><div class="inv-total-line final"><b>Importe Total: $</b><span>'+esc(amount(m.total))+'</span></div></section>'+
 '<footer class="inv-footer">'+auth+'<div><div class="inv-arca">ARCA</div>'+footerText+'</div><div class="inv-cae"><b>CAE N°: '+esc(draft?'Sin emitir':m.cae)+'</b><span>Fecha de Vto. de CAE: '+esc(draft?'—':date(m.caeDue))+'</span></div></footer>'+(draft?'<div class="inv-note">Vista previa · No es un comprobante fiscal</div>':'')+'</main></body></html>';
}
const v22PdfScriptTemplate="(function(){\n const filename=__V22_FILE__,shareTitle=__V22_SHARE__;\n const $=id=>document.getElementById(id);\n const status=$('pdfStatus'),retry=$('pdfRetry'),open=$('pdfOpen'),download=$('pdfDownload'),share=$('pdfShare');\n let file=null,objectUrl=null,loading=null,busy=false;\n function loadLibrary(){\n  if(typeof window.html2pdf==='function')return Promise.resolve();\n  if(!loading)loading=new Promise((resolve,reject)=>{\n   const s=document.createElement('script');\n   s.src='https://pantallas.nextwork.com.ar/pruebas-sistema/arcuva/html2pdf.bundle.min.js?v=0.14.0';\n   s.referrerPolicy='no-referrer';\n   s.onload=()=>typeof window.html2pdf==='function'?resolve():reject(Error('Biblioteca PDF no disponible.'));\n   s.onerror=()=>{s.remove();reject(Error('No se pudo cargar el generador PDF. Revisá la conexión.'));};\n   document.head.appendChild(s);\n  }).catch(e=>{loading=null;throw e;});\n  return loading;\n }\n async function generatePdf(){\n  if(busy)return;\n  busy=true;retry.hidden=true;status.textContent='Generando PDF…';\n  open.hidden=download.hidden=share.hidden=true;file=null;\n  const sheet=document.querySelector('.sheet');\n  try{\n   await loadLibrary();\n   if(document.fonts?.ready)await document.fonts.ready;\n   await Promise.all([...sheet.querySelectorAll('img')].map(img=>img.decode?img.decode():Promise.resolve()));\n   document.documentElement.classList.add('pdf-export');\n   const bytes=new Uint8Array(16);\n   if(!window.crypto?.getRandomValues)throw Error('No se pudo inicializar el generador PDF en este navegador.');\n   window.crypto.getRandomValues(bytes);\n   const ownerPassword=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');\n   const worker=window.html2pdf().set({\n    margin:0,filename,image:{type:'png'},\n    html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',windowWidth:1000,scrollX:0,scrollY:0},\n    jsPDF:{unit:'mm',format:'a4',orientation:'portrait',encryption:{userPassword:'',ownerPassword,userPermissions:['print']}},\n    pagebreak:{mode:['css'],avoid:['.inv-head','.inv-period','.inv-client','.inv-table tr','.inv-totals','.inv-footer']}\n   }).from(sheet).toCanvas();\n   const canvas=await worker.get('canvas');\n   const pdf=await worker.toPdf().get('pdf');\n   // html2pdf rounds the A4 slice height down to whole pixels. Remove only trailing slices that contain no visible content.\n   const pageSize=await worker.get('pageSize');\n   const sliceHeight=Math.floor(canvas.width*pageSize.inner.ratio);\n   if(sliceHeight>0&&pdf.getNumberOfPages()>1){\n    try{\n     const ctx=canvas.getContext('2d');\n     while(pdf.getNumberOfPages()>1){\n      const n=pdf.getNumberOfPages(),y=(n-1)*sliceHeight;\n      const h=Math.min(sliceHeight,canvas.height-y);\n      let blank=true;\n      for(let dy=0;dy<h&&blank;dy+=128){\n       const pixels=ctx.getImageData(0,y+dy,canvas.width,Math.min(128,h-dy)).data;\n       for(let i=0;i<pixels.length;i+=4){\n        if(pixels[i+3]>0&&(pixels[i]<250||pixels[i+1]<250||pixels[i+2]<250)){blank=false;break;}\n       }\n      }\n      if(!blank)break;\n      pdf.deletePage(n);\n     }\n    }catch(e){console.warn('No se pudo verificar la última página PDF.',e);}\n   }\n   for(let pn=1,totalPages=pdf.getNumberOfPages();pn<=totalPages;pn++){pdf.setPage(pn);pdf.setFontSize(8);pdf.setTextColor(85,84,97);pdf.text('Pág. '+pn+'/'+totalPages,199,292,{align:'right'});}\n   const buffer=pdf.output('arraybuffer');\n   const raw=new TextDecoder('latin1').decode(buffer);\n   if(!/\\/Encrypt\\s+\\d+\\s+\\d+\\s+R/.test(raw)||! /\\/P\\s+-60(?:\\s|$)/.test(raw))throw Error('No se pudo verificar el archivo PDF.');\n   const blob=new Blob([buffer],{type:'application/pdf'});\n   if(blob.size<100)throw Error('No se generó un archivo válido.');\n   if(objectUrl)URL.revokeObjectURL(objectUrl);\n   objectUrl=URL.createObjectURL(blob);\n   file=typeof File==='function'?new File([blob],filename,{type:'application/pdf'}):null;\n   open.href=objectUrl;open.hidden=false;\n   download.href=objectUrl;download.download=filename;download.hidden=false;\n   try{share.hidden=!(file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[file]}));}catch{share.hidden=true;}\n   status.textContent='';\n  }catch(e){open.hidden=download.hidden=share.hidden=true;file=null;status.textContent='No se pudo generar el PDF: '+(e.message||e);retry.hidden=false;}\n  finally{document.documentElement.classList.remove('pdf-export');busy=false;}\n }\n retry.addEventListener('click',generatePdf);\n share.addEventListener('click',async()=>{\n  if(!file)return;\n  try{await navigator.share({files:[file],title:shareTitle});}\n  catch(e){if(e.name!=='AbortError')status.textContent='No se pudo compartir. Usá Abrir PDF o Descargar PDF.';}\n });\n if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',generatePdf,{once:true});\n else generatePdf();\n})();";
function v22PdfToolbar(authorized){
 return '<div class="toolbar">'+(authorized?'':'<strong>Borrador · sin validez fiscal</strong>')+'<button id="pdfRetry" hidden>Reintentar</button><a id="pdfOpen" target="_blank" rel="noopener" hidden>Abrir PDF / Imprimir</a><a id="pdfDownload" hidden>Descargar PDF</a><button id="pdfShare" hidden>Compartir PDF</button><span id="pdfStatus" role="status" aria-live="polite"></span></div>';
}
function v22PdfDocument(html,filename,shareTitle){
 const script=v22PdfScriptTemplate.replace('__V22_FILE__',()=>JSON.stringify(filename)).replace('__V22_SHARE__',()=>JSON.stringify(shareTitle));
 return html.replace('</body>','<script>'+script+'</'+'script></body>');
}

function printPersonal(d){
 const html=v22InvoiceMarkup({
  authorized:false,title:'Borrador-NextWork-Factura-C',point:'00002',number:'Sin asignar',date:d.date,concept:Number(d.concept),from:d.from,to:d.to,due:d.due,sale:d.sale,
  issuer:{name:d.issuer,cuit:d.cuit,iva:d.iva==='Monotributista'?'Responsable Monotributo':d.iva,address:d.address,iibb:d.iibb,start:d.start},
  receiver:{name:d.name,docLabel:d.docType==='Sin identificar'?'Documento':d.docType,doc:d.doc,condition:d.condition,address:d.clientAddress},
  rows:d.rows.map(r=>({code:r.code||'001',description:r.description,qty:r.qty,price:r.price,subtotal:r.cents/100})),total:d.total
 },v22PdfToolbar(false));
 const previewHtml=v22PdfDocument(html,'Borrador-personal-C.pdf','Borrador personal C');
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