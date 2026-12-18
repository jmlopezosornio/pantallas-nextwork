/* NextWork: estimaciones Taurus. No registra ni modifica reproducciones reales. */
(function(root){
 'use strict';
 const notice='Las salidas Taurus son estimativas: ciclos completos calculados según la duración del video publicado y su período de vigencia. No acreditan reproducción física; pueden existir interrupciones, demoras de descarga o publicaciones manuales no registradas.';
 const n=v=>Number(v).toLocaleString('es-AR');
 const key=(c,s)=>c+':'+s;
 async function load(db,ids,begin,end){
   const map=new Map();
   if(!ids.length)return map;
   // Stable order by campaign/screen in RPC; page all results.
   for(let offset=0;;offset+=500){
     const {data,error}=await db.rpc('taurus_salidas_estimadas',{p_desde:begin,p_hasta:end,p_pantallas:ids}).range(offset,offset+499);
     if(error)throw new Error(error.message||'Consulta estimativa no disponible');
     for(const r of data||[]){
       const value=Number(r.salidas_estimadas);
       if(!Number.isSafeInteger(value)||value<0)throw new Error('Resultado estimativo inválido');
       map.set(key(r.campania_id,r.pantalla_id),value);
     }
     if(!data||data.length<500)break;
   }
   return map;
 }
 function row(map,campaign,ids,taurus){
   let count=0,covered=0,expected=0;
   for(const id of new Set(ids)){
     if(taurus?.has(id))expected++;
     if(map.has(key(campaign,id))){covered++;count+=map.get(key(campaign,id));}
   }
   if(!covered)return {count:null,label:expected?'Sin historial':'—',partial:false};
   const partial=covered<expected;
   return {count,label:n(count)+(partial?' *':''),partial};
 }
 function todayBounds(clock=new Date()){
   const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(clock);
   const next=new Date(date+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);
   return [date+'T00:00:00-03:00',next.toISOString().slice(0,10)+'T00:00:00-03:00'];
 }
 const requests=new WeakMap();
 async function dashboard(container,db,ids){
   if(!container)return;
   const seq=(requests.get(container)||0)+1;requests.set(container,seq);
   if(!container.querySelector('[data-nw-est]')){
     container.innerHTML='<div style="display:flex;gap:24px;flex-wrap:wrap"><div style="flex:1;min-width:190px"><strong>Salidas registradas hoy</strong><div data-nw-real style="font-size:30px;font-weight:800">—</div><small>Windows / Raspberry Pi</small></div><div style="flex:1;min-width:190px"><strong>Salidas estimadas Taurus hoy</strong><div data-nw-est style="font-size:30px;font-weight:800;color:#986011">—</div><small data-nw-coverage>Calculando…</small></div></div><p style="font-size:12px;margin:12px 0 0;color:#64748b">'+notice+'</p>';
   }
   const real=container.querySelector('[data-nw-real]'),est=container.querySelector('[data-nw-est]'),coverage=container.querySelector('[data-nw-coverage]');
   const [begin,end]=todayBounds();real.textContent='—';est.textContent='—';coverage.textContent='Calculando…';
   if(!ids.length){coverage.textContent='Sin pantallas autorizadas';return;}
   const unique=[...new Set(ids)];
   const [actual,estimated]=await Promise.allSettled([
     (async()=>{const {data,error}=await db.from('players').select('pantalla_id,tipo').in('pantalla_id',unique);
      if(error)throw error;const screens=[...new Set((data||[]).filter(p=>['windows','raspberry'].includes(String(p.tipo).toLowerCase())).map(p=>p.pantalla_id))];
      if(!screens.length)return null;
      const {count,error:e}=await db.from('reproducciones').select('id',{count:'exact',head:true}).in('pantalla_id',screens).gte('fecha_hora',begin).lt('fecha_hora',end);
      if(e||!Number.isSafeInteger(count))throw e||new Error('Conteo inválido');return count;
     })(),load(db,unique,begin,end)
   ]);
   if(requests.get(container)!==seq)return;
   real.textContent=actual.status==='rejected'?'No disponible':actual.value===null?'Sin medición':n(actual.value);
   if(estimated.status==='rejected'){est.textContent='No disponible';coverage.textContent='No se pudo consultar el historial';return;}
   const m=estimated.value;
   if(!m.size){est.textContent='Sin historial';coverage.textContent='Sin campañas con publicaciones registradas hoy';return;}
   est.textContent=n([...m.values()].reduce((a,b)=>a+b,0));
   coverage.textContent=new Set([...m.keys()].map(k=>k.split(':')[1])).size+' pantallas con historial de campañas · cobertura parcial posible';
 }
 root.NextWorkTaurus=Object.freeze({notice,load,row,todayBounds,dashboard});
})(typeof window==='undefined'?globalThis:window);
