// S4 "Where a number came from": a trace for any record or total. URL form: ?trace=<kind>:<id>.
import { arrivalSummary, invoiceKind, type LoadRow, type RecordKind } from "./arrival.ts";
import type { CustomerConfig } from "./config.ts";
import { confidenceBand } from "./config.ts";
import { indexData, monthOf } from "./indexes.ts";
import { MoneyBag, fromJson, isZero, money, type Money } from "./money.ts";
import type { Account, BankTransaction, Decision, EngineData, Invoice, InvoiceVersion, Partner } from "./types.ts";

export type TotalId =
  | `open-receivables:${string}`
  | `open-payables:${string}`
  | `kind:${RecordKind}:${string}`
  /** All currencies of one record kind (each currency stays its own total). */
  | `kind:${RecordKind}`
  | "balance"
  | "duplicates-removed"
  | "unreviewed-model"
  | "approximate-matches"
  | "bank-unmatched";

export type TraceRef =
  | { kind: "invoice" | "transaction" | "partner" | "decision" | "load" | "account"; id: string }
  | { kind: "total"; id: TotalId };

const SAFE = /^[A-Za-z0-9:_.-]{1,80}$/;

export function parseTraceRef(s: string | null | undefined): TraceRef | null {
  if (!s || !SAFE.test(s)) return null;
  const i = s.indexOf(":");
  const kind = i === -1 ? s : s.slice(0, i);
  const id = i === -1 ? "" : s.slice(i + 1);
  if (kind === "total") return id ? { kind, id: id as TotalId } : null;
  if (["invoice", "transaction", "partner", "decision", "load", "account"].includes(kind) && id) return { kind: kind as "invoice", id };
  return null;
}

export function traceRefString(r: TraceRef): string {
  return `${r.kind}:${r.id}`;
}

export interface Confidence {
  value: number;
  band: string;
  belowReviewLine: boolean;
}

export interface PostingLine {
  line: number;
  account: string;
  accountName: string | null;
  debit: Money;
  credit: Money;
  isVat: boolean;
}

export interface InvoiceTrace {
  kind: "invoice";
  invoice: Invoice;
  partner: Partner | null;
  source: Invoice["source"];
  versions: (InvoiceVersion & { booked: boolean; latest: boolean })[];
  bookedIsLatest: boolean;
  postings: PostingLine[];
  postingTotals: { debit: Money; credit: Money; balanced: boolean };
  vat: { amount: Money; ratePercent: number; month: string };
  classification: { decidedBy: string; account: string; accountName: string; confidence: Confidence; rule: string | null; modelInput: string | null; needsReview: boolean };
  bankMatches: { transactionId: string; kind: string; decidedBy: string; confidence: Confidence; inReference: boolean }[];
  fx: Invoice["fx"] | null;
  original: Invoice["original"];
  booked: Invoice["booked"];
  decisions: string[];
}

export interface TransactionTrace {
  kind: "transaction";
  transaction: BankTransaction;
  match: { kind: string; decidedBy: string; confidence: Confidence; invoices: string[]; account: string | null; inReference: boolean } | null;
  decisions: string[];
}

export interface PartnerTrace {
  kind: "partner";
  partner: Partner;
  invoices: string[];
  open: Money[];
  openCredits: Money[];
  decisions: string[];
}

export interface DecisionTrace {
  kind: "decision";
  decision: Decision;
  invoices: string[];
  transactions: string[];
  /** Partners the question names, then the partners of its linked invoices. */
  partners: string[];
  /** Partner id to the invoice it was found through, for partners the question does not name itself. */
  partnerVia: Record<string, string>;
  sourceRows: { file: string; row: number }[];
}

export interface LoadTrace {
  kind: "load";
  row: LoadRow;
}

export interface AccountTrace {
  kind: "account";
  account: Account;
  lines: number;
  debit: Money;
  credit: Money;
  invoices: string[];
}

export interface TotalTrace {
  kind: "total";
  id: TotalId;
  /** Count or amount the figure shows. */
  value: Money[] | number;
  /** Records it is made of; the sum of amounts equals the value. */
  madeOf: { ref: string; amount: Money | null }[];
  /** What the figure does not include, with how much. Word keys under words.trace.leavesOutItems in screens. */
  leavesOut: { what: string; count: number; amounts: Money[] }[];
  /** True when the engine counted records it did not list. */
  notListed: boolean;
}

export type Trace = InvoiceTrace | TransactionTrace | PartnerTrace | DecisionTrace | LoadTrace | AccountTrace | TotalTrace | { kind: "missing"; ref: string };

function conf(config: CustomerConfig, value: number): Confidence {
  return { value, band: confidenceBand(config, value), belowReviewLine: value < config.thresholds.reviewLine };
}

function decisionsOfRecord(data: EngineData, key: "invoice" | "transaction" | "partner", id: string, own: string[] = []): string[] {
  const ids = new Set(own);
  for (const d of data.decisions) if (d.references.some((r) => r[key] === id)) ids.add(d.id);
  return [...ids].sort();
}

export function trace(data: EngineData, config: CustomerConfig, ref: TraceRef): Trace {
  const idx = indexData(data);
  const base = data.summary.customer.base_currency;
  const missing = { kind: "missing" as const, ref: traceRefString(ref) };
  switch (ref.kind) {
    case "invoice": {
      const inv = idx.invoice.get(ref.id);
      if (!inv) return missing;
      const lastIdx = inv.history.length - 1;
      const versions = inv.history.map((h, i) => ({ ...h, booked: h.load === inv.source.load && h.row === inv.source.row && h.file === inv.source.file, latest: i === lastIdx }));
      const postings = inv.postings.map((p, i) => ({
        line: i + 1,
        account: p.account,
        accountName: idx.account.get(p.account)?.name ?? null,
        debit: money(p.debit, base),
        credit: money(p.credit, base),
        isVat: config.rules.vatAccounts.includes(p.account),
      }));
      const debit = postings.reduce((s, p) => s + p.debit.minor, 0n);
      const credit = postings.reduce((s, p) => s + p.credit.minor, 0n);
      return {
        kind: "invoice",
        invoice: inv,
        partner: idx.partner.get(inv.partner_id) ?? null,
        source: inv.source,
        versions,
        bookedIsLatest: versions[lastIdx]?.booked ?? true,
        postings,
        postingTotals: { debit: { currency: base, minor: debit }, credit: { currency: base, minor: credit }, balanced: debit === credit },
        vat: { amount: fromJson(inv.booked.vat), ratePercent: inv.original.vat_rate_percent, month: monthOf(inv.date) },
        classification: {
          decidedBy: inv.classification.decided_by,
          account: inv.classification.account,
          accountName: inv.classification.account_name,
          confidence: conf(config, inv.classification.confidence),
          rule: inv.classification.rule ?? null,
          modelInput: inv.classification.model_input ?? null,
          needsReview: inv.classification.needs_review === true,
        },
        bankMatches: (idx.transactionsByInvoice.get(inv.id) ?? []).map((tid) => {
          const t = idx.transaction.get(tid)!;
          return { transactionId: tid, kind: t.match!.kind, decidedBy: t.match!.decided_by, confidence: conf(config, t.match!.confidence), inReference: t.reference.includes(inv.id) };
        }),
        fx: inv.fx ?? null,
        original: inv.original,
        booked: inv.booked,
        decisions: decisionsOfRecord(data, "invoice", inv.id, inv.decision_ids),
      };
    }
    case "transaction": {
      const t = idx.transaction.get(ref.id);
      if (!t) return missing;
      return {
        kind: "transaction",
        transaction: t,
        match: t.match
          ? { kind: t.match.kind, decidedBy: t.match.decided_by, confidence: conf(config, t.match.confidence), invoices: t.match.invoices, account: t.match.account ?? null, inReference: t.match.invoices.some((i) => t.reference.includes(i)) }
          : null,
        decisions: decisionsOfRecord(data, "transaction", t.id, t.decision_ids ?? []),
      };
    }
    case "partner": {
      const p = idx.partner.get(ref.id);
      if (!p) return missing;
      const invs = data.invoices.filter((i) => i.partner_id === p.id);
      const open = new MoneyBag();
      const credits = new MoneyBag();
      for (const i of invs) if (!isZero(fromJson(i.payment.open))) (i.type === "credit_note" ? credits : open).add(i.payment.open);
      const viaInvoices = data.decisions.filter((d) => invs.some((i) => i.decision_ids.includes(d.id) || d.references.some((r) => r.invoice === i.id))).map((d) => d.id);
      return { kind: "partner", partner: p, invoices: invs.map((i) => i.id), open: open.list(), openCredits: credits.list(), decisions: decisionsOfRecord(data, "partner", p.id, viaInvoices) };
    }
    case "decision": {
      const d = idx.decision.get(ref.id);
      if (!d) return missing;
      const invoices = d.references.map((r) => r.invoice).filter((x): x is string => !!x);
      const partners = d.references.map((r) => r.partner).filter((x): x is string => !!x);
      const partnerVia: Record<string, string> = {};
      for (const iid of invoices) {
        const pid = idx.invoice.get(iid)?.partner_id;
        if (pid && !partners.includes(pid)) {
          partners.push(pid);
          partnerVia[pid] = iid;
        }
      }
      return {
        kind: "decision",
        decision: d,
        invoices,
        transactions: d.references.map((r) => r.transaction).filter((x): x is string => !!x),
        partners,
        partnerVia,
        sourceRows: d.references.filter((r) => r.file && r.row !== undefined).map((r) => ({ file: r.file!, row: r.row! })),
      };
    }
    case "load": {
      const row = arrivalSummary(data, config).loads.find((l) => l.load.id === ref.id);
      return row ? { kind: "load", row } : missing;
    }
    case "account": {
      const a = idx.account.get(ref.id);
      if (!a) return missing;
      let debit = 0n;
      let credit = 0n;
      let lines = 0;
      const invs: string[] = [];
      for (const i of data.invoices)
        for (const p of i.postings)
          if (p.account === a.account) {
            lines++;
            debit += money(p.debit, base).minor;
            credit += money(p.credit, base).minor;
            if (!invs.includes(i.id)) invs.push(i.id);
          }
      return { kind: "account", account: a, lines, debit: { currency: base, minor: debit }, credit: { currency: base, minor: credit }, invoices: invs };
    }
    case "total":
      return traceTotal(data, config, ref.id) ?? missing;
  }
}

function bagOf(items: { amount: Money | null }[]): Money[] {
  const bag = new MoneyBag();
  for (const i of items) if (i.amount) bag.add(i.amount);
  return bag.list();
}

function traceTotal(data: EngineData, config: CustomerConfig, id: TotalId): TotalTrace | null {
  const line = config.thresholds.reviewLine;
  if (id.startsWith("open-receivables:") || id.startsWith("open-payables:")) {
    const currency = id.split(":")[1] ?? "";
    const direction = id.startsWith("open-receivables:") ? "receivable" : "payable";
    const open = data.invoices.filter((i) => i.direction === direction && !isZero(fromJson(i.payment.open)));
    const madeOf = open.filter((i) => i.type === "invoice" && i.payment.open.currency === currency).map((i) => ({ ref: `invoice:${i.id}`, amount: fromJson(i.payment.open) }));
    const credits = open.filter((i) => i.type === "credit_note");
    const otherCur = open.filter((i) => i.type === "invoice" && i.payment.open.currency !== currency);
    const leavesOut = [];
    if (credits.length) leavesOut.push({ what: "openCreditNotes", count: credits.length, amounts: bagOf(credits.map((i) => ({ amount: fromJson(i.payment.open) }))) });
    if (otherCur.length) leavesOut.push({ what: "otherCurrencies", count: otherCur.length, amounts: bagOf(otherCur.map((i) => ({ amount: fromJson(i.payment.open) }))) });
    return { kind: "total", id, value: bagOf(madeOf), madeOf, leavesOut, notListed: false };
  }
  if (id.startsWith("kind:")) {
    const [, kind, currency] = id.split(":") as [string, RecordKind, string];
    const madeOf =
      kind === "bankTransaction"
        ? data.bankTransactions.filter((t) => !currency || t.amount.currency === currency).map((t) => ({ ref: `transaction:${t.id}`, amount: fromJson(t.amount) }))
        : data.invoices.filter((i) => invoiceKind(i) === kind && (!currency || i.original.gross.currency === currency)).map((i) => ({ ref: `invoice:${i.id}`, amount: fromJson(i.original.gross) }));
    return { kind: "total", id, value: bagOf(madeOf), madeOf, leavesOut: [], notListed: false };
  }
  switch (id) {
    case "balance": {
      const base = data.summary.customer.base_currency;
      const madeOf = data.invoices.map((i) => ({ ref: `invoice:${i.id}`, amount: { currency: base, minor: i.postings.reduce((s, p) => s + money(p.debit, base).minor, 0n) } }));
      const fees = data.bankTransactions.filter((t) => t.match?.kind === "bank_fee");
      return {
        kind: "total",
        id,
        value: bagOf(madeOf),
        madeOf,
        leavesOut: [{ what: "bankMovements", count: data.bankTransactions.length, amounts: [] }, ...(fees.length ? [{ what: "bankFees", count: fees.length, amounts: bagOf(fees.map((t) => ({ amount: fromJson(t.amount) }))) }] : [])],
        notListed: false,
      };
    }
    case "duplicates-removed":
      return { kind: "total", id, value: data.summary.counts.duplicate_rows_removed, madeOf: [], leavesOut: [], notListed: true };
    case "unreviewed-model": {
      const list = data.invoices.filter((i) => i.classification.decided_by === "model" && i.classification.confidence >= line);
      return { kind: "total", id, value: list.length, madeOf: list.map((i) => ({ ref: `invoice:${i.id}`, amount: fromJson(i.booked.gross) })), leavesOut: [], notListed: false };
    }
    case "approximate-matches": {
      const list = data.bankTransactions.filter((t) => t.match?.decided_by === "fuzzy_reference");
      return { kind: "total", id, value: list.length, madeOf: list.map((t) => ({ ref: `transaction:${t.id}`, amount: fromJson(t.amount) })), leavesOut: [], notListed: false };
    }
    case "bank-unmatched": {
      const list = data.bankTransactions.filter((t) => !t.match);
      return { kind: "total", id, value: list.length, madeOf: list.map((t) => ({ ref: `transaction:${t.id}`, amount: fromJson(t.amount) })), leavesOut: [], notListed: false };
    }
  }
  return null;
}
