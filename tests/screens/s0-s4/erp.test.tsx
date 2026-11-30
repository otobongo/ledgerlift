// @vitest-environment jsdom
// ERP review items: pickers for second-step answers, open items and payment status, currency rows, partner filter.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt, setup, version } from "./harness";

afterEach(() => vi.unstubAllGlobals());
beforeAll(() => {
  // cmdk scrolls the active option into view; jsdom has no layout.
  Element.prototype.scrollIntoView ??= () => {};
});

const h1 = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const sheet = () => screen.findByRole("dialog", { name: "Where this number came from" });

describe("S3 pickers", () => {
  it("assigning a receipt needs an invoice: nothing is saved without one, and the chosen invoice is saved and shown", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0117");
    await h1(/./);
    await userEvent.click(screen.getByRole("radio", { name: /Assign to an invoice/ }));
    const box = screen.getByRole("combobox", { name: "Invoice this receipt settles" });
    expect(box).toHaveTextContent("Choose an open invoice");
    await userEvent.click(screen.getByRole("button", { name: "Save and next" }));
    expect(screen.getAllByText("Choose one before saving.").length).toBeGreaterThan(0);
    expect(ctl.posts).toEqual([]);

    await userEvent.click(box);
    await userEvent.click(await screen.findByRole("combobox", { name: /Search by invoice/ }));
    await userEvent.paste("00244");
    await userEvent.click(await screen.findByRole("option", { name: /RE-2026-00244/ }));
    expect(screen.getByRole("combobox", { name: "Invoice this receipt settles" })).toHaveTextContent("RE-2026-00244");
    await userEvent.click(screen.getByRole("button", { name: "Save and next" }));
    await waitFor(() => expect(ctl.file.versions).toHaveLength(1));
    expect(ctl.file.versions[0]).toMatchObject({ decisionId: "D0117", optionId: "assign_invoice", detail: { kind: "invoice", value: "RE-2026-00244" } });
  });

  it("a saved choice is listed with its version", async () => {
    const v = { ...version(1, "D0117", "assign_invoice"), detail: { kind: "invoice" as const, value: "RE-2026-00244" } };
    setup({ user: "finance-lead", answers: { versions: [v] } });
    renderAt("/questions/D0117");
    await h1(/./);
    expect(await screen.findByText(/Assign to an invoice \(RE-2026-00244\)/)).toBeInTheDocument();
  });

  it("only open credit notes are offered for a refund", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0114");
    await h1(/./);
    await userEvent.click(screen.getByRole("radio", { name: /Choose a credit note/ }));
    await userEvent.click(screen.getByRole("combobox", { name: "Credit note this refund belongs to" }));
    const options = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([expect.stringContaining("RE-2026-01652")]);
  });

  it("the VAT ID field checks the format before saving, and the engine's broken effect text is not shown", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0167");
    await h1(/./);
    expect(screen.queryByText(/redacted/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: /Enter the correct VAT/ }));
    const field = screen.getByRole("textbox", { name: "Correct VAT ID" });
    await userEvent.click(field);
    await userEvent.paste("DE00043");
    expect(screen.getByText(/not a VAT ID format/)).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");
    await userEvent.click(screen.getByRole("button", { name: "Save and next" }));
    expect(ctl.posts).toEqual([]);
    await userEvent.clear(field);
    await userEvent.click(field);
    await userEvent.paste("de 123 456 789");
    expect(screen.queryByText(/not a VAT ID format/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save and next" }));
    await waitFor(() => expect(ctl.file.versions).toHaveLength(1));
    expect(ctl.file.versions[0]!.detail).toEqual({ kind: "vatId", value: "DE123456789" });
  });

  it("names the question's amount and the records' gross", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0123");
    await h1(/./);
    expect(screen.getByText("Amount affected")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Gross" })).toBeInTheDocument();
  });
});

describe("S4 open items and payment status", () => {
  it("the partner panel lists open items with type, status and a balance per currency", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=partner:K00068");
    const d = within(await sheet());
    expect(d.getByText("Customer, K00068")).toBeInTheDocument();
    const row = d.getByText("Open credit").closest("tr")!;
    expect(within(row).getByRole("button", { name: "Open source of Invoice RE-2026-01652" })).toBeInTheDocument();
    expect(within(row).getByText("Credit note")).toBeInTheDocument();
    expect(within(row).getByText("-22,497.21")).toBeInTheDocument();
    expect(d.getAllByText("Balance EUR").length).toBeGreaterThan(0);
    expect(d.getByRole("columnheader", { name: /Date/ })).toHaveAttribute("aria-sort", "ascending");
  });

  it("an invoice the engine marks overdue shows as open, with the note that overdue is not checked", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=invoice:RE-2026-00154");
    const d = within(await sheet());
    expect(d.getByText("Open", { selector: ".status-chip" })).toBeInTheDocument();
    expect(d.getByText(/Overdue is not checked here/)).toBeInTheDocument();
    expect(d.queryByText(/^Overdue$/)).not.toBeInTheDocument();
  });

  it("posting lines name the currency in the header and print bare amounts", async () => {
    setup({ user: "tax-advisor" });
    renderAt("/arrived?trace=invoice:RE-2026-00154");
    const d = within(await sheet());
    expect(d.getByRole("columnheader", { name: "Debit (EUR)" })).toBeInTheDocument();
    expect(d.getByRole("columnheader", { name: "Credit (EUR)" })).toBeInTheDocument();
  });
});

describe("S1 account balances and S2 partner filter", () => {
  it("account balances sit one click down for the finance lead, grouped by type with a total", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    await userEvent.click(await screen.findByRole("tab", { name: "Details" }));
    await userEvent.click(await screen.findByRole("button", { name: "Account balances" }));
    expect(screen.getByText("Assets")).toBeInTheDocument();
    expect(screen.getByText("Total Assets")).toBeInTheDocument();
    expect(screen.getByText("All accounts")).toBeInTheDocument();
  });

  it("the partner filter is searchable, grouped, and shows the id and open count", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    await h1("Questions");
    await userEvent.click(screen.getByRole("combobox", { name: "Partner" }));
    expect(await screen.findByText("Customers")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: /Search partner/ }));
    await userEvent.paste("K00018");
    const options = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(options.some((o) => /K00018, \d+ open/.test(o.textContent ?? ""))).toBe(true);
    await userEvent.click(options.find((o) => /K00018/.test(o.textContent ?? ""))!);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Partner" })).toHaveTextContent(/Customer 018/));
  });

  it("type options carry their question count", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions");
    await h1("Questions");
    const opt = within(screen.getByLabelText("Type")).getByRole("option", { name: "Rounding difference" });
    expect(opt.getAttribute("label")).toMatch(/^Rounding difference \(\d+\)$/);
  });
});
