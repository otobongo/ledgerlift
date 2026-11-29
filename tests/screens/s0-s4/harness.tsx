// Test harness for S0 to S4: the real app against fixtures/, with fetch answered by the same domain code the
// server uses (redaction per role, commands against an in-memory answers file). Never reads the raw data.
import fs from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppDataProvider } from "../../../src/app/data";
import { AppRoutes } from "../../../src/app/App";
import { RequireReady } from "../../../src/app/Shell";
import { publicConfig } from "../../../server/config";
import { applyCommand, emptyAnswers, type AnswersFile, type Command } from "../../../src/domain/answers";
import type { CustomerConfig } from "../../../src/domain/config";
import { indexData } from "../../../src/domain/indexes";
import { redactForRole, REVEAL_KINDS } from "../../../src/domain/visibility";
import type { DataFileKey, EngineData } from "../../../src/domain/types";
import { CUSTOMER, FIXTURES, fixtures, testConfig } from "../../fixtures";

const FILES: Record<string, { key: DataFileKey; file: string }> = {
  summary: { key: "summary", file: "summary.json" },
  invoices: { key: "invoices", file: "invoices.json" },
  bank_transactions: { key: "bankTransactions", file: "bank_transactions.json" },
  decisions: { key: "decisions", file: "decisions.json" },
  partners: { key: "partners", file: "partners.json" },
  accounts: { key: "accounts", file: "accounts.json" },
};

const POSTS: Record<string, Command["type"]> = {
  "/api/answers": "answer",
  "/api/answers/bulk": "bulk",
  "/api/answers/undo": "undo",
  "/api/notes": "note",
  "/api/events": "event",
  "/api/reveal": "reveal",
};

export interface Options {
  /** Demo user in session storage. Omit for nobody. */
  user?: string;
  answers?: Partial<AnswersFile>;
  /** Names of data files the server reports as missing (for example "invoices.json"). */
  missing?: string[];
  /** Every data request answers 500. */
  failData?: boolean;
  /** Every config request answers 500. */
  failConfig?: boolean;
  /** Edit the config before it is served. */
  config?: (c: CustomerConfig) => void;
}

export interface Control {
  /** Write requests answer 500 while true. */
  failPosts: boolean;
  /** Write requests answer this status and error code while set (takes precedence over failPosts). */
  failWith: { status: number; error: string } | null;
  file: AnswersFile;
  posts: string[];
}

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });

export function setup(opts: Options = {}): Control {
  const config = testConfig();
  opts.config?.(config);
  const ctl: Control = { failPosts: false, failWith: null, file: { ...emptyAnswers(CUSTOMER), ...opts.answers }, posts: [] };
  window.sessionStorage.clear();
  if (opts.user) window.sessionStorage.setItem("demo-user", opts.user);
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const data = fixtures();
  let n = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const method = init?.method ?? "GET";
    if (url === "/api/config") return opts.failConfig ? json({ error: "server_error" }, 500) : json(publicConfig(config));
    if (method === "GET" && url === "/api/answers") return json(ctl.file);
    const m = /^\/api\/data\/(\w+)$/.exec(url);
    if (m && FILES[m[1]!]) {
      const { key, file } = FILES[m[1]!]!;
      if (opts.failData) return json({ error: "server_error" }, 500);
      if (opts.missing?.includes(file)) return json({ error: "data_file_missing", file }, 404);
      const user = config.users.find((u) => u.id === headers["X-Demo-User"]);
      const raw = JSON.parse(fs.readFileSync(path.join(FIXTURES, file), "utf8"));
      return json(user ? redactForRole(config, user.role, key, raw) : raw);
    }
    const kind = POSTS[url];
    if (method === "POST" && kind) {
      ctl.posts.push(url);
      if (ctl.failWith) return json({ error: ctl.failWith.error }, ctl.failWith.status);
      if (ctl.failPosts) return json({ error: "server_error" }, 500);
      const body = JSON.parse(String(init?.body));
      const r = applyCommand(ctl.file, { type: kind, ...body } as Command, { config, idx: indexData(data as EngineData), now: new Date(Date.UTC(2026, 10, 28, 10, 0, ++n)).toISOString(), newId: () => `id${++n}` });
      if (!r.ok) return json({ error: r.error }, 409);
      ctl.file = r.file;
      if (kind === "reveal") {
        const [k, id] = [body.record.slice(0, body.record.indexOf(":")), body.record.slice(body.record.indexOf(":") + 1)];
        const list = data[REVEAL_KINDS[k as keyof typeof REVEAL_KINDS]] as unknown as Record<string, unknown>[];
        return json({ ok: true, value: String(list.find((x) => x.id === id)?.[body.field] ?? ""), answers: r.file });
      }
      return json({ ok: true, accepted: r.accepted ?? [], skipped: r.skipped ?? [], answers: r.file });
    }
    return json({ error: "not_found" }, 404);
  });
  return ctl;
}

export function renderAt(route: string) {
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

/** An answered question as the answers file stores it. */
export function version(seq: number, decisionId: string, optionId: string, userId = "finance-lead", role = "finance_lead") {
  return { seq, decisionId, optionId, previousOptionId: null, userId, role, at: `2026-11-27T09:0${seq % 10}:00.000Z`, kind: "answer" as const };
}
