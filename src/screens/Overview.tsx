// S9 Managing director overview: did the move work, what needs you, then the details. One compact page,
// no personal data: partner names stay out of the "needs you" list, only the type and the amount.
import { Fragment } from "react";
import { Link } from "react-router-dom";
import { useAnswers, useArrival, useConfig, useCurrentUser, useEngineData, useFormat, useHandover, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { usePageTitle } from "@/components/app/placeholder";
import { Fig, MoneyList, PageSkeleton, Rich, ScreenH1, Section, StatusBadge, TABLE_WRAP } from "@/components/screens/s5-s9/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { questionTypeWords, type CustomerConfig } from "@/domain/config";
import { MoneyBag, fromJson } from "@/domain/money";
import { isAboveDirectorAmount } from "@/domain/rules";
import { showField } from "@/domain/visibility";

function joinMoney(list: ReturnType<MoneyBag["list"]>, fmt: ReturnType<typeof useFormat>, and: string) {
  return list.map((m) => fmt.money(m)).join(` ${and} `);
}

export default function OverviewScreen() {
  usePageTitle("overview");
  const t = useWords();
  const fmt = useFormat();
  const config = useConfig();
  const user = useCurrentUser();
  const answers = useAnswers();
  const data = useEngineData();
  const arrival = useArrival();
  const queue = useQueue();
  const h = useHandover();

  if (!answers || !data || !arrival || !queue || !h || !user) return <PageSkeleton />;

  const order = config.currencies.display.map((c) => c.code);
  const running = arrival.anyLoadRunning;
  const signed = !!answers.signedAt && !running;
  const progress = queue.progress;
  const full = config as unknown as CustomerConfig;
  const roleOf = (id: string | undefined) => (id ? config.roles[id]?.label ?? "" : "");

  // Questions above the director amount, grouped by type.
  const groups = new Map<string, { type: string; items: typeof queue.items; bag: MoneyBag }>();
  for (const i of queue.items) {
    if (i.answered || !isAboveDirectorAmount(i.decision, full)) continue;
    const g = groups.get(i.decision.type) ?? { type: i.decision.type, items: [], bag: new MoneyBag() };
    g.items.push(i);
    if (i.amount) g.bag.add(i.amount);
    groups.set(i.decision.type, g);
  }
  const typeOrder = config.ranking.typeOrder ?? [];
  const rank = (type: string) => (typeOrder.includes(type) ? typeOrder.indexOf(type) : typeOrder.length);
  const grouped = [...groups.values()].sort((a, b) => rank(a.type) - rank(b.type) || a.type.localeCompare(b.type));
  const line = fmt.money(fromJson(config.thresholds.directorListAmount));

  const and = t("s59.and");
  const openMoney = joinMoney(progress.openAmount, fmt, and);
  const advisorLine = answers.openedAt
    ? t("s9.advisor.opened", { date: fmt.date(answers.handedOverAt!), opened: fmt.date(answers.openedAt) })
    : answers.handedOverAt
      ? t("s9.advisor.handed", { date: fmt.date(answers.handedOverAt) })
      : t("s9.advisor.notHanded");
  const receivables = arrival.openTotals.receivables;
  const payables = arrival.openTotals.payables;
  const failed = arrival.failedLoad;
  const loadBase = running ? "running" : failed ? (failed.retryFinished ? "allLoaded" : "failedNotRetried") : "allLoaded";
  const loadsLine = t(`s1.status.${loadBase}`);
  // One sentence: did the move work, with its reason. A failed load that was redone is not told here (decisions, 2026-11-28).
  const headlineKey = running
    ? "running"
    : loadBase === "failedNotRetried"
      ? "loadNotRedone"
      : !arrival.balance.balanced
        ? "notBalanced"
        : signed
          ? "signed"
          : progress.open > 0
            ? "notYetOpen"
            : "notYetReady";
  const partnerOf = (id: string | null) => {
    const p = data.partners.find((x) => x.id === id);
    if (!p) return "";
    const v = showField(full, user.roleId, "partnerName", p.name);
    return v.access === "hide" ? "" : v.text;
  };
  const questionName = (i: (typeof queue.items)[number]) => {
    const type = questionTypeWords(config.words, i.decision.type).label;
    const partner = partnerOf(i.partnerId);
    return partner ? `${type} · ${partner}` : type;
  };
  const sortedCurrencies = (list: typeof receivables) => [...list].sort((a, b) => order.indexOf(a.currency) - order.indexOf(b.currency));

  return (
    <div className="flex max-w-[880px] flex-col gap-10">
      <header className="flex flex-col gap-3">
        <ScreenH1>{t("screens.overview")}</ScreenH1>
        <p role="status" className="max-w-[40ch] text-[30px] leading-9 font-semibold tracking-[-0.02em]">
          {t(`s9.headline.${headlineKey}`)}
        </p>
        <p className="max-w-[65ch] text-base leading-6">
          {signed
            ? t("status.signedSentence", { date: fmt.date(answers.signedAt!), role: roleOf(answers.signedBy?.role) })
            : progress.open > 0
              ? t("s9.openSentence", { count: progress.open, amount: openMoney || t("s59.noAmount") })
              : t("status.notYetSentence")}
          {signed && ` ${progress.open > 0 ? t("s9.signedOpen", { count: progress.open, amount: openMoney }) : t("s9.signedNoneOpen")}`}
        </p>
        {running && (
          <Alert className="border-dashed border-not-final-edge text-not-final">
            <AlertDescription className="flex items-center gap-2 text-not-final">
              <StatusBadge tone="notFinal">{t("status.notFinal")}</StatusBadge>
              {t("s9.running")}
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-4">
          {signed ? (
            <Button asChild>
              <Link to={pathFor("signed", { n: 1 })}>{t("actions.openSigned")}</Link>
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">{t("s9.nothingSigned")}</p>
          )}
        </div>
      </header>

      <Section id="left" title={t("s9.left.title")}>
        <dl className="grid grid-cols-[minmax(0,14rem)_1fr] gap-x-6 gap-y-2">
          <dt className="text-muted-foreground">{t("s9.left.questions")}</dt>
          <dd className="tabular-nums">
            {progress.open > 0 ? <Rich text={t("s9.left.questionsValue")} slots={{ n: fmt.count(progress.open), amount: openMoney || t("s59.noAmount") }} /> : t("s9.left.none")}
          </dd>
          <dt className="text-muted-foreground">{t("s9.left.advisor")}</dt>
          <dd>{advisorLine}</dd>
        </dl>
      </Section>

      <Section id="needs-you" title={t("s9.needs.title", { amount: line })}>
        {grouped.length === 0 ? (
          <p className="text-muted-foreground">{t("s9.needs.none", { amount: line })}</p>
        ) : (
          <>
            <div className={TABLE_WRAP}>
              <Table className="stack-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("s9.needs.type")}</TableHead>
                    <TableHead className="text-right">{t("status.open")}</TableHead>
                    <TableHead className="text-right">{t("s59.col.amount")}</TableHead>
                    <TableHead>{t("queue.canChangeVat")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {grouped.map((g) => (
                    <Fragment key={g.type}>
                      <TableRow className="bg-muted/40">
                        <TableCell data-label={t("s9.needs.type")} className="font-semibold whitespace-normal">{questionTypeWords(config.words, g.type).label}</TableCell>
                        <TableCell data-label={t("status.open")} className="text-right tabular-nums font-semibold">{fmt.count(g.items.length)}</TableCell>
                        <TableCell data-label={t("s59.col.amount")} className="text-right tabular-nums font-semibold">{joinMoney(g.bag.list(order), fmt, and) || t("queue.noAmount")}</TableCell>
                        <TableCell data-label={t("queue.canChangeVat")}>{g.items.some((i) => i.canChangeVat) ? t("s59.yes") : t("s59.no")}</TableCell>
                      </TableRow>
                      {g.items.map((i) => (
                        <TableRow key={i.decision.id}>
                          <TableCell data-label={t("s9.needs.type")} className="pl-6 whitespace-normal text-muted-foreground">{questionName(i)}</TableCell>
                          <TableCell />
                          <TableCell data-label={t("s59.col.amount")} className="text-right tabular-nums">
                            {i.amount ? <Fig trace={`decision:${i.decision.id}`} label={questionName(i)}>{fmt.money(i.amount)}</Fig> : t("queue.noAmount")}
                          </TableCell>
                          <TableCell data-label={t("queue.canChangeVat")}>{i.canChangeVat ? t("s59.yes") : t("s59.no")}</TableCell>
                        </TableRow>
                      ))}
                    </Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="max-w-[65ch] text-sm text-muted-foreground">{t("s9.needs.hint")}</p>
          </>
        )}
      </Section>

      <Separator />

      <Section id="details" title={t("s9.details.title")}>
        <dl className="grid grid-cols-[minmax(0,14rem)_1fr] gap-x-6 gap-y-3">
          <dt className="text-muted-foreground">{t("checks.questions")}</dt>
          <dd className="tabular-nums">{t("s9.details.of", { a: fmt.count(progress.answered), b: fmt.count(progress.total) })}</dd>
          <dt className="text-muted-foreground">{t("checks.booksBalance")}</dt>
          <dd>
            <Fig trace="total:balance" label={t("checks.booksBalance")}>
              {arrival.balance.balanced ? t("status.balanced") : t("status.notBalanced")}
            </Fig>
          </dd>
          <dt className="text-muted-foreground">{t("s9.details.receivables")}</dt>
          <dd>
            <MoneyList list={sortedCurrencies(receivables)} trace={(c) => `total:open-receivables:${c}`} label={t("s9.details.receivables")} />
            {receivables.length > 1 && <span className="text-muted-foreground"> {t("s9.details.neverAdded")}</span>}
          </dd>
          <dt className="text-muted-foreground">{t("s9.details.payables")}</dt>
          <dd>
            <MoneyList list={sortedCurrencies(payables)} trace={(c) => `total:open-payables:${c}`} label={t("s9.details.payables")} />
            {payables.length > 1 && <span className="text-muted-foreground"> {t("s9.details.neverAdded")}</span>}
          </dd>
          <dt className="text-muted-foreground">{t("s9.details.bank")}</dt>
          <dd className="tabular-nums">
            {arrival.bank.unmatched > 0 ? (
              <Rich
                text={t("s9.details.bankValue")}
                slots={{
                  a: fmt.count(arrival.bank.matched),
                  b: fmt.count(arrival.bank.loaded),
                  unmatched: <Fig trace="total:bank-unmatched" label={t("s59.l.bankUnmatched")}>{fmt.count(arrival.bank.unmatched)}</Fig>,
                }}
              />
            ) : (
              t("s9.details.of", { a: fmt.count(arrival.bank.matched), b: fmt.count(arrival.bank.loaded) })
            )}
          </dd>
          <dt className="text-muted-foreground">{t("checks.loadsFinished")}</dt>
          <dd>{loadsLine}</dd>
        </dl>
      </Section>
    </div>
  );
}
