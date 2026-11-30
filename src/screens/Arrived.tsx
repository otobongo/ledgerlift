// S1 What arrived: one plain line on top, then two tabs. Summary answers five or six questions; Details holds what
// came in, open balances, load history, who decided and the balance.
import { useEffect, useRef } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePageTitle } from "@/components/app/placeholder";
import { PageHeader } from "@/components/app/page-header";
import { useAnswers, useArrival, useCurrentUser, useEngineData, useLoadState, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { migrationSummary } from "@/domain/migrationSummary";
import { nextOpen } from "@/domain/queue";
import { BalanceCheck, ExportRows, LoadHistory, MonthsLine, WhatCameIn, WhoDecided } from "@/components/screens/s0-s4/arrived-sections";
import { AccountBalancesSection, OpenItemsSections } from "@/components/screens/s0-s4/positions";
import { MigrationSummary, SECTION_ID, VIEW_PARAM } from "@/components/screens/s0-s4/migration-summary";
import { MissingKinds } from "@/components/screens/s0-s4/missing-kinds";
import { Notice } from "@/components/screens/s0-s4/shared";

/** Sits inside Details so it mounts with it: a summary link lands on its section (html keeps clear of the app bar). */
function FocusSection() {
  const { hash, key } = useLocation();
  useEffect(() => {
    const id = hash.slice(1);
    const target = Object.values(SECTION_ID).includes(id) ? document.getElementById(id) : null;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "start" });
  }, [hash, key]);
  return null;
}

export default function ArrivedScreen() {
  const t = useWords();
  usePageTitle("arrived");
  const arrival = useArrival();
  const queue = useQueue();
  const answers = useAnswers();
  const data = useEngineData();
  const user = useCurrentUser();
  const { missing } = useLoadState();
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  const asking = useRef<string | null>(null);
  useEffect(() => {
    asking.current = null;
  }, [params]);

  if (!arrival || !queue) {
    return (
      <div className="page-stack">
        <PageHeader title={t("screens.arrived")} />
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

  // The tab is in the URL; a role that reads at accounting depth starts on Details, every other role on Summary.
  const asked = params.get(VIEW_PARAM);
  const view = asked === "summary" || asked === "details" ? asked : accounting ? "details" : "summary";
  const setView = (v: string) => {
    // The tab reports a mouse press and its focus separately: one press is one step in the history.
    if (v === asking.current) return;
    asking.current = v;
    const next = new URLSearchParams(params);
    next.set(VIEW_PARAM, v);
    setParams(next);
  };
  return (
    <div className="page-stack">
      <PageHeader
        title={t("screens.arrived")}
        status={sentence}
        actions={
          working && open > 0 && target ? (
            <Button asChild>
              <Link to={pathFor("question", { id: target })}>{returning ? t("actions.continueQuestions") : t("actions.startQuestions")}</Link>
            </Button>
          ) : undefined
        }
      >
        {returning && stoppedTitle && (
          <p className="page-header-meta">
            {t("status.returning", { title: stoppedTitle })}{" "}
            {target && (
              <Link className="font-medium text-foreground underline underline-offset-[3px]" to={pathFor("question", { id: target })}>
                {t("actions.continue")}
              </Link>
            )}
          </p>
        )}
      </PageHeader>
      {arrival.anyLoadRunning && <Notice tone="notFinal">{t("status.arrived.running")}</Notice>}

      {missing.length > 0 && <MissingKinds missing={missing} />}
      <Tabs value={view} onValueChange={setView} className="gap-6">
        <TabsList variant="line" aria-label={t("s1.sum.tabsLabel")}>
          <TabsTrigger value="summary">{t("s1.sum.tab.summary")}</TabsTrigger>
          <TabsTrigger value="details">{t("s1.sum.tab.details")}</TabsTrigger>
        </TabsList>
        <TabsContent value="summary">
          <MigrationSummary rows={migrationSummary(arrival, working ? queue.progress : null)} />
        </TabsContent>
        <TabsContent value="details" className="page-stack">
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
          <LoadHistory a={arrival} defaultOpen={accounting || hash === `#${SECTION_ID.loads}`} />
          <FocusSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}
