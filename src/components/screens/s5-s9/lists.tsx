// Lists the screens share: "Not checked here", the changes since hand-over, and the engine decisions that were
// never sent for review (with how sure each one is).
import { Link } from "react-router-dom";
import { Copy, Cpu, EqualApproximately, FileText, Receipt, Scale, type LucideIcon } from "lucide-react";
import { useArrival, useConfig, useEngineData, useFormat, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { HandoverReport } from "@/domain/handover";
import type { EngineData } from "@/domain/types";
import type { ChangeRow } from "./facts";
import { MaskedField } from "./masked-field";
import { NoteCell } from "./note-cell";
import { Fig, IconList, Rich, ShowAll, TABLE_WRAP, useLimit } from "./ui";

/** One icon per kind of thing that is not checked here. */
const NOT_CHECKED_ICONS: Record<string, LucideIcon> = {
  openingBalances: Scale,
  filedVatReturns: Receipt,
  originalDocuments: FileText,
  removedDuplicates: Copy,
};

export function NotChecked({ report }: { report: HandoverReport }) {
  const t = useWords();
  const fmt = useFormat();
  const arrival = useArrival();
  return (
    <IconList
      items={report.notChecked.map((k) => ({
        key: k,
        Icon: NOT_CHECKED_ICONS[k] ?? FileText,
        content:
          k === "removedDuplicates" && arrival ? (
            <Rich
              text={t("s59.labelValue")}
              slots={{
                label: t("notChecked.removedDuplicates"),
                value: (
                  <Rich
                    text={t("s59.rows")}
                    slots={{ n: <Fig trace="total:duplicates-removed" label={t("s59.l.duplicates")}>{fmt.count(arrival.rows.duplicatesRemoved)}</Fig> }}
                  />
                ),
              }}
            />
          ) : (
            t(`notChecked.${k}`)
          ),
      }))}
    />
  );
}

export function ChangesTable({ rows }: { rows: ChangeRow[] }) {
  const t = useWords();
  const fmt = useFormat();
  const config = useConfig();
  const who = (id: string) => config.users.find((u) => u.id === id)?.name ?? id;
  return (
    <div className={TABLE_WRAP}>
      <Table className="stack-table">
        <TableHeader>
          <TableRow>
            <TableHead>{t("s59.col.question")}</TableHead>
            <TableHead>{t("s59.col.was")}</TableHead>
            <TableHead>{t("s59.col.now")}</TableHead>
            <TableHead>{t("s59.col.changedBy")}</TableHead>
            <TableHead>{t("s59.col.when")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.decisionId}>
              <TableCell data-label={t("s59.col.question")} className="max-w-[320px] whitespace-normal">
                <Link to={pathFor("question", { id: r.decisionId })} className="underline underline-offset-[3px]">
                  {r.title}
                </Link>
              </TableCell>
              <TableCell data-label={t("s59.col.was")} className="whitespace-normal text-muted-foreground line-through">{r.was ?? t("status.open")}</TableCell>
              <TableCell data-label={t("s59.col.now")} className="whitespace-normal">{r.now ?? t("status.open")}</TableCell>
              <TableCell data-label={t("s59.col.changedBy")}>{who(r.userId)}</TableCell>
              <TableCell data-label={t("s59.col.when")} className="tabular-nums">{fmt.dateTime(r.at)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

interface Unreviewed {
  by: "model" | "approximate";
  recordId: string;
  trace: string;
  what: string;
  whatDetail: string;
  confidence: number;
  band: string;
  /** Bank detail of the partner: record and data field for reveal, plus the (masked) value. */
  bank: { record: string; field: string; value: string | undefined } | null;
}

export function unreviewedRows(report: HandoverReport, data: EngineData): Unreviewed[] {
  const inv = new Map(data.invoices.map((i) => [i.id, i]));
  const tx = new Map(data.bankTransactions.map((x) => [x.id, x]));
  const partner = new Map(data.partners.map((p) => [p.id, p]));
  const rows: Unreviewed[] = [];
  for (const m of report.unreviewed.model) {
    const i = inv.get(m.invoiceId);
    const p = i ? partner.get(i.partner_id) : undefined;
    rows.push({
      by: "model",
      recordId: m.invoiceId,
      trace: `invoice:${m.invoiceId}`,
      what: i?.classification.account ?? "",
      whatDetail: i?.classification.account_name ?? "",
      confidence: m.confidence,
      band: m.band,
      bank: p ? { record: `partner:${p.id}`, field: "iban", value: p.iban } : null,
    });
  }
  for (const m of report.unreviewed.approximate) {
    const x = tx.get(m.transactionId);
    rows.push({
      by: "approximate",
      recordId: m.transactionId,
      trace: `transaction:${m.transactionId}`,
      what: x?.match?.invoices.join(", ") ?? "",
      whatDetail: "",
      confidence: m.confidence,
      band: m.band,
      bank: x ? { record: `transaction:${x.id}`, field: "counterparty_iban", value: x.counterparty_iban } : null,
    });
  }
  return rows.sort((a, b) => a.confidence - b.confidence || a.recordId.localeCompare(b.recordId));
}

/** The engine decisions the finance lead did not review. With `advisor`, adds the partner bank (masked) and a note. */
export function UnreviewedTable({ report, advisor = false }: { report: HandoverReport; advisor?: boolean }) {
  const t = useWords();
  const fmt = useFormat();
  const config = useConfig();
  const data = useEngineData();
  const { limit, showAll } = useLimit(15);
  if (!data) return null;
  const rows = unreviewedRows(report, data);
  if (!rows.length) return <p className="text-muted-foreground">{t("s59.u.none")}</p>;
  const line = config.thresholds.reviewLine;
  return (
    <div className="flex flex-col gap-3">
      <div className={TABLE_WRAP}>
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead>{t("s59.u.decidedBy")}</TableHead>
              <TableHead>{t("s59.u.record")}</TableHead>
              <TableHead>{t("s59.u.what")}</TableHead>
              <TableHead>{t("s59.u.sure")}</TableHead>
              <TableHead>{t("s59.u.line")}</TableHead>
              {advisor && <TableHead>{t("s59.u.bank")}</TableHead>}
              {advisor && <TableHead>{t("s59.col.note")}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, limit).map((r) => (
              <TableRow key={`${r.by}:${r.recordId}`}>
                <TableCell data-label={t("s59.u.decidedBy")}>
                  <span className="inline-flex items-center gap-1.5">
                    {r.by === "model" ? <Cpu className="size-4" aria-hidden /> : <EqualApproximately className="size-4" aria-hidden />}
                    {r.by === "model" ? t("decidedBy.model") : t("decidedBy.approximate")}
                  </span>
                </TableCell>
                <TableCell data-label={t("s59.u.record")} className="font-mono text-[13px]">
                  <Fig trace={r.trace} label={r.recordId}>{r.recordId}</Fig>
                </TableCell>
                <TableCell data-label={t("s59.u.what")} className="whitespace-normal">
                  <span className="font-mono text-[13px]">{r.what}</span> {r.whatDetail}
                </TableCell>
                <TableCell data-label={t("s59.u.sure")} className="whitespace-normal">
                  <Rich
                    text={t("s59.u.sureValue")}
                    slots={{
                      value: <Fig trace={r.trace} label={t("s59.l.confidence", { id: r.recordId })}>{fmt.confidence(r.confidence)}</Fig>,
                      band: t(`confidenceBands.${r.band}`),
                    }}
                  />
                </TableCell>
                <TableCell data-label={t("s59.u.line")} className="whitespace-normal text-muted-foreground">
                  {r.confidence >= line ? t("s59.u.atOrAbove", { line: fmt.confidence(line) }) : t("s59.u.below", { line: fmt.confidence(line) })}
                </TableCell>
                {advisor && (
                  <TableCell data-label={t("s59.u.bank")}>
                    {r.bank ? <MaskedField record={r.bank.record} dataField={r.bank.field} configField="iban" value={r.bank.value} /> : t("trace.notInData")}
                  </TableCell>
                )}
                {advisor && (
                  <TableCell data-label={t("s59.col.note")}>
                    <NoteCell figure={r.trace} label={r.recordId} />
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ShowAll total={rows.length} limit={limit} onClick={showAll} />
    </div>
  );
}
