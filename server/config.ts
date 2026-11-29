// Loads and validates customers/<id>/config.json at start-up. Invalid config stops start-up
// with a message that names the field.
import fs from "node:fs";
import path from "node:path";
import { Ajv } from "ajv";
import type { CustomerConfig, Words } from "../src/domain/config.ts";
import { mergeWords, primaryColor } from "../src/domain/config.ts";

export class ConfigError extends Error {}

const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;

export interface LoadedConfig {
  config: CustomerConfig;
  /** Absolute data folder in use (DATA_DIR wins over config data.path). */
  dataDir: string;
  /** Absolute answers file. */
  answersPath: string;
  warnings: string[];
}

function readJson(file: string, what: string): unknown {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new ConfigError(`${what} not found: ${file}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ConfigError(`${what} is not valid JSON: ${file}`);
  }
}

/** Validate a config object against the schema plus the cross-field rules. Returns error lines. */
export function validateConfig(root: string, raw: unknown, folderId?: string): string[] {
  const schema = readJson(path.join(root, "customers", "config.schema.json"), "Config schema") as object;
  const ajv = new Ajv({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);
  if (!validate(raw)) {
    return (validate.errors ?? []).map((e) => {
      const field = e.instancePath || "(top level)";
      const extra = e.keyword === "additionalProperties" ? ` "${(e.params as { additionalProperty: string }).additionalProperty}"` : "";
      return `${field}: ${e.message ?? "is invalid"}${extra}`;
    });
  }
  const c = raw as CustomerConfig;
  const errors: string[] = [];
  if (folderId && c.id !== folderId) errors.push(`/id: must equal the folder name "${folderId}"`);
  const userIds = new Set<string>();
  c.users.forEach((u, i) => {
    if (userIds.has(u.id)) errors.push(`/users/${i}/id: duplicate user id "${u.id}"`);
    userIds.add(u.id);
    const role = c.roles[u.role];
    if (!role) errors.push(`/users/${i}/role: no role "${u.role}" under /roles`);
    else if (u.landing && !role.screens.includes(u.landing)) errors.push(`/users/${i}/landing: "${u.landing}" is not in /roles/${u.role}/screens`);
  });
  for (const [id, role] of Object.entries(c.roles)) {
    if (!role.screens.includes(role.landing)) errors.push(`/roles/${id}/landing: "${role.landing}" is not in /roles/${id}/screens`);
  }
  const codes = c.currencies.display.map((d) => d.code);
  if (!codes.includes(c.currencies.base)) errors.push(`/currencies/base: "${c.currencies.base}" is not listed in /currencies/display`);
  try {
    new Intl.NumberFormat(c.locale.numberLocale);
    new Intl.DateTimeFormat(c.locale.dateLocale);
  } catch {
    errors.push(`/locale: numberLocale or dateLocale is not a valid locale tag`);
  }
  return errors;
}

/**
 * Base words: every customers/_base/words*.<language>.json, merged in name order. Files may add keys under the
 * same sections, but a word (leaf key) defined in two files stops start-up and names the key and both files.
 */
export function loadBaseWords(root: string, language: string): Words {
  const dir = path.join(root, "customers", "_base");
  const pattern = new RegExp(`^words(\\.[a-z0-9-]+)?\\.${language}\\.json$`);
  const files = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => pattern.test(f)).sort();
  if (!files.length) throw new ConfigError(`No words for language "${language}" in customers/_base (words*.${language}.json)`);
  const owner = new Map<string, string>();
  const merged: Words = {};
  const add = (target: Words, src: Words, prefix: string, file: string) => {
    for (const [k, v] of Object.entries(src)) {
      const key = prefix ? `${prefix}.${k}` : k;
      const existing = target[k];
      if (typeof v === "object" && v !== null && !Array.isArray(v)) {
        if (typeof existing === "string") throw new ConfigError(`Duplicate word key "${key}" in ${file} and ${owner.get(key)}`);
        if (existing === undefined) target[k] = {};
        owner.set(key, owner.get(key) ?? file);
        add(target[k] as Words, v, key, file);
      } else if (typeof v === "string") {
        if (existing !== undefined) throw new ConfigError(`Duplicate word key "${key}" in ${file} and ${owner.get(key)}`);
        target[k] = v;
        owner.set(key, file);
      } else throw new ConfigError(`Word "${key}" in ${file} must be text or a group of words`);
    }
  };
  for (const f of files) {
    const w = readJson(path.join(dir, f), `Words file customers/_base/${f}`);
    if (typeof w !== "object" || w === null || Array.isArray(w)) throw new ConfigError(`Words file customers/_base/${f} must be a JSON object`);
    add(merged, w as Words, "", f);
  }
  return merged;
}

export function loadConfig(root: string, customerId: string, env: { DATA_DIR?: string } = {}): LoadedConfig {
  if (!ID.test(customerId)) throw new ConfigError(`CUSTOMER must be a folder name of lower-case letters, digits and dashes`);
  const dir = path.join(root, "customers", customerId);
  const file = path.join(dir, "config.json");
  const raw = readJson(file, `Customer config for "${customerId}"`);
  const errors = validateConfig(root, raw, customerId);
  if (errors.length) throw new ConfigError(`Invalid customer config ${path.relative(root, file)}:\n  - ${errors.join("\n  - ")}`);
  const config = raw as CustomerConfig;

  const words = mergeWords(loadBaseWords(root, config.locale.language), config.words);

  const warnings: string[] = [];
  const primary = primaryColor(config);
  if (primary.fellBack) warnings.push(`brand.primary ${config.brand.primary} is under 4.5:1 on white; using stone-900 instead.`);

  const dataDir = path.resolve(root, env.DATA_DIR && env.DATA_DIR.trim() ? env.DATA_DIR : config.data.path);
  const answersRaw = config.answers.path.replace("{dataDir}", dataDir);
  const answersPath = path.resolve(root, answersRaw);
  if (env.DATA_DIR && !config.answers.path.includes("{dataDir}") && answersPath.startsWith(path.resolve(root, ".local"))) {
    warnings.push(`DATA_DIR is set but answers.path is the local fixtures file. Set answers.path (for example "{dataDir}/../answers-${config.id}.json") so real answers are kept apart.`);
  }

  return {
    config: { ...config, brand: { ...config.brand, primary: primary.color }, words },
    dataDir,
    answersPath,
    warnings,
  };
}

/** Customer id from CUSTOMER, else customers/default.json. */
export function customerIdFrom(root: string, env: { CUSTOMER?: string }): string {
  if (env.CUSTOMER && env.CUSTOMER.trim()) return env.CUSTOMER.trim();
  const d = readJson(path.join(root, "customers", "default.json"), "customers/default.json") as { customer?: string };
  if (!d.customer) throw new ConfigError(`customers/default.json needs a "customer" field`);
  return d.customer;
}

/** The part of the config the browser gets: no file paths. */
export function publicConfig(config: CustomerConfig): Omit<CustomerConfig, "data" | "answers"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { data, answers, ...rest } = config;
  return rest;
}
