import test from "node:test";
import assert from "node:assert/strict";
import {normalizeFiscalCondition,getIssuerMode,suggestInvoice} from "./perfil-fiscal.mjs";
const common={operation:"ordinary-domestic", confirmedVoucherCodes:[1,6,11]};
const pick=(issuerCondition,receiverCondition,overrides={})=>suggestInvoice({...common,issuerCondition,receiverCondition,...overrides});
for(const [issuer,receiver,expected] of [
 ["Monotributista","Responsable Inscripto","C"],
 ["Monotributista","Monotributista","C"],
 ["Monotributista","IVA exento","C"],
 ["Monotributista","Consumidor final","C"],
 ["IVA exento","Responsable Inscripto","C"],
 ["IVA exento","Consumidor final","C"],
 ["Responsable Inscripto","Responsable Inscripto","A"],
 ["Responsable Inscripto","Monotributista","A"],
 ["Responsable Inscripto","IVA exento","B"],
 ["Responsable Inscripto","Consumidor final","B"]
]) test(issuer+" → "+receiver,()=>{
 const p=pick(issuer,receiver);assert.equal(p.document.letter,expected);
 assert.equal(p.status,"candidate-for-server-validation");assert.equal(p.canIssue,false);
 assert.equal(p.document.code,({A:1,B:6,C:11})[expected]);
});
test("profile normalization and UI switches",()=>{
 assert.equal(normalizeFiscalCondition("  IVA RESPONSABLE INSCRIPTO  "),"responsable-inscripto");
 assert.equal(normalizeFiscalCondition("Responsable Monotributo"),"monotributista");
 assert.deepEqual(getIssuerMode("Responsable Inscripto").availableClasses,["A","B"]);
 assert.equal(getIssuerMode("Responsable Inscripto").showVatColumns,true);
 assert.equal(getIssuerMode("Monotributista").showVatColumns,false);
 assert.equal(getIssuerMode("IVA exento").showVatColumns,false);
});
test("A monotributo legend; B transparency",()=>{
 assert.equal(pick("Responsable Inscripto","Monotributista").document.monotributoLegend,true);
 assert.equal(pick("Responsable Inscripto","Responsable Inscripto").document.monotributoLegend,false);
 assert.equal(pick("Responsable Inscripto","Consumidor final").document.taxSummary,"contained-vat");
});
test("unknown or missing profile blocks",()=>{
 for(const condition of [undefined,"","otro","Consumidor final"])
 assert.equal(pick(condition,"Consumidor final").status,"unsupported-issuer");
 assert.equal(pick("Responsable Inscripto",null).document,null);
 assert.equal(pick("Monotributista","otro").status,"receiver-not-confirmed");
});
test("special regimes or missing operation do not fall back to A/B/C",()=>{
 for(const operation of [undefined,"export","credit-note","FCE"])
 assert.equal(pick("Responsable Inscripto","Responsable Inscripto",{operation}).status,"unsupported-operation");
});
test("does not infer A permission from globally listed or alternative codes",()=>{
 assert.equal(pick("Responsable Inscripto","Responsable Inscripto",{confirmedVoucherCodes:undefined}).status,"authorization-not-confirmed");
 assert.equal(pick("Responsable Inscripto","Responsable Inscripto",{confirmedVoucherCodes:["1"]}).status,"authorization-not-confirmed");
 for(const confirmedVoucherCodes of [[],[6],[51]])
 assert.equal(pick("Responsable Inscripto","Responsable Inscripto",{confirmedVoucherCodes}).status,"voucher-not-confirmed");
 assert.equal(pick("Responsable Inscripto","Responsable Inscripto").canIssue,false);
});
