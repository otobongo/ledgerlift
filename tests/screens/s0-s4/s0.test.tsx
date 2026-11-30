// @vitest-environment jsdom
// S0 Sign in: the demo role switch, users and landing screens from config.
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt, setup } from "./harness";

afterEach(() => vi.unstubAllGlobals());

describe("S0 sign in", () => {
  it("lists the users from config with their role, purpose and landing screen, and lands each role on its screen", async () => {
    setup();
    renderAt("/");
    expect(await screen.findByRole("heading", { level: 1, name: "Your books have moved. Check them before you rely on them." })).toBeInTheDocument();
    expect(screen.getByText(/This is a demo: pick a person/)).toBeInTheDocument();
    const list = within(screen.getByRole("region", { name: "Who is looking?" })).getByRole("list");
    expect(within(list).getAllByRole("button")).toHaveLength(3);
    expect(within(list).getByText("Tax Advisor (sample)")).toBeInTheDocument();
    expect(within(list).getByText("Managing director")).toBeInTheDocument();
    expect(within(list).getByText("See whether the move worked and what needs you.")).toBeInTheDocument();
    expect(within(list).getAllByText("Opens Overview").length).toBe(1);
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
    await userEvent.click(within(list).getByRole("button", { name: /Finance Lead \(sample\)/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "What arrived" })).toBeInTheDocument();
  });

  it.each([
    ["Tax Advisor", "Hand-over"],
    ["Owner", "Overview"],
  ])("one click lands %s on %s", async (who, title) => {
    setup();
    renderAt("/");
    await userEvent.click(await screen.findByRole("button", { name: new RegExp(`${who} \\(sample\\)`) }));
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  });

  it("a user who is already signed in sees who they are and where they land, and continues in one click", async () => {
    setup({ user: "finance-lead" });
    renderAt("/");
    const row = await screen.findByRole("button", { name: /Finance Lead \(sample\).*Opens What arrived/ });
    expect(row).toHaveAttribute("aria-current", "true");
    expect(screen.getByText(/Signed in as Finance Lead \(sample\), Finance lead\./)).toBeInTheDocument();
    await userEvent.click(row);
    expect(await screen.findByRole("heading", { level: 1, name: "What arrived" })).toBeInTheDocument();
  });

  it("shows a role without a purpose by its label alone, and the config's own words for a purpose", async () => {
    setup({
      config: (c) => {
        delete c.roles.owner!.purpose;
        c.roles.tax_advisor!.purpose = "Reads everything.";
      },
    });
    renderAt("/");
    expect(await screen.findByText("Reads everything.")).toBeInTheDocument();
    expect(screen.getByText("Managing director")).toBeInTheDocument();
    expect(screen.queryByText("See whether the move worked and what needs you.")).not.toBeInTheDocument();
  });

  it.each([["finance-lead"], ["tax-advisor"]])("stands alone when %s comes back to it: no sidebar, which returns after entering", async (user) => {
    setup({ user });
    renderAt("/");
    const row = await screen.findByRole("button", { name: /Finance Lead \(sample\).*Opens What arrived/ });
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
    await userEvent.click(row);
    expect(await screen.findByRole("navigation", { name: "Pages" })).toBeInTheDocument();
  });

  it("says so when the config has no users", async () => {
    setup({ config: (c) => void (c.users = []) });
    renderAt("/");
    expect(await screen.findByText(/No users are set up for this customer/)).toBeInTheDocument();
    expect(screen.queryByText("Who is looking?")).not.toBeInTheDocument();
  });

  it("shows a plain error with a retry when the server fails", async () => {
    setup({ failConfig: true });
    renderAt("/");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button")).toBeInTheDocument();
  });
});
