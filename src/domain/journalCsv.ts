// CSV journal export for the tax advisor: one row per posting line, numbered as export line numbers.
// Partner ids only (no names), so the file carries no personal data.
import type { CustomerConfig, Words } from "./config.ts";
import { word } from "./config.ts";
import { indexData, monthOf } from "./indexes.ts";
import type { EngineData } from "./types.ts";

const COLUMNS = ["line", "record", "date", "month", "partner", "account", "accountName", "debit", "credit", "currency", "vatRate", "vatLine", "sourceFile", "sourceRow", "load"] as const;

/** Quote a text cell; neutralise spreadsheet formulas in text (never in amounts). */
export function csvCell(value: string | number, isText: boolean): string {
  let s = String(value);
  if (isText && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n;]/.test(s) || isText ? `"${s.replace(/"/g, '""')}"` : s;
}

export function journalRows(data: EngineData, config: Pick<CustomerConfig, "rules">): (string | number)[][] {
  const idx = indexData(data);
  const base = data.summary.customer.base_currency;
  const rows: (string | number)[][] = [];
  let line = 0;
  const invoices = [...data.invoices].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const i of invoices)
    for (const p of i.postings) {
      line++;
      rows.push([line, i.id, i.date, monthOf(i.date), i.partner_id, p.account, idx.account.get(p.account)?.name ?? "", p.debit, p.credit, base, i.original.vat_rate_percent, config.rules.vatAccounts.includes(p.account) ? "1" : "0", i.source.file, i.source.row, i.source.load]);
    }
  return rows;
}

export function journalCsv(data: EngineData, config: Pick<CustomerConfig, "rules">, words: Words): string {
  const header = COLUMNS.map((c) => csvCell(word(words, `journal.${c}`), true)).join(",");
  const textCols = new Set([1, 2, 3, 4, 5, 6, 9, 11, 12, 14]);
  const body = journalRows(data, config).map((r) => r.map((v, i) => csvCell(v, textCols.has(i))).join(","));
  return [header, ...body].join("\r\n") + "\r\n";
}
