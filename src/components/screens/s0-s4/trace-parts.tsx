// S4 building blocks: label and value rows, masked fields with Show, the accounting-detail disclosure, advisor notes.
import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Textarea } from "@/components/ui/textarea";
import { useActions, useAnswers, useConfig, useCurrentUser, useFormat, useWords } from "@/app/data";
import { describeError, type ErrorInfo } from "@/app/errors";
import type { CustomerConfig, PersonalField } from "@/domain/config";
import { showField } from "@/domain/visibility";
import { Notice, useUserName } from "./shared";

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base leading-6 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function Rows({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">{children}</dl>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words tabular-nums">{children}</dd>
    </>
  );
}

export const MONO = "font-mono text-[13px]";

/** The accounting block under the plain sentences: closed for the finance lead, open for the tax advisor. */
export function AccountingDetail({ children }: { children: ReactNode }) {
  const t = useWords();
  const user = useCurrentUser();
  const [open, setOpen] = useState(user?.role.defaultDepth === "accounting");
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="group/acc flex flex-col gap-3 border-t pt-4">
      <CollapsibleTrigger className="flex w-fit items-center gap-2 rounded-sm text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
        <ChevronRight aria-hidden className="size-4 transition-transform group-data-[state=open]/acc:rotate-90" strokeWidth={1.75} />
        {open ? t("actions.hideAccountingDetail") : t("actions.showAccountingDetail")}
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-5">{children}</CollapsibleContent>
    </Collapsible>
  );
}

/** A personal field: masked until the person asks, hidden for roles that may not see it. The reveal is recorded by the server. */
export function Masked({ label, record, dataField, field, value }: { label: string; record: string; dataField: string; field: PersonalField; value: string | undefined | null }) {
  const t = useWords();
  const config = useConfig();
  const full = config as unknown as CustomerConfig;
  const user = useCurrentUser();
  const actions = useActions();
  const [shown, setShown] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const s = showField(full, user?.roleId ?? "", field, value, shown ?? undefined);
  if (s.access === "hide") return null;
  const visible = Object.values(config.roles)
    .filter((r) => r.fields[field] !== "hide")
    .map((r) => r.label)
    .join(", ");
  return (
    <Row label={label}>
      {!value ? (
        <span className="text-muted-foreground">{t("trace.notInData")}</span>
      ) : (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={MONO}>{s.text}</span>
          {s.canReveal && (
            <Button
              size="xs"
              variant="outline"
              aria-label={t("s4.showField", { label })}
              onClick={async () => {
                setFailed(false);
                try {
                  setShown(await actions.reveal(record, dataField));
                } catch {
                  setFailed(true);
                }
              }}
            >
              {t("actions.showValue")}
            </Button>
          )}
          {s.access === "mask" && shown !== null && (
            <Button size="xs" variant="outline" aria-label={t("s4.hideField", { label })} onClick={() => setShown(null)}>
              {t("s4.hide")}
            </Button>
          )}
          {failed && <span className="text-failed">{t("s4.revealFailed")}</span>}
        </span>
      )}
      {s.access === "mask" && <span className="block text-sm text-muted-foreground">{t("s4.visibleTo", { roles: visible })}</span>}
    </Row>
  );
}

/** Notes on one figure, and for the tax advisor the box to add one. */
export function Notes({ figure }: { figure: string }) {
  const t = useWords();
  const f = useFormat();
  const user = useCurrentUser();
  const answers = useAnswers();
  const actions = useActions();
  const name = useUserName();
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [sentAt, setSentAt] = useState("");
  const notes = (answers?.notes ?? []).filter((n) => n.figure === figure);
  const canNote = !!user?.can("note");
  if (!canNote && notes.length === 0) return null;
  async function send() {
    if (!text.trim()) return;
    setState("sending");
    setError(null);
    try {
      await actions.addNote(figure, text.trim());
      setSentAt(new Date().toISOString());
      setText("");
      setState("sent");
    } catch (e) {
      setError(describeError(e));
      setState("failed");
    }
  }
  return (
    <Block title={t("s4.notes.title")}>
      {notes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => (
            <li key={n.id} className="text-sm">
              <p>{n.text}</p>
              <p className="text-sm text-muted-foreground">{t("s3.noteBy", { name: name(n.userId), date: f.date(n.at) })}</p>
            </li>
          ))}
        </ul>
      )}
      {canNote && (
        <div className="flex flex-col gap-2">
          <label htmlFor="s4-note" className="text-sm font-medium">
            {t("s4.notes.label")}
          </label>
          <Textarea id="s4-note" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={3} />
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => void send()} disabled={!text.trim() || state === "sending"} className="min-w-[7rem]">
              {state === "sending" ? t("status.saving") : t("actions.sendNote")}
            </Button>
            <span className="text-sm text-muted-foreground">{t("s4.notes.hint")}</span>
          </div>
          {state === "sent" && <Notice tone="changed">{t("s4.notes.sent", { date: f.date(sentAt) })}</Notice>}
          {state === "failed" && error && (
            <Notice
              tone="failed"
              title={t("s4.notes.failed")}
              actions={
                error.retry ? (
                  <Button size="sm" variant="outline" onClick={() => void send()}>
                    {t("app.retry")}
                  </Button>
                ) : undefined
              }
            >
              {t(error.key)} {t("s4.notes.textStays")}
            </Notice>
          )}
        </div>
      )}
    </Block>
  );
}
