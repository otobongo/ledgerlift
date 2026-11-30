// @vitest-environment jsdom
// S1 What arrived, against the fixtures.
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { arrivalSummary } from "../../../src/domain/arrival";
import { openItemPositions } from "../../../src/domain/positions";
import { formatMoney } from "../../../src/domain/money";
import { fixtures, testConfig } from "../../fixtures";
import { renderAt, setup, version } from "./harness";

afterEach(() => vi.unstubAllGlobals());
const openDetails = async () => userEvent.click(await screen.findByRole("tab", { name: "Details" }));
const money = (m: Parameters<typeof formatMoney>[0]) => formatMoney(m, "en-GB");

describe("S1 What arrived", () => {
  it("says in one line that a load failed, booked nothing and was retried, and how many questions wait", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    expect(await screen.findByRole("heading", { level: 1, name: "What arrived" })).toBeInTheDocument();
    expect(screen.getByText(/One load failed, booked nothing, and its retry finished\. 30 questions are waiting for you\./)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start questions" }).getAttribute("href")).toMatch(/^\/questions\/D\d+$/);
  });

  it("shows what came in with one row per kind and currency, each invoice amount a figure, never two currencies in a cell", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await openDetails();
    await screen.findByText("What came in");
    const a = arrivalSummary(fixtures(), testConfig());
    const table = screen.getAllByRole("table")[0]!;
    const rows = within(table).getAllByRole("row").slice(1);
    for (const k of a.kinds) {
      const name = k.kind === "salesInvoice" ? "Sales invoices" : k.kind === "supplierInvoice" ? "Supplier invoices" : k.kind === "creditNote" ? "Credit notes" : k.kind === "bankTransaction" ? "Bank transactions" : k.kind === "customer" ? "Customers" : "Suppliers";
      const mine = rows.filter((r) => r.getAttribute("data-kind") === k.kind);
      expect(within(mine[0]!).getByText(name)).toBeInTheDocument();
      if (k.kind === "bankTransaction") {
        expect(mine).toHaveLength(a.bank.moneyIn.length + a.bank.moneyOut.length);
        for (const c of [...a.bank.moneyIn, ...a.bank.moneyOut]) expect(mine.some((r) => within(r).queryByText(c.currency) && within(r).queryByText(formatMoney(c.amount, "en-GB", { code: false })))).toBe(true);
      } else if (!k.hasAmount) {
        expect(mine).toHaveLength(1);
        expect(within(mine[0]!).getByText("No amount")).toBeInTheDocument();
      } else {
        expect(mine).toHaveLength(k.byCurrency.length);
        for (const c of k.byCurrency) expect(within(table).getByRole("button", { name: `Open source of ${name} ${money(c.amount)}` })).toBeInTheDocument();
      }
    }
    for (const r of rows) expect(within(r).queryAllByText(/^(EUR|USD)$/).length).toBeLessThanOrEqual(1);
    expect(screen.getByText(/never added together|are never added together/)).toBeInTheDocument();
    expect(screen.getByText(/no opening balance/)).toBeInTheDocument();
    expect(screen.getByText(/Invoice dates run from/)).toBeInTheDocument();
  });

  it("each per-kind count with records behind it is an openable figure, and partners stay plain", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await openDetails();
    await screen.findByText("What came in");
    const a = arrivalSummary(fixtures(), testConfig());
    const table = screen.getAllByRole("table")[0]!;
    const multi = a.kinds.find((k) => k.hasAmount && k.amounts.length > 1)!;
    expect(multi).toBeTruthy(); // the fixtures have invoices in two currencies
    const labelOf = (k: string) => (k === "salesInvoice" ? "Sales invoices" : k === "supplierInvoice" ? "Supplier invoices" : k === "creditNote" ? "Credit notes" : k === "bankTransaction" ? "Bank transactions" : k === "customer" ? "Customers" : "Suppliers");
    for (const k of a.kinds.filter((x) => x.hasAmount)) {
      const row = within(table).getByText(labelOf(k.kind)).closest("tr")!;
      expect(within(row).getByRole("button", { name: `Open source of ${k.loaded} ${labelOf(k.kind)}` })).toBeInTheDocument();
    }
    const partner = within(table).getByText("Customers").closest("tr")!;
    expect(within(partner).queryByRole("button", { name: /^Open source of \d+ Customers$/ })).not.toBeInTheDocument();
    await userEvent.click(within(within(table).getByText(labelOf(multi.kind)).closest("tr")!).getByRole("button", { name: new RegExp(`^Open source of ${multi.loaded} `) }));
    const dialog = await screen.findByRole("dialog", { name: "Where this number came from" });
    expect(within(dialog).getByText(/each currency/)).toBeInTheDocument();
  });

  it("stacks its tables below 768 px: a class for the stacked layout and a column name on every cell", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await openDetails();
    await screen.findByText("What came in");
    const tables = screen.getAllByRole("table");
    expect(tables.length).toBeGreaterThanOrEqual(2);
    for (const table of tables) {
      expect(table).toHaveClass("stack-table");
      for (const cell of table.querySelectorAll("tbody td:not([colspan])")) expect(cell.getAttribute("data-label")).toBeTruthy();
    }
    const first = tables[0]!.querySelector("tbody td")!;
    expect(first.getAttribute("data-label")).toBe("Kind");
  });

  it("a figure opens its source: duplicates are counted, not listed", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await openDetails();
    await userEvent.click(await screen.findByRole("button", { name: /Open source of 72 duplicate rows removed/ }));
    const dialog = await screen.findByRole("dialog", { name: "Where this number came from" });
    expect(within(dialog).getByText("72 export rows were removed as duplicates.")).toBeInTheDocument();
    expect(within(dialog).getByText("The engine counted these and did not list them.")).toBeInTheDocument();
  });

  it("keeps the load history one click down, with the error text and the retry", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await openDetails();
    expect(await screen.findByText("What came in")).toBeInTheDocument();
    expect(screen.queryByText(/Timed out after 600 s/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load history" }));
    expect(screen.getByText("Load load-03 failed.")).toBeInTheDocument();
    expect(screen.getByText(/Timed out after 600 s/)).toBeInTheDocument();
    expect(screen.getByText(/Its retry, load-04, finished\./)).toBeInTheDocument();
    expect(screen.getByText("Retried by")).toBeInTheDocument();
  });

  it("lists open items per partner as receivables and payables, netting credit notes and overpayments, one click down", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await openDetails();
    const pos = openItemPositions(fixtures(), ["EUR", "USD"]);
    const trigger = await screen.findByRole("button", { name: /Receivables: customers owe you/ });
    expect(screen.getByRole("button", { name: /Payables: you owe suppliers/ })).toBeInTheDocument();
    // The net balance per currency sits in view without opening anything.
    for (const m of pos.receivables.totals) expect(screen.getAllByText(money(m)).length).toBeGreaterThan(0);
    // The way from the open invoices to the balance, per currency where something comes off; nothing comes off payables.
    const eur = pos.receivables.steps.find((x) => x.currency === "EUR")!;
    const steps = screen.getByLabelText("How the EUR balance is made up");
    for (const m of [eur.invoices, eur.credits, eur.overpaid, eur.balance]) expect(within(steps).getByText(money(m))).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^How the EUR balance is made up$/)).toHaveLength(1);
    await userEvent.click(trigger);
    const first = pos.receivables.partners[0]!;
    expect(screen.getAllByRole("button", { name: `Open source of Balance ${first.currency}` }).length).toBeGreaterThan(0);
    for (const m of pos.receivables.totals) expect(screen.getByText(`Total ${m.currency}`)).toBeInTheDocument();
    expect(screen.getByText(/Credit notes and overpayments take off what is open/)).toBeInTheDocument();
  });

  it("says the books balance, with the debits and credits as figures", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await openDetails();
    const a = arrivalSummary(fixtures(), testConfig());
    expect(await screen.findByText("Balanced")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Open source of Debits ${money(a.balance.debits)}` })).toBeInTheDocument();
  });

  it("a returning visit says where you stopped and continues there", async () => {
    setup({ user: "finance-lead", answers: { versions: [version(1, "D0001", "use_net_plus_vat")] } });
    renderAt("/arrived");
    expect(await screen.findByText(/You stopped at/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue questions" })).toBeInTheDocument();
    expect(screen.getByText(/29 questions are waiting for you\./)).toBeInTheDocument();
  });

  it("the tax advisor reads it without the questions button, with the load history already open", async () => {
    setup({ user: "tax-advisor" });
    renderAt("/arrived");
    expect(await screen.findByText(/Timed out after 600 s/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Start questions" })).not.toBeInTheDocument();
    expect(screen.queryByText(/questions are waiting/)).not.toBeInTheDocument();
  });

  it("a missing file is named and its kinds say Not loaded, never 0", async () => {
    setup({ user: "finance-lead", missing: ["invoices.json"] });
    renderAt("/arrived");
    expect(await screen.findByText("A data file is missing or unreadable")).toBeInTheDocument();
    expect(screen.getAllByText(/invoices\.json/).length).toBeGreaterThan(0);
    const table = screen.getByRole("table");
    expect(within(table).getAllByText("Not loaded").length).toBe(6);
    expect(screen.queryByRole("link", { name: "Start questions" })).not.toBeInTheDocument();
  });

  it("a server error shows the plain error with a retry", async () => {
    setup({ user: "finance-lead", failData: true });
    renderAt("/arrived");
    expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
