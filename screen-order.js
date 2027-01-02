/* NextWork | orden visual de pantallas. No modifica las vinculaciones ni campañas. */
(()=>{
  'use strict';
  const rank = p => Number.isInteger(p?.orden_visual) && p.orden_visual > 0 ? p.orden_visual : Number.MAX_SAFE_INTEGER;
  const compare = (a,b) => rank(a)-rank(b)||String(a?.nombre||'').localeCompare(String(b?.nombre||''),'es')||String(a?.id||'').localeCompare(String(b?.id||''));
  const create=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
  function open({db,groups,reload}){
    if(!groups?.length || document.getElementById('nwScreenOrderDialog'))return;
    const dlg=create('dialog');
    dlg.id='nwScreenOrderDialog';
    dlg.setAttribute('aria-labelledby','nwScreenOrderTitle');
    dlg.style.cssText='border:1px solid #cbd5e1;border-radius:16px;padding:22px;width:min(580px,calc(100vw - 36px));max-height:85vh;color:#12243d;background:#fff;box-shadow:0 20px 70px #172b4650';
    const title=create('h2','Ordenar pantallas');title.id='nwScreenOrderTitle';title.style.margin='0 0 12px';
    const info=create('p','Arrastrá cada pantalla o utilizá las flechas. Los cambios se aplican al guardar.');
    info.style.cssText='margin:0 0 14px;font-size:14px;color:#475569';
    const company=create('select');company.setAttribute('aria-label','Empresa');company.style.cssText='margin-bottom:12px;width:100%';
    groups.forEach((g,i)=>{const opt=create('option',g.label);opt.value=String(i);company.appendChild(opt);});
    company.hidden=groups.length<2;
    const list=create('ol');list.style.cssText='padding:0;margin:0;list-style:none;display:grid;gap:5px;max-height:50vh;overflow:auto';
    const status=create('p');status.setAttribute('role','status');status.style.cssText='min-height:20px;color:#475569;font-size:13px;margin:12px 0';
    const actions=create('div');actions.style.cssText='display:flex;gap:8px;justify-content:flex-end';
    const cancel=create('button','Cancelar'),save=create('button','Guardar orden');
    [cancel,save].forEach(b=>{b.type='button';b.style.cssText='padding:9px 14px;border:1px solid #cbd5e1;border-radius:8px;cursor:pointer;font-weight:600'});
    save.style.background='#1454a0';save.style.color='white';
    actions.append(cancel,save);dlg.append(title,info,company,list,status,actions);document.body.appendChild(dlg);
    let rows=[],savedIds=[],from=-1,busy=false;
    function dirty(){return rows.some((p,i)=>p.id!==savedIds[i]);}
    function move(i,j,focus){
      if(busy||i===j||i<0||j<0||i>=rows.length||j>=rows.length)return;
      rows.splice(j,0,rows.splice(i,1)[0]);render();
      if(focus)list.children[j]?.querySelectorAll('button')[focus==='up'?0:1]?.focus();
    }
    function render(){
      list.replaceChildren();
      rows.forEach((p,i)=>{
        const item=create('li');item.draggable=!busy;
        item.style.cssText='display:flex;align-items:center;gap:8px;border:1px solid #e2e8f0;background:#f8fafc;border-radius:8px;padding:7px;cursor:grab';
        const handle=create('span','☰');handle.setAttribute('aria-hidden','true');handle.style.color='#64748b';
        const label=create('span',String(i+1)+'. '+(p.nombre||'Sin nombre'));label.style.cssText='flex:1;min-width:0;overflow-wrap:anywhere;font-size:14px';
        const up=create('button','↑'),down=create('button','↓');
        [up,down].forEach(b=>{b.type='button';b.style.cssText='flex:0 0 30px;min-width:30px;height:30px;border:1px solid #cbd5e1;border-radius:6px;background:white;color:#12243d;cursor:pointer'});
        up.disabled=busy||i===0;down.disabled=busy||i===rows.length-1;
        up.setAttribute('aria-label','Subir '+p.nombre);down.setAttribute('aria-label','Bajar '+p.nombre);
        up.onclick=()=>move(i,i-1,'up');down.onclick=()=>move(i,i+1,'down');
        item.ondragstart=e=>{if(busy){e.preventDefault();return;}from=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',p.id);};
        item.ondragover=e=>{if(from>=0){e.preventDefault();e.dataTransfer.dropEffect='move';}};
        item.ondrop=e=>{e.preventDefault();const start=from;from=-1;move(start,i);};
        item.ondragend=()=>{from=-1;};
        item.append(handle,label,up,down);list.appendChild(item);
      });
      save.disabled=busy||!dirty();cancel.disabled=busy;company.disabled=busy||dirty();
    }
    function load(){rows=groups[Number(company.value)||0].screens.slice().sort(compare);savedIds=rows.map(p=>p.id);status.textContent='';render();}
    company.onchange=load;
    cancel.onclick=()=>{if(!busy)dlg.close();};
    dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dlg.addEventListener('close',()=>dlg.remove());
    save.onclick=async()=>{
      if(busy||!dirty())return;
      busy=true;status.textContent='Guardando orden…';render();
      const group=groups[Number(company.value)||0];
      let persisted=false;
      try{
        const {data,error}=await db.rpc('guardar_orden_pantallas',{p_empresa_id:group.id,p_ids:rows.map(p=>p.id)});
        if(error||Number(data)!==rows.length)throw Error(error?.message||'No se confirmó el orden completo.');
        persisted=true; savedIds=rows.map(p=>p.id);
        await reload();
        dlg.close();
      }catch(err){status.textContent=persisted?'Orden guardado. Actualizá la página para ver los cambios.':'No se guardó el orden: '+(err.message||err);}
      finally{busy=false;if(dlg.isConnected)render();}
    };
    load();dlg.showModal();
  }
  window.NextWorkScreenOrder=Object.freeze({open,compare});
})();
