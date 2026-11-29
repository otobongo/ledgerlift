// S6 Sign off: what is signed, then the one dialog in the product (short, cannot be taken back).
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useActions, useAnswers, useConfig, useCurrentUser, useEngineData, useFormat, useHandover, useQueue, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { usePageTitle } from "@/components/app/placeholder";
import { PageHeader } from "@/components/app/page-header";
import { changesSinceHandover } from "@/components/screens/s5-s9/facts";
import { ChangesTable, NotChecked } from "@/components/screens/s5-s9/lists";
import { MoneyList, PageSkeleton, Rich, Section } from "@/components/screens/s5-s9/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

export default function SignOffScreen() {
  usePageTitle("signOff");
  const t = useWords();
  const fmt = useFormat();
  const config = useConfig();
  const navigate = useNavigate();
  const h = useHandover();
  const answers = useAnswers();
  const data = useEngineData();
  const queue = useQueue();
  const user = useCurrentUser();
  const { event } = useActions();
  const [open, setOpen] = useState(false);
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!h || !answers || !data || !queue) return <PageSkeleton />;
  const changes = changesSinceHandover(data, answers);
  const progress = queue.progress;
  const unreviewed = h.unreviewed.model.length + h.unreviewed.approximate.length;
  const signed = !!answers.signedAt;
  const can = answers.canSignOff && !!user?.can("signOff");

  async function sign() {
    setBusy(true);
    setFailed(false);
    try {
      await event("signoff", true);
      setOpen(false);
      navigate(pathFor("signed", { n: 1 }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const openAmount = <MoneyList list={progress.openAmount} />;
  return (
    <div className="page-stack">
      <PageHeader
        title={t("s6.title")}
        actions={
          <>
            <Dialog
              open={open}
              onOpenChange={(o) => {
                if (busy) return;
                setOpen(o);
                if (!o) setFailed(false);
              }}
            >
              <DialogTrigger asChild>
                <Button disabled={!can} aria-describedby="signoff-reason">
                  {t("actions.signOff")}
                </Button>
              </DialogTrigger>
              <DialogContent aria-busy={busy}>
                <DialogHeader>
                  <DialogTitle>{t("s6.dialog.title")}</DialogTitle>
                  <DialogDescription>{t("s6.dialog.body")}</DialogDescription>
                </DialogHeader>
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
                  {changes.length > 0 && <li>{t("s6.dialog.changes", { count: changes.length })}</li>}
                  <li>
                    {progress.open > 0 ? <Rich text={t("s6.dialog.open", { count: progress.open })} slots={{ n: fmt.count(progress.open), amount: openAmount }} /> : t("s6.open.none")}
                  </li>
                  <li>
                    <Rich
                      text={t("s6.dialog.unreviewed")}
                      slots={{
                        model: fmt.count(h.unreviewed.model.length),
                        approximate: fmt.count(h.unreviewed.approximate.length),
                        link: (
                          <Link to={`${pathFor("handover")}#unreviewed`} className="underline underline-offset-[3px]" onClick={() => setOpen(false)}>
                            {t("s6.dialog.unreviewedLink", { count: unreviewed })}
                          </Link>
                        ),
                      }}
                    />
                  </li>
                  <li>{t("s6.dialog.notChecked")}</li>
                </ul>
                <div className="flex items-start gap-2">
                  <Checkbox id="confirm-complete" checked={ticked} disabled={busy} onCheckedChange={(v) => setTicked(v === true)} />
                  <Label htmlFor="confirm-complete" className="leading-5 font-normal">
                    {t("s6.dialog.confirm")}
                  </Label>
                </div>
                {failed && (
                  <Alert className="border-failed-edge bg-failed-surface text-failed" role="alert">
                    <AlertTitle>{t("status.failed")}</AlertTitle>
                    <AlertDescription className="text-failed">{t("s6.dialog.failed")}</AlertDescription>
                  </Alert>
                )}
                <p className="text-sm text-muted-foreground">{t("s6.dialog.recorded", { name: user?.user.name ?? "", role: user?.role.label ?? config.company.name })}</p>
                <DialogFooter className="items-center sm:justify-between">
                  <span className="text-sm text-muted-foreground">{ticked ? "" : t("s6.dialog.tickFirst")}</span>
                  <span className="flex gap-2">
                    <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
                      {t("actions.cancel")}
                    </Button>
                    <Button disabled={!ticked || busy} onClick={sign}>
                      {busy ? t("s6.dialog.signing") : failed ? t("s6.dialog.retry") : t("actions.signOff")}
                    </Button>
                  </span>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        }
        status={answers.handedOverAt ? t("s6.lead", { date: fmt.date(answers.handedOverAt) }) : undefined}
      >
        <p id="signoff-reason" className="page-header-meta">
          {signed ? t("status.frozen") : !answers.handedOverAt ? t("s6.reason.handover") : t("s6.reason.ready")}
        </p>
      </PageHeader>
      {!answers.handedOverAt && (
        <Alert className="border-attention-edge bg-attention-surface text-attention">
          <AlertTitle>{t("status.notReady")}</AlertTitle>
          <AlertDescription className="text-attention">
            {t("s6.notHandedOver")}{" "}
            <Link to={pathFor("handover")} className="underline underline-offset-[3px]">
              {t("s6.goHandover")}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {signed && (
        <Alert className="border-verified-edge bg-verified-surface text-verified">
          <AlertTitle>{t("status.signed")}</AlertTitle>
          <AlertDescription className="text-verified">
            {t("s6.alreadySigned", { date: fmt.date(answers.signedAt!) })}{" "}
            <Link to={pathFor("signed", { n: 1 })} className="underline underline-offset-[3px]">
              {t("actions.openSigned")}
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <Section id="changes" title={t("s6.changes.title")}>
        {changes.length ? <ChangesTable rows={changes} /> : <p className="text-muted-foreground">{t("s6.changes.none")}</p>}
      </Section>

      <Section id="still-open" title={t("s6.open.title")}>
        <p className="max-w-[65ch]">
          {progress.open > 0 ? <Rich text={t("s6.open.some", { count: progress.open })} slots={{ n: fmt.count(progress.open), amount: openAmount }} /> : t("s6.open.none")}
        </p>
      </Section>

      <Section id="not-checked" title={t("notChecked.title")} hint={t("s59.notCheckedHint")}>
        <NotChecked report={h} />
      </Section>
    </div>
  );
}
