import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {configFrom,validateDraft,parseLast,assertCondition,issueBody,parseIssue,parseConsult,submitReserved,tag,MAX_TRIAL_CENTS} from '../supabase/functions/facturacion-autorizacion-homo-test/core.mjs';

// Synthetic identifiers and simulated SOAP only. No credentials or network.
function syntheticCuit(prefix){const w=[5,4,3,2,7,6,5,4,3,2];return prefix+((11-w.reduce((s,v,i)=>s+v*Number(prefix[i]),0)%11)%11);}
const emitter=syntheticCuit('9900000000'),receiver=syntheticCuit('9900000001');
const config={configured:true,enabled:true,emitter,ptoVta:1,cbteTipo:11};
const today='2026-12-30';
const form={cuit:emitter,iva:'Monotributista',condition:'Consumidor final',docType:'Sin identificar',doc:'',concept:'2',date:today,from:today,to:today,due:today,sale:'Contado',rows:[{description:'Prueba ficticia',qty:1.005,price:1}],total:1.01};
const draft=validateDraft(form,config,today);
const by=(vals)=>Object.entries(vals).map(([k,v])=>tag(k,v)).join('');
const wrap=(method,body)=>tag(method+'Result',body);
const ident=by({Concepto:2,DocTipo:99,DocNro:0,CbteDesde:2,CbteHasta:2,CbteFch:'20261230'});
const fakeCae='00000000000001'; // mock only, never a real authorization
const head=r=>tag('FeCabResp',by({Cuit:emitter,PtoVta:1,CbteTipo:11,CantReg:1,Resultado:r}));
const issueA=wrap('FECAESolicitar',head('A')+tag('FeDetResp',tag('FECAEDetResponse',ident+by({Resultado:'A',CAE:fakeCae,CAEFchVto:'20270109'}))));
const issueR=wrap('FECAESolicitar',head('R')+tag('FeDetResp',tag('FECAEDetResponse',ident+tag('Resultado','R')+tag('Observaciones',tag('Obs',by({Code:10016,Msg:'Rechazo simulado'}))))));
const consultA=wrap('FECompConsultar',tag('ResultGet',ident+by({PtoVta:1,CbteTipo:11,CondicionIVAReceptorId:5,ImpTotal:'1.01',ImpNeto:'1.01',ImpTotConc:0,ImpOpEx:0,ImpIVA:0,ImpTrib:0,MonId:'PES',MonCotiz:1,FchServDesde:'20261230',FchServHasta:'20261230',FchVtoPago:'20261230',Resultado:'A',EmisionTipo:'CAE',CodAutorizacion:fakeCae,FchVto:'20270109'})));
const none=wrap('FECompConsultar',tag('Errors',tag('Err',by({Code:602,Msg:'Sin datos'}))));
const row={datos:draft,numero:2};
test('T01: flag apagado por defecto y ambiente exacto',()=>{
 const vals={ARCA_AMBIENTE:'homologacion',ARCA_HOMO_CUIT:emitter,ARCA_HOMO_PTO_VTA:'1',ARCA_HOMO_CERT_PEM:'mock',ARCA_HOMO_PRIVATE_KEY_PEM:'mock'};
 assert.equal(configFrom(k=>vals[k]).enabled,false);assert.equal(configFrom(k=>vals[k]).configured,true);
 vals.ARCA_HOMO_EMISION_VARIABLE_ENABLED='true';assert.equal(configFrom(k=>vals[k]).enabled,true);
 vals.ARCA_AMBIENTE='produccion';assert.equal(configFrom(k=>vals[k]).enabled,false);
});
test('T02: numeración dinámica, ambas puntas usan último + 1',()=>{
 const r=wrap('FECompUltimoAutorizado',by({PtoVta:1,CbteTipo:11,CbteNro:1}));
 const n=parseLast(r,1)+1;assert.equal(n,2);assert.match(issueBody(draft,1,n),/<CbteDesde>2<\/CbteDesde><CbteHasta>2<\/CbteHasta>/);
 assert.throws(()=>parseLast(r,2));assert.throws(()=>parseLast(wrap('FECompUltimoAutorizado',by({PtoVta:1,CbteTipo:11,CbteNro:99999999})),1));
});
test('T03: reserva atómica y transiciones declaradas SQL (inspección estática)',()=>{
 const sql=readFileSync(new URL('../sql/arca_homo_v18.sql',import.meta.url),'utf8');
 const index=readFileSync(new URL('../supabase/functions/facturacion-autorizacion-homo-test/index.ts',import.meta.url),'utf8');
 assert.match(sql,/create unique index arca_homo_v18_numero_uq[\s\S]*where estado <> 'RECHAZADO'/);
 assert.match(sql,/create unique index arca_homo_v18_pendiente_uq[\s\S]*where estado in \('PENDIENTE','ERROR'\)/);
 assert.match(sql,/enable row level security/);assert.match(index,/\.insert\(\{id,owner_id:uid/);
 assert.ok(index.indexOf('if(reservation.error)')<index.indexOf('await submitReserved(row,cfg,call)'));
 assert.match(sql,/old.estado='ERROR' and new.estado='APROBADO'/);
});
test('T04: cálculo de centavos exacto, importes e IVA C',()=>{
 assert.equal(draft.totalCents,101);assert.equal(draft.ivaCents,0);assert.equal(draft.netCents,101);
 assert.match(issueBody(draft,1,2),/<ImpNeto>1.01<\/ImpNeto>/);assert.match(issueBody(draft,1,2),/<ImpIVA>0.00<\/ImpIVA>/);
 assert.throws(()=>validateDraft({...form,total:1},config,today));
 assert.throws(()=>validateDraft({...form,rows:[{description:'x',qty:1,price:MAX_TRIAL_CENTS/100+1}]},config,today));
 assert.throws(()=>validateDraft({...form,rows:[{description:'x',qty:1.0001,price:1}]},config,today));
});
test('T05: autorización válida con CAE simulado',()=>assert.equal(parseIssue(issueA,draft,config,2).estado,'APROBADO'));
test('T06: rechazo explícito no inventa CAE y conserva diagnóstico',()=>{
 const r=parseIssue(issueR,draft,config,2);assert.equal(r.estado,'RECHAZADO');assert.equal(r.cae,undefined);assert.equal(r.observaciones[0].codigo,'10016');
});
test('T07: timeout consulta antes de cualquier acción nueva, recupera una sola emisión',async()=>{
 const calls=[];const r=await submitReserved(row,config,async(method)=>{calls.push(method);if(method==='FECAESolicitar')throw Error('timeout simulado');return consultA;});
 assert.deepEqual(calls,['FECAESolicitar','FECompConsultar']);assert.equal(r.estado,'APROBADO');assert.equal(r.recuperado,true);
});
test('T08: timeout sin registro conserva ERROR, no reenvía',async()=>{
 const calls=[];const r=await submitReserved(row,config,async(method)=>{calls.push(method);if(method==='FECAESolicitar')throw Error('timeout simulado');return none;});
 assert.equal(r.estado,'ERROR');assert.equal(r.recuperacion.motivo,'SIN_REGISTRO_CONFIRMADO_ESTA_CONSULTA');assert.equal(calls.length,2);
});
test('T09: validar fechas, servicios, rango de conceptos y documento',()=>{
 assert.throws(()=>validateDraft({...form,from:'2026-12-31',to:today},config,today));
 assert.throws(()=>validateDraft({...form,due:'2026-12-29'},config,today));
 assert.throws(()=>validateDraft({...form,date:'2027-01-10'},config,today));
 assert.throws(()=>validateDraft({...form,concept:'1',date:'2027-01-01'},config,today));
 assert.throws(()=>validateDraft({...form,concept:'1',date:'2026-12-24'},config,today));
 assert.throws(()=>validateDraft({...form,date:'2026-02-30'},config,today));
 assert.throws(()=>validateDraft({...form,condition:'Monotributista'},config,today));
 assert.equal(validateDraft({...form,docType:'CUIT',doc:receiver,condition:'Monotributista'},config,today).docType,80);
 assert.equal(validateDraft({...form,docType:'DNI',doc:'12345678'},config,today).docType,96);
 assert.throws(()=>validateDraft({...form,cuit:receiver},config,today));
 assert.equal(validateDraft({...form,concept:'1',date:'2026-12-25'},config,today).from,'');
});
test('T10: catálogo C con código 5 y descripción correcta',()=>{
 const item=by({Id:5,Desc:'Consumidor Final',Cmp_Clase:'C'});
 assert.doesNotThrow(()=>assertCondition(wrap('FEParamGetCondicionIvaReceptor',tag('CondicionIvaReceptor',item)),5));
 assert.throws(()=>assertCondition(wrap('FEParamGetCondicionIvaReceptor',tag('CondicionIvaReceptor',item.replace('>C<','>B<'))),5));
});
test('T11: recuperación con datos discordantes no aprueba',()=>{
 assert.equal(parseConsult(consultA.replace('<ImpTotal>1.01','<ImpTotal>1.02'),draft,config,2).estado,'ERROR');
 assert.equal(parseConsult(consultA.replace('<CondicionIVAReceptorId>5','<CondicionIVAReceptorId>4'),draft,config,2).estado,'ERROR');
 assert.equal(parseIssue(issueA.replace('<CbteHasta>2','<CbteHasta>3'),draft,config,2).estado,'ERROR');
});
test('T12: sin credenciales ni autorización de usuarios no habilitados (inspección estática)',()=>{
 const index=readFileSync(new URL('../supabase/functions/facturacion-autorizacion-homo-test/index.ts',import.meta.url),'utf8');
 const config=readFileSync(new URL('../supabase/config.toml',import.meta.url),'utf8');
 assert.match(index,/auth\.getUser\(/);assert.match(index,/es_superadmin!==true/);assert.match(index,/if\(!cfg\.enabled\)/);assert.match(config,/verify_jwt = true/);
 assert.match(index,/EMITIR-FACTURA-C-HOMOLOGACION/);
});
test('Respuesta malformada, documento XML con DTD y fault se descartan',()=>{
 assert.throws(()=>parseLast('<!DOCTYPE x>'+wrap('FECompUltimoAutorizado',''),1));
 assert.throws(()=>parseIssue('<soap:Fault/>',draft,config,2));
});
test('Importes remotamente recuperados y fecha de CAE se verifican',()=>{
 assert.equal(parseConsult(consultA,draft,config,2).estado,'APROBADO');
 assert.equal(parseConsult(consultA.replace('20270109','20270230'),draft,config,2).estado,'ERROR');
});


test('Diagnostic only reports closed statuses, never input values',()=>{
 const env={ARCA_AMBIENTE:'homologacion',ARCA_HOMO_CUIT:emitter,ARCA_HOMO_PTO_VTA:'1',ARCA_HOMO_CERT_PEM:'fixture-cert-for-test',ARCA_HOMO_PRIVATE_KEY_PEM:'fixture-key-for-test',ARCA_HOMO_EMISION_VARIABLE_ENABLED:'false'};
 const complete=configFrom(k=>env[k]);
 assert.equal(complete.configured,true);
 assert.deepEqual(complete.diagnostico,{ARCA_AMBIENTE:'CORRECTO',ARCA_HOMO_CUIT:'CORRECTO',ARCA_HOMO_PTO_VTA:'CORRECTO',ARCA_HOMO_CERT_PEM:'PRESENTE_NO_VALIDADO',ARCA_HOMO_PRIVATE_KEY_PEM:'PRESENTE_NO_VALIDADO',ARCA_HOMO_EMISION_VARIABLE_ENABLED:'DESACTIVADO'});
 const diag=JSON.stringify(complete.diagnostico);
 for(const v of Object.values(env))assert.equal(diag.includes(v),false);
 delete env.ARCA_AMBIENTE;env.ARCA_HOMO_CUIT='invalid-fixture';env.ARCA_HOMO_PTO_VTA='0';env.ARCA_HOMO_CERT_PEM=' ';delete env.ARCA_HOMO_PRIVATE_KEY_PEM;delete env.ARCA_HOMO_EMISION_VARIABLE_ENABLED;
 const missing=configFrom(k=>env[k]);
 assert.equal(missing.configured,false);assert.equal(missing.enabled,false);
 assert.deepEqual(missing.diagnostico,{ARCA_AMBIENTE:'AUSENTE',ARCA_HOMO_CUIT:'INVALIDO',ARCA_HOMO_PTO_VTA:'INVALIDO',ARCA_HOMO_CERT_PEM:'AUSENTE',ARCA_HOMO_PRIVATE_KEY_PEM:'AUSENTE',ARCA_HOMO_EMISION_VARIABLE_ENABLED:'AUSENTE_DESACTIVADO'});
 env.ARCA_HOMO_EMISION_VARIABLE_ENABLED='unexpected';
 assert.equal(configFrom(k=>env[k]).diagnostico.ARCA_HOMO_EMISION_VARIABLE_ENABLED,'INVALIDO');
});
