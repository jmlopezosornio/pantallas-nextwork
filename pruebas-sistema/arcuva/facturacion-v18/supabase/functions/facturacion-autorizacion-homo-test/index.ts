import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { reusableTicket, vaultClient } from "./wsaa.ts";
import { UUID, WSFE_HOMO, FINAL, configFrom, validateDraft, parseLast, assertCondition, tag, parseConsult, consultBody, submitReserved } from "./core.mjs";

const ORIGIN = "https://pantallas.nextwork.com.ar";
const TABLE = "arca_homo_v18_comprobantes";
const headers = {
 "Access-Control-Allow-Origin": ORIGIN,
 "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods": "POST, OPTIONS",
 "Content-Type": "application/json; charset=utf-8",
 "Cache-Control": "no-store",
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const fail = (error: string, status = 400) => response({ok:false,ambiente:"homologacion",emisionFiscal:false,error},status);
// Initial controlled publication: even a pre-existing enabled environment flag cannot emit.
const PUBLICACION_CONTROLADA: boolean = true;
const cfgNow = () => {
 const cfg = configFrom((key: string) => Deno.env.get(key));
 return {...cfg,enabled:!PUBLICACION_CONTROLADA&&cfg.enabled};
};
const select = "id,owner_id,ambiente,emisor,punto_venta,tipo,numero,estado,datos,respuesta,creado_en,actualizado_en";
const entities:Record<string,string>={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"};
const xmlEscape = (s:string) => s.replace(/[&<>"']/g,c=>entities[c]||c);
const NS = "http://ar.gov.afip.dif.FEV1/";
type Method = "FECompUltimoAutorizado" | "FEParamGetCondicionIvaReceptor" | "FECompConsultar" | "FECAESolicitar";
type Db = ReturnType<typeof vaultClient>;
type Cfg = ReturnType<typeof cfgNow>;
type Row = {id:string;owner_id:string;ambiente:string;emisor:string;punto_venta:number;tipo:number;numero:number;estado:string;datos:any;respuesta:any;creado_en:string;actualizado_en:string};

function safeRecord(row: Row|null) {
 if(!row)return null;
 return {id:row.id,estado:row.estado,numero:row.numero,ptoVta:row.punto_venta,total:row.datos.totalCents/100,
  fecha:row.datos.date,actualizado_en:row.actualizado_en,respuesta:row.respuesta};
}

async function readOwned(db:Db, id:string, uid:string):Promise<Row|null>{
 const {data,error}=await db.from(TABLE).select(select).eq("id",id).eq("owner_id",uid).maybeSingle();
 if(error)throw Error("LECTURA_NO_CONFIRMADA");
 return data as Row|null;
}
async function latestOwned(db:Db, uid:string):Promise<Row|null>{
 // Prefer unresolved over any historical result.
 const pending=await db.from(TABLE).select(select).eq("owner_id",uid).in("estado",["PENDIENTE","ERROR"]).order("creado_en",{ascending:false}).limit(1).maybeSingle();
 if(pending.error)throw Error("LECTURA_NO_CONFIRMADA");
 if(pending.data)return pending.data as Row;
 const last=await db.from(TABLE).select(select).eq("owner_id",uid).order("creado_en",{ascending:false}).limit(1).maybeSingle();
 if(last.error)throw Error("LECTURA_NO_CONFIRMADA");
 return last.data as Row|null;
}

async function getCall(cfg:Cfg){
 if(!cfg.configured)throw Error("AMBIENTE_NO_CONFIRMADO");
 const t=await reusableTicket(Deno.env.get("ARCA_HOMO_CERT_PEM")!,Deno.env.get("ARCA_HOMO_PRIVATE_KEY_PEM")!);
 if(!t.ok||!t.token||!t.sign)throw Error("WSAA_NO_CONFIRMADO");
 const auth="<Auth>"+tag("Token",xmlEscape(t.token))+tag("Sign",xmlEscape(t.sign))+tag("Cuit",cfg.emitter)+"</Auth>";
 return async(method:Method,extra:string)=>{
  if(!["FECompUltimoAutorizado","FEParamGetCondicionIvaReceptor","FECompConsultar","FECAESolicitar"].includes(method))throw Error("METODO_NO_PERMITIDO");
  // Recheck the flag immediately before the only operation that requests authorization.
  if(method==="FECAESolicitar"&&!cfgNow().enabled)throw Error("EMISION_DESACTIVADA");
  const current=cfgNow();
  if(!current.configured||current.emitter!==cfg.emitter||current.ptoVta!==cfg.ptoVta)throw Error("AMBIENTE_NO_CONFIRMADO");
  const envelope='<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><'+method+' xmlns="'+NS+'">'+auth+extra+'</'+method+'></soap:Body></soap:Envelope>';
  const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),18000);
  try{
   const res=await fetch(WSFE_HOMO,{method:"POST",headers:{"Content-Type":"text/xml; charset=utf-8",SOAPAction:'"'+NS+method+'"'},body:envelope,signal:ctl.signal,redirect:"error"});
   const x=await res.text();
   if(!res.ok||x.length>300000)throw Error("SOAP_NO_CONFIRMADO");
   return x;
  } finally {clearTimeout(timer);}
 };
}

async function writeResult(db:Db,row:Row,outcome:any):Promise<Row>{
 // compare-and-set: never overwrite definitive results or concurrent recovery.
 const {data,error}=await db.from(TABLE).update({estado:outcome.estado,respuesta:outcome})
  .eq("id",row.id).eq("owner_id",row.owner_id).eq("estado",row.estado).select(select).maybeSingle();
 if(!error&&data)return data as Row;
 const current=await readOwned(db,row.id,row.owner_id);
 if(current&&FINAL.has(current.estado))return current;
 throw Error("RESULTADO_NO_PERSISTIDO");
}

function sameSnapshot(a:any,b:any){
 // JSONB object key order is not guaranteed. Arrays retain their order.
 const stable=(v:any):string=>Array.isArray(v)?"["+v.map(stable).join(",")+"]":v!==null&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+stable(v[k])).join(",")+"}":(JSON.stringify(v)??"null");
 return stable(a)===stable(b);
}

Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin");
 if(origin&&origin!==ORIGIN)return fail("Origen no permitido.",403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return fail("Método no permitido.",405);
 try{
  const authorization=req.headers.get("authorization")||"";
  if(!/^Bearer\s+\S+$/.test(authorization))return fail("Sesión requerida.",401);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!anon)return fail("Configuración de autenticación incompleta.",503);
  const sb=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await sb.auth.getUser(authorization.slice(7));
  if(error||!data.user)return fail("Sesión inválida.",401);
  const uid=data.user.id;
  const db=vaultClient();
  // Authoritative membership read, not editable token metadata nor a browser flag.
  const member=await db.from("usuarios").select("id,activo,es_superadmin").eq("id",uid).maybeSingle();
  if(member.error||member.data?.activo!==true||member.data?.es_superadmin!==true)return fail("Solo superadministradores activos.",403);
  const raw=await req.text();if(raw.length>24000)return fail("Solicitud demasiado grande.",413);
  let body:any;try{body=JSON.parse(raw);}catch{return fail("JSON inválido.");}
  if(!body||typeof body!=="object"||Array.isArray(body))return fail("Solicitud inválida.");
  const cfg=cfgNow(),id=body.requestId;
  const result=(row:Row|null,extra:Record<string,unknown>={})=>response({ok:true,ambiente:"homologacion",emisionFiscal:false,emisionHabilitada:cfg.enabled,configuracionCompleta:cfg.configured,registro:safeRecord(row),...extra});
  if(body.action==="status"){
   if(id!==undefined&&(typeof id!=="string"||!UUID.test(id)))return fail("Identificador inválido.");
   return result(id?await readOwned(db,id,uid):await latestOwned(db,uid),{diagnostico:cfg.diagnostico});
  }
  if(PUBLICACION_CONTROLADA)return fail("Publicación controlada: emisión y recuperación desactivadas.",403);
  if(!UUID.test(typeof id==="string"?id:""))return fail("Identificador de operación requerido.");
  if(body.action==="recover"){
   const row=await readOwned(db,id,uid);
   if(!row)return fail("No se encontró la operación de esta sesión.",404);
   if(FINAL.has(row.estado))return result(row);
   if(!cfg.configured||row.emisor!==cfg.emitter||row.punto_venta!==cfg.ptoVta)return fail("Ambiente o emisor no coincide con la reserva.",409);
   try{
    const call=await getCall(cfg);
    const outcome=parseConsult(await call("FECompConsultar",consultBody(row.punto_venta,row.numero)),row.datos,cfg,row.numero);
    if(outcome.estado==="APROBADO")return result(await writeResult(db,row,outcome));
    // Never release a possibly in-flight request based on a negative lookup.
    return result(await readOwned(db,id,uid),{consulta:outcome});
   }catch{return result(await readOwned(db,id,uid),{consulta:{estado:"ERROR",motivo:"CONSULTA_INCIERTA; NO REENVIAR"}});}
  }
  if(body.action!=="emit")return fail("Acción no habilitada.");
  if(!cfg.enabled)return fail("Emisión variable de homologación desactivada.",403);
  if(body.confirmacion!=="EMITIR-FACTURA-C-HOMOLOGACION")return fail("Se requiere confirmación explícita de homologación.");
  let draft:any;
  try{draft=validateDraft(body.borrador,cfg);}catch(e){return fail(e instanceof Error?e.message:"Borrador inválido.");}
  const previous=await readOwned(db,id,uid);
  if(previous){
   if(previous.emisor!==cfg.emitter||previous.punto_venta!==cfg.ptoVta||!sameSnapshot(previous.datos,draft))return fail("El identificador pertenece a otros datos; consultar operación.",409);
   return result(previous);
  }
  const call=await getCall(cfg);
  assertCondition(await call("FEParamGetCondicionIvaReceptor",tag("ClaseCmp","C")),draft.condition);
  const last=parseLast(await call("FECompUltimoAutorizado",tag("PtoVta",cfg.ptoVta)+tag("CbteTipo",11)),cfg.ptoVta);
  const numero=last+1;
  // Atomic INSERT with primary key + unique conditional indexes; a previous SELECT never grants a reservation.
  const reservation=await db.from(TABLE).insert({id,owner_id:uid,ambiente:"homologacion",emisor:cfg.emitter,punto_venta:cfg.ptoVta,tipo:11,numero,estado:"PENDIENTE",datos:draft}).select(select).single();
  if(reservation.error){
   const existing=await readOwned(db,id,uid);
   if(existing&&sameSnapshot(existing.datos,draft)&&existing.emisor===cfg.emitter&&existing.punto_venta===cfg.ptoVta)return result(existing);
   return fail("No se obtuvo reserva exclusiva; consultar estado. No se solicitó CAE en esta invocación.",409);
  }
  const row=reservation.data as Row;
  // Only the invocation that successfully inserts can submit. All duplicates return the recorded state.
  const outcome=await submitReserved(row,cfg,call);
  try{return result(await writeResult(db,row,outcome));}
  catch{return fail("No se confirmó el guardado del resultado. Consultá o recuperá el mismo identificador; no reenvíes.",503);}
 }catch{
  // Do not log or return SOAP, credentials, full inputs, or internal exceptions.
  return fail("Operación no confirmada. Consultá el estado antes de intentar nuevamente.",503);
 }
});
