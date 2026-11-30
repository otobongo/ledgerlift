// S1 Summary tab: one table of questions, plain answers and a status word. The logic is in domain/migrationSummary.
import { Link, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFormat, useWords } from "@/app/data";
import type { SummaryPhrase, SummaryRow, SummarySection, SummarySlot } from "@/domain/migrationSummary";
import { MoneyList, QuestionsLink } from "@/components/screens/s5-s9/ui";
import { Fig, SectionHeading, StateWord, fill } from "./shared";

export const VIEW_PARAM = "view";

/** Ids of the Details sections the summary links to; each is focusable. */
export const SECTION_ID: Record<SummarySection, string> = { rows: "s1-rows", loads: "s1-loads", balance: "s1-balance", decided: "s1-decided" };

function Phrase({ phrase }: { phrase: SummaryPhrase }) {
  const t = useWords();
  const text = t(`s1.sum.${phrase.key}`, phrase.count === undefined ? {} : { count: phrase.count });
  return <>{fill(text, Object.fromEntries(Object.entries(phrase.slots).map(([name, slot]) => [name, <Slot key={name} slot={slot} />])))}</>;
}

function Slot({ slot }: { slot: SummarySlot }) {
  const t = useWords();
  const f = useFormat();
  if (slot.type === "phrase") return <Phrase phrase={slot.phrase} />;
  if (slot.type === "moneys") return <MoneyList list={slot.list} {...(slot.trace ? { trace: (c: string) => `${slot.trace}${c}` } : {})} {...(slot.label ? { label: t(`s1.sum.label.${slot.label}`) } : {})} />;
  const text = slot.type === "money" ? f.money(slot.value) : f.count(slot.value);
  if (slot.type === "count" && slot.questions) return <QuestionsLink label={t("s59.l.openQuestions")}>{text}</QuestionsLink>;
  if (!slot.trace) return <span className="tabular-nums">{text}</span>;
  return (
    <Fig trace={slot.trace} label={slot.label ? t(`s1.sum.label.${slot.label}`, slot.type === "money" ? { amount: text } : { count: text }) : text}>
      {text}
    </Fig>
  );
}

/** Opens Details at one section, keeping the other query parameters. */
function SectionLink({ section, children }: { section: SummarySection; children: ReactNode }) {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set(VIEW_PARAM, "details");
  return (
    <Link
      to={{ search: `?${params}`, hash: `#${SECTION_ID[section]}` }}
      className="inline-flex min-h-6 items-center rounded-sm text-[13px] leading-5 text-muted-foreground underline decoration-1 underline-offset-[3px] hover:text-foreground focus-visible:text-foreground pointer-coarse:min-h-11"
    >
      {children}
    </Link>
  );
}

export function MigrationSummary({ rows, id = "s1-summary", title, note }: { rows: SummaryRow[]; id?: string; title?: string; note?: string }) {
  const t = useWords();
  return (
    <section aria-labelledby={id} className="surface flex flex-col gap-4">
      <SectionHeading id={id}>{title ?? t("s1.sum.title")}</SectionHeading>
      <Table className="stack-table">
        <TableHeader>
          <TableRow>
            <TableHead>{t("s1.sum.col.question")}</TableHead>
            <TableHead>{t("s1.sum.col.answer")}</TableHead>
            <TableHead>{t("s1.sum.col.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id} data-row={r.id}>
              <TableCell data-label={t("s1.sum.col.question")} className="min-w-[22ch] align-top font-medium">
                {t(`s1.sum.q.${r.id}`)}
              </TableCell>
              <TableCell data-label={t("s1.sum.col.answer")} className="w-full align-top whitespace-normal">
                <p className="max-w-[65ch] leading-[22px]">
                  {r.answer.map((p, i) => (
                    <span key={i}>
                      {i > 0 && " "}
                      <Phrase phrase={p} />
                    </span>
                  ))}
                </p>
                {r.section && <SectionLink section={r.section}>{t(`s1.sum.link.${r.section}`)}</SectionLink>}
              </TableCell>
              <TableCell data-label={t("s1.sum.col.status")} className="align-top">
                {r.tone && r.status ? <StateWord tone={r.tone}>{t(r.status)}</StateWord> : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-sm text-muted-foreground">{note ?? t("s1.sum.notChecked")}</p>
    </section>
  );
}
