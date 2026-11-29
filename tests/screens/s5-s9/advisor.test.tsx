// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ev, install, renderAt } from "./harness";

const TA = "tax-advisor";
const handed = [ev("handover", "finance-lead", "finance_lead", "2026-11-28T09:00:00.000Z")];
beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("S8 tax advisor", () => {
  it("shows books, VAT per invoice with month and rate, not-checked list, and marks the hand-over opened", async () => {
    const h = install({ events: handed });
    renderAt("/advisor", TA);
    expect(await screen.findByRole("heading", { level: 1, name: "Hand-over" })).toBeInTheDocument();
    expect(screen.getByText("Read-only")).toBeInTheDocument();
    const vat = within(screen.getByRole("heading", { level: 2, name: "VAT per invoice" }).closest("section")!);
    const inv = h.data.invoices.slice().sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))[0]!;
    const row = vat.getByRole("button", { name: `Open source of ${inv.id}` }).closest("tr")!;
    expect(within(row).getByRole("button", { name: `Open source of VAT rate % ${inv.id}` })).toHaveTextContent(`${inv.original.vat_rate_percent} %`);
    expect(within(row).getByText("Not in the data")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Not checked here" })).toBeInTheDocument();
    await waitFor(() => expect(h.file().events.map((e) => e.kind)).toEqual(["handover", "opened"]));
  });

  it("says nothing is handed over yet and does not mark anything opened", async () => {
    const h = install();
    renderAt("/advisor", TA);
    expect(await screen.findByText(/has not handed the books over yet/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "VAT per invoice" })).not.toBeInTheDocument();
    expect(h.file().events).toEqual([]);
  });

  it("sends a note on a figure; it is stored for the finance lead", async () => {
    const h = install({ events: handed });
    renderAt("/advisor", TA);
    const section = within((await screen.findByRole("heading", { level: 2, name: "Open questions by amount" })).closest("section")!);
    await userEvent.click(section.getAllByRole("button", { name: /^Add note on / })[0]!);
    await userEvent.type(section.getByRole("textbox"), "Please confirm the account");
    await userEvent.click(section.getByRole("button", { name: "Send note" }));
    await waitFor(() => expect(h.file().notes).toHaveLength(1));
    expect(h.file().notes[0]).toMatchObject({ text: "Please confirm the account", userId: TA });
    expect(h.file().notes[0]!.figure).toMatch(/^decision:/);
    expect(await section.findByText(/^Note sent /)).toBeInTheDocument();
  });

  it("keeps the text and says so when a note is not sent", async () => {
    install({ events: handed, failWrites: true });
    renderAt("/advisor", TA);
    const section = within((await screen.findByRole("heading", { level: 2, name: "Open questions by amount" })).closest("section")!);
    await userEvent.click(section.getAllByRole("button", { name: /^Add note on / })[0]!);
    await userEvent.type(section.getByRole("textbox"), "Lost?");
    await userEvent.click(section.getByRole("button", { name: "Send note" }));
    expect(await section.findByText("The note was not sent. Your text is still here.")).toBeInTheDocument();
    expect(section.getByRole("textbox")).toHaveValue("Lost?");
  });

  it("masks partner bank details until Show, and the server records the reveal", async () => {
    const h = install({ events: handed });
    renderAt("/advisor", TA);
    const section = within((await screen.findByRole("heading", { level: 2, name: "Engine decisions not sent for review" })).closest("section")!);
    const show = section.getAllByRole("button", { name: /^Show the full value of / })[0]!;
    const masked = show.getAttribute("aria-label")!.replace("Show the full value of ", "");
    expect(masked).toContain("•");
    await userEvent.click(show);
    expect(await section.findByRole("button", { name: "Hide" })).toBeInTheDocument();
    expect(h.file().events.some((e) => e.kind === "reveal")).toBe(true);
    expect(section.queryByText(masked)).not.toBeInTheDocument();
  });

  it("filters open questions to the ones that can change VAT, and clears the filter", async () => {
    install({ events: handed });
    renderAt("/advisor", TA);
    const section = within((await screen.findByRole("heading", { level: 2, name: "Open questions by amount" })).closest("section")!);
    const all = section.getAllByRole("row").length;
    await userEvent.click(section.getByRole("checkbox", { name: "Can change VAT" }));
    const filtered = section.getAllByRole("row").length;
    expect(filtered).toBeLessThan(all);
    expect(filtered).toBeGreaterThan(1);
  });

  it("shows no VAT questions message when the filter matches nothing", async () => {
    install({ events: handed, mutate: (d) => void (d.decisions = d.decisions.filter((x) => x.type !== "rounding_difference" && x.type !== "missing_country")) });
    renderAt("/advisor", TA);
    const section = within((await screen.findByRole("heading", { level: 2, name: "Open questions by amount" })).closest("section")!);
    await userEvent.click(section.getByRole("checkbox", { name: "Can change VAT" }));
    expect(section.getByText("No open question can change VAT.")).toBeInTheDocument();
    await userEvent.click(section.getByRole("button", { name: "Clear filters" }));
    expect(section.getAllByRole("row").length).toBeGreaterThan(1);
  });

  it("downloads the journal, and says so when the file was not created", async () => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    install({ events: handed });
    renderAt("/advisor", TA);
    const button = await screen.findByRole("button", { name: "Download journal (CSV)" });
    expect(screen.getByText(/one row per posting line/)).toBeInTheDocument();
    await userEvent.click(button);
    await waitFor(() => expect(screen.getByRole("button", { name: "Download journal (CSV)" })).toBeEnabled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it("journal failure shows an alert and a retry", async () => {
    install({ events: handed, failJournal: true });
    renderAt("/advisor", TA);
    await userEvent.click(await screen.findByRole("button", { name: "Download journal (CSV)" }));
    expect(await screen.findByText("The file was not created. Try again.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });
});
