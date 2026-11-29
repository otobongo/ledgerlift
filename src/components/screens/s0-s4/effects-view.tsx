// S3 "What this changes": a preview of one answer, per question type, with the headline figure that moves.
import type { ReactNode } from "react";
import { useFormat, useWords } from "@/app/data";
import type { AnswerEffect, Move } from "@/domain/effects";
import type { Money } from "@/domain/money";
import { Fig, MoneyFig, SectionHeading, StateWord, fill, moneyText } from "./shared";

const OLD = "text-muted-foreground line-through";
const NEW = "font-medium text-changed";

function MoveLine({ m, effect, partnerName }: { m: Move; effect: AnswerEffect; partnerName: (id: string) => string }) {
  const t = useWords();
  const f = useFormat();
  const inv = (id: string) => (
    <Fig trace={`invoice:${id}`} label={t("s3.label.invoice", { id })} className="font-mono text-[13px]">
      {id}
    </Fig>
  );
  const tx = (id: string) => (
    <Fig trace={`transaction:${id}`} label={t("s3.label.transaction", { id })} className="font-mono text-[13px]">
      {id}
    </Fig>
  );
  const money = (x: Money, trace: string) => <MoneyFig m={x} trace={trace} />;
  switch (m.kind) {
    case "account":
      return m.unchanged ? (
        <>{fill(t("s3.move.accountSame"), { invoice: inv(m.invoiceId), account: `${m.to.account} ${m.to.name}` })}</>
      ) : (
        <>
          {fill(t("s3.move.account"), {
            invoice: inv(m.invoiceId),
            from: <span className={OLD}>{`${m.from.account} ${m.from.name}`}</span>,
            to: <span className={NEW}>{`${m.to.account} ${m.to.name}`}</span>,
            amount: money(m.amount, `invoice:${m.invoiceId}`),
          })}
        </>
      );
    case "rounding":
      return (
        <>
          {fill(t(m.addsPosting ? "s3.move.roundingAdds" : "s3.move.roundingKeeps"), {
            invoice: inv(m.invoiceId),
            difference: money(m.difference, `invoice:${m.invoiceId}`),
          })}
        </>
      );
    case "bankMatch":
      return <>{fill(t(m.leavesOpen ? "s3.move.receiptOpen" : "s3.move.receiptMatched"), { transaction: tx(m.transactionId), amount: money(m.amount, `transaction:${m.transactionId}`) })}</>;
    case "overpayment":
      return m.transactionId && m.invoiceId && m.excess ? (
        <>{fill(t("s3.move.overpayment"), { transaction: tx(m.transactionId), invoice: inv(m.invoiceId), excess: money(m.excess, `transaction:${m.transactionId}`) })}</>
      ) : (
        <>{t("trace.notInData")}</>
      );
    case "refund":
      return <>{fill(t("s3.move.refund"), { transaction: tx(m.transactionId), amount: money(m.amount, `transaction:${m.transactionId}`) })}</>;
    case "partnerField":
      return (
        <>
          {fill(t(m.field === "vatId" ? "s3.move.vatId" : "s3.move.country"), {
            partner: (
              <Fig trace={`partner:${m.partnerId}`} label={t("s3.label.partner", { name: partnerName(m.partnerId) })}>
                {partnerName(m.partnerId)}
              </Fig>
            ),
            from: <span className={OLD}>{m.from ?? t("trace.notInData")}</span>,
          })}
        </>
      );
    case "mergePartners":
      return m.merges ? (
        <>
          {fill(t("s3.move.merge"), {
            parts: m.open.map((o) => moneyText(f, o.amounts, t("queue.noAmount"))).join(" + "),
            combined: <span className={NEW}>{moneyText(f, m.combined, t("queue.noAmount"))}</span>,
          })}
        </>
      ) : (
        <>{t("s3.move.mergeKeep")}</>
      );
    default:
      return <>{effect.engineEffect}</>;
  }
}

export function EffectsView({ effect, partnerName }: { effect: AnswerEffect; partnerName: (id: string) => string }) {
  const t = useWords();
  const f = useFormat();
  const { openAmount, openCount } = effect.headline;
  const none = t("queue.noAmount");
  const from = <span className={OLD}>{moneyText(f, openAmount.from, none)}</span>;
  const to = <span className={NEW}>{moneyText(f, openAmount.to, none)}</span>;
  const countFrom = <span className={OLD}>{f.count(openCount.from)}</span>;
  const countTo = <span className={NEW}>{f.count(openCount.to)}</span>;
  let headline: ReactNode;
  if (effect.noMoney || openAmount.from.length === 0) headline = fill(t("effects.headlineCount"), { from: countFrom, to: countTo });
  else headline = fill(t("effects.headlineOpen"), { from, to });
  return (
    <section aria-labelledby="s3-effects" className="flex flex-col gap-3 rounded-lg border border-changed-edge bg-changed-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <SectionHeading id="s3-effects">{t("effects.title")}</SectionHeading>
        <StateWord tone="changed">{t("effects.preview")}</StateWord>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {effect.moves.map((m, i) => (
          <li key={i}>
            <MoveLine m={m} effect={effect} partnerName={partnerName} />
          </li>
        ))}
        <li>{effect.changesVat ? <span className="font-medium">{t("s3.vat.can")}</span> : t("effects.noVatChange") + "."}</li>
        {effect.noMoney && <li>{t("effects.noMoney")}</li>}
      </ul>
      <p className="border-t border-changed-edge pt-3 text-sm font-medium">{headline}</p>
    </section>
  );
}
