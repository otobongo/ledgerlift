// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ev, install, renderAt } from "./harness";

const FL = "finance-lead";
const handedOver = [ev("handover", FL, "finance_lead", "2026-11-28T09:00:00.000Z")];
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("S6 sign off", () => {
  it("opens the dialog, keeps Sign off off until the tick, then signs and shows the signed version", async () => {
    const h = install({ events: handedOver });
    renderAt("/sign-off", FL);
    expect(await screen.findByRole("heading", { level: 1, name: "Sign off the books" })).toBeInTheDocument();
    expect(screen.getByText("No answers changed since hand-over.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign off books" }));

    const dialog = await screen.findByRole("dialog", { name: "Sign off the books?" });
    expect(within(dialog).getByText(/approximate payment matches/)).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Open the list the advisor sees" })).toHaveAttribute("href", "/handover#unreviewed");
    const confirm = within(dialog).getAllByRole("button", { name: "Sign off books" }).at(-1)!;
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByText("Tick the box to sign.")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /complete as far as I know/ }));
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);

    expect(await screen.findByRole("heading", { level: 1, name: "Signed version" })).toBeInTheDocument();
    expect(h.file().events.map((e) => e.kind)).toEqual(["handover", "signoff"]);
    expect(screen.getByText(/Signed on .* by Finance Lead \(sample\), Finance lead\./)).toBeInTheDocument();
  });

  it("cancel closes the dialog and signs nothing", async () => {
    const h = install({ events: handedOver });
    renderAt("/sign-off", FL);
    await userEvent.click(await screen.findByRole("button", { name: "Sign off books" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(h.file().events.map((e) => e.kind)).toEqual(["handover"]);
    expect(screen.getByRole("button", { name: "Sign off books" })).toHaveFocus();
  });

  it("is not possible before the hand-over, and says why", async () => {
    install();
    renderAt("/sign-off", FL);
    expect(await screen.findByRole("button", { name: "Sign off books" })).toBeDisabled();
    expect(screen.getAllByText("Off until the books are handed over.").length).toBe(1);
    expect(screen.getByRole("link", { name: "Go to the hand-over" })).toHaveAttribute("href", "/handover");
  });

  it("keeps the dialog and the tick when signing fails", async () => {
    const h = install({ events: handedOver, failWrites: true });
    renderAt("/sign-off", FL);
    await userEvent.click(await screen.findByRole("button", { name: "Sign off books" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("checkbox"));
    await userEvent.click(within(dialog).getAllByRole("button", { name: "Sign off books" }).at(-1)!);
    expect(await within(dialog).findByText(/The books were not signed/)).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox")).toBeChecked();
    expect(within(dialog).getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(h.file().events.map((e) => e.kind)).toEqual(["handover"]);
  });

  it("lists answers changed since the hand-over first", async () => {
    const probe = install();
    const d = probe.data.decisions[0]!;
    vi.unstubAllGlobals();
    install({
      events: handedOver,
      versions: [{ seq: 1, decisionId: d.id, optionId: d.options[0]!.id, previousOptionId: null, userId: FL, role: "finance_lead", at: "2026-11-28T10:00:00.000Z", kind: "answer" }],
    });
    renderAt("/sign-off", FL);
    const heading = await screen.findByRole("heading", { level: 2, name: "Changed since hand-over" });
    const table = within(heading.closest("section")!).getByRole("table");
    expect(within(table).getByText(d.options[0]!.label)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign off books" }));
    expect(await screen.findByText("1 answer changed since hand-over, listed on the page behind.")).toBeInTheDocument();
  });
});
