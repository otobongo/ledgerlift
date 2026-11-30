import { accountBalances, openItemPositions, overpaidBy, partnerPositions, paymentStatus } from "./positions";
import { arrivalSummary } from "./arrival";
import { MoneyBag, money } from "./money";
import { fixtures, testConfig } from "../../tests/fixtures";
import type { Invoice } from "./types";

const data = fixtures();
const config = testConfig();
const order = config.currencies.display.map((c) => c.code);
const inv = (id: string) => data.invoices.find((i) => i.id === id)!;

describe("payment status", () => {
  it("maps each engine status to a word", () => {
    const st = (status: string) => paymentStatus({ payment: { status, paid: { amount: "0", currency: "EUR" }, open: { amount: "0", currency: "EUR" } } } as Invoice);
    expect(st("paid").word).toBe("paid");
    expect(st("partially_paid").word).toBe("partiallyPaid");
    expect(st("overpaid").word).toBe("overpaid");
    expect(st("open_credit").word).toBe("openCredit");
    expect(st("open")).toEqual({ word: "open", overdueNotChecked: false });
  });

  it("shows overdue as open, flagged as not checked here", () => {
    const overdue = data.invoices.find((i) => i.payment.status === "overdue")!;
    expect(paymentStatus(overdue)).toEqual({ word: "open", overdueNotChecked: true });
  });

  it("reads an unknown status as open, never as paid", () => {
    expect(paymentStatus({ payment: { status: "something_new" } } as Invoice).word).toBe("open");
  });

  it("computes the overpaid amount in the invoice's currency, zero otherwise", () => {
    expect(overpaidBy(inv("RE-2026-00091"))).toEqual(money("10.00", "EUR"));
    expect(overpaidBy(inv("RE-2026-00874")).currency).toBe("USD");
    expect(overpaidBy(inv("RE-2026-00244")).minor).toBe(0n);
  });
});

describe("open item positions", () => {
  const pos = openItemPositions(data, order);

  it("shows the steps from open invoices to the balance per currency, and they add up", () => {
    const pos = openItemPositions(fixtures(), ["EUR", "USD"]);
    for (const g of [pos.receivables, pos.payables]) {
      expect(g.steps.map((s) => s.currency)).toEqual(g.totals.map((m) => m.currency));
      for (const s of g.steps) {
        expect(s.invoices.minor + s.credits.minor + s.overpaid.minor).toBe(s.balance.minor);
        expect(s.credits.minor <= 0n && s.overpaid.minor <= 0n).toBe(true);
      }
    }
    // The first step is the engine's own figure, the one the managing director sees.
    const engine = arrivalSummary(fixtures(), testConfig()).openTotals.receivables;
    for (const m of engine) expect(pos.receivables.steps.find((s) => s.currency === m.currency)?.invoices).toEqual(m);
    expect(openItemPositions({ ...fixtures(), invoices: [] }).receivables.steps).toEqual([]);
  });

  it("nets open invoices, open credit notes and overpayments to one balance per partner and currency", () => {
    for (const p of [...pos.receivables.partners, ...pos.payables.partners]) {
      const sum = p.items.reduce((s, i) => s + i.amount.minor, 0n);
      expect(p.balance.minor).toBe(sum);
      expect(p.invoicesOpen.minor + p.creditsOpen.minor + p.overpaid.minor).toBe(sum);
      expect(p.items.every((i) => i.amount.currency === p.currency)).toBe(true);
      expect(p.creditsOpen.minor <= 0n && p.overpaid.minor <= 0n).toBe(true);
    }
  });

  it("lists a credit note and an overpayment as items that take off the balance", () => {
    const credit = pos.receivables.partners.flatMap((p) => p.items).find((i) => i.invoiceId === "RE-2026-01652")!;
    expect(credit).toMatchObject({ kind: "creditNote", status: "openCredit" });
    expect(credit.amount).toEqual(money("-22497.21", "EUR"));
    const over = pos.receivables.partners.flatMap((p) => p.items).find((i) => i.invoiceId === "RE-2026-00091")!;
    expect(over).toMatchObject({ kind: "overpayment", status: "overpaid" });
    expect(over.amount).toEqual(money("-10.00", "EUR"));
  });

  it("leaves paid invoices out and keeps EUR and USD apart", () => {
    const ids = [...pos.receivables.partners, ...pos.payables.partners].flatMap((p) => p.items.map((i) => i.invoiceId));
    for (const i of data.invoices.filter((x) => x.payment.status === "paid")) expect(ids).not.toContain(i.id);
    const usd = pos.receivables.totals.find((m) => m.currency === "USD");
    expect(usd).toBeDefined();
    const byHand = new MoneyBag();
    for (const p of pos.receivables.partners) byHand.add(p.balance);
    expect(pos.receivables.totals).toEqual(byHand.list(order));
  });

  it("open invoices match the arrival screen's open totals", () => {
    const a = arrivalSummary(data, config);
    const invoices = new MoneyBag();
    for (const p of pos.receivables.partners) invoices.add(p.invoicesOpen);
    expect(invoices.list(order).filter((m) => m.minor !== 0n)).toEqual(a.openTotals.receivables);
  });

  it("finds one partner's positions, and none for an unknown partner", () => {
    expect(partnerPositions(pos, "K00068").some((p) => p.items.some((i) => i.kind === "creditNote"))).toBe(true);
    expect(partnerPositions(pos, "NOPE")).toEqual([]);
  });

  it("is empty when there are no invoices", () => {
    const empty = openItemPositions({ ...data, invoices: [] }, order);
    expect(empty.receivables).toMatchObject({ partners: [], totals: [], itemCount: 0 });
  });
});

describe("account balances", () => {
  const b = accountBalances(data);

  it("sums debit and credit per account from every posting line", () => {
    const r = b.groups.flatMap((g) => g.rows).find((x) => x.account === "1200")!;
    let debit = 0n;
    for (const i of data.invoices) for (const p of i.postings) if (p.account === "1200") debit += money(p.debit, "EUR").minor;
    expect(r.debit.minor).toBe(debit);
    expect(r.balance.minor).toBe(r.debit.minor - r.credit.minor);
    expect(r.type).toBe("asset");
  });

  it("groups by account type in a fixed order with subtotals, and balances overall", () => {
    const types = b.groups.map((g) => g.type);
    expect(types.indexOf("asset")).toBeLessThan(types.indexOf("revenue"));
    for (const g of b.groups) expect(g.debit.minor).toBe(g.rows.reduce((s, r) => s + r.debit.minor, 0n));
    const a = arrivalSummary(data, config);
    expect(b.debit).toEqual(a.balance.debits);
    expect(b.credit).toEqual(a.balance.credits);
    expect(b.balance.minor).toBe(a.balance.debits.minor - a.balance.credits.minor);
  });

  it("groups an account missing from the chart under unknown, without a name", () => {
    const d = fixtures();
    d.invoices[0]!.postings.push({ account: "9999", debit: "1.00", credit: "0.00" });
    const g = accountBalances(d).groups.find((x) => x.type === "unknown")!;
    expect(g.rows[0]).toMatchObject({ account: "9999", name: null });
  });
});
