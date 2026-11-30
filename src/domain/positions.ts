// Positions: open items per customer and supplier, account balances from the postings, payment status.
// Read layers on the engine output; no new accounting rules. Currencies are never added together.
import { indexData } from "./indexes.ts";
import { MoneyBag, add, fromJson, isZero, money, neg, sub, zero, type Money } from "./money.ts";
import type { EngineData, Invoice } from "./types.ts";

// --- Payment status ---

export type PaymentWord = "paid" | "partiallyPaid" | "open" | "overpaid" | "openCredit";

/**
 * The engine's payment status as a word. "overdue" needs a reference date the data does not have,
 * so it shows as "open" and `overdueNotChecked` is set (the screen says overdue is not checked here).
 * An unknown status reads as "open" too, never as paid.
 */
export function paymentStatus(inv: Pick<Invoice, "payment">): { word: PaymentWord; overdueNotChecked: boolean } {
  switch (inv.payment.status) {
    case "paid":
      return { word: "paid", overdueNotChecked: false };
    case "partially_paid":
      return { word: "partiallyPaid", overdueNotChecked: false };
    case "overpaid":
      return { word: "overpaid", overdueNotChecked: false };
    case "open_credit":
      return { word: "openCredit", overdueNotChecked: false };
    case "overdue":
      return { word: "open", overdueNotChecked: true };
    default:
      return { word: "open", overdueNotChecked: false };
  }
}

/** Amount paid beyond the invoice's original gross, in the invoice's currency. Zero unless overpaid. */
export function overpaidBy(inv: Pick<Invoice, "payment" | "original">): Money {
  const paid = fromJson(inv.payment.paid);
  const gross = fromJson(inv.original.gross);
  if (paid.currency !== gross.currency) return zero(paid.currency);
  const d = sub(paid, gross);
  return d.minor > 0n ? d : zero(paid.currency);
}

// --- Open items ---

export type OpenItemKind = "invoice" | "creditNote" | "overpayment";

export interface OpenItem {
  invoiceId: string;
  kind: OpenItemKind;
  date: string;
  dueDate: string;
  status: PaymentWord;
  overdueNotChecked: boolean;
  /** Signed from the partner's side: an open invoice adds, an open credit note or overpayment takes off. */
  amount: Money;
}

export interface PartnerPosition {
  partnerId: string;
  /** Null when the role may not see the name (the server dropped it). */
  partnerName: string | null;
  direction: "receivable" | "payable";
  currency: string;
  items: OpenItem[];
  invoicesOpen: Money;
  /** Negative or zero. */
  creditsOpen: Money;
  /** Negative or zero. */
  overpaid: Money;
  balance: Money;
}

export interface PositionGroup {
  direction: "receivable" | "payable";
  partners: PartnerPosition[];
  /** Balance per currency over every partner in the group. */
  totals: Money[];
  /** The way from the open invoices (the engine's own figure) to the balance, per currency. Credits and overpayments are negative or zero. */
  steps: { currency: string; invoices: Money; credits: Money; overpaid: Money; balance: Money }[];
  /** Number of open items in the group. */
  itemCount: number;
}

export interface OpenItemPositions {
  receivables: PositionGroup;
  payables: PositionGroup;
}

function openItemOf(inv: Invoice): OpenItem | null {
  const st = paymentStatus(inv);
  const base = { invoiceId: inv.id, date: inv.date, dueDate: inv.due_date, status: st.word, overdueNotChecked: st.overdueNotChecked };
  if (inv.type === "credit_note") {
    const open = fromJson(inv.payment.open);
    if (isZero(open)) return null;
    // Credit notes carry their open amount as a positive number: it is owed back to the partner.
    return { ...base, kind: "creditNote", amount: open.minor > 0n ? neg(open) : open };
  }
  if (st.word === "overpaid") {
    const extra = overpaidBy(inv);
    return isZero(extra) ? null : { ...base, kind: "overpayment", amount: neg(extra) };
  }
  const open = fromJson(inv.payment.open);
  return isZero(open) ? null : { ...base, kind: "invoice", amount: open };
}

/**
 * Open item positions per partner, direction and currency: open invoices, open credit notes and
 * overpayments netted to one balance. Partners ordered by balance, largest first, within a currency
 * in the configured display order.
 */
export function openItemPositions(data: EngineData, currencyOrder: string[] = []): OpenItemPositions {
  const idx = indexData(data);
  const map = new Map<string, PartnerPosition>();
  for (const inv of data.invoices) {
    const item = openItemOf(inv);
    if (!item) continue;
    const direction = inv.direction === "payable" ? "payable" : "receivable";
    const cur = item.amount.currency;
    const key = `${direction}:${inv.partner_id}:${cur}`;
    let p = map.get(key);
    if (!p) {
      const partner = idx.partner.get(inv.partner_id);
      p = { partnerId: inv.partner_id, partnerName: partner?.name ?? inv.partner_name ?? null, direction, currency: cur, items: [], invoicesOpen: zero(cur), creditsOpen: zero(cur), overpaid: zero(cur), balance: zero(cur) };
      map.set(key, p);
    }
    p.items.push(item);
    if (item.kind === "invoice") p.invoicesOpen = add(p.invoicesOpen, item.amount);
    else if (item.kind === "creditNote") p.creditsOpen = add(p.creditsOpen, item.amount);
    else p.overpaid = add(p.overpaid, item.amount);
    p.balance = add(p.balance, item.amount);
  }
  const rank = (c: string) => {
    const i = currencyOrder.indexOf(c);
    return i === -1 ? 1e9 : i;
  };
  const group = (direction: "receivable" | "payable"): PositionGroup => {
    const partners = [...map.values()]
      .filter((p) => p.direction === direction)
      .sort((a, b) => rank(a.currency) - rank(b.currency) || a.currency.localeCompare(b.currency) || (a.balance.minor === b.balance.minor ? a.partnerId.localeCompare(b.partnerId) : a.balance.minor > b.balance.minor ? -1 : 1));
    for (const p of partners) p.items.sort((a, b) => a.date.localeCompare(b.date) || a.invoiceId.localeCompare(b.invoiceId));
    const bag = new MoneyBag();
    for (const p of partners) bag.add(p.balance);
    const totals = bag.list(currencyOrder);
    const steps = totals.map((balance) => {
      const mine = partners.filter((p) => p.currency === balance.currency);
      const sum = (pick: (p: PartnerPosition) => Money) => mine.reduce((m, p) => add(m, pick(p)), zero(balance.currency));
      return { currency: balance.currency, invoices: sum((p) => p.invoicesOpen), credits: sum((p) => p.creditsOpen), overpaid: sum((p) => p.overpaid), balance };
    });
    return { direction, partners, totals, steps, itemCount: partners.reduce((n, p) => n + p.items.length, 0) };
  };
  return { receivables: group("receivable"), payables: group("payable") };
}

/** One partner's positions (one per direction and currency). */
export function partnerPositions(positions: OpenItemPositions, partnerId: string): PartnerPosition[] {
  return [...positions.receivables.partners, ...positions.payables.partners].filter((p) => p.partnerId === partnerId);
}

// --- Account balances ---

export interface AccountBalanceRow {
  account: string;
  name: string | null;
  type: string;
  debit: Money;
  credit: Money;
  /** Debit minus credit. */
  balance: Money;
  lines: number;
}

export interface AccountTypeGroup {
  type: string;
  rows: AccountBalanceRow[];
  debit: Money;
  credit: Money;
  balance: Money;
}

export interface AccountBalances {
  currency: string;
  groups: AccountTypeGroup[];
  debit: Money;
  credit: Money;
  /** Debit minus credit over every account: zero when the books balance. */
  balance: Money;
}

export const ACCOUNT_TYPE_ORDER = ["asset", "liability", "revenue", "expense"];

/**
 * Debit, credit and balance per account from every posting line, grouped by account type (asset,
 * liability, revenue, expense; an account missing from the chart groups under "unknown").
 * Postings are booked in the base currency, so there is one currency.
 */
export function accountBalances(data: EngineData): AccountBalances {
  const idx = indexData(data);
  const cur = data.summary.customer.base_currency;
  const rows = new Map<string, AccountBalanceRow>();
  for (const inv of data.invoices)
    for (const p of inv.postings) {
      let r = rows.get(p.account);
      if (!r) {
        const acc = idx.account.get(p.account);
        r = { account: p.account, name: acc?.name ?? null, type: acc?.type ?? "unknown", debit: zero(cur), credit: zero(cur), balance: zero(cur), lines: 0 };
        rows.set(p.account, r);
      }
      r.debit = add(r.debit, money(p.debit, cur));
      r.credit = add(r.credit, money(p.credit, cur));
      r.balance = sub(r.debit, r.credit);
      r.lines++;
    }
  const types = [...new Set([...rows.values()].map((r) => r.type))].sort((a, b) => {
    const ia = ACCOUNT_TYPE_ORDER.indexOf(a);
    const ib = ACCOUNT_TYPE_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
  });
  const groups = types.map((type): AccountTypeGroup => {
    const list = [...rows.values()].filter((r) => r.type === type).sort((a, b) => a.account.localeCompare(b.account));
    const debit = list.reduce((s, r) => add(s, r.debit), zero(cur));
    const credit = list.reduce((s, r) => add(s, r.credit), zero(cur));
    return { type, rows: list, debit, credit, balance: sub(debit, credit) };
  });
  const debit = groups.reduce((s, g) => add(s, g.debit), zero(cur));
  const credit = groups.reduce((s, g) => add(s, g.credit), zero(cur));
  return { currency: cur, groups, debit, credit, balance: sub(debit, credit) };
}
