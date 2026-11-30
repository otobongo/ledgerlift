// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ev, install, renderAt } from "./harness";
import { fixtures, testConfig } from "../../fixtures";
import { isAboveDirectorAmount } from "@/domain/rules";

const OWNER = "owner";
const handed = ev("handover", "finance-lead", "finance_lead", "2026-11-28T09:00:00.000Z");
const opened = ev("opened", "tax-advisor", "tax_advisor", "2026-11-28T09:30:00.000Z");
const signoff = ev("signoff", "finance-lead", "finance_lead", "2026-11-28T11:00:00.000Z");
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("S9 managing director overview", () => {
  it("says Not yet with the open count, lists questions above the amount by type, and shows the details", async () => {
    install({ events: [handed, opened] });
    renderAt("/overview", OWNER);
    expect(await screen.findByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Not yet");
    expect(screen.getByText(/30 questions are open, with EUR .* behind them\./)).toBeInTheDocument();
    expect(screen.getByText(/Handed over .* Opened /)).toBeInTheDocument();
    expect(screen.getByText("Nothing is signed yet.")).toBeInTheDocument();

    const config = testConfig();
    const above = fixtures().decisions.filter((d) => isAboveDirectorAmount(d, config));
    const needs = within(screen.getByRole("heading", { level: 2, name: /^What needs you: questions above EUR 10,000\.00$/ }).closest("section")!);
    if (above.length === 0) expect(needs.getByText("No open questions above EUR 10,000.00.")).toBeInTheDocument();
    else {
      expect(needs.getAllByRole("row").length).toBeGreaterThanOrEqual(1 + above.length);
      expect(needs.getAllByRole("button", { name: /^Open source of / })).toHaveLength(above.length);
      expect(needs.queryByText(/\bD\d{4}\b/)).not.toBeInTheDocument();
      expect(needs.queryByRole("button", { name: /\bD\d{4}\b/ })).not.toBeInTheDocument();
    }
    const details = within(screen.getByRole("heading", { level: 2, name: "Details" }).closest("section")!);
    expect(details.getByText("Receivables, before credit notes and overpayments")).toBeInTheDocument();
    expect(details.getByText("Bank matched").nextElementSibling?.textContent).toBe("27 of 37 transactions, 10 not matched");
    expect(details.getByRole("button", { name: "Open source of Books balance" })).toHaveTextContent("Balanced");
  });

  it("answers did the move work in one sentence with its reason, and says loads the way the arrival screen does", async () => {
    install({ events: [handed, opened] });
    renderAt("/overview", OWNER);
    await screen.findByRole("heading", { level: 1, name: "Overview" });
    expect(screen.getByRole("status")).toHaveTextContent("Not yet: the books balance and all data is loaded, but questions are still open.");
    const details = within(screen.getByRole("heading", { level: 2, name: "Details" }).closest("section")!);
    expect(details.getByText("Everything loaded.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\b\d+ of \d+ loads\b/);
  });

  it("says why when the books do not balance", async () => {
    install({ events: [handed], mutate: (d) => void (d.invoices[0]!.postings[0]!.debit = "999999.00") });
    renderAt("/overview", OWNER);
    await screen.findByRole("heading", { level: 1, name: "Overview" });
    expect(screen.getByRole("status")).toHaveTextContent("Not yet: the books do not balance.");
  });

  it("keeps the demo switch reachable in the header, since the owner has no sidebar", async () => {
    install({ events: [handed] });
    renderAt("/overview", OWNER);
    await screen.findByRole("heading", { level: 1, name: "Overview" });
    const header = screen.getByRole("banner");
    // The company name sits in the same header and leads to the owner's start page (no breadcrumb since the one-shell layout).
    expect(within(header).getByRole("link", { name: testConfig().company.name })).toHaveAttribute("href", "/overview");
    await userEvent.click(within(header).getByRole("button", { name: /Switch user/ }));
    expect(await screen.findByRole("menuitemradio", { name: /Finance Lead/ })).toBeInTheDocument();
  });

  it("shows personal data to nobody: no e-mail, bank or VAT ID, and no failed-load line", async () => {
    const h = install({ events: [handed] });
    renderAt("/overview", OWNER);
    await screen.findByRole("heading", { level: 1, name: "Overview" });
    const text = document.body.textContent ?? "";
    for (const p of h.data.partners) for (const v of [p.email, p.iban, p.vat_id, p.contact_person, p.name]) if (v) expect(text).not.toContain(v);
    expect(text).not.toMatch(/load failed/i);
  });

  it("says Signed with who and when once signed, with a link to the signed version", async () => {
    install({ events: [handed, signoff] });
    renderAt("/overview", OWNER);
    await screen.findByRole("heading", { level: 1, name: "Overview" });
    expect(screen.getByRole("status")).toHaveTextContent("Signed");
    expect(screen.getByText(/Signed on .* by Finance lead\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open signed version" })).toHaveAttribute("href", "/versions/1");
  });

  it("does not say Signed while a load is still running, and marks the figures not final", async () => {
    install({ events: [handed, signoff], mutate: (d) => void (d.summary.loads[0]!.status = "running") });
    renderAt("/overview", OWNER);
    await screen.findByRole("heading", { level: 1, name: "Overview" });
    expect(screen.getByRole("status")).toHaveTextContent("Not yet");
    expect(screen.getByText("Not final")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open signed version" })).not.toBeInTheDocument();
  });

  it("says there are no questions above the amount when none are", async () => {
    install({ events: [handed], mutate: (d) => void (d.decisions.forEach((x) => (x.amount_affected = null))) });
    renderAt("/overview", OWNER);
    expect(await screen.findByText("No open questions above EUR 10,000.00.")).toBeInTheDocument();
  });
});
