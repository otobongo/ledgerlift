// @vitest-environment jsdom
// Shell smoke test: the real app against the fixtures, with fetch answered from the same API code.
import fs from "node:fs";
import path from "node:path";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppDataProvider } from "./data";
import { AppRoutes } from "./App";
import { RequireReady } from "./Shell";
import { publicConfig } from "../../server/config";
import { CUSTOMER, FIXTURES, testConfig } from "../../tests/fixtures";

const files: Record<string, string> = { summary: "summary.json", invoices: "invoices.json", bank_transactions: "bank_transactions.json", decisions: "decisions.json", partners: "partners.json", accounts: "accounts.json" };

beforeEach(() => {
  window.sessionStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
  vi.stubGlobal("fetch", async (url: string) => {
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url === "/api/config") return json(publicConfig(testConfig()));
    if (url === "/api/answers") return json({ format: 1, customer: CUSTOMER, versions: [], notes: [], events: [] });
    const m = /^\/api\/data\/(\w+)$/.exec(url);
    if (m && files[m[1]!]) return new Response(fs.readFileSync(path.join(FIXTURES, files[m[1]!]!), "utf8"), { status: 200 });
    return new Response('{"error":"not_found"}', { status: 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

function renderAt(route: string) {
  return render(
    <AppDataProvider>
      <MemoryRouter initialEntries={[route]}>
        <RequireReady>
          <AppRoutes />
        </RequireReady>
      </MemoryRouter>
    </AppDataProvider>,
  );
}

describe("app shell", () => {
  it("sends a visitor without a user to the demo switch, which lists the users from config", async () => {
    renderAt("/questions");
    expect(await screen.findByRole("heading", { level: 1, name: "Your books have moved. Check them before you rely on them." })).toBeInTheDocument();
    expect(screen.getByText(/This is a demo: pick a person/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Finance Lead \(sample\)/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Managing director.*Owner \(sample\)/ })).toBeInTheDocument();
  });

  it("the finance lead lands on What arrived, with stage statuses in the sidebar", async () => {
    renderAt("/");
    await userEvent.click(await screen.findByRole("button", { name: /Finance Lead \(sample\)/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "What arrived" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Pages" });
    expect(within(nav).getByText("Questions")).toBeInTheDocument();
    expect(within(nav).getByText("30")).toBeInTheDocument();
    expect(within(nav).getByText("Ready")).toBeInTheDocument();
    expect(within(nav).getByText("Loaded")).toBeInTheDocument();
  });

  it("a screen outside the role's list goes to the role's landing", async () => {
    window.sessionStorage.setItem("demo-user", "owner");
    renderAt("/questions");
    expect(await screen.findByRole("heading", { level: 1, name: "Overview" })).toBeInTheDocument();
    expect(screen.queryByText("Questions")).not.toBeInTheDocument();
  });

  it("?trace= opens the source panel on any route", async () => {
    window.sessionStorage.setItem("demo-user", "finance-lead");
    renderAt("/arrived?trace=invoice:ER-L00102-01511");
    expect(await screen.findByRole("dialog", { name: "Where this number came from" })).toBeInTheDocument();
  });
});
