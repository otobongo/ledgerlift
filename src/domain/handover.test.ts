import { emptyAnswers, foldAnswers, type AnswersFile } from "./answers";
import { handoverReport, stageStatus } from "./handover";
import { CUSTOMER, fixtures, testConfig } from "../../tests/fixtures";

const config = testConfig();

function withEvents(...kinds: ("handover" | "opened" | "signoff")[]): AnswersFile {
  const f = emptyAnswers(CUSTOMER);
  f.events = kinds.map((kind, i) => ({ kind, userId: "finance-lead", role: "finance_lead", at: `2026-11-28T1${i}:00:00Z` }));
  return f;
}

describe("hand-over checks on the fixtures", () => {
  const data = fixtures();
  const r = handoverReport(data, config, null);
  const check = (id: string) => r.checks.find((c) => c.id === id)!;

  it("books balance and loads finished (the failed load was redone)", () => {
    expect(check("booksBalance").status).toBe("verified");
    expect(check("loadsFinished")).toMatchObject({ status: "verified", figures: { failedAndRedone: true, unfinished: 0 } });
  });

  it("bank, questions and VAT need attention but do not block", () => {
    expect(check("bankMatched")).toMatchObject({ status: "attention", figures: { unmatched: data.bankTransactions.filter((t) => !t.match).length } });
    expect(check("questions")).toMatchObject({ status: "attention", figures: { open: 30, answered: 0 } });
    expect(check("vat").figures.open).toBe(data.decisions.filter((d) => ["rounding_difference", "missing_country"].includes(d.type)).length);
    expect(r.blocked).toBe(false);
    expect(r.state).toBe("ready");
  });

  it("lists the unreviewed engine decisions, least sure first", () => {
    expect(r.unreviewed.model.every((m) => m.confidence >= 0.8)).toBe(true);
    expect(r.unreviewed.approximate.length).toBe(data.bankTransactions.filter((t) => t.match?.decided_by === "fuzzy_reference").length);
    const c = r.unreviewed.approximate.map((a) => a.confidence);
    expect([...c].sort((a, b) => a - b)).toEqual(c);
  });

  it("names what is not checked here", () => {
    expect(r.notChecked).toEqual(["openingBalances", "filedVatReturns", "originalDocuments", "removedDuplicates"]);
    for (const k of r.notChecked) expect(config.words.notChecked).toHaveProperty(k);
  });

  it("moves through handed over, opened, signed", () => {
    expect(handoverReport(data, config, foldAnswers(withEvents("handover"))).state).toBe("handedOver");
    expect(handoverReport(data, config, foldAnswers(withEvents("handover", "opened"))).state).toBe("opened");
    expect(handoverReport(data, config, foldAnswers(withEvents("handover", "opened", "signoff"))).state).toBe("signed");
  });

  it("can sign off only after a hand-over and before signing", () => {
    expect(handoverReport(data, config, null).canSignOff).toBe(false);
    expect(handoverReport(data, config, foldAnswers(withEvents("handover"))).canSignOff).toBe(true);
    expect(handoverReport(data, config, foldAnswers(withEvents("handover", "signoff"))).canSignOff).toBe(false);
  });
});

describe("hand-over is blocked", () => {
  it("when a failed load was not redone", () => {
    const data = fixtures();
    data.summary.loads = data.summary.loads.filter((l) => !l.retry_of);
    const r = handoverReport(data, config, null);
    expect(r.blocked).toBe(true);
    expect(r.blockers).toEqual(["loadsFinished"]);
    expect(r.state).toBe("notReady");
  });

  it("when the books do not balance", () => {
    const data = fixtures();
    data.invoices[0]!.postings[0]!.debit = "1.00";
    const r = handoverReport(data, config, null);
    expect(r.blockers).toContain("booksBalance");
    expect(stageStatus(data, config, null).arrived.status).toBe("attention");
  });
});

describe("sidebar stage status", () => {
  it("comes from the same logic as the screens", () => {
    const s = stageStatus(fixtures(), config, null);
    expect(s).toEqual({ arrived: { status: "loaded", failedAndRedone: true }, questions: { open: 30, total: 30 }, handover: { state: "ready" } });
  });
});
