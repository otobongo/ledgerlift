// @vitest-environment jsdom
// S0 Sign in: the demo role switch, users and landing screens from config.
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt, setup } from "./harness";

afterEach(() => vi.unstubAllGlobals());

describe("S0 sign in", () => {
  it("lists the users from config with their role and landing screen, and lands each role on its screen", async () => {
    setup();
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByText("Demo: switch user")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Tax Advisor (sample)")).toBeInTheDocument();
    expect(within(table).getByText("Managing director")).toBeInTheDocument();
    expect(within(table).getAllByText("Overview").length).toBe(1);
    expect(screen.getByText("Pick a user to continue.")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/Finance Lead \(sample\)/));
    expect(await screen.findByRole("heading", { level: 1, name: "What arrived" })).toBeInTheDocument();
  });

  it("a user who is already signed in sees where they land and can continue", async () => {
    setup({ user: "finance-lead" });
    renderAt("/");
    const link = await screen.findByRole("link", { name: "Continue" });
    expect(link).toHaveAttribute("href", "/arrived");
    expect(screen.getByText(/Signed in as Finance Lead \(sample\), Finance lead\. Opens What arrived\./)).toBeInTheDocument();
  });

  it("says so when the config has no users", async () => {
    setup({ config: (c) => void (c.users = []) });
    renderAt("/");
    expect(await screen.findByText(/No users are set up for this customer/)).toBeInTheDocument();
    expect(screen.queryByText("Demo: switch user")).not.toBeInTheDocument();
  });

  it("shows a plain error with a retry when the server fails", async () => {
    setup({ failConfig: true });
    renderAt("/");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button")).toBeInTheDocument();
  });
});
