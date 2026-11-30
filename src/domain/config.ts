// Customer config as the app sees it (validated on the server against customers/config.schema.json).
import type { MoneyJson } from "./types.ts";

export type Screen =
  | "signIn"
  | "arrived"
  | "questions"
  | "question"
  | "handover"
  | "signOff"
  | "signed"
  | "advisor"
  | "overview";

export type FieldAccess = "show" | "mask" | "hide";
export type PersonalField = "partnerName" | "contactPerson" | "email" | "iban" | "vatId" | "counterpartyName";

export type Capability =
  | "answer"
  | "bulkAccept"
  | "undo"
  | "handOver"
  | "signOff"
  | "note"
  | "markOpened"
  | "exportJournal"
  | "seeQuestions"
  | "seeTrace";

export interface RoleConfig {
  label: string;
  /** One sentence for the start page. */
  purpose?: string;
  landing: Screen;
  screens: Screen[];
  capabilities: Capability[];
  defaultDepth: "plain" | "accounting";
  fields: Record<PersonalField, FieldAccess>;
  questionsAbove?: MoneyJson;
  /** Sidebar groups in order; the label is the word nav.group.<group>. */
  nav?: { group?: string; screens: Screen[] }[];
}

export interface UserConfig {
  id: string;
  name: string;
  role: string;
  landing?: Screen;
}

export type Words = { [key: string]: string | Words };

export interface CustomerConfig {
  id: string;
  company: { name: string; shortName?: string };
  locale: { language: string; numberLocale: string; dateLocale: string; timeZone?: string };
  currencies: { base: string; display: { code: string; label: string }[] };
  users: UserConfig[];
  roles: Record<string, RoleConfig>;
  thresholds: {
    reviewLine: number;
    bulkAcceptLimit: MoneyJson;
    directorListAmount: MoneyJson;
    confidenceBands: { min: number; word: string }[];
  };
  rules: { changesVat: string[]; vatAccounts: string[] };
  ranking: { default: "partner-money" | "money" | "type"; typeOrder?: string[] };
  brand: { primary: string; logo?: string };
  data: { path: string };
  answers: { path: string };
  /** After loading: base words merged with the customer's overrides. */
  words: Words;
}

/** Deep merge: override wins, objects merge key by key. Returns a new object. */
export function mergeWords(base: Words, override: Words | undefined): Words {
  const out: Words = { ...base };
  if (!override) return out;
  for (const [k, v] of Object.entries(override)) {
    const b = out[k];
    out[k] = typeof v === "object" && v !== null && typeof b === "object" && b !== null ? mergeWords(b, v) : v;
  }
  return out;
}

function lookup(words: Words, key: string): string | Words | undefined {
  let node: string | Words | undefined = words;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = node[part];
  }
  return node;
}

export type WordVars = Record<string, string | number>;

/**
 * Look up a word by dotted key and fill {slots}. A node with "one"/"other" picks by vars.count.
 * A missing key returns the key itself in brackets, so a gap is visible and a test can catch it.
 */
export function word(words: Words, key: string, vars: WordVars = {}): string {
  let node = lookup(words, key);
  if (node && typeof node === "object" && ("one" in node || "other" in node)) {
    const n = Number(vars.count);
    node = (n === 1 ? node.one : node.other) ?? node.other;
  }
  if (typeof node !== "string") return `[${key}]`;
  return node.replace(/\{(\w+)\}/g, (_, name: string) => (name in vars ? String(vars[name]) : `{${name}}`));
}

export function hasWord(words: Words, key: string): boolean {
  return lookup(words, key) !== undefined;
}

/** Question type words, with the config's fallback for a type it does not know. */
export function questionTypeWords(words: Words, type: string): { label: string; explain: string } {
  const key = hasWord(words, `questionTypes.${type}.label`) ? type : "_default";
  return { label: word(words, `questionTypes.${key}.label`), explain: word(words, `questionTypes.${key}.explain`) };
}

/** Band word key for a confidence, from thresholds.confidenceBands (highest first). */
export function confidenceBand(config: CustomerConfig, confidence: number): string {
  const bands = [...config.thresholds.confidenceBands].sort((a, b) => b.min - a.min);
  return (bands.find((b) => confidence >= b.min) ?? bands[bands.length - 1])?.word ?? "";
}

export function isBelowReviewLine(config: CustomerConfig, confidence: number): boolean {
  return confidence < config.thresholds.reviewLine;
}

export function roleOf(config: CustomerConfig, userId: string): { user: UserConfig; role: RoleConfig; roleId: string } | null {
  const user = config.users.find((u) => u.id === userId);
  if (!user) return null;
  const role = config.roles[user.role];
  if (!role) return null;
  return { user, role, roleId: user.role };
}

export function can(config: CustomerConfig, userId: string, capability: Capability): boolean {
  return roleOf(config, userId)?.role.capabilities.includes(capability) ?? false;
}

export function landingFor(config: CustomerConfig, userId: string): Screen {
  const r = roleOf(config, userId);
  return r?.user.landing ?? r?.role.landing ?? "signIn";
}

// --- Brand colour contrast (WCAG 2.x relative luminance) ---

const STONE_900 = "#1c1917";

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** The brand colour if it reaches 4.5:1 on white, else stone-900. */
export function primaryColor(config: Pick<CustomerConfig, "brand">): { color: string; fellBack: boolean } {
  const ok = /^#[0-9a-fA-F]{6}$/.test(config.brand.primary) && contrastRatio(config.brand.primary, "#ffffff") >= 4.5;
  return ok ? { color: config.brand.primary, fellBack: false } : { color: STONE_900, fellBack: true };
}
