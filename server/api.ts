// The local API. Connect-style middleware, mounted by the Vite plugin (server/plugin.ts) and used
// directly in tests. Security basics: JSON only, bodies validated against strict schemas, size limit,
// same-origin only (no CORS headers), file paths only from config, generic errors, no data values logged.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Ajv, type ValidateFunction } from "ajv";
import { applyCommand, type Command, type CommandError } from "../src/domain/answers.ts";
import type { CustomerConfig } from "../src/domain/config.ts";
import { can, roleOf } from "../src/domain/config.ts";
import { REVEAL_KINDS, dropPartnerNames, redactForRole } from "../src/domain/visibility.ts";
import { indexData } from "../src/domain/indexes.ts";
import { journalCsv } from "../src/domain/journalCsv.ts";
import { DATA_FILES, type DataFileKey, type EngineData } from "../src/domain/types.ts";
import { AnswersStore } from "./answersStore.ts";
import { publicConfig } from "./config.ts";

export interface ApiOptions {
  config: CustomerConfig;
  dataDir: string;
  answersPath: string;
  now?: () => string;
  /** Logged lines carry method, route and status only. */
  log?: (line: string) => void;
}

const MAX_BODY = 32 * 1024;
const ID = "^[A-Za-z0-9_-]{1,40}$";
const USER = "^[a-z0-9][a-z0-9-]{0,40}$";
const FIGURE = "^[A-Za-z0-9:_.-]{1,80}$";

const ajv = new Ajv({ allErrors: false, strict: true, strictRequired: false });
const schemas: Record<string, ValidateFunction> = {
  answer: ajv.compile({
    type: "object",
    additionalProperties: false,
    required: ["decisionId", "optionId", "userId"],
    properties: {
      decisionId: { type: "string", pattern: ID },
      optionId: { type: "string", pattern: ID },
      userId: { type: "string", pattern: USER },
      note: { type: "string", minLength: 1, maxLength: 2000 },
      detail: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "value"],
        properties: { kind: { type: "string", enum: ["invoice", "creditNote", "vatId"] }, value: { type: "string", minLength: 1, maxLength: 40, pattern: "^[A-Za-z0-9 .-]{1,40}$" } },
      },
    },
  }),
  bulk: ajv.compile({
    type: "object",
    additionalProperties: false,
    required: ["decisionIds", "userId"],
    properties: { decisionIds: { type: "array", minItems: 1, maxItems: 1000, items: { type: "string", pattern: ID } }, userId: { type: "string", pattern: USER } },
  }),
  undo: ajv.compile({
    type: "object",
    additionalProperties: false,
    required: ["userId"],
    oneOf: [{ required: ["decisionId"] }, { required: ["bulkId"] }],
    properties: { decisionId: { type: "string", pattern: ID }, bulkId: { type: "string", pattern: ID }, userId: { type: "string", pattern: USER } },
  }),
  note: ajv.compile({
    type: "object",
    additionalProperties: false,
    required: ["figure", "text", "userId"],
    properties: { figure: { type: "string", pattern: FIGURE }, text: { type: "string", minLength: 1, maxLength: 2000 }, userId: { type: "string", pattern: USER } },
  }),
  reveal: ajv.compile({
    type: "object",
    additionalProperties: false,
    required: ["record", "field", "userId"],
    properties: { record: { type: "string", pattern: "^(partner|transaction):[A-Za-z0-9_-]{1,40}$" }, field: { type: "string", pattern: "^[a-z_]{1,40}$" }, userId: { type: "string", pattern: USER } },
  }),
  event: ajv.compile({
    type: "object",
    additionalProperties: false,
    required: ["kind", "userId"],
    properties: { kind: { type: "string", enum: ["handover", "opened", "signoff"] }, userId: { type: "string", pattern: USER }, confirm: { type: "boolean" } },
  }),
};

const ERROR_STATUS: Record<CommandError, number> = {
  unknown_user: 403,
  forbidden: 403,
  frozen: 409,
  already_signed: 409,
  not_handed_over: 409,
  unknown_decision: 404,
  unknown_option: 422,
  detail_required: 422,
  unexpected_detail: 422,
  unknown_record: 422,
  invalid_detail: 422,
  nothing_to_undo: 409,
  not_confirmed: 422,
  none_eligible: 409,
  not_revealable: 403,
};

/** URL names of the six data endpoints, mapped to the file names. Nothing else is ever read from the data folder. */
const DATA_ROUTES: Record<string, DataFileKey> = {
  summary: "summary",
  invoices: "invoices",
  bank_transactions: "bankTransactions",
  decisions: "decisions",
  partners: "partners",
  accounts: "accounts",
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

function send(res: ServerResponse, status: number, body: unknown, type = "application/json; charset=utf-8"): void {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(text);
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const type = (req.headers["content-type"] ?? "").split(";")[0]?.trim().toLowerCase();
    if (type !== "application/json") return reject(new HttpError(415, "json_required"));
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new HttpError(413, "body_too_large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new HttpError(400, "invalid_json"));
      }
    });
    req.on("error", () => reject(new HttpError(400, "bad_request")));
  });
}

/** Same-origin only: a browser request from another site is refused. */
function checkOrigin(req: IncomingMessage): void {
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") throw new HttpError(403, "cross_origin");
  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers.host ?? "";
    let ok = false;
    try {
      const u = new URL(origin);
      ok = u.host === host && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
    } catch {
      ok = false;
    }
    if (!ok) throw new HttpError(403, "cross_origin");
  }
}

export function createApi(opts: ApiOptions) {
  const { config } = opts;
  const now = opts.now ?? (() => new Date().toISOString());
  const store = new AnswersStore(opts.answersPath, config.id);
  const dataDir = path.resolve(opts.dataDir);
  const cache = new Map<DataFileKey, { mtimeMs: number; value: unknown }>();

  /** Reads one of the six files. The path is the data folder plus a fixed file name: no request input. */
  function readData(key: DataFileKey): unknown | null {
    const file = path.join(dataDir, DATA_FILES[key]);
    if (path.dirname(file) !== dataDir) throw new HttpError(500, "server_error");
    let stat: fs.Stats;
    try {
      stat = fs.statSync(file);
    } catch {
      return null;
    }
    const hit = cache.get(key);
    if (hit && hit.mtimeMs === stat.mtimeMs) return hit.value;
    const value = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    cache.set(key, { mtimeMs: stat.mtimeMs, value });
    return value;
  }

  function engineData(): EngineData {
    const out: Partial<Record<DataFileKey, unknown>> = {};
    for (const key of Object.keys(DATA_FILES) as DataFileKey[]) {
      const v = readData(key);
      if (v === null) throw new HttpError(503, "data_file_missing");
      out[key] = v;
    }
    return out as unknown as EngineData;
  }

  /** The demo user from the X-Demo-User header, resolved to a role from config. Unknown or missing: 403. */
  function demoUser(req: IncomingMessage): { userId: string; roleId: string } {
    const raw = req.headers["x-demo-user"];
    const userId = typeof raw === "string" ? raw : "";
    const who = new RegExp(USER).test(userId) ? roleOf(config, userId) : null;
    if (!who) throw new HttpError(403, "unknown_user");
    return { userId, roleId: who.roleId };
  }

  async function command(req: IncomingMessage, kind: keyof typeof schemas): Promise<{ status: number; body: unknown }> {
    const body = await readBody(req);
    const validate = schemas[kind]!;
    if (!validate(body)) throw new HttpError(400, "invalid_body");
    const cmd = { type: kind, ...(body as object) } as Command;
    const data = engineData();
    const idx = indexData(data);
    const result = await store.update((current) => {
      const r = applyCommand(current, cmd, { config, idx, now: now(), newId: () => crypto.randomBytes(8).toString("hex") });
      return { next: r.ok ? r.file : null, result: r };
    });
    if (!result.ok) return { status: ERROR_STATUS[result.error], body: { error: result.error } };
    if (cmd.type === "reveal") {
      // The full value of one field of one record, read after the reveal was recorded.
      const [kindName, id] = [cmd.record.slice(0, cmd.record.indexOf(":")), cmd.record.slice(cmd.record.indexOf(":") + 1)];
      const list = data[REVEAL_KINDS[kindName as keyof typeof REVEAL_KINDS]] as unknown as Record<string, unknown>[];
      const value = list.find((r) => r.id === id)?.[cmd.field];
      return { status: 200, body: { ok: true, value: typeof value === "string" ? value : "", answers: result.file } };
    }
    return { status: 200, body: { ok: true, accepted: result.accepted ?? [], skipped: result.skipped ?? [], answers: result.file } };
  }

  async function route(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (!url.pathname.startsWith("/api/")) return false;
    const method = req.method ?? "GET";
    const p = url.pathname;
    checkOrigin(req);

    if (method === "GET") {
      if (p === "/api/config") return send(res, 200, publicConfig(config)), true;
      if (p === "/api/answers") return send(res, 200, store.read()), true;
      const m = /^\/api\/data\/([a-z_]+)$/.exec(p);
      if (m) {
        const key = DATA_ROUTES[m[1]!];
        if (!key) throw new HttpError(404, "not_found");
        const who = demoUser(req);
        const value = readData(key);
        if (value === null) return send(res, 404, { error: "data_file_missing", file: DATA_FILES[key] }), true;
        const partners = readData("partners");
        const named = Array.isArray(partners) ? (partners as { id: string; name?: string }[]) : [];
        return send(res, 200, dropPartnerNames(config, who.roleId, named, redactForRole(config, who.roleId, key, value))), true;
      }
      if (p === "/api/export/journal.csv") {
        const user = url.searchParams.get("user") ?? "";
        if (!new RegExp(USER).test(user) || !can(config, user, "exportJournal")) throw new HttpError(403, "forbidden");
        res.setHeader("Content-Disposition", `attachment; filename="journal-${config.id}.csv"`);
        return send(res, 200, journalCsv(engineData(), config, config.words), "text/csv; charset=utf-8"), true;
      }
      throw new HttpError(404, "not_found");
    }
    if (method === "POST") {
      const kinds: Record<string, keyof typeof schemas> = {
        "/api/answers": "answer",
        "/api/answers/bulk": "bulk",
        "/api/answers/undo": "undo",
        "/api/notes": "note",
        "/api/events": "event",
        "/api/reveal": "reveal",
      };
      const kind = kinds[p];
      if (!kind) throw new HttpError(404, "not_found");
      const r = await command(req, kind);
      return send(res, r.status, r.body), true;
    }
    res.setHeader("Allow", "GET, POST");
    throw new HttpError(405, "method_not_allowed");
  }

  return async function apiMiddleware(req: IncomingMessage, res: ServerResponse, next?: () => void): Promise<void> {
    try {
      const handled = await route(req, res);
      if (!handled) return next ? next() : send(res, 404, { error: "not_found" });
      opts.log?.(`${req.method} ${new URL(req.url ?? "/", "http://x").pathname} ${res.statusCode}`);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      const code = e instanceof HttpError ? e.code : "server_error";
      opts.log?.(`${req.method} ${new URL(req.url ?? "/", "http://x").pathname} ${status} ${code}`);
      if (!res.headersSent) send(res, status, { error: code });
    }
  };
}
