// S5 Hand-over: the checks, what is not checked here, and the hand-over to the tax advisor.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookOpen, ChevronDown, CircleHelp, Cpu, Route } from "lucide-react";
import { useActions, useAnswers, useArrival, useConfig, useCurrentUser, useEngineData, useFormat, useHandover, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { usePageTitle } from "@/components/app/placeholder";
import { PageHeader } from "@/components/app/page-header";
import { CheckTable } from "@/components/screens/s5-s9/check-table";
import { changesSinceHandover } from "@/components/screens/s5-s9/facts";
import { ChangesTable, NotChecked, UnreviewedTable } from "@/components/screens/s5-s9/lists";
import { Fact, Facts, Fig, IconList, PageSkeleton, QuestionsLink, Rich, Section, StatusBadge } from "@/components/screens/s5-s9/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

/** One icon per kind of thing that goes to the advisor. */
const GOES_ICONS = { books: BookOpen, trail: Route, questions: CircleHelp, engine: Cpu } as const;

export default function HandoverScreen() {
  usePageTitle("handover");
  const t = useWords();
  const fmt = useFormat();
  const h = useHandover();
  const answers = useAnswers();
  const data = useEngineData();
  const arrival = useArrival();
  const queue = useQueue();
  const user = useCurrentUser();
  const config = useConfig();
  const { event } = useActions();
  const { hash } = useLocation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (hash === "#unreviewed") document.getElementById("unreviewed")?.scrollIntoView?.();
  }, [hash, h]);

  if (!h || !answers || !data || !arrival || !queue) return <PageSkeleton />;

  const open = queue.progress.open;
  const attention = h.checks.filter((c) => c.status === "attention").length;
  const changes = changesSinceHandover(data, answers);
  const handedOver = h.state === "handedOver" || h.state === "opened";
  const signed = h.state === "signed";
  const canHandOver = !!user?.can("handOver") && !signed && (h.state === "ready" || h.state === "notReady" || changes.length > 0);
  const label = failed ? t("s5.retry") : busy ? t("s5.handingOver") : changes.length > 0 ? t("s5.handOverAgain") : t("actions.handOver");
  const blockerRef = (id: string) => {
    if (id === "booksBalance") return "total:balance";
    return h.checks.find((c) => c.id === "loadsFinished")?.trace ?? (arrival.loads.find((r) => r.state !== "finished") ? `load:${arrival.loads.find((r) => r.state !== "finished")!.load.id}` : null);
  };

  async function handOver() {
    setBusy(true);
    setFailed(false);
    try {
      await event("handover");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const openAmount = queue.progress.openAmount.map((m) => fmt.money(m)).join(` ${t("s59.and")} `);
  return (
    <div className="page-stack">
      <PageHeader
        title={t("s5.title")}
        actions={
          canHandOver ? (
            <Button className="min-w-44" disabled={busy || h.blocked} aria-describedby="handover-reason" onClick={handOver}>
              {label}
            </Button>
          ) : handedOver || (answers.canSignOff && !signed) ? (
            <Button asChild>
              <Link to={pathFor("signOff")}>{t("s5.nextSignOff")}</Link>
            </Button>
          ) : undefined
        }
        status={
          <>
            {open > 0 ? (
              <Rich
                text={t("s5.lead.open", { count: open })}
                slots={{
                  n: <QuestionsLink label={t("s59.l.openQuestions")}>{fmt.count(open)}</QuestionsLink>,
                  amount: <QuestionsLink label={t("s59.l.openAmount")}>{openAmount}</QuestionsLink>,
                }}
              />
            ) : (
              t("s5.lead.none")
            )}{" "}
            {attention > 0 && <Rich text={t("s5.lead.checks", { count: attention })} slots={{ n: fmt.count(attention) }} />}{" "}
            {h.blocked ? t("s5.lead.blocked") : t("s5.lead.free")}
          </>
        }
      >
        {canHandOver && (
          <p id="handover-reason" className="page-header-meta">
            {h.blocked ? t("s5.reason.blocked") : t("s5.reason.openAllowed")}
          </p>
        )}
        {handedOver && (
          <div className="flex flex-wrap items-center gap-2" role="status">
            <StatusBadge tone={h.state === "opened" ? "verified" : "attention"}>{h.state === "opened" ? t("status.opened") : t("status.notOpened")}</StatusBadge>
            <span>
              {h.state === "opened"
                ? t("s5.openedOn", { date: fmt.date(answers.openedAt!), time: fmt.time(answers.openedAt!) })
                : t("s5.handedOverOn", { date: fmt.date(answers.handedOverAt!), time: fmt.time(answers.handedOverAt!) })}
            </span>
          </div>
        )}
        {canHandOver && (handedOver || answers.canSignOff) && !signed && (
          <p>
            <Link to={pathFor("signOff")} className="font-medium underline underline-offset-[3px]">
              {t("s5.nextSignOff")}
            </Link>
          </p>
        )}
        <Facts>
          <Fact label={t("s59.fact.handOver")}>{t(`status.${h.state}`)}</Fact>
          <Fact label={t("s59.fact.answered")}>
            <QuestionsLink label={t("s59.l.answeredQuestions")}>{t("s9.details.of", { a: fmt.count(queue.progress.answered), b: fmt.count(queue.progress.total) })}</QuestionsLink>
          </Fact>
        </Facts>
      </PageHeader>

      {signed && (
        <Alert className="border-verified-edge bg-verified-surface text-verified">
          <AlertTitle>{t("status.signed")}</AlertTitle>
          <AlertDescription className="text-verified">
            {t("s5.signedOn", { date: fmt.date(answers.signedAt!), name: config.users.find((u) => u.id === answers.signedBy?.userId)?.name ?? "" })}{" "}
            <Link to={pathFor("signed", { n: 1 })} className="underline underline-offset-[3px]">
              {t("actions.openSigned")}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {h.state === "notReady" && (
        <Alert className="border-failed-edge bg-failed-surface text-failed" role="alert">
          <AlertTitle>{t("status.notReady")}</AlertTitle>
          <AlertDescription className="text-failed">
            <ul className="flex flex-col gap-1">
              {h.blockers.map((b) => {
                const ref = blockerRef(b);
                return (
                  <li key={b}>
                    {t(`s5.blocker.${b}`)}{" "}
                    {ref && (
                      <Fig trace={ref} label={t(`checks.${b}`)}>
                        {t("s5.openIt")}
                      </Fig>
                    )}
                  </li>
                );
              })}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {failed && (
        <Alert className="border-failed-edge bg-failed-surface text-failed" role="alert">
          <AlertTitle>{t("status.failed")}</AlertTitle>
          <AlertDescription className="text-failed">{t("s5.failed")}</AlertDescription>
        </Alert>
      )}

      {changes.length > 0 && !signed && (
        <Section id="changed" title={t("s5.changed.title")} hint={t("s5.changed.hint", { count: changes.length })}>
          <ChangesTable rows={changes} />
        </Section>
      )}

      <div className="@container">
        <div className="grid gap-6 @[1040px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] @[1040px]:items-start">
          <Section id="checks" title={t("actions.checkBeforeHandover")}>
            <CheckTable report={h} />
            <Collapsible id="unreviewed" defaultOpen={hash === "#unreviewed"} className="flex flex-col gap-3">
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm" className="w-fit">
                  {t("s5.unreviewed.toggle", { count: h.unreviewed.model.length + h.unreviewed.approximate.length })}
                  <ChevronDown aria-hidden />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="flex flex-col gap-3">
                <p className="max-w-[65ch] text-sm text-muted-foreground">{t("s5.unreviewed.hint")}</p>
                <UnreviewedTable report={h} />
              </CollapsibleContent>
            </Collapsible>
          </Section>

          <div className="flex min-w-0 flex-col gap-6">
            <Section id="not-checked" title={t("notChecked.title")} hint={t("s59.notCheckedHint")}>
              <NotChecked report={h} />
            </Section>
            <Section id="goes" title={t("s5.goes.title")}>
              <IconList
                items={(["books", "trail", "questions", "engine"] as const).map((k) => ({ key: k, Icon: GOES_ICONS[k], content: t(`s5.goes.${k}`) }))}
              />
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
