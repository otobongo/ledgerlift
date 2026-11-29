import { emptyAnswers, isOlderAnswers, type AnswersFile } from "./answers";

const f = (over: Partial<AnswersFile> = {}): AnswersFile => ({ ...emptyAnswers("acme"), ...over });
const note = { id: "n", figure: "x", text: "t", userId: "u", at: "t" } as never;

describe("isOlderAnswers", () => {
  it("compares the server revision when both files have one", () => {
    expect(isOlderAnswers(f({ rev: 2 }), f({ rev: 3 }))).toBe(true);
    expect(isOlderAnswers(f({ rev: 3 }), f({ rev: 2 }))).toBe(false);
  });

  it("accepts the same revision (a reload of the same file)", () => {
    expect(isOlderAnswers(f({ rev: 3 }), f({ rev: 3 }))).toBe(false);
  });

  it("falls back to the number of versions, events and notes when there is no revision", () => {
    expect(isOlderAnswers(f(), f({ notes: [note] }))).toBe(true);
    expect(isOlderAnswers(f({ notes: [note] }), f())).toBe(false);
    expect(isOlderAnswers(f(), f())).toBe(false);
  });

  it("treats a missing revision as 0", () => {
    expect(isOlderAnswers(f(), f({ rev: 1 }))).toBe(true);
    expect(isOlderAnswers(f({ rev: 1 }), f())).toBe(false);
  });
});
