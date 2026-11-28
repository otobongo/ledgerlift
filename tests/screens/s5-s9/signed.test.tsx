// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { ev, install, renderAt } from "./harness";

const signed = [
  ev("handover", "finance-lead", "finance_lead", "2026-11-28T09:00:00.000Z"),
  ev("signoff", "finance-lead", "finance_lead", "2026-11-28T11:00:00.000Z"),
];
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("S7 signed version", () => {
  it("reads as a plain statement: who and when, what was open, the books as signed", async () => {
    const probe = install();
    const openCount = probe.data.decisions.length;
    vi.unstubAllGlobals();
    install({ events: signed });
    renderAt("/versions/1", "finance-lead");
    expect(await screen.findByRole("heading", { level: 1, name: "Signed version" })).toBeInTheDocument();
    expect(screen.getByText("Signed, read-only")).toBeInTheDocument();
    expect(screen.getByText(/Signed on .* by Finance Lead \(sample\), Finance lead\./)).toBeInTheDocument();
    expect(screen.getByText(/The books are signed\. Answers can no longer change\./)).toBeInTheDocument();
    const open = within(screen.getByRole("heading", { level: 2, name: "Still open when it was signed" }).closest("section")!);
    expect(open.getByText(new RegExp(`^${openCount} questions open`))).toBeInTheDocument();
    expect(within(screen.getByRole("heading", { level: 2, name: "The books as signed" }).closest("section")!).getByText("Books balance")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Change after sign-off/ })).not.toBeInTheDocument();
  });

  it("lists advisor notes written after sign-off on the signed version", async () => {
    install({
      events: signed,
      notes: [
        { id: "n1", figure: "decision:x", text: "Before signing", userId: "tax-advisor", role: "tax_advisor", at: "2026-11-28T10:00:00.000Z" },
        { id: "n2", figure: "invoice:ER-1", text: "Please check the VAT on this one", userId: "tax-advisor", role: "tax_advisor", at: "2026-11-28T12:00:00.000Z" },
      ],
    });
    renderAt("/versions/1", "tax-advisor");
    expect(await screen.findByText("Please check the VAT on this one")).toBeInTheDocument();
    expect(screen.queryByText("Before signing")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open source of invoice:ER-1" })).toBeInTheDocument();
  });

  it("says so when nothing is signed, and for a version that does not exist", async () => {
    install();
    renderAt("/versions/1", "owner");
    expect(await screen.findByText("Nothing is signed yet.")).toBeInTheDocument();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
    install({ events: signed });
    renderAt("/versions/3", "owner");
    expect(await screen.findByText("There is no version 3. Only the signed version exists.")).toBeInTheDocument();
  });

  it("shows no personal fields to the managing director", async () => {
    const h = install({ events: signed });
    renderAt("/versions/1", "owner");
    await screen.findByText("Signed, read-only");
    const text = document.body.textContent ?? "";
    for (const p of h.data.partners) for (const v of [p.email, p.iban, p.vat_id]) if (v) expect(text).not.toContain(v);
  });
});
