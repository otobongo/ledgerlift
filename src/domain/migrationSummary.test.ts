import { fixtures, testConfig } from "../../tests/fixtures";
import { arrivalSummary, type ArrivalSummary, type DecidedByRow, type LoadRow } from "./arrival";
import { hasWord, word } from "./config";
import { migrationSummary, overviewSummary, type SummaryPhrase, type SummaryRowId, type SummarySlot } from "./migrationSummary";
import { formatMoney, money } from "./money";
import { openItemPositions } from "./positions";
import type { QueueProgress } from "./queue";

const words = testConfig().words;
const progress = (open: number, answered: number): QueueProgress => ({ total: open + answered, open, answered, openAmount: [], openCanChangeVat: 0 });

/** The sentence as a reader gets it. Fails on a missing word or an unfilled slot. */
function text(p: SummaryPhrase): string {
  expect(hasWord(words, `s1.sum.${p.key}`)).toBe(true);
  const slot = (s: SummarySlot): string => (s.type === "phrase" ? text(s.phrase) : s.type === "money" ? formatMoney(s.value, "en-GB") : s.type === "moneys" ? s.list.map((m) => formatMoney(m, "en-GB")).join(" and ") : String(s.value));
  return word(words, `s1.sum.${p.key}`, p.count === undefined ? {} : { count: p.count }).replace(/\{(\w+)\}/g, (_, n: string) => {
    expect(p.slots[n]).toBeDefined();
    return slot(p.slots[n]!);
  });
}

const base = () => arrivalSummary(fixtures(), testConfig());
/** One row of the summary, as text, after an edit to the fixture's arrival summary. */
function row(id: SummaryRowId, edit: (a: ArrivalSummary) => void = () => {}, p: QueueProgress | null = progress(30, 0)) {
  const a = base();
  edit(a);
  const r = migrationSummary(a, p).find((x) => x.id === id)!;
  expect(hasWord(words, r.status!)).toBe(true);
  return { text: r.answer.map(text).join(" "), tone: r.tone, status: word(words, r.status!), section: r.section, answer: r.answer };
}

describe("migration summary rows", () => {
  it("lists the questions in order, the last one only for a role with questions", () => {
    const ids = ["arrived", "wrong", "balance", "payments", "sure"];
    expect(migrationSummary(base(), progress(1, 0)).map((r) => r.id)).toEqual([...ids, "left"]);
    expect(migrationSummary(base(), null).map((r) => r.id)).toEqual(ids);
    for (const id of [...ids, "left"]) expect(hasWord(words, `s1.sum.q.${id}`)).toBe(true);
  });

  it("names every figure label it uses", () => {
    const labels = new Set<string>();
    const walk = (p: SummaryPhrase): void => Object.values(p.slots).forEach((s) => (s.type === "phrase" ? walk(s.phrase) : s.label && labels.add(s.label)));
    migrationSummary(base(), progress(1, 0)).forEach((r) => r.answer.forEach(walk));
    expect(labels.size).toBeGreaterThan(4);
    for (const l of labels) expect(hasWord(words, `s1.sum.label.${l}`)).toBe(true);
  });
});

describe("did everything arrive", () => {
  it("adds up on the fixtures", () => {
    const a = base();
    const { read, duplicatesRemoved: d, keptAsVersions: v } = a.rows;
    const invoices = fixtures().invoices.length;
    expect(read - d - v).toBe(invoices);
    expect(row("arrived")).toMatchObject({ text: `${read} invoice rows were read. ${d} were duplicates, ${v} are earlier versions of an invoice, none were rejected. That leaves ${invoices} invoices, credit notes included.`, tone: "verified", status: "Adds up", section: "rows" });
  });

  it("says by how many when it does not add up, in either direction", () => {
    for (const diff of [3, -3]) {
      const r = row("arrived", (a) => void (a.rows.read += diff));
      expect(r).toMatchObject({ tone: "attention", status: "Does not add up" });
      expect(r.text).toContain("does not match");
      expect(r.text).toContain("The difference is 3.");
    }
  });

  it("rejected rows may still add up, but need attention", () => {
    const r = row("arrived", (a) => {
      a.rows.read += 1;
      a.rows.rejected = 1;
    });
    expect(r).toMatchObject({ tone: "attention", status: "Attention" });
    expect(r.text).toContain("1 was rejected. That leaves");
  });

  it("does not add up wins over rejected", () => {
    expect(row("arrived", (a) => void (a.rows.rejected = 2)).status).toBe("Does not add up");
  });

  it("handles one of each and none at all", () => {
    const only = (read: number, d: number, v: number) => (a: ArrivalSummary) => {
      a.rows = { ...a.rows, read, duplicatesRemoved: d, keptAsVersions: v, rejected: 0 };
      for (const k of a.kinds) k.loaded = k.kind === "salesInvoice" ? read - d - v : 0;
    };
    expect(row("arrived", only(3, 1, 1)).text).toBe("3 invoice rows were read. 1 was a duplicate, 1 is an earlier version of an invoice, none were rejected. That leaves 1 invoice or credit note.");
    expect(row("arrived", only(0, 0, 0)).text).toBe("0 invoice rows were read. None were duplicates, none are earlier versions of an invoice, none were rejected. That leaves 0 invoices, credit notes included.");
  });
});

describe("did anything go wrong", () => {
  const load = (id: string, state: LoadRow["state"], retryOf: string | null = null, recordsBooked = 0): LoadRow => ({ load: { id, kind: "x", file: "x", started_at: "", status: state }, state, retryOf, retriedBy: null, recordsBooked, versionsRead: 0 });
  const wrong = (...loads: LoadRow[]) => row("wrong", (a) => void (a.loads = loads));

  it("failed, booked nothing and redone, on the fixtures", () => {
    expect(row("wrong")).toMatchObject({ text: "1 of 4 loads failed. It booked nothing, and its retry finished.", tone: "verified", status: "Resolved", section: "loads" });
  });
  it("no failure", () => {
    expect(wrong(load("a", "finished"), load("b", "finished"))).toMatchObject({ text: "All 2 loads finished.", tone: "verified", status: "Finished" });
    expect(wrong(load("a", "finished")).text).toBe("1 load ran and finished.");
  });
  it("failed and not retried", () => {
    expect(wrong(load("a", "finished"), load("b", "failed"))).toMatchObject({ text: "1 of 2 loads failed. It booked nothing. It has not been retried yet.", tone: "failed", status: "Failed" });
  });
  it("failed with a retry that failed or still runs", () => {
    expect(wrong(load("b", "failed"), load("c", "running", "b"))).toMatchObject({ text: "1 of 2 loads failed. It booked nothing. Its retry has not finished.", tone: "failed" });
    const twice = wrong(load("b", "failed"), load("c", "failed", "b"));
    expect(twice).toMatchObject({ tone: "failed", text: "2 of 2 loads failed. They booked nothing. 1 was retried and the retry has not finished. 1 has not been retried yet." });
  });
  it("a retry chain that finishes in the end resolves every failure in it", () => {
    expect(wrong(load("a", "failed"), load("b", "failed", "a"), load("c", "finished", "b"))).toMatchObject({ text: "2 of 3 loads failed. They booked nothing, and their retries finished.", tone: "verified", status: "Resolved" });
  });
  it("booked something, even when the retry finished", () => {
    expect(wrong(load("a", "failed", null, 5), load("b", "finished", "a"))).toMatchObject({ text: "1 of 2 loads failed. It booked part of its rows. Its retry finished.", tone: "failed", status: "Failed" });
  });
  it("several failures with different outcomes", () => {
    const r = wrong(load("a", "failed"), load("b", "finished", "a"), load("c", "failed"), load("d", "failed", null, 2));
    expect(r.text).toBe("3 of 4 loads failed. 1 of them booked part of its rows. 1 was retried and the retry finished. 2 have not been retried yet.");
    expect(r.tone).toBe("failed");
  });
  it("still running is not final, with or without a resolved failure", () => {
    expect(wrong(load("a", "finished"), load("b", "running"))).toMatchObject({ text: "1 of 2 loads have finished. 1 load is still running or waiting.", tone: "notFinal", status: "Running" });
    expect(wrong(load("a", "failed"), load("b", "finished", "a"), load("c", "waiting"))).toMatchObject({ tone: "notFinal" });
  });
  it("no loads at all, and a retry loop in the data does not hang", () => {
    expect(wrong()).toMatchObject({ text: "The data lists no loads.", tone: "attention", section: null });
    expect(wrong(load("a", "failed", "b"), load("b", "failed", "a")).tone).toBe("failed");
  });
});

describe("balance and payments", () => {
  it("equal", () => {
    const a = base();
    expect(row("balance")).toMatchObject({ text: `Debits and credits are both ${formatMoney(a.balance.debits, "en-GB")}.`, tone: "verified", status: "Balanced" });
  });
  it("unbalanced: both amounts and the size of the difference", () => {
    const r = row("balance", (a) => void (a.balance = { ...a.balance, debits: money("10.00", "EUR"), credits: money("12.50", "EUR"), balanced: false }));
    const f = (s: string) => formatMoney(money(s, "EUR"), "en-GB");
    expect(r).toMatchObject({ text: `Debits are ${f("10.00")} and credits are ${f("12.50")}. The difference is ${f("2.50")}.`, tone: "attention", status: word(words, "status.notBalanced") });
  });
  const bank = (loaded: number, matched: number) => row("payments", (a) => void (a.bank = { ...a.bank, loaded, matched, unmatched: loaded - matched }));
  it("some unmatched, one unmatched, none unmatched, none loaded", () => {
    expect(bank(5, 3)).toMatchObject({ text: "3 of 5 bank transactions are matched. 2 are not.", tone: "attention", status: "Attention" });
    expect(bank(2, 1).text).toBe("1 of 2 bank transactions is matched. 1 is not.");
    expect(bank(5, 5)).toMatchObject({ text: "All 5 bank transactions are matched.", tone: "verified", status: "All matched" });
    expect(bank(0, 0)).toMatchObject({ text: "No bank transactions were loaded.", tone: "attention" });
  });
});

describe("how sure is the system", () => {
  const d = (area: DecidedByRow["area"], by: DecidedByRow["by"], count: number, o: Partial<DecidedByRow> = {}): DecidedByRow => ({ area, by, count, belowReviewLine: 0, atOrAbove: count, sentAsQuestions: 0, notSentForReview: 0, belowNotSent: 0, ...o });
  const sure = (...rows: DecidedByRow[]) => row("sure", (a) => void (a.decidedBy = rows));

  it("accounts for every model booking on the fixtures", () => {
    const m = base().decidedBy.find((r) => r.area === "classification" && r.by === "model")!;
    expect(m.sentAsQuestions + m.notSentForReview + m.belowNotSent).toBe(m.count);
    expect(row("sure")).toMatchObject({ tone: "attention", status: "Attention", section: "decided" });
  });
  it("normal: rule, model, sent, not sent and approximate", () => {
    const r = sure(d("classification", "rule", 10), d("classification", "model", 5, { belowReviewLine: 2, sentAsQuestions: 2, notSentForReview: 3 }), d("bankMatch", "approximate", 4, { notSentForReview: 4 }));
    expect(r.text).toBe("The system chose an account for each of the 15 invoices. For 10 it followed a set rule. For 5 it made its best guess: 2 of those are in your questions and 3 were booked without asking you. 4 payments were matched on an approximate reference and not sent for review.");
    expect(r.tone).toBe("attention");
  });
  it("speaks of the questions, not your questions, to a role that does not answer them", () => {
    const t = row("sure", (a) => void (a.decidedBy = [d("classification", "rule", 10), d("classification", "model", 5, { belowReviewLine: 2, sentAsQuestions: 2, notSentForReview: 3 })]), null).text;
    expect(t).toContain("For 5 it made its best guess: 2 of those are in the questions and 3 were booked without review.");
    expect(t).not.toContain("you");
    const one = (o: Partial<DecidedByRow>) => row("sure", (a) => void (a.decidedBy = [d("classification", "model", 1, o)]), null).text;
    expect(one({ sentAsQuestions: 1 })).toContain("which is in the questions.");
    expect(one({ notSentForReview: 1 })).toContain("which was booked without review.");
    expect(one({})).toContain("which is below the review line but not in the questions.");
  });

  it("zero model and zero approximate is clear", () => {
    expect(sure(d("classification", "rule", 10), d("classification", "model", 0), d("bankMatch", "approximate", 0))).toMatchObject({
      text: "The system chose an account for each of the 10 invoices. For 10 it followed a set rule. It made no guesses. No payments were matched on an approximate reference.",
      tone: "verified",
      status: "Clear",
    });
  });
  it("counts bookings a person decided", () => {
    expect(sure(d("classification", "rule", 1), d("classification", "model", 0), d("classification", "person", 2)).text).toContain("An account was chosen for each of the 3 invoices. For 1 it followed a set rule. It made no guesses. A person chose 2.");
  });
  it("names bookings below the line that no question covers", () => {
    const r = sure(d("classification", "rule", 3, { belowReviewLine: 1, belowNotSent: 1 }), d("classification", "model", 4, { belowReviewLine: 2, sentAsQuestions: 1, notSentForReview: 2, belowNotSent: 1 }));
    expect(r.text).toContain("For 4 it made its best guess: 1 of those is in your questions, 2 were booked without asking you and 1 is below the review line but not in the questions.");
    expect(r.text).toContain("1 booking by a rule or a person is below the review line.");
    expect(r.tone).toBe("attention");
  });
  it("one model booking, and approximate matches that are partly in the questions", () => {
    const r = sure(d("classification", "rule", 0), d("classification", "model", 1, { notSentForReview: 1 }), d("bankMatch", "approximate", 3, { notSentForReview: 1, sentAsQuestions: 2 }));
    expect(r.text).toBe("The system chose an account for 1 invoice. The system followed a set rule for none. For 1 it made its best guess, which was booked without asking you. 1 payment was matched on an approximate reference and not sent for review. 2 payments matched on an approximate reference are in the questions.");
    // The trace would list all three, so the figure for one of them does not open it.
    expect(r.answer.find((p) => p.key === "sure.approx")!.slots.n).toEqual({ type: "count", value: 1 });
  });
});

describe("what is left", () => {
  it("open, one open, none open, no questions", () => {
    expect(row("left", undefined, progress(30, 2))).toMatchObject({ text: "30 questions open, 2 answered.", tone: "attention", status: "Waiting for you" });
    expect(row("left", undefined, progress(1, 0)).text).toBe("1 question open, 0 answered.");
    expect(row("left", undefined, progress(0, 5))).toMatchObject({ text: "All questions are answered.", tone: "verified" });
    expect(row("left", undefined, progress(0, 0))).toMatchObject({ text: "There are no questions.", tone: "verified" });
  });
});

describe("overview rows", () => {
  const rows = (edit: (a: ArrivalSummary) => void = () => {}, p = progress(30, 0), data = fixtures()) => {
    const a = base();
    edit(a);
    return Object.fromEntries(overviewSummary(a, openItemPositions(data, ["EUR", "USD"]), p).map((r) => [r.id, { text: r.answer.map(text).join(" "), tone: r.tone, status: r.status && word(words, r.status), section: r.section }]));
  };

  it("lists six questions, each with its word, and links to no section of another screen", () => {
    expect(Object.keys(rows())).toEqual(["arrived", "balance", "owed", "owe", "payments", "questions"]);
    for (const [id, r] of Object.entries(rows())) {
      expect(hasWord(words, `s1.sum.q.${id}`)).toBe(true);
      expect(r.section).toBeNull();
    }
  });

  it("does not tell a failed load that was redone, and does tell one that was not", () => {
    expect(rows().arrived).toMatchObject({ tone: "verified", status: "Adds up" });
    expect(rows().arrived!.text).not.toMatch(/failed/);
    const bad = rows((a) => void (a.loads = a.loads.filter((l) => !l.retryOf))).arrived!;
    expect(bad).toMatchObject({ tone: "failed", status: "Failed" });
    expect(bad.text).toMatch(/failed/);
    expect(rows((a) => void (a.loads = [{ ...a.loads[0]!, state: "running" }])).arrived!.tone).toBe("notFinal");
  });

  it("says so when the rows do not add up", () => {
    expect(rows((a) => void (a.rows.read += 3)).arrived).toMatchObject({ tone: "attention", status: "Does not add up" });
    expect(rows((a) => void (a.rows.read += 3)).arrived!.text).toContain("The difference is 3.");
  });

  it("states what is owed without judging it, net of credits, and nothing when nothing is open", () => {
    const s = openItemPositions(fixtures(), ["EUR", "USD"]).receivables.steps;
    expect(rows().owed).toMatchObject({ tone: null, status: null });
    expect(rows().owed!.text).toBe(`${s.map((x) => formatMoney(x.balance, "en-GB")).join(" and ")}, after credit notes and overpayments. Open invoices: ${s.map((x) => formatMoney(x.invoices, "en-GB")).join(" and ")}.`);
    const none = rows(() => {}, progress(0, 0), { ...fixtures(), invoices: [] });
    expect([none.owed!.text, none.owe!.text]).toEqual(["Nothing is open.", "Nothing is open."]);
    expect(none.questions).toMatchObject({ text: "There are no questions.", tone: "verified" });
  });

  it("all questions answered", () => {
    expect(rows(() => {}, progress(0, 30)).questions).toMatchObject({ text: "30 of 30 answered.", tone: "verified" });
  });
});
