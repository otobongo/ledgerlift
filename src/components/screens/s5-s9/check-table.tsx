// The check table shared by S5 (before hand-over) and S7 (as signed). One row per check from useHandover().
import { useFormat, useWords } from "@/app/data";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { abs, sub, type Money } from "@/domain/money";
import type { Check, HandoverReport } from "@/domain/handover";
import { Fact, Facts, Fig, MoneyList, QuestionsLink, Rich, StatusBadge, TABLE_WRAP, type Tone } from "./ui";

function statusWord(t: (k: string) => string, c: Check): string {
  if (c.id === "booksBalance") return c.status === "verified" ? t("status.balanced") : t("status.notBalanced");
  if (c.id === "loadsFinished") return c.status === "verified" ? t("status.finished") : t("s59.status.notFinished");
  if (c.id === "unreviewed") return c.status === "verified" ? t("s59.status.clear") : t("s59.status.listed");
  return c.status === "verified" ? t("s59.status.clear") : t("status.attention");
}

function Found({ check: c }: { check: Check }) {
  const t = useWords();
  const fmt = useFormat();
  const f = c.figures;
  const n = (k: string) => f[k] as number;
  const ml = (k: string) => f[k] as Money[];
  switch (c.id) {
    case "booksBalance": {
      const debits = f.debits as Money;
      const credits = f.credits as Money;
      const slots = {
        debits: <Fig trace="total:balance" label={t("s59.l.debits")}>{fmt.money(debits)}</Fig>,
        credits: <Fig trace="total:balance" label={t("s59.l.credits")}>{fmt.money(credits)}</Fig>,
        difference: <Fig trace="total:balance" label={t("s59.l.difference")}>{fmt.money(sub(debits, credits))}</Fig>,
      };
      return <Rich text={f.balanced ? t("s59.found.balance") : t("s59.found.balanceOff")} slots={slots} />;
    }
    case "loadsFinished": {
      if (n("unfinished") > 0) {
        const un = c.trace ? <Fig trace={c.trace} label={t("s59.l.unfinishedLoads")}>{fmt.count(n("unfinished"))}</Fig> : fmt.count(n("unfinished"));
        return <Rich text={t("s59.found.loadsUnfinished")} slots={{ unfinished: un, loads: fmt.count(n("loads")) }} />;
      }
      if (f.failedAndRedone && c.trace) {
        return <Rich text={t("s59.found.loadsRedone")} slots={{ loads: fmt.count(n("loads")), failed: <Fig trace={c.trace} label={t("s59.l.failedLoad")}>{t("s59.found.failedRedone")}</Fig> }} />;
      }
      return <Rich text={t("s59.found.loadsDone")} slots={{ loads: fmt.count(n("loads")) }} />;
    }
    case "bankMatched": {
      if (n("unmatched") === 0) return <Rich text={t("s59.found.bankAll")} slots={{ matched: fmt.count(n("matched")) }} />;
      const trace = () => "total:bank-unmatched";
      return (
        <Rich
          text={t("s59.found.bank")}
          slots={{
            matched: fmt.count(n("matched")),
            unmatched: <Fig trace="total:bank-unmatched" label={t("s59.l.bankUnmatched")}>{fmt.count(n("unmatched"))}</Fig>,
            moneyIn: <MoneyList list={ml("unmatchedIn")} trace={trace} label={t("s59.l.bankUnmatchedIn")} empty={t("s59.none")} />,
            moneyOut: <MoneyList list={ml("unmatchedOut").map(abs)} trace={trace} label={t("s59.l.bankUnmatchedOut")} empty={t("s59.none")} />,
          }}
        />
      );
    }
    case "questions": {
      if (n("open") === 0) return <Rich text={t("s59.found.questionsDone")} slots={{ answered: fmt.count(n("answered")) }} />;
      return (
        <Rich
          text={t("s59.found.questions")}
          slots={{
            answered: fmt.count(n("answered")),
            open: <QuestionsLink label={t("s59.l.openQuestions")}>{fmt.count(n("open"))}</QuestionsLink>,
            amount: (
              <QuestionsLink label={t("s59.l.openAmount")}>
                <MoneyList list={ml("openAmount")} />
              </QuestionsLink>
            ),
          }}
        />
      );
    }
    case "vat": {
      if (n("open") === 0) return <>{t("s59.found.vatNone")}</>;
      return <Rich text={t("s59.found.vat")} slots={{ n: <QuestionsLink label={t("s59.l.vatQuestions")}>{fmt.count(n("open"))}</QuestionsLink> }} />;
    }
    case "unreviewed":
      return (
        <div className="flex flex-col gap-1">
          <Facts>
            <Fact label={t("s59.found.modelBookings")}>
              <Fig trace="total:unreviewed-model" label={t("s59.l.modelBookings")}>{fmt.count(n("model"))}</Fig>
            </Fact>
            <Fact label={t("s59.found.approximateMatches")}>
              <Fig trace="total:approximate-matches" label={t("s59.l.approxMatches")}>{fmt.count(n("approximate"))}</Fig>
            </Fact>
          </Facts>
          <p className="text-muted-foreground">{t("s59.found.unreviewedNote")}</p>
        </div>
      );
  }
}

export function CheckTable({ report }: { report: HandoverReport }) {
  const t = useWords();
  return (
    <div className={TABLE_WRAP}>
      <Table className="stack-table">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[28%]">{t("s59.col.check")}</TableHead>
            <TableHead className="w-[16%]">{t("s59.col.status")}</TableHead>
            <TableHead>{t("s59.col.found")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {report.checks.map((c) => (
            <TableRow key={c.id}>
              <TableCell data-label={t("s59.col.check")} className="font-medium whitespace-normal">{t(`checks.${c.id}`)}</TableCell>
              <TableCell data-label={t("s59.col.status")}>
                <StatusBadge tone={c.status as Tone}>{statusWord(t, c)}</StatusBadge>
              </TableCell>
              <TableCell data-label={t("s59.col.found")} className="whitespace-normal">
                <Found check={c} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
