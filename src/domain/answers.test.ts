import { applyCommand, emptyAnswers, foldAnswers, type AnswersFile, type Command } from "./answers";
import { indexData } from "./indexes";
import { CUSTOMER, fixtures, testConfig } from "../../tests/fixtures";

const config = testConfig();
const idx = indexData(fixtures());
let clock = 0;
let ids = 0;
const ctx = () => ({ config, idx, now: `2026-11-28T10:${String(clock++).padStart(2, "0")}:00.000Z`, newId: () => `id${ids++}` });

function run(file: AnswersFile, ...cmds: Command[]): AnswersFile {
  return cmds.reduce((f, c) => {
    const r = applyCommand(f, c, ctx());
    if (!r.ok) throw new Error(r.error);
    return r.file;
  }, file);
}
const FL = "finance-lead";
const start = () => emptyAnswers(CUSTOMER);

describe("answers are versions; the latest counts", () => {
  it("records who, role, time and the previous answer", () => {
    const f = run(start(), { type: "answer", decisionId: "D0038", optionId: "6837", userId: FL }, { type: "answer", decisionId: "D0038", optionId: "6300", userId: FL });
    expect(f.versions).toHaveLength(2);
    expect(f.versions[1]).toMatchObject({ seq: 2, decisionId: "D0038", optionId: "6300", previousOptionId: "6837", userId: FL, role: "finance_lead", kind: "answer" });
    expect(foldAnswers(f).byDecision.get("D0038")!.optionId).toBe("6300");
  });

  it("undo goes back one version, then to unanswered, then refuses", () => {
    let f = run(start(), { type: "answer", decisionId: "D0038", optionId: "6837", userId: FL }, { type: "answer", decisionId: "D0038", optionId: "6300", userId: FL });
    f = run(f, { type: "undo", decisionId: "D0038", userId: FL });
    expect(foldAnswers(f).byDecision.get("D0038")!.optionId).toBe("6837");
    expect(f.versions.at(-1)).toMatchObject({ kind: "undo", optionId: "6837", previousOptionId: "6300" });
    f = run(f, { type: "undo", decisionId: "D0038", userId: FL });
    expect(foldAnswers(f).answeredIds.has("D0038")).toBe(false);
    expect(applyCommand(f, { type: "undo", decisionId: "D0038", userId: FL }, ctx())).toEqual({ ok: false, error: "nothing_to_undo" });
    expect(f.versions).toHaveLength(4); // nothing is ever removed
  });

  it("rejects unknown questions, options and users, and roles without the capability", () => {
    expect(applyCommand(start(), { type: "answer", decisionId: "D9999", optionId: "x", userId: FL }, ctx())).toEqual({ ok: false, error: "unknown_decision" });
    expect(applyCommand(start(), { type: "answer", decisionId: "D0038", optionId: "9999", userId: FL }, ctx())).toEqual({ ok: false, error: "unknown_option" });
    expect(applyCommand(start(), { type: "answer", decisionId: "D0038", optionId: "6300", userId: "nobody" }, ctx())).toEqual({ ok: false, error: "unknown_user" });
    expect(applyCommand(start(), { type: "answer", decisionId: "D0038", optionId: "6300", userId: "tax-advisor" }, ctx())).toEqual({ ok: false, error: "forbidden" });
    expect(applyCommand(start(), { type: "event", kind: "signoff", userId: "owner", confirm: true }, ctx())).toEqual({ ok: false, error: "forbidden" });
  });
});

describe("bulk accept", () => {
  it("re-checks eligibility and accepts only what passes, as one recorded action", () => {
    const r = applyCommand(start(), { type: "bulk", decisionIds: ["D0117", "D0124", "D0001", "D0038", "D0167", "D0117", "D9999"], userId: FL }, ctx());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.accepted).toEqual(["D0117", "D0124"]);
    expect(Object.fromEntries(r.skipped!.map((s) => [s.decisionId, s.reason]))).toEqual({ D0001: "changesVat", D0038: "aboveLimit", D0167: "noSuggestion", D9999: "unknown" });
    const bulkIds = new Set(r.file.versions.map((v) => v.bulkId));
    expect(bulkIds.size).toBe(1);
    expect(r.file.versions.every((v) => v.kind === "bulk" && v.optionId === "leave_open")).toBe(true);
  });

  it("skips questions already answered and refuses when none is eligible", () => {
    const f = run(start(), { type: "answer", decisionId: "D0117", optionId: "assign_invoice", userId: FL, detail: { kind: "invoice", value: "RE-2026-00244" } });
    expect(applyCommand(f, { type: "bulk", decisionIds: ["D0117", "D0001"], userId: FL }, ctx())).toEqual({ ok: false, error: "none_eligible" });
  });

  it("undo of a bulk action goes back one version for each question it still holds", () => {
    let f = run(start(), { type: "bulk", decisionIds: ["D0117", "D0124"], userId: FL });
    const bulkId = f.versions[0]!.bulkId!;
    f = run(f, { type: "answer", decisionId: "D0124", optionId: "assign_invoice", userId: FL, detail: { kind: "invoice", value: "RE-2026-00244" } });
    f = run(f, { type: "undo", bulkId, userId: FL });
    const s = foldAnswers(f);
    expect(s.byDecision.get("D0117")!.optionId).toBeNull();
    expect(s.byDecision.get("D0124")!.optionId).toBe("assign_invoice"); // answered later by hand: kept
  });
});

describe("hand-over, notes and sign-off", () => {
  it("lists answers changed after the hand-over", () => {
    let f = run(start(), { type: "answer", decisionId: "D0038", optionId: "6300", userId: FL }, { type: "event", kind: "handover", userId: FL });
    expect(foldAnswers(f).changedSinceHandover).toEqual([]);
    f = run(f, { type: "answer", decisionId: "D0041", optionId: "6600", userId: FL });
    expect(foldAnswers(f).changedSinceHandover).toEqual(["D0041"]);
  });

  it("the advisor can mark opened only after a hand-over, and add a note", () => {
    expect(applyCommand(start(), { type: "event", kind: "opened", userId: "tax-advisor" }, ctx())).toEqual({ ok: false, error: "not_handed_over" });
    const f = run(start(), { type: "event", kind: "handover", userId: FL }, { type: "event", kind: "opened", userId: "tax-advisor" }, { type: "note", figure: "invoice:RE-2026-00874", text: "Why 10.01?", userId: "tax-advisor" });
    const s = foldAnswers(f);
    expect(s.openedAt).not.toBeNull();
    expect(s.notes[0]).toMatchObject({ figure: "invoice:RE-2026-00874", role: "tax_advisor" });
  });

  it("sign-off comes only after a hand-over", () => {
    expect(applyCommand(start(), { type: "event", kind: "signoff", userId: FL, confirm: true }, ctx())).toEqual({ ok: false, error: "not_handed_over" });
    expect(foldAnswers(start()).canSignOff).toBe(false);
    const handed = run(start(), { type: "event", kind: "handover", userId: FL });
    expect(foldAnswers(handed).canSignOff).toBe(true);
    expect(foldAnswers(run(handed, { type: "event", kind: "signoff", userId: FL, confirm: true })).canSignOff).toBe(false);
  });

  it("advisor notes after sign-off are allowed and listed for the signed version", () => {
    const f = run(start(), { type: "note", figure: "invoice:RE-2026-00874", text: "before", userId: "tax-advisor" }, { type: "event", kind: "handover", userId: FL }, { type: "event", kind: "signoff", userId: FL, confirm: true });
    const after = run(f, { type: "note", figure: "total:balance", text: "after", userId: "tax-advisor" });
    const s = foldAnswers(after);
    expect(s.notes.map((n) => n.text)).toEqual(["before", "after"]);
    expect(s.notesAfterSignOff.map((n) => n.text)).toEqual(["after"]);
  });

  it("a reveal is recorded with who and when, only for fields the role sees masked", () => {
    const f = run(start(), { type: "reveal", record: "partner:K00004", field: "iban", userId: "tax-advisor" });
    expect(f.events[0]).toMatchObject({ kind: "reveal", record: "partner:K00004", field: "iban", userId: "tax-advisor", role: "tax_advisor" });
    for (const cmd of [
      { type: "reveal", record: "partner:K00004", field: "iban", userId: "owner" },
      { type: "reveal", record: "partner:K00004", field: "name", userId: FL },
      { type: "reveal", record: "partner:K99999", field: "iban", userId: FL },
      { type: "reveal", record: "invoice:RE-2026-00874", field: "partner_name", userId: FL },
    ] as Command[])
      expect(applyCommand(start(), cmd, ctx())).toEqual({ ok: false, error: "not_revealable" });
  });

  it("sign-off needs the confirmation, happens once, and freezes the answers", () => {
    expect(applyCommand(run(start(), { type: "event", kind: "handover", userId: FL }), { type: "event", kind: "signoff", userId: FL }, ctx())).toEqual({ ok: false, error: "not_confirmed" });
    const f = run(start(), { type: "answer", decisionId: "D0038", optionId: "6300", userId: FL }, { type: "event", kind: "handover", userId: FL }, { type: "event", kind: "signoff", userId: FL, confirm: true });
    expect(foldAnswers(f).signedAt).not.toBeNull();
    for (const cmd of [
      { type: "answer", decisionId: "D0041", optionId: "6600", userId: FL },
      { type: "bulk", decisionIds: ["D0117"], userId: FL },
      { type: "undo", decisionId: "D0038", userId: FL },
      { type: "event", kind: "handover", userId: FL },
    ] as Command[])
      expect(applyCommand(f, cmd, ctx())).toEqual({ ok: false, error: "frozen" });
    expect(applyCommand(f, { type: "event", kind: "signoff", userId: FL, confirm: true }, ctx())).toEqual({ ok: false, error: "already_signed" });
  });

  it("never changes the file it was given", () => {
    const f = start();
    applyCommand(f, { type: "answer", decisionId: "D0038", optionId: "6300", userId: FL }, ctx());
    expect(f.versions).toHaveLength(0);
  });
});

describe("answers with a second value", () => {
  it("saves the chosen invoice with the version and keeps it through later answers", () => {
    const f = run(start(), { type: "answer", decisionId: "D0117", optionId: "assign_invoice", userId: FL, detail: { kind: "invoice", value: "RE-2026-00244" } });
    expect(f.versions[0]).toMatchObject({ optionId: "assign_invoice", detail: { kind: "invoice", value: "RE-2026-00244" } });
    const g = run(f, { type: "answer", decisionId: "D0117", optionId: "leave_open", userId: FL });
    expect(g.versions[1]!.detail).toBeUndefined();
    expect(foldAnswers(g).byDecision.get("D0117")!.versions[0]!.detail?.value).toBe("RE-2026-00244");
  });

  it("refuses a missing value, an unknown id and a malformed VAT ID, and writes nothing", () => {
    const f = start();
    expect(applyCommand(f, { type: "answer", decisionId: "D0117", optionId: "assign_invoice", userId: FL }, ctx())).toEqual({ ok: false, error: "detail_required" });
    expect(applyCommand(f, { type: "answer", decisionId: "D0114", optionId: "pick_credit_note", userId: FL, detail: { kind: "creditNote", value: "RE-9999-99999" } }, ctx())).toEqual({ ok: false, error: "unknown_record" });
    expect(applyCommand(f, { type: "answer", decisionId: "D0167", optionId: "enter", userId: FL, detail: { kind: "vatId", value: "DE00043" } }, ctx())).toEqual({ ok: false, error: "invalid_detail" });
    expect(f.versions).toHaveLength(0);
  });

  it("stores a VAT ID normalised", () => {
    const f = run(start(), { type: "answer", decisionId: "D0167", optionId: "enter", userId: FL, detail: { kind: "vatId", value: "de 123 456 789" } });
    expect(f.versions[0]!.detail).toEqual({ kind: "vatId", value: "DE123456789" });
  });

  it("bulk accept skips a suggestion that needs a choice", () => {
    const r = applyCommand(start(), { type: "bulk", decisionIds: ["D0114"], userId: FL }, ctx());
    expect(r).toEqual({ ok: false, error: "none_eligible" });
  });
});
