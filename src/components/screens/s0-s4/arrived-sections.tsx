// S1 What arrived: the sections under the status sentence.
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfig, useFormat, useWords } from "@/app/data";
import { hasWord, type CustomerConfig } from "@/domain/config";
import type { ArrivalSummary, DecidedByRow, KindRow, LoadRow } from "@/domain/arrival";
import { Fig, Notice, PlainMoney, SectionHeading, StateWord, fill } from "./shared";
import type { Money } from "@/domain/money";
import { FactRow, FactRows } from "@/components/screens/s5-s9/ui";

const NUM = "text-right tabular-nums";

/** A collapsible section. `plain` drops the section card, for a disclosure inside another section (no cards in cards). */
export function Disclosure({ title, summary, defaultOpen, children, id, plain }: { title: string; summary?: ReactNode; defaultOpen?: boolean; children: ReactNode; id: string; plain?: boolean }) {
  return (
    <Collapsible defaultOpen={defaultOpen} className={`${plain ? "border-t pt-4" : "surface"} group/disclosure flex flex-col gap-3`}>
      <CollapsibleTrigger id={id} className="-my-1 flex min-h-9 w-fit items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" aria-describedby={summary ? `${id}-summary` : undefined}>
        <ChevronRight aria-hidden className="size-4 shrink-0 transition-transform group-data-[state=open]/disclosure:rotate-90" strokeWidth={1.75} />
        <span className={plain ? "text-base font-semibold" : "text-lg leading-[26px] font-semibold"}>{title}</span>
      </CollapsibleTrigger>
      {summary && (
        <div id={`${id}-summary`} className="ml-6 text-sm text-muted-foreground">
          {summary}
        </div>
      )}
      <CollapsibleContent className="ml-6">{children}</CollapsibleContent>
    </Collapsible>
  );
}

// --- What came in ---

function kindNote(row: KindRow, a: ArrivalSummary, t: ReturnType<typeof useWords>, f: ReturnType<typeof useFormat>): ReactNode {
  if (row.kind === "bankTransaction") {
    // Movements with a zero amount are neither money in nor money out; say so, so the rows still reach the total.
    const zero = a.bank.loaded - [...a.bank.moneyIn, ...a.bank.moneyOut].reduce((s, c) => s + c.count, 0);
    return <>{fill(t("s1.note.bank"), {
      matched: f.count(a.bank.matched),
      unmatched: (
        <Fig trace="total:bank-unmatched" label={t("s1.label.unmatched", { count: f.count(a.bank.unmatched) })}>
          {f.count(a.bank.unmatched)}
        </Fig>
      ),
    })}{zero > 0 && ` ${t("s1.note.zero", { count: zero, n: f.count(zero) })}`}</>;
  }
  const parts: string[] = [];
  if (row.withTwoVersions) parts.push(t("s1.note.versions", { count: row.withTwoVersions, n: f.count(row.withTwoVersions) }));
  if (row.kind === "creditNote" && row.amounts.some((m) => m.minor < 0n)) parts.push(t("s1.note.minus"));
  return parts.join(" ");
}

export function WhatCameIn({ a, children }: { a: ArrivalSummary; children?: ReactNode }) {
  const t = useWords();
  const f = useFormat();
  // One row per kind and currency (ERP review 1.4): the kind, its total and its note only on the first row; each row's
  // own count; the currency in its own column; bare amounts. Bank movements as money in and money out, never a net figure.
  type Line = { key: string; row: KindRow; first: boolean; split: boolean; count: number; sub?: string; currency: string | null; amount: Money | null; trace: string | null };
  const lines: Line[] = [];
  for (const row of a.kinds) {
    const parts: Omit<Line, "key" | "row" | "first" | "split">[] =
      row.kind === "bankTransaction"
        ? [
            ...a.bank.moneyIn.map((c) => ({ count: c.count, sub: t("s1.col.moneyIn"), currency: c.currency, amount: c.amount, trace: null })),
            ...a.bank.moneyOut.map((c) => ({ count: c.count, sub: t("s1.col.moneyOut"), currency: c.currency, amount: c.amount, trace: null })),
          ]
        : row.byCurrency.map((c) => ({ count: c.count, currency: c.currency, amount: c.amount, trace: `total:kind:${row.kind}:${c.currency}` }));
    if (!parts.length) parts.push({ count: row.loaded, currency: null, amount: null, trace: null });
    // The rows split the kind (or leave some out): the kind's total then has its own words in the note.
    const split = parts.length > 1 || parts[0]!.count !== row.loaded;
    parts.forEach((p, i) => lines.push({ key: `${row.kind}:${p.sub ?? ""}:${p.currency ?? ""}`, row, first: i === 0, split, ...p }));
  }
  return (
    <section aria-labelledby="s1-came-in" className="surface flex flex-col gap-4">
      <SectionHeading id="s1-came-in">{t("s1.cameIn.title")}</SectionHeading>
      <Table className="stack-table">
        <TableHeader>
          <TableRow>
            <TableHead>{t("s1.col.kind")}</TableHead>
            <TableHead className={`${NUM}`}>{t("s1.col.loaded")}</TableHead>
            <TableHead>{t("s1.col.currency")}</TableHead>
            <TableHead className={`${NUM}`}>{t("s1.col.amountLoaded")}</TableHead>
            <TableHead>{t("s1.col.note")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((l) => {
            const row = l.row;
            const label = t(`recordKinds.${row.kind}`);
            const single = row.amounts.length === 1 ? row.amounts[0]! : null;
            // One currency: that total. Several: the kind's records in every currency. Partners have no list to open.
            const countRef = single ? `total:kind:${row.kind}:${single.currency}` : row.hasAmount && row.amounts.length > 1 ? `total:kind:${row.kind}` : null;
            const total = countRef ? (
              <Fig trace={countRef} label={t("s1.label.count", { count: f.count(row.loaded), kind: label })}>
                {f.count(row.loaded)}
              </Fig>
            ) : (
              <span className="tabular-nums">{f.count(row.loaded)}</span>
            );
            return (
              <TableRow key={l.key} data-kind={row.kind} className="align-top">
                <TableCell data-label={t("s1.col.kind")} className="min-w-[14ch] whitespace-normal">
                  {l.first && <span className="block">{label}</span>}
                  {l.sub && <span className="block text-muted-foreground">{l.sub}</span>}
                </TableCell>
                <TableCell data-label={t("s1.col.loaded")} className={NUM}>
                  {l.split ? (
                    l.trace ? (
                      <Fig trace={l.trace} label={t("s1.label.countIn", { count: f.count(l.count), kind: label, currency: l.currency ?? "" })}>
                        {f.count(l.count)}
                      </Fig>
                    ) : (
                      <span>{f.count(l.count)}</span>
                    )
                  ) : (
                    total
                  )}
                </TableCell>
                <TableCell data-label={t("s1.col.currency")}>{l.currency ?? ""}</TableCell>
                <TableCell data-label={t("s1.col.amountLoaded")} className={NUM}>
                  {l.amount ? (
                    l.trace ? (
                      <Fig trace={l.trace} label={`${label} ${f.money(l.amount)}`}>
                        {f.money(l.amount, { code: false })}
                      </Fig>
                    ) : (
                      <span className="tabular-nums">{f.money(l.amount, { code: false })}</span>
                    )
                  ) : (
                    <span className="text-muted-foreground">{t("s1.noAmount")}</span>
                  )}
                </TableCell>
                <TableCell data-label={t("s1.col.note")} className="max-w-[44ch] min-w-[20ch] text-sm whitespace-normal text-muted-foreground">
                  {l.first && l.split && <span className="block">{fill(t("s1.note.total"), { total })}</span>}
                  {l.first ? kindNote(row, a, t, f) || null : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="max-w-[72ch] text-sm text-muted-foreground">
        {t("s1.currencyNote")} {t("s1.bankNoBalance")}
      </p>
      {children}
    </section>
  );
}

/** Export rows as label and value rows: read, removed as duplicates, kept as earlier versions, rejected. */
export function ExportRows({ a }: { a: ArrivalSummary }) {
  const t = useWords();
  const f = useFormat();
  return (
    <section aria-labelledby="s1-rows" className="surface flex flex-col gap-2">
      <SectionHeading id="s1-rows" focusable>{t("s1.rows.title")}</SectionHeading>
      <FactRows>
        <FactRow label={t("s1.rows.read")}>{f.count(a.rows.read)}</FactRow>
        <FactRow label={t("s1.rows.dups")}>
          <Fig trace="total:duplicates-removed" label={t("s1.label.duplicates", { count: f.count(a.rows.duplicatesRemoved) })}>
            {f.count(a.rows.duplicatesRemoved)}
          </Fig>
        </FactRow>
        <FactRow label={t("s1.rows.versions")}>{f.count(a.rows.keptAsVersions)}</FactRow>
        <FactRow label={t("s1.rows.rejected")}>{f.count(a.rows.rejected)}</FactRow>
      </FactRows>
    </section>
  );
}

export function MonthsLine({ a }: { a: ArrivalSummary }) {
  const t = useWords();
  const f = useFormat();
  if (!a.months.first || !a.months.last) return <p className="text-sm text-muted-foreground">{t("s1.months.none")}</p>;
  return (
    <p className="max-w-[65ch] text-base leading-6">
      {t("s1.months.line", { first: f.month(a.months.first), last: f.month(a.months.last), count: a.months.list.length })}
    </p>
  );
}

// --- Load history ---

function loadKindLabel(t: ReturnType<typeof useWords>, words: CustomerConfig["words"], kind: string): string {
  return t(hasWord(words, `loadKinds.${kind}`) ? `loadKinds.${kind}` : "loadKinds._default");
}

/** The failed load in words: what failed, what it booked, whether the retry finished. One click down, inside Load history. */
function LoadStory({ a }: { a: ArrivalSummary }) {
  const t = useWords();
  const f = useFormat();
  const failed = a.failedLoad;
  if (!failed) return null;
  return (
    <Notice tone="failed" title={t("s1.loads.failedTitle", { load: failed.load.id })}>
      <p>
        {t(failed.bookedNothing ? "s1.loads.failedBody" : "s1.loads.failedBodyBooked", {
          load: failed.load.id,
          step: failed.load.failed_step ?? t("trace.notInData"),
          rows: failed.rowsBeforeFailure === null ? t("trace.notInData") : f.count(failed.rowsBeforeFailure),
          file: failed.load.file,
        })}{" "}
        {failed.retry && t(failed.retryFinished ? "s1.loads.retryFinished" : "s1.loads.retryNotFinished", { retry: failed.retry.id })}
      </p>
      {failed.load.error && <p className="mt-1 font-mono text-[13px] leading-5">{failed.load.error}</p>}
    </Notice>
  );
}

export function LoadHistory({ a, defaultOpen }: { a: ArrivalSummary; defaultOpen: boolean }) {
  const t = useWords();
  const config = useConfig();
  return (
    <Disclosure id="s1-loads" title={t("s1.loads.title")} defaultOpen={defaultOpen}>
      <div className="flex flex-col gap-4">
        <LoadStory a={a} />
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead>{t("s1.col.load")}</TableHead>
              <TableHead>{t("s1.col.kind")}</TableHead>
              <TableHead>{t("s1.col.file")}</TableHead>
              <TableHead>{t("s1.col.status")}</TableHead>
              <TableHead>{t("s1.col.started")}</TableHead>
              <TableHead className={`${NUM}`}>{t("s1.col.booked")}</TableHead>
              <TableHead>{t("s1.col.retry")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {a.loads.map((r) => (
              <LoadRowView key={r.load.id} r={r} kind={loadKindLabel(t, config.words, r.load.kind)} />
            ))}
          </TableBody>
        </Table>
      </div>
    </Disclosure>
  );
}

function LoadRowView({ r, kind }: { r: LoadRow; kind: string }) {
  const t = useWords();
  const f = useFormat();
  const tone = r.state === "finished" ? "verified" : r.state === "failed" ? "failed" : "notFinal";
  return (
    <TableRow>
      <TableCell data-label={t("s1.col.load")} className="font-mono text-[13px]">
        <Fig trace={`load:${r.load.id}`} label={t("s1.label.load", { load: r.load.id })}>
          {r.load.id}
        </Fig>
      </TableCell>
      <TableCell data-label={t("s1.col.kind")}>{kind}</TableCell>
      <TableCell data-label={t("s1.col.file")} className="font-mono text-[13px] break-all">{r.load.file}</TableCell>
      <TableCell data-label={t("s1.col.status")}>
        <StateWord tone={tone}>{t(`status.${r.state}`)}</StateWord>
      </TableCell>
      <TableCell data-label={t("s1.col.started")} className="text-sm whitespace-normal tabular-nums">{r.load.started_at ? f.dateTime(r.load.started_at) : t("trace.notInData")}</TableCell>
      <TableCell data-label={t("s1.col.booked")} className={`${NUM} whitespace-normal`}>{r.recordsBooked > 0 ? t("s1.loads.booked", { count: r.recordsBooked, n: f.count(r.recordsBooked) }) : t("s1.loads.nothing")}</TableCell>
      <TableCell data-label={t("s1.col.retry")} className="text-sm whitespace-normal">
        {r.retryOf && (
          <>
            {t("s1.loads.redid")}{" "}
            <Fig trace={`load:${r.retryOf}`} label={t("s1.label.load", { load: r.retryOf })} className="font-mono text-[13px]">
              {r.retryOf}
            </Fig>
          </>
        )}
        {r.retriedBy && (
          <>
            {t("s1.loads.retriedBy")}{" "}
            <Fig trace={`load:${r.retriedBy}`} label={t("s1.label.load", { load: r.retriedBy })} className="font-mono text-[13px]">
              {r.retriedBy}
            </Fig>
          </>
        )}
      </TableCell>
    </TableRow>
  );
}

// --- Who decided and how sure ---

function decidedRef(r: DecidedByRow): string | null {
  if (r.area === "classification" && r.by === "model") return "total:unreviewed-model";
  if (r.area === "bankMatch" && r.by === "approximate") return "total:approximate-matches";
  return null;
}

export function WhoDecided({ a }: { a: ArrivalSummary }) {
  const t = useWords();
  const f = useFormat();
  const config = useConfig();
  const line = f.confidence(config.thresholds.reviewLine);
  return (
    <section aria-labelledby="s1-decided" className="surface flex flex-col gap-4">
      <SectionHeading id="s1-decided" focusable>{t("s1.decided.title")}</SectionHeading>
      <Table className="stack-table">
        <TableHeader>
          <TableRow>
            <TableHead>{t("s1.col.area")}</TableHead>
            <TableHead>{t("s1.col.decidedBy")}</TableHead>
            <TableHead className={`${NUM}`}>{t("s1.col.count")}</TableHead>
            <TableHead>{t("s1.col.how")}</TableHead>
            <TableHead className={`${NUM}`}>{t("s1.col.asQuestions")}</TableHead>
            <TableHead className={`${NUM}`}>{t("s1.col.notSent")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {a.decidedBy.map((r) => {
            const ref = decidedRef(r);
            const label = `${t(`s1.area.${r.area}`)}, ${t(`decidedBy.${r.by}`)}`;
            return (
              <TableRow key={`${r.area}:${r.by}`}>
                <TableCell data-label={t("s1.col.area")}>{t(`s1.area.${r.area}`)}</TableCell>
                <TableCell data-label={t("s1.col.decidedBy")}>{t(`decidedBy.${r.by}`)}</TableCell>
                <TableCell data-label={t("s1.col.count")} className={NUM}>{f.count(r.count)}</TableCell>
                <TableCell data-label={t("s1.col.how")} className="tabular-nums">{t("s1.decided.how", { count: r.count, below: f.count(r.belowReviewLine), above: f.count(r.atOrAbove), line })}</TableCell>
                <TableCell data-label={t("s1.col.asQuestions")} className={NUM}>{f.count(r.sentAsQuestions)}</TableCell>
                <TableCell data-label={t("s1.col.notSent")} className={NUM}>
                  {ref && r.notSentForReview > 0 ? (
                    <Fig trace={ref} label={t("s1.label.notSent", { what: label, count: f.count(r.notSentForReview) })}>
                      {f.count(r.notSentForReview)}
                    </Fig>
                  ) : (
                    f.count(r.notSentForReview)
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="max-w-[65ch] text-sm text-muted-foreground">{t("s1.decided.note")}</p>
    </section>
  );
}

// --- Books balance ---

export function BalanceCheck({ a }: { a: ArrivalSummary }) {
  const t = useWords();
  const f = useFormat();
  const diff = { currency: a.balance.debits.currency, minor: a.balance.debits.minor - a.balance.credits.minor };
  return (
    <section aria-labelledby="s1-balance" className="surface flex flex-col gap-2">
      <SectionHeading id="s1-balance" focusable>{t("checks.booksBalance")}</SectionHeading>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {/* One flex item, so the gap never lands between a figure and its punctuation. */}
        <span>{fill(t("s1.balance.line"), {
          debits: (
            <Fig trace="total:balance" label={t("s1.label.debits", { amount: f.money(a.balance.debits) })}>
              {f.money(a.balance.debits)}
            </Fig>
          ),
          credits: (
            <Fig trace="total:balance" label={t("s1.label.credits", { amount: f.money(a.balance.credits) })}>
              {f.money(a.balance.credits)}
            </Fig>
          ),
        })}</span>
        {a.balance.balanced ? <StateWord tone="verified">{t("status.balanced")}</StateWord> : <StateWord tone="attention">{t("status.notBalanced")}</StateWord>}
      </p>
      {!a.balance.balanced && (
        <Notice tone="attention">
          {t("s1.balance.differ")} <PlainMoney m={diff} />. {t("s1.balance.blocked")}
        </Notice>
      )}
    </section>
  );
}
