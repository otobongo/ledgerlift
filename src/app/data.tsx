// The data layer for screens: config, the six engine files, the answers file, the current user,
// and the domain results computed from them. Screens use the hooks below and nothing else.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AnswerDetail } from "@/domain/pickers";
import { foldAnswers, isOlderAnswers, type AnswersFile, type AnswersState, type EventKind } from "@/domain/answers";
import { arrivalSummary, type ArrivalSummary } from "@/domain/arrival";
import { can, roleOf, word, type Capability, type RoleConfig, type UserConfig, type WordVars } from "@/domain/config";
import { handoverReport, stageStatus, type HandoverReport, type StageStatus } from "@/domain/handover";
import { buildQueue, queueItems, queueProgress, type QueueGroup, type QueueItem, type QueueOrder, type QueueProgress } from "@/domain/queue";
import type { EngineData } from "@/domain/types";
import { api, ApiError, type CommandResponse, type PublicConfig } from "./api";
import { makeFormatter, type Formatter } from "./format";
import { applyBrand } from "./theme";

type LoadState = { status: "loading" } | { status: "error"; error: ApiError | Error } | { status: "ready" };

/** A data file that could not be loaded is named, never shown as zero. */
export interface MissingFile {
  key: keyof EngineData;
  file?: string;
}

interface AppData {
  state: LoadState;
  config: PublicConfig | null;
  data: EngineData | null;
  missing: MissingFile[];
  answersFile: AnswersFile | null;
  answers: AnswersState | null;
  userId: string | null;
  setUserId: (id: string | null) => void;
  reload: () => void;
  setAnswersFile: (f: AnswersFile) => void;
}

const Ctx = createContext<AppData | null>(null);
const USER_KEY = "demo-user";

function readStoredUser(): string | null {
  try {
    return window.sessionStorage.getItem(USER_KEY);
  } catch {
    return null;
  }
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [data, setData] = useState<EngineData | null>(null);
  const [missing, setMissing] = useState<MissingFile[]>([]);
  const [answersFile, setAnswersFile] = useState<AnswersFile | null>(null);
  // Responses to writes can arrive in a different order than they were sent: keep the newest answers file held.
  const setNewestAnswers = useCallback((f: AnswersFile) => setAnswersFile((held) => (held && isOlderAnswers(f, held) ? held : f)), []);
  const [userId, setUserIdState] = useState<string | null>(readStoredUser);
  const [tick, setTick] = useState(0);

  const setUserId = useCallback((id: string | null) => {
    setUserIdState(id);
    try {
      if (id) window.sessionStorage.setItem(USER_KEY, id);
      else window.sessionStorage.removeItem(USER_KEY);
    } catch {
      /* the demo user simply is not remembered */
    }
  }, []);

  // Config and answers load once; the data loads per demo user, because the server redacts it by role.
  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    (async () => {
      try {
        const cfg = await api.config();
        if (cancelled) return;
        applyBrand(cfg);
        setConfig(cfg);
        const ans = await api.answers();
        if (cancelled) return;
        setAnswersFile(ans);
        const user = userId && cfg.users.some((u) => u.id === userId) ? userId : null;
        if (!user) {
          setData(null);
          setMissing([]);
          setState({ status: "ready" });
          return;
        }
        const keys = ["summary", "invoices", "bankTransactions", "decisions", "partners", "accounts"] as const;
        const results = await Promise.allSettled(keys.map((k) => api.data(k, user)));
        if (cancelled) return;
        const got: Partial<EngineData> = {};
        const miss: MissingFile[] = [];
        results.forEach((r, i) => {
          const key = keys[i]!;
          if (r.status === "fulfilled") (got as Record<string, unknown>)[key] = r.value;
          else if (r.reason instanceof ApiError && r.reason.code === "data_file_missing") miss.push({ key, file: r.reason.file });
          else throw r.reason;
        });
        setMissing(miss);
        setData(miss.length ? null : (got as EngineData));
        setState({ status: "ready" });
      } catch (e) {
        if (!cancelled) setState({ status: "error", error: e as Error });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tick, userId]);

  const answers = useMemo(() => (answersFile ? foldAnswers(answersFile) : null), [answersFile]);
  const value: AppData = {
    state,
    config,
    data,
    missing,
    answersFile,
    answers,
    userId: userId && config?.users.some((u) => u.id === userId) ? userId : null,
    setUserId,
    reload: () => setTick((t) => t + 1),
    setAnswersFile: setNewestAnswers,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function useApp(): AppData {
  const v = useContext(Ctx);
  if (!v) throw new Error("AppDataProvider missing");
  return v;
}

/** Loading state of the whole data layer. */
export function useLoadState(): { state: LoadState; missing: MissingFile[]; reload: () => void; words: PublicConfig["words"] | null } {
  const { state, missing, reload, config } = useApp();
  return { state, missing, reload, words: config?.words ?? null };
}

/** The customer config (no file paths). Only call below <RequireReady>. */
export function useConfig(): PublicConfig {
  const { config } = useApp();
  if (!config) throw new Error("config not loaded");
  return config;
}

/** Words from config: t("actions.saveAndNext"), t("queue.progress", { answered, total, amount }). */
export function useWords(): (key: string, vars?: WordVars) => string {
  const config = useConfig();
  return useCallback((key: string, vars?: WordVars) => word(config.words, key, vars), [config]);
}

export function useFormat(): Formatter {
  const config = useConfig();
  return useMemo(() => makeFormatter(config), [config]);
}

/** The six engine files. Null when one is missing (see useLoadState().missing). */
export function useEngineData(): EngineData | null {
  return useApp().data;
}

/** The answers file folded: current answer per question, hand-over, opened, signed, notes. */
export function useAnswers(): AnswersState | null {
  return useApp().answers;
}

export interface CurrentUser {
  user: UserConfig;
  roleId: string;
  role: RoleConfig;
  can: (c: Capability) => boolean;
}

export function useCurrentUser(): CurrentUser | null {
  const { userId, config } = useApp();
  return useMemo(() => {
    if (!userId || !config) return null;
    const full = config as Parameters<typeof roleOf>[0];
    const r = roleOf(full, userId);
    return r ? { user: r.user, roleId: r.roleId, role: r.role, can: (c: Capability) => can(full, userId, c) } : null;
  }, [userId, config]);
}

export function useSetUser(): (id: string | null) => void {
  return useApp().setUserId;
}

// --- Domain results (memoised on data, config and answers) ---

type FullConfig = Parameters<typeof arrivalSummary>[1] & Parameters<typeof queueItems>[1];

function useDomainInputs() {
  const { data, config, answers } = useApp();
  return { data, config: config as unknown as FullConfig | null, answers };
}

export function useArrival(): ArrivalSummary | null {
  const { data, config } = useDomainInputs();
  return useMemo(() => (data && config ? arrivalSummary(data, config) : null), [data, config]);
}

export function useQueue(order?: QueueOrder): { items: QueueItem[]; groups: QueueGroup[]; progress: QueueProgress } | null {
  const { data, config, answers } = useDomainInputs();
  return useMemo(() => {
    if (!data || !config) return null;
    const items = queueItems(data, config, answers);
    return { items, groups: buildQueue(items, config, order), progress: queueProgress(items, config) };
  }, [data, config, answers, order]);
}

export function useHandover(): HandoverReport | null {
  const { data, config, answers } = useDomainInputs();
  return useMemo(() => (data && config ? handoverReport(data, config, answers) : null), [data, config, answers]);
}

export function useStages(): StageStatus | null {
  const { data, config, answers } = useDomainInputs();
  return useMemo(() => (data && config ? stageStatus(data, config, answers) : null), [data, config, answers]);
}

// --- Writes. Each returns the server's response and refreshes the answers state. ---

export interface Actions {
  answer: (decisionId: string, optionId: string, note?: string, detail?: AnswerDetail) => Promise<CommandResponse>;
  bulkAccept: (decisionIds: string[]) => Promise<CommandResponse>;
  undo: (target: { decisionId: string } | { bulkId: string }) => Promise<CommandResponse>;
  addNote: (figure: string, text: string) => Promise<CommandResponse>;
  event: (kind: EventKind, confirm?: boolean) => Promise<CommandResponse>;
  /** Full value of one masked field of one record (record "partner:<id>" or "transaction:<id>", data field name). Recorded in the answers file. */
  reveal: (record: string, field: string) => Promise<string>;
}

export function useActions(): Actions {
  const { userId, setAnswersFile } = useApp();
  return useMemo(() => {
    const run = async (p: Promise<CommandResponse>) => {
      const r = await p;
      setAnswersFile(r.answers);
      return r;
    };
    const uid = () => {
      if (!userId) throw new ApiError(403, "unknown_user");
      return userId;
    };
    return {
      answer: (decisionId, optionId, note, detail) => run(api.answer({ decisionId, optionId, userId: uid(), ...(note ? { note } : {}), ...(detail ? { detail } : {}) })),
      bulkAccept: (decisionIds) => run(api.bulk({ decisionIds, userId: uid() })),
      undo: (target) => run(api.undo({ ...target, userId: uid() })),
      addNote: (figure, text) => run(api.note({ figure, text, userId: uid() })),
      event: (kind, confirm) => run(api.event({ kind, userId: uid(), ...(confirm !== undefined ? { confirm } : {}) })),
      reveal: async (record, field) => {
        const r = await api.reveal({ record, field, userId: uid() });
        setAnswersFile(r.answers);
        return r.value;
      },
    };
  }, [userId, setAnswersFile]);
}
