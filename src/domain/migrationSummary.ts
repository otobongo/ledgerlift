// S1 Summary tab: five or six plain questions about the migration, each with an answer and a status.
// Returns word keys and figures only (under s1.sum); the screen turns them into sentences.
import type { ArrivalSummary, LoadRow } from "./arrival.ts";
import { abs, sub, type Money } from "./money.ts";
import type { OpenItemPositions, PositionGroup } from "./positions.ts";
import type { QueueProgress } from "./queue.ts";

export type SummaryTone = "verified" | "attention" | "failed" | "notFinal";
export type SummaryRowId = "arrived" | "wrong" | "balance" | "payments" | "sure" | "left" | "owed" | "owe" | "questions";
/** Section of the Details tab a row points to. */
export type SummarySection = "rows" | "loads" | "balance" | "decided";

/** A figure in a sentence. `trace` opens its source; `label` is the word (s1.sum.label) that names the figure. */
export type SummarySlot =
  | { type: "count"; value: number; trace?: string; label?: string; questions?: true }
  | { type: "money"; value: Money; trace?: string; label?: string }
  /** One amount per currency, never added together. `trace` is a prefix: the currency completes it. */
  | { type: "moneys"; list: Money[]; trace?: string; label?: string }
  | { type: "phrase"; phrase: SummaryPhrase };

/** A sentence or clause: `key` under s1.sum, `count` picks one or other. */
export interface SummaryPhrase {
  key: string;
  count?: number;
  slots: Record<string, SummarySlot>;
}

export interface SummaryRow {
  id: SummaryRowId;
  answer: SummaryPhrase[];
  /** Null for a row that states a figure there is nothing to judge about. */
  tone: SummaryTone | null;
  /** Full word key of the status word. */
  status: string | null;
  section: SummarySection | null;
}

const INVOICE_KINDS: string[] = ["salesInvoice", "supplierInvoice", "creditNote"];

const n = (value: number, extra: { trace?: string; label?: string; questions?: true } = {}): SummarySlot => ({ type: "count", value, ...extra });
const say = (key: string, slots: Record<string, SummarySlot> = {}, count?: number): SummaryPhrase => ({ key, slots, ...(count === undefined ? {} : { count }) });
const nest = (phrase: SummaryPhrase): SummarySlot => ({ type: "phrase", phrase });
/** "none are ..." at zero, otherwise "{n} is/are ...". */
const clause = (key: string, value: number, extra: { trace?: string; label?: string } = {}): SummarySlot =>
  nest(value === 0 ? say(`${key}None`) : say(key, { n: n(value, extra) }, value));

function arrivedRow(a: ArrivalSummary): SummaryRow {
  const { read, duplicatesRemoved, keptAsVersions, rejected } = a.rows;
  const invoices = a.kinds.filter((k) => INVOICE_KINDS.includes(k.kind)).reduce((s, k) => s + k.loaded, 0);
  const left = read - duplicatesRemoved - keptAsVersions - rejected;
  const adds = left === invoices;
  return {
    id: "arrived",
    answer: [
      say("arrived.read", { read: n(read) }, read),
      say("arrived.breakdown", {
        dups: clause("arrived.dups", duplicatesRemoved, { trace: "total:duplicates-removed", label: "duplicates" }),
        versions: clause("arrived.versions", keptAsVersions),
        rejected: clause("arrived.rejected", rejected),
      }),
      adds ? say("arrived.leaves", { invoices: n(invoices) }, invoices) : say("arrived.off", { invoices: n(invoices), by: n(Math.abs(left - invoices)) }, invoices),
    ],
    tone: adds && rejected === 0 ? "verified" : "attention",
    status: !adds ? "s1.sum.status.doesNotAdd" : rejected > 0 ? "status.attention" : "s1.sum.status.adds",
    section: "rows",
  };
}

type Retry = "finished" | "notFinished" | "none";

/** A failed load is redone when some load in its chain of retries finished. */
function retryOf(id: string, loads: LoadRow[], seen = new Set<string>()): Retry {
  seen.add(id);
  const retries = loads.filter((l) => l.retryOf === id && !seen.has(l.load.id));
  if (!retries.length) return "none";
  return retries.some((r) => r.state === "finished" || (r.state === "failed" && retryOf(r.load.id, loads, seen) === "finished")) ? "finished" : "notFinished";
}

function wrongRow(a: ArrivalSummary): SummaryRow {
  const loads = a.loads;
  const total = loads.length;
  const row = (answer: SummaryPhrase[], tone: SummaryTone, status: string): SummaryRow => ({ id: "wrong", answer, tone, status, section: total ? "loads" : null });
  if (!total) return row([say("wrong.noLoads")], "attention", "status.attention");

  const failed = loads.filter((l) => l.state === "failed");
  const failedIds = new Set(failed.map((l) => l.load.id));
  const pending = loads.filter((l) => l.state === "running" || l.state === "waiting");
  if (!failed.length) {
    if (!pending.length) return row([say("wrong.allFinished", { loads: n(total) }, total)], "verified", "status.finished");
    return row([say("wrong.finished", { done: n(total - pending.length), loads: n(total) }, total), say("wrong.pending", { n: n(pending.length) }, pending.length)], "notFinal", "status.running");
  }

  const booked = failed.filter((l) => l.recordsBooked > 0 || l.versionsRead > 0).length;
  const retries = failed.map((l) => retryOf(l.load.id, loads));
  const count = (r: Retry) => retries.filter((x) => x === r).length;
  const resolved = booked === 0 && count("finished") === failed.length;
  const one = failed.length === 1;
  const answer = [say("wrong.failed", { failed: n(failed.length, one ? { trace: `load:${failed[0]!.load.id}`, label: "failedLoad" } : {}), loads: n(total) }, total)];
  if (one) {
    if (resolved) answer.push(say("wrong.oneResolved"));
    else answer.push(say(booked ? "wrong.oneBooked" : "wrong.oneBookedNothing"), say({ finished: "wrong.oneRetried", notFinished: "wrong.oneRetryOpen", none: "wrong.oneNotRetried" }[retries[0]!]));
  } else if (resolved) {
    answer.push(say("wrong.manyResolved"));
  } else {
    answer.push(booked ? say("wrong.manyBooked", { n: n(booked) }, booked) : say("wrong.manyBookedNothing"));
    for (const [key, r] of [["wrong.manyRetried", "finished"], ["wrong.manyRetryOpen", "notFinished"], ["wrong.manyNotRetried", "none"]] as const)
      if (count(r)) answer.push(say(key, { n: n(count(r)) }, count(r)));
  }
  // Loads that are not the retry of a failed one and have not finished either.
  const others = pending.filter((l) => !l.retryOf || !failedIds.has(l.retryOf)).length;
  if (others) answer.push(say("wrong.pending", { n: n(others) }, others));
  if (!resolved) return row(answer, "failed", "status.failed");
  return pending.length ? row(answer, "notFinal", "status.running") : row(answer, "verified", "s1.sum.status.resolved");
}

function balanceRow(a: ArrivalSummary): SummaryRow {
  const { debits, credits, balanced } = a.balance;
  const m = (value: Money, label: string): SummarySlot => ({ type: "money", value, trace: "total:balance", label });
  return {
    id: "balance",
    answer: [balanced ? say("balance.equal", { amount: m(debits, "both") }) : say("balance.off", { debits: m(debits, "debits"), credits: m(credits, "credits"), difference: { type: "money", value: abs(sub(debits, credits)) } })],
    tone: balanced ? "verified" : "attention",
    status: balanced ? "status.balanced" : "status.notBalanced",
    section: "balance",
  };
}

function paymentsRow(a: ArrivalSummary): SummaryRow {
  const { loaded, matched, unmatched } = a.bank;
  const row = (answer: SummaryPhrase[], ok: boolean): SummaryRow => ({ id: "payments", answer, tone: ok ? "verified" : "attention", status: ok ? "s1.sum.status.allMatched" : "status.attention", section: null });
  if (!loaded) return row([say("payments.empty")], false);
  const all = n(loaded, { trace: "total:kind:bankTransaction", label: "bank" });
  if (!unmatched) return row([say("payments.all", { loaded: all }, loaded)], true);
  return row([say("payments.matched", { matched: n(matched), loaded: all }, matched), say("payments.unmatched", { unmatched: n(unmatched, { trace: "total:bank-unmatched", label: "unmatched" }) }, unmatched)], false);
}

/** `mine`: the reader answers the questions, so they are "your questions"; another role reads "the questions". */
function sureRow(a: ArrivalSummary, mine: boolean): SummaryRow {
  const find = (area: string, by: string) => a.decidedBy.find((r) => r.area === area && r.by === by);
  const rule = find("classification", "rule")?.count ?? 0;
  const model = find("classification", "model");
  const person = find("classification", "person")?.count ?? 0;
  const approx = find("bankMatch", "approximate");
  const guessed = model?.count ?? 0;

  const total = rule + guessed + person;
  const answer = [say(person ? "sure.totalPerson" : "sure.total", { total: n(total) }, total), rule ? say("sure.rule", { n: n(rule) }, rule) : say("sure.ruleNone")];
  const who = mine ? "Yours" : "";
  if (model && guessed) {
    const { sentAsQuestions: sent, notSentForReview: notSent, belowNotSent: below } = model;
    const figure = { trace: "total:unreviewed-model", label: "unreviewedModel" };
    if (guessed === 1) {
      answer.push(say(sent ? `sure.oneSent${who}` : notSent ? `sure.oneNotSent${who}` : "sure.oneBelow"));
    } else {
      const parts = [clause(`sure.sent${who}`, sent), ...(notSent ? [clause(`sure.notSent${who}`, notSent, figure)] : []), ...(below ? [clause("sure.below", below)] : [])];
      const [first, second, third] = parts;
      const of = n(guessed);
      if (third) answer.push(say("sure.guessThree", { model: of, first: first!, second: second!, third }));
      else if (second) answer.push(say("sure.guessTwo", { model: of, first: first!, second }));
      else answer.push(say("sure.guessOne", { model: of, first: first! }));
    }
  } else answer.push(say("sure.guessNone"));
  if (person) answer.push(say("sure.person", { n: n(person) }, person));
  // Bookings by a rule or a person under the review line, so an Attention status is never unexplained.
  const ruleBelow = a.decidedBy.filter((r) => r.area === "classification" && r.by !== "model").reduce((s, r) => s + r.belowReviewLine, 0);
  if (ruleBelow) answer.push(say("sure.ruleBelow", { n: n(ruleBelow) }, ruleBelow));
  const matchBelow = a.decidedBy.filter((r) => r.area === "bankMatch").reduce((s, r) => s + r.belowReviewLine, 0);

  if (approx?.count) {
    const notSent = approx.notSentForReview;
    const asked = approx.count - notSent;
    // The trace lists every approximate match, so it opens only when the number is all of them.
    if (notSent) answer.push(say("sure.approx", { n: n(notSent, notSent === approx.count ? { trace: "total:approximate-matches", label: "approximate" } : {}) }, notSent));
    if (asked) answer.push(say("sure.approxAsked", { n: n(asked) }, asked));
  } else answer.push(say("sure.approxNone"));
  if (matchBelow) answer.push(say("sure.matchBelow", { n: n(matchBelow) }, matchBelow));

  const attention = a.decidedBy.some((r) => r.notSentForReview > 0 || r.belowReviewLine > 0);
  return { id: "sure", answer, tone: attention ? "attention" : "verified", status: attention ? "status.attention" : "s1.sum.status.clear", section: "decided" };
}

function leftRow(p: QueueProgress): SummaryRow {
  if (p.open > 0)
    return { id: "left", answer: [say("left.open", { open: n(p.open, { questions: true }), answered: n(p.answered) }, p.open)], tone: "attention", status: "s1.sum.status.waiting", section: null };
  return { id: "left", answer: [say(p.total ? "left.done" : "left.none")], tone: "verified", status: p.total ? "status.answered" : "s1.sum.status.clear", section: null };
}

/** The Summary tab's rows, in order. `progress` is null for a role without the questions screen: no last row. */
export function migrationSummary(a: ArrivalSummary, progress: QueueProgress | null): SummaryRow[] {
  const rows = [arrivedRow(a), wrongRow(a), balanceRow(a), paymentsRow(a), sureRow(a, progress !== null)];
  return progress ? [...rows, leftRow(progress)] : rows;
}

/** What is owed: the balance after credit notes and overpayments, and the open invoices it comes from where the two differ. */
function owedRow(id: "owed" | "owe", g: PositionGroup, trace: string): SummaryRow {
  const row = (answer: SummaryPhrase[]): SummaryRow => ({ id, answer, tone: null, status: null, section: null });
  if (!g.steps.length) return row([say(`${id}.none`)]);
  const balance = g.steps.map((s) => s.balance);
  const gross = g.steps.map((s) => s.invoices);
  const less = g.steps.some((s) => s.credits.minor !== 0n || s.overpaid.minor !== 0n);
  const open: SummarySlot = { type: "moneys", list: gross, trace, label: "openInvoices" };
  if (!less) return row([say("owed.plain", { amount: open })]);
  return row([say("owed.net", { amount: { type: "moneys", list: balance } }), say("owed.gross", { amount: open })]);
}

/**
 * The overview's rows for a role that only needs to know whether the move worked. Same checks as the Summary tab, so
 * the two cannot disagree. A failed load that was redone is not told here; one that was not redone or still runs is.
 */
export function overviewSummary(a: ArrivalSummary, positions: OpenItemPositions, p: QueueProgress): SummaryRow[] {
  const arrived = arrivedRow(a);
  const loads = wrongRow(a);
  const invoices = a.kinds.filter((k) => INVOICE_KINDS.includes(k.kind)).reduce((s, k) => s + k.loaded, 0);
  const plain = [say("overview.arrived", { invoices: n(invoices), bank: n(a.bank.loaded), rejected: clause("arrived.rejected", a.rows.rejected) })];
  const loadsBad = a.loads.length > 0 && loads.tone !== "verified";
  const rows: SummaryRow[] = [
    { ...arrived, answer: [...plain, ...(arrived.status === "s1.sum.status.doesNotAdd" ? arrived.answer.slice(2) : []), ...(loadsBad ? loads.answer : [])], ...(loadsBad ? { tone: loads.tone, status: loads.status } : {}) },
    balanceRow(a),
    owedRow("owed", positions.receivables, "total:open-receivables:"),
    owedRow("owe", positions.payables, "total:open-payables:"),
    paymentsRow(a),
    {
      id: "questions",
      answer: [p.total ? say("overview.questions", { answered: n(p.answered), total: n(p.total) }, p.total) : say("left.none")],
      tone: p.open ? "attention" : "verified",
      status: p.open ? "s1.sum.status.waitingAnswers" : p.total ? "status.answered" : "s1.sum.status.clear",
      section: null,
    },
  ];
  return rows.map((r) => ({ ...r, section: null }));
}
