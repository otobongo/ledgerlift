// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ev, install, renderAt } from "./harness";

afterEach(() => vi.unstubAllGlobals());
const TA = "tax-advisor";
const handed = [ev("handover", "finance-lead", "finance_lead", "2026-11-27T12:00:00.000Z")];

async function noteOnAdvisor() {
  renderAt("/advisor", TA);
  const section = within((await screen.findByRole("heading", { level: 2, name: "Open questions by amount" })).closest("section")!);
  await userEvent.click(section.getAllByRole("button", { name: /^Add note on / })[0]!);
  await userEvent.type(section.getByRole("textbox"), "Lost?");
  await userEvent.click(section.getByRole("button", { name: "Send note" }));
  return section;
}

describe("note errors on the advisor screen", () => {
  it("a note the server refuses before hand-over gives the reason", async () => {
    install({ events: handed, failWrites: { status: 409, error: "not_handed_over" } });
    const section = await noteOnAdvisor();
    const alert = (await section.findByText(/The note was not sent\./)).closest("[role=alert]");
    expect(alert).toHaveTextContent("The books have not been handed over yet, so this step is not open.");
    expect(section.getByRole("textbox")).toHaveValue("Lost?");
  });

  it("a server failure keeps the plain retry message", async () => {
    install({ events: handed, failWrites: true });
    const section = await noteOnAdvisor();
    const alert = (await section.findByText(/The note was not sent\./)).closest("[role=alert]");
    expect(alert).toHaveTextContent("Nothing was changed. Check the connection and try again.");
  });
});
