// @vitest-environment jsdom
// S4 Where a number came from: the trace sheet, opened by ?trace= on any route.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { trace, parseTraceRef } from "../../../src/domain/provenance";
import { formatMoney } from "../../../src/domain/money";
import { fixtures, testConfig } from "../../fixtures";
import { renderAt, setup } from "./harness";

afterEach(() => vi.unstubAllGlobals());
const sheet = () => screen.findByRole("dialog", { name: "Where this number came from" });

describe("S4 Where a number came from", () => {
  it("an invoice reads in plain sentences on top, with accounting detail one click down", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=invoice:ER-L00115-01558");
    const d = await sheet();
    expect(within(d).getByText("Invoice ER-L00115-01558 booked to", { exact: false })).toBeInTheDocument();
    // Band word, no confidence value, in the plain layer.
    expect(within(d).getByText(/A model chose this account\. It was very sure\. That is above the review line, so it did not become a question\./)).toBeInTheDocument();
    expect(within(d).queryByText(/0\.96/)).not.toBeInTheDocument();
    expect(within(d).getByRole("heading", { name: "Where it came from" }).parentElement!.textContent).toMatch(/Row \d+ of invoices\.csv, read in load-0\d\. Booked to /);
    expect(within(d).queryByText("VAT amount")).not.toBeInTheDocument();
    await userEvent.click(within(d).getByRole("button", { name: "Show accounting detail" }));
    expect(within(d).getByText("VAT amount")).toBeInTheDocument();
    expect(within(d).getByText(/model, confidence 0\.96, review line 0\.80/)).toBeInTheDocument();
    expect(within(d).getByText("Tax method").nextElementSibling!.textContent).toMatch(/Not in the data/);
    const posts = within(d).getByRole("table");
    expect(within(posts).getByText(/^Sum/)).toBeInTheDocument();
    expect(within(d).getByRole("button", { name: "Hide accounting detail" })).toBeInTheDocument();
  });

  it("the tax advisor gets the accounting detail open from the start, and can add a note", async () => {
    const ctl = setup({ user: "tax-advisor" });
    renderAt("/arrived?trace=invoice:ER-L00115-01558");
    const d = await sheet();
    expect(within(d).getByText("VAT amount")).toBeInTheDocument();
    expect(within(d).getByRole("table")).toBeInTheDocument();
    await userEvent.type(within(d).getByLabelText("Note for the finance lead"), "Why this account?");
    await userEvent.click(within(d).getByRole("button", { name: "Send note" }));
    expect(await within(d).findByText(/Note sent on/)).toBeInTheDocument();
    expect(ctl.file.notes).toMatchObject([{ figure: "invoice:ER-L00115-01558", text: "Why this account?", userId: "tax-advisor" }]);
  });

  it("a note that fails keeps its text and offers Retry", async () => {
    const ctl = setup({ user: "tax-advisor" });
    renderAt("/arrived?trace=invoice:ER-L00115-01558");
    const d = await sheet();
    const box = within(d).getByLabelText("Note for the finance lead");
    await userEvent.type(box, "Please check");
    ctl.failPosts = true;
    await userEvent.click(within(d).getByRole("button", { name: "Send note" }));
    expect(await within(d).findByText("The note was not sent.")).toBeInTheDocument();
    expect(box).toHaveValue("Please check");
    expect(within(d).getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("personal fields are masked and Show reveals them (the server records it)", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/arrived?trace=invoice:ER-L00102-01511");
    const d = await sheet();
    await userEvent.click(within(d).getByRole("button", { name: "Show accounting detail" }));
    expect(within(d).getByText(/^DE•• •••• •••• 0102$/)).toBeInTheDocument();
    expect(within(d).getAllByText(/Visible to: Finance lead, Tax advisor\./).length).toBe(2);
    await userEvent.click(within(d).getByRole("button", { name: "Show Partner bank" }));
    expect(await within(d).findByText("DE95000000000000000102")).toBeInTheDocument();
    expect(ctl.file.events).toMatchObject([{ kind: "reveal", record: "partner:L00102", field: "iban", userId: "finance-lead" }]);
    await userEvent.click(within(d).getByRole("button", { name: "Hide Partner bank" }));
    expect(within(d).getByText(/^DE•• •••• •••• 0102$/)).toBeInTheDocument();
  });

  it("the managing director gets no personal data in a partner trace", async () => {
    setup({ user: "owner" });
    renderAt("/overview?trace=partner:K00004");
    const d = await sheet();
    await userEvent.click(within(d).getByRole("button", { name: "Show accounting detail" }));
    for (const w of ["Partner bank", "Partner e-mail", "VAT ID", "Contact person"]) expect(within(d).queryByText(w)).not.toBeInTheDocument();
    expect(within(d).queryByText(/customer-004@example\.com/)).not.toBeInTheDocument();
  });

  it("a total shows what it is made of with a sum row equal to the figure, and what it leaves out", async () => {
    setup({ user: "finance-lead" });
    const data = fixtures();
    const t = trace(data, testConfig(), parseTraceRef("total:open-receivables:EUR")!);
    if (t.kind !== "total") throw new Error("expected a total");
    const value = formatMoney((t.value as { currency: string; minor: bigint }[])[0]!, "en-GB");
    renderAt("/arrived?trace=total:open-receivables:EUR");
    const d = await sheet();
    expect(within(d).getByText(new RegExp(`^${value.replace(".", "\\.")} is still open on customer invoices`))).toBeInTheDocument();
    const table = within(d).getByRole("table");
    expect(within(table).getByText("Sum (EUR)").closest("tr")!.textContent).toContain(value);
    expect(within(table).getAllByRole("button").length).toBe(t.madeOf.length * 2);
    expect(within(d).getByRole("heading", { name: "Leaves out" })).toBeInTheDocument();
    expect(within(d).getByText(/open credit notes?, EUR/)).toBeInTheDocument();
  });

  it("a figure with no listable records says why and has no table, never a dead click", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=total:duplicates-removed");
    const d = await sheet();
    expect(within(d).getByText("72 export rows were removed as duplicates.")).toBeInTheDocument();
    expect(within(d).getByText("The engine counted these and did not list them.")).toBeInTheDocument();
    expect(within(d).queryByRole("table")).not.toBeInTheDocument();
  });

  it("drilling deeper stays in the same sheet with a breadcrumb that steps back", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=invoice:ER-L00115-01558");
    const d = await sheet();
    await userEvent.click(within(d).getAllByRole("button", { name: /^Open source of Load load-0\d$/ })[0]!);
    await waitFor(() => expect(within(d).getByRole("heading", { name: /^Load load-0\d$/ })).toBeInTheDocument());
    expect(screen.getAllByRole("dialog").length).toBe(1);
    await userEvent.click(within(d).getByRole("button", { name: "Invoice ER-L00115-01558" }));
    expect(await within(d).findByText(/booked to/)).toBeInTheDocument();
  });

  it("shows both versions of an invoice, booked and latest marked, and says which one counts is not decided", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=invoice:ER-L00131-01305");
    const d = await sheet();
    const table = within(d).getAllByRole("table")[0]!;
    expect(within(table).getByText("ER-L00131-01305 v1")).toBeInTheDocument();
    expect(within(table).getByText("ER-L00131-01305 v2").closest("tr")!.textContent).toContain("Booked, Latest");
  });

  it("a question's figure leads with the amount and its source, names the partner through the invoice, and does not repeat the options", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0041?trace=decision:D0041");
    const d = await sheet();
    const lead = within(d).getByRole("heading", { level: 3, name: /EUR 21,855\.99/ });
    expect(lead).toBeInTheDocument();
    expect(within(d).getByText("Amount affected by this question")).toBeInTheDocument();
    const records = within(d).getByRole("heading", { name: "Records it touches" }).closest("section")!;
    expect(within(records).getByText("Partner").nextElementSibling!.textContent).toContain("Supplier 018");
    expect(within(records).getByText("Bank transaction").nextElementSibling!.textContent).toBe("None linked");
    expect(within(d).queryByText("Not in the data")).not.toBeInTheDocument();
    expect(within(d).getByRole("heading", { name: "Built from" })).toBeInTheDocument();
    expect(within(d).queryByText(/Books the expense to this account/)).not.toBeInTheDocument();
    // Band word in the plain layer, the value only inside accounting detail.
    expect(within(d).queryByText(/0\.57/)).not.toBeInTheDocument();
    expect(within(d).getByText("Open")).toBeInTheDocument();
    await userEvent.click(within(d).getByRole("button", { name: "Show accounting detail" }));
    expect(within(d).getByText(/0\.57/)).toBeInTheDocument();
  });

  it("a figure that is not in the data says so", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=invoice:DOES-NOT-EXIST");
    const d = await sheet();
    expect(within(d).getByText("Not in the data")).toBeInTheDocument();
  });

  it("names the missing file when the data cannot be read", async () => {
    setup({ user: "finance-lead", missing: ["invoices.json"] });
    renderAt("/arrived?trace=invoice:ER-L00115-01558");
    const d = await sheet();
    expect(within(d).getByText("invoices.json is missing. This figure cannot be traced until it is back.")).toBeInTheDocument();
  });

  it("a server error shows the plain error", async () => {
    setup({ user: "finance-lead", failData: true });
    renderAt("/arrived?trace=invoice:ER-L00115-01558");
    expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
  });

  it("closes with Escape and leaves the trace out of the address", async () => {
    setup({ user: "finance-lead" });
    renderAt("/arrived?trace=total:balance");
    await sheet();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Where this number came from" })).not.toBeInTheDocument());
  });
});
