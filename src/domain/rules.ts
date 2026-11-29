// Product rules that depend on config. Each rule is stated once, here.
import type { CustomerConfig } from "./config.ts";
import { compare, fromJson } from "./money.ts";
import type { Decision, MoneyJson } from "./types.ts";
import { pickerKind } from "./pickers.ts";

/**
 * "Can change VAT": a question can change a VAT amount or VAT treatment when its type is listed in
 * config rules.changesVat. For the first customer that is rounding_difference (the gross, and so
 * possibly the VAT, is re-booked) and missing_country (the country decides how VAT is charged).
 * Account choices move cost between expense accounts at the same rate and do not change VAT.
 */
export function canChangeVat(decision: Pick<Decision, "type">, config: Pick<CustomerConfig, "rules">): boolean {
  return config.rules.changesVat.includes(decision.type);
}

export type BulkBlockReason = "answered" | "noSuggestion" | "needsChoice" | "changesVat" | "noAmount" | "otherCurrency" | "aboveLimit";

/**
 * Bulk accept: a question can be accepted in bulk only when it is still open, has a suggestion that is
 * one of its options, cannot change VAT, and has an amount at or under thresholds.bulkAcceptLimit in
 * the limit's currency. A question without an amount is blocked (no amount means the size is unknown).
 * A suggestion that needs a second choice (an invoice, a credit note, a VAT ID) is blocked: bulk accept
 * cannot make that choice.
 */
export function bulkEligibility(
  d: Decision,
  config: Pick<CustomerConfig, "rules" | "thresholds">,
  answered = false,
  /** The question's amount with its currency corrected (see questionAmount). Defaults to the engine's. */
  amount: MoneyJson | null | undefined = d.amount_affected,
): { eligible: boolean; reason: BulkBlockReason | null } {
  const block = (reason: BulkBlockReason) => ({ eligible: false, reason });
  if (answered) return block("answered");
  if (!d.suggested_option || !d.options.some((o) => o.id === d.suggested_option)) return block("noSuggestion");
  if (pickerKind(d, d.suggested_option)) return block("needsChoice");
  if (canChangeVat(d, config)) return block("changesVat");
  if (!amount) return block("noAmount");
  const limit = fromJson(config.thresholds.bulkAcceptLimit);
  if (amount.currency !== limit.currency) return block("otherCurrency");
  if (compare(fromJson(amount), limit) > 0) return block("aboveLimit");
  return { eligible: true, reason: null };
}

/** Managing director's list: questions at or above thresholds.directorListAmount, same currency. */
export function isAboveDirectorAmount(d: Decision, config: Pick<CustomerConfig, "thresholds">, amount: MoneyJson | null | undefined = d.amount_affected): boolean {
  if (!amount) return false;
  const line = fromJson(config.thresholds.directorListAmount);
  return amount.currency === line.currency && compare(fromJson(amount), line) >= 0;
}
