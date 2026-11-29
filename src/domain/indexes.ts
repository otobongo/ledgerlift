// Lookup maps over the engine data, built once per data set.
import type { Account, BankTransaction, Decision, EngineData, Invoice, MoneyJson, Partner } from "./types.ts";

export interface DataIndex {
  data: EngineData;
  invoice: Map<string, Invoice>;
  transaction: Map<string, BankTransaction>;
  partner: Map<string, Partner>;
  decision: Map<string, Decision>;
  account: Map<string, Account>;
  /** Decisions that point at an invoice, through references or the invoice's decision_ids. */
  decisionsByInvoice: Map<string, string[]>;
  /** Transactions that paid an invoice. */
  transactionsByInvoice: Map<string, string[]>;
}

const cache = new WeakMap<EngineData, DataIndex>();

function push(map: Map<string, string[]>, key: string, value: string): void {
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

export function indexData(data: EngineData): DataIndex {
  const hit = cache.get(data);
  if (hit) return hit;
  const decisionsByInvoice = new Map<string, string[]>();
  const transactionsByInvoice = new Map<string, string[]>();
  for (const d of data.decisions) for (const r of d.references) if (r.invoice) push(decisionsByInvoice, r.invoice, d.id);
  for (const inv of data.invoices) for (const id of inv.decision_ids) push(decisionsByInvoice, inv.id, id);
  for (const t of data.bankTransactions) for (const id of t.match?.invoices ?? []) push(transactionsByInvoice, id, t.id);
  const idx: DataIndex = {
    data,
    invoice: new Map(data.invoices.map((x) => [x.id, x])),
    transaction: new Map(data.bankTransactions.map((x) => [x.id, x])),
    partner: new Map(data.partners.map((x) => [x.id, x])),
    decision: new Map(data.decisions.map((x) => [x.id, x])),
    account: new Map(data.accounts.map((x) => [x.account, x])),
    decisionsByInvoice,
    transactionsByInvoice,
  };
  cache.set(data, idx);
  return idx;
}

/** Invoices a decision points at: directly, or through the invoices its transactions were matched to. */
export function invoicesOfDecision(idx: DataIndex, d: Decision): Invoice[] {
  const ids: string[] = [];
  for (const r of d.references) {
    if (r.invoice && !ids.includes(r.invoice)) ids.push(r.invoice);
    if (r.transaction) for (const id of idx.transaction.get(r.transaction)?.match?.invoices ?? []) if (!ids.includes(id)) ids.push(id);
  }
  return ids.map((id) => idx.invoice.get(id)).filter((x): x is Invoice => !!x);
}

export interface QuestionAmount {
  /** The amount with its currency corrected to the linked invoice's original currency. */
  amount: MoneyJson | null;
  /** The currency the engine put on the amount (null when there is no amount). */
  engineCurrency: string | null;
  /** True when the engine's label disagrees with the invoice's original currency. */
  currencyMismatch: boolean;
}

/**
 * The amount a question affects. The engine sometimes labels it EUR on a question about a USD invoice.
 * When every linked invoice is in one currency and the engine's label is not that currency, the invoice's
 * currency wins and `currencyMismatch` is set. The number is kept as the engine gave it.
 */
export function questionAmount(idx: DataIndex, d: Decision): QuestionAmount {
  const a = d.amount_affected;
  if (!a) return { amount: null, engineCurrency: null, currencyMismatch: false };
  const currencies = new Set(invoicesOfDecision(idx, d).map((i) => i.original.gross.currency));
  if (currencies.size === 1) {
    const [cur] = [...currencies] as [string];
    if (cur !== a.currency) return { amount: { amount: a.amount, currency: cur }, engineCurrency: a.currency, currencyMismatch: true };
  }
  return { amount: a, engineCurrency: a.currency, currencyMismatch: false };
}

/**
 * The partner a decision is about. Order: an explicit partner reference, the partner of a referenced
 * invoice, the partner of an invoice a referenced transaction was matched to. Null when none is known
 * (for example a receipt nobody could match). Never guessed from names.
 */
export function partnerOfDecision(idx: DataIndex, d: Decision): Partner | null {
  for (const r of d.references) if (r.partner) return idx.partner.get(r.partner) ?? null;
  const inv = invoicesOfDecision(idx, d)[0];
  return inv ? idx.partner.get(inv.partner_id) ?? null : null;
}

/** Monthly key "YYYY-MM" from an ISO date. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}
