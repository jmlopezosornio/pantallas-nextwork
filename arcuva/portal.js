(()=>{
  'use strict';
  const COMPANY_ID='b59ddc55-40f0-48d0-842a-2bee9ea26a41';
  const LOGO='https://qkstdmskuiclbcrncfun.supabase.co/storage/v1/object/public/company-branding/b59ddc55-40f0-48d0-842a-2bee9ea26a41/logo-1793724059638.jpg';
  const db=supabase.createClient('https://qkstdmskuiclbcrncfun.supabase.co','sb_publishable_8aaldEBEij2Gqz1tdwet8g_nENYtVym',{
    auth:{storageKey:'nextwork-arcuva-portal-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
  });
  const $=id=>document.getElementById(id);
  const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const empty=message=>'<div class="empty">'+escapeHtml(message)+'</div>';
  const dates=value=>{if(!value)return '—';const x=String(value).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(x)?x.slice(8)+'/'+x.slice(5,7)+'/'+x.slice(0,4):escapeHtml(x);};
  let profile=null,epoch=0,model={screens:[],campaigns:[],clients:[]},modelLoaded=false;
  let taurusSyncBusy=false,lastTaurusSyncAt=0;
  function applyBrand(logo){$('loginLogo').src=logo;$('sidebarLogo').src=logo;}
  applyBrand(LOGO);
  function error(message){$('loginError').textContent=message;$('loginError').classList.remove('hidden');}
  function showLogin(){profile=null;modelLoaded=false;if(window.ArcuvaAdminReset)window.ArcuvaAdminReset();$('loginView').classList.remove('hidden');$('appView').classList.add('hidden');$('loginBtn').disabled=false;$('loginBtn').textContent='Ingresar';}
  function showApp(){
    $('loginError').classList.add('hidden');$('loginView').classList.add('hidden');$('appView').classList.remove('hidden');
    $('userName').textContent=profile.nombre||profile.email||'Usuario';
    const superadmin=profile.es_superadmin===true;
    const gerente=profile.rol==='gerencia'&&!superadmin;
    document.querySelector('.nav[data-page="ordenes"]')?.classList.toggle('hidden',gerente);
    const screenManager=superadmin||(profile.empresa_id===COMPANY_ID&&profile.rol==='administrador');
    $('superadminUsersNav')?.classList.toggle('hidden',!(superadmin||['administrativo','administrador'].includes(profile.rol)));
    $('superadminScreenTools')?.classList.toggle('hidden',!screenManager);
    showPage('resumen');
  }
  function showPage(page){
    const titles={resumen:'Dashboard',pantallas:'Pantallas',campanias:'Campañas',clientes:'Clientes',reportes:'Reportes',ordenes:'Órdenes de trabajo',usuarios:'Usuarios'};
    if(!profile||!titles[page]||(page==='ordenes'&&profile.rol==='gerencia'&&!profile.es_superadmin)||(page==='usuarios'&&!(profile.es_superadmin===true||['administrativo','administrador'].includes(profile.rol))))return;
    Object.keys(titles).forEach(key=>$('page-'+key).classList.toggle('hidden',key!==page));
    document.querySelectorAll('.nav[data-page]').forEach(n=>n.classList.toggle('active',n.dataset.page===page));
    $('pageTitle').textContent=titles[page];
    // Los datos se vuelven a consultar al cambiar de sección; el ingreso
    // inicial ya ejecuta loadData() y no debe duplicar solicitudes.
    if(modelLoaded && (page==='resumen'||page==='pantallas'))void loadData();
    if(page==='resumen')window.dispatchEvent(new Event('arcuva-page-resumen'));
    if(page==='campanias')window.dispatchEvent(new Event('arcuva-page-campanias'));
    if(page==='reportes')window.dispatchEvent(new Event('arcuva-page-reportes'));
    if(page==='ordenes')window.dispatchEvent(new Event('arcuva-page-ordenes'));
    if(page==='usuarios')window.dispatchEvent(new Event('arcuva-page-usuarios'));
    // Cada sección comienza desde arriba, independientemente de la posición anterior.
    // Se ejecuta después de actualizar la vista para evitar conservar el scroll previo.
    const resetPageScroll=()=>{
      window.scrollTo({top:0,left:0,behavior:'instant'});
      if(document.scrollingElement)document.scrollingElement.scrollTop=0;
      const main=document.querySelector('#appView .main');
      if(main)main.scrollTop=0;
    };
    resetPageScroll();
    requestAnimationFrame(resetPageScroll);
  }
  async function verifyUser(authUser){
    const {data,error:err}=await db.from('usuarios').select('id,nombre,email,rol,activo,empresa_id,es_superadmin').eq('id',authUser.id).single();
    if(err||!data||!data.activo)throw Error('Usuario sin perfil activo.');
    if(data.empresa_id!==COMPANY_ID&&data.es_superadmin!==true)throw Error('Este usuario pertenece a otra empresa. Ingresá desde el portal correspondiente.');
    return data;
  }
  async function enter(authUser){
    const user=await verifyUser(authUser);
    const {data:company,error:err}=await db.from('empresas').select('id,slug,nombre_fantasia,logo_url,color_primario,color_secundario,activo').eq('id',COMPANY_ID).single();
    if(err||!company||company.slug!=='arcuva'||company.activo!==true)throw Error('El portal de Arcuva no está disponible.');
    if(company.logo_url&&/^https:\/\//i.test(company.logo_url))applyBrand(company.logo_url);
    for(const [field,cssName] of [['color_primario','--navy'],['color_secundario','--lime']]){
      if(/^#[0-9a-f]{6}$/i.test(company[field]||''))document.documentElement.style.setProperty(cssName,company[field]);
    }
    profile=user;showApp();await loadData();
  }
  async function logout(){++epoch;await db.auth.signOut();showLogin();}
  function renderTable(columns,rows){
    return '<div class="scroll"><table><thead><tr>'+columns.map(c=>'<th>'+escapeHtml(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
  }
  async function loadData(){
    if(!profile)return;
    const current=++epoch;
    const {data:screens,error:err}=await db.from('pantallas')
      .select('id,nombre,ubicacion,ancho,alto,empresa_id,activo,orden_visual')
      .eq('empresa_id',COMPANY_ID).eq('activo',true).order('orden_visual',{ascending:true,nullsFirst:false}).order('nombre');
    if(current!==epoch||!profile)return;
    if(err){for(const id of ['dashScreenList','screenTable','campaignTable','clientTable','reportTable']) { const el=$(id); if(el) el.innerHTML=empty('No se pudieron leer las pantallas: '+err.message); } return;}
    const allowedScreens=(screens||[]).filter(p=>p.empresa_id===COMPANY_ID&&p.activo===true);
    let campaigns=[];
    if(allowedScreens.length){
      const ids=allowedScreens.map(p=>p.id);
      const {data:links,error:linkErr}=await db.from('campanias_pantallas').select('campania_id,pantalla_id').in('pantalla_id',ids);
      if(linkErr)console.warn('Vínculos de campañas:',linkErr.message);
      else{
        const scope=(links||[]).filter(l=>ids.includes(l.pantalla_id));
        const campaignIds=[...new Set(scope.map(l=>l.campania_id))];
        if(campaignIds.length){
          const {data:rows,error:campErr}=await db.from('vista_campanias')
            .select('id,campania,cliente,cliente_id,tipo_contenido,duracion_seg,archivo_url,fecha_desde,fecha_hasta,estado,porcentaje,pausada')
            .in('id',campaignIds).order('fecha_desde',{ascending:false});
          if(campErr)console.warn('Campañas:',campErr.message);
          else{
            // La vista_campanias no incluye eliminada. Recuperar este dato
            // desde campanias bajo RLS, sin cambiar la vista del sistema base.
            const {data:flags,error:flagsErr}=await db.from('campanias')
              .select('id,eliminada').in('id',campaignIds);
            if(flagsErr){
              console.error('No se pudo verificar el estado de eliminación de campañas:',flagsErr);
              // Evita divulgar campañas sin poder comprobar su estado.
              for(const id of ['campaignTable','rptBody']) { const el=$(id); if(el) el.textContent='No se pudo verificar el estado de las campañas. Volvé a intentar.'; }
              return;
            }
            if(current!==epoch||!profile)return;
            const deletedMap=new Map((flags||[]).map(x=>[x.id,x.eliminada===true]));
            const allowedIds=new Set(campaignIds);
            campaigns=(rows||[])
              .filter(c=>allowedIds.has(c.id)&&deletedMap.has(c.id))
              .map(c=>({...c,eliminada:deletedMap.get(c.id),pantallaIds:scope.filter(l=>l.campania_id===c.id).map(l=>l.pantalla_id).filter(id=>ids.includes(id)),pantallas:scope.filter(l=>l.campania_id===c.id).map(l=>allowedScreens.find(p=>p.id===l.pantalla_id)?.nombre).filter(Boolean)}));
          }
        }
      }
    }
    if(current!==epoch||!profile)return;
    const clients=[...new Set(campaigns.map(c=>c.cliente).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
    // Estado de conexión: no confundir pantalla habilitada con reproductor conectado.
    // La columna es conservadora: sin reproductor vinculado = sin monitoreo.
    let playerRows=[],playerQueryFailed=false;
    if(allowedScreens.length){
      const {data:rows,error:playerError}=await db.from('players')
        .select('pantalla_id,tipo,estado,ultima_conexion,actualizado_en,vnnox_online_status,vnnox_player_id,version_player,vnnox_version,proveedor')
        .in('pantalla_id',allowedScreens.map(p=>p.id));
      if(current!==epoch||!profile)return;
      if(playerError){
        playerQueryFailed=true;
        console.warn('Estado de conexión de reproductores:',playerError.message);
      }else playerRows=rows||[];
    }
    model={screens:allowedScreens,campaigns,clients,playerRows,playerQueryFailed};
    modelLoaded=true;
    render();window.dispatchEvent(new Event('arcuva-data-loaded'));

    if(window.ArcuvaAdminRefresh)await window.ArcuvaAdminRefresh();
    // Se consulta el estado real en VNNOX sin alterar la publicación del Taurus.
    void refreshTaurusStatus();
  }
  async function refreshTaurusStatus(){
    if(!profile||taurusSyncBusy||Date.now()-lastTaurusSyncAt<110000)return;
    const relevant=(model.playerRows||[]).some(x=>x.tipo==='novastar_taurus'&&x.vnnox_player_id);
    if(!relevant)return;
    taurusSyncBusy=true;
    lastTaurusSyncAt=Date.now();
    const sessionEpoch=epoch;
    try{
      const {data,error}=await db.functions.invoke('vnnox-connectivity',{body:{}});
      if(error||!data?.ok)throw Error(data?.error||error?.message||'Consulta VNNOX fallida.');
      if(!profile||sessionEpoch!==epoch)return;
      const updates=new Map((data.players||[]).filter(x=>x.verified).map(x=>[x.pantalla_id,x]));
      if(!updates.size)return;
      model.playerRows=(model.playerRows||[]).map(x=>{
        if(x.tipo!=='novastar_taurus')return x;
        const received=updates.get(x.pantalla_id);
        if(!received)return x;
        return {...x,estado:received.estado,vnnox_online_status:received.estado==='online'?1:0,
          ultima_conexion:received.estado==='online'?received.checkedAt:x.ultima_conexion,
          actualizado_en:received.checkedAt,vnnox_needs_link:received.needsLink===true};
      });
      renderScreens();
      window.dispatchEvent(new Event('arcuva-data-loaded'));
    }catch(err){
      // Ante fallas de consulta no se inventa un estado offline.
      console.warn('No se pudo actualizar el estado de los Taurus con VNNOX:',err.message||err);
    }finally{
      taurusSyncBusy=false;
    }
  }
  function screenConnection(p){
    if(model.playerQueryFailed)return {label:'Sin información',cls:'nw-connection-unknown',detail:'No se pudo consultar el estado del reproductor.'};
    const linked=(model.playerRows||[]).filter(x=>x.pantalla_id===p.id);
    if(!linked.length)return {label:'Sin monitoreo',cls:'nw-connection-unknown',detail:'Esta pantalla todavía no tiene un reproductor vinculado.'};
    const now=Date.now();
    const taurus=linked.find(x=>x.tipo==='novastar_taurus');
    if(taurus){
      if(!taurus.vnnox_player_id)return {label:'Sin configurar',cls:'nw-connection-unknown',detail:'Falta vincular el identificador del Taurus en VNNOX.'};
      const checked=Date.parse(taurus.actualizado_en||'');
      const fresh=Number.isFinite(checked)&&checked<=now&&now-checked<=5*60*1000;
      if(!fresh)return {label:'Sin información',cls:'nw-connection-unknown',detail:'El estado de VNNOX no tiene una verificación reciente. Se intentará actualizar automáticamente.'};
      if(taurus.vnnox_online_status===1)return {label:'En línea',cls:'nw-connection-online',detail:'VNNOX confirmó el Taurus en línea. Verificado: '+new Date(checked).toLocaleString('es-AR')+(taurus.vnnox_needs_link?' · IMPORTANTE: el ID VNNOX guardado no coincide con el Player ID interno. Verificalo antes de publicar.':'')};
      if(taurus.vnnox_online_status===0)return {label:'Fuera de línea',cls:'nw-connection-offline',detail:'VNNOX confirmó el Taurus fuera de línea. Verificado: '+new Date(checked).toLocaleString('es-AR')};
      return {label:'Sin información',cls:'nw-connection-unknown',detail:'No se pudo interpretar la respuesta de VNNOX.'};
    }
    const fresh=linked.some(x=>{
      const last=Date.parse(x.ultima_conexion||'');
      return Number.isFinite(last)&&last<=now&&now-last<=10*60*1000&&String(x.estado||'').toLowerCase()==='online';
    });
    if(fresh)return {label:'En línea',cls:'nw-connection-online',detail:'Reproductor con comunicación registrada en los últimos 10 minutos.'};
    const last=linked.map(x=>Date.parse(x.ultima_conexion||'')).filter(Number.isFinite).sort((a,b)=>b-a)[0];
    return {label:'Fuera de línea',cls:'nw-connection-offline',detail:last?'Última comunicación registrada: '+new Date(last).toLocaleString('es-AR')+'.':'No hay comunicaciones registradas del reproductor.'};
  }
  function renderScreens(){
    const orderBtn=$('arcuvaScreenOrderBtn');
    if(orderBtn){
      const allowed=profile?.es_superadmin===true||(profile?.empresa_id===COMPANY_ID&&profile?.rol==='administrador');
      orderBtn.classList.toggle('hidden',!allowed||!model.screens.length);
      orderBtn.onclick=()=>{
        if(!allowed)return;
        if(!window.NextWorkScreenOrder){alert('No se pudo cargar el editor de orden. Actualizá la página.');return;}
        window.NextWorkScreenOrder.open({db,groups:[{id:COMPANY_ID,label:'Arcuva',screens:model.screens}],reload:loadData});
      };
    }
    const superadmin=profile?.es_superadmin===true;
    const screenRows=model.screens||[];
    const players=model.playerRows||[];
    const byScreen=new Map(players.map(player=>[player.pantalla_id,player]));
    const screens=screenRows.map(p=>({screen:p,player:byScreen.get(p.id)||null,connection:screenConnection(p)}));
    const onlineCount=screens.filter(row=>row.connection.cls==='nw-connection-online').length;
    const stats=$('screenInventorySummary');
    if(stats)stats.textContent=screenRows.length+' '+(screenRows.length===1?'pantalla':'pantallas')+' · '+onlineCount+' en línea';
    const root=$('screenTable');
    if(!root)return;
    const header='<div class="ar-screen-group"><span class="ar-screen-group-dot" aria-hidden="true"></span><span>ARCUVA</span></div>';
    const table='<div class="ar-screen-scroll"><table class="ar-screen-table'+(superadmin?'':' ar-screen-table-readonly')+'"><thead><tr>'+ 
      '<th>Pantalla</th><th>Estado</th><th>Reproductor</th><th>Resolución</th><th>Última conexión</th><th>Acciones</th>'+
      '</tr></thead><tbody>'+screens.map(({screen:p,player,connection:c})=>{
        const taurus=player?.tipo==='novastar_taurus';
        const type=taurus?'NovaStar Taurus':player?.tipo==='windows'?'Windows Player':player?.tipo==='raspberry'?'Raspberry Pi':player?.tipo?'Reproductor':'Player';
        const provider=taurus?'VNNOX':player?.tipo?'Nextwork Player':'Sin vincular';
        const version=player?.vnnox_version||player?.version_player||'Sin versión';
        const validTime=Date.parse(player?.ultima_conexion||'');
        const last=Number.isFinite(validTime)?new Date(validTime).toLocaleString('es-AR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'Sin registro';
        const monitor='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M9 21h6M12 18v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
        const diagnosis=superadmin&&taurus?'<button type="button" class="secondary small-btn" data-diagnose-taurus="'+escapeHtml(p.id)+'">Diagnóstico</button>':'';
        const edit=superadmin?'<button type="button" class="secondary small-btn" data-edit-screen="'+escapeHtml(p.id)+'">Editar</button>':'';
         const detail='<button type="button" class="secondary small-btn" data-screen-detail="'+escapeHtml(p.id)+'">Detalle</button>';
        return '<tr>'+
          '<td><div class="ar-screen-name-cell"><span class="ar-screen-icon">'+monitor+'</span><span><strong>'+escapeHtml(p.nombre)+'</strong><small>'+escapeHtml(p.ubicacion||'Sin ubicación')+'</small></span></div></td>'+
          '<td><span class="nw-connection-status '+escapeHtml(c.cls)+'" title="'+escapeHtml(c.detail)+'">'+escapeHtml(c.label)+'</span></td>'+
          '<td><strong class="ar-screen-player">'+escapeHtml(type)+'</strong><span class="ar-screen-muted">'+escapeHtml(provider)+' · '+escapeHtml(version)+'</span></td>'+
          '<td class="ar-screen-res"><strong>'+escapeHtml(p.ancho)+' × '+escapeHtml(p.alto)+' px</strong></td>'+
          '<td class="ar-screen-last" title="Última comunicación registrada por NextWork; no equivale a una verificación visual.">'+escapeHtml(last)+'</td>'+
          '<td><div class="ar-screen-actions">'+detail+diagnosis+edit+'</div></td>'+
          '</tr>';
      }).join('')+'</tbody></table></div>';
    root.innerHTML=screenRows.length?header+table:header+empty('Todavía no hay pantallas registradas a nombre de Arcuva.');
    root.querySelectorAll('[data-screen-detail]').forEach(btn=>btn.addEventListener('click',()=>openScreenDetail(btn.dataset.screenDetail)));
     if(superadmin)root.querySelectorAll('[data-edit-screen]').forEach(btn=>
      btn.addEventListener('click',()=>window.ArcuvaScreenManage?.edit(btn.dataset.editScreen)));
    if(superadmin)root.querySelectorAll('[data-diagnose-taurus]').forEach(btn=>
      btn.addEventListener('click',()=>window.ArcuvaTaurusDiagnostic?.open(btn.dataset.diagnoseTaurus)));
  }
  // Consulta de pantallas para Arcuva: sin controles de modificacion ni operaciones UPDATE.
  async function openScreenDetail(id){
    const screen=model.screens.find(p=>p.id===id&&p.empresa_id===COMPANY_ID);
    if(!profile||!screen)return;
    document.getElementById('arcuvaScreenDetailModal')?.remove();
    const wrap=document.createElement('div');
    wrap.id='arcuvaScreenDetailModal';
    wrap.className='admin-backdrop';
    wrap.style.cssText='position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.7)';
    const dialog=document.createElement('section');
    dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-modal','true');
    dialog.setAttribute('aria-label','Detalle de pantalla');
    dialog.style.cssText='width:min(780px,100%);max-height:90vh;overflow:auto;background:#172235;color:#fff;border:1px solid #536176;border-radius:16px;padding:22px;box-shadow:0 16px 50px #0008';
    const close=()=>wrap.remove();
    const val=(v)=>v===null||v===undefined||v===''?'—':String(v);
    const cell=(label,value)=>'<div style="padding:12px;background:#243248;border-radius:9px;min-width:0"><div style="font-size:12px;color:#b5c7e1;margin-bottom:5px">'+escapeHtml(label)+'</div><div style="font-size:14px;overflow-wrap:anywhere">'+escapeHtml(val(value))+'</div></div>';
    const grid=(items)=>'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:12px 0 20px">'+items.map(x=>cell(...x)).join('')+'</div>';
    dialog.innerHTML='<div style="display:flex;justify-content:space-between;align-items:start;gap:12px"><div><h2 style="margin:0 0 6px">Detalle de pantalla</h2><p style="margin:0;color:#b5c7e1">Consulta de solo lectura · Arcuva</p></div><button type="button" class="secondary" data-close-detail>Cerrar</button></div><div id="arcuvaScreenDetailBody" style="margin-top:18px">Consultando datos…</div>';
    wrap.appendChild(dialog);document.body.appendChild(wrap);
    dialog.querySelector('[data-close-detail]').addEventListener('click',close);
    wrap.addEventListener('click',e=>{if(e.target===wrap)close();});
    const body=dialog.querySelector('#arcuvaScreenDetailBody');
    // Releer desde la base para mostrar todos los valores vigentes del formulario.
    const [sr,pr]=await Promise.all([
      db.from('pantallas').select('id,nombre,ubicacion,ancho,alto,hora_inicio,hora_fin,activo,empresa_id').eq('id',id).eq('empresa_id',COMPANY_ID).maybeSingle(),
      db.from('players').select('tipo,proveedor,estado,vnnox_player_id,vnnox_sn,version_player,vnnox_version,ultima_conexion,actualizado_en,vnnox_online_status').eq('pantalla_id',id).maybeSingle()
    ]);
    if(!wrap.isConnected)return;
    if(sr.error||!sr.data){body.textContent='No se pudieron consultar los datos de la pantalla: '+(sr.error?.message||'Pantalla no disponible.');return;}
    const p=sr.data,q=pr.data||{},connection=screenConnection(screen);
    const stamp=(v)=>{const d=Date.parse(v||'');return Number.isFinite(d)?new Date(d).toLocaleString('es-AR'):'Sin registro';};
    const info=[['Nombre',p.nombre],['Ubicación',p.ubicacion],['Ancho (px)',p.ancho],['Alto (px)',p.alto],['Resolución',p.ancho+' × '+p.alto+' px'],['Hora de encendido',p.hora_inicio],['Hora de apagado',p.hora_fin],['Pantalla activa',p.activo?'Sí':'No'],['ID de pantalla',p.id]];
    const player=[['Tipo de reproductor',q.tipo||'Sin vincular'],['Proveedor',q.proveedor],['Estado de conexión',connection.label],['Detalle del estado',connection.detail],['Estado registrado',q.estado],['Versión de NextWork',q.version_player],['Versión VNNOX',q.vnnox_version],['ID del reproductor VNNOX',q.vnnox_player_id],['Número de serie Taurus (SN)',q.vnnox_sn],['Estado VNNOX',q.vnnox_online_status===1?'En línea':q.vnnox_online_status===0?'Fuera de línea':'Sin información'],['Última conexión',stamp(q.ultima_conexion)],['Última actualización',stamp(q.actualizado_en)]];
    body.innerHTML='<h3>Datos de la pantalla</h3>'+grid(info)+'<h3>Reproductor y monitoreo</h3>'+(pr.error?'<p>No se pudieron consultar algunos datos del reproductor: '+escapeHtml(pr.error.message)+'</p>':'')+grid(player);
  }
  function render(){
    renderScreens();
    renderCampaigns();
    $('clientTable').innerHTML=model.clients.length
      ?renderTable(['Cliente','Campañas visibles'],model.clients.map(name=>'<tr><td>'+escapeHtml(name)+'</td><td>'+model.campaigns.filter(c=>c.cliente===name).length+'</td></tr>'))
      :empty('No hay clientes vinculados a campañas visibles de Arcuva.');
    $('reportTable').innerHTML=model.campaigns.length
      ?renderTable(['Cliente','Campaña','Vigencia','Pantallas','% Salidas'],model.campaigns.map(c=>'<tr><td>'+escapeHtml(c.cliente)+'</td><td>'+escapeHtml(c.campania)+'</td><td>'+dates(c.fecha_desde)+' – '+dates(c.fecha_hasta)+'</td><td>'+escapeHtml(c.pantallas.join(', '))+'</td><td>'+escapeHtml(c.porcentaje)+'%</td></tr>'))
      :empty('No hay campañas autorizadas para generar reportes.');
  }
  function renderCampaigns(){
    const search=($('campaignSearch').value||'').toLocaleLowerCase('es').trim();
    const campaigns=model.campaigns.filter(c=>(String(c.campania||'')+' '+String(c.cliente||'')).toLocaleLowerCase('es').includes(search));
    $('campaignTable').innerHTML=campaigns.length
      ?renderTable(['Campaña','Cliente','Vigencia','Pantallas','Participación'],campaigns.map(c=>'<tr><td><strong>'+escapeHtml(c.campania)+'</strong><span class="tiny">'+escapeHtml(c.estado||'')+'</span></td><td>'+escapeHtml(c.cliente)+'</td><td>'+dates(c.fecha_desde)+' – '+dates(c.fecha_hasta)+'</td><td>'+escapeHtml(c.pantallas.join(', '))+'</td><td>'+escapeHtml(c.porcentaje)+'%</td></tr>'))
      :empty(search?'No hay campañas que coincidan con la búsqueda.':'No hay campañas visibles de Arcuva.');
  }
  // Los datos de conexión caducan; refrescar sin volver a abrir la página.
  setInterval(()=>{
    if(profile && !$('page-pantallas')?.classList.contains('hidden'))loadData();
  },60_000);
  // API interna del portal de pruebas. Sin service-role y sin saltear políticas RLS.
  window.ArcuvaPortalBase=Object.freeze({db,getProfile:()=>profile,getModel:()=>model,reload:loadData,screenConnection,escapeHtml,empty,dates});
  $('loginForm').addEventListener('submit',async e=>{
    e.preventDefault();$('loginError').classList.add('hidden');$('loginBtn').disabled=true;$('loginBtn').textContent='Verificando…';
    try{
      const {data,error:err}=await db.auth.signInWithPassword({email:$('loginEmail').value.trim(),password:$('loginPassword').value});
      if(err||!data?.user)throw Error(err?.message||'No se pudo iniciar sesión.');
      await enter(data.user);
    }catch(err){await logout();error(err.message||'No se pudo iniciar sesión.');}
    finally{$('loginBtn').disabled=false;$('loginBtn').textContent='Ingresar';}
  });
  $('logoutBtn').addEventListener('click',logout);
  $('refreshBtn').addEventListener('click',loadData);
  $('campaignSearch').addEventListener('input',renderCampaigns);
  $('printBtn').addEventListener('click',()=>{if(model.campaigns.length)window.print();else alert('No hay campañas visibles para imprimir.');});
  document.querySelectorAll('.nav[data-page]').forEach(n=>n.addEventListener('click',()=>showPage(n.dataset.page)));
  (async()=>{try{
    const {data:{user},error:err}=await db.auth.getUser();
    if(err||!user){showLogin();return;}
    await enter(user);
  }catch(err){await logout();error(err.message||'No se pudo recuperar la sesión.');}})();
})();