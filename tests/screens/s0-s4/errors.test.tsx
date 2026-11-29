// @vitest-environment jsdom
// Write errors on the question and list screens: each server code gets a message that fits it, and a retry only when one can work.
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt, setup, version } from "./harness";

afterEach(() => vi.unstubAllGlobals());
const h1 = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const D1 = /ER-L00102-01511: gross in export is off by 0.01 EUR/;
const SIGNED = "The books are signed. Changes are no longer possible.";
const RETRY_MSG = "Nothing was changed. Check the connection and try again.";

async function pickAndSave() {
  await userEvent.click(screen.getByRole("radio", { name: /Use net \+ VAT/ }));
  await userEvent.click(screen.getByRole("button", { name: "Save and next" }));
}

describe("write errors", () => {
  it("Undo on the question page that fails says so, and offers a retry", async () => {
    const ctl = setup({ user: "finance-lead", answers: { versions: [version(1, "D0001", "use_net_plus_vat")] } });
    renderAt("/questions/D0001");
    await h1(D1);
    ctl.failPosts = true;
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    const alert = await screen.findByText("The answer was not undone.");
    expect(alert.closest("[role=alert]")).toHaveTextContent(RETRY_MSG);
    expect(within(alert.closest("[role=alert]") as HTMLElement).getByRole("button", { name: "Try again" })).toBeInTheDocument();
    ctl.failPosts = false;
    await userEvent.click(within(alert.closest("[role=alert]") as HTMLElement).getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(ctl.file.versions.map((v) => v.kind)).toEqual(["answer", "undo"]));
  });

  it("Undo after sign-off says the books are signed and has no retry", async () => {
    const ctl = setup({ user: "finance-lead", answers: { versions: [version(1, "D0001", "use_net_plus_vat")] } });
    renderAt("/questions/D0001");
    await h1(D1);
    ctl.failWith = { status: 409, error: "frozen" };
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    const alert = (await screen.findByText("The answer was not undone.")).closest("[role=alert]") as HTMLElement;
    expect(alert).toHaveTextContent(SIGNED);
    expect(within(alert).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("a save after sign-off says the books are signed and has no retry", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    ctl.failWith = { status: 409, error: "already_signed" };
    await pickAndSave();
    const alert = (await screen.findByText("The answer was not saved.")).closest("[role=alert]") as HTMLElement;
    expect(alert).toHaveTextContent(SIGNED);
    expect(within(alert).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("a save the server rejects as incomplete (422) says what is missing and has no retry", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    ctl.failWith = { status: 422, error: "detail_required" };
    await pickAndSave();
    const alert = (await screen.findByText("The answer was not saved.")).closest("[role=alert]") as HTMLElement;
    expect(alert).toHaveTextContent("This answer needs a detail. Fill it in and save again.");
    expect(within(alert).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("a network or server failure on save keeps the retry and the plain message", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions/D0001");
    await h1(D1);
    ctl.failPosts = true;
    await pickAndSave();
    const alert = (await screen.findByText("The answer was not saved.")).closest("[role=alert]") as HTMLElement;
    expect(alert).toHaveTextContent(RETRY_MSG);
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("bulk accept after sign-off says the books are signed and has no retry", async () => {
    const ctl = setup({ user: "finance-lead" });
    renderAt("/questions");
    await screen.findByRole("heading", { level: 1, name: "Questions" });
    ctl.failWith = { status: 409, error: "frozen" };
    await userEvent.click(screen.getByRole("button", { name: /^Select the \d+ that can be accepted/ }));
    await userEvent.click(screen.getByRole("button", { name: /^Accept \d+ suggestions?$/ }));
    const alert = (await screen.findByText("The suggestions were not accepted. Nothing was saved.")).closest("[role=alert]") as HTMLElement;
    expect(alert).toHaveTextContent(SIGNED);
    expect(within(alert).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("a note before hand-over says so and has no retry", async () => {
    const ctl = setup({ user: "tax-advisor" });
    renderAt("/arrived?trace=invoice:ER-L00115-01558");
    const d = await screen.findByRole("dialog");
    await userEvent.type(within(d).getByLabelText("Note for the finance lead"), "Please check");
    ctl.failWith = { status: 409, error: "not_handed_over" };
    await userEvent.click(within(d).getByRole("button", { name: "Send note" }));
    const alert = (await within(d).findByText("The note was not sent.")).closest("[role=alert]") as HTMLElement;
    expect(alert).toHaveTextContent("The books have not been handed over yet, so this step is not open.");
    expect(within(alert).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});
