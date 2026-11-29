// One personal field of one record: masked until the person asks, shown through the server (which records it).
import { useState } from "react";
import { useActions, useConfig, useCurrentUser, useWords } from "@/app/data";
import { Button } from "@/components/ui/button";
import { showField } from "@/domain/visibility";
import type { CustomerConfig, PersonalField } from "@/domain/config";

export function MaskedField({ record, dataField, configField, value }: { record: string; dataField: string; configField: PersonalField; value: string | undefined }) {
  const t = useWords();
  const config = useConfig();
  const user = useCurrentUser();
  const { reveal } = useActions();
  const [revealed, setRevealed] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (!user) return null;
  if (value === undefined || value === "") return <span className="text-muted-foreground">{t("trace.notInData")}</span>;
  const shown = showField(config as unknown as CustomerConfig, user.roleId, configField, value, revealed ?? undefined);
  if (shown.access === "hide") return <span className="text-muted-foreground">{t("fields.hidden")}</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono text-[13px]">{shown.text}</span>
      {shown.canReveal && (
        <Button
          variant="ghost"
          size="xs"
          aria-label={t("s8.showField", { value: shown.text })}
          onClick={async () => {
            setFailed(false);
            try {
              setRevealed(await reveal(record, dataField));
            } catch {
              setFailed(true);
            }
          }}
        >
          {t("actions.showValue")}
        </Button>
      )}
      {revealed !== null && (
        <Button variant="ghost" size="xs" onClick={() => setRevealed(null)}>
          {t("s8.hide")}
        </Button>
      )}
      {failed && (
        <span role="alert" className="text-xs text-failed">
          {t("s8.showFailed")}
        </span>
      )}
    </span>
  );
}
