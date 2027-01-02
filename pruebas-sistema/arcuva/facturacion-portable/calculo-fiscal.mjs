// V23 portable calculation core. Ordinary domestic A/B/C drafts only.
// No tax applicability decisions, credentials, network, or authorization.
// Monetary inputs/outputs in integer cents; quantity in thousandths;
// percentage values in basis points (21% = 2100). Integer half-up rounding.
const MAX_CENTS = 999999999999999n; // WSFE 13 integer + 2 decimal digits.
const DEN = 10000n;
function int(value, name, min=0, max=Number(MAX_CENTS)) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new RangeError("Invalid "+name);
  return BigInt(value);
}
function cents(n) {
  if (n < 0n || n > MAX_CENTS) throw new RangeError("Monetary limit exceeded");
  return Number(n);
}
function round(n,d) { return (n + d/2n)/d; } // denominators > 0; nonnegative inputs.
function asCatalog(rates) {
  if (!Array.isArray(rates)) throw new TypeError("VAT catalog required");
  const map = new Map(), seen = new Set();
  for (const rate of rates) {
    const id = Number(int(rate?.id,"VAT ID",1,99999));
    const bps = int(rate?.bps,"VAT rate",0,10000);
    if (map.has(id) || seen.has(bps)) throw new Error("Duplicate VAT catalog entry");
    map.set(id,bps); seen.add(bps);
  }
  return map;
}
// Distribute exact rational shares by largest fractional remainder.
// Ties are stable by original row index; allocated sum equals grouped rounded amount.
function allocate(rows, numerator, denominator, target) {
  const pieces = rows.map((row,index)=>{
    const n = numerator(row);
    return { row,index,units:n/denominator,rem:n%denominator };
  });
  let remaining = target-pieces.reduce((s,p)=>s+p.units,0n);
  if (remaining < 0n || remaining > BigInt(pieces.length)) throw new Error("Invalid allocation");
  pieces.sort((a,b)=>a.rem===b.rem?a.index-b.index:(a.rem>b.rem?-1:1));
  for (const p of pieces) { if (remaining>0n) { p.units++;remaining--; } }
  return pieces.sort((a,b)=>a.index-b.index).map(p=>p.units);
}
export function calculateInvoice({ letter, priceMode, items, vatCatalog=[],
  otherTaxes=[] } = {}) {
  if (!["A","B","C"].includes(letter)) throw new Error("Unsupported invoice class");
  if (!["net","vat-included"].includes(priceMode)) throw new Error("Explicit price mode required");
  if (!Array.isArray(items) || items.length===0 || items.length>1000) throw new Error("Invalid items");
  if (!Array.isArray(otherTaxes) || otherTaxes.length>100) throw new Error("Invalid other taxes");
  const catalog = asCatalog(vatCatalog);
  if (letter==="C" && otherTaxes.length) throw new Error("C other taxes not supported yet");
  const groups=new Map();
  const work=items.map((item,index)=>{
    if (!item || typeof item!=="object") throw new Error("Invalid item");
    const qty=int(item.quantityMilli,"quantity",1),price=int(item.unitPriceCents,"price");
    const discount=int(item.discountBps??0,"discount",0,10000);
    const before=round(qty*price,1000n); cents(before);
    const discountAmount=round(before*discount,DEN), amount=before-discountAmount;
    const treatment=item.treatment;
    if (letter==="C" ? treatment!=="no-vat" : !["taxed","exempt","untaxed"].includes(treatment))
      throw new Error("Tax treatment incompatible with invoice class");
    const row={index,treatment,before,discountAmount,amount,net:amount,vat:0n,vatId:null};
    if(treatment==="taxed"){
      const vatId=Number(int(item.vatId,"VAT ID",1,99999));
      if(!catalog.has(vatId))throw new Error("VAT rate not approved in installation catalog");
      row.vatId=vatId;
      if(amount>0n){
        if(!groups.has(vatId))groups.set(vatId,[]);
        groups.get(vatId).push(row);
      }
    } else if(item.vatId!=null) throw new Error("VAT ID must be absent for this treatment");
    return row;
  });
  const vatGroups=[], warnings=[];
  for(const [id,rows] of [...groups].sort((a,b)=>a[0]-b[0])){
    const rate=catalog.get(id), sum=rows.reduce((s,r)=>s+r.amount,0n);
    let base,vat;
    if(priceMode==="net"){
      base=sum;vat=round(base*rate,DEN);
      const shares=allocate(rows,r=>r.amount*rate,DEN,vat);
      rows.forEach((r,i)=>{r.vat=shares[i];});
    } else {
      const divisor=DEN+rate; base=round(sum*DEN,divisor);vat=sum-base;
      const shares=allocate(rows,r=>r.amount*DEN,divisor,base);
      rows.forEach((r,i)=>{r.net=shares[i];r.vat=r.amount-r.net;});
    }
    const expected=round(base*rate,DEN),delta=vat-expected;
    if(delta!==0n)warnings.push({code:"VAT_ROUNDING_REVIEW",vatId:id,deltaCents:Number(delta)});
    vatGroups.push({id,rateBps:Number(rate),baseCents:cents(base),vatCents:cents(vat)});
  }
  let net=0n,exempt=0n,untaxed=0n,vat=0n,discountTotal=0n,itemTotal=0n;
  const lines=work.map(r=>{
    if(r.treatment==="exempt")exempt+=r.net;
    else if(r.treatment==="untaxed")untaxed+=r.net;
    else net+=r.net; // C subtotal maps to ImpNeto, with IVA = 0.
    vat+=r.vat; discountTotal+=r.discountAmount; itemTotal+=r.net+r.vat;
    return {index:r.index,treatment:r.treatment,vatId:r.vatId,
      beforeDiscountCents:cents(r.before),discountCents:cents(r.discountAmount),
      enteredAmountCents:cents(r.amount),netCents:cents(r.net),vatCents:cents(r.vat),
      totalCents:cents(r.net+r.vat)};
  });
  // Other taxes are externally determined draft amounts, not automatic
  // perceptions. Their fiscal applicability, base and schema remain unvalidated.
  if(vat===0n && vatGroups.some(g=>g.rateBps>0))
    warnings.push({code:"ZERO_VAT_POSITIVE_RATE_REVIEW"});
  const taxes=otherTaxes.map(t=>{
    if(!t || typeof t.description!=="string" || !t.description.trim() || t.description.length>160)
      throw new Error("Invalid other tax description");
    return {description:t.description.trim(),amountCents:cents(int(t.amountCents,"other tax amount"))};
  });
  const trib=taxes.reduce((s,t)=>s+BigInt(t.amountCents),0n);
  if(taxes.length)warnings.push({code:"OTHER_TAXES_REQUIRE_SERVER_VALIDATION"});
  const total=net+exempt+untaxed+vat+trib;
  if(total!==itemTotal+trib)throw new Error("Totals do not reconcile");
  if(total===0n)throw new Error("Total must be positive");
  return {letter,priceMode,lines,vatGroups,otherTaxes:taxes,
    discountEnteredCents:cents(discountTotal),netCents:cents(net),
    exemptCents:cents(exempt),untaxedCents:cents(untaxed),
    vatCents:cents(vat),otherTaxesCents:cents(trib),totalCents:cents(total),
    warnings,canIssue:false};
}
