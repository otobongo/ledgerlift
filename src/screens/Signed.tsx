// S7 Signed version: read-only. Who signed and when, what was still open, the books as signed, notes after sign-off.
import { Link, useParams } from "react-router-dom";
import { useAnswers, useConfig, useCurrentUser, useEngineData, useFormat, useHandover, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { usePageTitle } from "@/components/app/placeholder";
import { CheckTable } from "@/components/screens/s5-s9/check-table";
import { byAmountDesc } from "@/components/screens/s5-s9/facts";
import { Fig, MoneyList, PageSkeleton, Rich, ScreenH1, Section, ShowAll, StatusBadge, TABLE_WRAP, useLimit } from "@/components/screens/s5-s9/ui";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function SignedScreen() {
  usePageTitle("signed");
  const t = useWords();
  const fmt = useFormat();
  const config = useConfig();
  const { n } = useParams();
  const h = useHandover();
  const answers = useAnswers();
  const data = useEngineData();
  const queue = useQueue();
  const user = useCurrentUser();
  const { limit, showAll } = useLimit(15);

  if (!h || !answers || !data || !queue || !user) return <PageSkeleton />;
  const back = pathFor(user.role.landing);

  // Only one version exists: the signed one. Anything else is said plainly.
  if (!answers.signedAt || (n && n !== "1")) {
    return (
      <div className="flex max-w-[65ch] flex-col gap-3">
        <ScreenH1>{t("screens.signed")}</ScreenH1>
        <p>{answers.signedAt ? t("s7.noVersion", { n: n ?? "" }) : t("s7.notSigned")}</p>
        <Link to={answers.signedAt ? pathFor("signed", { n: 1 }) : back} className="w-fit font-medium underline underline-offset-[3px]">
          {answers.signedAt ? t("actions.openSigned") : t("actions.back")}
        </Link>
      </div>
    );
  }

  const signer = answers.signedBy;
  const signerName = config.users.find((u) => u.id === signer?.userId)?.name ?? "";
  const roleLabel = (signer && config.roles[signer.role]?.label) ?? "";
  const open = byAmountDesc(queue.items.filter((i) => !i.answered), config.currencies.display.map((c) => c.code));
  const partnerName = (id: string | null) => (id ? data.partners.find((p) => p.id === id)?.name : undefined);
  const noteWho = (id: string) => config.users.find((u) => u.id === id)?.name ?? id;

  return (
    <div className="flex max-w-[1120px] flex-col gap-12">
      <header className="flex flex-col gap-3">
        <ScreenH1>{t("screens.signed")}</ScreenH1>
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge tone="verified">{t("s7.readOnly")}</StatusBadge>
          <p className="text-base leading-6">
            {t("s7.signedOn", { date: fmt.date(answers.signedAt), time: fmt.time(answers.signedAt), name: signerName, role: roleLabel })}
          </p>
        </div>
        <p className="max-w-[65ch] text-sm text-muted-foreground">{t("status.frozen")}</p>
      </header>

      <Section id="still-open" title={t("s7.open.title")}>
        {open.length === 0 ? (
          <p className="text-muted-foreground">{t("s6.open.none")}</p>
        ) : (
          <>
            <p className="max-w-[65ch]">
              <Rich text={t("s7.open.total", { count: open.length })} slots={{ n: fmt.count(open.length), amount: <MoneyList list={queue.progress.openAmount} /> }} />
            </p>
            <div className={TABLE_WRAP}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("s59.col.question")}</TableHead>
                    <TableHead>{t("s59.col.partner")}</TableHead>
                    <TableHead className="text-right">{t("s59.col.amount")}</TableHead>
                    <TableHead>{t("queue.canChangeVat")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {open.slice(0, limit).map((i) => (
                    <TableRow key={i.decision.id}>
                      <TableCell className="max-w-[360px] whitespace-normal">{i.decision.title}</TableCell>
                      <TableCell className="max-w-[220px] truncate" title={partnerName(i.partnerId) ?? ""}>
                        {partnerName(i.partnerId) ?? t("queue.noPartner")}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {i.amount ? <Fig trace={`decision:${i.decision.id}`} label={i.decision.id}>{fmt.money(i.amount)}</Fig> : t("queue.noAmount")}
                      </TableCell>
                      <TableCell>{i.canChangeVat ? t("s59.yes") : t("s59.no")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ShowAll total={open.length} limit={limit} onClick={showAll} />
          </>
        )}
      </Section>

      <Section id="books" title={t("s7.books.title")}>
        <CheckTable report={h} />
      </Section>

      <Section id="notes" title={t("s7.notes.title")} hint={t("s7.notes.hint")}>
        {answers.notesAfterSignOff.length === 0 ? (
          <p className="text-muted-foreground">{t("s7.notes.none")}</p>
        ) : (
          <ul className="flex max-w-[80ch] flex-col divide-y rounded-lg border">
            {answers.notesAfterSignOff.map((note) => (
              <li key={note.id} className="flex flex-col gap-1 p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  {t("queue.fromAdvisor")}: {noteWho(note.userId)}, {fmt.dateTime(note.at)}
                </p>
                <p>{note.text}</p>
                <p className="text-sm">
                  <Fig trace={note.figure} label={note.figure}>
                    <span className="font-mono text-[13px]">{note.figure}</span>
                  </Fig>
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
