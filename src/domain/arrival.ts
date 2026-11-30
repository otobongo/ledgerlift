// S1 What arrived: what loaded, what did not, how sure the engine is.
import type { CustomerConfig } from "./config.ts";
import { indexData, monthOf } from "./indexes.ts";
import { MoneyBag, fromJson, isZero, money, type Money } from "./money.ts";
import type { EngineData, Invoice, Load } from "./types.ts";

export type RecordKind = "salesInvoice" | "supplierInvoice" | "creditNote" | "bankTransaction" | "customer" | "supplier";

/** Kind of an invoice record. Sales = receivable invoice, supplier = payable invoice, credit note by type. */
export function invoiceKind(inv: Pick<Invoice, "direction" | "type">): RecordKind {
  if (inv.type === "credit_note") return "creditNote";
  return inv.direction === "payable" ? "supplierInvoice" : "salesInvoice";
}

export interface KindRow {
  kind: RecordKind;
  /** Records loaded (one per invoice, transaction or partner). */
  loaded: number;
  /** Export rows kept as versions (invoices only; null for other kinds). */
  versionRows: number | null;
  /** Records with more than one version (invoices only). */
  withTwoVersions: number | null;
  /** Original amounts per currency; empty for partners (no amount). */
  amounts: Money[];
  /** Records and amount per currency, in display order (empty for partners). */
  byCurrency: { currency: string; count: number; amount: Money }[];
  hasAmount: boolean;
}

export type LoadState = "finished" | "failed" | "running" | "waiting";

export interface LoadRow {
  load: Load;
  state: LoadState;
  retryOf: string | null;
  retriedBy: string | null;
  /** Records whose current source is this load. */
  recordsBooked: number;
  /** Invoice export rows (versions) read in this load. */
  versionsRead: number;
}

export interface DecidedByRow {
  area: "classification" | "bankMatch";
  by: "rule" | "model" | "approximate" | "person";
  count: number;
  belowReviewLine: number;
  atOrAbove: number;
  /** Sent to the finance lead as questions. */
  sentAsQuestions: number;
  /** At or above the review line and not a question: nobody looked at them. */
  notSentForReview: number;
  /** Under the review line and not a question. */
  belowNotSent: number;
}

export interface OpenBalanceRow {
  partnerId: string;
  /** Null when the role may not see partner names. */
  partnerName: string | null;
  partnerType: string;
  currency: string;
  openInvoices: number;
  openAmount: Money;
  openCreditNotes: number;
  openCreditAmount: Money;
}

export interface ArrivalSummary {
  kinds: KindRow[];
  rows: { read: number; duplicatesRemoved: number; rejected: number; keptAsVersions: number; correctedInLaterExport: number };
  /** Totals by "direction:type:currency", same key shape as summary.totals_by_currency_original. */
  totalsByKey: Record<string, Money>;
  loads: LoadRow[];
  failedLoad: { load: Load; retry: Load | null; retryFinished: boolean; bookedNothing: boolean; rowsBeforeFailure: number | null } | null;
  anyLoadRunning: boolean;
  balance: { debits: Money; credits: Money; balanced: boolean; matchesEngine: boolean };
  bank: {
    byCurrency: Money[];
    /** Money in and money out per currency over every movement; out as a positive amount. No opening balance in the data. */
    moneyIn: { currency: string; count: number; amount: Money }[];
    moneyOut: { currency: string; count: number; amount: Money }[];
    loaded: number;
    matched: number;
    unmatched: number;
    unmatchedIn: Money[];
    unmatchedOut: Money[];
  };
  openBalances: OpenBalanceRow[];
  /** Open totals per direction and currency. Invoices only: open credit notes are listed separately. */
  openTotals: { receivables: Money[]; payables: Money[]; openCreditNotes: Money[] };
  months: { first: string | null; last: string | null; list: { month: string; invoices: number }[] };
  decidedBy: DecidedByRow[];
}

/** Count and sum per currency, in display order. */
function perCurrency(list: (Money | { amount: string; currency: string })[], order: string[]): { currency: string; count: number; amount: Money }[] {
  const bag = new MoneyBag();
  const counts = new Map<string, number>();
  for (const m of list) {
    bag.add(m);
    counts.set(m.currency, (counts.get(m.currency) ?? 0) + 1);
  }
  return bag.list(order).map((amount) => ({ currency: amount.currency, count: counts.get(amount.currency) ?? 0, amount }));
}

function loadState(l: Load): LoadState {
  if (l.status === "succeeded") return "finished";
  if (l.status === "failed") return "failed";
  if (l.status === "running") return "running";
  return "waiting";
}

export function arrivalSummary(data: EngineData, config: Pick<CustomerConfig, "thresholds" | "currencies">): ArrivalSummary {
  const idx = indexData(data);
  const order = config.currencies.display.map((c) => c.code);
  const line = config.thresholds.reviewLine;

  // Record kinds
  const kinds: KindRow[] = [];
  for (const kind of ["salesInvoice", "supplierInvoice", "creditNote"] as const) {
    const list = data.invoices.filter((i) => invoiceKind(i) === kind);
    const bag = new MoneyBag();
    for (const i of list) bag.add(i.original.gross);
    kinds.push({
      kind,
      loaded: list.length,
      versionRows: list.reduce((n, i) => n + i.history.length, 0),
      withTwoVersions: list.filter((i) => i.history.length > 1).length,
      amounts: bag.list(order),
      byCurrency: perCurrency(list.map((i) => i.original.gross), order),
      hasAmount: true,
    });
  }
  const bankBag = new MoneyBag();
  for (const t of data.bankTransactions) bankBag.add(t.amount);
  kinds.push({ kind: "bankTransaction", loaded: data.bankTransactions.length, versionRows: null, withTwoVersions: null, amounts: bankBag.list(order), byCurrency: perCurrency(data.bankTransactions.map((t) => t.amount), order), hasAmount: true });
  for (const [kind, type] of [["customer", "customer"], ["supplier", "supplier"]] as const) {
    kinds.push({ kind, loaded: data.partners.filter((p) => p.type === type).length, versionRows: null, withTwoVersions: null, amounts: [], byCurrency: [], hasAmount: false });
  }

  const totalsBags = new Map<string, MoneyBag>();
  for (const i of data.invoices) {
    const key = `${i.direction}:${i.type}`;
    if (!totalsBags.has(key)) totalsBags.set(key, new MoneyBag());
    totalsBags.get(key)!.add(i.original.gross);
  }
  const totalsByKey: Record<string, Money> = {};
  for (const [key, bag] of totalsBags) for (const m of bag.list()) totalsByKey[`${key}:${m.currency}`] = m;

  const versionRows = data.invoices.reduce((n, i) => n + i.history.length, 0);
  const rows = {
    read: data.summary.counts.invoice_rows_read,
    duplicatesRemoved: data.summary.counts.duplicate_rows_removed,
    rejected: data.summary.counts.rows_rejected,
    keptAsVersions: versionRows - data.invoices.length,
    correctedInLaterExport: data.invoices.filter((i) => i.history.some((h) => h.status_in_export === "corrected")).length,
  };

  // Loads
  const bookedBy = new Map<string, number>();
  const versionsBy = new Map<string, number>();
  const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const i of data.invoices) {
    inc(bookedBy, i.source.load);
    for (const h of i.history) inc(versionsBy, h.load);
  }
  for (const t of data.bankTransactions) inc(bookedBy, t.source.load);
  for (const p of data.partners) inc(bookedBy, p.source.load);
  const loads: LoadRow[] = data.summary.loads.map((l) => ({
    load: l,
    state: loadState(l),
    retryOf: l.retry_of ?? null,
    retriedBy: data.summary.loads.find((r) => r.retry_of === l.id)?.id ?? null,
    recordsBooked: bookedBy.get(l.id) ?? 0,
    versionsRead: versionsBy.get(l.id) ?? 0,
  }));
  const failedRow = loads.find((r) => r.state === "failed") ?? null;
  const retry = failedRow?.retriedBy ? data.summary.loads.find((l) => l.id === failedRow.retriedBy) ?? null : null;
  const failedLoad = failedRow
    ? {
        load: failedRow.load,
        retry,
        retryFinished: retry?.status === "succeeded",
        bookedNothing: failedRow.recordsBooked === 0 && failedRow.versionsRead === 0,
        rowsBeforeFailure: failedRow.load.rows_processed_before_failure ?? null,
      }
    : null;

  // Balance: every posting line, signed, in the base currency (postings are booked in EUR).
  const base = data.summary.customer.base_currency;
  let debits = money("0", base);
  let credits = money("0", base);
  for (const i of data.invoices)
    for (const p of i.postings) {
      debits = { currency: base, minor: debits.minor + money(p.debit, base).minor };
      credits = { currency: base, minor: credits.minor + money(p.credit, base).minor };
    }
  const engine = data.summary.balance_check;
  const balance = {
    debits,
    credits,
    balanced: debits.minor === credits.minor,
    matchesEngine: debits.minor === money(engine.debits_eur, base).minor && credits.minor === money(engine.credits_eur, base).minor,
  };

  // Bank
  const unmatched = data.bankTransactions.filter((t) => !t.match);
  const inBag = new MoneyBag();
  const outBag = new MoneyBag();
  for (const t of unmatched) (fromJson(t.amount).minor >= 0n ? inBag : outBag).add(t.amount);
  const amounts = data.bankTransactions.map((t) => fromJson(t.amount));
  const bank = {
    byCurrency: bankBag.list(order),
    moneyIn: perCurrency(amounts.filter((m) => m.minor > 0n), order),
    moneyOut: perCurrency(amounts.filter((m) => m.minor < 0n).map((m) => ({ currency: m.currency, minor: -m.minor })), order),
    loaded: data.bankTransactions.length,
    matched: data.bankTransactions.length - unmatched.length,
    unmatched: unmatched.length,
    unmatchedIn: inBag.list(order),
    unmatchedOut: outBag.list(order),
  };

  // Open balances per partner and currency
  const ob = new Map<string, OpenBalanceRow>();
  const recv = new MoneyBag();
  const pay = new MoneyBag();
  const credit = new MoneyBag();
  for (const i of data.invoices) {
    const open = fromJson(i.payment.open);
    if (isZero(open)) continue;
    const key = `${i.partner_id}:${open.currency}`;
    let row = ob.get(key);
    if (!row) {
      const p = idx.partner.get(i.partner_id);
      row = {
        partnerId: i.partner_id,
        partnerName: p?.name ?? i.partner_name ?? null,
        partnerType: p?.type ?? (i.direction === "payable" ? "supplier" : "customer"),
        currency: open.currency,
        openInvoices: 0,
        openAmount: money("0", open.currency),
        openCreditNotes: 0,
        openCreditAmount: money("0", open.currency),
      };
      ob.set(key, row);
    }
    if (i.type === "credit_note") {
      row.openCreditNotes++;
      row.openCreditAmount = { currency: open.currency, minor: row.openCreditAmount.minor + open.minor };
      credit.add(open);
    } else {
      row.openInvoices++;
      row.openAmount = { currency: open.currency, minor: row.openAmount.minor + open.minor };
      (i.direction === "payable" ? pay : recv).add(open);
    }
  }
  const openBalances = [...ob.values()].sort((a, b) =>
    a.currency !== b.currency ? order.indexOf(a.currency) - order.indexOf(b.currency) : b.openAmount.minor > a.openAmount.minor ? 1 : b.openAmount.minor < a.openAmount.minor ? -1 : a.partnerId.localeCompare(b.partnerId),
  );

  // Months covered, from invoice dates
  const monthCounts = new Map<string, number>();
  for (const i of data.invoices) inc(monthCounts, monthOf(i.date));
  const monthList = [...monthCounts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, invoices]) => ({ month, invoices }));

  // Who decided and how sure
  const questionInvoices = new Set(data.decisions.flatMap((d) => d.references.map((r) => r.invoice).filter(Boolean)));
  const classRows = (["rule", "model", "person"] as const).map((by): DecidedByRow => {
    const list = data.invoices.filter((i) => i.classification.decided_by === by);
    const below = list.filter((i) => i.classification.confidence < line);
    const sent = list.filter((i) => i.classification.needs_review || (i.classification.confidence < line && questionInvoices.has(i.id)));
    return {
      area: "classification",
      by,
      count: list.length,
      belowReviewLine: below.length,
      atOrAbove: list.length - below.length,
      sentAsQuestions: sent.length,
      notSentForReview: list.filter((i) => i.classification.confidence >= line && by === "model").length,
      belowNotSent: below.filter((i) => !sent.includes(i)).length,
    };
  });
  const bankRows = ([
    ["rule", "rule"],
    ["approximate", "fuzzy_reference"],
    ["person", "person"],
  ] as const).map(([by, engineWord]): DecidedByRow => {
    const list = data.bankTransactions.filter((t) => t.match?.decided_by === engineWord);
    const below = list.filter((t) => (t.match?.confidence ?? 1) < line);
    return {
      area: "bankMatch",
      by,
      count: list.length,
      belowReviewLine: below.length,
      atOrAbove: list.length - below.length,
      sentAsQuestions: list.filter((t) => (t.decision_ids?.length ?? 0) > 0).length,
      notSentForReview: by === "approximate" ? list.filter((t) => !(t.decision_ids?.length ?? 0)).length : 0,
      belowNotSent: below.filter((t) => !(t.decision_ids?.length ?? 0)).length,
    };
  });

  return {
    kinds,
    rows,
    totalsByKey,
    loads,
    failedLoad,
    anyLoadRunning: loads.some((l) => l.state === "running" || l.state === "waiting"),
    balance,
    bank,
    openBalances,
    openTotals: { receivables: recv.list(order), payables: pay.list(order), openCreditNotes: credit.list(order) },
    months: { first: monthList[0]?.month ?? null, last: monthList[monthList.length - 1]?.month ?? null, list: monthList },
    decidedBy: [...classRows, ...bankRows].filter((r) => r.count > 0 || r.by !== "person"),
  };
}
