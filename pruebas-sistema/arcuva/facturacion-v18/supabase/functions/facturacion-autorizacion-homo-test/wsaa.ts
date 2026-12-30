// Reuses V15 WSAA ticket cache and signing; secret values are read at runtime only.
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
// @deno-types="npm:@types/node-forge@1.3.14"
import forge from "npm:node-forge@1.6.0";
const WSAA_HOMO = "https://wsaahomo.afip.gov.ar/ws/services/LoginCms";
const ESC = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c] || c));
const XMLTEXT = (xml: string, name: string) => {
  const match = xml.match(new RegExp("<(?:[\\w-]+:)?" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?" + name + "\\s*>", "i"));
  return match?.[1]?.trim() || "";
};
function decodeXml(s: string): string {
  const cdata = s.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
  if (cdata) return cdata[1];
  return s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
}
// WSAA exige reutilizar los tickets válidos. El cache en memoria NO basta entre instancias Edge.
type TaTicket={ok:boolean;token?:string;sign?:string;expira?:string;codigo?:string;mensaje?:string};
const CACHE_ID = `nextwork-homo-${Deno.env.get("ARCA_HOMO_CUIT") ?? ""}-wsfe`;
let wsaaPending:Promise<TaTicket>|null=null;
export function vaultClient(){
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!serviceKey)throw new Error("El backend no dispone de credenciales para guardar tickets cifrados.");
 return createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
}
function b64(bytes:Uint8Array):string{
 let out="";for(let i=0;i<bytes.length;i++)out+=String.fromCharCode(bytes[i]);return btoa(out);
}
function unb64(s:string){
 return Uint8Array.from(atob(s),c=>c.charCodeAt(0));
}
async function cipherKey(privateKeyPem:string){
 const encoded=new TextEncoder().encode(privateKeyPem);
 const digest=await crypto.subtle.digest("SHA-256",encoded);
 return crypto.subtle.importKey("raw",digest,{name:"AES-GCM"},false,["encrypt","decrypt"]);
}
async function readTicket(keyPem:string):Promise<TaTicket|null>{
 const db=vaultClient();
 const {data,error}=await db.from("arca_homo_tickets_cache").select("iv,ciphertext,expires_at,retry_after").eq("cache_id",CACHE_ID).maybeSingle();
 if(error)throw new Error("No se pudo leer el ticket de acceso protegido.");
 if(!data)return null;
 if(data.retry_after && Date.parse(data.retry_after)>Date.now())return {ok:false,codigo:"coe.alreadyAuthenticated",mensaje:"ARCA tiene un ticket vigente generado antes de configurar el almacenamiento cifrado. El sistema no volverá a solicitarlo hasta "+data.retry_after,expira:data.retry_after};
 if(Date.parse(data.expires_at)<=Date.now())return null;
 try {
   const k=await cipherKey(keyPem);
   const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(data.iv)},k,unb64(data.ciphertext));
   const entry=JSON.parse(new TextDecoder().decode(plain));
   if(typeof entry.token!=="string"||typeof entry.sign!=="string"||!entry.expira||Date.parse(entry.expira)<=Date.now())return null;
   return {ok:true,token:entry.token,sign:entry.sign,expira:entry.expira};
 }catch{throw new Error("No se pudo descifrar el ticket almacenado; verificar que la clave no haya cambiado.");}
}
async function saveTicket(keyPem:string,t:TaTicket){
 if(!t.ok||!t.token||!t.sign||!t.expira)throw new Error("El ticket recibido está incompleto.");
 const k=await cipherKey(keyPem);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=new TextEncoder().encode(JSON.stringify({token:t.token,sign:t.sign,expira:t.expira}));
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},k,bytes);
 const db=vaultClient();
 const {error}=await db.from("arca_homo_tickets_cache").upsert({
   cache_id:CACHE_ID,iv:b64(iv),ciphertext:b64(new Uint8Array(cipher)),expires_at:t.expira,retry_after:null,updated_at:new Date().toISOString()
 },{onConflict:"cache_id"});
 if(error)throw new Error("ARCA otorgó un ticket, pero no pudo guardarse cifrado. No solicitar otro por ahora.");
}
export async function reusableTicket(certPem:string,keyPem:string):Promise<TaTicket>{
 const existing=await readTicket(keyPem);
 if(existing)return existing;
 if(!wsaaPending){
   wsaaPending=(async()=>{
     const secondCheck=await readTicket(keyPem);
     if(secondCheck)return secondCheck;
     const granted=await wsaaTest(certPem,keyPem,true);
     if(granted.ok)await saveTicket(keyPem,granted);
     else if(String(granted.codigo||"").includes("alreadyAuthenticated")){
        // Never overwrite a concurrently granted valid ticket with a negative cache marker.
        for(let attempt=0;attempt<3;attempt++){
          await new Promise(resolve=>setTimeout(resolve,750));
          const shared=await readTicket(keyPem);
          if(shared?.ok)return shared;
        }
        granted.mensaje="Existe un ticket vigente; no se confirmó su disponibilidad en el cache compartido.";
      }
      return granted;
   })().finally(()=>{wsaaPending=null;});
 }
 return await wsaaPending;
}
async function wsaaTest(certPem: string, privateKeyPem: string, internalTicket = false) {
  const cert = forge.pki.certificateFromPem(certPem);
  const privateKey = forge.pki.privateKeyFromPem(privateKeyPem) as forge.pki.rsa.PrivateKey;
  if (!cert?.publicKey || !privateKey?.n || String((cert.publicKey as forge.pki.rsa.PublicKey).n) !== String(privateKey.n)) {
    throw new Error("El certificado y la clave privada no corresponden al mismo par.");
  }
  const notBefore = cert.validity.notBefore.getTime();
  const notAfter = cert.validity.notAfter.getTime();
  const now = Date.now();
  if (now < notBefore || now > notAfter) throw new Error("El certificado de homologación no está vigente.");
  const generationTime = new Date(now - 5 * 60_000).toISOString().replace(/\.\d{3}Z$/,"Z");
  const expirationTime = new Date(now + 10 * 60_000).toISOString().replace(/\.\d{3}Z$/,"Z");
  const uniqueId = Math.floor(now / 1000) + crypto.getRandomValues(new Uint16Array(1))[0];
  const tra = '<?xml version="1.0" encoding="UTF-8"?>' +
    '<loginTicketRequest version="1.0"><header><uniqueId>' + uniqueId + '</uniqueId>' +
    '<generationTime>' + generationTime + '</generationTime><expirationTime>' + expirationTime +
    '</expirationTime></header><service>wsfe</service></loginTicketRequest>';
  const pkcs7 = forge.pkcs7.createSignedData();
  pkcs7.content = forge.util.createBuffer(forge.util.encodeUtf8(tra));
  pkcs7.addCertificate(cert);
  pkcs7.addSigner({ key: privateKey, certificate: cert, digestAlgorithm: forge.pki.oids.sha256 });
  pkcs7.sign({ detached: false });
  const cms = forge.util.encode64(forge.asn1.toDer(pkcs7.toAsn1()).getBytes());
  const soap = '<?xml version="1.0" encoding="utf-8"?>' +
    '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" ' +
    'xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov">' +
    '<soapenv:Header/><soapenv:Body><wsaa:loginCms><wsaa:in0>' + ESC(cms) +
    '</wsaa:in0></wsaa:loginCms></soapenv:Body></soapenv:Envelope>';
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 18000);
  let result: Response;
  let content: string;
  try {
    result = await fetch(WSAA_HOMO, { method: "POST", headers: { "Content-Type": "text/xml; charset=utf-8", "SOAPAction": '\"\"' }, body: soap, signal: abort.signal, redirect: "error" });
    content = await result.text();
  } finally { clearTimeout(timeout); }
  if (content.length > 200_000) throw new Error("Respuesta inesperadamente grande de WSAA.");
  const faultCode = XMLTEXT(content, "faultcode");
  if (faultCode || !result.ok) {
    const code = faultCode.replace(/[^A-Za-z0-9_.:-]/g, "").slice(0,90) || "HTTP " + result.status;
    return { ok: false, ambiente: "homologacion", autenticacionWSAA: false, codigo: code,
      mensaje: "WSAA rechazó la autenticación. Verificar autorización wsfe, certificado y vigencia." };
  }
  const rawXml = XMLTEXT(content, "loginCmsReturn");
  if (!rawXml) return { ok: false, ambiente: "homologacion", autenticacionWSAA: false, mensaje: "WSAA no devolvió el ticket esperado." };
  const responseXml = decodeXml(rawXml);
  const token = XMLTEXT(responseXml, "token");
  const sign = XMLTEXT(responseXml, "sign");
  const expiresAt = XMLTEXT(responseXml, "expirationTime");
  if (!token || !sign || !expiresAt) return { ok: false, ambiente: "homologacion", autenticacionWSAA: false, mensaje: "El ticket recibido está incompleto." };
  // Credenciales solamente dentro de esta invocación; nunca se serializan al navegador.
  if (internalTicket) return { ok: true, token, sign, expira: expiresAt };
  return { ok: true, ambiente: "homologacion", autenticacionWSAA: true,
    expira: expiresAt, servicio: "wsfe", emisionHabilitada: false,
    mensaje: "ARCA entregó un ticket de acceso válido. Token y Sign permanecen privados en el backend." };
}

