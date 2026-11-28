// S4 container: a Sheet from the right, opened by ?trace=<ref> on any route. The S4 builder fills the body
// from trace() in src/domain/provenance.ts. Esc closes and returns focus (Radix handles the focus).
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useConfig, useEngineData, useWords } from "@/app/data";
import { TRACE_PARAM } from "@/app/routes";
import { parseTraceRef, trace } from "@/domain/provenance";
import type { CustomerConfig } from "@/domain/config";

export function TraceSheet() {
  const [params, setParams] = useSearchParams();
  const t = useWords();
  const config = useConfig();
  const data = useEngineData();
  const raw = params.get(TRACE_PARAM);
  const ref = parseTraceRef(raw);
  const result = useMemo(() => (ref && data ? trace(data, config as CustomerConfig, ref) : null), [ref, data, config]);
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete(TRACE_PARAM);
    setParams(next);
  };
  return (
    <Sheet open={!!raw} onOpenChange={(o) => !o && close()}>
      <SheetContent side="right" className="w-full sm:max-w-[560px]">
        <SheetHeader>
          <SheetTitle>{t("screens.source")}</SheetTitle>
          <SheetDescription className="font-mono text-[13px]">{raw}</SheetDescription>
        </SheetHeader>
        <div className="px-4 text-muted-foreground">{result?.kind === "missing" || !result ? t("trace.notInData") : t("app.placeholder")}</div>
      </SheetContent>
    </Sheet>
  );
}
