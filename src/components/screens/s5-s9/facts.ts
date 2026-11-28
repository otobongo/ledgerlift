// What S5 to S9 need that the domain layer does not give yet. Pure functions over the engine data and the
// folded answers; nothing here reads a file or the network.
import type { AnswersState } from "@/domain/answers";
import { fromJson, type Money } from "@/domain/money";
import type { QueueItem } from "@/domain/queue";
import type { EngineData } from "@/domain/types";

export interface ChangeRow {
  decisionId: string;
  title: string;
  /** Option labels; null means open (no answer). */
  was: string | null;
  now: string | null;
  userId: string;
  at: string;
}

/** Answers that changed after the latest hand-over: the answer at hand-over time, the answer now, who and when. */
export function changesSinceHandover(data: EngineData, answers: AnswersState): ChangeRow[] {
  if (!answers.handedOverAt) return [];
  const label = (decisionId: string, optionId: string | null) => {
    if (!optionId) return null;
    return data.decisions.find((d) => d.id === decisionId)?.options.find((o) => o.id === optionId)?.label ?? optionId;
  };
  const rows: ChangeRow[] = [];
  for (const id of answers.changedSinceHandover) {
    const s = answers.byDecision.get(id);
    if (!s || !s.latest) continue;
    const stack: (string | null)[] = [];
    for (const v of s.versions) {
      if (v.at > answers.handedOverAt) break;
      if (v.kind === "undo") stack.pop();
      else stack.push(v.optionId);
    }
    const wasId = stack.length ? (stack[stack.length - 1] ?? null) : null;
    rows.push({
      decisionId: id,
      title: data.decisions.find((d) => d.id === id)?.title ?? id,
      was: label(id, wasId),
      now: label(id, s.optionId),
      userId: s.latest.userId,
      at: s.latest.at,
    });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

export interface VatRow {
  invoiceId: string;
  month: string;
  currency: string;
  net: Money;
  rate: number;
  vat: Money;
  gross: Money;
}

/** One row per invoice: month from the invoice date, amounts in the invoice's own currency. */
export function vatRows(data: EngineData): VatRow[] {
  return [...data.invoices]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((i) => ({
      invoiceId: i.id,
      month: i.date.slice(0, 7),
      currency: i.original.gross.currency,
      net: fromJson(i.original.net),
      rate: i.original.vat_rate_percent,
      vat: fromJson(i.original.vat),
      gross: fromJson(i.original.gross),
    }));
}

/** Questions with an amount first (listed currencies in config order, largest first), then those without. */
export function byAmountDesc(items: QueueItem[], currencyOrder: string[]): QueueItem[] {
  const rank = (c: string) => (currencyOrder.includes(c) ? currencyOrder.indexOf(c) : currencyOrder.length);
  return [...items].sort((a, b) => {
    if (!a.amount || !b.amount) return a.amount ? -1 : b.amount ? 1 : a.decision.id.localeCompare(b.decision.id);
    if (a.amount.currency !== b.amount.currency) return rank(a.amount.currency) - rank(b.amount.currency);
    const x = a.amount.minor < 0n ? -a.amount.minor : a.amount.minor;
    const y = b.amount.minor < 0n ? -b.amount.minor : b.amount.minor;
    return x === y ? a.decision.id.localeCompare(b.decision.id) : x > y ? -1 : 1;
  });
}
