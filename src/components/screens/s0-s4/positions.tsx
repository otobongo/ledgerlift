// Positions shown per role: open items per customer and supplier (S1, S4 partner, S8), account balances from the
// postings (S8, S1 collapsible; the managing director sees totals by type only), payment status chips.
import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfig, useCurrentUser, useEngineData, useFormat, useWords } from "@/app/data";
import type { CustomerConfig } from "@/domain/config";
import { MoneyBag, type Money } from "@/domain/money";
import { accountBalances, openItemPositions, partnerPositions, paymentStatus, type OpenItem, type PartnerPosition, type PaymentWord, type PositionGroup } from "@/domain/positions";
import type { Invoice } from "@/domain/types";
import { showField } from "@/domain/visibility";
import { Disclosure } from "./arrived-sections";
import { Fig } from "./shared";
import { cn } from "@/lib/utils";

const NUM = "text-right tabular-nums";

// --- Payment status ---

export function PaymentChip({ word }: { word: PaymentWord }) {
  const t = useWords();
  return <span className="status-chip">{t(`pos.status.${word}`)}</span>;
}

/** The engine's payment status of one invoice, with the overdue caveat in words when it applies. */
export function InvoicePaymentStatus({ invoice }: { invoice: Invoice }) {
  const t = useWords();
  const st = paymentStatus(invoice);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <PaymentChip word={st.word} />
      {st.overdueNotChecked && <span className="max-w-[60ch] text-sm text-muted-foreground">{t("pos.overdueNote")}</span>}
    </span>
  );
}

// --- Sorting ---

export type SortDir = "ascending" | "descending";

export function useSort<K extends string>(initial: { key: K; dir: SortDir }) {
  const [sort, setSort] = useState(initial);
  const toggle = (key: K) => setSort((s) => (s.key === key ? { key, dir: s.dir === "ascending" ? "descending" : "ascending" } : { key, dir: "descending" }));
  return { sort, toggle };
}

/** A header cell that sorts its column: a button inside the th, aria-sort on the th. */
export function SortHead<K extends string>({ k, sort, toggle, children, className }: { k: K; sort: { key: K; dir: SortDir }; toggle: (k: K) => void; children: ReactNode; className?: string }) {
  const t = useWords();
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "ascending" ? ArrowUp : ArrowDown;
  return (
    <TableHead aria-sort={active ? sort.dir : "none"} className={className}>
      <button type="button" className="sort-head" onClick={() => toggle(k)} aria-label={t("pos.sortBy", { column: typeof children === "string" ? children : k })}>
        {children}
        <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      </button>
    </TableHead>
  );
}

function cmpMinor(a: Money, b: Money): number {
  return a.minor === b.minor ? 0 : a.minor < b.minor ? -1 : 1;
}

// --- Open items ---

function useCurrencyOrder(): string[] {
  const config = useConfig();
  return config.currencies.display.map((c) => c.code);
}

export function usePositions() {
  const data = useEngineData();
  const order = useCurrencyOrder();
  return useMemo(() => (data ? openItemPositions(data, order) : null), [data, order]);
}

function usePartnerLabel(): (p: Pick<PartnerPosition, "partnerId" | "partnerName">, collides: boolean) => string {
  const t = useWords();
  const config = useConfig() as unknown as CustomerConfig;
  const user = useCurrentUser();
  return (p, collides) => {
    if (p.partnerName === null) return p.partnerId;
    const s = showField(config, user?.roleId ?? "", "partnerName", p.partnerName);
    const name = s.access === "hide" ? t("fields.hidden") : s.text;
    return collides ? `${name}, ${p.partnerId}` : name;
  };
}

type PartnerSortKey = "partner" | "balance";

/** One direction's open items: one row per partner and currency, a subtotal per currency, the largest first. */
function PositionTable({ group, top }: { group: PositionGroup; top: number }) {
  const t = useWords();
  const f = useFormat();
  const label = usePartnerLabel();
  const order = useCurrencyOrder();
  const { sort, toggle } = useSort<PartnerSortKey>({ key: "balance", dir: "descending" });
  const [all, setAll] = useState(false);
  const names = new Map<string, Set<string>>();
  for (const p of group.partners) names.set(p.partnerName ?? p.partnerId, (names.get(p.partnerName ?? p.partnerId) ?? new Set()).add(p.partnerId));
  const collides = (p: PartnerPosition) => (names.get(p.partnerName ?? p.partnerId)?.size ?? 0) > 1;

  if (!group.partners.length) return <p className="text-sm text-muted-foreground">{t("pos.nothing")}</p>;
  const currencies = new MoneyBag();
  for (const p of group.partners) currencies.add(p.balance);
  const sorted = (list: PartnerPosition[]) =>
    [...list].sort((a, b) => {
      const c = sort.key === "balance" ? cmpMinor(a.balance, b.balance) : label(a, collides(a)).localeCompare(label(b, collides(b)));
      return sort.dir === "ascending" ? c : -c;
    });
  return (
    <div className="flex flex-col gap-2">
      <Table className="stack-table" data-dense="">
        <TableHeader>
          <TableRow>
            <SortHead k="partner" sort={sort} toggle={toggle}>
              {t("pos.col.partner")}
            </SortHead>
            <TableHead className={NUM}>{t("pos.col.invoices")}</TableHead>
            <TableHead className={NUM}>{t("pos.col.credits")}</TableHead>
            <SortHead k="balance" sort={sort} toggle={toggle} className={NUM}>
              {t("pos.col.balance")}
            </SortHead>
          </TableRow>
        </TableHeader>
        {currencies.currencies(order).map((cur) => {
          const rows = sorted(group.partners.filter((p) => p.currency === cur));
          const shown = all ? rows : rows.slice(0, top);
          const sub = currencies.get(cur);
          return (
            <TableBody key={cur}>
              <TableRow className="row-group">
                <TableCell colSpan={4} className="text-[13px] font-medium text-muted-foreground">
                  {cur}
                </TableCell>
              </TableRow>
              {shown.map((p) => {
                const name = label(p, collides(p));
                return (
                  <TableRow key={`${p.partnerId}:${cur}`}>
                    <TableCell data-label={t("pos.col.partner")} className="max-w-[32ch] truncate" title={name}>
                      <Fig trace={`partner:${p.partnerId}`} label={t("s1.label.partner", { name })}>
                        {name}
                      </Fig>
                    </TableCell>
                    <TableCell data-label={t("pos.col.invoices")} className={NUM}>
                      {p.invoicesOpen.minor === 0n ? "" : f.money(p.invoicesOpen, { code: false })}
                    </TableCell>
                    <TableCell data-label={t("pos.col.credits")} className={NUM}>
                      {p.creditsOpen.minor + p.overpaid.minor === 0n ? "" : f.money({ currency: cur, minor: p.creditsOpen.minor + p.overpaid.minor }, { code: false })}
                    </TableCell>
                    <TableCell data-label={t("pos.col.balance")} className={NUM}>
                      <Fig trace={`partner:${p.partnerId}`} label={t("pos.partnerBalance", { currency: cur })}>
                        {f.money(p.balance, { code: false })}
                      </Fig>
                    </TableCell>
                  </TableRow>
                );
              })}
              <TableRow className="row-subtotal">
                <TableCell colSpan={3}>
                  {t("pos.subtotal", { currency: cur })}
                </TableCell>
                <TableCell className={NUM}>{f.money(sub, { code: false })}</TableCell>
              </TableRow>
            </TableBody>
          );
        })}
      </Table>
      {!all && group.partners.length > top && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>{t("pos.showTop", { shown: f.count(top), count: f.count(group.partners.length) })}</span>
          <Button variant="outline" size="sm" onClick={() => setAll(true)}>
            {t("pos.showAll", { count: f.count(group.partners.length) })}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Net balance per currency for a group header. Plain text: each partner's balance opens its open items. */
function Totals({ list }: { list: Money[] }) {
  const t = useWords();
  const f = useFormat();
  if (!list.length) return <span>{t("pos.nothing")}</span>;
  return (
    <span className="inline-flex flex-wrap gap-x-3 tabular-nums">
      {list.map((m) => (
        <span key={m.currency}>{f.money(m)}</span>
      ))}
    </span>
  );
}

/**
 * S1 and S8: open items as two collapsible groups, receivables and payables, each header carrying the balance
 * per currency; inside, the partners with the largest balance first and a subtotal per currency.
 */
/** Open invoices, less credit notes, less overpayments: the engine's figure to the balance. Only where something comes off. */
function Steps({ group }: { group: PositionGroup }) {
  const t = useWords();
  const f = useFormat();
  const shown = group.steps.filter((s) => s.credits.minor !== 0n || s.overpaid.minor !== 0n);
  if (!shown.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-x-12 gap-y-4">
      {shown.map((s) => (
        <dl key={s.currency} aria-label={t("pos.steps.label", { currency: s.currency })} className="m-0 grid w-full max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
          {(
            [
              ["invoices", s.invoices],
              ["credits", s.credits],
              ["overpaid", s.overpaid],
              ["balance", s.balance],
            ] as const
          ).map(([k, m]) => (
            <div key={k} className={cn("col-span-2 grid grid-cols-subgrid", k === "balance" && "border-t pt-1 font-medium text-foreground")}>
              <dt>{t(`pos.steps.${k}`)}</dt>
              <dd className="text-right">{f.money(m)}</dd>
            </div>
          ))}
        </dl>
      ))}
    </div>
  );
}

export function OpenItemsSections({ defaultOpen, top = 10 }: { defaultOpen: boolean; top?: number }) {
  const t = useWords();
  const positions = usePositions();
  if (!positions) return null;
  const any = positions.receivables.itemCount + positions.payables.itemCount > 0;
  const overdue = [...positions.receivables.partners, ...positions.payables.partners].some((p) => p.items.some((i) => i.overdueNotChecked));
  return (
    <section aria-labelledby="pos-title" className="surface flex flex-col gap-4">
      <h2 id="pos-title" className="text-lg leading-[26px] font-semibold">
        {t("pos.title")}
      </h2>
      <p className="max-w-[72ch] text-sm text-muted-foreground">{t("pos.hint")}</p>
      {!any && <p className="text-sm">{t("pos.nothing")}</p>}
      {any &&
        (["receivable", "payable"] as const).map((dir) => {
          const g = dir === "receivable" ? positions.receivables : positions.payables;
          return (
            <Disclosure key={dir} id={`pos-${dir}`} title={t(`pos.${dir}`)} defaultOpen={defaultOpen} plain summary={<><Totals list={g.totals} /><Steps group={g} /></>}>
              <PositionTable group={g} top={top} />
            </Disclosure>
          );
        })}
      {overdue && <p className="max-w-[72ch] text-sm text-muted-foreground">{t("pos.overdueNote")}</p>}
    </section>
  );
}

type ItemSortKey = "date" | "due" | "amount";

/** S4 partner panel: the partner's open items with status, and the balance per currency. */
export function PartnerOpenItems({ partnerId }: { partnerId: string }) {
  const t = useWords();
  const f = useFormat();
  const positions = usePositions();
  const { sort, toggle } = useSort<ItemSortKey>({ key: "date", dir: "ascending" });
  if (!positions) return null;
  const list = partnerPositions(positions, partnerId);
  if (!list.length) return <p className="text-sm text-muted-foreground">{t("pos.nothing")}</p>;
  const cmp = (a: OpenItem, b: OpenItem) => {
    const c = sort.key === "amount" ? cmpMinor(a.amount, b.amount) : sort.key === "due" ? a.dueDate.localeCompare(b.dueDate) : a.date.localeCompare(b.date);
    return sort.dir === "ascending" ? c : -c;
  };
  const overdue = list.some((p) => p.items.some((i) => i.overdueNotChecked));
  return (
    <div className="flex flex-col gap-2">
      {list.map((p) => (
        <Table data-dense="" key={`${p.direction}:${p.currency}`}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("pos.col.document")}</TableHead>
              <TableHead>{t("pos.col.kind")}</TableHead>
              <SortHead k="date" sort={sort} toggle={toggle}>
                {t("pos.col.date")}
              </SortHead>
              <SortHead k="due" sort={sort} toggle={toggle}>
                {t("pos.col.due")}
              </SortHead>
              <TableHead>{t("pos.col.status")}</TableHead>
              <SortHead k="amount" sort={sort} toggle={toggle} className={NUM}>
                {`${t("pos.col.amount")} (${p.currency})`}
              </SortHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...p.items].sort(cmp).map((i) => (
              <TableRow key={`${i.invoiceId}:${i.kind}`}>
                <TableCell className="font-mono text-[13px]">
                  <Fig trace={`invoice:${i.invoiceId}`} label={t("s3.label.invoice", { id: i.invoiceId })}>
                    {i.invoiceId}
                  </Fig>
                </TableCell>
                <TableCell>{t(`pos.kind.${i.kind}`)}</TableCell>
                <TableCell>{f.date(i.date)}</TableCell>
                <TableCell>{f.date(i.dueDate)}</TableCell>
                <TableCell>
                  <PaymentChip word={i.status} />
                </TableCell>
                <TableCell className={NUM}>{f.money(i.amount, { code: false })}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="row-total">
              <TableCell colSpan={5}>
                {t("pos.partnerBalance", { currency: p.currency })}
              </TableCell>
              <TableCell className={NUM}>{f.money(p.balance, { code: false })}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      ))}
      {overdue && <p className="text-sm text-muted-foreground">{t("pos.overdueNote")}</p>}
    </div>
  );
}

// --- Account balances ---

/** Finance lead and advisor: per account debit, credit and balance, grouped by type with subtotals. Read-only. */
export function AccountBalancesTable() {
  const t = useWords();
  const f = useFormat();
  const data = useEngineData();
  const b = useMemo(() => (data ? accountBalances(data) : null), [data]);
  if (!b) return null;
  const cur = b.currency;
  const m = (x: Money) => f.money(x, { code: false });
  return (
    <div className="flex flex-col gap-2">
      <p className="max-w-[72ch] text-sm text-muted-foreground">{t("acc.hint")}</p>
      <Table className="stack-table" data-dense="">
        <TableHeader>
          <TableRow>
            <TableHead>{t("acc.col.account")}</TableHead>
            <TableHead>{t("acc.col.name")}</TableHead>
            <TableHead className={NUM}>{t("acc.col.debit", { currency: cur })}</TableHead>
            <TableHead className={NUM}>{t("acc.col.credit", { currency: cur })}</TableHead>
            <TableHead className={NUM}>{t("acc.col.balance", { currency: cur })}</TableHead>
          </TableRow>
        </TableHeader>
        {b.groups.map((g) => {
          const type = t(`acc.type.${["asset", "liability", "revenue", "expense"].includes(g.type) ? g.type : "unknown"}`);
          return (
            <TableBody key={g.type}>
              <TableRow className="row-group">
                <TableCell colSpan={5} className="text-[13px] font-medium text-muted-foreground">
                  {type}
                </TableCell>
              </TableRow>
              {g.rows.map((r) => (
                <TableRow key={r.account}>
                  <TableCell data-label={t("acc.col.account")} className="font-mono text-[13px]">
                    <Fig trace={`account:${r.account}`} label={t("s4.crumb.account", { id: r.account })}>
                      {r.account}
                    </Fig>
                  </TableCell>
                  <TableCell data-label={t("acc.col.name")} className="whitespace-normal">
                    {r.name ?? <span className="text-muted-foreground">{t("trace.notInData")}</span>}
                  </TableCell>
                  <TableCell data-label={t("acc.col.debit", { currency: cur })} className={NUM}>{m(r.debit)}</TableCell>
                  <TableCell data-label={t("acc.col.credit", { currency: cur })} className={NUM}>{m(r.credit)}</TableCell>
                  <TableCell data-label={t("acc.col.balance", { currency: cur })} className={NUM}>{m(r.balance)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="row-subtotal">
                <TableCell colSpan={2}>
                  {t("acc.subtotal", { type })}
                </TableCell>
                <TableCell className={NUM}>{m(g.debit)}</TableCell>
                <TableCell className={NUM}>{m(g.credit)}</TableCell>
                <TableCell className={NUM}>{m(g.balance)}</TableCell>
              </TableRow>
            </TableBody>
          );
        })}
        <TableFooter>
          <TableRow className="row-total">
            <TableCell colSpan={2}>
              {t("acc.total")}
            </TableCell>
            <TableCell className={NUM}>
              <Fig trace="total:balance" label={t("acc.total")}>
                {m(b.debit)}
              </Fig>
            </TableCell>
            <TableCell className={NUM}>{m(b.credit)}</TableCell>
            <TableCell className={NUM}>{m(b.balance)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}

/** S1 collapsible around the account balances (closed for the finance lead, open for the advisor). */
export function AccountBalancesSection({ defaultOpen }: { defaultOpen: boolean }) {
  const t = useWords();
  return (
    <Disclosure id="acc" title={t("acc.title")} defaultOpen={defaultOpen}>
      <AccountBalancesTable />
    </Disclosure>
  );
}

/** Managing director: only the totals per account type, no account list. */
export function AccountTypeTotals() {
  const t = useWords();
  const f = useFormat();
  const data = useEngineData();
  const b = useMemo(() => (data ? accountBalances(data) : null), [data]);
  if (!b) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">{t("acc.ownerHint", { currency: b.currency })}</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("acc.col.type")}</TableHead>
            <TableHead className={NUM}>{t("acc.col.balance", { currency: b.currency })}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {b.groups.map((g) => (
            <TableRow key={g.type}>
              <TableCell>{t(`acc.type.${["asset", "liability", "revenue", "expense"].includes(g.type) ? g.type : "unknown"}`)}</TableCell>
              <TableCell className={NUM}>{f.money(g.balance, { code: false })}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

