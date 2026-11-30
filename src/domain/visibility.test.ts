import { dropPartnerNames, maskValue, redactForRole, showField } from "./visibility";
import type { BankTransaction, Invoice, Partner } from "./types";
import { fixtures, testConfig } from "../../tests/fixtures";

const config = testConfig();
const data = fixtures();
const p = data.partners[0]!;

describe("masking", () => {
  it("keeps only enough to recognise a value, and masking twice changes nothing", () => {
    expect(maskValue("iban", "DE25000000000000000004")).toBe("DE•• •••• •••• 0004");
    expect(maskValue("email", "customer-004@example.com")).toBe("c•••@example.com");
    expect(maskValue("contactPerson", "Contact 004")).toBe("C. 0.");
    expect(maskValue("iban", "")).toBe("");
    for (const [f, v] of [["iban", "DE25000000000000000004"], ["email", "a-b@example.org"], ["contactPerson", "Contact 004"]] as const)
      expect(maskValue(f, maskValue(f, v))).toBe(maskValue(f, v));
  });

  it("showField: masked until the server's revealed value is passed", () => {
    const masked = maskValue("iban", p.iban);
    expect(showField(config, "finance_lead", "iban", masked)).toEqual({ access: "mask", text: masked, canReveal: true });
    expect(showField(config, "finance_lead", "iban", masked, p.iban!)).toEqual({ access: "mask", text: p.iban, canReveal: false });
    expect(showField(config, "owner", "iban", "x", "x")).toEqual({ access: "hide", text: "", canReveal: false });
    expect(showField(config, "nobody", "email", "a@b.c").access).toBe("hide");
  });
});

describe("server-side redaction by role (same shape)", () => {
  it.each(["finance_lead", "tax_advisor"])("%s: contact person, e-mail and IBAN masked and flagged; names kept", (role) => {
    const [r] = redactForRole(config, role, "partners", [p]) as Partner[];
    expect(r!.name).toBe(p.name);
    expect(r!.iban).toBe(maskValue("iban", p.iban));
    expect(r!.email).toBe(maskValue("email", p.email));
    expect(r!.contact_person).toBe(maskValue("contactPerson", p.contact_person));
    expect(r!._masked!.sort()).toEqual(["contact_person", "email", "iban"]);
    const tx = data.bankTransactions.find((t) => t.counterparty_iban)!;
    const [t] = redactForRole(config, role, "bankTransactions", [tx]) as BankTransaction[];
    expect(t!.counterparty_iban).toBe(maskValue("iban", tx.counterparty_iban));
    expect(t!.counterparty_name).toBe(tx.counterparty_name);
  });

  it("managing director: personal fields and partner names absent", () => {
    const [r] = redactForRole(config, "owner", "partners", [p]) as Partner[];
    for (const f of ["contact_person", "email", "iban", "vat_id"]) expect(r).not.toHaveProperty(f);
    expect(r).not.toHaveProperty("name");
    expect(r!._masked).toBeUndefined();
    const [t] = redactForRole(config, "owner", "bankTransactions", data.bankTransactions.slice(0, 1)) as BankTransaction[];
    expect(t).not.toHaveProperty("counterparty_iban");
    const [i] = redactForRole(config, "owner", "invoices", data.invoices.slice(0, 1)) as Invoice[];
    expect(i).not.toHaveProperty("partner_name");
  });

  it("an unknown role gets every personal field dropped; other endpoints pass through", () => {
    const [r] = redactForRole(config, "nobody", "partners", [p]) as Partner[];
    expect(r).not.toHaveProperty("iban");
    expect(r).not.toHaveProperty("name");
    expect(redactForRole(config, "owner", "decisions", data.decisions)).toBe(data.decisions);
  });

  it("never changes the input", () => {
    redactForRole(config, "owner", "partners", data.partners);
    expect(data.partners[0]!.iban).toBe(p.iban);
  });
});

describe("partner names inside free text", () => {
  const partners = [{ id: "K1", name: "Nord" }, { id: "K2", name: "Nord (Ost) GmbH" }, { id: "K3", name: "" }, { id: "K4" }];
  it("replaces each known name by the id for a role that may not see names: longest first, any case, whole words only", () => {
    const v = { a: "Refund to NORD (ost) GmbH", b: ["Nord paid", "Nordwind paid"], c: 5, d: null };
    expect(dropPartnerNames(config, "owner", partners, v)).toEqual({ a: "Refund to K2", b: ["K1 paid", "Nordwind paid"], c: 5, d: null });
    expect(v.a).toBe("Refund to NORD (ost) GmbH");
  });
  it("leaves the text alone for a role that sees names, and when no names are known", () => {
    expect(dropPartnerNames(config, "finance_lead", partners, "Nord paid")).toBe("Nord paid");
    expect(dropPartnerNames(config, "owner", [], "Nord paid")).toBe("Nord paid");
  });
});
