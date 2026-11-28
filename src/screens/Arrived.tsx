// S1 What arrived: one plain line on top, then what came in, open balances, load history, who decided, balance.
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeading, usePageTitle } from "@/components/app/placeholder";
import { useAnswers, useArrival, useCurrentUser, useEngineData, useLoadState, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { nextOpen } from "@/domain/queue";
import { BalanceCheck, LoadHistory, MonthsLine, OpenBalances, WhatCameIn, WhoDecided } from "@/components/screens/s0-s4/arrived-sections";
import { MissingKinds } from "@/components/screens/s0-s4/missing-kinds";
import { Notice } from "@/components/screens/s0-s4/shared";

export default function ArrivedScreen() {
  const t = useWords();
  usePageTitle("arrived");
  const arrival = useArrival();
  const queue = useQueue();
  const answers = useAnswers();
  const data = useEngineData();
  const user = useCurrentUser();
  const { missing } = useLoadState();

  if (!arrival || !queue) {
    return (
      <div className="flex max-w-[1120px] flex-col gap-8">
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
  const open = queue.progress.open;
  let last: { seq: number; decisionId: string } | null = null;
  for (const s of answers?.byDecision.values() ?? []) if (s.latest && (!last || s.latest.seq > last.seq)) last = s.latest;
  const target = nextOpen(queue.groups, last?.decisionId ?? null);
  const returning = !!last && open > 0 && !!target;
  const stoppedTitle = returning ? data?.decisions.find((d) => d.id === target)?.title : undefined;

  const base = arrival.anyLoadRunning ? "running" : arrival.failedLoad ? (arrival.failedLoad.retryFinished ? "failedAndRetried" : "failedNotRetried") : "allLoaded";
  const sentence = [t(`s1.status.${base}`), working ? (open > 0 ? t("s1.status.waiting", { count: open }) : t("s1.status.noneWaiting")) : ""].filter(Boolean).join(" ");

  return (
    <div className="flex max-w-[1120px] flex-col gap-12">
      <header className="flex flex-col gap-4">
        <PageHeading>{t("screens.arrived")}</PageHeading>
        {returning && stoppedTitle && (
          <p className="text-sm text-muted-foreground">
            {t("status.returning", { title: stoppedTitle })}{" "}
            {target && (
              <Link className="font-medium text-foreground underline underline-offset-[3px]" to={pathFor("question", { id: target })}>
                {t("actions.continue")}
              </Link>
            )}
          </p>
        )}
        <p className="max-w-[40ch] text-[30px] leading-9 font-semibold tracking-[-0.02em]">{sentence}</p>
        {arrival.anyLoadRunning && <Notice tone="notFinal">{t("status.arrived.running")}</Notice>}
        {working && open > 0 && target && (
          <div>
            <Button asChild>
              <Link to={pathFor("question", { id: target })}>{returning ? t("actions.continueQuestions") : t("actions.startQuestions")}</Link>
            </Button>
          </div>
        )}
      </header>

      {missing.length > 0 && <MissingKinds missing={missing} />}
      <WhatCameIn a={arrival} />
      <MonthsLine a={arrival} />
      <OpenBalances a={arrival} />
      <LoadHistory a={arrival} defaultOpen={user?.role.defaultDepth === "accounting"} />
      <WhoDecided a={arrival} />
      <BalanceCheck a={arrival} />
    </div>
  );
}
