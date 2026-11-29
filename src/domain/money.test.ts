import { MoneyBag, add, compare, formatMoney, money, parseAmount, sub, toDecimalString } from "./money";

describe("money", () => {
  it("parses decimal strings exactly", () => {
    expect(parseAmount("24354.64")).toBe(2435464n);
    expect(parseAmount("-0.01")).toBe(-1n);
    expect(parseAmount("7")).toBe(700n);
    expect(parseAmount("7.5")).toBe(750n);
  });

  it("rejects anything that is not a plain decimal", () => {
    for (const bad of ["", "1,5", "1.234", "abc", "1e3", "--1"]) expect(() => parseAmount(bad)).toThrow();
  });

  it("adds without float error", () => {
    let s = money("0", "EUR");
    for (let i = 0; i < 10; i++) s = add(s, money("0.10", "EUR"));
    expect(toDecimalString(s)).toBe("1.00");
    expect(toDecimalString(sub(money("0.30", "EUR"), money("0.10", "EUR")))).toBe("0.20");
  });

  it("never mixes currencies", () => {
    expect(() => add(money("1", "EUR"), money("1", "USD"))).toThrow(/Currency mismatch/);
    expect(() => compare(money("1", "EUR"), money("1", "USD"))).toThrow();
  });

  it("keeps one sum per currency", () => {
    const bag = new MoneyBag().add({ amount: "1.10", currency: "USD" }).add({ amount: "2.20", currency: "EUR" }).add({ amount: "-0.20", currency: "EUR" });
    expect(bag.currencies(["EUR", "USD"])).toEqual(["EUR", "USD"]);
    expect(toDecimalString(bag.get("EUR"))).toBe("2.00");
    expect(toDecimalString(bag.get("GBP"))).toBe("0.00");
  });

  it("formats with the code first and the minus before the number", () => {
    expect(formatMoney(money("1234567.5", "EUR"), "en-GB")).toBe("EUR 1,234,567.50");
    expect(formatMoney(money("-22497.21", "EUR"), "en-GB")).toBe("EUR -22,497.21");
    expect(formatMoney(money("1234.5", "EUR"), "de-DE")).toBe("EUR 1.234,50");
    expect(formatMoney(money("0.01", "USD"), "en-GB", { code: false })).toBe("0.01");
  });
});
