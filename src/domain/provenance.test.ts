import { toDecimalString } from "./money";
import { parseTraceRef, trace, traceRefString } from "./provenance";
import { fixtures, testConfig } from "../../tests/fixtures";

const data = fixtures();
const config = testConfig();

describe("trace refs", () => {
  it("parses the URL form and rejects anything else", () => {
    expect(parseTraceRef("invoice:RE-2026-00874")).toEqual({ kind: "invoice", id: "RE-2026-00874" });
    expect(parseTraceRef("total:open-receivables:EUR")).toEqual({ kind: "total", id: "open-receivables:EUR" });
    for (const bad of [null, "", "invoice:", "file:../../etc/passwd", "invoice:../x/y", "<script>", "nope:1"]) expect(parseTraceRef(bad)).toBeNull();
    expect(traceRefString({ kind: "decision", id: "D0001" })).toBe("decision:D0001");
  });
});

describe("an invoice traced to its source", () => {
  it("has source, versions, balanced postings with VAT lines, VAT rate and month, and who decided", () => {
    const t = trace(data, config, { kind: "invoice", id: "ER-L00102-01511" });
    expect(t.kind).toBe("invoice");
    if (t.kind !== "invoice") return;
    expect(t.source).toEqual({ file: "invoices.csv", row: 677, load: "load-01" });
    expect(t.versions).toHaveLength(1);
    expect(t.versions[0]).toMatchObject({ booked: true, latest: true });
    expect(t.postingTotals.balanced).toBe(true);
    expect(t.postings.filter((p) => p.isVat).map((p) => p.account)).toEqual(["1406"]);
    expect(t.vat).toMatchObject({ ratePercent: 19, month: "2026-09" });
    expect(toDecimalString(t.vat.amount)).toBe("3888.56");
    expect(t.classification).toMatchObject({ decidedBy: "rule", confidence: { value: 1, band: "verySure", belowReviewLine: false } });
    expect(t.decisions).toEqual(["D0001"]);
  });

  it("marks the booked version when it is not the latest", () => {
    const inv = data.invoices.find((i) => i.history.length > 1 && !(i.history.at(-1)!.row === i.source.row && i.history.at(-1)!.load === i.source.load));
    expect(inv).toBeDefined();
    const t = trace(data, config, { kind: "invoice", id: inv!.id });
    if (t.kind !== "invoice") throw new Error("expected invoice");
    expect(t.bookedIsLatest).toBe(false);
    expect(t.versions.filter((v) => v.booked)).toHaveLength(1);
  });

  it("carries the exchange rate for a foreign-currency invoice, and the bank match", () => {
    const usd = data.invoices.find((i) => i.fx)!;
    const t = trace(data, config, { kind: "invoice", id: usd.id });
    if (t.kind !== "invoice") throw new Error("expected invoice");
    expect(t.fx?.rate_usd_per_eur).toBe(usd.fx!.rate_usd_per_eur);
    expect(t.original.gross.currency).toBe("USD");
    expect(t.booked.gross.currency).toBe("EUR");
    const paid = data.bankTransactions.find((x) => x.match?.decided_by === "fuzzy_reference" && x.match.invoices.length)!;
    const t2 = trace(data, config, { kind: "invoice", id: paid.match!.invoices[0]! });
    if (t2.kind !== "invoice") throw new Error("expected invoice");
    expect(t2.bankMatches.find((b) => b.transactionId === paid.id)).toMatchObject({ decidedBy: "fuzzy_reference" });
  });

  it("a missing record traces to 'missing', never throws", () => {
    expect(trace(data, config, { kind: "invoice", id: "RE-0000-00000" })).toEqual({ kind: "missing", ref: "invoice:RE-0000-00000" });
  });
});

describe("a total traced to what it is made of", () => {
  it("open receivables in EUR: the records sum to the figure; credit notes and USD are left out", () => {
    const t = trace(data, config, { kind: "total", id: "open-receivables:EUR" });
    if (t.kind !== "total") throw new Error("expected total");
    const value = (t.value as { minor: bigint; currency: string }[])[0]!;
    expect(toDecimalString(value as never)).toBe(data.summary.open_items_eur_only.receivables);
    expect(t.madeOf.reduce((s, m) => s + (m.amount?.minor ?? 0n), 0n)).toBe(value.minor);
    expect(t.leavesOut.map((l) => l.what).sort()).toEqual(["openCreditNotes", "otherCurrencies"]);
  });

  it("duplicates removed: counted by the engine, not listed", () => {
    const t = trace(data, config, { kind: "total", id: "duplicates-removed" });
    expect(t).toMatchObject({ kind: "total", notListed: true, madeOf: [], value: data.summary.counts.duplicate_rows_removed });
  });

  it("balance, unreviewed model bookings, approximate matches and unmatched bank lines list their records", () => {
    const bal = trace(data, config, { kind: "total", id: "balance" });
    if (bal.kind !== "total") throw new Error("expected total");
    expect(toDecimalString((bal.value as never[])[0]!)).toBe(data.summary.balance_check.debits_eur);
    const um = trace(data, config, { kind: "total", id: "unreviewed-model" });
    expect(um.kind === "total" && um.madeOf.length).toBe(data.invoices.filter((i) => i.classification.decided_by === "model" && i.classification.confidence >= 0.8).length);
    const un = trace(data, config, { kind: "total", id: "bank-unmatched" });
    expect(un.kind === "total" && un.value).toBe(data.bankTransactions.filter((x) => !x.match).length);
  });

  it("kind totals equal the engine's totals by currency", () => {
    const t = trace(data, config, { kind: "total", id: "kind:salesInvoice:USD" });
    if (t.kind !== "total") throw new Error("expected total");
    expect(toDecimalString((t.value as never[])[0]!)).toBe(data.summary.totals_by_currency_original["receivable:invoice:USD"]);
  });
});

describe("other records", () => {
  it("traces transactions, partners, decisions, loads and accounts", () => {
    expect(trace(data, config, { kind: "transaction", id: "TX001358" })).toMatchObject({ kind: "transaction", match: null, decisions: ["D0114"] });
    expect(trace(data, config, { kind: "partner", id: "K00043" })).toMatchObject({ kind: "partner", decisions: ["D0167"] });
    expect(trace(data, config, { kind: "decision", id: "D0001" })).toMatchObject({ kind: "decision", invoices: ["ER-L00102-01511"], sourceRows: [{ file: "invoices.csv", row: 677 }] });
    expect(trace(data, config, { kind: "load", id: "load-03" })).toMatchObject({ kind: "load", row: { state: "failed", retriedBy: "load-04" } });
    const acc = trace(data, config, { kind: "account", id: "1406" });
    expect(acc.kind === "account" && acc.lines).toBeGreaterThan(0);
  });
});

describe("a question's partner", () => {
  it("resolves the partner through the linked invoice when the question names none", () => {
    const t = trace(data, config, { kind: "decision", id: "D0041" });
    if (t.kind !== "decision") throw new Error("expected decision");
    const inv = data.invoices.find((i) => i.id === t.invoices[0])!;
    expect(t.partners).toEqual([inv.partner_id]);
    expect(t.partnerVia).toEqual({ [inv.partner_id]: inv.id });
  });

  it("keeps partners the question names itself, and none for a bank-only question", () => {
    const named = trace(data, config, { kind: "decision", id: "D0165" });
    if (named.kind !== "decision") throw new Error("expected decision");
    expect(named.partners.length).toBe(2);
    expect(named.partnerVia).toEqual({});
    const bank = trace(data, config, { kind: "decision", id: "D0114" });
    if (bank.kind !== "decision") throw new Error("expected decision");
    expect(bank.partners).toEqual([]);
  });
});

describe("a record kind in every currency", () => {
  it("lists all invoices of the kind, each currency kept as its own total", () => {
    const all = trace(data, config, { kind: "total", id: "kind:salesInvoice" });
    const eur = trace(data, config, { kind: "total", id: "kind:salesInvoice:EUR" });
    const usd = trace(data, config, { kind: "total", id: "kind:salesInvoice:USD" });
    if (all?.kind !== "total" || eur?.kind !== "total" || usd?.kind !== "total") throw new Error("expected totals");
    expect(all.madeOf.length).toBe(eur.madeOf.length + usd.madeOf.length);
    expect(usd.madeOf.length).toBeGreaterThan(0);
    expect(Array.isArray(all.value) && all.value.map((m) => m.currency).sort()).toEqual(["EUR", "USD"]);
  });
});
