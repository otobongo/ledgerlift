import { arrivalSummary } from "./arrival";
import { money, toDecimalString } from "./money";
import { fixtures, testConfig } from "../../tests/fixtures";

describe("arrival summary on the fixtures", () => {
  const data = fixtures();
  const a = arrivalSummary(data, testConfig());

  it("counts every record once by kind", () => {
    const byKind = Object.fromEntries(a.kinds.map((k) => [k.kind, k.loaded]));
    expect(byKind.salesInvoice! + byKind.supplierInvoice! + byKind.creditNote!).toBe(data.summary.counts.invoices_loaded);
    expect(byKind.bankTransaction).toBe(data.summary.counts.bank_transactions_loaded);
    expect(byKind.customer! + byKind.supplier!).toBe(data.summary.counts.partners_loaded);
    expect(a.kinds.find((k) => k.kind === "customer")!.hasAmount).toBe(false);
  });

  it("totals by direction, type and currency match the engine's totals", () => {
    const ours = Object.fromEntries(Object.entries(a.totalsByKey).map(([k, m]) => [k, toDecimalString(m)]));
    expect(ours).toEqual(data.summary.totals_by_currency_original);
  });

  it("keeps EUR and USD apart", () => {
    const sales = a.kinds.find((k) => k.kind === "salesInvoice")!;
    expect(sales.amounts.map((m) => m.currency)).toEqual(["EUR", "USD"]);
  });

  it("recounts the balance and agrees with the engine", () => {
    expect(a.balance.balanced).toBe(true);
    expect(a.balance.matchesEngine).toBe(true);
    expect(toDecimalString(a.balance.debits)).toBe(data.summary.balance_check.debits_eur);
  });

  it("tells the failed-load story: failed, booked nothing, redone by a load that finished", () => {
    expect(a.failedLoad).not.toBeNull();
    expect(a.failedLoad!.load.status).toBe("failed");
    expect(a.failedLoad!.retry?.retry_of).toBe(a.failedLoad!.load.id);
    expect(a.failedLoad!.retryFinished).toBe(true);
    expect(a.failedLoad!.bookedNothing).toBe(true);
    const failedRow = a.loads.find((l) => l.state === "failed")!;
    expect(failedRow.retriedBy).toBe(a.failedLoad!.retry!.id);
    expect(failedRow.recordsBooked).toBe(0);
    expect(a.anyLoadRunning).toBe(false);
  });

  it("rows: read, removed, kept as versions", () => {
    expect(a.rows.duplicatesRemoved).toBe(data.summary.counts.duplicate_rows_removed);
    expect(a.rows.keptAsVersions).toBe(data.invoices.filter((i) => i.history.length > 1).length);
    expect(a.rows.correctedInLaterExport).toBe(data.summary.counts.invoices_corrected_in_later_export);
  });

  it("bank matched and unmatched add up to the engine's counts", () => {
    expect(a.bank.matched).toBe(data.summary.counts.bank_transactions_matched);
    expect(a.bank.matched + a.bank.unmatched).toBe(a.bank.loaded);
    expect(a.bank.unmatchedIn.every((m) => m.minor >= 0n)).toBe(true);
    expect(a.bank.unmatchedOut.every((m) => m.minor < 0n)).toBe(true);
  });

  it("open receivables and payables in EUR equal the engine's open items, which leave out credit notes", () => {
    expect(toDecimalString(a.openTotals.receivables.find((m) => m.currency === "EUR")!)).toBe(data.summary.open_items_eur_only.receivables);
    expect(toDecimalString(a.openTotals.payables.find((m) => m.currency === "EUR")!)).toBe(data.summary.open_items_eur_only.payables);
    expect(a.openTotals.openCreditNotes.length).toBeGreaterThan(0);
  });

  it("open balances per partner sum to the open totals, per currency", () => {
    for (const cur of ["EUR", "USD"]) {
      const sum = a.openBalances.filter((r) => r.currency === cur).reduce((s, r) => s + r.openAmount.minor, 0n);
      const recv = a.openTotals.receivables.find((m) => m.currency === cur)?.minor ?? 0n;
      const pay = a.openTotals.payables.find((m) => m.currency === cur)?.minor ?? 0n;
      expect(sum).toBe(recv + pay);
    }
    expect(a.openBalances.some((r) => r.openCreditNotes > 0)).toBe(true);
  });

  it("months covered come from invoice dates", () => {
    const months = data.invoices.map((i) => i.date.slice(0, 7)).sort();
    expect(a.months.first).toBe(months[0]);
    expect(a.months.last).toBe(months[months.length - 1]);
    expect(a.months.list.reduce((n, m) => n + m.invoices, 0)).toBe(data.invoices.length);
  });

  it("who decided and how sure", () => {
    const model = a.decidedBy.find((r) => r.area === "classification" && r.by === "model")!;
    const models = data.invoices.filter((i) => i.classification.decided_by === "model");
    expect(model.count).toBe(models.length);
    expect(model.belowReviewLine).toBe(models.filter((i) => i.classification.confidence < 0.8).length);
    expect(model.sentAsQuestions).toBe(models.filter((i) => i.classification.needs_review).length);
    expect(model.notSentForReview).toBe(model.atOrAbove);
    const approx = a.decidedBy.find((r) => r.area === "bankMatch" && r.by === "approximate")!;
    expect(approx.count).toBe(data.bankTransactions.filter((t) => t.match?.decided_by === "fuzzy_reference").length);
  });

  it("an empty data set gives zeros and no failed load, without throwing", () => {
    const empty = { ...fixtures(), invoices: [], bankTransactions: [], partners: [], decisions: [] };
    empty.summary = { ...empty.summary, loads: [], balance_check: { debits_eur: "0.00", credits_eur: "0.00", balanced: true } };
    const e = arrivalSummary(empty, testConfig());
    expect(e.failedLoad).toBeNull();
    expect(e.months.first).toBeNull();
    expect(e.balance).toMatchObject({ balanced: true, matchesEngine: true, debits: money("0", "EUR") });
  });
});

describe("amounts per currency and bank money in and out", () => {
  const a = arrivalSummary(fixtures(), testConfig());

  it("counts and sums each kind per currency, never mixing currencies", () => {
    const sales = a.kinds.find((k) => k.kind === "salesInvoice")!;
    expect(sales.byCurrency.reduce((n, c) => n + c.count, 0)).toBe(sales.loaded);
    expect(sales.byCurrency.map((c) => c.amount)).toEqual(sales.amounts);
    expect(a.kinds.find((k) => k.kind === "customer")!.byCurrency).toEqual([]);
  });

  it("splits bank movements into money in and money out, out as a positive amount", () => {
    const d = fixtures();
    for (const c of a.bank.moneyOut) expect(c.amount.minor > 0n).toBe(true);
    const n = a.bank.moneyIn.reduce((s, c) => s + c.count, 0) + a.bank.moneyOut.reduce((s, c) => s + c.count, 0);
    expect(n).toBe(d.bankTransactions.filter((t) => !t.amount.amount.match(/^-?0+(\.0+)?$/)).length);
    for (const net of a.bank.byCurrency) {
      const inn = a.bank.moneyIn.find((c) => c.currency === net.currency)?.amount.minor ?? 0n;
      const out = a.bank.moneyOut.find((c) => c.currency === net.currency)?.amount.minor ?? 0n;
      expect(inn - out).toBe(net.minor);
    }
  });
});
