import { emptyAnswers, foldAnswers } from "./answers";
import { answerEffect } from "./effects";
import { toDecimalString } from "./money";
import { CUSTOMER, fixtures, testConfig } from "../../tests/fixtures";

const data = fixtures();
const config = testConfig();

describe("what an answer changes", () => {
  it("account choice: from the booked account to the chosen one, no VAT change", () => {
    const inv = data.invoices.find((i) => i.id === "ER-L00122-01303")!;
    const e = answerEffect(data, config, null, "D0038", "6300")!;
    expect(e.changesVat).toBe(false);
    const m = e.moves[0]!;
    expect(m.kind).toBe("account");
    if (m.kind !== "account") return;
    expect(m.from.account).toBe(inv.classification.account);
    expect(m.to).toEqual({ account: "6300", name: "Sonstige betriebliche Aufwendungen" });
    expect(toDecimalString(m.amount)).toBe(inv.booked.net.amount);
  });

  it("headline: one fewer open question, and its amount leaves the open money", () => {
    const e = answerEffect(data, config, null, "D0038", "6300")!;
    expect(e.headline.openCount).toEqual({ from: 30, to: 29 });
    const from = e.headline.openAmount.from.find((x) => x.currency === "EUR")!;
    const to = e.headline.openAmount.to.find((x) => x.currency === "EUR")!;
    expect(from.minor - to.minor).toBe(2100497n);
  });

  it("changing an answer already given leaves the headline as it is", () => {
    const f = emptyAnswers(CUSTOMER);
    f.versions.push({ seq: 1, decisionId: "D0038", optionId: "6837", previousOptionId: null, userId: "finance-lead", role: "finance_lead", at: "2026-11-28T10:00:00Z", kind: "answer" });
    const e = answerEffect(data, config, foldAnswers(f), "D0038", "6300")!;
    expect(e.headline.openCount).toEqual({ from: 29, to: 29 });
  });

  it("rounding difference: export gross against booked gross; keeping the booking moves no money", () => {
    const keep = answerEffect(data, config, null, "D0001", "use_net_plus_vat")!;
    expect(keep.changesVat).toBe(true);
    expect(keep.noMoney).toBe(true);
    const m = keep.moves[0]!;
    expect(m.kind === "rounding" && toDecimalString(m.difference)).toBe("0.01");
    const take = answerEffect(data, config, null, "D0001", "use_export_gross")!;
    expect(take.noMoney).toBe(false);
    expect(take.moves[0]!.kind === "rounding" && take.moves[0]!.addsPosting).toBe(true);
    expect(take.engineEffect).toBe("Adds a 0.01 EUR rounding posting.");
  });

  it("partner questions move no money", () => {
    const e = answerEffect(data, config, null, "D0167", "enter")!;
    expect(e.noMoney).toBe(true);
    expect(e.moves[0]).toMatchObject({ kind: "partnerField", partnerId: "K00043", field: "vatId" });
    const c = answerEffect(data, config, null, "D0166", "DE")!;
    expect(c.changesVat).toBe(true);
    expect(c.moves[0]).toMatchObject({ kind: "partnerField", field: "country", from: null });
  });

  it("possible duplicate: shows both open balances and the combined one", () => {
    const e = answerEffect(data, config, null, "D0165", "merge")!;
    const m = e.moves[0]!;
    expect(m.kind).toBe("mergePartners");
    if (m.kind !== "mergePartners") return;
    expect(m.partnerIds).toEqual(["K00004", "K00161"]);
    expect(m.merges).toBe(true);
    expect(answerEffect(data, config, null, "D0165", "keep_both")!.moves[0]).toMatchObject({ merges: false });
  });

  it("bank questions name the transaction", () => {
    expect(answerEffect(data, config, null, "D0117", "leave_open")!.moves[0]).toMatchObject({ kind: "bankMatch", transactionId: "TX001335", leavesOpen: true });
    expect(answerEffect(data, config, null, "D0114", "pick_credit_note")!.moves[0]).toMatchObject({ kind: "refund", transactionId: "TX001358" });
    expect(answerEffect(data, config, null, "D0123", "refund")!.moves[0]).toMatchObject({ kind: "overpayment", invoiceId: "RE-2026-00874" });
  });

  it("returns null for an unknown question or option", () => {
    expect(answerEffect(data, config, null, "D9999", "x")).toBeNull();
    expect(answerEffect(data, config, null, "D0038", "9999")).toBeNull();
  });
});
