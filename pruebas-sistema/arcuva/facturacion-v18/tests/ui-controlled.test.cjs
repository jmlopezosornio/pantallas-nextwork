// Actual V18 UI handler, with mocked DOM/auth/function calls only. No network.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../../facturacion.js'),'utf8');
const start=source.indexOf('function initVariableHomo(){');
const end=source.indexOf('function addPersonalRow(){',start);
assert.ok(start>=0&&end>start);
const handler=source.slice(start,end);
const ids=['fpV18Status','fpV18Emit','fpV18Recover','fpV18New','fpV18Result'];
const response=(extra={})=>({ok:true,ambiente:'homologacion',emisionFiscal:false,emisionHabilitada:false,configuracionCompleta:true,registro:null,...extra});
function fixture({replies=[{data:response()}],session=true,stored=null}={}){
 const els=Object.fromEntries(ids.map(id=>[id,{disabled:false,textContent:''}]));
 const calls=[];const store=new Map();if(stored)store.set('nextwork.homologacion.v18.operacion.user-fixture',stored);
 let i=0;
 vm.runInNewContext(handler+'\ninitVariableHomo();',{
  $:id=>els[id],base:{db:{auth:{getUser:async()=>session?{data:{user:{id:'user-fixture'}}}:{error:{message:'session absent'}}},functions:{invoke:async(name,{body})=>{calls.push({name,body});assert.equal(name,'facturacion-autorizacion-homo-test');assert.equal(body.action,'status');return replies[i++]??{data:response()};}}}},
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  confirm:()=>{throw Error('No confirmation may be issued during controlled publication')},
  crypto:{randomUUID:()=>{throw Error('No operation ID may be generated during controlled publication')}},
  personalRead:()=>{throw Error('No draft may be accessed during controlled publication')},pesos:v=>String(v)
 });
 return {els,calls,store};
}
function locked(f){
 for(const id of ['fpV18Emit','fpV18Recover','fpV18New'])assert.equal(f.els[id].disabled,true,id);
}
test('Initially all write actions are blocked, no request is sent',()=>{const f=fixture();locked(f);assert.equal(f.calls.length,0);assert.equal(f.els.fpV18Status.disabled,false);});
test('Confirms connection and configuration with one status request only',async()=>{const f=fixture();await f.els.fpV18Status.onclick();locked(f);assert.equal(f.calls.length,1);assert.match(f.els.fpV18Result.textContent,/Conexión V18 confirmada.*Configuración del servidor: completa.*Sin operación V18 registrada.*No se solicitó CAE/);});
test('Incomplete configuration is identified without exposing values',async()=>{const f=fixture({replies:[{data:response({configuracionCompleta:false})}]});await f.els.fpV18Status.onclick();locked(f);assert.match(f.els.fpV18Result.textContent,/pendiente de completar/);});
test('Unexpected enabled flag does not unlock the UI, including forced event calls',async()=>{const f=fixture({replies:[{data:response({emisionHabilitada:true})}]});await f.els.fpV18Status.onclick();locked(f);assert.match(f.els.fpV18Result.textContent,/Advertencia/);for(const id of ['fpV18Emit','fpV18Recover','fpV18New'])await f.els[id].onclick();assert.equal(f.calls.length,1);});
test('Production or malformed status is rejected and UI stays locked',async()=>{for(const x of [response({ambiente:'produccion'}),response({emisionFiscal:true}),response({configuracionCompleta:undefined})]){const f=fixture({replies:[{data:x}]});await f.els.fpV18Status.onclick();locked(f);assert.match(f.els.fpV18Result.textContent,/no confirmada/);}});
test('Unauthenticated user is denied before function invocation',async()=>{const f=fixture({session:false});await f.els.fpV18Status.onclick();locked(f);assert.equal(f.calls.length,0);assert.match(f.els.fpV18Result.textContent,/Sesión requerida/);});
test('Server permission denial is displayed; no action unlocked',async()=>{const f=fixture({replies:[{error:{context:{json:async()=>({error:'Solo superadministradores activos.'})}}}]});await f.els.fpV18Status.onclick();locked(f);assert.match(f.els.fpV18Result.textContent,/Solo superadministradores activos/);});
test('Pending operation stays blocked, including direct recovery click',async()=>{const f=fixture({replies:[{data:response({registro:{id:'fixture-operation',estado:'PENDIENTE'}})}]});await f.els.fpV18Status.onclick();locked(f);assert.match(f.els.fpV18Result.textContent,/PENDIENTE/);await f.els.fpV18Recover.onclick();assert.equal(f.calls.length,1);});
test('A duplicate click while checking does not send a second request',async()=>{const f=fixture();await Promise.all([f.els.fpV18Status.onclick(),f.els.fpV18Status.onclick()]);locked(f);assert.equal(f.calls.length,1);});
test('Saved ID only issues status queries; no new ID or authorization',async()=>{const id='00000000-0000-4000-8000-000000000001';const f=fixture({stored:id});await f.els.fpV18Status.onclick();locked(f);assert.equal(f.calls.length,2);assert.equal(f.calls[1].body.requestId,id);});


test('Diagnostic lists exact missing and invalid fields and marks presence as unvalidated',async()=>{
 const f=fixture({replies:[{data:response({configuracionCompleta:false,diagnostico:{ARCA_AMBIENTE:'AUSENTE',ARCA_HOMO_CUIT:'INVALIDO',ARCA_HOMO_PTO_VTA:'CORRECTO',ARCA_HOMO_CERT_PEM:'PRESENTE_NO_VALIDADO',ARCA_HOMO_PRIVATE_KEY_PEM:'PRESENTE_NO_VALIDADO',ARCA_HOMO_EMISION_VARIABLE_ENABLED:'AUSENTE_DESACTIVADO'}})}]});
 await f.els.fpV18Status.onclick();locked(f);
 assert.match(f.els.fpV18Result.textContent,/ARCA_AMBIENTE\): ausente.*ARCA_HOMO_CUIT\): inválido.*ARCA_HOMO_PTO_VTA\): correcto.*ARCA_HOMO_CERT_PEM\): presente \(sin validar\).*ARCA_HOMO_EMISION_VARIABLE_ENABLED\): ausente \(desactivado por defecto\)/);
});
test('Unexpected diagnostic values and field names are never rendered',async()=>{
 const f=fixture({replies:[{data:response({diagnostico:{ARCA_AMBIENTE:'unexpected-fixture-value',ARCA_HOMO_PRIVATE_KEY_PEM:{fake:'fixture-value'},UNKNOWN_FIELD:'unknown-fixture'}})}]});
 await f.els.fpV18Status.onclick();locked(f);
 const out=f.els.fpV18Result.textContent;
 assert.match(out,/ARCA_AMBIENTE\): no informado/);
 assert.doesNotMatch(out,/unexpected-fixture-value|fixture-value|UNKNOWN_FIELD|unknown-fixture/);
});
