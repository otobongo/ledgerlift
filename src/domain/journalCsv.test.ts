import { arrivalSummary } from "./arrival";
import { csvCell, journalCsv, journalRows } from "./journalCsv";
import { money } from "./money";
import { fixtures, testConfig } from "../../tests/fixtures";

const data = fixtures();
const config = testConfig();

describe("CSV journal export", () => {
  it("has one row per posting line, numbered from 1", () => {
    const rows = journalRows(data, config);
    expect(rows).toHaveLength(data.invoices.reduce((n, i) => n + i.postings.length, 0));
    expect(rows.map((r) => r[0])).toEqual(rows.map((_, i) => i + 1));
  });

  it("debits and credits add up to the balance check", () => {
    const rows = journalRows(data, config);
    const debit = rows.reduce((s, r) => s + money(String(r[7]), "EUR").minor, 0n);
    const credit = rows.reduce((s, r) => s + money(String(r[8]), "EUR").minor, 0n);
    const a = arrivalSummary(data, config);
    expect(debit).toBe(a.balance.debits.minor);
    expect(credit).toBe(a.balance.credits.minor);
  });

  it("uses config words for the header and carries partner ids, not names", () => {
    const csv = journalCsv(data, config, config.words);
    const [header, first] = csv.split("\r\n");
    expect(header).toContain('"Account name"');
    for (const p of data.partners) expect(csv).not.toContain(p.name);
    expect(first).toMatch(/^1,/);
  });

  it("neutralises spreadsheet formulas in text, never in amounts", () => {
    expect(csvCell("=HYPERLINK(1)", true)).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell('say "hi"', true)).toBe('"say ""hi"""');
    expect(csvCell("-22497.21", false)).toBe("-22497.21");
  });
});
