import { bulkEligibility, canChangeVat, isAboveDirectorAmount } from "./rules";
import type { Decision } from "./types";
import { fixtures, testConfig } from "../../tests/fixtures";

const config = testConfig();
const decisions = fixtures().decisions;
const byId = (id: string) => decisions.find((d) => d.id === id)!;

describe("can change VAT", () => {
  it("is true only for the types listed in config", () => {
    const types = [...new Set(decisions.map((d) => d.type))];
    const vat = types.filter((t) => canChangeVat({ type: t }, config)).sort();
    expect(vat).toEqual(["missing_country", "rounding_difference"]);
  });
  it("follows the config, not the code", () => {
    expect(canChangeVat({ type: "uncertain_classification" }, { rules: { changesVat: ["uncertain_classification"], vatAccounts: [] } })).toBe(true);
  });
});

describe("bulk-accept eligibility", () => {
  it("accepts a small suggestion that cannot change VAT", () => {
    expect(bulkEligibility(byId("D0117"), config)).toEqual({ eligible: true, reason: null }); // unmatched receipt, EUR 423.43
  });
  it("blocks anything that can change VAT", () => {
    expect(bulkEligibility(byId("D0001"), config).reason).toBe("changesVat");
  });
  it("blocks amounts above the limit and allows exactly the limit", () => {
    expect(bulkEligibility(byId("D0038"), config).reason).toBe("aboveLimit");
    const atLimit: Decision = { ...byId("D0117"), amount_affected: { ...config.thresholds.bulkAcceptLimit } };
    expect(bulkEligibility(atLimit, config).eligible).toBe(true);
  });
  it("blocks questions with no suggestion, no amount, another currency, or already answered", () => {
    expect(bulkEligibility(byId("D0166"), config).reason).toBe("noSuggestion"); // missing country: no suggestion is checked first
    expect(bulkEligibility(byId("D0167"), config).reason).toBe("noSuggestion");
    expect(bulkEligibility(byId("D0165"), config).reason).toBe("noAmount");
    expect(bulkEligibility({ ...byId("D0117"), amount_affected: { amount: "10.00", currency: "USD" } }, config).reason).toBe("otherCurrency");
    expect(bulkEligibility(byId("D0117"), config, true).reason).toBe("answered");
    expect(bulkEligibility({ ...byId("D0117"), suggested_option: "not_an_option" }, config).reason).toBe("noSuggestion");
  });
});

describe("managing director's list", () => {
  it("lists questions at or above the configured amount", () => {
    expect(isAboveDirectorAmount(byId("D0038"), config)).toBe(true);
    expect(isAboveDirectorAmount(byId("D0117"), config)).toBe(false);
    expect(isAboveDirectorAmount(byId("D0165"), config)).toBe(false);
  });
});
