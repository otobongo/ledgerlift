// Browser side of the local API. Same origin only; JSON in, JSON out.
import type { AnswersFile, EventKind } from "@/domain/answers";
import type { AnswerDetail } from "@/domain/pickers";
import type { CustomerConfig } from "@/domain/config";
import type { EngineData } from "@/domain/types";

export type PublicConfig = Omit<CustomerConfig, "data" | "answers">;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly file?: string,
  ) {
    super(code);
  }
}

async function request<T>(path: string, init?: RequestInit & { user?: string }): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init?.body) headers["Content-Type"] = "application/json";
  if (init?.user) headers["X-Demo-User"] = init.user;
  const res = await fetch(path, { credentials: "same-origin", ...init, headers });
  const body = (await res.json().catch(() => ({}))) as { error?: string; file?: string };
  if (!res.ok) throw new ApiError(res.status, body.error ?? "server_error", body.file);
  return body as T;
}

export const DATA_ENDPOINTS = {
  summary: "summary",
  invoices: "invoices",
  bankTransactions: "bank_transactions",
  decisions: "decisions",
  partners: "partners",
  accounts: "accounts",
} as const satisfies Record<keyof EngineData, string>;

export const api = {
  config: () => request<PublicConfig>("/api/config"),
  /** Data is redacted on the server for the demo user's role (masked fields listed in `_masked`, hidden ones absent). */
  data: <K extends keyof EngineData>(key: K, userId: string) => request<EngineData[K]>(`/api/data/${DATA_ENDPOINTS[key]}`, { user: userId }),
  answers: () => request<AnswersFile>("/api/answers"),
  answer: (b: { decisionId: string; optionId: string; userId: string; note?: string; detail?: AnswerDetail }) => post("/api/answers", b),
  bulk: (b: { decisionIds: string[]; userId: string }) => post("/api/answers/bulk", b),
  undo: (b: { decisionId?: string; bulkId?: string; userId: string }) => post("/api/answers/undo", b),
  note: (b: { figure: string; text: string; userId: string }) => post("/api/notes", b),
  event: (b: { kind: EventKind; userId: string; confirm?: boolean }) => post("/api/events", b),
  reveal: (b: { record: string; field: string; userId: string }) => request<RevealResponse>("/api/reveal", { method: "POST", body: JSON.stringify(b) }),
  journalUrl: (userId: string) => `/api/export/journal.csv?user=${encodeURIComponent(userId)}`,
};

export interface CommandResponse {
  ok: true;
  accepted: string[];
  skipped: { decisionId: string; reason: string }[];
  answers: AnswersFile;
}

export interface RevealResponse {
  ok: true;
  value: string;
  answers: AnswersFile;
}

function post(path: string, body: unknown): Promise<CommandResponse> {
  return request<CommandResponse>(path, { method: "POST", body: JSON.stringify(body) });
}
