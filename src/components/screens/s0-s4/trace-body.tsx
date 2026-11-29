// S4 Where a number came from: the body of the trace sheet. Plain sentences first, accounting detail below.
import type { ReactNode } from "react";
import { CircleDashed } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAnswers, useArrival, useConfig, useCurrentUser, useEngineData, useFormat, useLoadState, useWords } from "@/app/data";
import { confidenceBand, hasWord, questionTypeWords, type CustomerConfig } from "@/domain/config";
import { showField } from "@/domain/visibility";
import { indexData, questionAmount } from "@/domain/indexes";
import { MoneyBag, fromJson } from "@/domain/money";
import type { AccountTrace, DecisionTrace, InvoiceTrace, LoadTrace, PartnerTrace, Trace, TotalTrace, TransactionTrace } from "@/domain/provenance";
import { AccountingDetail, Block, MONO, Masked, Notes, Row, Rows } from "./trace-parts";
import { DecidedBadge, Fig, MoneyFig, Notice, fill, moneyText, useUserName } from "./shared";
import { InvoicePaymentStatus, PartnerOpenItems } from "./positions";

type RecKind = "invoice" | "transaction" | "partner" | "decision" | "load" | "account";

function IdFig({ kind, id }: { kind: RecKind; id: string }) {
  const t = useWords();
  return (
    <Fig trace={`${kind}:${id}`} label={t(`s4.crumb.${kind}`, { id })} className={MONO}>
      {id}
    </Fig>
  );
}

function IdList({ kind, ids }: { kind: RecKind; ids: string[] }) {
  const t = useWords();
  if (!ids.length) return <span className="text-muted-foreground">{t("s4.noneLinked")}</span>;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {ids.map((id) => (
        <IdFig key={id} kind={kind} id={id} />
      ))}
    </span>
  );
}

/** A partner by name (as the role may see it) with its id, opening the partner's source. */
function PartnerName({ id }: { id: string }) {
  const t = useWords();
  const config = useConfig();
  const user = useCurrentUser();
  const p = useEngineData()?.partners.find((x) => x.id === id);
  const s = showField(config as unknown as CustomerConfig, user?.roleId ?? "", "partnerName", p?.name);
  const name = !p ? id : s.access === "hide" ? t("fields.hidden") : s.text || id;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <Fig trace={`partner:${id}`} label={t("s3.label.partner", { name })}>
        {name}
      </Fig>
      {name !== id && <span className={`${MONO} text-muted-foreground`}>{id}</span>}
    </span>
  );
}

function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-lg leading-[26px] font-semibold">{children}</h3>
      {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Missing({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <CircleDashed aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      <span>{children}</span>
    </p>
  );
}

// --- Invoice ---

function InvoiceView({ r, raw }: { r: InvoiceTrace; raw: string }) {
  const t = useWords();
  const f = useFormat();
  const config = useConfig();
  const user = useCurrentUser();
  const accounting = user?.role.defaultDepth === "accounting";
  const c = r.classification;
  const band = t(`confidenceBands.${c.confidence.band}`);
  const decided =
    c.decidedBy === "rule"
      ? t("s4.plain.rule", { rule: c.rule ?? t("trace.notInData") })
      : c.decidedBy === "model"
        ? `${t("s4.plain.model", { band })} ${t(c.confidence.belowReviewLine || c.needsReview ? "s4.plain.belowLine" : "s4.plain.aboveLine")}`
        : c.decidedBy === "person"
          ? t("s4.plain.person")
          : t("s4.plain.other", { by: c.decidedBy });
  const bookedIdx = r.versions.findIndex((v) => v.booked);
  const cur = r.postingTotals.debit.currency;
  return (
    <>
      <Title
        sub={
          <>
            <PartnerName id={r.invoice.partner_id} /> · {t("s4.grossWord")} <MoneyFig m={fromJson(r.booked.gross)} trace={raw} />
          </>
        }
      >
        {t("s4.invoice.title", { id: r.invoice.id, account: c.accountName })}
      </Title>

      <Block title={t("s4.who")}>
        <p>
          <DecidedBadge by={c.decidedBy} />
        </p>
        <p className="max-w-[65ch]">{decided}</p>
      </Block>

      {!accounting && (
        <Block title={t("s4.where")}>
          <p className="max-w-[65ch]">
            {fill(t("trace.whereFrom"), { row: String(r.source.row), file: <span className={MONO}>{r.source.file}</span>, load: <IdFig kind="load" id={r.source.load} /> })}{" "}
            {t("s4.bookedTo", { account: `${c.account} ${c.accountName}` })}
          </p>
          {r.fx && <p className="max-w-[65ch]">{t("trace.fx", { base: r.booked.gross.currency, date: f.date(r.fx.rate_date) })}</p>}
        </Block>
      )}

      <Block title={t("s4.payment.title")}>
        <Rows>
          <Row label={t("s4.payment.status")}>
            <InvoicePaymentStatus invoice={r.invoice} />
          </Row>
          <Row label={t("s4.payment.paid")}>
            <span className="tabular-nums">{f.money(fromJson(r.invoice.payment.paid))}</span>
          </Row>
          <Row label={t("s4.payment.open")}>
            <span className="tabular-nums">{f.money(fromJson(r.invoice.payment.open))}</span>
          </Row>
        </Rows>
      </Block>

      {r.versions.length > 1 && (
        <Block title={t("trace.versions")}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("s4.col.version")}</TableHead>
                <TableHead>{t("s1.col.load")}</TableHead>
                <TableHead className="text-right">{t("s3.col.gross")}</TableHead>
                <TableHead>{t("s4.col.marked")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.versions.map((v, i) => (
                <TableRow key={`${v.load}:${v.row}`}>
                  <TableCell>{`${r.invoice.id} v${i + 1}`}</TableCell>
                  <TableCell>
                    <IdFig kind="load" id={v.load} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{f.money(fromJson(v.gross_in_export))}</TableCell>
                  <TableCell>{[v.booked ? t("trace.booked") : "", v.latest ? t("trace.latest") : ""].filter(Boolean).join(", ")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!r.bookedIsLatest && <p className="text-sm text-muted-foreground">{t("s4.versionsOpen")}</p>}
        </Block>
      )}

      <AccountingDetail>
        <Rows>
          <Row label={t("s4.acc.decidedBy")}>{t("s4.acc.decided", { by: c.decidedBy, value: f.confidence(c.confidence.value), line: f.confidence(config.thresholds.reviewLine) })}</Row>
          {c.rule && <Row label={t("s4.acc.rule")}>{c.rule}</Row>}
          {c.modelInput && <Row label={t("s4.acc.modelInput")}>{c.modelInput}</Row>}
          <Row label={t("s4.acc.vatAmount")}>{f.money(r.vat.amount)}</Row>
          <Row label={t("s4.acc.vatRate")}>{f.percent(r.vat.ratePercent)}</Row>
          <Row label={t("s4.acc.month")}>{t("s4.acc.monthFrom", { month: f.month(r.vat.month), date: f.date(r.invoice.date) })}</Row>
          <Row label={t("s4.acc.taxMethod")}>
            <span className="text-muted-foreground">
              {t("trace.notInData")}. {t("s4.acc.taxMethodHint")}
            </span>
          </Row>
          <Row label={t("s4.acc.source")}>
            <span className={MONO}>
              {r.source.file}, {t("s4.row", { row: r.source.row })}
            </span>
            , <IdFig kind="load" id={r.source.load} />
          </Row>
          <Row label={t("trace.versions")}>{t("s4.acc.versionsLine", { booked: bookedIdx + 1, latest: r.versions.length })}</Row>
          {r.fx && (
            <>
              <Row label={t("s4.acc.rate")}>{t("s4.acc.rateLine", { rate: r.fx.rate_usd_per_eur, date: f.date(r.fx.rate_date) })}</Row>
              <Row label={t("s4.acc.fxRuleText")}>{r.fx.rule}</Row>
              <Row label={t("s4.acc.originalBooked")}>{t("s4.acc.originalBookedLine", { original: f.money(fromJson(r.original.gross)), booked: f.money(fromJson(r.booked.gross)) })}</Row>
            </>
          )}
          {r.bankMatches.map((m) => (
            <Row key={m.transactionId} label={t("s4.acc.bankMatch")}>
              <IdFig kind="transaction" id={m.transactionId} />, {m.kind}, {m.decidedBy}, {t("s4.acc.confidence", { value: f.confidence(m.confidence.value) })}
            </Row>
          ))}
          <Masked label={t("s4.field.bank")} record={`partner:${r.invoice.partner_id}`} dataField="iban" field="iban" value={r.partner?.iban} />
          <Masked label={t("s4.field.email")} record={`partner:${r.invoice.partner_id}`} dataField="email" field="email" value={r.partner?.email} />
        </Rows>
        <h3 className="mt-2 text-sm font-semibold">{t("s4.postings.title")}</h3>
        <p className="text-sm text-muted-foreground">{t("s4.postings.hint", { currency: cur })}</p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("s4.col.account")}</TableHead>
              <TableHead>{t("journal.accountName")}</TableHead>
              <TableHead className="text-right">{t("s4.col.debitIn", { currency: cur })}</TableHead>
              <TableHead className="text-right">{t("s4.col.creditIn", { currency: cur })}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.postings.map((p) => (
              <TableRow key={p.line}>
                <TableCell>
                  <Fig trace={`account:${p.account}`} label={t("s4.crumb.account", { id: p.account })} className={MONO}>
                    {p.account}
                  </Fig>
                </TableCell>
                <TableCell className="whitespace-normal">
                  {p.accountName ?? t("trace.notInData")}
                  {p.isVat ? ` (${t("s4.vat")}, ${f.percent(r.vat.ratePercent)})` : ""}
                </TableCell>
                <TableCell className="text-right tabular-nums">{p.debit.minor === 0n ? "" : f.money(p.debit, { code: false })}</TableCell>
                <TableCell className="text-right tabular-nums">{p.credit.minor === 0n ? "" : f.money(p.credit, { code: false })}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="row-total">
              <TableCell colSpan={2}>
                {t("s4.sum")}
              </TableCell>
              <TableCell className="text-right tabular-nums">{f.money(r.postingTotals.debit, { code: false })}</TableCell>
              <TableCell className="text-right tabular-nums">{f.money(r.postingTotals.credit, { code: false })}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </AccountingDetail>
      <Notes figure={raw} />
    </>
  );
}

// --- Bank transaction ---

function TransactionView({ r, raw }: { r: TransactionTrace; raw: string }) {
  const t = useWords();
  const f = useFormat();
  const tx = r.transaction;
  const m = r.match;
  const rec = `transaction:${tx.id}`;
  return (
    <>
      <Title
        sub={
          <>
            {f.date(tx.booking_date)} · <MoneyFig m={fromJson(tx.amount)} trace={raw} />
          </>
        }
      >
        {t("s4.tx.title", { id: tx.id })}
      </Title>
      <Block title={t("s4.who")}>
        {m ? (
          <>
            <p>
              <DecidedBadge by={m.decidedBy} />
            </p>
            <p className="max-w-[65ch]">
              {fill(t("s4.tx.matched", { band: t(`confidenceBands.${m.confidence.band}`) }), { invoices: <IdList kind="invoice" ids={m.invoices} /> })}
            </p>
          </>
        ) : (
          <p className="max-w-[65ch]">{t("s4.tx.unmatched")}</p>
        )}
        {r.decisions.length > 0 && (
          <p className="text-sm">
            {t("s4.tx.questions")} <IdList kind="decision" ids={r.decisions} />
          </p>
        )}
      </Block>
      <Block title={t("s4.where")}>
        <p>
          {fill(t("s4.tx.from"), { file: <span className={MONO}>{tx.source.file}</span>, id: <span className={MONO}>{tx.source.id}</span>, load: <IdFig kind="load" id={tx.source.load} /> })}
        </p>
      </Block>
      <AccountingDetail>
        <Rows>
          <Row label={t("s4.tx.reference")}>{tx.reference || t("trace.notInData")}</Row>
          <Row label={t("s4.tx.valueDate")}>{f.date(tx.value_date)}</Row>
          <Masked label={t("s4.tx.counterparty")} record={rec} dataField="counterparty_name" field="counterpartyName" value={tx.counterparty_name} />
          <Masked label={t("s4.field.bank")} record={rec} dataField="counterparty_iban" field="iban" value={tx.counterparty_iban} />
          {m && (
            <>
              <Row label={t("s4.tx.matchKind")}>{m.kind}</Row>
              <Row label={t("s4.acc.decidedBy")}>{t("s4.acc.decidedConf", { by: m.decidedBy, value: f.confidence(m.confidence.value) })}</Row>
              <Row label={t("s4.tx.account")}>{m.account ?? t("trace.notInData")}</Row>
              <Row label={t("s4.tx.inReference")}>{m.inReference ? t("s4.yes") : t("s4.no")}</Row>
            </>
          )}
        </Rows>
      </AccountingDetail>
      <Notes figure={raw} />
    </>
  );
}

// --- Partner ---

function PartnerView({ r, raw }: { r: PartnerTrace; raw: string }) {
  const t = useWords();
  const p = r.partner;
  const rec = `partner:${p.id}`;
  return (
    <>
      <Title sub={`${t(`s4.partnerType.${p.type === "supplier" ? "supplier" : "customer"}`)}, ${p.id}`}>{p.name ?? p.id}</Title>
      <Block title={t("s4.partner.open")}>
        <PartnerOpenItems partnerId={p.id} />
        <Rows>
          <Row label={t("s4.partner.invoices")}>
            <IdList kind="invoice" ids={r.invoices} />
          </Row>
          {r.decisions.length > 0 && (
            <Row label={t("s4.partner.questions")}>
              <IdList kind="decision" ids={r.decisions} />
            </Row>
          )}
        </Rows>
      </Block>
      <Block title={t("s4.where")}>
        <p>{fill(t("trace.whereFrom"), { row: String(p.source.row), file: <span className={MONO}>{p.source.file}</span>, load: <IdFig kind="load" id={p.source.load} /> })}</p>
      </Block>
      <AccountingDetail>
        <Rows>
          <Row label={t("s4.partner.country")}>{p.country ?? <span className="text-muted-foreground">{t("trace.notInData")}</span>}</Row>
          <Row label={t("s4.partner.city")}>{p.city ?? <span className="text-muted-foreground">{t("trace.notInData")}</span>}</Row>
          <Masked label={t("s4.field.vatId")} record={rec} dataField="vat_id" field="vatId" value={p.vat_id} />
          <Masked label={t("s4.field.bank")} record={rec} dataField="iban" field="iban" value={p.iban} />
          <Masked label={t("s4.field.email")} record={rec} dataField="email" field="email" value={p.email} />
          <Masked label={t("s4.field.contact")} record={rec} dataField="contact_person" field="contactPerson" value={p.contact_person} />
          {p.flags.length > 0 && <Row label={t("s4.partner.flags")}>{p.flags.join(", ")}</Row>}
        </Rows>
      </AccountingDetail>
      <Notes figure={raw} />
    </>
  );
}

// --- Question ---
// Leads with the number: what it is, the records it is built from, who decided and how sure, the records it touches.
// The question itself, its options and their effects stay on the question screen.

function DecisionView({ r, raw }: { r: DecisionTrace; raw: string }) {
  const t = useWords();
  const f = useFormat();
  const config = useConfig();
  const answers = useAnswers();
  const userName = useUserName();
  const d = r.decision;
  const all = useEngineData();
  const qa = all ? questionAmount(indexData(all), d) : { amount: d.amount_affected, engineCurrency: d.amount_affected?.currency ?? null, currencyMismatch: false };
  const suggested = d.options.find((o) => o.id === d.suggested_option);
  const state = answers?.byDecision.get(d.id);
  const answeredWith = state?.optionId ? d.options.find((o) => o.id === state.optionId) : undefined;
  const latest = state?.latest ?? null;
  const band = d.confidence !== undefined ? t(`confidenceBands.${confidenceBand(config as unknown as CustomerConfig, d.confidence)}`) : null;
  const engineStatus = hasWord(config.words, `status.${d.status}`) ? t(`status.${d.status}`) : d.status;
  const typeLabel = questionTypeWords(config.words, d.type).label;
  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{qa.amount ? t("s4.decision.amountLabel") : typeLabel}</p>
        <h3 className="text-2xl leading-8 font-semibold tabular-nums">{qa.amount ? f.money(fromJson(qa.amount)) : d.title}</h3>
        {qa.currencyMismatch && qa.amount && <p className="text-sm text-muted-foreground">{t("s2.currencyNote", { engine: qa.engineCurrency ?? "", currency: qa.amount.currency })}</p>}
        {qa.amount && <p className="mt-1 max-w-[65ch] text-sm">{d.title}</p>}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span className="status-chip">{answeredWith ? t("status.answered") : t("status.open")}</span>
          {qa.amount ? typeLabel : t("queue.noAmount")}
        </p>
      </header>

      <Block title={t("s4.decision.builtFrom")}>
        <Rows>
          {d.references.map((ref, i) => {
            const source = ref.file && ref.row !== undefined ? t("s4.decision.sourceRow", { row: String(ref.row), file: ref.file }) : null;
            if (ref.invoice) {
              const inv = all?.invoices.find((x) => x.id === ref.invoice);
              return (
                <Row key={`i${i}`} label={t("s3.kind.invoice")}>
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <IdFig kind="invoice" id={ref.invoice} />
                    {inv && (
                      <span className="text-muted-foreground">
                        {t("s4.grossWord")} <MoneyFig m={fromJson(inv.booked.gross)} trace={`invoice:${ref.invoice}`} />
                      </span>
                    )}
                  </span>
                  {source && <span className="block text-muted-foreground">{source}</span>}
                </Row>
              );
            }
            if (ref.transaction) {
              const tx = all?.bankTransactions.find((x) => x.id === ref.transaction);
              return (
                <Row key={`t${i}`} label={t("s3.kind.transaction")}>
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <IdFig kind="transaction" id={ref.transaction} />
                    {tx && <MoneyFig m={fromJson(tx.amount)} trace={`transaction:${ref.transaction}`} />}
                  </span>
                  {tx && <span className="block text-muted-foreground">{f.date(tx.booking_date)}</span>}
                </Row>
              );
            }
            if (ref.partner) {
              return (
                <Row key={`p${i}`} label={t("s3.kind.partner")}>
                  <PartnerName id={ref.partner} />
                  {source && <span className="block text-muted-foreground">{source}</span>}
                </Row>
              );
            }
            return null;
          })}
        </Rows>
      </Block>

      <Block title={t("s4.who")}>
        <p className="max-w-[65ch]">
          {answeredWith && latest ? t("s4.decision.answered", { name: userName(latest.userId), date: f.date(latest.at), option: answeredWith.label }) : t("s4.decision.notAnswered")}{" "}
          {suggested ? (band ? t("s4.decision.suggests", { option: suggested.label, band }) : t("s4.decision.suggestsNoBand", { option: suggested.label })) : t("s4.decision.noSuggestion")}
        </p>
      </Block>

      <Block title={t("s3.records")}>
        <Rows>
          <Row label={t("s3.kind.invoice")}>
            <IdList kind="invoice" ids={r.invoices} />
          </Row>
          <Row label={t("s3.kind.transaction")}>
            <IdList kind="transaction" ids={r.transactions} />
          </Row>
          <Row label={t("s3.kind.partner")}>
            {r.partners.length ? (
              <span className="flex flex-col gap-1">
                {r.partners.map((id) => (
                  <PartnerName key={id} id={id} />
                ))}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("s4.noneLinked")}</span>
            )}
          </Row>
        </Rows>
      </Block>

      <AccountingDetail>
        <Rows>
          <Row label={t("s4.decision.id")}>
            <span className={MONO}>{d.id}</span>
          </Row>
          <Row label={t("s4.decision.type")}>
            <span className={MONO}>{d.type}</span>
          </Row>
          {d.confidence !== undefined && <Row label={t("s4.acc.confidenceLabel")}>{t("s4.decision.confidence", { value: f.confidence(d.confidence), line: f.confidence(config.thresholds.reviewLine) })}</Row>}
          {d.why_suggested && <Row label={t("s4.decision.reason")}>{d.why_suggested}</Row>}
          <Row label={t("s4.acc.source")}>
            {r.sourceRows.length ? (
              r.sourceRows.map((s) => (
                <span key={`${s.file}:${s.row}`} className="block">
                  <span className={MONO}>{s.file}</span>, {t("s4.row", { row: s.row })}
                </span>
              ))
            ) : (
              <span className="text-muted-foreground">{t("s4.noneLinked")}</span>
            )}
          </Row>
          {Object.entries(r.partnerVia).map(([pid, iid]) => (
            <Row key={pid} label={t("s3.kind.partner")}>
              <span className={MONO}>{pid}</span> {t("s4.decision.partnerVia", { id: iid })}
            </Row>
          ))}
          <Row label={t("s4.decision.engineStatus")}>
            <span className="status-chip">{engineStatus}</span>
          </Row>
        </Rows>
      </AccountingDetail>
      <Notes figure={raw} />
    </>
  );
}

// --- Load ---

function LoadView({ r }: { r: LoadTrace }) {
  const t = useWords();
  const f = useFormat();
  const l = r.row.load;
  return (
    <>
      <Title sub={t(`status.${r.row.state}`)}>{t("s4.load.title", { id: l.id })}</Title>
      <Rows>
        <Row label={t("s1.col.file")}>
          <span className={MONO}>{l.file}</span>
        </Row>
        <Row label={t("s1.col.started")}>{f.dateTime(l.started_at)}</Row>
        <Row label={t("s4.load.finished")}>{l.finished_at ? f.dateTime(l.finished_at) : t("trace.notInData")}</Row>
        <Row label={t("s1.col.booked")}>{r.row.recordsBooked > 0 ? t("s1.loads.booked", { count: r.row.recordsBooked, n: f.count(r.row.recordsBooked) }) : t("s1.loads.nothing")}</Row>
        {r.row.retryOf && (
          <Row label={t("s1.col.retry")}>
            {t("s1.loads.redid")} <IdFig kind="load" id={r.row.retryOf} />
          </Row>
        )}
        {r.row.retriedBy && (
          <Row label={t("s1.col.retry")}>
            {t("s1.loads.retriedBy")} <IdFig kind="load" id={r.row.retriedBy} />
          </Row>
        )}
      </Rows>
      {r.row.state === "failed" && (
        <Notice tone="failed" title={t("s1.loads.failedTitle", { load: l.id })}>
          <p>{t("s4.load.failedAt", { step: l.failed_step ?? t("trace.notInData"), rows: l.rows_processed_before_failure === undefined ? t("trace.notInData") : f.count(l.rows_processed_before_failure) })}</p>
          {l.error && <p className={`${MONO} mt-1`}>{l.error}</p>}
        </Notice>
      )}
    </>
  );
}

// --- Account ---

function AccountView({ r }: { r: AccountTrace }) {
  const t = useWords();
  const f = useFormat();
  return (
    <>
      <Title sub={r.account.type}>{`${r.account.account} ${r.account.name}`}</Title>
      <Rows>
        <Row label={t("s4.account.lines")}>{f.count(r.lines)}</Row>
        <Row label={t("journal.debit")}>{f.money(r.debit)}</Row>
        <Row label={t("journal.credit")}>{f.money(r.credit)}</Row>
        <Row label={t("s4.partner.invoices")}>
          <IdList kind="invoice" ids={r.invoices} />
        </Row>
      </Rows>
    </>
  );
}

// --- Totals ---

const TOTAL_WORD: Record<string, string> = {
  "open-receivables": "openReceivables",
  "open-payables": "openPayables",
  kind: "kind",
  balance: "balance",
  "duplicates-removed": "duplicates",
  "unreviewed-model": "unreviewed",
  "approximate-matches": "approximate",
  "bank-unmatched": "bankUnmatched",
};

function TotalView({ r }: { r: TotalTrace }) {
  const t = useWords();
  const f = useFormat();
  const [head, ...rest] = r.id.split(":");
  const value = typeof r.value === "number" ? f.count(r.value) : moneyText(f, r.value, t("queue.noAmount"));
  const kindLabel = head === "kind" ? t(`recordKinds.${rest[0] ?? "account"}`) : "";
  const sums = new MoneyBag();
  for (const m of r.madeOf) if (m.amount) sums.add(m.amount);
  const sumList = sums.list();
  return (
    <>
      <Title>{t(`s4.total.${TOTAL_WORD[head ?? ""] ?? "kind"}`, { amount: value, count: value, kind: kindLabel, currency: head === "kind" ? (rest[1] ?? t("s4.total.eachCurrency")) : (rest[1] ?? rest[0] ?? ""), records: f.count(r.madeOf.length) })}</Title>
      {r.notListed && <Missing>{t("trace.notListed")}</Missing>}
      {r.madeOf.length > 0 && (
        <Block title={t("trace.madeOf")}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("s3.col.record")}</TableHead>
                <TableHead className="text-right">{t("s3.col.amount")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.madeOf.map((m) => {
                const [kind = "invoice", id = ""] = [m.ref.slice(0, m.ref.indexOf(":")), m.ref.slice(m.ref.indexOf(":") + 1)];
                return (
                  <TableRow key={m.ref}>
                    <TableCell>
                      <IdFig kind={kind as RecKind} id={id} />
                    </TableCell>
                    <TableCell className="text-right">{m.amount ? <MoneyFig m={m.amount} trace={m.ref} /> : <span className="text-muted-foreground">{t("queue.noAmount")}</span>}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
            <TableFooter>
              {sumList.map((s) => (
                <TableRow key={s.currency} className="font-semibold">
                  <TableCell>
                    {t("s4.sum")} ({s.currency})
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{f.money(s)}</TableCell>
                </TableRow>
              ))}
            </TableFooter>
          </Table>
        </Block>
      )}
      {r.leavesOut.length > 0 && (
        <Block title={t("trace.leavesOut")}>
          <ul className="flex flex-col gap-1 text-sm">
            {r.leavesOut.map((l) => (
              <li key={l.what}>{t(`s4.leavesOut.${l.what}`, { count: f.count(l.count), amount: moneyText(f, l.amounts, t("queue.noAmount")) })}</li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

// --- The body ---

export function TraceBody({ raw, result }: { raw: string; result: Trace | null }) {
  const t = useWords();
  const data = useEngineData();
  const arrival = useArrival();
  const { missing } = useLoadState();
  let body: ReactNode;
  if (!data) {
    body = missing.length ? (
      <Notice tone="failed">{t("s4.fileMissing", { file: missing.map((m) => m.file ?? m.key).join(", ") })}</Notice>
    ) : (
      <div aria-busy="true" className="flex flex-col gap-3">
        <span className="sr-only">{t("app.loading")}</span>
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  } else if (!result || result.kind === "missing") {
    body = <Missing>{t("trace.notInData")}</Missing>;
  } else {
    switch (result.kind) {
      case "invoice":
        body = <InvoiceView r={result} raw={raw} />;
        break;
      case "transaction":
        body = <TransactionView r={result} raw={raw} />;
        break;
      case "partner":
        body = <PartnerView r={result} raw={raw} />;
        break;
      case "decision":
        body = <DecisionView r={result} raw={raw} />;
        break;
      case "load":
        body = <LoadView r={result} />;
        break;
      case "account":
        body = <AccountView r={result} />;
        break;
      case "total":
        body = <TotalView r={result} />;
        break;
    }
  }
  return (
    <div className="sheet-body flex flex-col gap-6 overflow-y-auto">
      {arrival?.anyLoadRunning && (
        <Notice tone="notFinal" title={t("status.notFinal")}>
          {t("s4.running")}
        </Notice>
      )}
      {body}
    </div>
  );
}
