import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ConfigError, customerIdFrom, loadConfig, publicConfig, validateConfig } from "./config";
import { ROOT } from "../tests/fixtures";

const valid = () => JSON.parse(fs.readFileSync(path.join(ROOT, "customers", "nordlicht", "config.json"), "utf8"));

/** A second, different business: other roles, currency, words, thresholds. Proves the schema is not shaped to one customer. */
function otherBusiness() {
  return {
    id: "alpenbaeckerei",
    company: { name: "Example Bakery AG" },
    locale: { language: "en", numberLocale: "de-CH", dateLocale: "de-CH" },
    currencies: { base: "CHF", display: [{ code: "CHF", label: "Swiss franc" }, { code: "EUR", label: "Euro" }] },
    users: [
      { id: "cfo", name: "CFO (sample)", role: "cfo" },
      { id: "auditor", name: "Auditor (sample)", role: "auditor" },
    ],
    roles: {
      cfo: { label: "Chief financial officer", landing: "arrived", screens: ["arrived", "questions", "question", "handover", "signOff", "signed"], capabilities: ["answer", "handOver", "signOff", "undo"], defaultDepth: "accounting", fields: { partnerName: "show", contactPerson: "show", email: "show", iban: "mask", vatId: "show", counterpartyName: "show" } },
      auditor: { label: "Auditor", landing: "advisor", screens: ["advisor", "signed"], capabilities: ["note", "markOpened"], defaultDepth: "accounting", fields: { partnerName: "show", contactPerson: "hide", email: "hide", iban: "hide", vatId: "show", counterpartyName: "show" } },
    },
    thresholds: { reviewLine: 0.9, bulkAcceptLimit: { amount: "250.00", currency: "CHF" }, directorListAmount: { amount: "50000.00", currency: "CHF" }, confidenceBands: [{ min: 0.9, word: "verySure" }, { min: 0, word: "unsure" }] },
    rules: { changesVat: ["rounding_difference", "uncertain_classification"], vatAccounts: ["2200"] },
    ranking: { default: "money" },
    brand: { primary: "#0b5394" },
    data: { path: "fixtures" },
    answers: { path: "{dataDir}/../answers-alpenbaeckerei.json" },
    words: { recordKinds: { salesInvoice: "Customer bills" }, questionTypes: { uncertain_classification: { label: "Cost category" } } },
  };
}

describe("customer config", () => {
  it("loads the first customer, merges words and resolves paths", () => {
    const l = loadConfig(ROOT, "nordlicht", {});
    expect(l.config.company.name).toBe("Nordlicht Werkzeuge GmbH");
    expect(l.config.roles.owner!.label).toBe("Managing director");
    expect(l.config.words).toHaveProperty("actions.saveAndNext");
    expect(l.dataDir).toBe(path.join(ROOT, "fixtures"));
    expect(l.answersPath).toBe(path.join(ROOT, ".local", "answers-nordlicht.json"));
    expect(l.warnings).toEqual([]);
  });

  it("takes the company name and users from the fixtures' summary", () => {
    const summary = JSON.parse(fs.readFileSync(path.join(ROOT, "fixtures", "summary.json"), "utf8"));
    const l = loadConfig(ROOT, "nordlicht", {});
    expect(l.config.company.name).toBe(summary.customer.name);
    expect(l.config.users.map((u) => [u.name, u.role])).toEqual(summary.customer.users.map((u: { name: string; role: string }) => [u.name, u.role]));
  });

  it("validates a different business", () => {
    expect(validateConfig(ROOT, otherBusiness(), "alpenbaeckerei")).toEqual([]);
  });

  it("names the field when a value is wrong", () => {
    const c = valid();
    c.thresholds.reviewLine = 1.5;
    expect(validateConfig(ROOT, c, "nordlicht")).toEqual(["/thresholds/reviewLine: must be <= 1"]);
  });

  it("names missing and unknown fields", () => {
    const c = valid();
    delete c.company;
    c.colour = "red";
    const errors = validateConfig(ROOT, c, "nordlicht").join("\n");
    expect(errors).toContain("(top level): must have required property 'company'");
    expect(errors).toContain('must NOT have additional properties "colour"');
  });

  it("checks fields against each other", () => {
    const c = valid();
    c.users[0].role = "ceo";
    c.roles.owner.landing = "questions";
    c.currencies.base = "GBP";
    expect(validateConfig(ROOT, c, "other")).toEqual(
      expect.arrayContaining([
        '/id: must equal the folder name "other"',
        '/users/0/role: no role "ceo" under /roles',
        '/roles/owner/landing: "questions" is not in /roles/owner/screens',
        '/currencies/base: "GBP" is not listed in /currencies/display',
      ]),
    );
  });

  it("stops start-up with a clear message for an invalid file", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cfg-"));
    fs.mkdirSync(path.join(tmp, "customers", "bad"), { recursive: true });
    fs.cpSync(path.join(ROOT, "customers", "_base"), path.join(tmp, "customers", "_base"), { recursive: true });
    fs.copyFileSync(path.join(ROOT, "customers", "config.schema.json"), path.join(tmp, "customers", "config.schema.json"));
    const c = valid();
    c.id = "bad";
    c.brand.primary = "red";
    fs.writeFileSync(path.join(tmp, "customers", "bad", "config.json"), JSON.stringify(c));
    expect(() => loadConfig(tmp, "bad", {})).toThrow(ConfigError);
    expect(() => loadConfig(tmp, "bad", {})).toThrow(/\/brand\/primary: must match pattern/);
    fs.writeFileSync(path.join(tmp, "customers", "bad", "config.json"), "{ not json");
    expect(() => loadConfig(tmp, "bad", {})).toThrow(/not valid JSON/);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("refuses a customer id that is not a plain folder name", () => {
    for (const id of ["../fixtures", "a/b", "", "Nord"]) expect(() => loadConfig(ROOT, id, {})).toThrow(ConfigError);
    expect(() => loadConfig(ROOT, "does-not-exist", {})).toThrow(/not found/);
  });

  it("uses DATA_DIR over the config path, and warns when answers would mix with the fixtures' answers", () => {
    const l = loadConfig(ROOT, "nordlicht", { DATA_DIR: "/some/where/else" });
    expect(l.dataDir).toBe("/some/where/else");
    expect(l.warnings.join(" ")).toMatch(/answers\.path/);
  });

  it("falls back to stone-900 when the brand colour is too light, with a warning", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cfg-"));
    fs.cpSync(path.join(ROOT, "customers"), path.join(tmp, "customers"), { recursive: true });
    const c = valid();
    c.brand.primary = "#ffd700";
    fs.writeFileSync(path.join(tmp, "customers", "nordlicht", "config.json"), JSON.stringify(c));
    const l = loadConfig(tmp, "nordlicht", {});
    expect(l.config.brand.primary).toBe("#1c1917");
    expect(l.warnings[0]).toMatch(/4\.5:1/);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("picks the customer from CUSTOMER or customers/default.json", () => {
    expect(customerIdFrom(ROOT, { CUSTOMER: "other" })).toBe("other");
    expect(customerIdFrom(ROOT, {})).toBe("nordlicht");
  });

  it("never sends file paths to the browser", () => {
    const pub = publicConfig(loadConfig(ROOT, "nordlicht", {}).config);
    expect(pub).not.toHaveProperty("data");
    expect(pub).not.toHaveProperty("answers");
  });
});
