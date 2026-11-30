import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { createApi } from "./api";
import { FIXTURES, testConfig } from "../tests/fixtures";

let server: http.Server;
let base: string;
let tmp: string;
let answersPath: string;
let logs: string[];

function start(dataDir = FIXTURES) {
  logs = [];
  const api = createApi({ config: testConfig(), dataDir, answersPath, log: (l) => logs.push(l) });
  server = http.createServer((req, res) => void api(req, res));
  return new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    }),
  );
}

beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "answers-"));
  answersPath = path.join(tmp, "nested", "answers.json");
  await start();
});
afterEach(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
});

const post = (p: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const answer = (decisionId: string, optionId: string, userId = "finance-lead") => post("/api/answers", { decisionId, optionId, userId });

const asUser = (p: string, user: string) => fetch(base + p, { headers: { "X-Demo-User": user } });

describe("reading", () => {
  it("serves the config without file paths", async () => {
    const c = await (await fetch(base + "/api/config")).json();
    expect(c.company.name).toBeTruthy();
    expect(c).not.toHaveProperty("data");
    expect(c).not.toHaveProperty("answers");
  });

  it("serves each of the six data files", async () => {
    for (const name of ["summary", "invoices", "bank_transactions", "decisions", "partners", "accounts"]) {
      const res = await asUser(`/api/data/${name}`, "finance-lead");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/application\/json/);
    }
  });

  it("only ever reads the six named files: no path from the request reaches the disk", async () => {
    for (const p of ["/api/data/nope", "/api/data/..%2F..%2Fpackage.json", "/api/data/../../package.json", "/api/data/summary.json", "/api/data/%2e%2e", "/api/data/SUMMARY"]) {
      const res = await asUser(p, "finance-lead");
      expect([404]).toContain(res.status);
      expect(await res.json()).toEqual({ error: "not_found" });
    }
  });

  it("names a missing data file instead of failing silently", async () => {
    await new Promise((r) => server.close(r));
    const partial = path.join(tmp, "data");
    fs.mkdirSync(partial);
    for (const f of ["summary.json", "invoices.json", "bank_transactions.json", "decisions.json", "accounts.json"]) fs.copyFileSync(path.join(FIXTURES, f), path.join(partial, f));
    await start(partial);
    const res = await asUser("/api/data/partners", "finance-lead");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "data_file_missing", file: "partners.json" });
    expect((await answer("D0038", "6300")).status).toBe(503);
  });

  it("data needs a known demo user: missing or unknown user gets 403", async () => {
    expect((await fetch(base + "/api/data/partners")).status).toBe(403);
    expect((await asUser("/api/data/partners", "someone-else")).status).toBe(403);
    expect((await asUser("/api/data/partners", "../x")).status).toBe(403);
  });

  it.each(["finance-lead", "tax-advisor"])("%s gets contact person, e-mail and IBAN masked and flagged", async (user) => {
    const raw = JSON.parse(fs.readFileSync(path.join(FIXTURES, "partners.json"), "utf8"));
    const partners = await (await asUser("/api/data/partners", user)).json();
    expect(partners).toHaveLength(raw.length);
    expect(partners[0].name).toBe(raw[0].name);
    expect(partners[0]._masked.sort()).toEqual(["contact_person", "email", "iban"]);
    const text = JSON.stringify(partners) + JSON.stringify(await (await asUser("/api/data/bank_transactions", user)).json());
    for (const r of raw) for (const v of [r.iban, r.email, r.contact_person]) expect(text).not.toContain(v);
  });

  it("the managing director receives no personal fields and no partner or counterparty names", async () => {
    const partners = await (await asUser("/api/data/partners", "owner")).json();
    for (const f of ["name", "contact_person", "email", "iban", "vat_id"]) expect(partners[0]).not.toHaveProperty(f);
    const tx = await (await asUser("/api/data/bank_transactions", "owner")).json();
    expect(tx.some((t: object) => "counterparty_iban" in t || "counterparty_name" in t)).toBe(false);
    // No file the managing director can fetch holds a partner name in any field.
    const names: string[] = JSON.parse(fs.readFileSync(path.join(FIXTURES, "partners.json"), "utf8")).map((p: { name: string }) => p.name);
    for (const file of ["summary", "invoices", "bank_transactions", "decisions", "partners", "accounts"]) {
      const text = await (await asUser(`/api/data/${file}`, "owner")).text();
      expect([file, names.filter((n) => text.includes(`"${n}`) || text.includes(` ${n}`))]).toEqual([file, []]);
    }
  });

  it("reveals one field of one record for a role that sees it masked, and records it", async () => {
    const raw = JSON.parse(fs.readFileSync(path.join(FIXTURES, "partners.json"), "utf8"));
    const res = await post("/api/reveal", { record: `partner:${raw[0].id}`, field: "iban", userId: "tax-advisor" });
    expect(res.status).toBe(200);
    expect((await res.json()).value).toBe(raw[0].iban);
    const onDisk = JSON.parse(fs.readFileSync(answersPath, "utf8"));
    expect(onDisk.events[0]).toMatchObject({ kind: "reveal", record: `partner:${raw[0].id}`, field: "iban", userId: "tax-advisor", role: "tax_advisor" });
    expect(typeof onDisk.events[0].at).toBe("string");
    expect((await post("/api/reveal", { record: `partner:${raw[0].id}`, field: "iban", userId: "owner" })).status).toBe(403);
    expect((await post("/api/reveal", { record: `partner:${raw[0].id}`, field: "name", userId: "finance-lead" })).status).toBe(403);
    expect((await post("/api/reveal", { record: "invoice:X", field: "iban", userId: "finance-lead" })).status).toBe(400);
    const tx = JSON.parse(fs.readFileSync(path.join(FIXTURES, "bank_transactions.json"), "utf8")).find((t: { counterparty_iban: string }) => t.counterparty_iban);
    expect((await (await post("/api/reveal", { record: `transaction:${tx.id}`, field: "counterparty_iban", userId: "finance-lead" })).json()).value).toBe(tx.counterparty_iban);
  });

  it("returns an empty answers file before the first answer", async () => {
    expect(await (await fetch(base + "/api/answers")).json()).toEqual({ format: 1, customer: "nordlicht", versions: [], notes: [], events: [] });
    expect(fs.existsSync(answersPath)).toBe(false);
  });
});

describe("request validation", () => {
  it("requires JSON", async () => {
    const res = await fetch(base + "/api/answers", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" });
    expect(res.status).toBe(415);
  });

  it("rejects broken JSON, unknown fields, wrong types and bad ids", async () => {
    expect((await post("/api/answers", "{ nope")).status).toBe(400);
    for (const body of [
      {},
      { decisionId: "D0038", optionId: "6300", userId: "finance-lead", role: "finance_lead" },
      { decisionId: "D0038", optionId: 6300, userId: "finance-lead" },
      { decisionId: "../D0038", optionId: "6300", userId: "finance-lead" },
      { decisionId: "D0038", optionId: "6300", userId: "finance-lead", note: "x".repeat(2001) },
    ]) {
      const res = await post("/api/answers", body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_body" });
    }
    expect((await post("/api/answers/undo", { userId: "finance-lead" })).status).toBe(400);
    expect((await post("/api/answers/undo", { userId: "finance-lead", decisionId: "D0038", bulkId: "x" })).status).toBe(400);
    expect((await post("/api/events", { kind: "delete_everything", userId: "finance-lead" })).status).toBe(400);
  });

  it("rejects a body over the size limit", async () => {
    const res = await post("/api/notes", { figure: "invoice:X", text: "x".repeat(40 * 1024), userId: "tax-advisor" }).catch(() => null);
    expect(res === null || res.status === 413).toBe(true);
  });

  it("refuses requests from another site", async () => {
    expect((await fetch(base + "/api/config", { headers: { Origin: "http://evil.example" } })).status).toBe(403);
    expect((await fetch(base + "/api/config", { headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
    expect((await answer("D0038", "6300").then(() => post("/api/answers", { decisionId: "D0038", optionId: "6300", userId: "finance-lead" }, { Origin: "http://localhost:1" })))?.status).toBe(403);
    expect((await fetch(base + "/api/config", { headers: { Origin: base } })).status).toBe(200);
  });

  it("does not send CORS headers", async () => {
    const res = await fetch(base + "/api/config");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("returns generic errors and logs no data values", async () => {
    await answer("D0038", "6300");
    await answer("D0038", "nope-option");
    fs.writeFileSync(answersPath, "{ corrupted");
    const res = await fetch(base + "/api/answers");
    expect(res.status).toBe(500);
    expect(await res.text()).toBe('{"error":"server_error"}');
    const all = logs.join("\n");
    for (const value of ["D0038", "6300", "nope-option", "finance-lead", "corrupted"]) expect(all).not.toContain(value);
  });
});

describe("answers file", () => {
  it("appends versions with who, role, time and previous answer; the latest counts", async () => {
    expect((await answer("D0038", "6837")).status).toBe(200);
    const r = await (await answer("D0038", "6300")).json();
    expect(r.answers.versions).toHaveLength(2);
    const onDisk = JSON.parse(fs.readFileSync(answersPath, "utf8"));
    expect(onDisk.versions[1]).toMatchObject({ seq: 2, decisionId: "D0038", optionId: "6300", previousOptionId: "6837", userId: "finance-lead", role: "finance_lead", kind: "answer" });
    expect(typeof onDisk.versions[1].at).toBe("string");
  });

  it("undo goes back one version", async () => {
    await answer("D0038", "6837");
    await answer("D0038", "6300");
    const r = await (await post("/api/answers/undo", { decisionId: "D0038", userId: "finance-lead" })).json();
    expect(r.answers.versions.at(-1)).toMatchObject({ kind: "undo", optionId: "6837", previousOptionId: "6300" });
    expect((await post("/api/answers/undo", { decisionId: "D0117", userId: "finance-lead" })).status).toBe(409);
  });

  it("bulk accept: the server re-checks eligibility", async () => {
    const r = await (await post("/api/answers/bulk", { decisionIds: ["D0117", "D0001", "D0038"], userId: "finance-lead" })).json();
    expect(r.accepted).toEqual(["D0117"]);
    expect(r.skipped.map((s: { reason: string }) => s.reason)).toEqual(["changesVat", "aboveLimit"]);
  });

  it("roles: the advisor cannot answer, the managing director cannot write at all", async () => {
    expect((await answer("D0038", "6300", "tax-advisor")).status).toBe(403);
    expect((await post("/api/notes", { figure: "invoice:RE-2026-00874", text: "?", userId: "owner" })).status).toBe(403);
    expect((await post("/api/notes", { figure: "invoice:RE-2026-00874", text: "Please check", userId: "tax-advisor" })).status).toBe(200);
    expect((await answer("D0038", "6300", "someone-else")).status).toBe(403);
  });

  it("refuses sign-off before a hand-over", async () => {
    const res = await post("/api/events", { kind: "signoff", userId: "finance-lead", confirm: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "not_handed_over" });
  });

  it("freezes after sign-off; advisor notes stay allowed", async () => {
    await answer("D0038", "6300");
    await post("/api/events", { kind: "handover", userId: "finance-lead" });
    expect((await post("/api/events", { kind: "signoff", userId: "finance-lead" })).status).toBe(422);
    expect((await post("/api/events", { kind: "signoff", userId: "finance-lead", confirm: true })).status).toBe(200);
    expect(await (await answer("D0041", "6600")).json()).toEqual({ error: "frozen" });
    expect((await post("/api/answers/bulk", { decisionIds: ["D0117"], userId: "finance-lead" })).status).toBe(409);
    expect((await post("/api/answers/undo", { decisionId: "D0038", userId: "finance-lead" })).status).toBe(409);
    expect((await post("/api/events", { kind: "signoff", userId: "finance-lead", confirm: true })).status).toBe(409);
    expect((await post("/api/notes", { figure: "total:balance", text: "After sign-off", userId: "tax-advisor" })).status).toBe(200);
    const onDisk = JSON.parse(fs.readFileSync(answersPath, "utf8"));
    expect(onDisk.versions).toHaveLength(1);
  });

  it("writes atomically: concurrent saves all land, the file stays valid, no temp files remain", async () => {
    const ids = ["D0038", "D0041", "D0043", "D0058", "D0073"];
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => answer(ids[i % ids.length]!, i % 2 ? "6300" : "6600")));
    expect(results.every((r) => r.status === 200)).toBe(true);
    const onDisk = JSON.parse(fs.readFileSync(answersPath, "utf8"));
    expect(onDisk.versions.map((v: { seq: number }) => v.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(fs.readdirSync(path.dirname(answersPath))).toEqual(["answers.json"]);
    expect(fs.statSync(answersPath).mode & 0o077).toBe(0);
  });

  it("refuses an answers file that belongs to another customer", async () => {
    fs.mkdirSync(path.dirname(answersPath), { recursive: true });
    fs.writeFileSync(answersPath, JSON.stringify({ format: 1, customer: "someone-else", versions: [], notes: [], events: [] }));
    expect((await answer("D0038", "6300")).status).toBe(500);
  });
});

describe("journal export", () => {
  it("is for roles with the capability only", async () => {
    const ok = await fetch(base + "/api/export/journal.csv?user=tax-advisor");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toMatch(/text\/csv/);
    expect((await ok.text()).split("\r\n")[0]).toContain('"Line"');
    expect((await fetch(base + "/api/export/journal.csv?user=owner")).status).toBe(403);
    expect((await fetch(base + "/api/export/journal.csv")).status).toBe(403);
  });
});

describe("answers with a second value", () => {
  it("saves the chosen invoice and returns it in the versions", async () => {
    const res = await post("/api/answers", { decisionId: "D0117", optionId: "assign_invoice", userId: "finance-lead", detail: { kind: "invoice", value: "RE-2026-00244" } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.answers.versions.at(-1)).toMatchObject({ decisionId: "D0117", detail: { kind: "invoice", value: "RE-2026-00244" } });
    const stored = await (await fetch(base + "/api/answers")).json();
    expect(stored.versions.at(-1).detail).toEqual({ kind: "invoice", value: "RE-2026-00244" });
  });

  it("refuses a missing value, an unknown id and a bad VAT ID with 422, writing nothing", async () => {
    const cases = [
      [{ decisionId: "D0117", optionId: "assign_invoice", userId: "finance-lead" }, "detail_required"],
      [{ decisionId: "D0114", optionId: "pick_credit_note", userId: "finance-lead", detail: { kind: "creditNote", value: "RE-9999-99999" } }, "unknown_record"],
      [{ decisionId: "D0167", optionId: "enter", userId: "finance-lead", detail: { kind: "vatId", value: "DE00043" } }, "invalid_detail"],
      [{ decisionId: "D0117", optionId: "leave_open", userId: "finance-lead", detail: { kind: "invoice", value: "RE-2026-00244" } }, "unexpected_detail"],
    ] as const;
    for (const [body, error] of cases) {
      const res = await post("/api/answers", body);
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ error });
    }
    expect((await (await fetch(base + "/api/answers")).json()).versions).toHaveLength(0);
  });

  it("rejects a detail outside the schema with 400", async () => {
    for (const detail of [{ kind: "account", value: "6300" }, { kind: "invoice", value: "<script>" }, { kind: "invoice", value: "RE-1", extra: 1 }, { kind: "invoice" }]) {
      const res = await post("/api/answers", { decisionId: "D0117", optionId: "assign_invoice", userId: "finance-lead", detail });
      expect(res.status).toBe(400);
    }
  });
});
