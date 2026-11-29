// S3 Answer one question: the question, the suggestion and why, options, what the answer changes, save and next.
import { useMemo, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LoaderCircle, MessageSquare, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeading } from "@/components/app/placeholder";
import { useActions, useAnswers, useConfig, useCurrentUser, useEngineData, useFormat, useWords } from "@/app/data";
import { describeError, type ErrorInfo } from "@/app/errors";
import { pathFor } from "@/app/routes";
import { answerEffect } from "@/domain/effects";
import { hasWord, questionTypeWords, type CustomerConfig } from "@/domain/config";
import { checkDetail, pickerKind, type AnswerDetail } from "@/domain/pickers";
import { indexData } from "@/domain/indexes";
import { fromJson } from "@/domain/money";
import { trace } from "@/domain/provenance";
import { nextOpen } from "@/domain/queue";
import { showField } from "@/domain/visibility";
import { cn } from "@/lib/utils";
import { EffectsView } from "./effects-view";
import { AnswerPicker } from "./answer-picker";
import { BLOCK_KEY, useFilteredGroups, useListSearch } from "./queue-list";
import { Fig, MoneyFig, Notice, SectionHeading, useUserName } from "./shared";

export function AnswerPane({ id, setFailed, failed }: { id: string; setFailed: (id: string, error: ErrorInfo | null) => void; failed: ErrorInfo | null }) {
  const t = useWords();
  const f = useFormat();
  const config = useConfig();
  const full = config as unknown as CustomerConfig;
  const data = useEngineData();
  const answers = useAnswers();
  const user = useCurrentUser();
  const actions = useActions();
  const nav = useNavigate();
  const search = useListSearch();
  const userName = useUserName();
  const { queue, groups } = useFilteredGroups();
  const decision = data?.decisions.find((d) => d.id === id);
  const item = queue?.items.find((i) => i.decision.id === id);
  const state = answers?.byDecision.get(id);
  const current = state?.optionId ?? null;
  const [pick, setPick] = useState<string | null>(current);
  const [detailValue, setDetailValue] = useState<string>(state?.latest?.detail?.value ?? "");
  const [triedSave, setTriedSave] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<ErrorInfo | null>(null);

  const partnerName = (pid: string) => {
    const p = data?.partners.find((x) => x.id === pid);
    if (!p) return t("trace.notInData");
    const s = showField(full, user?.roleId ?? "", "partnerName", p.name);
    return s.access === "hide" ? t("fields.hidden") : s.text || t("trace.notInData");
  };

  const touched = useMemo(() => (data && decision ? trace(data, full, { kind: "decision", id }) : null), [data, full, id, decision]);
  const effect = useMemo(() => (data && pick ? answerEffect(data, full, answers, id, pick) : null), [data, full, answers, id, pick]);

  if (!decision || !data) {
    return (
      <div className="flex flex-col gap-3">
        <PageHeading>{t("trace.notInData")}</PageHeading>
        <p>{t("s3.notFound")}</p>
        <Link className="underline underline-offset-[3px]" to={`${pathFor("questions")}${search}`}>
          {t("s3.backToList")}
        </Link>
      </div>
    );
  }

  const frozen = !!answers?.signedAt;
  const readOnly = !user?.can("answer") || frozen;
  const answered = current !== null;
  const locked = readOnly || (answered && !editing);
  const typeWords = questionTypeWords(config.words, decision.type);
  const flat = groups.flatMap((g) => g.items);
  const position = flat.findIndex((i) => i.decision.id === id);
  const suggested = decision.options.find((o) => o.id === decision.suggested_option) ?? null;
  const optionLabel = (oid: string | null) => decision.options.find((o) => o.id === oid)?.label ?? t("s3.undone");
  const refs = new Set([`decision:${id}`, ...(touched?.kind === "decision" ? [...touched.invoices.map((x) => `invoice:${x}`), ...touched.transactions.map((x) => `transaction:${x}`), ...touched.partners.map((x) => `partner:${x}`)] : [])]);
  const notes = (answers?.notes ?? []).filter((n) => refs.has(n.figure));
  const others = (item?.sharesRecordWith ?? []).map((oid) => data.decisions.find((d) => d.id === oid)).filter((d) => !!d);
  const openAfter = (queue?.progress.open ?? 0) - (answered ? 0 : 1);

  const needs = pickerKind(decision, pick);
  const detail: AnswerDetail | undefined = needs ? { kind: needs, value: detailValue.trim() } : undefined;
  const detailOk = !needs || checkDetail(indexData(data), decision, pick!, detail).ok;

  async function save() {
    if (!pick || saving || readOnly || (answered && !editing)) return;
    if (!detailOk) {
      setTriedSave(true);
      return;
    }
    setSaving(true);
    try {
      await actions.answer(id, pick, undefined, detail);
      setFailed(id, null);
      const next = nextOpen(groups, id);
      nav(`${openAfter > 0 && next ? pathFor("question", { id: next }) : pathFor("questions")}${search}`, {
        state: { saved: { count: Math.max(0, openAfter), decisionId: id, userId: user?.user.id ?? "", at: new Date().toISOString() } },
      });
    } catch (e) {
      setFailed(id, describeError(e));
    } finally {
      setSaving(false);
    }
  }

  async function undo() {
    setUndoing(true);
    setUndoError(null);
    try {
      await actions.undo({ decisionId: id });
      setPick(null);
      setEditing(false);
    } catch (e) {
      setUndoError(describeError(e));
    } finally {
      setUndoing(false);
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void save();
    }
  };
  const skipTo = nextOpen(groups, id);
  const limitText = f.money(fromJson(config.thresholds.bulkAcceptLimit));
  const bulkReason = user?.can("bulkAccept") && item && !item.answered && !item.bulk.eligible && item.bulk.reason && item.bulk.reason !== "changesVat" ? t(BLOCK_KEY[item.bulk.reason] ?? "s2.block.noAmount", { amount: limitText }) : null;
  // An option's effect text can be replaced from the words (s3.optionEffect.<type>.<option>), so a screen never
  // depends on an engine text that reads wrong.
  const effectOf = (o: { id: string; effect: string }) => (hasWord(config.words, `s3.optionEffect.${decision.type}.${o.id}`) ? t(`s3.optionEffect.${decision.type}.${o.id}`) : o.effect);
  const effects = decision.options.map(effectOf);
  const sameEffect = effects.length > 1 && !!effects[0] && effects.every((e) => e === effects[0]);
  const latest = state?.latest ?? null;

  return (
    <article className="surface flex max-w-[72ch] flex-col gap-6" onKeyDown={onKeyDown}>
      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          {typeWords.label}
          {item?.partnerId ? ` · ${partnerName(item.partnerId)}` : ""}
          {position >= 0 ? ` · ${t("s3.position", { n: f.count(position + 1), total: f.count(flat.length) })}` : ""}
        </p>
        <PageHeading>{decision.title}</PageHeading>
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          {item?.amount && <span className="text-muted-foreground">{t("s3.amountAffected")}</span>}
          {item?.amount ? (
            <Fig trace={`decision:${id}`} label={t("s2.label.amount", { amount: f.money(item.amount), title: decision.title })} className="text-base font-medium">
              {f.money(item.amount)}
            </Fig>
          ) : (
            <span className="text-muted-foreground">{t("queue.noAmount")}</span>
          )}
        </p>
        {item?.currencyMismatch && item.amount && <p className="text-sm text-muted-foreground">{t("s2.currencyNote", { engine: item.engineCurrency ?? "", currency: item.amount.currency })}</p>}
        <p className="mt-2 max-w-[65ch] text-base leading-6">{decision.question}</p>
        <p className="max-w-[65ch] text-sm text-muted-foreground">{typeWords.explain}</p>
        {item?.canChangeVat && (
        <div className="flex flex-wrap gap-1.5">
          {item?.canChangeVat && (
            <Badge variant="outline" className="gap-1 rounded-sm border-attention-edge bg-attention-surface font-medium text-attention">
              <TriangleAlert aria-hidden className="size-3.5 text-attention-icon" strokeWidth={1.75} />
              {t("queue.canChangeVat")}. {t("queue.oneAtATime")}
            </Badge>
          )}
        </div>
        )}
        {bulkReason && <p className="text-sm text-muted-foreground">{bulkReason}</p>}
      </header>

      {notes.length > 0 && (
        <section aria-labelledby="s3-notes" className="flex flex-col gap-2">
          <SectionHeading id="s3-notes" className="flex items-center gap-2">
            <MessageSquare aria-hidden className="size-4" strokeWidth={1.75} />
            {t("queue.fromAdvisor")}
          </SectionHeading>
          <ul className="flex flex-col gap-2">
            {notes.map((n) => (
              <li key={n.id} className="text-sm">
                <p>{n.text}</p>
                <p className="text-sm text-muted-foreground">{t("s3.noteBy", { name: userName(n.userId), date: f.date(n.at) })}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="s3-suggestion" className="flex flex-col gap-2">
        <SectionHeading id="s3-suggestion">{t("s3.suggestion")}</SectionHeading>
        {suggested ? (
          <>
            <p className="font-medium">{suggested.label}</p>
            <p className="max-w-[65ch] text-sm text-muted-foreground">{decision.why_suggested ?? t("queue.noReason")}</p>
          </>
        ) : (
          <p>{t("queue.noSuggestion")}</p>
        )}
      </section>

      <section aria-labelledby="s3-options" className="flex flex-col gap-3">
        <SectionHeading id="s3-options">{t("s3.options")}</SectionHeading>
        {sameEffect && <p className="text-sm text-muted-foreground">{t("s3.sameEffect", { effect: effects[0] ?? "" })}</p>}
        <RadioGroup value={pick ?? ""} onValueChange={setPick} disabled={locked} aria-labelledby="s3-options" className="gap-0 divide-y border-y">
          {decision.options.map((o) => (
            <Label
              key={o.id}
              htmlFor={`opt-${o.id}`}
              className={cn("flex items-start gap-3 px-3 py-3 font-normal", locked ? "cursor-default" : "cursor-pointer hover:bg-muted/50", "has-[[data-state=checked]]:bg-muted")}
            >
              <RadioGroupItem id={`opt-${o.id}`} value={o.id} className="mt-0.5" />
              <span className="flex min-w-0 flex-col items-start gap-0.5">
                <span className="flex flex-wrap items-baseline gap-x-2 leading-5 font-medium">
                  {o.label}
                  {o.id === decision.suggested_option && <span className="status-chip">{t("s3.suggestedTag")}</span>}
                </span>
                {!sameEffect && <span className="text-sm text-muted-foreground">{effectOf(o)}</span>}
              </span>
            </Label>
          ))}
        </RadioGroup>
        {needs && pick && (
          <AnswerPicker decision={decision} kind={needs} value={detailValue} onChange={setDetailValue} disabled={locked} showProblem={triedSave} />
        )}
      </section>

      {effect && <EffectsView effect={effect} partnerName={partnerName} />}

      {others.length > 0 && !locked && (
        <Notice tone="attention" title={t("s3.touches")}>
          <ul>
            {others.map((d) => (
              <li key={d!.id}>
                <Link className="underline underline-offset-[3px]" to={`${pathFor("question", { id: d!.id })}${search}`}>
                  {d!.title}
                </Link>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">{t("s3.touchesHint")}</p>
        </Notice>
      )}

      {touched?.kind === "decision" && (
        <section aria-labelledby="s3-records" className="flex flex-col gap-2">
          <SectionHeading id="s3-records">{t("s3.records")}</SectionHeading>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("s3.col.kind")}</TableHead>
                <TableHead>{t("s3.col.record")}</TableHead>
                <TableHead className="text-right">{t("s3.col.gross")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {touched.invoices.map((iid) => {
                const inv = data.invoices.find((x) => x.id === iid);
                return (
                  <TableRow key={`i:${iid}`}>
                    <TableCell>{t("s3.kind.invoice")}</TableCell>
                    <TableCell className="font-mono text-[13px]">
                      <Fig trace={`invoice:${iid}`} label={t("s3.label.invoice", { id: iid })}>
                        {iid}
                      </Fig>
                    </TableCell>
                    <TableCell className="text-right">{inv ? <MoneyFig m={fromJson(inv.booked.gross)} trace={`invoice:${iid}`} /> : <span className="text-muted-foreground">{t("trace.notInData")}</span>}</TableCell>
                  </TableRow>
                );
              })}
              {touched.transactions.map((tid) => {
                const tx = data.bankTransactions.find((x) => x.id === tid);
                return (
                  <TableRow key={`t:${tid}`}>
                    <TableCell>{t("s3.kind.transaction")}</TableCell>
                    <TableCell className="font-mono text-[13px]">
                      <Fig trace={`transaction:${tid}`} label={t("s3.label.transaction", { id: tid })}>
                        {tid}
                      </Fig>
                    </TableCell>
                    <TableCell className="text-right">{tx ? <MoneyFig m={fromJson(tx.amount)} trace={`transaction:${tid}`} /> : <span className="text-muted-foreground">{t("trace.notInData")}</span>}</TableCell>
                  </TableRow>
                );
              })}
              {touched.partners.map((pid) => (
                <TableRow key={`p:${pid}`}>
                  <TableCell>{t("s3.kind.partner")}</TableCell>
                  <TableCell>
                    <Fig trace={`partner:${pid}`} label={t("s3.label.partner", { name: partnerName(pid) })}>
                      {partnerName(pid)}
                    </Fig>
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">{t("queue.noAmount")}</TableCell>
                </TableRow>
              ))}
              {touched.invoices.length + touched.transactions.length + touched.partners.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-muted-foreground">
                    {t("trace.notInData")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </section>
      )}

      {failed && (
        <Notice
          tone="failed"
          title={t("s3.saveFailed")}
          actions={
            failed.retry ? (
              <Button size="sm" variant="outline" onClick={() => void save()} disabled={saving}>
                {t("app.retry")}
              </Button>
            ) : undefined
          }
        >
          {t(failed.key)} {failed.retry && t("s3.saveFailedBody")}
        </Notice>
      )}
      {undoError && (
        <Notice
          tone="failed"
          title={t("s3.undoFailed")}
          actions={
            undoError.retry ? (
              <Button size="sm" variant="outline" onClick={() => void undo()} disabled={undoing}>
                {t("app.retry")}
              </Button>
            ) : undefined
          }
        >
          {t(undoError.key)}
        </Notice>
      )}

      {frozen && <Notice tone="verified">{t("status.frozen")}</Notice>}
      {!frozen && !user?.can("answer") && <Notice tone="notFinal">{t("s3.readOnly")}</Notice>}

      {answered && latest && (
        <section aria-labelledby="s3-saved" className="flex flex-col gap-2 border-t pt-4">
          <SectionHeading id="s3-saved" className="sr-only">
            {t("s3.savedTitle")}
          </SectionHeading>
          <p role="status" className="text-sm">
            {t("status.savedBy", { name: userName(latest.userId), date: f.date(latest.at), time: f.time(latest.at) })}
          </p>
          <ul className="text-sm text-muted-foreground">
            {[...(state?.versions ?? [])].reverse().map((v, i, all) => (
              <li key={v.seq}>
                {t("s3.version", { n: all.length - i, option: v.kind === "undo" ? t("s3.undone") : v.detail ? t("s3.versionDetail", { line: optionLabel(v.optionId), detail: v.detail.value }) : optionLabel(v.optionId), name: userName(v.userId), when: f.dateTime(v.at) })}
              </li>
            ))}
          </ul>
          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              {!editing && (
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  {t("actions.changeAnswer")}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => void undo()} disabled={undoing}>
                {t("actions.undo")}
              </Button>
              <span className="self-center text-sm text-muted-foreground">{t("s3.undoHint")}</span>
            </div>
          )}
        </section>
      )}

      {!readOnly && (!answered || editing) && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void save()} disabled={!pick || saving} className="min-w-[10rem]">
              {saving ? (
                <>
                  <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" strokeWidth={1.75} />
                  {t("status.saving")}
                </>
              ) : (
                t("actions.saveAndNext")
              )}
            </Button>
            {skipTo && (
              <Button asChild variant="ghost">
                <Link to={`${pathFor("question", { id: skipTo })}${search}`}>{t("actions.skip")}</Link>
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{!pick ? t("s3.pickFirst") : needs && !detailOk ? t("s3.picker.required") : t("s3.keyHint")}</p>
        </div>
      )}
    </article>
  );
}
