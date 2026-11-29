// S2 and S3 together: the list on the left (440 wide) and the open question on the right.
// Below 1280 only one of them shows: the list, or the question as its own page.
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { useActions, useFormat, useWords } from "@/app/data";
import { describeError, type ErrorInfo } from "@/app/errors";
import { pathFor } from "@/app/routes";
import { cn } from "@/lib/utils";
import { AnswerPane } from "./answer-pane";
import { nextOpen } from "@/domain/queue";
import { QueueFilters, QueueList, useFilteredGroups, useListSearch } from "./queue-list";
import { moneyText, useUserName } from "./shared";

interface SavedState {
  count: number;
  decisionId: string;
  userId: string;
  at: string;
}

function SavedLine({ saved }: { saved: SavedState }) {
  const t = useWords();
  const f = useFormat();
  const actions = useActions();
  const name = useUserName();
  const [gone, setGone] = useState(false);
  const [failed, setFailed] = useState<ErrorInfo | null>(null);
  if (gone) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm">
      <span className="font-medium">{t("status.saved", { count: saved.count })}</span>
      <span className="text-muted-foreground">{t("s2.savedBy", { name: name(saved.userId), date: f.date(saved.at), time: f.time(saved.at) })}</span>
      <Button
        size="xs"
        variant="outline"
        onClick={async () => {
          try {
            await actions.undo({ decisionId: saved.decisionId });
            setGone(true);
          } catch (e) {
            setFailed(describeError(e));
          }
        }}
      >
        {t("actions.undo")}
      </Button>
      {failed && (
        <span role="alert" className="text-failed">
          {t("s3.undoFailed")} {t(failed.key)}
        </span>
      )}
    </div>
  );
}

/** True from the width where the list and the open question sit side by side (Tailwind xl, 1280). */
function useWide(): boolean {
  const query = "(min-width: 1280px)";
  const [wide, setWide] = useState(() => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false));
  useEffect(() => {
    if (!window.matchMedia) return;
    const mql = window.matchMedia(query);
    const on = () => setWide(mql.matches);
    on();
    mql.addEventListener?.("change", on);
    return () => mql.removeEventListener?.("change", on);
  }, []);
  return wide;
}

export function QueueWorkspace({ selectedId }: { selectedId: string | null }) {
  const t = useWords();
  const f = useFormat();
  const location = useLocation();
  const search = useListSearch();
  const wide = useWide();
  const { groups, queue } = useFilteredGroups();
  const first = selectedId ? null : nextOpen(groups, null);
  const [failures, setFailures] = useState<ReadonlyMap<string, ErrorInfo>>(new Map());
  const failedIds = useMemo(() => new Set(failures.keys()), [failures]);
  const saved = (location.state as { saved?: SavedState } | null)?.saved ?? null;

  useEffect(() => {
    document.querySelector<HTMLElement>('[data-row-link][aria-current="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);

  /** A failed save for one question, as the error that explains it; null clears it. */
  const setFailed = (id: string, error: ErrorInfo | null) =>
    setFailures((m) => {
      const next = new Map(m);
      if (error) next.set(id, error);
      else next.delete(id);
      return next;
    });

  // Side by side, an empty detail pane is dead space: open the first open question.
  if (wide && first) return <Navigate replace to={`${pathFor("question", { id: first })}${search}`} />;

  const progress = queue?.progress;
  const target = nextOpen(groups, selectedId);

  return (
    <div className="page-stack">
      {/* With one question open, its title is the page's h1 (in the answer pane); the page name steps down to h2. */}
      <PageHeader
        title={t("screens.questions")}
        level={selectedId ? 2 : 1}
        status={progress ? t("queue.progress", { answered: f.count(progress.answered), total: f.count(progress.total), amount: moneyText(f, progress.openAmount, t("queue.noAmount")) }) : undefined}
        actions={
          target && progress && progress.open > 0 ? (
            <Button asChild variant={selectedId ? "outline" : "default"}>
              <Link to={`${pathFor("question", { id: target })}${search}`}>{selectedId ? t("s2.nextOpen") : t("actions.continueQuestions")}</Link>
            </Button>
          ) : undefined
        }
      />
      <QueueFilters className={cn(selectedId && "hidden xl:flex")} />
      <div className="grid gap-6 xl:grid-cols-[440px_minmax(0,1fr)] xl:items-start">
        <div className={cn("own-scroll min-w-0 xl:sticky xl:top-[calc(var(--gi-size-bar)+var(--gi-space-24))] xl:max-h-[calc(100svh-var(--gi-size-bar)-var(--gi-space-48))] xl:overflow-y-auto xl:rounded-[var(--gi-shape-lg)]", selectedId && "hidden xl:block")}>
          <QueueList selectedId={selectedId} failedIds={failedIds} notice={saved ? <SavedLine key={saved.at} saved={saved} /> : null} />
        </div>
        <div className={cn("min-w-0", !selectedId && "hidden xl:block")}>
          {selectedId ? (
            <>
              <Link to={`${pathFor("questions")}${search}`} className="mb-4 inline-flex items-center gap-1.5 text-sm underline underline-offset-[3px] xl:hidden">
                <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} />
                {t("s3.backToList")}
              </Link>
              <AnswerPane key={selectedId} id={selectedId} failed={failures.get(selectedId) ?? null} setFailed={setFailed} />
            </>
          ) : (
            <EmptyState>
              <p className="text-muted-foreground">{t("s2.pickPrompt")}</p>
            </EmptyState>
          )}
        </div>
      </div>
    </div>
  );
}
