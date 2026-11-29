// Test harness for the S5 to S9 screens: the real app against the fixtures, with fetch answered by the same
// command logic the server uses (applyCommand), role-redacted data, and an answers file the test can seed and read.
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "@/app/App";
import { AppDataProvider } from "@/app/data";
import { RequireReady } from "@/app/Shell";
import { applyCommand, emptyAnswers, type AdvisorNote, type AnswerEvent, type AnswerVersion, type AnswersFile, type Command } from "@/domain/answers";
import { roleOf } from "@/domain/config";
import { indexData } from "@/domain/indexes";
import type { EngineData } from "@/domain/types";
import { redactForRole } from "@/domain/visibility";
import { loadConfig, publicConfig } from "../../../server/config";
import { CUSTOMER, ROOT, fixtures } from "../../fixtures";

const FILES: Record<string, keyof EngineData> = { summary: "summary", invoices: "invoices", bank_transactions: "bankTransactions", decisions: "decisions", partners: "partners", accounts: "accounts" };

export interface Seed {
  customer?: string;
  events?: AnswerEvent[];
  versions?: AnswerVersion[];
  notes?: AdvisorNote[];
  mutate?: (d: EngineData) => void;
  /** Every write answers 500, or the given status and error code. */
  failWrites?: boolean | { status: number; error: string };
  /** The journal download answers 500. */
  failJournal?: boolean;
}

export function ev(kind: AnswerEvent["kind"], userId: string, role: string, at: string): AnswerEvent {
  return { kind, userId, role, at };
}

export function install(seed: Seed = {}) {
  const customer = seed.customer ?? CUSTOMER;
  const config = loadConfig(ROOT, customer, {}).config;
  const data = fixtures();
  seed.mutate?.(data);
  const idx = indexData(data);
  let file: AnswersFile = { ...emptyAnswers(customer), events: seed.events ?? [], versions: seed.versions ?? [], notes: seed.notes ?? [] };
  let tick = 0;
  const writes: string[] = [];
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });
  const commands: Record<string, Command["type"]> = { "/api/answers": "answer", "/api/answers/bulk": "bulk", "/api/answers/undo": "undo", "/api/notes": "note", "/api/events": "event", "/api/reveal": "reveal" };

  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as never;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit & { headers?: Record<string, string> }) => {
    if (url === "/api/config") return json(publicConfig(config));
    if (url === "/api/answers") return json(file);
    const m = /^\/api\/data\/(\w+)$/.exec(url);
    if (m && FILES[m[1]!]) {
      const key = FILES[m[1]!]!;
      const roleId = roleOf(config, init?.headers?.["X-Demo-User"] ?? "")?.roleId ?? "";
      return json(redactForRole(config, roleId, key, data[key]));
    }
    if (url.startsWith("/api/export/journal.csv")) return seed.failJournal ? json({ error: "server_error" }, 500) : new Response("a;b\n1;2\n", { status: 200 });
    const type = commands[url];
    if (type && init?.method === "POST") {
      if (seed.failWrites) return typeof seed.failWrites === "object" ? json({ error: seed.failWrites.error }, seed.failWrites.status) : json({ error: "server_error" }, 500);
      const cmd = { type, ...JSON.parse(String(init.body)) } as Command;
      writes.push(`${type}:${(cmd as { kind?: string }).kind ?? ""}`);
      const r = applyCommand(file, cmd, { config, idx, now: new Date(Date.UTC(2026, 10, 28, 12, 0, tick++)).toISOString(), newId: () => `id${tick++}` });
      if (!r.ok) return json({ error: r.error }, 409);
      file = r.file;
      if (cmd.type === "reveal") {
        const rec = (data[cmd.record.startsWith("partner") ? "partners" : "bankTransactions"] as unknown as Record<string, unknown>[]).find((x) => x.id === cmd.record.split(":")[1]);
        return json({ ok: true, value: String(rec?.[cmd.field] ?? ""), answers: file });
      }
      return json({ ok: true, accepted: r.accepted ?? [], skipped: r.skipped ?? [], answers: file });
    }
    return json({ error: "not_found" }, 404);
  });
  return { data, config, file: () => file, writes };
}

export function renderAt(route: string, user: string) {
  window.sessionStorage.setItem("demo-user", user);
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
