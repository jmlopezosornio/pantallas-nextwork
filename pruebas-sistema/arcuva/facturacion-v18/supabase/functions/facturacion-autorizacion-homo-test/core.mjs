// Pure, offline-testable rules. Only ordinary Factura C, PES, no tax arrays.
export const MAX_TRIAL_CENTS = 100_000_000; // retained V17 trial cap: $1,000,000
export const IDENTIFICATION_CENTS = 1_000_000_000; // RG 5866 / ARCA, checked 2026-12-30
export const FINAL = new Set(['APROBADO','RECHAZADO']);
const COND = Object.freeze({'Responsable Inscripto':1,'IVA exento':4,'Consumidor final':5,'Monotributista':6});
export const WSFE_HOMO = 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function error(message){throw Error(message);}
export function validCuit(s){
 if(typeof s!=='string'||!/^[0-9 -]{11,15}$/.test(s))return '';
 const n=s.replace(/[ -]/g,'');
 if(!/^\d{11}$/.test(n)||/^0+$/.test(n))return '';
 const w=[5,4,3,2,7,6,5,4,3,2];
 return (11-w.reduce((a,v,i)=>a+v*Number(n[i]),0)%11)%11===Number(n[10])?n:'';
}
export function todayAR(now=new Date()){
 const s=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const f=k=>s.find(p=>p.type===k)?.value;
 return f('year')+'-'+f('month')+'-'+f('day');
}
export function dateISO(v){
 return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
}
function compact(v){return v.replaceAll('-','');}
function isDate8(s){return /^\d{8}$/.test(s)&&dateISO(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6));}
export function configFrom(get){
 const emitter=get('ARCA_HOMO_CUIT')??'', pto=get('ARCA_HOMO_PTO_VTA')??'';
 const ambiente=get('ARCA_AMBIENTE'),cert=get('ARCA_HOMO_CERT_PEM'),key=get('ARCA_HOMO_PRIVATE_KEY_PEM'),flag=get('ARCA_HOMO_EMISION_VARIABLE_ENABLED');
 const present=v=>typeof v==='string'&&v.trim().length>0;
 const check=(v,valid)=>!present(v)?'AUSENTE':valid?'CORRECTO':'INVALIDO';
 // Closed vocabulary only. Never place environment values or secret lengths in this object.
 const diagnostico={
  ARCA_AMBIENTE:check(ambiente,ambiente==='homologacion'),
  ARCA_HOMO_CUIT:check(emitter,/^\d{11}$/.test(emitter)&&validCuit(emitter)===emitter),
  ARCA_HOMO_PTO_VTA:check(pto,/^\d{1,5}$/.test(pto)&&Number(pto)>0),
  ARCA_HOMO_CERT_PEM:present(cert)?'PRESENTE_NO_VALIDADO':'AUSENTE',
  ARCA_HOMO_PRIVATE_KEY_PEM:present(key)?'PRESENTE_NO_VALIDADO':'AUSENTE',
  ARCA_HOMO_EMISION_VARIABLE_ENABLED:!present(flag)?'AUSENTE_DESACTIVADO':flag==='false'?'DESACTIVADO':flag==='true'?'ACTIVADO':'INVALIDO',
 };
 const configured=diagnostico.ARCA_AMBIENTE==='CORRECTO'&&diagnostico.ARCA_HOMO_CUIT==='CORRECTO'&&diagnostico.ARCA_HOMO_PTO_VTA==='CORRECTO'
  &&diagnostico.ARCA_HOMO_CERT_PEM==='PRESENTE_NO_VALIDADO'&&diagnostico.ARCA_HOMO_PRIVATE_KEY_PEM==='PRESENTE_NO_VALIDADO';
 return {configured,enabled:configured&&flag==='true',emitter,ptoVta:Number(pto),cbteTipo:11,diagnostico};
}
function textField(x,max){if(typeof x!=='string'||!x.trim()||x.trim().length>max)error('Texto requerido o fuera de rango.');return x.trim();}
export function scaledNumber(n,scale,max){
 if(typeof n!=='number'||!Number.isFinite(n))error('Cantidad o importe inválido.');
 const k=Math.round(n*scale);
 if(!Number.isSafeInteger(k)||k<1||k>max||Math.abs(n-k/scale)>1e-8)error('Cantidad o precio fuera de rango o precisión.');
 return k;
}
export function validateDraft(d,cfg,today=todayAR()){
 if(!cfg.configured||!d||typeof d!=='object'||Array.isArray(d))error('Homologación no configurada o datos inválidos.');
 if(d.cuit!==undefined&&validCuit(d.cuit)!==cfg.emitter)error('El CUIT ingresado no coincide con el emisor configurado en homologación.');
 if(!['Monotributista','IVA exento'].includes(d.iva))error('Condición IVA del emisor no admitida en esta prueba.');
 const cond=Object.hasOwn(COND,d.condition)?COND[d.condition]:0;
 if(!cond)error('Condición IVA del receptor inválida.');
 const concept=Number(d.concept);
 if(!['1','2','3'].includes(String(d.concept))||!dateISO(d.date)||!dateISO(today))error('Concepto o fecha inválidos.');
 const days=(Date.parse(d.date)-Date.parse(today))/86400000;
 if(Math.abs(days)>(concept===1?5:10)||(concept===1&&d.date.slice(0,7)>today.slice(0,7)))error('Fecha fuera de ventana autorizada para el concepto.');
 let from='',to='',due='';
 if(concept!==1){
  if(!dateISO(d.from)||!dateISO(d.to)||!dateISO(d.due)||d.from>d.to||d.due<d.date)error('Revisar fechas de servicio y vencimiento.');
  from=compact(d.from);to=compact(d.to);due=compact(d.due);
 }
 if(!Array.isArray(d.rows)||d.rows.length<1||d.rows.length>30)error('Se requieren entre 1 y 30 conceptos.');
 let totalCents=0;
 const items=d.rows.map(r=>{
  if(!r||typeof r!=='object')error('Concepto inválido.');
  const description=textField(r.description,250);
  const qtyMilli=scaledNumber(r.qty,1000,1_000_000_000);
  const priceCents=scaledNumber(r.price,100,100_000_000_000);
  const lineBig=(BigInt(qtyMilli)*BigInt(priceCents)+500n)/1000n;
  if(lineBig<1n||lineBig>BigInt(MAX_TRIAL_CENTS))error('Importe por concepto fuera del límite de homologación.');
  const lineCents=Number(lineBig);
  totalCents+=lineCents;if(totalCents>MAX_TRIAL_CENTS)error('Límite de esta prueba: $1.000.000.');
  return {description,qtyMilli,priceCents,lineCents};
 });
 if(d.total!==undefined&&scaledNumber(d.total,100,MAX_TRIAL_CENTS)!==totalCents)error('El total del navegador no coincide con el importe recalculado.');
 let docType,docNumber;
 if(d.docType==='CUIT'){
  docType=80;docNumber=validCuit(d.doc);if(!docNumber||docNumber===cfg.emitter)error('CUIT receptor inválido o igual al emisor.');
 }else if(d.docType==='DNI'&&cond===5){
  docType=96;docNumber=typeof d.doc==='string'?d.doc.replace(/\s/g,''):'';
  if(!/^\d{7,8}$/.test(docNumber)||!Number(docNumber))error('DNI inválido.');
  docNumber=String(Number(docNumber));
 }else if(d.docType==='Sin identificar'&&cond===5&&totalCents<IDENTIFICATION_CENTS&&(!d.doc||d.doc==='0')){
  docType=99;docNumber='0';
 }else error('Identificación del receptor no admitida.');
 if(!['Contado','Transferencia','Cuenta corriente','Tarjeta','Otra'].includes(d.sale))error('Condición de venta inválida.');
 return {concept,docType,docNumber,condition:cond,date:compact(d.date),from,to,due,
  items,totalCents,netCents:totalCents,ivaCents:0,sale:d.sale};
}
export const tag=(n,v)=>'<'+n+'>'+v+'</'+n+'>';
export function blocks(x,n){return [...x.matchAll(new RegExp('<(?:[\\w-]+:)?'+n+'(?:\\s[^>]*)?>[\\s\\S]*?<\\/(?:[\\w-]+:)?'+n+'\\s*>','g'))].map(m=>m[0]);}
export function xml(x,n){const m=blocks(x,n);if(m.length!==1)return '';return m[0].replace(/^<[^>]+>/,'').replace(/<\/[^>]+>$/,'').trim();}
function xmlDecode(s){return s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');}
function diagnostic(x,n){return blocks(x,n).slice(0,25).map(m=>({codigo:xml(m,'Code').replace(/[^0-9]/g,'').slice(0,8),mensaje:xmlDecode(xml(m,'Msg')).replace(/<[^>]*>/g,'').replace(/\b\d{7,}\b/g,'[dato omitido]').replace(/[A-Za-z0-9+/=_-]{40,}/g,'[dato omitido]').slice(0,220)}));}
export function diagnostics(x){return {errores:diagnostic(x,'Err'),observaciones:diagnostic(x,'Obs')};}
export function resultXml(x,method){
 if(typeof x!=='string'||x.length>300000||/<!DOCTYPE|<!ENTITY/i.test(x)||/<(?:[\w-]+:)?Fault(?:\s|>)/i.test(x))error('Respuesta SOAP no reconocida.');
 const r=xml(x,method+'Result');if(!r)error('Respuesta SOAP sin resultado esperado.');return r;
}
export function parseLast(x,pto){
 const r=resultXml(x,'FECompUltimoAutorizado'),n=xml(r,'CbteNro');
 if(blocks(r,'Err').length||!/^\d+$/.test(n)||Number(n)>=99999999||Number(xml(r,'PtoVta'))!==pto||Number(xml(r,'CbteTipo'))!==11)error('ARCA no confirmó numeración válida.');
 return Number(n);
}
export function assertCondition(x,condition){
 const r=resultXml(x,'FEParamGetCondicionIvaReceptor');
 if(blocks(r,'Err').length||!blocks(r,'CondicionIvaReceptor').some(b=>xml(b,'Id')===String(condition)&&xml(b,'Cmp_Clase')==='C'&&(condition!==5||xmlDecode(xml(b,'Desc')).toLowerCase().trim()==='consumidor final')))error('ARCA no confirmó condición IVA del receptor para Factura C.');
}
export function money(c){return (BigInt(c)/100n).toString()+'.'+(BigInt(c)%100n).toString().padStart(2,'0');}
export function issueBody(d,pto,n){
 if(!Number.isInteger(n)||n<1||n>99999999||!Number.isInteger(pto)||pto<1||pto>99999)error('Numeración no válida.');
 const fields={Concepto:d.concept,DocTipo:d.docType,DocNro:d.docNumber,CbteDesde:n,CbteHasta:n,CbteFch:d.date,ImpTotal:money(d.totalCents),ImpTotConc:'0.00',ImpNeto:money(d.netCents),ImpOpEx:'0.00',ImpTrib:'0.00',ImpIVA:'0.00'};
 if(d.concept!==1)Object.assign(fields,{FchServDesde:d.from,FchServHasta:d.to,FchVtoPago:d.due});
 Object.assign(fields,{MonId:'PES',MonCotiz:'1',CondicionIVAReceptorId:d.condition});
 // All values were validated as numerical/date/enum; free text never enters SOAP.
 const detail=Object.entries(fields).map(([k,v])=>tag(k,v)).join('');
 return '<FeCAEReq><FeCabReq>'+tag('CantReg',1)+tag('PtoVta',pto)+tag('CbteTipo',11)+'</FeCabReq><FeDetReq><FECAEDetRequest>'+detail+'</FECAEDetRequest></FeDetReq></FeCAEReq>';
}
export function consultBody(pto,n){return '<FeCompConsReq>'+tag('CbteTipo',11)+tag('CbteNro',n)+tag('PtoVta',pto)+'</FeCompConsReq>';}
function matchesIdentity(r,d,n){return xml(r,'Concepto')===String(d.concept)&&xml(r,'DocTipo')===String(d.docType)&&xml(r,'DocNro')===d.docNumber&&xml(r,'CbteDesde')===String(n)&&xml(r,'CbteHasta')===String(n)&&xml(r,'CbteFch')===d.date;}
function sameMoney(r,k,c){const v=xml(r,k);return /^\d+(?:\.\d{1,2})?$/.test(v)&&Math.round(Number(v)*100)===c;}
export function parseIssue(x,d,cfg,n){
 const r=resultXml(x,'FECAESolicitar'),diag=diagnostics(r);
 const h=xml(r,'FeCabResp'),detail=xml(r,'FECAEDetResponse');
 const matches=matchesIdentity(detail,d,n)&&xml(h,'PtoVta')===String(cfg.ptoVta)&&xml(h,'CbteTipo')==='11'&&xml(h,'Cuit')===cfg.emitter&&xml(h,'CantReg')==='1';
 const cae=xml(detail,'CAE'),vto=xml(detail,'CAEFchVto');
 if(matches&&xml(h,'Resultado')==='A'&&xml(detail,'Resultado')==='A'&&/^\d{14}$/.test(cae)&&isDate8(vto)&&diag.errores.length===0)return {estado:'APROBADO',cae,vencimiento:vto,...diag};
 if(matches&&xml(h,'Resultado')==='R'&&xml(detail,'Resultado')==='R'&&!cae)return {estado:'RECHAZADO',...diag};
 return {estado:'ERROR',motivo:'RESPUESTA_NO_CONCLUYENTE',...diag};
}
export function parseConsult(x,d,cfg,n){
 const r=resultXml(x,'FECompConsultar'),diag=diagnostics(r),det=xml(r,'ResultGet');
 if(!det&&diag.errores.length&&diag.errores.every(e=>e.codigo==='602'))return {estado:'ERROR',motivo:'SIN_REGISTRO_CONFIRMADO_ESTA_CONSULTA',...diag};
 const same=matchesIdentity(det,d,n)&&xml(det,'PtoVta')===String(cfg.ptoVta)&&xml(det,'CbteTipo')==='11'
  &&xml(det,'CondicionIVAReceptorId')===String(d.condition)&&xml(det,'MonId')==='PES'&&Number(xml(det,'MonCotiz'))===1
  &&sameMoney(det,'ImpTotal',d.totalCents)&&sameMoney(det,'ImpNeto',d.netCents)&&['ImpIVA','ImpOpEx','ImpTrib','ImpTotConc'].every(k=>sameMoney(det,k,0))
  &&(d.concept===1?['FchServDesde','FchServHasta','FchVtoPago'].every(k=>!xml(det,k)||xml(det,k)==='00000000'):xml(det,'FchServDesde')===d.from&&xml(det,'FchServHasta')===d.to&&xml(det,'FchVtoPago')===d.due);
 const cae=xml(det,'CodAutorizacion'),vto=xml(det,'FchVto');
 if(same&&xml(det,'Resultado')==='A'&&xml(det,'EmisionTipo')==='CAE'&&/^\d{14}$/.test(cae)&&isDate8(vto)&&!diag.errores.length)return {estado:'APROBADO',cae,vencimiento:vto,recuperado:true,...diag};
 return {estado:'ERROR',motivo:'CONSULTA_NO_COINCIDENTE_O_INCIERTA',...diag};
}
// Network and persistence are injected. No retry of FECAESolicitar is possible in this routine.
export async function submitReserved(row,cfg,call){
 let outcome;
 try{outcome=parseIssue(await call('FECAESolicitar',issueBody(row.datos,cfg.ptoVta,row.numero)),row.datos,cfg,row.numero);}
 catch{outcome={estado:'ERROR',motivo:'ENVIO_INCIERTO'};}
 if(outcome.estado!=='ERROR')return outcome;
 try{
  const recovery=parseConsult(await call('FECompConsultar',consultBody(cfg.ptoVta,row.numero)),row.datos,cfg,row.numero);
  if(recovery.estado==='APROBADO')return recovery;
  return {...outcome,recuperacion:recovery};
 }catch{return {...outcome,recuperacion:{estado:'ERROR',motivo:'CONSULTA_INCIERTA'}};}
}
