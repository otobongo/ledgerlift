// S5 hand-over checks, S6 sign-off facts, and the stage status shown in the sidebar.
import { arrivalSummary } from "./arrival.ts";
import type { AnswersState } from "./answers.ts";
import type { CustomerConfig } from "./config.ts";
import { confidenceBand } from "./config.ts";
import { queueItems, queueProgress } from "./queue.ts";
import type { Money } from "./money.ts";
import type { EngineData } from "./types.ts";

export type CheckStatus = "verified" | "attention" | "failed";
export type CheckId = "booksBalance" | "loadsFinished" | "bankMatched" | "questions" | "vat" | "unreviewed";

export interface Check {
  id: CheckId;
  status: CheckStatus;
  /** Trace ref the line opens (S4). */
  trace: string | null;
  figures: Record<string, number | Money | Money[] | boolean>;
}

export type HandoverState = "notReady" | "ready" | "handedOver" | "opened" | "signed";

export interface HandoverReport {
  checks: Check[];
  /** Hand-over is blocked while a load is unfinished or the books do not balance. Open questions do not block. */
  blocked: boolean;
  blockers: CheckId[];
  unreviewed: {
    model: { invoiceId: string; confidence: number; band: string }[];
    approximate: { transactionId: string; confidence: number; band: string; inReference: boolean }[];
  };
  /** Word keys under words.notChecked: what this app does not check. */
  notChecked: string[];
  state: HandoverState;
  /** Sign-off needs a hand-over first (the server refuses it otherwise) and happens once. */
  canSignOff: boolean;
}

export const NOT_CHECKED = ["openingBalances", "filedVatReturns", "originalDocuments", "removedDuplicates"] as const;

export function handoverReport(data: EngineData, config: CustomerConfig, answers: AnswersState | null): HandoverReport {
  const a = arrivalSummary(data, config);
  const items = queueItems(data, config, answers);
  const progress = queueProgress(items, config);
  const line = config.thresholds.reviewLine;

  // Loads are finished when every load succeeded, or failed and was redone by a load that succeeded.
  const unfinished = a.loads.filter((l) => l.state === "running" || l.state === "waiting" || (l.state === "failed" && !a.loads.some((r) => r.load.id === l.retriedBy && r.state === "finished")));

  const model = data.invoices
    .filter((i) => i.classification.decided_by === "model" && i.classification.confidence >= line)
    .map((i) => ({ invoiceId: i.id, confidence: i.classification.confidence, band: confidenceBand(config, i.classification.confidence) }))
    .sort((x, y) => x.confidence - y.confidence || x.invoiceId.localeCompare(y.invoiceId));
  const approximate = data.bankTransactions
    .filter((t) => t.match?.decided_by === "fuzzy_reference")
    .map((t) => ({ transactionId: t.id, confidence: t.match!.confidence, band: confidenceBand(config, t.match!.confidence), inReference: t.match!.invoices.some((i) => t.reference.includes(i)) }))
    .sort((x, y) => x.confidence - y.confidence || x.transactionId.localeCompare(y.transactionId));

  const checks: Check[] = [
    { id: "booksBalance", status: a.balance.balanced ? "verified" : "failed", trace: "total:balance", figures: { debits: a.balance.debits, credits: a.balance.credits, balanced: a.balance.balanced, matchesEngine: a.balance.matchesEngine } },
    { id: "loadsFinished", status: unfinished.length ? "failed" : "verified", trace: a.failedLoad ? `load:${a.failedLoad.load.id}` : null, figures: { loads: a.loads.length, unfinished: unfinished.length, failedAndRedone: a.failedLoad?.retryFinished ?? false } },
    { id: "bankMatched", status: a.bank.unmatched ? "attention" : "verified", trace: "total:bank-unmatched", figures: { matched: a.bank.matched, unmatched: a.bank.unmatched, unmatchedIn: a.bank.unmatchedIn, unmatchedOut: a.bank.unmatchedOut } },
    { id: "questions", status: progress.open ? "attention" : "verified", trace: null, figures: { answered: progress.answered, open: progress.open, total: progress.total, openAmount: progress.openAmount } },
    { id: "vat", status: progress.openCanChangeVat ? "attention" : "verified", trace: null, figures: { open: progress.openCanChangeVat } },
    { id: "unreviewed", status: model.length + approximate.length ? "attention" : "verified", trace: "total:unreviewed-model", figures: { model: model.length, approximate: approximate.length } },
  ];
  const blockers = checks.filter((c) => c.status === "failed").map((c) => c.id);
  const blocked = blockers.length > 0;
  const state: HandoverState = answers?.signedAt ? "signed" : answers?.openedAt ? "opened" : answers?.handedOverAt ? "handedOver" : blocked ? "notReady" : "ready";
  return { checks, blocked, blockers, unreviewed: { model, approximate }, notChecked: [...NOT_CHECKED], state, canSignOff: answers?.canSignOff ?? false };
}

export interface StageStatus {
  arrived: { status: "loaded" | "attention" | "running"; failedAndRedone: boolean };
  questions: { open: number; total: number };
  handover: { state: HandoverState };
}

/** Sidebar stage statuses: one call, from the same logic as the screens. */
export function stageStatus(data: EngineData, config: CustomerConfig, answers: AnswersState | null): StageStatus {
  const a = arrivalSummary(data, config);
  const p = queueProgress(queueItems(data, config, answers), config);
  const h = handoverReport(data, config, answers);
  return {
    arrived: { status: a.anyLoadRunning ? "running" : a.balance.balanced && !h.blockers.includes("loadsFinished") ? "loaded" : "attention", failedAndRedone: a.failedLoad?.retryFinished ?? false },
    questions: { open: p.open, total: p.total },
    handover: { state: h.state },
  };
}
