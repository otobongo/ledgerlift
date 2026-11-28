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
