// V23 Portable — fiscal profile and ordinary domestic invoice selection.
// Pure module; no network calls, credentials, persistence or issuance.
// Inputs must be sourced from the installation's validated server profile.
// A suggestion or available code does not constitute ARCA authorization to emit.
const CONDITION = Object.freeze({
  REGISTERED: "responsable-inscripto",
  SMALL: "monotributista",
  EXEMPT: "iva-exento",
  FINAL: "consumidor-final"
});
const ALIASES = new Map([
  ["responsable inscripto", CONDITION.REGISTERED],
  ["iva responsable inscripto", CONDITION.REGISTERED],
  ["responsable inscrito", CONDITION.REGISTERED],
  ["monotributista", CONDITION.SMALL],
  ["monotributo", CONDITION.SMALL],
  ["responsable monotributo", CONDITION.SMALL],
  ["iva exento", CONDITION.EXEMPT],
  ["exento", CONDITION.EXEMPT],
  ["iva sujeto exento", CONDITION.EXEMPT],
  ["consumidor final", CONDITION.FINAL],
  ...Object.values(CONDITION).map(value => [value, value])
]);
const VOUCHERS = Object.freeze({ A: 1, B: 6, C: 11 });

export function normalizeFiscalCondition(value) {
  if (typeof value !== "string") return null;
  const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .trim().toLowerCase().replace(/\s+/g, " ");
  return ALIASES.get(normalized) ?? null;
}

export function getIssuerMode(fiscalCondition) {
  const condition = normalizeFiscalCondition(fiscalCondition);
  if (condition === CONDITION.REGISTERED) return {
    supported: true, condition, layout: "AB", taxMode: "vat",
    showVatColumns: true, availableClasses: ["A", "B"]
  };
  if (condition === CONDITION.SMALL || condition === CONDITION.EXEMPT) return {
    supported: true, condition, layout: "C", taxMode: "no-vat",
    showVatColumns: false, availableClasses: ["C"]
  };
  return { supported: false, condition, layout: null, taxMode: null,
    showVatColumns: false, availableClasses: [] };
}

// Scope: standard domestic invoices only. Special A variants, FCE, exports,
// debit/credit notes and other regimes must be resolved separately by backend.
export function suggestInvoice({ issuerCondition, receiverCondition,
  operation, confirmedVoucherCodes } = {}) {
  const issuer = getIssuerMode(issuerCondition);
  const receiver = normalizeFiscalCondition(receiverCondition);
  const base = { issuer, receiver, document: null, canIssue: false };
  if (!issuer.supported) return { ...base, status: "unsupported-issuer" };
  if (operation !== "ordinary-domestic") return { ...base, status: "unsupported-operation" };
  if (!receiver) return { ...base, status: "receiver-not-confirmed" };
  const letter = issuer.layout === "C" ? "C" :
    ([CONDITION.REGISTERED, CONDITION.SMALL].includes(receiver) ? "A" : "B");
  const document = { letter, code: VOUCHERS[letter],
    taxSummary: letter === "A" ? "itemized-vat" :
      letter === "B" ? "contained-vat" : "no-vat",
    monotributoLegend: letter === "A" && receiver === CONDITION.SMALL };
  // Availability is only a hint from the server's issuer-specific authorization
  // context. A global FEParamGetTiposCbte catalogue is NOT issuer authorization.
  // Positive result never enables emission in this component.
  if (!Array.isArray(confirmedVoucherCodes) ||
      !confirmedVoucherCodes.every(Number.isSafeInteger))
    return { ...base, document, status: "authorization-not-confirmed" };
  if (!confirmedVoucherCodes.includes(document.code))
    return { ...base, document, status: "voucher-not-confirmed" };
  return { ...base, document, status: "candidate-for-server-validation" };
}
