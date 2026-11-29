import { foldAnswers, emptyAnswers, type AnswersFile } from "./answers";
import { indexData, partnerOfDecision } from "./indexes";
import { buildQueue, filterItems, nextOpen, queueItems, queueProgress } from "./queue";
import { CUSTOMER, fixtures, testConfig } from "../../tests/fixtures";

const data = fixtures();
const config = testConfig();
const items = queueItems(data, config, null);

function answered(ids: string[]): AnswersFile {
  const f = emptyAnswers(CUSTOMER);
  f.versions = ids.map((id, i) => ({ seq: i + 1, decisionId: id, optionId: data.decisions.find((d) => d.id === id)!.options[0]!.id, previousOptionId: null, userId: "finance-lead", role: "finance_lead", at: "2026-11-28T10:00:00Z", kind: "answer" as const }));
  return f;
}

describe("partner of a question", () => {
  const idx = indexData(data);
  it("comes from a partner reference, an invoice, or the invoice a transaction paid", () => {
    expect(partnerOfDecision(idx, data.decisions.find((d) => d.id === "D0167")!)?.id).toBe("K00043");
    expect(partnerOfDecision(idx, data.decisions.find((d) => d.id === "D0038")!)?.id).toBe(idx.invoice.get("ER-L00122-01303")!.partner_id);
    const over = data.decisions.find((d) => d.id === "D0123")!;
    expect(partnerOfDecision(idx, over)?.id).toBe(idx.invoice.get("RE-2026-00874")!.partner_id);
  });
  it("is null for a receipt nobody could match", () => {
    expect(partnerOfDecision(idx, data.decisions.find((d) => d.id === "D0117")!)).toBeNull();
  });
});

describe("queue order", () => {
  const groups = buildQueue(items, config, "partner-money");

  it("contains every question exactly once", () => {
    const ids = groups.flatMap((g) => g.items.map((i) => i.decision.id));
    expect(ids.sort()).toEqual(data.decisions.map((d) => d.id).sort());
  });

  it("groups by partner, and by type when no partner is known", () => {
    for (const g of groups) {
      if (g.kind === "partner") expect(g.items.every((i) => i.partnerId === g.partnerId)).toBe(true);
      else expect(g.items.every((i) => i.partnerId === null && i.decision.type === g.type)).toBe(true);
    }
    expect(groups.some((g) => g.key === "type:unmatched_receipt")).toBe(true);
  });

  it("orders groups by money at stake, largest first, and items by amount", () => {
    const eur = (g: (typeof groups)[number]) => g.total.find((m) => m.currency === "EUR")?.minor ?? 0n;
    for (let i = 1; i < groups.length; i++) expect(eur(groups[i - 1]!) >= eur(groups[i]!)).toBe(true);
    for (const g of groups)
      for (let i = 1; i < g.items.length; i++) {
        const a = g.items[i - 1]!.amount;
        const b = g.items[i]!.amount;
        if (a && b) expect(a.minor >= b.minor).toBe(true);
        if (!a) expect(b).toBeNull(); // no amount sorts last
      }
  });

  it("supports the flat and by-type orders", () => {
    const flat = buildQueue(items, config, "money");
    expect(flat).toHaveLength(1);
    expect(flat[0]!.items[0]!.decision.id).toBe("D0041"); // largest amount in the sample
    const byType = buildQueue(items, config, "type");
    expect(byType[0]!.type).toBe(config.ranking.typeOrder![0]);
    expect(byType[byType.length - 1]!.type).toBe("rounding_difference");
  });

  it("marks two questions on one record", () => {
    const r = items.find((i) => i.decision.id === "D0037")!;
    expect(r.sharesRecordWith).toContain("D0038");
  });
});

describe("filters and progress", () => {
  it("filters by type, partner, VAT and status", () => {
    expect(filterItems(items, { canChangeVat: true }).every((i) => ["rounding_difference", "missing_country"].includes(i.decision.type))).toBe(true);
    expect(filterItems(items, { type: "overpayment" })).toHaveLength(5);
    expect(filterItems(items, { partnerId: "K00043" }).map((i) => i.decision.id)).toEqual(["D0167"]);
    expect(filterItems(items, { status: "answered" })).toHaveLength(0);
  });

  it("counts answered and the money still open, and finds the next open question", () => {
    const state = foldAnswers(answered(["D0041", "D0001"]));
    const withAnswers = queueItems(data, config, state);
    const p = queueProgress(withAnswers, config);
    expect(p).toMatchObject({ total: 30, answered: 2, open: 28 });
    const before = queueProgress(items, config).openAmount.find((m) => m.currency === "EUR")!.minor;
    expect(p.openAmount.find((m) => m.currency === "EUR")!.minor).toBe(before - 2185599n - 1n);
    const groups = buildQueue(withAnswers, config, "money");
    expect(nextOpen(groups, null)).toBe("D0038");
    expect(nextOpen(groups, "D0038")).not.toBe("D0041");
  });

  it("returns null when nothing is open", () => {
    const all = foldAnswers(answered(data.decisions.map((d) => d.id)));
    expect(nextOpen(buildQueue(queueItems(data, config, all), config), null)).toBeNull();
  });
});

describe("currency of a question", () => {
  const usd = (id: string) => items.find((i) => i.decision.id === id)!;

  it("uses the invoice's currency when the engine label disagrees, and flags it", () => {
    for (const id of ["D0109", "D0123"]) {
      expect(usd(id).currencyMismatch).toBe(true);
      expect(usd(id).amount?.currency).toBe("USD");
      expect(usd(id).engineCurrency).toBe("EUR");
    }
    expect(items.filter((i) => i.currencyMismatch)).toHaveLength(2);
    expect(usd("D0041").currencyMismatch).toBe(false);
    expect(usd("D0041").amount?.currency).toBe("EUR");
  });

  it("keeps EUR and USD apart in group totals and in the open sum", () => {
    const groups = buildQueue(items, config, "partner-money");
    const g = groups.find((x) => x.items.some((i) => i.decision.id === "D0123"))!;
    expect(g.open.find((m) => m.currency === "USD")!.minor).toBeGreaterThanOrEqual(1001n);
    const eurTotal = queueProgress(items, config).openAmount.find((m) => m.currency === "EUR")!.minor;
    const eurByHand = items.filter((i) => i.amount?.currency === "EUR").reduce((s, i) => s + i.amount!.minor, 0n);
    expect(eurTotal).toBe(eurByHand);
    expect(queueProgress(items, config).openAmount.some((m) => m.currency === "USD")).toBe(true);
  });

  it("blocks bulk accept for a USD question even when the number is under the EUR limit", () => {
    expect(usd("D0123").bulk).toEqual({ eligible: false, reason: "otherCurrency" });
  });
});
