// "Open any number": every figure is a button that opens S4 with ?trace=<ref>. One behaviour everywhere.
import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { TRACE_PARAM } from "@/app/routes";

export function Figure({ trace, label, children, className }: { trace: string; label: string; children: ReactNode; className?: string }) {
  const [params, setParams] = useSearchParams();
  return (
    <button
      type="button"
      data-figure
      aria-label={label}
      className={cn(
        "rounded-sm underline decoration-dotted decoration-1 underline-offset-[3px] hover:bg-muted hover:decoration-solid tabular-nums",
        className,
      )}
      onClick={() => {
        const next = new URLSearchParams(params);
        next.set(TRACE_PARAM, trace);
        setParams(next);
      }}
    >
      {children}
    </button>
  );
}
