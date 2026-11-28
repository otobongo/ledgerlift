// S5 Hand-over: the checks, what is not checked here, and the hand-over to the tax advisor.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { useActions, useAnswers, useArrival, useConfig, useCurrentUser, useEngineData, useFormat, useHandover, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { usePageTitle } from "@/components/app/placeholder";
import { CheckTable } from "@/components/screens/s5-s9/check-table";
import { changesSinceHandover } from "@/components/screens/s5-s9/facts";
import { ChangesTable, NotChecked, UnreviewedTable } from "@/components/screens/s5-s9/lists";
import { Fig, PageSkeleton, QuestionsLink, Rich, ScreenH1, Section, StatusBadge } from "@/components/screens/s5-s9/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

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

  return (
    <div className="flex max-w-[1120px] flex-col gap-12">
      <header className="flex flex-col gap-3">
        <ScreenH1>{t("s5.title")}</ScreenH1>
        <p className="max-w-[65ch] text-base leading-6">
          {open > 0 ? (
            <Rich
              text={t("s5.lead.open", { count: open })}
              slots={{
                n: <QuestionsLink label={t("s59.l.openQuestions")}>{fmt.count(open)}</QuestionsLink>,
                amount: <QuestionsLink label={t("s59.l.openAmount")}>{queue.progress.openAmount.map((m) => fmt.money(m)).join(` ${t("s59.and")} `)}</QuestionsLink>,
              }}
            />
          ) : (
            t("s5.lead.none")
          )}{" "}
          {attention > 0 && <Rich text={t("s5.lead.checks", { count: attention })} slots={{ n: fmt.count(attention) }} />}{" "}
          {h.blocked ? t("s5.lead.blocked") : t("s5.lead.free")}
        </p>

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
        {(handedOver || (answers.canSignOff && !signed)) && (
          <p className="text-base">
            <Link to={pathFor("signOff")} className="font-medium underline underline-offset-[3px]">
              {t("s5.nextSignOff")}
            </Link>
          </p>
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
      </header>

      {changes.length > 0 && !signed && (
        <Section id="changed" title={t("s5.changed.title")} hint={t("s5.changed.hint", { count: changes.length })}>
          <ChangesTable rows={changes} />
        </Section>
      )}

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

      <div className="grid gap-12 md:grid-cols-2">
        <Section id="goes" title={t("s5.goes.title")}>
          <ul className="flex max-w-[65ch] list-disc flex-col gap-1.5 pl-5">
            {(["books", "trail", "questions", "engine"] as const).map((k) => (
              <li key={k}>{t(`s5.goes.${k}`)}</li>
            ))}
          </ul>
        </Section>
        <Section id="not-checked" title={t("notChecked.title")} hint={t("s59.notCheckedHint")}>
          <NotChecked report={h} />
        </Section>
      </div>

      {canHandOver && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-6">
          <Button className="min-w-44" disabled={busy || h.blocked} aria-describedby="handover-reason" onClick={handOver}>
            {label}
          </Button>
          <p id="handover-reason" className="text-sm text-muted-foreground">
            {h.blocked ? t("s5.reason.blocked") : t("s5.reason.openAllowed")}
          </p>
        </div>
      )}
    </div>
  );
}
