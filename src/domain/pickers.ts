// Second-step answers: an option that means "assign to an invoice", "choose a credit note" or "enter the
// correct VAT ID" needs one more value before it can be saved. The engine's option ids are fixed template
// vocabulary per question type, so the mapping lives here; candidates and validation are stated once and
// used by both the screen and the server.
import { partnerOfDecision, type DataIndex } from "./indexes.ts";
import { abs, fromJson, isZero, sub, type Money } from "./money.ts";
import type { Decision, Invoice } from "./types.ts";

export type PickerKind = "invoice" | "creditNote" | "vatId";

export interface AnswerDetail {
  kind: PickerKind;
  value: string;
}

/** Question type and option id, mapped to the second value the option needs. */
export const PICKER_OPTIONS: Record<string, PickerKind> = {
  "unmatched_receipt:assign_invoice": "invoice",
  "unexplained_refund:pick_credit_note": "creditNote",
  "malformed_vat_id:enter": "vatId",
};

export function pickerKind(d: Pick<Decision, "type">, optionId: string | null | undefined): PickerKind | null {
  return optionId ? PICKER_OPTIONS[`${d.type}:${optionId}`] ?? null : null;
}

export interface PickerCandidate {
  invoice: Invoice;
  open: Money;
  /** True when the invoice belongs to the question's partner (listed first). */
  samePartner: boolean;
  /** Open amount minus the question's amount, same currency only; null when currencies differ. */
  difference: Money | null;
}

/** The money a question moves, from its bank transaction when it has one, else the engine's amount. */
function questionMoney(idx: DataIndex, d: Decision): Money | null {
  for (const r of d.references) {
    const tx = r.transaction ? idx.transaction.get(r.transaction) : undefined;
    if (tx) return abs(fromJson(tx.amount));
  }
  return d.amount_affected ? fromJson(d.amount_affected) : null;
}

/**
 * Candidates for an invoice or credit-note picker. Invoices: open receivable invoices (an incoming payment
 * settles what a customer owes). Credit notes: open credit notes. The question's partner, when known,
 * comes first; then the closest open amount in the same currency; other currencies last.
 */
export function pickerCandidates(idx: DataIndex, d: Decision, kind: Exclude<PickerKind, "vatId">): PickerCandidate[] {
  const partnerId = partnerOfDecision(idx, d)?.id ?? null;
  const target = questionMoney(idx, d);
  const list: PickerCandidate[] = [];
  for (const inv of idx.data.invoices) {
    const open = fromJson(inv.payment.open);
    if (isZero(open)) continue;
    if (kind === "invoice" && !(inv.type === "invoice" && inv.direction === "receivable")) continue;
    if (kind === "creditNote" && inv.type !== "credit_note") continue;
    const openAbs = abs(open);
    list.push({ invoice: inv, open: openAbs, samePartner: !!partnerId && inv.partner_id === partnerId, difference: target && target.currency === openAbs.currency ? sub(openAbs, target) : null });
  }
  const dist = (c: PickerCandidate) => (c.difference ? abs(c.difference).minor : null);
  return list.sort((a, b) => {
    if (a.samePartner !== b.samePartner) return a.samePartner ? -1 : 1;
    const da = dist(a);
    const db = dist(b);
    if ((da === null) !== (db === null)) return da === null ? 1 : -1;
    if (da !== null && db !== null && da !== db) return da < db ? -1 : 1;
    return a.invoice.id.localeCompare(b.invoice.id);
  });
}

/** EU VAT ID shape: two-letter country prefix, then 2 to 12 letters or digits. Germany: DE and 9 digits. */
export function vatIdProblem(raw: string, country: string | null | undefined): "empty" | "format" | "country" | null {
  const v = normaliseVatId(raw);
  if (!v) return "empty";
  if (!/^[A-Z]{2}[A-Z0-9]{2,12}$/.test(v)) return "format";
  if (v.startsWith("DE") && !/^DE\d{9}$/.test(v)) return "format";
  const prefix = country === "GR" ? "EL" : country;
  if (prefix && v.slice(0, 2) !== prefix) return "country";
  return null;
}

export function normaliseVatId(raw: string): string {
  return raw.replace(/[\s.-]/g, "").toUpperCase();
}

export type DetailError = "detail_required" | "unexpected_detail" | "unknown_record" | "invalid_detail";

/**
 * Checks the second value of an answer. An option that needs one must carry it; an option that does not
 * must not. An invoice or credit note must be one of the candidates; a VAT ID must pass the shape check
 * for the question's partner. Returns the detail as it should be saved (VAT IDs normalised).
 */
export function checkDetail(idx: DataIndex, d: Decision, optionId: string, detail: AnswerDetail | undefined): { ok: true; detail: AnswerDetail | undefined } | { ok: false; error: DetailError } {
  const kind = pickerKind(d, optionId);
  if (!kind) return detail ? { ok: false, error: "unexpected_detail" } : { ok: true, detail: undefined };
  if (!detail || !detail.value) return { ok: false, error: "detail_required" };
  if (detail.kind !== kind) return { ok: false, error: "invalid_detail" };
  if (kind === "vatId") {
    const country = partnerOfDecision(idx, d)?.country ?? null;
    return vatIdProblem(detail.value, country) ? { ok: false, error: "invalid_detail" } : { ok: true, detail: { kind, value: normaliseVatId(detail.value) } };
  }
  if (!pickerCandidates(idx, d, kind).some((c) => c.invoice.id === detail.value)) return { ok: false, error: "unknown_record" };
  return { ok: true, detail };
}
