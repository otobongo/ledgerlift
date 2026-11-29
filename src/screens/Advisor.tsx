// S8 Tax advisor: the hand-over, read-only, at accounting depth. Notes per figure land in the finance lead's list.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CircleDashed, Download } from "lucide-react";
import { useActions, useAnswers, useArrival, useConfig, useCurrentUser, useEngineData, useFormat, useHandover, useQueue, useWords } from "@/app/data";
import { api } from "@/app/api";
import { pathFor } from "@/app/routes";
import { usePageTitle } from "@/components/app/placeholder";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { byAmountDesc, changesSinceHandover, vatRows } from "@/components/screens/s5-s9/facts";
import { ChangesTable, NotChecked, UnreviewedTable } from "@/components/screens/s5-s9/lists";
import { NoteCell } from "@/components/screens/s5-s9/note-cell";
import { Fig, PageSkeleton, Section, ShowAll, StatusBadge, TABLE_WRAP, useLimit } from "@/components/screens/s5-s9/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hasWord } from "@/domain/config";
import { AccountBalancesTable, OpenItemsSections } from "@/components/screens/s0-s4/positions";
import { sub } from "@/domain/money";

/** The journal download: the advisor's primary action. The button sits in the title row; its notes below the lead. */
function useJournalDownload() {
  const config = useConfig();
  const user = useCurrentUser();
  const [state, setState] = useState<"idle" | "preparing" | "failed">("idle");
  async function download() {
    setState("preparing");
    try {
      const res = await fetch(api.journalUrl(user!.user.id));
      if (!res.ok) throw new Error("download");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `journal-${config.id}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return { allowed: !!user?.can("exportJournal"), state, download };
}

export default function AdvisorScreen() {
  usePageTitle("advisor");
  const t = useWords();
  const fmt = useFormat();
  const config = useConfig();
  const user = useCurrentUser();
  const h = useHandover();
  const answers = useAnswers();
  const data = useEngineData();
  const arrival = useArrival();
  const queue = useQueue();
  const { event } = useActions();
  const [vatOnly, setVatOnly] = useState(false);
  const vat = useLimit(20);
  const qs = useLimit(20);
  const marked = useRef(false);
  const journal = useJournalDownload();

  const handed = !!answers?.handedOverAt;
  const mayMark = !!user?.can("markOpened");
  const openedAt = answers?.openedAt ?? null;
  useEffect(() => {
    if (handed && !openedAt && mayMark && !marked.current) {
      marked.current = true;
      event("opened").catch(() => undefined);
    }
  }, [handed, openedAt, mayMark, event]);

  if (!h || !answers || !data || !arrival || !queue || !user) return <PageSkeleton />;

  if (!handed)
    return (
      <div className="page-stack">
        <PageHeader title={t("s8.title")} badge={<StatusBadge tone="notFinal">{t("status.readOnly")}</StatusBadge>} />
        <EmptyState>
          <p>{t("s8.notHanded")}</p>
        </EmptyState>
      </div>
    );

  const changes = changesSinceHandover(data, answers);
  const signed = !!answers.signedAt;
  const order = config.currencies.display.map((c) => c.code);
  const open = byAmountDesc(queue.items.filter((i) => !i.answered), order);
  const shownQs = vatOnly ? open.filter((i) => i.canChangeVat) : open;
  const rows = vatRows(data);
  const partnerName = (id: string | null) => (id ? data.partners.find((p) => p.id === id)?.name : undefined);
  const balance = arrival.balance;
  const base = config.currencies.base;

  return (
    <div className="page-stack">
      <PageHeader
        title={t("s8.title")}
        badge={<StatusBadge tone="notFinal">{t("status.readOnly")}</StatusBadge>}
        actions={
          journal.allowed ? (
            <Button onClick={journal.download} disabled={journal.state === "preparing"} aria-describedby="journal-holds">
              <Download aria-hidden />
              {journal.state === "preparing" ? t("s8.journal.preparing") : journal.state === "failed" ? t("s8.journal.retry") : t("actions.downloadJournal")}
            </Button>
          ) : undefined
        }
        status={t("s8.lead", { date: fmt.date(answers.handedOverAt!), time: fmt.time(answers.handedOverAt!) })}
      >
        {journal.allowed && (
          <p id="journal-holds" className="page-header-meta">
            {t("s8.journal.short")} {t("s8.journal.holds")}
          </p>
        )}
        {journal.state === "failed" && (
          <p role="alert" className="text-failed">
            {t("s8.journal.failed")}
          </p>
        )}
      </PageHeader>
      {signed && (
        <Alert className="border-verified-edge bg-verified-surface text-verified">
          <AlertTitle>{t("status.signed")}</AlertTitle>
          <AlertDescription className="text-verified">
            {t("s8.signed", { date: fmt.date(answers.signedAt!) })}{" "}
            <Link to={pathFor("signed", { n: 1 })} className="underline underline-offset-[3px]">
              {t("actions.openSigned")}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {changes.length > 0 && !signed && (
        <Alert className="border-changed-edge bg-changed-surface text-changed">
          <AlertTitle>{t("s8.changed.title", { count: changes.length })}</AlertTitle>
          <AlertDescription className="text-changed">{t("s8.changed.hint", { date: fmt.date(answers.handedOverAt!) })}</AlertDescription>
        </Alert>
      )}

      {changes.length > 0 && !signed && (
        <Section id="changed" title={t("s5.changed.title")}>
          <ChangesTable rows={changes} />
        </Section>
      )}

      <Section id="books" title={t("s8.books.title")} hint={t("s8.books.hint", { base })}>
        <div className={TABLE_WRAP}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("s59.col.currency")}</TableHead>
                <TableHead className="text-right">{t("journal.debit")}</TableHead>
                <TableHead className="text-right">{t("journal.credit")}</TableHead>
                <TableHead className="text-right">{t("s59.l.difference")}</TableHead>
                <TableHead>{t("s59.col.status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="font-mono text-[13px]">{base}</TableCell>
                <TableCell className="text-right"><Fig trace="total:balance" label={t("s59.l.debits")}>{fmt.money(balance.debits, { code: false })}</Fig></TableCell>
                <TableCell className="text-right"><Fig trace="total:balance" label={t("s59.l.credits")}>{fmt.money(balance.credits, { code: false })}</Fig></TableCell>
                <TableCell className="text-right"><Fig trace="total:balance" label={t("s59.l.difference")}>{fmt.money(sub(balance.debits, balance.credits), { code: false })}</Fig></TableCell>
                <TableCell>
                  <StatusBadge tone={balance.balanced ? "verified" : "failed"}>{balance.balanced ? t("status.balanced") : t("status.notBalanced")}</StatusBadge>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </Section>

      <OpenItemsSections defaultOpen />

      <Section id="accounts" title={t("acc.title")}>
        <AccountBalancesTable />
      </Section>

      <Section id="vat" title={t("s8.vat.title")} hint={t("s8.vat.hint")}>
        <div className={TABLE_WRAP}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("s59.col.invoice")}</TableHead>
                <TableHead>{t("journal.month")}</TableHead>
                <TableHead>{t("journal.currency")}</TableHead>
                <TableHead className="text-right">{t("s8.vat.net")}</TableHead>
                <TableHead className="text-right">{t("journal.vatRate")}</TableHead>
                <TableHead className="text-right">{t("s8.vat.amount")}</TableHead>
                <TableHead className="text-right">{t("s8.vat.gross")}</TableHead>
                <TableHead>{t("s8.vat.method")}</TableHead>
                <TableHead>{t("s59.col.note")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, vat.limit).map((r) => (
                <TableRow key={r.invoiceId}>
                  <TableCell className="font-mono text-[13px]"><Fig trace={`invoice:${r.invoiceId}`} label={r.invoiceId}>{r.invoiceId}</Fig></TableCell>
                  <TableCell className="tabular-nums">{fmt.month(r.month)}</TableCell>
                  <TableCell className="font-mono text-[13px]">{r.currency}</TableCell>
                  <TableCell className="text-right"><Fig trace={`invoice:${r.invoiceId}`} label={`${t("s8.vat.net")} ${r.invoiceId}`}>{fmt.money(r.net, { code: false })}</Fig></TableCell>
                  <TableCell className="text-right"><Fig trace={`invoice:${r.invoiceId}`} label={`${t("journal.vatRate")} ${r.invoiceId}`}>{fmt.percent(r.rate)}</Fig></TableCell>
                  <TableCell className="text-right"><Fig trace={`invoice:${r.invoiceId}`} label={`${t("s8.vat.amount")} ${r.invoiceId}`}>{fmt.money(r.vat, { code: false })}</Fig></TableCell>
                  <TableCell className="text-right"><Fig trace={`invoice:${r.invoiceId}`} label={`${t("s8.vat.gross")} ${r.invoiceId}`}>{fmt.money(r.gross, { code: false })}</Fig></TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <CircleDashed className="size-4" aria-hidden />
                      {t("trace.notInData")}
                    </span>
                  </TableCell>
                  <TableCell><NoteCell figure={`invoice:${r.invoiceId}`} label={r.invoiceId} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ShowAll total={rows.length} limit={vat.limit} onClick={vat.showAll} />
      </Section>

      <Section id="not-checked" title={t("notChecked.title")} hint={t("s59.notCheckedHint")}>
        <NotChecked report={h} />
      </Section>

      <Section id="questions" title={t("s8.questions.title")}>
        <div className="filter-bar">
          <label className="filter-chip" data-active={vatOnly}>
            <Checkbox id="vat-only" checked={vatOnly} onCheckedChange={(v) => setVatOnly(v === true)} />
            {t("queue.canChangeVat")}
          </label>
        </div>
        {shownQs.length === 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-muted-foreground">{open.length === 0 ? t("s8.questions.none") : t("s8.questions.noVat")}</p>
            {vatOnly && <Button variant="outline" size="sm" onClick={() => setVatOnly(false)}>{t("actions.clearFilters")}</Button>}
          </div>
        ) : (
          <>
            <div className={TABLE_WRAP}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("s59.col.question")}</TableHead>
                    <TableHead>{t("s59.col.partner")}</TableHead>
                    <TableHead className="text-right">{t("s59.col.amount")}</TableHead>
                    <TableHead>{t("queue.canChangeVat")}</TableHead>
                    <TableHead>{t("s59.col.note")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shownQs.slice(0, qs.limit).map((i) => (
                    <TableRow key={i.decision.id}>
                      <TableCell className="max-w-[340px] whitespace-normal">{i.decision.title}</TableCell>
                      <TableCell className="max-w-[200px] truncate" title={partnerName(i.partnerId) ?? ""}>{partnerName(i.partnerId) ?? t("queue.noPartner")}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {i.amount ? <Fig trace={`decision:${i.decision.id}`} label={i.decision.id}>{fmt.money(i.amount)}</Fig> : t("queue.noAmount")}
                      </TableCell>
                      <TableCell>{i.canChangeVat ? <StatusBadge tone="attention">{t("queue.canChangeVat")}</StatusBadge> : t("s59.no")}</TableCell>
                      <TableCell><NoteCell figure={`decision:${i.decision.id}`} label={i.decision.id} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ShowAll total={shownQs.length} limit={qs.limit} onClick={qs.showAll} />
          </>
        )}
      </Section>

      <Section id="unreviewed" title={t("checks.unreviewed")} hint={t("s8.unreviewed.hint")}>
        <UnreviewedTable report={h} advisor />
      </Section>

      <Section id="loads" title={t("s8.loads.title")}>
        <div className={TABLE_WRAP}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("s59.col.load")}</TableHead>
                <TableHead>{t("s59.col.kind")}</TableHead>
                <TableHead>{t("s59.col.status")}</TableHead>
                <TableHead className="text-right">{t("s8.loads.rows")}</TableHead>
                <TableHead>{t("s8.loads.booked")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {arrival.loads.flatMap((r) => {
                const kind = hasWord(config.words, `loadKinds.${r.load.kind}`) ? t(`loadKinds.${r.load.kind}`) : t("loadKinds._default");
                const main = (
                  <TableRow key={r.load.id}>
                    <TableCell className="font-mono text-[13px]"><Fig trace={`load:${r.load.id}`} label={r.load.id}>{r.load.id}</Fig></TableCell>
                    <TableCell>{kind}</TableCell>
                    <TableCell>
                      <StatusBadge tone={r.state === "finished" ? "verified" : r.state === "failed" ? "failed" : "notFinal"}>{t(`status.${r.state}`)}</StatusBadge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{fmt.count(r.versionsRead)}</TableCell>
                    <TableCell>{r.recordsBooked ? t("s8.loads.bookings", { count: r.recordsBooked }) : t("s8.loads.nothing")}</TableCell>
                  </TableRow>
                );
                if (!r.load.error) return [main];
                return [
                  main,
                  <TableRow key={`${r.load.id}-error`}>
                    <TableCell colSpan={5} className="whitespace-normal">
                      <p className="text-sm text-muted-foreground">{t("s8.loads.errorText")}</p>
                      <p className="font-mono text-[13px] break-words">{r.load.error}</p>
                      <p className="mt-1 text-sm">{t("s8.loads.stopped", { retry: r.retriedBy ?? "" })}</p>
                    </TableCell>
                  </TableRow>,
                ];
              })}
            </TableBody>
          </Table>
        </div>
      </Section>
    </div>
  );
}
