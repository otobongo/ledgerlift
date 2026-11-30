// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ev, install, renderAt } from "./harness";

const FL = "finance-lead";
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("S5 hand-over", () => {
  it("shows the checks with real figures, what is not checked, and hands over", async () => {
    const h = install();
    renderAt("/handover", FL);
    expect(await screen.findByRole("heading", { level: 1, name: "Hand over to the tax advisor" })).toBeInTheDocument();
    const table = screen.getByRole("table", {});
    for (const row of ["Books balance", "Loads finished", "Bank transactions matched", "Questions answered", "Questions that can change VAT", "Engine decisions not sent for review"]) expect(within(table).getByText(row)).toBeInTheDocument();
    expect(within(table).getByText(/27 matched/)).toBeInTheDocument();
    // Not checked here, with the removed duplicates counted (72 in the fixtures) as a figure that opens its source.
    expect(screen.getByText("VAT returns already filed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open source of rows removed as duplicates" })).toHaveTextContent("72");

    const button = screen.getByRole("button", { name: "Hand over to advisor" });
    expect(button).toBeEnabled();
    expect(screen.getByText("Handing over with open questions is allowed.")).toBeInTheDocument();
    await userEvent.click(button);
    expect(await screen.findByText(/Handed over on .* Not opened yet\./)).toBeInTheDocument();
    expect(h.file().events.map((e) => e.kind)).toEqual(["handover"]);
    expect(screen.getByRole("link", { name: "Next: sign off the books" })).toBeInTheDocument();
  });

  it("is blocked, with the reason in words, when the books do not balance", async () => {
    install({ mutate: (d) => void (d.invoices[0]!.postings[0]!.debit = "123456.00") });
    renderAt("/handover", FL);
    const button = await screen.findByRole("button", { name: "Hand over to advisor" });
    expect(button).toBeDisabled();
    expect(screen.getByText("Off until the blocker above is fixed.")).toBeInTheDocument();
    expect(screen.getByText("The books do not balance.")).toBeInTheDocument();
    expect(screen.getByText("Does not balance")).toBeInTheDocument();
  });

  it("says nothing reached the advisor when the hand-over fails, and offers a retry", async () => {
    const h = install({ failWrites: true });
    renderAt("/handover", FL);
    await userEvent.click(await screen.findByRole("button", { name: "Hand over to advisor" }));
    expect(await screen.findByText("The books were not handed over. Nothing reached the advisor.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    expect(h.file().events).toEqual([]);
  });

  it("lists answers that changed after the hand-over and offers to hand over again", async () => {
    const probe = install();
    const decision = probe.data.decisions[0]!;
    vi.unstubAllGlobals();
    install({
      events: [ev("handover", FL, "finance_lead", "2026-11-28T09:00:00.000Z"), ev("opened", "tax-advisor", "tax_advisor", "2026-11-28T09:30:00.000Z")],
      versions: [{ seq: 1, decisionId: decision.id, optionId: decision.options[0]!.id, previousOptionId: null, userId: FL, role: "finance_lead", at: "2026-11-28T10:00:00.000Z", kind: "answer" }],
    });
    renderAt("/handover", FL);
    expect(await screen.findByRole("heading", { level: 2, name: "Changed since hand-over" })).toBeInTheDocument();
    expect(screen.getByText("1 answer changed after the advisor got the books.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: decision.title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hand over again" })).toBeEnabled();
    expect(screen.getByText(/Opened by the tax advisor on/)).toBeInTheDocument();
  });

  it("shows a skeleton before the data is in", () => {
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    window.sessionStorage.setItem("demo-user", FL);
    renderAt("/handover", FL);
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});

describe("narrow screens", () => {
  it("stacks the check table below 768 px, with a column name on each cell", async () => {
    install();
    renderAt("/handover", FL);
    await screen.findByRole("heading", { level: 1, name: "Hand over to the tax advisor" });
    const table = screen.getAllByRole("table")[0]!;
    expect(table).toHaveClass("stack-table");
    const first = table.querySelectorAll("tbody tr")[0]!;
    expect([...first.querySelectorAll("td")].map((c) => c.getAttribute("data-label"))).toEqual(["Check", "Status", "What it found"]);
  });
});

describe("sign-off signposting", () => {
  const signOffLink = () => screen.getByRole("link", { name: /^Sign off/ });

  it("lists Sign off last in the finance lead's sidebar, locked until hand-over", async () => {
    install();
    renderAt("/handover", FL);
    await screen.findByRole("heading", { level: 1, name: "Hand over to the tax advisor" });
    const nav = screen.getAllByRole("link").filter((l) => l.closest('[data-slot="sidebar-menu-item"]'));
    expect(nav.at(-1)).toBe(signOffLink());
    expect(signOffLink()).toHaveTextContent("After hand-over");
    expect(screen.queryByRole("link", { name: "Next: sign off the books" })).not.toBeInTheDocument();
  });

  it("says Ready after hand-over, with a Next: sign off line on the hand-over page, and Signed once signed", async () => {
    install({ events: [ev("handover", FL, "finance_lead", "2026-11-28T09:00:00.000Z")] });
    renderAt("/handover", FL);
    await screen.findByRole("heading", { level: 1, name: "Hand over to the tax advisor" });
    expect(signOffLink()).toHaveTextContent("Ready");
    expect(screen.getByRole("link", { name: "Next: sign off the books" })).toHaveAttribute("href", "/sign-off");
  });

  it("shows Signed in the sidebar after sign-off", async () => {
    install({ events: [ev("handover", FL, "finance_lead", "2026-11-28T09:00:00.000Z"), ev("signoff", FL, "finance_lead", "2026-11-28T11:00:00.000Z")] });
    renderAt("/handover", FL);
    await screen.findByRole("heading", { level: 1, name: "Hand over to the tax advisor" });
    expect(signOffLink()).toHaveTextContent("Signed");
  });

  it("words the disabled sign-off reason as Available after hand-over", async () => {
    install();
    renderAt("/sign-off", FL);
    await screen.findByRole("heading", { level: 1, name: "Sign off the books" });
    expect(screen.getByText("Available after hand-over")).toBeInTheDocument();
  });

  it("gives the advisor's sidebar the advisor's own state, never the finance lead's Ready", async () => {
    install({ events: [ev("handover", FL, "finance_lead", "2026-11-28T09:00:00.000Z")] });
    renderAt("/advisor", "tax-advisor");
    await screen.findByRole("heading", { level: 1, name: "Hand-over" });
    const link = screen.getAllByRole("link", { name: /^Hand-over/ })[0]!;
    expect(link).not.toHaveTextContent("Ready");
    expect(link).toHaveTextContent(/New, not opened|Opened/);
    expect(screen.getByRole("navigation", { name: "Pages" })).not.toHaveTextContent("Ready");
    expect(document.body.textContent).not.toMatch(/\bReady\b/);
  });
});
