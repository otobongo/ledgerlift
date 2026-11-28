// S2 and S3 together: the list on the left (440 wide) and the open question on the right.
// Below 1280 only one of them shows: the list, or the question as its own page.
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/app/placeholder";
import { useActions, useFormat, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { cn } from "@/lib/utils";
import { AnswerPane } from "./answer-pane";
import { nextOpen } from "@/domain/queue";
import { QueueList, useFilteredGroups, useListSearch } from "./queue-list";
import { SectionHeading, useUserName } from "./shared";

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
  const [failed, setFailed] = useState(false);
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
          } catch {
            setFailed(true);
          }
        }}
      >
        {t("actions.undo")}
      </Button>
      {failed && <span className="text-failed">{t("s3.saveFailed")}</span>}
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
  const location = useLocation();
  const search = useListSearch();
  const wide = useWide();
  const { groups } = useFilteredGroups();
  const first = selectedId ? null : nextOpen(groups, null);
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set());
  const saved = (location.state as { saved?: SavedState } | null)?.saved ?? null;

  useEffect(() => {
    document.querySelector<HTMLElement>('[data-row-link][aria-current="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [selectedId]);

  const setFailed = (id: string, failed: boolean) =>
    setFailedIds((s) => {
      const next = new Set(s);
      if (failed) next.add(id);
      else next.delete(id);
      return next;
    });

  // Side by side, an empty detail pane is dead space: open the first open question.
  if (wide && first) return <Navigate replace to={`${pathFor("question", { id: first })}${search}`} />;

  const heading = selectedId ? <SectionHeading>{t("screens.questions")}</SectionHeading> : <PageHeading>{t("screens.questions")}</PageHeading>;

  return (
    <div className="grid gap-8 xl:grid-cols-[440px_minmax(0,1fr)]">
      <div className={cn("min-w-0", selectedId && "hidden xl:block")}>
        <QueueList selectedId={selectedId} heading={heading} failedIds={failedIds} notice={saved ? <SavedLine key={saved.at} saved={saved} /> : null} />
      </div>
      <div className={cn("min-w-0", !selectedId && "hidden xl:block")}>
        {selectedId ? (
          <>
            <Link to={`${pathFor("questions")}${search}`} className="mb-4 inline-flex items-center gap-1.5 text-sm underline underline-offset-[3px] xl:hidden">
              <ArrowLeft aria-hidden className="size-4" strokeWidth={1.75} />
              {t("s3.backToList")}
            </Link>
            <AnswerPane key={selectedId} id={selectedId} failed={failedIds.has(selectedId)} setFailed={setFailed} />
          </>
        ) : (
          <p className="max-w-[40ch] pt-16 text-muted-foreground">{t("s2.pickPrompt")}</p>
        )}
      </div>
    </div>
  );
}
