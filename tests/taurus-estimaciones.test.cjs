const assert=require('node:assert/strict');
require('../taurus-estimaciones.js');
const t=globalThis.NextWorkTaurus;
(async()=>{
 const db={rpc(name,args){assert.equal(name,'taurus_salidas_estimadas');return {range:async()=>({data:[{campania_id:'100',pantalla_id:'s1',salidas_estimadas:40},{campania_id:'150',pantalla_id:'s1',salidas_estimadas:60},{campania_id:'zero',pantalla_id:'s1',salidas_estimadas:0}]})}}};
 const map=await t.load(db,['s1'],'2026-12-17T00:00:00-03:00','2026-12-18T00:00:00-03:00');
 assert.equal(t.row(map,'100',['s1'],new Set(['s1'])).label,'40');
 assert.equal(t.row(map,'150',['s1'],new Set(['s1'])).count,60);
 assert.equal(t.row(map,'zero',['s1'],new Set(['s1'])).label,'0');
 assert.equal(t.row(map,'missing',['s1'],new Set(['s1'])).label,'Sin historial');
 assert.equal(t.row(map,'150',['s1','s2'],new Set(['s1','s2'])).label,'60 *');
 assert.deepEqual(t.todayBounds(new Date('2026-12-18T02:59Z')),['2026-12-17T00:00:00-03:00','2026-12-18T00:00:00-03:00']);
 console.log('OK: 150%, cero vs falta de historial, filtro de pantalla, cobertura y fecha Argentina.');
})().catch(e=>{console.error(e);process.exitCode=1});
