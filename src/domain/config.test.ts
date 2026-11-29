import { contrastRatio, confidenceBand, mergeWords, primaryColor, questionTypeWords, word } from "./config";
import { testConfig } from "../../tests/fixtures";

describe("words", () => {
  const words = { a: { b: "Hello {name}", n: { one: "{count} question", other: "{count} questions" } } };
  it("fills slots and picks plural forms", () => {
    expect(word(words, "a.b", { name: "you" })).toBe("Hello you");
    expect(word(words, "a.n", { count: 1 })).toBe("1 question");
    expect(word(words, "a.n", { count: 3 })).toBe("3 questions");
  });
  it("shows a missing key in brackets, never an empty string", () => {
    expect(word(words, "a.missing")).toBe("[a.missing]");
  });
  it("merges a customer's overrides over the base words", () => {
    const merged = mergeWords({ x: { y: "base", z: "keep" } }, { x: { y: "custom" } });
    expect(merged).toEqual({ x: { y: "custom", z: "keep" } });
  });
  it("falls back to the default question type words", () => {
    const c = testConfig();
    expect(questionTypeWords(c.words, "rounding_difference").label).toBe("Rounding difference");
    expect(questionTypeWords(c.words, "brand_new_type").label).toBe("Other question");
  });
});

describe("thresholds and brand", () => {
  it("bands confidence by the configured bands", () => {
    const c = testConfig();
    expect(confidenceBand(c, 1)).toBe("verySure");
    expect(confidenceBand(c, 0.8)).toBe("fairlySure");
    expect(confidenceBand(c, 0.79)).toBe("unsure");
    expect(confidenceBand(c, 0.34)).toBe("veryUnsure");
  });
  it("keeps a brand colour with 4.5:1 on white and replaces a weaker one with stone-900", () => {
    expect(contrastRatio("#1c1917", "#ffffff")).toBeGreaterThan(16);
    expect(primaryColor({ brand: { primary: "#0b5394" } })).toEqual({ color: "#0b5394", fellBack: false });
    expect(primaryColor({ brand: { primary: "#ffd700" } })).toEqual({ color: "#1c1917", fellBack: true });
  });
});
