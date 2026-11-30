// @vitest-environment jsdom
// S1 What arrived: the Summary and Details tabs, against the fixtures.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { AppDataProvider } from "../../../src/app/data";
import { AppRoutes } from "../../../src/app/App";
import { RequireReady } from "../../../src/app/Shell";
import { loadConfig } from "../../../server/config";
import { arrivalSummary } from "../../../src/domain/arrival";
import { formatMoney } from "../../../src/domain/money";
import { ROOT, fixtures, testConfig } from "../../fixtures";
import { renderAt, setup } from "./harness";

afterEach(() => vi.unstubAllGlobals());

/** The app at a route, with the URL and a Back button in hand. */
function renderRouter(route: string) {
  const Probe = () => {
    const { pathname, search, hash } = useLocation();
    const navigate = useNavigate();
    return (
      <>
        <output data-testid="url">{pathname + search + hash}</output>
        <button type="button" onClick={() => navigate(-1)}>
          Test back
        </button>
      </>
    );
  };
  render(
    <AppDataProvider>
      <MemoryRouter initialEntries={[route]}>
        <RequireReady>
          <AppRoutes />
        </RequireReady>
        <Probe />
      </MemoryRouter>
    </AppDataProvider>,
  );
}
const url = () => screen.getByTestId("url").textContent;
const tab = (name: string) => screen.findByRole("tab", { name });
const rowOf = (question: string) => screen.getByText(question).closest("tr")!;

describe("S1 summary tab", () => {
  it("opens on Summary for the finance lead, six questions in order, each cell labelled", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    expect(await tab("Summary")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { level: 2, name: "Migration summary" })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(table).toHaveClass("stack-table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.querySelector("td")!.textContent)).toEqual(["Did everything arrive?", "Did anything go wrong?", "Do the books balance?", "Do the payments match?", "How sure is the system?", "What is left for you?"]);
    for (const r of rows) expect([...r.querySelectorAll("td")].map((c) => c.getAttribute("data-label"))).toEqual(["Question", "Answer", "Status"]);
    expect(rowOf("Did anything go wrong?")).toHaveTextContent("1 of 4 loads failed. It booked nothing, and its retry finished.");
    expect(within(rowOf("Did anything go wrong?")).getByText("Resolved").querySelector("svg")).not.toBeNull();
    const left = rowOf("What is left for you?");
    expect(left).toHaveTextContent("30 questions open, 0 answered.");
    expect(within(left).getByRole("link")).toHaveAttribute("href", "/questions");
    expect(screen.getByText("Not checked here: opening balances and the old system's own totals.")).toBeInTheDocument();
    expect(screen.queryByText("What came in")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\{\w+\}|\[[a-z]\w*\./);
  });

  it("opens on Details for the tax advisor, whose Summary has no question about what is left", async () => {
    setup({ user: "tax-advisor" });
    renderAt("/arrived");
    expect(await tab("Details")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("What came in")).toBeInTheDocument();
    await userEvent.click(await tab("Summary"));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(6);
    expect(screen.queryByText("What is left for you?")).not.toBeInTheDocument();
  });

  it("keeps the tab in the URL beside other parameters, and Back returns to the previous tab", async () => {
    setup({ user: "finance-lead" });
    renderRouter("/arrived?keep=1");
    await userEvent.click(await tab("Details"));
    expect(url()).toBe("/arrived?keep=1&view=details");
    expect(screen.getByText("What came in")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Test back" }));
    await waitFor(async () => expect(await tab("Summary")).toHaveAttribute("aria-selected", "true"));
    expect(url()).toBe("/arrived?keep=1");
  });

  it("falls back to the default for an unknown tab", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?view=nonsense");
    expect(await tab("Summary")).toHaveAttribute("aria-selected", "true");
  });

  it("moves between tabs with the arrow keys", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    (await tab("Summary")).focus();
    await userEvent.keyboard("{ArrowRight}");
    // The tab list moves focus on a timer, so wait for it.
    await waitFor(async () => expect(await tab("Details")).toHaveFocus());
    await waitFor(async () => expect(await tab("Details")).toHaveAttribute("aria-selected", "true"));
  });

  it.each([
    ["See export rows", "s1-rows"],
    ["See the balance check", "s1-balance"],
    ["See who decided and how sure", "s1-decided"],
    ["See load history", "s1-loads"],
  ])("%s opens Details with focus on that section", async (name, id) => {
    setup({ user: "finance-lead" });
    renderRouter("/arrived?keep=1");
    await userEvent.click(await screen.findByRole("link", { name }));
    expect(await tab("Details")).toHaveAttribute("aria-selected", "true");
    expect(url()).toBe(`/arrived?keep=1&view=details#${id}`);
    expect(document.getElementById(id)).toHaveFocus();
    if (id === "s1-loads") expect(screen.getByText("Load load-03 failed.")).toBeInTheDocument();
  });

  it("a figure in the summary opens its source and closing it keeps the tab", async () => {
    setup({ user: "tax-advisor" });
    renderRouter("/arrived?view=summary");
    await userEvent.click(await screen.findByRole("button", { name: "Open source of 72 duplicate rows removed" }));
    expect(await screen.findByRole("dialog", { name: "Where this number came from" })).toBeInTheDocument();
    expect(url()).toBe("/arrived?view=summary&trace=total%3Aduplicates-removed");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(url()).toBe("/arrived?view=summary");
    expect(await tab("Summary")).toHaveAttribute("aria-selected", "true");
  });

  it("every figure in the summary opens a source that exists", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await tab("Summary");
    const names = [...new Set([...document.querySelectorAll("[data-figure]")].map((b) => b.getAttribute("aria-label")!))];
    expect(names.length).toBeGreaterThanOrEqual(6);
    for (const name of names) {
      await userEvent.click(screen.getByRole("button", { name }));
      const dialog = await screen.findByRole("dialog");
      expect(dialog).not.toHaveTextContent(/not found|not in the data/i);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    }
  });

  it("the second customer's words render", async () => {
    const second = loadConfig(ROOT, "brandt-voss", {}).config;
    setup({ user: "finance-lead", config: (c) => void ((c.words = second.words), (c.roles = second.roles), (c.users = second.users)) });
    window.sessionStorage.setItem("demo-user", "practice-manager");
    renderAt("/arrived");
    expect(await screen.findByRole("heading", { level: 2, name: "Migration summary" })).toBeInTheDocument();
    expect(within(screen.getByRole("navigation", { name: "Pages" })).getByText("Ready for the accountant")).toBeInTheDocument();
    await userEvent.click(await tab("Details"));
    expect(within(screen.getAllByRole("table")[0]!).getByText("Client invoices")).toBeInTheDocument();
  });

  it("a missing file shows the missing notice without tabs", async () => {
    setup({ user: "finance-lead", missing: ["invoices.json"] });
    renderAt("/arrived");
    expect(await screen.findByText("A data file is missing or unreadable")).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
});

describe("S1 details fixes", () => {
  it("each currency row has its own count, and the rows of a kind add up to its total", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?view=details");
    await screen.findByText("What came in");
    const a = arrivalSummary(fixtures(), testConfig());
    const table = screen.getAllByRole("table")[0]!;
    const counts = (kind: string) => [...table.querySelectorAll(`tr[data-kind="${kind}"]`)].map((r) => Number(r.querySelector('[data-label="Loaded"]')!.textContent));
    for (const k of a.kinds.filter((x) => x.hasAmount && x.kind !== "bankTransaction")) expect(counts(k.kind)).toEqual(k.byCurrency.map((c) => c.count));
    const bank = [...a.bank.moneyIn, ...a.bank.moneyOut].map((c) => c.count);
    expect(counts("bankTransaction")).toEqual(bank);
    expect(within(table).getAllByText(/in total\./).length).toBeGreaterThanOrEqual(2);
    const multi = a.kinds.find((k) => k.byCurrency.length > 1 && k.kind === "salesInvoice")!;
    expect(screen.getByRole("button", { name: `Open source of ${multi.byCurrency[1]!.count} Sales invoices in ${multi.byCurrency[1]!.currency}` })).toBeInTheDocument();
  });

  it("puts no space before a comma or a full stop, and keeps the direction apart from the kind", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?view=details");
    await screen.findByText("What came in");
    const a = arrivalSummary(fixtures(), testConfig());
    const m = (x: typeof a.balance.debits) => formatMoney(x, "en-GB");
    // One element holds the whole sentence, so a flex gap cannot split a figure from its punctuation.
    const sentence = screen.getByRole("button", { name: `Open source of Debits ${m(a.balance.debits)}` }).parentElement!;
    expect(sentence.textContent).toBe(`Debits ${m(a.balance.debits)}, credits ${m(a.balance.credits)}.`);
    expect(sentence.className).not.toContain("flex");
    expect(document.querySelector('tr[data-kind="bankTransaction"] td')!.textContent).toBe("Bank transactionsMoney in");
  });
});

describe("sidebar words", () => {
  it("say Ready for hand-over and After hand-over for sign-off before hand-over", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    const nav = await screen.findByRole("navigation", { name: "Pages" });
    expect(await within(nav).findByText("Ready")).toBeInTheDocument();
    expect(within(nav).getByText("After hand-over")).toBeInTheDocument();
    expect(nav).not.toHaveTextContent(/Can hand over|Locked/);
  });

  it("the advisor never sees the finance lead's Ready", async () => {
    setup({ user: "tax-advisor" });
    renderAt("/arrived");
    const nav = await screen.findByRole("navigation", { name: "Pages" });
    expect(await within(nav).findByText("Not handed over")).toBeInTheDocument();
    expect(nav).not.toHaveTextContent("Ready");
  });
});
