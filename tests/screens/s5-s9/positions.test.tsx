// @vitest-environment jsdom
// Positions per role: the advisor sees open items and account balances; the managing director sees account
// totals by type only; the hand-over check prints money out without a minus sign.
import { screen, within } from "@testing-library/react";
import { ev, install, renderAt } from "./harness";
import { arrivalSummary } from "@/domain/arrival";
import { formatMoney } from "@/domain/money";
import { fixtures, testConfig } from "../../fixtures";

const handed = [ev("handover", "finance-lead", "finance_lead", "2026-11-28T09:00:00.000Z")];
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("positions per role", () => {
  it("the advisor sees open items per customer and supplier, open, and account balances per account", async () => {
    install({ events: handed });
    renderAt("/advisor", "tax-advisor");
    expect(await screen.findByRole("heading", { level: 2, name: "Open items: receivables and payables" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Receivables: customers owe you/ })).toHaveAttribute("aria-expanded", "true");
    const acc = within(screen.getByRole("heading", { level: 2, name: "Account balances" }).closest("section")!);
    expect(acc.getByRole("button", { name: "Open source of Account 1200" })).toBeInTheDocument();
    expect(acc.getByRole("columnheader", { name: "Balance (EUR)" })).toBeInTheDocument();
    expect(acc.getByText("All accounts")).toBeInTheDocument();
    expect(acc.getByText(/Payments and opening balances are not included/)).toBeInTheDocument();
  });

  it("the managing director sees no account totals or numbers, no open items per partner", async () => {
    install({ events: handed });
    renderAt("/overview", "owner");
    expect(await screen.findByRole("heading", { level: 2, name: "The migration in figures" })).toBeInTheDocument();
    for (const w of ["Account totals by type", "Assets", "Liabilities", "Revenue", "Expenses"]) expect(screen.queryByText(w)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Open source of Account \d+/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Receivables: customers owe you/)).not.toBeInTheDocument();
  });

  it("the hand-over check prints money out as a positive amount", async () => {
    install({});
    renderAt("/handover", "finance-lead");
    const a = arrivalSummary(fixtures(), testConfig());
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText(/money out (EUR|USD) -/)).not.toBeInTheDocument();
    for (const m of a.bank.unmatchedOut) expect(screen.getAllByText(formatMoney({ currency: m.currency, minor: -m.minor }, "en-GB")).length).toBeGreaterThan(0);
  });
});
