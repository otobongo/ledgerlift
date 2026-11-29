// "Add note" on one figure. The note lands in the finance lead's list. Only roles with the note capability see it.
import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { describeError, type ErrorInfo } from "@/app/errors";
import { useActions, useAnswers, useCurrentUser, useFormat, useWords } from "@/app/data";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function NoteCell({ figure, label }: { figure: string; label: string }) {
  const t = useWords();
  const fmt = useFormat();
  const user = useCurrentUser();
  const answers = useAnswers();
  const { addNote } = useActions();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<ErrorInfo | null>(null);
  if (!user?.can("note")) return null;
  const sent = (answers?.notes ?? []).filter((n) => n.figure === figure);
  const last = sent[sent.length - 1];

  async function send() {
    setBusy(true);
    setFailed(null);
    try {
      await addNote(figure, text.trim());
      setText("");
      setOpen(false);
    } catch (e) {
      setFailed(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  if (open)
    return (
      <div className="flex min-w-60 flex-col gap-2 whitespace-normal">
        <Textarea aria-label={t("s8.noteOn", { label })} value={text} onChange={(e) => setText(e.target.value)} rows={3} />
        <p className="text-sm text-muted-foreground">{t("s8.noteHint")}</p>
        {failed && (
          <p role="alert" className="text-xs text-failed">
            <span>{t("s8.noteFailed")}</span> <span>{t(failed.key)}</span>
          </p>
        )}
        <div className="flex gap-2">
          <Button size="sm" disabled={busy || !text.trim()} onClick={send}>
            {t("actions.sendNote")}
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
            {t("actions.cancel")}
          </Button>
        </div>
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-1">
      {last && <span className="text-sm text-muted-foreground">{t("s8.noteSent", { date: fmt.dateTime(last.at) })}</span>}
      <Button size="xs" variant="ghost" aria-label={t("s8.addNoteOn", { label })} onClick={() => setOpen(true)}>
        <MessageSquare aria-hidden />
        {t("s8.addNote")}
      </Button>
    </div>
  );
}
