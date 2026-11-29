// @vitest-environment jsdom
// Two writes in flight whose responses arrive in the opposite order: the older answers file must not replace the newer one.
import { act, render, screen } from "@testing-library/react";
import { AppDataProvider, useActions, useAnswers } from "../../../src/app/data";
import { setup } from "./harness";

afterEach(() => vi.unstubAllGlobals());

function Probe() {
  const actions = useActions();
  const answers = useAnswers();
  return (
    <div>
      <p data-testid="count">{answers?.byDecision.size ?? -1}</p>
      <button onClick={() => void actions.answer("D0001", "use_net_plus_vat").catch(() => undefined)}>first</button>
      <button onClick={() => void actions.answer("D0037", "use_net_plus_vat").catch(() => undefined)}>second</button>
    </div>
  );
}

describe("out-of-order responses", () => {
  it("ignores a response whose answers file is older than the one already held", async () => {
    const ctl = setup({ user: "finance-lead" });
    // The server (harness) applies each answer POST on arrival, in request order. Hold each response until released.
    const inner = globalThis.fetch;
    const release: Array<() => void> = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      if (url === "/api/answers" && init?.method === "POST") {
        const served = inner(url, init);
        return new Promise<Response>((resolve) => release.push(() => void served.then(resolve)));
      }
      return inner(url, init);
    });
    render(
      <AppDataProvider>
        <Probe />
      </AppDataProvider>,
    );
    const first = await screen.findByRole("button", { name: "first" });
    await vi.waitFor(() => expect(screen.getByTestId("count").textContent).toBe("0"));
    act(() => {
      first.click();
      screen.getByRole("button", { name: "second" }).click();
    });
    await vi.waitFor(() => expect(release.length).toBe(2));
    // Deliver the newer response (two answers) first, then the older one (one answer).
    await act(async () => {
      release[1]!();
      await new Promise((r) => setTimeout(r, 20));
      release[0]!();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(ctl.file.versions).toHaveLength(2);
    await vi.waitFor(() => expect(screen.getByTestId("count").textContent).toBe("2"));
  });
});
