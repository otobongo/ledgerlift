// S1 What arrived: one plain line on top, then what came in, open balances, load history, who decided, balance.
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeading, usePageTitle } from "@/components/app/placeholder";
import { useAnswers, useArrival, useCurrentUser, useEngineData, useFormat, useLoadState, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { nextOpen } from "@/domain/queue";
import { BalanceCheck, ExportRows, LoadHistory, MonthsLine, WhatCameIn, WhoDecided } from "@/components/screens/s0-s4/arrived-sections";
import { AccountBalancesSection, OpenItemsSections } from "@/components/screens/s0-s4/positions";
import { Fact, Facts, QuestionsLink, StatusBand, StatusSentence } from "@/components/screens/s5-s9/ui";
import { MissingKinds } from "@/components/screens/s0-s4/missing-kinds";
import { Fig, Notice } from "@/components/screens/s0-s4/shared";

export default function ArrivedScreen() {
  const t = useWords();
  const f = useFormat();
  usePageTitle("arrived");
  const arrival = useArrival();
  const queue = useQueue();
  const answers = useAnswers();
  const data = useEngineData();
  const user = useCurrentUser();
  const { missing } = useLoadState();

  if (!arrival || !queue) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeading>{t("screens.arrived")}</PageHeading>
        {missing.length ? (
          <MissingKinds missing={missing} />
        ) : (
          <div aria-busy="true" className="flex flex-col gap-4">
            <span className="sr-only">{t("app.loading")}</span>
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}
      </div>
    );
  }

  const working = !!user?.role.screens.includes("questions");
  const accounting = user?.role.defaultDepth === "accounting";
  const open = queue.progress.open;
  let last: { seq: number; decisionId: string } | null = null;
  for (const s of answers?.byDecision.values() ?? []) if (s.latest && (!last || s.latest.seq > last.seq)) last = s.latest;
  const target = nextOpen(queue.groups, last?.decisionId ?? null);
  const returning = !!last && open > 0 && !!target;
  const stoppedTitle = returning ? data?.decisions.find((d) => d.id === target)?.title : undefined;

  const base = arrival.anyLoadRunning ? "running" : arrival.failedLoad ? (arrival.failedLoad.retryFinished ? "failedAndRetried" : "failedNotRetried") : "allLoaded";
  const sentence = [t(`s1.status.${base}`), working ? (open > 0 ? t("s1.status.waiting", { count: open }) : t("s1.status.noneWaiting")) : ""].filter(Boolean).join(" ");

  const unmatched = arrival.bank.unmatched;
  return (
    <div className="flex flex-col gap-6">
      <PageHeading>{t("screens.arrived")}</PageHeading>
      <StatusBand>
        {returning && stoppedTitle && (
          <p className="text-muted-foreground">
            {t("status.returning", { title: stoppedTitle })}{" "}
            {target && (
              <Link className="font-medium text-foreground underline underline-offset-[3px]" to={pathFor("question", { id: target })}>
                {t("actions.continue")}
              </Link>
            )}
          </p>
        )}
        <StatusSentence>{sentence}</StatusSentence>
        {arrival.anyLoadRunning && <Notice tone="notFinal">{t("status.arrived.running")}</Notice>}
        {working && open > 0 && target && (
          <div>
            <Button asChild>
              <Link to={pathFor("question", { id: target })}>{returning ? t("actions.continueQuestions") : t("actions.startQuestions")}</Link>
            </Button>
          </div>
        )}
        <Facts>
          <Fact label={t("s1.fact.unmatched")}>
            {unmatched > 0 ? (
              <Fig trace="total:bank-unmatched" label={t("s1.fact.unmatched")}>
                {f.count(unmatched)}
              </Fig>
            ) : (
              f.count(unmatched)
            )}
          </Fact>
          {working && (
            <Fact label={t("s1.fact.open")}>
              <QuestionsLink label={t("s59.l.openQuestions")}>{f.count(open)}</QuestionsLink>
            </Fact>
          )}
        </Facts>
      </StatusBand>

      {missing.length > 0 && <MissingKinds missing={missing} />}
      <div className="@container">
        <div className="grid gap-6 @[1040px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] @[1040px]:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            <WhatCameIn a={arrival}>
              <MonthsLine a={arrival} />
            </WhatCameIn>
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <ExportRows a={arrival} />
            <BalanceCheck a={arrival} />
          </div>
        </div>
      </div>
      {/* Wide tables span the full content width: the side column gives way, not the data (ERP review 1.1). */}
      <WhoDecided a={arrival} />
      <OpenItemsSections defaultOpen={accounting} />
      <AccountBalancesSection defaultOpen={accounting} />
      <LoadHistory a={arrival} defaultOpen={accounting} />
    </div>
  );
}
