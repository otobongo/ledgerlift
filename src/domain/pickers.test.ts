import { checkDetail, normaliseVatId, pickerCandidates, pickerKind, vatIdProblem } from "./pickers";
import { indexData } from "./indexes";
import { bulkEligibility } from "./rules";
import { fixtures, testConfig } from "../../tests/fixtures";

const data = fixtures();
const idx = indexData(data);
const dec = (id: string) => data.decisions.find((d) => d.id === id)!;

describe("which options need a second value", () => {
  it("maps the three option templates and nothing else", () => {
    expect(pickerKind(dec("D0117"), "assign_invoice")).toBe("invoice");
    expect(pickerKind(dec("D0114"), "pick_credit_note")).toBe("creditNote");
    expect(pickerKind(dec("D0167"), "enter")).toBe("vatId");
    expect(pickerKind(dec("D0117"), "leave_open")).toBeNull();
    expect(pickerKind(dec("D0117"), null)).toBeNull();
    expect(pickerKind({ type: "overpayment" }, "assign_invoice")).toBeNull();
  });

  it("blocks bulk accept of a suggestion that needs a second value", () => {
    expect(bulkEligibility(dec("D0114"), testConfig())).toEqual({ eligible: false, reason: "needsChoice" });
  });
});

describe("candidates", () => {
  it("lists open receivable invoices for a receipt, closest open amount first", () => {
    const c = pickerCandidates(idx, dec("D0117"), "invoice");
    expect(c.length).toBeGreaterThan(0);
    expect(c.every((x) => x.invoice.type === "invoice" && x.invoice.direction === "receivable" && x.open.minor > 0n)).toBe(true);
    const eur = c.filter((x) => x.difference);
    for (let i = 1; i < eur.length; i++) {
      const a = eur[i - 1]!.difference!.minor;
      const b = eur[i]!.difference!.minor;
      expect((a < 0n ? -a : a) <= (b < 0n ? -b : b)).toBe(true);
    }
    // other currencies after the same-currency ones, with no difference
    const firstNull = c.findIndex((x) => !x.difference);
    if (firstNull >= 0) expect(c.slice(firstNull).every((x) => !x.difference)).toBe(true);
  });

  it("lists open credit notes for a refund", () => {
    const c = pickerCandidates(idx, dec("D0114"), "creditNote");
    expect(c.map((x) => x.invoice.id)).toEqual(["RE-2026-01652"]);
    expect(c[0]!.open.minor).toBeGreaterThan(0n);
  });

  it("puts the question's own partner first when it is known", () => {
    const d = { ...dec("D0117"), references: [{ partner: "K00046" }, ...dec("D0117").references] };
    const c = pickerCandidates(idx, d, "invoice");
    expect(c[0]!.invoice.partner_id).toBe("K00046");
    expect(c[0]!.samePartner).toBe(true);
  });
});

describe("VAT ID check", () => {
  it("accepts a well-formed ID for the partner's country, normalised", () => {
    expect(vatIdProblem("de 123 456 789", "DE")).toBeNull();
    expect(normaliseVatId("de 123.456-789")).toBe("DE123456789");
    expect(vatIdProblem("FR12345678901", "FR")).toBeNull();
    expect(vatIdProblem("EL123456789", "GR")).toBeNull();
  });

  it("names empty, malformed and wrong-country IDs", () => {
    expect(vatIdProblem("  ", "DE")).toBe("empty");
    expect(vatIdProblem("DE00043", "DE")).toBe("format");
    expect(vatIdProblem("x/x", "FR")).toBe("format");
    expect(vatIdProblem("FR12345678901", "DE")).toBe("country");
    expect(vatIdProblem("AT12345678", null)).toBeNull();
  });
});

describe("checkDetail", () => {
  it("requires the value for an option that needs one", () => {
    expect(checkDetail(idx, dec("D0117"), "assign_invoice", undefined)).toEqual({ ok: false, error: "detail_required" });
    expect(checkDetail(idx, dec("D0117"), "assign_invoice", { kind: "invoice", value: "" })).toEqual({ ok: false, error: "detail_required" });
  });

  it("refuses a value on an option that takes none, and a value of the wrong kind", () => {
    expect(checkDetail(idx, dec("D0117"), "leave_open", { kind: "invoice", value: "RE-2026-00244" })).toEqual({ ok: false, error: "unexpected_detail" });
    expect(checkDetail(idx, dec("D0117"), "assign_invoice", { kind: "creditNote", value: "RE-2026-01652" })).toEqual({ ok: false, error: "invalid_detail" });
  });

  it("refuses an unknown or ineligible record id", () => {
    expect(checkDetail(idx, dec("D0117"), "assign_invoice", { kind: "invoice", value: "RE-0000-00000" })).toEqual({ ok: false, error: "unknown_record" });
    const paid = data.invoices.find((i) => i.payment.status === "paid" && i.direction === "receivable")!;
    expect(checkDetail(idx, dec("D0117"), "assign_invoice", { kind: "invoice", value: paid.id })).toEqual({ ok: false, error: "unknown_record" });
    expect(checkDetail(idx, dec("D0114"), "pick_credit_note", { kind: "creditNote", value: "RE-2026-00244" })).toEqual({ ok: false, error: "unknown_record" });
  });

  it("accepts a candidate, and normalises a VAT ID", () => {
    expect(checkDetail(idx, dec("D0117"), "assign_invoice", { kind: "invoice", value: "RE-2026-00244" })).toEqual({ ok: true, detail: { kind: "invoice", value: "RE-2026-00244" } });
    expect(checkDetail(idx, dec("D0167"), "enter", { kind: "vatId", value: "de123456789" })).toEqual({ ok: true, detail: { kind: "vatId", value: "DE123456789" } });
    expect(checkDetail(idx, dec("D0168"), "enter", { kind: "vatId", value: "DE123456789" })).toEqual({ ok: false, error: "invalid_detail" });
  });
});
