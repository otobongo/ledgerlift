// The answers file: an append-only list of versions, plus advisor notes and events.
// The latest version per decision counts. Undo goes back one version.
// Pure functions: the server does the file I/O, these decide what may be written.

import type { CustomerConfig } from "./config.ts";
import { can, roleOf } from "./config.ts";
import { questionAmount, type DataIndex } from "./indexes.ts";
import { bulkEligibility } from "./rules.ts";
import { checkDetail, type AnswerDetail } from "./pickers.ts";
import { PERSONAL_FIELDS, REVEAL_KINDS, fieldAccess } from "./visibility.ts";

export type VersionKind = "answer" | "bulk" | "undo";

export interface AnswerVersion {
  seq: number;
  decisionId: string;
  optionId: string | null;
  previousOptionId: string | null;
  userId: string;
  role: string;
  at: string;
  kind: VersionKind;
  bulkId?: string;
  note?: string;
  /** The second value some options need: the invoice or credit note chosen, or the VAT ID entered. */
  detail?: AnswerDetail;
}

export interface AdvisorNote {
  id: string;
  figure: string;
  text: string;
  userId: string;
  role: string;
  at: string;
}

export type EventKind = "handover" | "opened" | "signoff";

export interface AnswerEvent {
  kind: EventKind | "reveal";
  userId: string;
  role: string;
  at: string;
  /** Reveal events: which record ("partner:<id>", "transaction:<id>") and which data field was shown in full. */
  record?: string;
  field?: string;
}

export interface AnswersFile {
  format: 1;
  customer: string;
  /** Server write counter, +1 on every write. Missing in files written before it existed (read as 0). */
  rev?: number;
  versions: AnswerVersion[];
  notes: AdvisorNote[];
  events: AnswerEvent[];
}

/** True when `incoming` is strictly older than `held`: a lower revision, or the same revision with fewer entries. */
export function isOlderAnswers(incoming: AnswersFile, held: AnswersFile): boolean {
  const a = incoming.rev ?? 0;
  const b = held.rev ?? 0;
  if (a !== b) return a < b;
  const size = (f: AnswersFile) => f.versions.length + f.events.length + f.notes.length;
  return size(incoming) < size(held);
}

export function emptyAnswers(customer: string): AnswersFile {
  return { format: 1, customer, versions: [], notes: [], events: [] };
}

export interface DecisionState {
  decisionId: string;
  /** Current answer, null when open (never answered, or undone back to nothing). */
  optionId: string | null;
  versions: AnswerVersion[];
  latest: AnswerVersion | null;
  /** Options stacked by answers; undo pops one. */
  stack: (string | null)[];
}

export interface AnswersState {
  byDecision: Map<string, DecisionState>;
  answeredIds: Set<string>;
  handedOverAt: string | null;
  openedAt: string | null;
  signedAt: string | null;
  signedBy: { userId: string; role: string } | null;
  /** Decisions whose answer changed after the latest hand-over. */
  changedSinceHandover: string[];
  notes: AdvisorNote[];
  /** Advisor notes written after sign-off: listed on the signed version. */
  notesAfterSignOff: AdvisorNote[];
  /** Sign-off is possible once the books were handed over and while they are not signed. */
  canSignOff: boolean;
}

export function foldAnswers(file: AnswersFile): AnswersState {
  const byDecision = new Map<string, DecisionState>();
  for (const v of [...file.versions].sort((a, b) => a.seq - b.seq)) {
    let s = byDecision.get(v.decisionId);
    if (!s) {
      s = { decisionId: v.decisionId, optionId: null, versions: [], latest: null, stack: [] };
      byDecision.set(v.decisionId, s);
    }
    if (v.kind === "undo") s.stack.pop();
    else s.stack.push(v.optionId);
    s.optionId = s.stack.length ? s.stack[s.stack.length - 1] ?? null : null;
    s.versions.push(v);
    s.latest = v;
  }
  const last = (k: EventKind) => [...file.events].reverse().find((e) => e.kind === k) ?? null;
  const handover = last("handover");
  const signoff = last("signoff");
  const opened = last("opened");
  const answeredIds = new Set([...byDecision.values()].filter((s) => s.optionId !== null).map((s) => s.decisionId));
  const changedSinceHandover = handover
    ? [...byDecision.values()].filter((s) => s.versions.some((v) => v.at > handover.at)).map((s) => s.decisionId)
    : [];
  return {
    byDecision,
    answeredIds,
    handedOverAt: handover?.at ?? null,
    openedAt: opened && handover && opened.at >= handover.at ? opened.at : null,
    signedAt: signoff?.at ?? null,
    signedBy: signoff ? { userId: signoff.userId, role: signoff.role } : null,
    changedSinceHandover,
    notes: file.notes,
    notesAfterSignOff: signoff ? file.notes.filter((n) => n.at > signoff.at) : [],
    canSignOff: !!handover && !signoff,
  };
}

// --- Commands ---

export type Command =
  | { type: "answer"; decisionId: string; optionId: string; userId: string; note?: string; detail?: AnswerDetail }
  | { type: "bulk"; decisionIds: string[]; userId: string }
  | { type: "undo"; decisionId?: string; bulkId?: string; userId: string }
  | { type: "note"; figure: string; text: string; userId: string }
  | { type: "event"; kind: EventKind; userId: string; confirm?: boolean }
  | { type: "reveal"; record: string; field: string; userId: string };

export type CommandError =
  | "unknown_user"
  | "forbidden"
  | "frozen"
  | "unknown_decision"
  | "unknown_option"
  | "detail_required"
  | "unexpected_detail"
  | "unknown_record"
  | "invalid_detail"
  | "nothing_to_undo"
  | "not_confirmed"
  | "already_signed"
  | "not_handed_over"
  | "none_eligible"
  | "not_revealable";

export type CommandResult =
  | { ok: true; file: AnswersFile; accepted?: string[]; skipped?: { decisionId: string; reason: string }[] }
  | { ok: false; error: CommandError };

const NEEDS: Record<Command["type"], (c: Command) => Parameters<typeof can>[2] | null> = {
  answer: () => "answer",
  bulk: () => "bulkAccept",
  undo: () => "undo",
  note: () => "note",
  event: (c) => (c.type === "event" ? (c.kind === "handover" ? "handOver" : c.kind === "signoff" ? "signOff" : "markOpened") : "answer"),
  reveal: () => null,
};

/**
 * Decide a command against the current file. Returns the new file (never mutates the input).
 * Roles come from config by user id; the request never says which role it has.
 */
export function applyCommand(
  file: AnswersFile,
  cmd: Command,
  ctx: { config: CustomerConfig; idx: DataIndex; now: string; newId: () => string },
): CommandResult {
  const who = roleOf(ctx.config, cmd.userId);
  if (!who) return { ok: false, error: "unknown_user" };
  const needed = NEEDS[cmd.type](cmd);
  if (needed && !can(ctx.config, cmd.userId, needed)) return { ok: false, error: "forbidden" };
  const state = foldAnswers(file);
  const frozen = state.signedAt !== null;
  const base = { userId: cmd.userId, role: who.roleId, at: ctx.now };
  let seq = file.versions.reduce((m, v) => Math.max(m, v.seq), 0);
  const next = (): number => ++seq;

  switch (cmd.type) {
    case "answer": {
      if (frozen) return { ok: false, error: "frozen" };
      const d = ctx.idx.decision.get(cmd.decisionId);
      if (!d) return { ok: false, error: "unknown_decision" };
      if (!d.options.some((o) => o.id === cmd.optionId)) return { ok: false, error: "unknown_option" };
      const checked = checkDetail(ctx.idx, d, cmd.optionId, cmd.detail);
      if (!checked.ok) return { ok: false, error: checked.error };
      const prev = state.byDecision.get(d.id)?.optionId ?? null;
      const v: AnswerVersion = { seq: next(), decisionId: d.id, optionId: cmd.optionId, previousOptionId: prev, kind: "answer", ...base };
      if (cmd.note) v.note = cmd.note;
      if (checked.detail) v.detail = checked.detail;
      return { ok: true, file: { ...file, versions: [...file.versions, v] }, accepted: [d.id] };
    }
    case "bulk": {
      if (frozen) return { ok: false, error: "frozen" };
      const bulkId = ctx.newId();
      const added: AnswerVersion[] = [];
      const skipped: { decisionId: string; reason: string }[] = [];
      for (const id of [...new Set(cmd.decisionIds)]) {
        const d = ctx.idx.decision.get(id);
        if (!d) {
          skipped.push({ decisionId: id, reason: "unknown" });
          continue;
        }
        const e = bulkEligibility(d, ctx.config, state.answeredIds.has(id), questionAmount(ctx.idx, d).amount);
        if (!e.eligible || !d.suggested_option) {
          skipped.push({ decisionId: id, reason: e.reason ?? "noSuggestion" });
          continue;
        }
        added.push({ seq: next(), decisionId: id, optionId: d.suggested_option, previousOptionId: null, kind: "bulk", bulkId, ...base });
      }
      if (!added.length) return { ok: false, error: "none_eligible" };
      return { ok: true, file: { ...file, versions: [...file.versions, ...added] }, accepted: added.map((v) => v.decisionId), skipped };
    }
    case "undo": {
      if (frozen) return { ok: false, error: "frozen" };
      let targets: string[];
      if (cmd.bulkId) {
        // Undo a bulk action: every decision whose latest version is still from that bulk.
        targets = [...state.byDecision.values()].filter((s) => s.latest?.bulkId === cmd.bulkId && s.latest?.kind === "bulk").map((s) => s.decisionId);
      } else {
        const s = cmd.decisionId ? state.byDecision.get(cmd.decisionId) : undefined;
        if (cmd.decisionId && !ctx.idx.decision.has(cmd.decisionId)) return { ok: false, error: "unknown_decision" };
        targets = s && s.stack.length ? [s.decisionId] : [];
      }
      if (!targets.length) return { ok: false, error: "nothing_to_undo" };
      const added = targets.map((id): AnswerVersion => {
        const s = state.byDecision.get(id)!;
        const after = s.stack.length > 1 ? s.stack[s.stack.length - 2] ?? null : null;
        return { seq: next(), decisionId: id, optionId: after, previousOptionId: s.optionId, kind: "undo", ...base };
      });
      return { ok: true, file: { ...file, versions: [...file.versions, ...added] }, accepted: targets };
    }
    case "note": {
      const n: AdvisorNote = { id: ctx.newId(), figure: cmd.figure, text: cmd.text, ...base };
      return { ok: true, file: { ...file, notes: [...file.notes, n] } };
    }
    case "event": {
      if (cmd.kind === "signoff") {
        if (frozen) return { ok: false, error: "already_signed" };
        if (!state.handedOverAt) return { ok: false, error: "not_handed_over" };
        if (!cmd.confirm) return { ok: false, error: "not_confirmed" };
      } else if (cmd.kind === "handover") {
        if (frozen) return { ok: false, error: "frozen" };
      } else if (cmd.kind === "opened") {
        if (!state.handedOverAt) return { ok: false, error: "not_handed_over" };
      }
      return { ok: true, file: { ...file, events: [...file.events, { kind: cmd.kind, ...base }] } };
    }
    case "reveal": {
      // Allowed only for a field the role sees masked; recorded with who and when. Allowed after sign-off (a read).
      const [kind, id] = [cmd.record.slice(0, cmd.record.indexOf(":")), cmd.record.slice(cmd.record.indexOf(":") + 1)];
      const endpoint = REVEAL_KINDS[kind as keyof typeof REVEAL_KINDS];
      const field = endpoint ? PERSONAL_FIELDS[endpoint]?.[cmd.field] : undefined;
      if (!endpoint || !field || !id || fieldAccess(ctx.config, who.roleId, field) !== "mask") return { ok: false, error: "not_revealable" };
      const exists = endpoint === "partners" ? ctx.idx.partner.has(id) : ctx.idx.transaction.has(id);
      if (!exists) return { ok: false, error: "not_revealable" };
      return { ok: true, file: { ...file, events: [...file.events, { kind: "reveal", record: cmd.record, field: cmd.field, ...base }] } };
    }
  }
}
