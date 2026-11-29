// @vitest-environment jsdom
// S3 Answer one question: suggestion, options, what this changes, save and next, undo, states.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt, setup, version } from "./harness";

afterEach(() => vi.unstubAllGlobals());
const h1 = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const D1 = /ER-L00102-01511: gross in export is off by 0.01 EUR/;

describe("S3 option effects", () => {
  it("shows an effect that every option shares once, above the options", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0038");
    await h1(/ER-L00122-01303/);
    expect(screen.getAllByText(/Books the expense to this account\./).length).toBe(1);
    expect(screen.getByText("Each option: Books the expense to this account.")).toBeInTheDocument();
  });

  it("keeps each option's own effect when they differ", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    const group = screen.getByRole("radiogroup", { name: "Options" });
    expect(group.textContent).toMatch(/rounding posting|Keeps|Books/i);
    expect(screen.queryByText(/^Each option:/)).not.toBeInTheDocument();
  });
});

describe("S3 Answer one question", () => {
  it("shows the question, the suggestion with why, the options and the records it touches", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    expect(screen.getByText(/Which figure should the books use\?/)).toBeInTheDocument();
    expect(screen.getByText("Net and VAT agree with the VAT rate; the gross figure does not.")).toBeInTheDocument();
    expect(within(screen.getByRole("radiogroup", { name: "Options" })).getAllByRole("radio").length).toBe(2);
    expect(screen.getAllByText(/Can change VAT\. Answer one at a time\./).length).toBeGreaterThan(0);
    const records = screen.getByRole("heading", { name: "Records it touches" }).closest("section")!;
    expect(within(records).getByRole("button", { name: "Open source of Invoice ER-L00102-01511" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save and next" })).toBeDisabled();
  });

  it("previews what an answer changes, with the headline figure, before anything is saved", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    expect(screen.queryByRole("heading", { name: "What this changes" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: /Use the gross from the export/ }));
    const box = screen.getByRole("heading", { name: "What this changes" }).closest("section")!;
    expect(within(box).getByText("Preview, not saved")).toBeInTheDocument();
    expect(within(box).getByText(/gets a rounding posting of/)).toBeInTheDocument();
    expect(within(box).getByText("This question can change VAT. Answer it on its own.")).toBeInTheDocument();
    expect(box.textContent).toMatch(/Still open EUR [\d,.]+, USD [\d,.]+ to EUR [\d,.]+, USD [\d,.]+\./);
    expect(ctl.posts).toEqual([]);
  });

  it("Save and next saves with who and when, opens the next question, and counts what is left", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    await userEvent.click(screen.getByRole("radio", { name: /Use net \+ VAT/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save and next" }));
    await waitFor(() => expect(ctl.file.versions.length).toBe(1));
    expect(ctl.file.versions[0]).toMatchObject({ decisionId: "D0001", optionId: "use_net_plus_vat", userId: "finance-lead" });
    expect(await screen.findByText("Saved. 29 open.")).toBeInTheDocument();
    expect(screen.getByText(/By Finance Lead \(sample\) on/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1, name: D1 })).not.toBeInTheDocument();
    expect(screen.getByText(/^1 of 30 answered/)).toBeInTheDocument();
  });

  it("Ctrl+Enter saves from the keyboard and the saved line can be undone", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    await userEvent.click(screen.getByRole("radio", { name: /Use net \+ VAT/ }));
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await screen.findByText("Saved. 29 open.");
    await userEvent.click(screen.getAllByRole("button", { name: "Undo" })[0]!);
    await waitFor(() => expect(screen.getByText(/^0 of 30 answered/)).toBeInTheDocument());
    expect(ctl.file.versions.map((v) => v.kind)).toEqual(["answer", "undo"]);
  });

  it("a save that fails keeps the pick on screen, keeps the question open, and Retry saves it", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    await userEvent.click(screen.getByRole("radio", { name: /Use net \+ VAT/ }));
    ctl.failPosts = true;
    await userEvent.click(screen.getByRole("button", { name: "Save and next" }));
    expect(await screen.findByText("The answer was not saved.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Use net \+ VAT/ })).toBeChecked();
    expect(screen.getAllByText("Save failed").length).toBeGreaterThan(0);
    expect(ctl.file.versions).toEqual([]);
    ctl.failPosts = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(ctl.file.versions.length).toBe(1));
  });

  it("says plainly when there is no suggestion and no amount", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0166");
    await h1("Customer 018 has no country");
    expect(screen.getByText("No suggestion. Pick the option that matches what happened.")).toBeInTheDocument();
    expect(screen.getAllByText("No amount on this question").length).toBeGreaterThan(0);
  });

  it("names the other question on the same record, with a link", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D0038");
    await h1(/could belong to several expense accounts/);
    const note = screen.getByText("This record has a second question").closest("[role=status]")!;
    expect(within(note as HTMLElement).getByRole("link").getAttribute("href")).toBe("/questions/D0037");
  });

  it("an answered question shows who saved it and when, can be changed, and its versions", async () => {
    setup({ user: "finance-lead", answers: { versions: [version(1, "D0001", "use_net_plus_vat")] } });
    renderAt("/questions/D0001");
    await h1(D1);
    expect(screen.getByText(/Saved by Finance Lead \(sample\) on/)).toBeInTheDocument();
    expect(screen.getByText(/^v1: Use net \+ VAT/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Use net \+ VAT/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save and next" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Change answer" }));
    expect(screen.getByRole("radio", { name: /Use the gross/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save and next" })).toBeInTheDocument();
  });

  it("shows the tax advisor's note on the question", async () => {
    setup({
      user: "finance-lead",
      answers: { notes: [{ id: "n1", figure: "invoice:ER-L00102-01511", text: "Please check the gross against the paper invoice.", userId: "tax-advisor", role: "tax_advisor", at: "2026-11-27T10:00:00.000Z" }] },
    });
    renderAt("/questions/D0001");
    await h1(D1);
    expect(screen.getByText("Please check the gross against the paper invoice.")).toBeInTheDocument();
    expect(screen.getAllByText("From advisor").length).toBeGreaterThan(0);
  });

  it("is read-only for the tax advisor and after sign-off", async () => {
    setup({ user: "tax-advisor" });
    const { unmount } = renderAt("/questions/D0001");
    await h1(D1);
    expect(screen.getByText(/Only the finance lead answers it/)).toBeInTheDocument();
    expect(within(screen.getByRole("radiogroup", { name: "Options" })).getAllByRole("radio")[0]).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save and next" })).not.toBeInTheDocument();
    unmount();
    const at = "2026-11-27T12:00:00.000Z";
    setup({ user: "finance-lead", answers: { events: [{ kind: "handover", userId: "finance-lead", role: "finance_lead", at }, { kind: "signoff", userId: "finance-lead", role: "finance_lead", at }] } });
    renderAt("/questions/D0001");
    await h1(D1);
    expect(screen.getByText("The books are signed. Answers can no longer change.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save and next" })).not.toBeInTheDocument();
  });

  it("a question that is not in the data says so", async () => {
    setup({ user: "finance-lead" });
    renderAt("/questions/D9999");
    expect(await h1("Not in the data")).toBeInTheDocument();
    expect(screen.getByText("This question is not in the data.")).toBeInTheDocument();
  });

  it("a server error shows the plain error", async () => {
    setup({ user: "finance-lead", failData: true });
    renderAt("/questions/D0001");
    expect(await screen.findByText("Something went wrong")).toBeInTheDocument();
  });
});
