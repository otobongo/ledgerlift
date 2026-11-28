// What an answer changes, per question type, before it is saved (S3 "What this changes").
// Uses only fields in the data. Where the engine's own effect text is the only source, it is passed on verbatim.
import type { AnswersState } from "./answers.ts";
import type { CustomerConfig } from "./config.ts";
import { indexData, invoicesOfDecision, questionAmount } from "./indexes.ts";
import { MoneyBag, fromJson, sub, type Money } from "./money.ts";
import { canChangeVat } from "./rules.ts";
import type { Decision, EngineData } from "./types.ts";

export type Move =
  | { kind: "account"; invoiceId: string; from: { account: string; name: string }; to: { account: string; name: string }; amount: Money; unchanged: boolean }
  | { kind: "rounding"; invoiceId: string; bookedGross: Money; exportGross: Money; difference: Money; addsPosting: boolean }
  | { kind: "bankMatch"; transactionId: string; amount: Money; leavesOpen: boolean }
  | { kind: "overpayment"; transactionId: string | null; invoiceId: string | null; excess: Money | null }
  | { kind: "refund"; transactionId: string; amount: Money }
  | { kind: "partnerField"; partnerId: string; field: "vatId" | "country"; from: string | null }
  | { kind: "mergePartners"; partnerIds: string[]; open: { partnerId: string; amounts: Money[] }[]; combined: Money[]; merges: boolean }
  | { kind: "unknown" };

export interface AnswerEffect {
  decisionId: string;
  optionId: string;
  type: string;
  /** The engine's own sentence for this option, verbatim. */
  engineEffect: string;
  changesVat: boolean;
  /** True when the answer moves no money (partner data, or "as booked now"). */
  noMoney: boolean;
  moves: Move[];
  headline: {
    openCount: { from: number; to: number };
    openAmount: { from: Money[]; to: Money[] };
  };
}

/** Options that keep the books as they are, by question type. Engine option ids, stated once. */
const KEEPS_BOOKS: Record<string, string[]> = {
  rounding_difference: ["use_net_plus_vat"],
  unmatched_receipt: ["leave_open"],
  possible_duplicate_partner: ["keep_both"],
};

export function answerEffect(data: EngineData, config: CustomerConfig, answers: AnswersState | null, decisionId: string, optionId: string): AnswerEffect | null {
  const idx = indexData(data);
  const d = idx.decision.get(decisionId);
  const option = d?.options.find((o) => o.id === optionId);
  if (!d || !option) return null;
  const moves = movesFor(idx, d, optionId);
  const order = config.currencies.display.map((c) => c.code);

  // Headline: open questions and money still open, before and after this answer.
  const answered = answers?.answeredIds ?? new Set<string>();
  const before = new MoneyBag();
  const after = new MoneyBag();
  let openBefore = 0;
  for (const x of data.decisions) {
    if (answered.has(x.id)) continue;
    openBefore++;
    const amt = questionAmount(idx, x).amount;
    if (amt) {
      before.add(amt);
      if (x.id !== d.id) after.add(amt);
    }
  }
  for (const m of before.list()) if (!after.has(m.currency)) after.add({ currency: m.currency, minor: 0n });
  const wasOpen = !answered.has(d.id);
  const noMoney =
    !d.amount_affected ||
    (KEEPS_BOOKS[d.type]?.includes(optionId) ?? false) ||
    moves.every((m) => m.kind === "partnerField" || m.kind === "mergePartners" || (m.kind === "account" && m.unchanged));

  return {
    decisionId: d.id,
    optionId,
    type: d.type,
    engineEffect: option.effect,
    changesVat: canChangeVat(d, config),
    noMoney,
    moves,
    headline: {
      openCount: { from: openBefore, to: wasOpen ? openBefore - 1 : openBefore },
      openAmount: { from: before.list(order), to: wasOpen ? after.list(order) : before.list(order) },
    },
  };
}

function movesFor(idx: ReturnType<typeof indexData>, d: Decision, optionId: string): Move[] {
  const invoices = invoicesOfDecision(idx, d);
  const txId = d.references.find((r) => r.transaction)?.transaction ?? null;
  const tx = txId ? idx.transaction.get(txId) ?? null : null;
  switch (d.type) {
    case "uncertain_classification": {
      const inv = idx.invoice.get(d.references.find((r) => r.invoice)?.invoice ?? "");
      if (!inv) return [{ kind: "unknown" }];
      const toAcc = idx.account.get(optionId);
      const from = { account: inv.classification.account, name: inv.classification.account_name };
      const to = { account: optionId, name: toAcc?.name ?? d.options.find((o) => o.id === optionId)?.label ?? optionId };
      return [{ kind: "account", invoiceId: inv.id, from, to, amount: fromJson(inv.booked.net), unchanged: from.account === to.account }];
    }
    case "rounding_difference": {
      const inv = invoices[0];
      const latest = inv?.history[inv.history.length - 1];
      if (!inv || !latest) return [{ kind: "unknown" }];
      const bookedGross = fromJson(inv.booked.gross);
      const exportGross = fromJson(latest.gross_in_export);
      const comparable = bookedGross.currency === exportGross.currency;
      return [
        {
          kind: "rounding",
          invoiceId: inv.id,
          bookedGross,
          exportGross,
          difference: comparable ? sub(exportGross, bookedGross) : fromJson(questionAmount(idx, d).amount ?? inv.booked.gross),
          addsPosting: !(KEEPS_BOOKS.rounding_difference ?? []).includes(optionId),
        },
      ];
    }
    case "unmatched_receipt":
      return tx ? [{ kind: "bankMatch", transactionId: tx.id, amount: fromJson(tx.amount), leavesOpen: (KEEPS_BOOKS.unmatched_receipt ?? []).includes(optionId) }] : [{ kind: "unknown" }];
    case "overpayment":
      return [{ kind: "overpayment", transactionId: tx?.id ?? null, invoiceId: invoices[0]?.id ?? null, excess: questionAmount(idx, d).amount ? fromJson(questionAmount(idx, d).amount!) : null }];
    case "unexplained_refund":
      return tx ? [{ kind: "refund", transactionId: tx.id, amount: fromJson(tx.amount) }] : [{ kind: "unknown" }];
    case "malformed_vat_id":
    case "missing_country": {
      const p = idx.partner.get(d.references.find((r) => r.partner)?.partner ?? "");
      if (!p) return [{ kind: "unknown" }];
      return d.type === "malformed_vat_id" ? [{ kind: "partnerField", partnerId: p.id, field: "vatId", from: p.vat_id || null }] : [{ kind: "partnerField", partnerId: p.id, field: "country", from: p.country }];
    }
    case "possible_duplicate_partner": {
      const ids = d.references.map((r) => r.partner).filter((x): x is string => !!x);
      const all = new MoneyBag();
      const open = ids.map((pid) => {
        const bag = new MoneyBag();
        for (const inv of idx.data.invoices) if (inv.partner_id === pid && inv.type === "invoice") bag.add(inv.payment.open);
        for (const m of bag.list()) all.add(m);
        return { partnerId: pid, amounts: bag.list() };
      });
      const merges = !(KEEPS_BOOKS.possible_duplicate_partner ?? []).includes(optionId);
      return [{ kind: "mergePartners", partnerIds: ids, open, combined: all.list(), merges }];
    }
    default:
      return [{ kind: "unknown" }];
  }
}
