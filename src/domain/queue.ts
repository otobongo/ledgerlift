// S2 the question queue: grouped by partner, groups by money at stake, items by amount.
import type { AnswersState } from "./answers.ts";
import type { CustomerConfig } from "./config.ts";
import { indexData, invoicesOfDecision, partnerOfDecision, questionAmount } from "./indexes.ts";
import { MoneyBag, fromJson, type Money } from "./money.ts";
import { bulkEligibility, canChangeVat, type BulkBlockReason } from "./rules.ts";
import type { Decision, EngineData } from "./types.ts";

export interface QueueItem {
  decision: Decision;
  partnerId: string | null;
  amount: Money | null;
  /** The engine labels the amount with a currency that is not the invoice's. `amount` carries the invoice's. */
  currencyMismatch: boolean;
  /** The currency the engine put on the amount. */
  engineCurrency: string | null;
  canChangeVat: boolean;
  bulk: { eligible: boolean; reason: BulkBlockReason | null };
  answered: boolean;
  optionId: string | null;
  /** Other questions on the same invoice or transaction. */
  sharesRecordWith: string[];
  /** Advisor notes that point at this question or one of its records. */
  noteCount: number;
}

export interface QueueGroup {
  /** "partner:<id>" or "type:<type>" (no partner known) or "all" (flat order). */
  key: string;
  kind: "partner" | "type" | "all";
  partnerId: string | null;
  type: string | null;
  items: QueueItem[];
  /** All questions in the group, answered or not, so groups do not jump while answering. */
  total: Money[];
  open: Money[];
  openCount: number;
}

export type QueueOrder = "partner-money" | "money" | "type";

export interface QueueFilter {
  type?: string;
  partnerId?: string;
  canChangeVat?: boolean;
  status?: "open" | "answered";
}

function cmpAmountDesc(a: Money | null, b: Money | null, base: string): number {
  // Base currency amounts first, largest first; other currencies after; no amount last.
  const rank = (m: Money | null) => (m === null ? 2 : m.currency === base ? 0 : 1);
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (!a || !b) return 0;
  if (a.currency !== b.currency) return a.currency.localeCompare(b.currency);
  return a.minor === b.minor ? 0 : a.minor > b.minor ? -1 : 1;
}

export function queueItems(data: EngineData, config: CustomerConfig, answers: AnswersState | null): QueueItem[] {
  const idx = indexData(data);
  const byRecord = new Map<string, string[]>();
  for (const d of data.decisions) {
    const keys = new Set<string>();
    for (const r of d.references) {
      if (r.invoice) keys.add(`i:${r.invoice}`);
      if (r.transaction) keys.add(`t:${r.transaction}`);
    }
    for (const k of keys) byRecord.set(k, [...(byRecord.get(k) ?? []), d.id]);
  }
  return data.decisions.map((d) => {
    const recordKeys = d.references.flatMap((r) => [r.invoice ? `i:${r.invoice}` : null, r.transaction ? `t:${r.transaction}` : null]).filter((x): x is string => !!x);
    const shares = [...new Set(recordKeys.flatMap((k) => byRecord.get(k) ?? []))].filter((id) => id !== d.id);
    const state = answers?.byDecision.get(d.id);
    const answered = state?.optionId != null;
    const figures = new Set([`decision:${d.id}`, ...recordKeys.map((k) => (k.startsWith("i:") ? `invoice:${k.slice(2)}` : `transaction:${k.slice(2)}`))]);
    const qa = questionAmount(idx, d);
    return {
      decision: d,
      partnerId: partnerOfDecision(idx, d)?.id ?? null,
      amount: qa.amount ? fromJson(qa.amount) : null,
      currencyMismatch: qa.currencyMismatch,
      engineCurrency: qa.engineCurrency,
      canChangeVat: canChangeVat(d, config),
      bulk: bulkEligibility(d, config, answered, qa.amount),
      answered,
      optionId: state?.optionId ?? null,
      sharesRecordWith: shares,
      noteCount: answers?.notes.filter((n) => figures.has(n.figure)).length ?? 0,
    };
  });
}

export function filterItems(items: QueueItem[], f: QueueFilter): QueueItem[] {
  return items.filter(
    (i) =>
      (!f.type || i.decision.type === f.type) &&
      (!f.partnerId || i.partnerId === f.partnerId) &&
      (f.canChangeVat === undefined || i.canChangeVat === f.canChangeVat) &&
      (!f.status || (f.status === "answered") === i.answered),
  );
}

function sortItems(items: QueueItem[], base: string): QueueItem[] {
  return [...items].sort((a, b) => cmpAmountDesc(a.amount, b.amount, base) || a.decision.id.localeCompare(b.decision.id));
}

function makeGroup(key: string, kind: QueueGroup["kind"], partnerId: string | null, type: string | null, items: QueueItem[], base: string, order: string[]): QueueGroup {
  const total = new MoneyBag();
  const open = new MoneyBag();
  for (const i of items) {
    if (!i.amount) continue;
    total.add(i.amount);
    if (!i.answered) open.add(i.amount);
  }
  return { key, kind, partnerId, type, items: sortItems(items, base), total: total.list(order), open: open.list(order), openCount: items.filter((i) => !i.answered).length };
}

/**
 * Group and order the queue.
 * - partner-money (default): one group per partner; questions with no known partner are grouped by
 *   type. Groups ordered by total money at stake in the base currency, largest first; items by amount.
 * - money: one flat group, items by amount.
 * - type: one group per type in ranking.typeOrder (others after, by name); items by amount.
 */
export function buildQueue(items: QueueItem[], config: CustomerConfig, order: QueueOrder = config.ranking.default): QueueGroup[] {
  const base = config.currencies.base;
  const cur = config.currencies.display.map((c) => c.code);
  if (order === "money") return [makeGroup("all", "all", null, null, items, base, cur)];
  const buckets = new Map<string, QueueItem[]>();
  for (const i of items) {
    const key = order === "type" ? `type:${i.decision.type}` : i.partnerId ? `partner:${i.partnerId}` : `type:${i.decision.type}`;
    buckets.set(key, [...(buckets.get(key) ?? []), i]);
  }
  const groups = [...buckets.entries()].map(([key, list]) => {
    const isPartner = key.startsWith("partner:");
    return makeGroup(key, isPartner ? "partner" : "type", isPartner ? key.slice(8) : null, isPartner ? null : key.slice(5), list, base, cur);
  });
  if (order === "type") {
    const typeOrder = config.ranking.typeOrder ?? [];
    const pos = (t: string | null) => {
      const i = typeOrder.indexOf(t ?? "");
      return i === -1 ? 1e9 : i;
    };
    return groups.sort((a, b) => pos(a.type) - pos(b.type) || (a.type ?? "").localeCompare(b.type ?? ""));
  }
  const baseTotal = (g: QueueGroup) => g.total.find((m) => m.currency === base)?.minor ?? 0n;
  return groups.sort((a, b) => {
    const ta = baseTotal(a);
    const tb = baseTotal(b);
    if (ta !== tb) return ta > tb ? -1 : 1;
    if (a.items.length !== b.items.length) return b.items.length - a.items.length;
    return a.key.localeCompare(b.key);
  });
}

export interface QueueProgress {
  total: number;
  answered: number;
  open: number;
  openAmount: Money[];
  openCanChangeVat: number;
}

export function queueProgress(items: QueueItem[], config: CustomerConfig): QueueProgress {
  const bag = new MoneyBag();
  for (const i of items) if (!i.answered && i.amount) bag.add(i.amount);
  const answered = items.filter((i) => i.answered).length;
  return {
    total: items.length,
    answered,
    open: items.length - answered,
    openAmount: bag.list(config.currencies.display.map((c) => c.code)),
    openCanChangeVat: items.filter((i) => !i.answered && i.canChangeVat).length,
  };
}

/** Next open question after the given one, in queue order (wraps to the start). */
export function nextOpen(groups: QueueGroup[], afterId: string | null): string | null {
  const flat = groups.flatMap((g) => g.items);
  const start = afterId ? flat.findIndex((i) => i.decision.id === afterId) : -1;
  for (let k = 1; k <= flat.length; k++) {
    const item = flat[(start + k + flat.length) % flat.length];
    if (item && !item.answered && item.decision.id !== afterId) return item.decision.id;
  }
  return null;
}

export { invoicesOfDecision };
