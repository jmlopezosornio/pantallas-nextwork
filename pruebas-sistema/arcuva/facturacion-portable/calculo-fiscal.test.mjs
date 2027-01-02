import test from "node:test";
import assert from "node:assert/strict";
import {calculateInvoice} from "./calculo-fiscal.mjs";
const vatCatalog=[{id:3,bps:0},{id:4,bps:1050},{id:5,bps:2100},{id:6,bps:2700}];
const row=(unitPriceCents,vatId=5,extra={})=>({quantityMilli:1000,unitPriceCents,treatment:"taxed",vatId,...extra});
const calc=(items,overrides={})=>calculateInvoice({letter:"A",priceMode:"net",items,vatCatalog,...overrides});
const totals=(r,...expected)=>assert.deepEqual([r.netCents,r.vatCents,r.exemptCents,r.untaxedCents,r.otherTaxesCents,r.totalCents],expected);
test("net price 100000 + 21% IVA",()=>totals(calc([row(10000000)]),10000000,2100000,0,0,0,12100000));
test("final price 121000 included",()=>totals(calc([row(12100000)],{letter:"B",priceMode:"vat-included"}),10000000,2100000,0,0,0,12100000));
test("different rates, exempt, not taxable, zero-rated",()=>{
 const r=calc([row(10000),row(20000,4),row(10000,6),row(500,3),{quantityMilli:1000,unitPriceCents:300,treatment:"exempt"},{quantityMilli:1000,unitPriceCents:200,treatment:"untaxed"}]);
 totals(r,40500,6900,300,200,0,47900);
 assert.equal(r.vatGroups.length,4);assert.equal(r.vatGroups[0].id,3);
});
test("discount and fractional quantity",()=>{
 const r=calc([row(10000,5,{quantityMilli:2500,discountBps:1000})]);
 totals(r,22500,4725,0,0,0,27225);assert.equal(r.discountEnteredCents,2500);
});
test("discount on final price is not double-taxed",()=>totals(calc([row(12100,5,{discountBps:1000})],{priceMode:"vat-included"}),9000,1890,0,0,0,10890));
test("group-level rounding deterministic",()=>{
 const r=calc([row(1),row(1),row(1)]);assert.equal(r.vatCents,1);
 assert.deepEqual(r.lines.map(l=>l.vatCents),[1,0,0]);assert.equal(r.totalCents,4);
});
test("gross final reconciles and records rounding warning",()=>{
 const r=calc([row(3)],{priceMode:"vat-included"});
 assert.equal(r.totalCents,3);assert.equal(r.netCents+r.vatCents,3);
 assert.equal(r.warnings[0].code,"VAT_ROUNDING_REVIEW");assert.equal(r.canIssue,false);
});
test("C ordinary invoice uses subtotal without IVA",()=>{
 const r=calc([{quantityMilli:1000,unitPriceCents:3500000,treatment:"no-vat"}],{letter:"C"});
 totals(r,3500000,0,0,0,0,3500000);assert.equal(r.vatGroups.length,0);
});
test("zero-tax rounding does not silently imply rate zero",()=>{
 const r=calc([row(1)]);assert.equal(r.vatCents,0);assert.equal(r.warnings[0].code,"ZERO_VAT_POSITIVE_RATE_REVIEW");
 const r2=calc([row(10000),row(100,6,{discountBps:10000})]);assert.equal(r2.vatGroups.length,1);
});
test("other taxes explicit and not treated as approved",()=>{
 const r=calc([row(10000)],{otherTaxes:[{description:"Percepción (ejemplo)",amountCents:300}]});
 totals(r,10000,2100,0,0,300,12400);assert.equal(r.warnings[0].code,"OTHER_TAXES_REQUIRE_SERVER_VALIDATION");
});
test("reject unknown rate, wrong treatment and inappropriate VAT ID",()=>{
 assert.throws(()=>calc([row(100,99)]));
 assert.throws(()=>calc([row(100)],{letter:"C"}));
 assert.throws(()=>calc([row(100,5,{treatment:"exempt"})]));
 assert.throws(()=>calc([row(100,5,{treatment:"no-vat"})]));
});
test("reject invalid numbers, empty, zero, negative and unsupported profiles",()=>{
 for(const value of [-1,1.2,NaN,Infinity,Number.MAX_SAFE_INTEGER])assert.throws(()=>calc([row(value)]));
 for(const quantityMilli of [0,-1,1.5])assert.throws(()=>calc([row(100,5,{quantityMilli})]));
 assert.throws(()=>calc([row(100,5,{discountBps:10001})]));
 assert.throws(()=>calc([]));assert.throws(()=>calc([row(0)]));assert.throws(()=>calc([row(100)],{letter:"E"}));
 assert.throws(()=>calc([row(100)],{priceMode:undefined}));assert.throws(()=>calc([row(100)],{vatCatalog:[{id:5,bps:2100},{id:5,bps:2100}]}));
});
test("large values overflow safely",()=>assert.throws(()=>calc([row(999999999999999)])));
test("randomized deterministic reconciliation both price modes",()=>{
 for(const priceMode of ["net","vat-included"]){
  for(let i=1;i<=300;i++){
   const rows=[row(i*17+1,5,{quantityMilli:1375,discountBps:i%100}),row(i*37+11,5),row(i*21+1,4)];
   const r=calc(rows,{priceMode});
   assert.equal(r.lines.reduce((s,l)=>s+l.totalCents,0),r.totalCents);
   assert.equal(r.vatGroups.reduce((s,g)=>s+g.vatCents,0),r.vatCents);
   assert.equal(r.vatGroups.reduce((s,g)=>s+g.baseCents,0),r.netCents);
   if(priceMode==="vat-included")assert.equal(r.lines.reduce((s,l)=>s+l.enteredAmountCents,0),r.totalCents);
   assert.equal(r.canIssue,false);
  }
 }
});
