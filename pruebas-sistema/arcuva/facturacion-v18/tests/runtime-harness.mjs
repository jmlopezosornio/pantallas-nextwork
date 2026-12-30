import assert from 'node:assert/strict';
import forge from 'npm:node-forge@1.6.0';
import {todayAR,tag} from '../supabase/functions/facturacion-autorizacion-homo-test/core.mjs';
const prefix='9900000000',w=[5,4,3,2,7,6,5,4,3,2],emitter=prefix+((11-w.reduce((s,v,i)=>s+v*Number(prefix[i]),0)%11)%11);
const admin='00000000-0000-4000-8000-000000000001',common='00000000-0000-4000-8000-000000000002',inactive='00000000-0000-4000-8000-000000000003';
const owner2='00000000-0000-4000-8000-000000000004';
const fixtureKey='local-fixture-only';
const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(fixtureKey)),{name:'AES-GCM'},false,['encrypt']);
const iv=crypto.getRandomValues(new Uint8Array(12)),expira=new Date(Date.now()+3600000).toISOString();
const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify({token:'fixture-ticket-only',sign:'fixture-sign-only',expira})));
const b64=v=>btoa(String.fromCharCode(...v));
let ticket={iv:b64(iv),ciphertext:b64(new Uint8Array(cipher)),expires_at:expira,retry_after:null};
for(const [k,v] of Object.entries({SUPABASE_URL:'https://example.invalid',SUPABASE_ANON_KEY:'fixture-public-only',SUPABASE_SERVICE_ROLE_KEY:'fixture-backend-only',ARCA_AMBIENTE:'homologacion',ARCA_HOMO_CUIT:emitter,ARCA_HOMO_PTO_VTA:'1',ARCA_HOMO_CERT_PEM:'mock-cert',ARCA_HOMO_PRIVATE_KEY_PEM:fixtureKey}))Deno.env.set(k,v);
Deno.env.delete('ARCA_HOMO_EMISION_VARIABLE_ENABLED');
const validUsers={admin,common,inactive,owner2};const rows=[];let soapCalls=[],last=1,mode='approve',consulted=new Map(),wsaaCalls=0;
const js=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
const issueConflict=()=>js({code:'23505',message:'simulated unique conflict'},409);
const by=o=>Object.entries(o).map(([k,v])=>tag(k,String(v))).join('');
const result=(m,body)=>tag(m+'Result',body);
const xml=(x,k)=>x.match(new RegExp('<'+k+'>([^<]+)</'+k+'>'))?.[1]||'';
function soapResponse(method,x){
 soapCalls.push(method);
 if(method==='FEParamGetCondicionIvaReceptor')return result(method,tag('CondicionIvaReceptor',by({Id:5,Desc:'Consumidor Final',Cmp_Clase:'C'})));
 if(method==='FECompUltimoAutorizado')return result(method,by({PtoVta:1,CbteTipo:11,CbteNro:last}));
 if(method==='FECAESolicitar'){
  const n=Number(xml(x,'CbteDesde'));assert.equal(xml(x,'CbteHasta'),String(n));assert.equal(n,last+1);assert.equal(xml(x,'ImpIVA'),'0.00');assert.equal(xml(x,'Cuit'),emitter);
  const fields=['Concepto','DocTipo','DocNro','CbteDesde','CbteHasta','CbteFch','ImpTotal','ImpNeto','ImpTotConc','ImpOpEx','ImpIVA','ImpTrib','MonId','MonCotiz','FchServDesde','FchServHasta','FchVtoPago','CondicionIVAReceptorId'];
  const matched=Object.fromEntries(fields.filter(k=>xml(x,k)).map(k=>[k,xml(x,k)]));
  const identity=by(Object.fromEntries(fields.slice(0,6).map(k=>[k,matched[k]])));
  const cae=String(n).padStart(14,'0'),vto='20270109';
  if(mode==='reject')return result(method,tag('FeCabResp',by({Cuit:emitter,PtoVta:1,CbteTipo:11,CantReg:1,Resultado:'R'}))+tag('FeDetResp',tag('FECAEDetResponse',identity+tag('Resultado','R')+tag('Observaciones',tag('Obs',by({Code:10016,Msg:'Rechazo simulado'}))))));
  if(mode!=='timeout-none'){last=n;consulted.set(n,result('FECompConsultar',tag('ResultGet',by({...matched,PtoVta:1,CbteTipo:11,Resultado:'A',EmisionTipo:'CAE',CodAutorizacion:cae,FchVto:vto}))));}
  if(mode.startsWith('timeout'))throw Error('SIMULATED_TIMEOUT');
  return result(method,tag('FeCabResp',by({Cuit:emitter,PtoVta:1,CbteTipo:11,CantReg:1,Resultado:'A'}))+tag('FeDetResp',tag('FECAEDetResponse',identity+by({Resultado:'A',CAE:cae,CAEFchVto:vto}))));
 }
 if(method==='FECompConsultar')return consulted.get(Number(xml(x,'CbteNro')))??result(method,tag('Errors',tag('Err',by({Code:602,Msg:'Sin datos'}))));
 throw Error('Unexpected SOAP method');
}
globalThis.fetch=async(input,init)=>{
 const req=new Request(input,init),url=new URL(req.url);
 if(url.hostname==='wswhomo.afip.gov.ar'){
  assert.equal(url.pathname,'/wsfev1/service.asmx');
  const x=await req.text();const method=req.headers.get('SOAPAction').replace(/^"|"$/g,'').split('/').at(-1);
  return new Response(soapResponse(method,x));
 }
 if(url.hostname==='wsaahomo.afip.gov.ar'){
  assert.equal(url.pathname,'/ws/services/LoginCms');
  const body=await req.text(),cms=body.match(/<wsaa:in0>([^<]+)<\/wsaa:in0>/)?.[1];
  assert.ok(cms&&cms.length>100);
  const signed=forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.decode64(cms)));
  assert.equal(signed.certificates.length,1);assert.equal(signed.certificates[0].serialNumber,'01');
  wsaaCalls++;
  return new Response('<loginCmsReturn><![CDATA[<loginTicketResponse><header><expirationTime>'+expira+'</expirationTime></header><credentials><token>fixture-fresh</token><sign>fixture-sign-only</sign></credentials></loginTicketResponse>]]></loginCmsReturn>');
 }
 if(url.hostname!=='example.invalid')throw Error('Undeclared external request '+url.hostname);
 if(url.pathname==='/auth/v1/user'){
  const t=req.headers.get('authorization')?.split(' ')[1],id=validUsers[t];
  return id?js({id,aud:'authenticated',role:'authenticated',email:'fixture@example.invalid'}):js({msg:'invalid'},401);
 }
 const table=url.pathname.split('/').at(-1),method=req.method;
 const match=(row)=>[...url.searchParams].every(([k,v])=>v.startsWith('eq.')?String(row[k])===v.slice(3):v.startsWith('in.')?v.slice(4,-1).split(',').includes(String(row[k])):true);
 if(table==='usuarios'){
  const id=url.searchParams.get('id')?.slice(3);
  return js([{id,activo:id!==inactive,es_superadmin:id!==common}]);
 }
 if(table==='arca_homo_tickets_cache'){if(method==='POST'){ticket=await req.json();return js([],201);}return js(ticket?[ticket]:[]);}
 if(table!=='arca_homo_v18_comprobantes')throw Error('Unexpected DB request');
 if(method==='POST'){
  const d=await req.json(),ongoing=r=>['PENDIENTE','ERROR'].includes(r.estado);
  if(rows.some(r=>r.id===d.id||r.numero===d.numero&&r.estado!=='RECHAZADO'||ongoing(r)))return issueConflict();
  const row={...d,respuesta:null,creado_en:new Date().toISOString(),actualizado_en:new Date().toISOString()};rows.push(row);return js(row,201);
 }
 if(method==='PATCH'){
  const d=await req.json(),found=rows.filter(match);
  for(const r of found)Object.assign(r,d,{actualizado_en:new Date().toISOString()});
  return js(found.length===1?found[0]:found);
 }
 if(method==='GET'){
  let found=rows.filter(match).reverse();
  if(url.searchParams.get('limit'))found=found.slice(0,Number(url.searchParams.get('limit')));
  return js(found);
 }
 throw Error('Unexpected DB method '+method);
};
let handler;Deno.serve=(fn)=>{handler=fn;return {};};
await import('../supabase/functions/facturacion-autorizacion-homo-test/index.ts');assert.equal(typeof handler,'function');
const req=async(body,who='admin',origin='https://pantallas.nextwork.com.ar')=>{
 const headers={'content-type':'application/json',origin};if(who)headers.authorization='Bearer '+who;
 const r=await handler(new Request('https://local.invalid',{method:'POST',headers,body:JSON.stringify(body)}));
 return {status:r.status,body:await r.json()};
};
const date=todayAR(),form={cuit:emitter,iva:'Monotributista',condition:'Consumidor final',docType:'Sin identificar',doc:'',concept:'2',date,from:date,to:date,due:date,sale:'Contado',rows:[{description:'Prueba ficticia',qty:1.005,price:1}],total:1.01};
const action=(id,borrador=form)=>({action:'emit',requestId:id,confirmacion:'EMITIR-FACTURA-C-HOMOLOGACION',borrador});
let passed=0;function ok(s){passed++;console.log('PASS',s);}
const r0=await req({action:'status'});assert.equal(r0.status,200);assert.equal(r0.body.emisionHabilitada,false);assert.equal(soapCalls.length,0);ok('Default flag OFF; status does not contact ARCA');
assert.equal((await req(action(crypto.randomUUID()))).status,403);assert.equal(rows.length,0);ok('Flag OFF rejects emission before reserve / SOAP');
assert.equal((await req({action:'status'},null)).status,401);
assert.equal((await req({action:'status'},'bad')).status,401);
assert.equal((await req({action:'status'},'common')).status,403);
assert.equal((await req({action:'status'},'inactive')).status,403);
assert.equal((await req({action:'status'},'admin','https://untrusted.invalid')).status,403);ok('Real Supabase SDK auth path + membership and origin guards work against mock responses');
if(Deno.args.includes('--publicacion-controlada')){
 const beforeEnv=new Map(['ARCA_AMBIENTE','ARCA_HOMO_CUIT','ARCA_HOMO_PTO_VTA','ARCA_HOMO_CERT_PEM','ARCA_HOMO_PRIVATE_KEY_PEM'].map(k=>[k,Deno.env.get(k)]));
 const diag=r0.body.diagnostico;
 assert.deepEqual(Object.keys(diag).sort(),[...beforeEnv.keys(),'ARCA_HOMO_EMISION_VARIABLE_ENABLED'].sort());
 for(const v of beforeEnv.values())assert.equal(JSON.stringify(diag).includes(v),false);
 Deno.env.delete('ARCA_AMBIENTE');Deno.env.set('ARCA_HOMO_PTO_VTA','0');
 const incomplete=await req({action:'status'});
 assert.equal(incomplete.status,200);assert.equal(incomplete.body.configuracionCompleta,false);
 assert.equal(incomplete.body.diagnostico.ARCA_AMBIENTE,'AUSENTE');assert.equal(incomplete.body.diagnostico.ARCA_HOMO_PTO_VTA,'INVALIDO');
 for(const [k,v] of beforeEnv)Deno.env.set(k,v);
 const denied=await req({action:'status'},'common');assert.equal(denied.status,403);assert.equal(Object.hasOwn(denied.body,'diagnostico'),false);
 assert.equal(soapCalls.length,0);assert.equal(wsaaCalls,0);
 ok('Authenticated diagnostics return only fixed statuses; no secret values, no ARCA requests');
 Deno.env.set('ARCA_HOMO_EMISION_VARIABLE_ENABLED','true');
 const locked=await req({action:'status'});
 assert.equal(locked.status,200);assert.equal(locked.body.emisionHabilitada,false);
 assert.equal((await req(action(crypto.randomUUID()))).status,403);
 assert.equal((await req({action:'recover',requestId:crypto.randomUUID()})).status,403);
 assert.equal(rows.length,0);assert.equal(soapCalls.length,0);assert.equal(wsaaCalls,0);
 ok('Deployment lock overrides enabled variable; no reservation, WSAA or WSFE');
 console.log('CONTROLLED PUBLICATION checks:',passed);
 Deno.exit(0);
}
Deno.env.set('ARCA_HOMO_EMISION_VARIABLE_ENABLED','true');const id=crypto.randomUUID();
const approve=await req(action(id));assert.equal(approve.status,200,JSON.stringify(approve));assert.equal(approve.body.registro.estado,'APROBADO');assert.equal(approve.body.registro.numero,2);assert.equal(approve.body.registro.total,1.01);
assert.deepEqual(soapCalls,['FEParamGetCondicionIvaReceptor','FECompUltimoAutorizado','FECAESolicitar']);ok('Runtime with real SDK + cached encrypted synthetic TA builds one authorized mock C');
const again=await req(action(id));assert.equal(again.body.registro.estado,'APROBADO');assert.equal(soapCalls.filter(m=>m==='FECAESolicitar').length,1);
assert.equal((await req(action(id,{...form,total:1.02,rows:[{description:'Otra',qty:1.015,price:1}]}))).status,409);ok('Same ID is idempotent; modified data conflicts');
const readOther=await req({action:'status',requestId:id},'owner2');assert.equal(readOther.body.registro,null);assert.equal((await req({action:'recover',requestId:id},'owner2')).status,404);ok('Other authenticated superadministrator cannot read or recover foreign operation by ID');
mode='reject';const rejected=await req(action(crypto.randomUUID()));assert.equal(rejected.body.registro.estado,'RECHAZADO');assert.equal(last,2);ok('Definitive rejection does not advance the simulated numbering');
mode='timeout-approved';const recovery=await req(action(crypto.randomUUID()));assert.equal(recovery.body.registro.estado,'APROBADO');assert.equal(recovery.body.registro.respuesta.recuperado,true);assert.equal(recovery.body.registro.numero,3);ok('Timeout after authorization: consult recovers same number without resend');
mode='timeout-none';const unknownId=crypto.randomUUID(),uncertain=await req(action(unknownId));assert.equal(uncertain.body.registro.estado,'ERROR');assert.equal(uncertain.body.registro.numero,4);
const before=soapCalls.filter(m=>m==='FECAESolicitar').length;
assert.equal((await req(action(crypto.randomUUID()))).status,409);assert.equal(soapCalls.filter(m=>m==='FECAESolicitar').length,before);ok('Timeout without record: unresolved lock blocks new submission');
Deno.env.set('ARCA_HOMO_EMISION_VARIABLE_ENABLED','false');const rec=await req({action:'recover',requestId:unknownId});assert.equal(rec.body.registro.estado,'ERROR');assert.equal(soapCalls.filter(m=>m==='FECAESolicitar').length,before);
assert.equal((await req(action(crypto.randomUUID()))).status,403);ok('With flag OFF only reconciliation is possible');
// Exercise a cold WSAA path with an ephemeral locally generated test pair.
// Material exists only in memory; no real certificate, key or ARCA access is used.
ticket=null;
const pair=forge.pki.rsa.generateKeyPair({bits:2048,e:65537});
const cert=forge.pki.createCertificate();
cert.publicKey=pair.publicKey;cert.serialNumber='01';
cert.validity.notBefore=new Date(Date.now()-3600000);cert.validity.notAfter=new Date(Date.now()+3600000);
const attrs=[{name:'commonName',value:'isolated local fixture'}];cert.setSubject(attrs);cert.setIssuer(attrs);
cert.sign(pair.privateKey,forge.md.sha256.create());
const certPem=forge.pki.certificateToPem(cert),keyPem=forge.pki.privateKeyToPem(pair.privateKey);
const {reusableTicket}=await import('../supabase/functions/facturacion-autorizacion-homo-test/wsaa.ts');
const cold=await reusableTicket(certPem,keyPem);
assert.equal(cold.ok,true);assert.equal(wsaaCalls,1);assert.ok(ticket?.ciphertext);assert.ok(!ticket.ciphertext.includes('fixture-fresh'));
const warm=await reusableTicket(certPem,keyPem);assert.equal(warm.token,cold.token);assert.equal(wsaaCalls,1);
ok('Cold WSAA signs synthetic CMS, saves encrypted ticket, then reuses without a second login');
console.log('EDGE runtime checks:',passed);
