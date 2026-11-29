// @vitest-environment jsdom
// A screen that throws while rendering shows a plain message inside the frame; the sidebar stays, Try again recovers.
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt, setup } from "./harness";

const state = vi.hoisted(() => ({ boom: true }));
vi.mock("@/screens/Arrived", () => ({
  default: () => {
    if (state.boom) throw new Error("bad record");
    return <h1>Arrived is fine</h1>;
  },
}));

afterEach(() => vi.unstubAllGlobals());

describe("route error boundary", () => {
  it("keeps the sidebar, shows a message, and Try again renders the screen again", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    state.boom = true;
    setup({ user: "finance-lead" });
    renderAt("/arrived");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This part of the page could not be shown");
    expect(alert).not.toHaveTextContent("bad record");
    expect(screen.getAllByRole("navigation").length).toBeGreaterThan(0);
    expect(document.getElementById("main")).toContainElement(alert);
    state.boom = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Arrived is fine" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    spy.mockRestore();
  });
});
