// Small pieces the S5 to S9 screens share: status badge, sentences with figures in them, money lists, sections.
import { Fragment, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { CircleCheck, CircleX, GitCompare, LoaderCircle, TriangleAlert } from "lucide-react";
import { Figure } from "@/components/app/figure";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat, useWords } from "@/app/data";
import { pathFor } from "@/app/routes";
import { cn } from "@/lib/utils";
import type { Money } from "@/domain/money";

export type Tone = "verified" | "attention" | "failed" | "changed" | "notFinal";

const TONES: Record<Tone, { cls: string; Icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }> }> = {
  verified: { cls: "border-verified-edge bg-verified-surface text-verified", Icon: CircleCheck },
  attention: { cls: "border-attention-edge bg-attention-surface text-attention", Icon: TriangleAlert },
  failed: { cls: "border-failed-edge bg-failed-surface text-failed", Icon: CircleX },
  changed: { cls: "border-changed-edge bg-changed-surface text-changed", Icon: GitCompare },
  notFinal: { cls: "border-dashed border-not-final-edge text-not-final", Icon: LoaderCircle },
};

/** Every state pairs a colour with an icon and a word. */
export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { cls, Icon } = TONES[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs leading-4 font-medium whitespace-nowrap", cls)}>
      <Icon className="size-3.5" aria-hidden />
      {children}
    </span>
  );
}

/** A figure that opens its source (S4). The accessible name says what it is the source of. */
export function Fig({ trace, label, children, className }: { trace: string; label: string; children: ReactNode; className?: string }) {
  const t = useWords();
  return (
    <Figure trace={trace} label={t("s59.openSource", { label })} {...(className ? { className } : {})}>
      {children}
    </Figure>
  );
}

/** A sentence from the words file with {slots} replaced by figures. */
export function Rich({ text, slots }: { text: string; slots: Record<string, ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/g).map((part, i) => {
        const m = /^\{(\w+)\}$/.exec(part);
        return m && m[1]! in slots ? <Fragment key={i}>{slots[m[1]!]}</Fragment> : part;
      })}
    </>
  );
}

/** One money value per currency, never added together. Each one is a figure when `trace` gives it a source. */
export function MoneyList({ list, trace, label, empty }: { list: Money[]; trace?: (currency: string) => string | null; label?: string; empty?: string }) {
  const t = useWords();
  const fmt = useFormat();
  if (!list.length) return <>{empty ?? t("s59.noAmount")}</>;
  return (
    <>
      {list.map((m, i) => {
        const ref = trace?.(m.currency) ?? null;
        const text = fmt.money(m);
        return (
          <Fragment key={m.currency}>
            {i > 0 && ` ${t("s59.and")} `}
            {ref ? <Fig trace={ref} label={label ?? text}>{text}</Fig> : <span className="tabular-nums">{text}</span>}
          </Fragment>
        );
      })}
    </>
  );
}

/** For counts and amounts that have no trace of their own: they open the questions list. */
export function QuestionsLink({ children, label }: { children: ReactNode; label: string }) {
  const t = useWords();
  return (
    <Link
      to={pathFor("questions")}
      aria-label={t("s59.openQuestions", { label })}
      className="rounded-sm text-primary tabular-nums no-underline decoration-solid decoration-1 underline-offset-[3px] hover:underline focus-visible:underline"
    >
      {children}
    </Link>
  );
}

export function Section({ id, title, hint, children }: { id: string; title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="surface flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg leading-[26px] font-semibold">
          {title}
        </h2>
        {hint && <p className="max-w-[65ch] text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** The h1 of a screen, focused on arrival. `status` is the one large sentence of S9. */
export function ScreenH1({ children, status = false }: { children: ReactNode; status?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className={cn("font-semibold outline-none", status ? "text-[length:var(--gi-text-title-phone-size)] leading-[1.2] tracking-[-0.01em]" : "text-2xl leading-8 tracking-[-0.01em]")}
    >
      {children}
    </h1>
  );
}

/** The top band of S1, S5 and S9: one white card with the status sentence, its primary action and up to three facts. */
export function StatusBand({ children }: { children: ReactNode }) {
  return <div className="surface flex flex-col gap-4">{children}</div>;
}

/** The one large sentence of a screen (the phone "title" size, 28 px). */
export function StatusSentence({ children, role }: { children: ReactNode; role?: "status" }) {
  return (
    <p {...(role ? { role } : {})} className="max-w-[40ch] text-[length:var(--gi-text-title-phone-size)] leading-[1.2] font-medium tracking-[-0.01em]">
      {children}
    </p>
  );
}

/** Inline label and value pairs, at most three, under a status sentence. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="m-0 flex flex-wrap gap-x-8 gap-y-2">{children}</dl>;
}
export function Fact({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Stacked label and value rows inside a section card. */
export function FactRows({ children }: { children: ReactNode }) {
  return <dl className="m-0 flex flex-col">{children}</dl>;
}
export function FactRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="fact-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A compact list with one icon per item. The icon is decoration; the words carry the meaning. */
export function IconList({ items }: { items: { key: string; Icon: LucideIcon; content: ReactNode }[] }) {
  return (
    <ul className="flex max-w-[65ch] flex-col gap-3">
      {items.map(({ key, Icon, content }) => (
        <li key={key} className="flex items-start gap-3">
          <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <span>{content}</span>
        </li>
      ))}
    </ul>
  );
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-5 w-full max-w-prose" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

/** Long tables show the first rows and a button for the rest. */
export function useLimit(initial = 20) {
  const [all, setAll] = useState(false);
  return { limit: all ? Number.POSITIVE_INFINITY : initial, all, showAll: () => setAll(true) };
}

export function ShowAll({ total, limit, onClick }: { total: number; limit: number; onClick: () => void }) {
  const t = useWords();
  const fmt = useFormat();
  if (total <= limit) return null;
  return (
    <div>
      <Button variant="outline" size="sm" onClick={onClick}>
        {t("s59.showAll", { count: fmt.count(total) })}
      </Button>
    </div>
  );
}

/** Tables sit directly in their section card: no second border (never a card in a card). */
export const TABLE_WRAP = "";
