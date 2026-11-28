// S4 Where a number came from: a Sheet from the right, opened by ?trace=<ref> on any route. Drilling deeper
// stays in this one sheet with a breadcrumb (never a sheet on a sheet). Esc closes and returns focus.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useConfig, useEngineData, useWords } from "@/app/data";
import { TRACE_PARAM } from "@/app/routes";
import { parseTraceRef, trace } from "@/domain/provenance";
import type { CustomerConfig } from "@/domain/config";
import { TraceBody } from "@/components/screens/s0-s4/trace-body";

export function TraceSheet() {
  const [params, setParams] = useSearchParams();
  const t = useWords();
  const config = useConfig();
  const data = useEngineData();
  const raw = params.get(TRACE_PARAM);
  const ref = parseTraceRef(raw);
  const result = useMemo(() => (ref && data ? trace(data, config as CustomerConfig, ref) : null), [ref, data, config]);
  const [trail, setTrail] = useState<string[]>([]);

  // The trail of figures opened inside this sheet. Closing the sheet starts a new one.
  useEffect(() => {
    if (!raw) return setTrail([]);
    setTrail((tr) => {
      const i = tr.indexOf(raw);
      return i >= 0 ? tr.slice(0, i + 1) : [...tr, raw];
    });
  }, [raw]);

  const go = (to: string | null) => {
    const next = new URLSearchParams(params);
    if (to) next.set(TRACE_PARAM, to);
    else next.delete(TRACE_PARAM);
    setParams(next);
  };
  const crumb = (r: string) => {
    const p = parseTraceRef(r);
    return p ? t(`s4.crumb.${p.kind}`, { id: p.id }) : r;
  };
  const shown = trail.length ? trail : raw ? [raw] : [];

  return (
    <Sheet open={!!raw} onOpenChange={(o) => !o && go(null)}>
      <SheetContent side="right" className="w-full gap-4 overflow-y-auto sm:max-w-[560px]">
        <SheetHeader className="gap-2">
          <SheetTitle>{t("screens.source")}</SheetTitle>
          <SheetDescription className="sr-only">{raw ? crumb(raw) : ""}</SheetDescription>
          {shown.length > 0 && (
            <Breadcrumb>
              <BreadcrumbList>
                {shown.map((r, i) => (
                  <BreadcrumbItem key={r}>
                    {i === shown.length - 1 ? (
                      <BreadcrumbPage>{crumb(r)}</BreadcrumbPage>
                    ) : (
                      <>
                        <button type="button" className="rounded-sm underline underline-offset-[3px] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={() => go(r)}>
                          {crumb(r)}
                        </button>
                        <BreadcrumbSeparator />
                      </>
                    )}
                  </BreadcrumbItem>
                ))}
              </BreadcrumbList>
            </Breadcrumb>
          )}
        </SheetHeader>
        {raw && <TraceBody raw={raw} result={result} />}
      </SheetContent>
    </Sheet>
  );
}
