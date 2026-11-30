// Who sees what. Per role and field: show, mask (shown after an explicit reveal), or hide.
// Config: roles.<id>.fields. The server applies this before sending data (redactForRole), so a role never
// receives what it may not see: masked fields arrive as a masked string listed in `_masked`, hidden fields
// are absent. Masking is idempotent, so showField on an already masked value is harmless.
import type { CustomerConfig, FieldAccess, PersonalField } from "./config.ts";
import type { DataFileKey } from "./types.ts";

export function fieldAccess(config: Pick<CustomerConfig, "roles">, roleId: string, field: PersonalField): FieldAccess {
  return config.roles[roleId]?.fields[field] ?? "hide";
}

/** Masked form of a value: keeps enough to recognise it, never enough to use it. */
export function maskValue(field: PersonalField, value: string | null | undefined): string {
  if (!value) return "";
  switch (field) {
    case "iban": {
      const v = value.replace(/\s+/g, "");
      return `${v.slice(0, 2)}•• •••• •••• ${v.slice(-4)}`;
    }
    case "email": {
      const at = value.indexOf("@");
      return at > 0 ? `${value[0]}•••${value.slice(at)}` : "•••";
    }
    case "vatId":
      return `${value.slice(0, 2)}•••${value.slice(-2)}`;
    default:
      return value
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => `${w[0]}.`)
        .join(" ");
  }
}

export interface Shown {
  access: FieldAccess;
  /** What to render now. Empty for hidden fields. */
  text: string;
  /** True when the user may ask the server to reveal the full value. */
  canReveal: boolean;
}

/**
 * What a role sees for one field. `revealed` is the full value the server returned from a reveal request
 * (useActions().reveal); without it a masked field shows its masked form.
 */
export function showField(config: Pick<CustomerConfig, "roles">, roleId: string, field: PersonalField, value: string | null | undefined, revealed?: string | boolean): Shown {
  const access = fieldAccess(config, roleId, field);
  if (access === "hide") return { access, text: "", canReveal: false };
  if (access === "show") return { access, text: value ?? "", canReveal: false };
  if (typeof revealed === "string") return { access, text: revealed, canReveal: false };
  if (revealed === true) return { access, text: value ?? "", canReveal: false };
  return { access, text: maskValue(field, value), canReveal: true };
}

/** Data fields that carry personal or partner data, per endpoint, and the config field that rules them. */
export const PERSONAL_FIELDS: Partial<Record<DataFileKey, Record<string, PersonalField>>> = {
  partners: { name: "partnerName", contact_person: "contactPerson", email: "email", iban: "iban", vat_id: "vatId" },
  bankTransactions: { counterparty_name: "counterpartyName", counterparty_iban: "iban" },
  invoices: { partner_name: "partnerName" },
};

/** Redact one endpoint's records for a role. Same shape: masked strings flagged in `_masked`, hidden fields removed. */
export function redactForRole<T>(config: Pick<CustomerConfig, "roles">, roleId: string, key: DataFileKey, value: T): T {
  const fields = PERSONAL_FIELDS[key];
  if (!fields || !Array.isArray(value)) return value;
  return value.map((rec: Record<string, unknown>) => {
    const out: Record<string, unknown> = { ...rec };
    const masked: string[] = [];
    for (const [dataField, field] of Object.entries(fields)) {
      if (!(dataField in out)) continue;
      const access = fieldAccess(config, roleId, field);
      if (access === "hide") delete out[dataField];
      else if (access === "mask") {
        out[dataField] = maskValue(field, out[dataField] as string);
        masked.push(dataField);
      }
    }
    if (masked.length) out._masked = masked;
    return out;
  }) as T;
}

/**
 * For a role that may not see partner names: the engine writes them into free text too (question titles, references),
 * so every string of the response has each known name replaced by the partner's id. Longest names first, any case.
 */
export function dropPartnerNames<T>(config: Pick<CustomerConfig, "roles">, roleId: string, partners: { id: string; name?: string | null }[], value: T): T {
  if (fieldAccess(config, roleId, "partnerName") === "show") return value;
  const ids = new Map<string, string>();
  for (const p of partners) if (p.name && p.name.trim().length > 2) ids.set(p.name.trim().toLowerCase(), p.id);
  if (!ids.size) return value;
  const escaped = [...ids.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped.join("|")})(?![\\p{L}\\p{N}])`, "giu");
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(re, (m) => ids.get(m.toLowerCase()) ?? m);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

/** Endpoint key for a record kind that can be revealed. */
export const REVEAL_KINDS = { partner: "partners", transaction: "bankTransactions" } as const satisfies Record<string, DataFileKey>;
