// V17.2.2-A/B — Ensayo aislado. No es código de emisión.
// Sin red, base de datos, secretos, datos personales ni comprobantes reales.
// Ejecutar: node simulacion-estados.cjs
async function run(){
 const results=[];
 function check(name,condition){results.push({name,ok:Boolean(condition)});}
 const draft={reference:"SIM-02",amountCents:15000000,version:1};
 const copy=x=>JSON.parse(JSON.stringify(x));
 const same=(a,b)=>a.reference===b.reference&&a.amountCents===b.amountCents&&a.version===b.version;
 function scenario(){
  let record=null,calls=0;
  return {
   get record(){return record&&copy(record);},get calls(){return calls;},
   async simulate(input,validated,answer){
    if(!same(input,validated)||!Number.isSafeInteger(input.amountCents)||input.amountCents<=0)return "invalid";
    if(record)return "duplicate";
    record={draft:copy(input),state:"pending"};calls++;
    try{
     const reply=await answer();
     record.state=reply==="SIMULATED_APPROVAL"?"approved_mock":reply==="SIMULATED_REJECTION"?"rejected_mock":"unknown";
    }catch{record.state="unknown";}
    return record.state;
   },
   recover(input,answer){
    if(!record||record.state!=="unknown"||!same(record.draft,input))return false;
    if(answer!=="SIMULATED_APPROVAL")return false;
    record.state="approved_mock";return true;
   }
  };
 }
 const approved=async()=>"SIMULATED_APPROVAL",rejected=async()=>"SIMULATED_REJECTION",timeout=async()=>{throw Error("SIMULATED_TIMEOUT");};
 let s=scenario();
 check("Autorizacion simulada",await s.simulate(draft,draft,approved)==="approved_mock");
 check("Duplicado posterior",await s.simulate(draft,draft,approved)==="duplicate"&&s.calls===1);
 check("No sobrescribir aprobado",!s.recover(draft,"SIMULATED_APPROVAL")&&s.record.state==="approved_mock");
 s=scenario();check("Rechazo simulado",await s.simulate(draft,draft,rejected)==="rejected_mock");
 check("No convertir rechazo en aprobacion",!s.recover(draft,"SIMULATED_APPROVAL")&&s.record.state==="rejected_mock");
 s=scenario();check("Perdida de respuesta",await s.simulate(draft,draft,timeout)==="unknown");
 check("No repetir solicitud incierta",await s.simulate(draft,draft,approved)==="duplicate"&&s.calls===1);
 check("No recuperar con otro importe",!s.recover({...draft,amountCents:1},"SIMULATED_APPROVAL")&&s.record.state==="unknown");
 check("No recuperar otra version",!s.recover({...draft,version:2},"SIMULATED_APPROVAL"));
 check("No recuperar respuesta incompleta",!s.recover(draft,"SIMULATED_EMPTY"));
 check("Recuperacion coincidente",s.recover(draft,"SIMULATED_APPROVAL")&&s.record.state==="approved_mock"&&s.calls===1);
 s=scenario();check("Respuesta no reconocida",await s.simulate(draft,draft,async()=>"SIMULATED_EMPTY")==="unknown");
 s=scenario();check("Borrador modificado tras validacion",await s.simulate({...draft,amountCents:1},draft,approved)==="invalid"&&s.calls===0);
 s=scenario();const invalid={...draft,amountCents:-1};check("Importe negativo",await s.simulate(invalid,invalid,approved)==="invalid"&&s.calls===0);
 s=scenario();let release;const wait=new Promise(resolve=>{release=resolve;});const first=s.simulate(draft,draft,()=>wait);
 check("Doble clic simultaneo",await s.simulate(draft,draft,approved)==="duplicate"&&s.calls===1);release("SIMULATED_APPROVAL");check("Un solo resultado concurrente",await first==="approved_mock"&&s.calls===1);
 return results;
}

run().then(results=>{for(const r of results)console.log((r.ok?"OK ":"ERROR ")+r.name);console.log(results.filter(r=>r.ok).length+"/"+results.length);if(results.some(r=>!r.ok))process.exitCode=1;});
