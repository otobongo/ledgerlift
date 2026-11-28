// S1 What arrived: the sections under the status sentence.
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useConfig, useCurrentUser, useFormat, useWords } from "@/app/data";
import { hasWord, type CustomerConfig } from "@/domain/config";
import { showField } from "@/domain/visibility";
import type { ArrivalSummary, DecidedByRow, KindRow, LoadRow } from "@/domain/arrival";
import { Amounts, Fig, Notice, PlainMoney, SectionHeading, StateWord, fill } from "./shared";

const NUM = "text-right tabular-nums";

function Disclosure({ title, summary, defaultOpen, children, id }: { title: string; summary?: ReactNode; defaultOpen?: boolean; children: ReactNode; id: string }) {
  return (
    <Collapsible defaultOpen={defaultOpen} className="group/disclosure flex flex-col gap-3">
      <CollapsibleTrigger className="flex w-fit items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" aria-describedby={summary ? `${id}-summary` : undefined}>
        <ChevronRight aria-hidden className="size-4 shrink-0 transition-transform group-data-[state=open]/disclosure:rotate-90" strokeWidth={1.75} />
        <span className="text-lg leading-[26px] font-semibold">{title}</span>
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
    return fill(t("s1.note.bank"), {
      matched: f.count(a.bank.matched),
      unmatched: (
        <Fig trace="total:bank-unmatched" label={t("s1.label.unmatched", { count: f.count(a.bank.unmatched) })}>
          {f.count(a.bank.unmatched)}
        </Fig>
      ),
    });
  }
  const parts: string[] = [];
  if (row.withTwoVersions) parts.push(t("s1.note.versions", { count: row.withTwoVersions, n: f.count(row.withTwoVersions) }));
  if (row.kind === "creditNote" && row.amounts.some((m) => m.minor < 0n)) parts.push(t("s1.note.minus"));
  return parts.join(" ");
}

export function WhatCameIn({ a }: { a: ArrivalSummary }) {
  const t = useWords();
  const f = useFormat();
  return (
    <section aria-labelledby="s1-came-in" className="flex flex-col gap-3">
      <SectionHeading id="s1-came-in">{t("s1.cameIn.title")}</SectionHeading>
      <Table className="stack-table">
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("s1.col.kind")}</TableHead>
            <TableHead className={`${NUM} text-xs`}>{t("s1.col.loaded")}</TableHead>
            <TableHead className={`${NUM} text-xs`}>{t("s1.col.amount")}</TableHead>
            <TableHead className="text-xs">{t("s1.col.note")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {a.kinds.map((row) => {
            const label = t(`recordKinds.${row.kind}`);
            const refFor = (m: { currency: string }) => `total:kind:${row.kind}:${m.currency}`;
            const single = row.amounts.length === 1 ? row.amounts[0]! : null;
            // One currency: that total. Several: the kind's records in every currency. Partners have no list to open.
            const countRef = single ? refFor(single) : row.hasAmount && row.amounts.length > 1 ? `total:kind:${row.kind}` : null;
            return (
              <TableRow key={row.kind} className="h-10 align-top">
                <TableCell data-label={t("s1.col.kind")} className="py-2">{label}</TableCell>
                <TableCell data-label={t("s1.col.loaded")} className={`${NUM} py-2`}>
                  {countRef ? (
                    <Fig trace={countRef} label={t("s1.label.count", { count: f.count(row.loaded), kind: label })}>
                      {f.count(row.loaded)}
                    </Fig>
                  ) : (
                    <span className="tabular-nums">{f.count(row.loaded)}</span>
                  )}
                </TableCell>
                <TableCell data-label={t("s1.col.amount")} className={`${NUM} py-2`}>
                  {row.hasAmount ? <Amounts list={row.amounts} trace={refFor} empty={t("s1.noAmount")} /> : <span className="text-muted-foreground">{t("s1.noAmount")}</span>}
                </TableCell>
                <TableCell data-label={t("s1.col.note")} className="max-w-[44ch] py-2 text-sm whitespace-normal text-muted-foreground">{kindNote(row, a, t, f)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <p className="max-w-[65ch] text-sm text-muted-foreground">
        {fill(t("s1.rowsLine"), {
          read: f.count(a.rows.read),
          dups: (
            <Fig trace="total:duplicates-removed" label={t("s1.label.duplicates", { count: f.count(a.rows.duplicatesRemoved) })}>
              {f.count(a.rows.duplicatesRemoved)}
            </Fig>
          ),
          versions: f.count(a.rows.keptAsVersions),
          rejected: f.count(a.rows.rejected),
        })}
      </p>
      <p className="text-sm text-muted-foreground">{t("s1.currencyNote")}</p>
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

// --- Open balances ---

export function OpenBalances({ a }: { a: ArrivalSummary }) {
  const t = useWords();
  const f = useFormat();
  const config = useConfig() as unknown as CustomerConfig;
  const user = useCurrentUser();
  const nameOf = (name: string | null) => {
    if (name === null) return t("trace.notInData");
    const s = showField(config, user?.roleId ?? "", "partnerName", name);
    return s.access === "hide" ? t("fields.hidden") : s.text;
  };
  const groups = [
    { type: "customer", rows: a.openBalances.filter((r) => r.partnerType === "customer"), totals: a.openTotals.receivables, ref: "open-receivables" },
    { type: "supplier", rows: a.openBalances.filter((r) => r.partnerType === "supplier"), totals: a.openTotals.payables, ref: "open-payables" },
  ];
  const creditCount = a.openBalances.reduce((n, r) => n + r.openCreditNotes, 0);
  return (
    <Disclosure
      id="s1-open"
      title={t("s1.open.title")}
      summary={
        <div className="flex flex-col gap-1">
          {groups.map((g) => (
            <p key={g.type}>
              {t(`s1.open.total.${g.type}`)} <Amounts list={g.totals} trace={(m) => `total:${g.ref}:${m.currency}`} empty={t("s1.open.nothing")} className="justify-start" />
            </p>
          ))}
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{t("s1.open.hint")}</p>
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">{t("s1.col.partner")}</TableHead>
              <TableHead className="text-xs">{t("s1.col.currency")}</TableHead>
              <TableHead className={`${NUM} text-xs`}>{t("s1.col.openInvoices")}</TableHead>
              <TableHead className={`${NUM} text-xs`}>{t("s1.col.openAmount")}</TableHead>
            </TableRow>
          </TableHeader>
          {groups.map((g) => (
            <TableBody key={g.type}>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableCell colSpan={4} className="py-1.5 text-xs font-medium text-muted-foreground">
                  {t(`recordKinds.${g.type}`)}
                </TableCell>
              </TableRow>
              {g.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-2 text-sm text-muted-foreground">
                    {t("s1.open.nothing")}
                  </TableCell>
                </TableRow>
              )}
              {g.rows.map((r) => (
                <TableRow key={`${r.partnerId}:${r.currency}`} className="h-10">
                  <TableCell data-label={t("s1.col.partner")} className="max-w-[28ch] truncate py-2" title={nameOf(r.partnerName)}>
                    <Fig trace={`partner:${r.partnerId}`} label={t("s1.label.partner", { name: nameOf(r.partnerName) })}>
                      {nameOf(r.partnerName)}
                    </Fig>
                  </TableCell>
                  <TableCell data-label={t("s1.col.currency")} className="py-2">{r.currency}</TableCell>
                  <TableCell data-label={t("s1.col.openInvoices")} className={`${NUM} py-2`}>{f.count(r.openInvoices)}</TableCell>
                  <TableCell data-label={t("s1.col.openAmount")} className={`${NUM} py-2`}>
                    <Fig trace={`partner:${r.partnerId}`} label={f.money(r.openAmount)}>
                      {f.money(r.openAmount)}
                    </Fig>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          ))}
        </Table>
        {creditCount > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("s1.open.credits", { count: creditCount })} <span className="tabular-nums">{a.openTotals.openCreditNotes.map((m) => f.money(m)).join(", ")}</span>
          </p>
        )}
      </div>
    </Disclosure>
  );
}

// --- Load history ---

function loadKindLabel(t: ReturnType<typeof useWords>, words: CustomerConfig["words"], kind: string): string {
  return t(hasWord(words, `loadKinds.${kind}`) ? `loadKinds.${kind}` : "loadKinds._default");
}

export function LoadHistory({ a, defaultOpen }: { a: ArrivalSummary; defaultOpen: boolean }) {
  const t = useWords();
  const f = useFormat();
  const config = useConfig();
  const failed = a.failedLoad;
  return (
    <Disclosure id="s1-loads" title={t("s1.loads.title")} defaultOpen={defaultOpen}>
      <div className="flex flex-col gap-4">
        {failed && (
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
        )}
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs">{t("s1.col.load")}</TableHead>
              <TableHead className="text-xs">{t("s1.col.kind")}</TableHead>
              <TableHead className="text-xs">{t("s1.col.file")}</TableHead>
              <TableHead className="text-xs">{t("s1.col.status")}</TableHead>
              <TableHead className="text-xs">{t("s1.col.started")}</TableHead>
              <TableHead className={`${NUM} text-xs`}>{t("s1.col.booked")}</TableHead>
              <TableHead className="text-xs">{t("s1.col.retry")}</TableHead>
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
    <TableRow className="h-10">
      <TableCell data-label={t("s1.col.load")} className="py-2 font-mono text-[13px]">
        <Fig trace={`load:${r.load.id}`} label={t("s1.label.load", { load: r.load.id })}>
          {r.load.id}
        </Fig>
      </TableCell>
      <TableCell data-label={t("s1.col.kind")} className="py-2">{kind}</TableCell>
      <TableCell data-label={t("s1.col.file")} className="py-2 font-mono text-[13px] break-all">{r.load.file}</TableCell>
      <TableCell data-label={t("s1.col.status")} className="py-2">
        <StateWord tone={tone}>{t(`status.${r.state}`)}</StateWord>
      </TableCell>
      <TableCell data-label={t("s1.col.started")} className="py-2 text-sm whitespace-normal tabular-nums">{r.load.started_at ? f.dateTime(r.load.started_at) : t("trace.notInData")}</TableCell>
      <TableCell data-label={t("s1.col.booked")} className={`${NUM} py-2 whitespace-normal`}>{r.recordsBooked > 0 ? t("s1.loads.booked", { count: r.recordsBooked, n: f.count(r.recordsBooked) }) : t("s1.loads.nothing")}</TableCell>
      <TableCell data-label={t("s1.col.retry")} className="py-2 text-sm whitespace-normal">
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
    <section aria-labelledby="s1-decided" className="flex flex-col gap-3">
      <SectionHeading id="s1-decided">{t("s1.decided.title")}</SectionHeading>
      <Table className="stack-table">
        <TableHeader>
          <TableRow>
            <TableHead className="text-xs">{t("s1.col.area")}</TableHead>
            <TableHead className="text-xs">{t("s1.col.decidedBy")}</TableHead>
            <TableHead className={`${NUM} text-xs`}>{t("s1.col.count")}</TableHead>
            <TableHead className={`${NUM} text-xs`}>{t("s1.col.below", { line })}</TableHead>
            <TableHead className={`${NUM} text-xs`}>{t("s1.col.above", { line })}</TableHead>
            <TableHead className={`${NUM} text-xs`}>{t("s1.col.asQuestions")}</TableHead>
            <TableHead className={`${NUM} text-xs`}>{t("s1.col.notSent")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {a.decidedBy.map((r) => {
            const ref = decidedRef(r);
            const label = `${t(`s1.area.${r.area}`)}, ${t(`decidedBy.${r.by}`)}`;
            return (
              <TableRow key={`${r.area}:${r.by}`} className="h-10">
                <TableCell data-label={t("s1.col.area")} className="py-2">{t(`s1.area.${r.area}`)}</TableCell>
                <TableCell data-label={t("s1.col.decidedBy")} className="py-2">{t(`decidedBy.${r.by}`)}</TableCell>
                <TableCell data-label={t("s1.col.count")} className={`${NUM} py-2`}>{f.count(r.count)}</TableCell>
                <TableCell data-label={t("s1.col.below", { line })} className={`${NUM} py-2`}>{f.count(r.belowReviewLine)}</TableCell>
                <TableCell data-label={t("s1.col.above", { line })} className={`${NUM} py-2`}>{f.count(r.atOrAbove)}</TableCell>
                <TableCell data-label={t("s1.col.asQuestions")} className={`${NUM} py-2`}>{f.count(r.sentAsQuestions)}</TableCell>
                <TableCell data-label={t("s1.col.notSent")} className={`${NUM} py-2`}>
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
    <section aria-labelledby="s1-balance" className="flex flex-col gap-2">
      <SectionHeading id="s1-balance">{t("checks.booksBalance")}</SectionHeading>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {fill(t("s1.balance.line"), {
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
        })}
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
