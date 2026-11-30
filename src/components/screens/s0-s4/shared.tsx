// Small building blocks shared by S0 to S4: sentence slots, figures, notices, decided-by badges.
import { Fragment, type ReactNode } from "react";
import { CircleCheck, CircleX, Cpu, EqualApproximately, GitCompare, ListChecks, LoaderCircle, TriangleAlert, UserCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Figure } from "@/components/app/figure";
import { useConfig, useFormat, useWords } from "@/app/data";
import { cn } from "@/lib/utils";
import type { Money } from "@/domain/money";

/** Fill {slot} markers in a word with React nodes (figures, links). Unknown slots stay as written. */
export function fill(template: string, slots: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/g).map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    if (name && name in slots) return <Fragment key={i}>{slots[name]}</Fragment>;
    return part ? <Fragment key={i}>{part}</Fragment> : null;
  });
}

/** A figure that opens S4. `label` names what the figure is, so the button reads "Open source of <label>". */
export function Fig({ trace, label, children, className }: { trace: string; label: string; children: ReactNode; className?: string }) {
  const t = useWords();
  return (
    <Figure trace={trace} label={t("s4.openSource", { label })} className={className}>
      {children}
    </Figure>
  );
}

/** One amount that opens its source. */
export function MoneyFig({ m, trace, label }: { m: Money; trace: string; label?: string }) {
  const f = useFormat();
  const text = f.money(m);
  return (
    <Fig trace={trace} label={label ?? text}>
      {text}
    </Fig>
  );
}

/** Amounts per currency, never added together. Empty list reads as "No amount". */
export function Amounts({ list, trace, empty, className }: { list: Money[]; trace: (m: Money) => string | null; empty?: string; className?: string }) {
  const t = useWords();
  if (!list.length) return <span className="text-muted-foreground">{empty ?? t("queue.noAmount")}</span>;
  return (
    <span className={cn("inline-flex flex-wrap justify-end gap-x-3", className)}>
      {list.map((m) => {
        const ref = trace(m);
        return ref ? <MoneyFig key={m.currency} m={m} trace={ref} /> : <PlainMoney key={m.currency} m={m} />;
      })}
    </span>
  );
}

export function PlainMoney({ m }: { m: Money }) {
  const f = useFormat();
  return <span className="tabular-nums">{f.money(m)}</span>;
}

export function moneyText(f: ReturnType<typeof useFormat>, list: Money[], emptyWord: string): string {
  return list.length ? list.map((m) => f.money(m)).join(", ") : emptyWord;
}

export type Tone = "failed" | "attention" | "verified" | "changed" | "notFinal";

const TONES: Record<Tone, { box: string; icon: string; Icon: typeof CircleX }> = {
  failed: { box: "border-failed-edge bg-failed-surface text-failed", icon: "text-failed-icon", Icon: CircleX },
  attention: { box: "border-attention-edge bg-attention-surface text-attention", icon: "text-attention-icon", Icon: TriangleAlert },
  verified: { box: "border-verified-edge bg-verified-surface text-verified", icon: "text-verified-icon", Icon: CircleCheck },
  changed: { box: "border-changed-edge bg-changed-surface text-changed", icon: "text-changed-icon", Icon: GitCompare },
  notFinal: { box: "border-dashed border-not-final-edge text-not-final", icon: "text-not-final", Icon: LoaderCircle },
};

/** A message in one of the state roles. Always an icon and words, never colour alone. */
export function Notice({ tone, title, children, actions, className }: { tone: Tone; title?: ReactNode; children?: ReactNode; actions?: ReactNode; className?: string }) {
  const { box, icon, Icon } = TONES[tone];
  return (
    <div role={tone === "failed" ? "alert" : "status"} className={cn("flex gap-3 rounded-lg border px-4 py-3 text-sm", box, className)}>
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", icon)} strokeWidth={1.75} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="text-foreground">{children}</div>}
        {actions && <div className="mt-1 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Small state word with an icon (Finished, Failed, Balanced and so on). */
export function StateWord({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { icon, Icon } = TONES[tone];
  const text = tone === "failed" ? "text-failed" : tone === "attention" ? "text-attention" : tone === "verified" ? "text-verified" : tone === "changed" ? "text-changed" : "text-not-final";
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", text)}>
      <Icon aria-hidden className={cn("size-4", icon)} strokeWidth={1.75} />
      {children}
    </span>
  );
}

const DECIDED: Record<string, { Icon: typeof Cpu; key: string }> = {
  rule: { Icon: ListChecks, key: "rule" },
  model: { Icon: Cpu, key: "model" },
  approximate: { Icon: EqualApproximately, key: "approximate" },
  fuzzy_reference: { Icon: EqualApproximately, key: "approximate" },
  person: { Icon: UserCheck, key: "person" },
};

/** Rule, Model, Approximate match, Person: a category, so a neutral outline badge. */
export function DecidedBadge({ by }: { by: string }) {
  const t = useWords();
  const d = DECIDED[by];
  const Icon = d?.Icon ?? ListChecks;
  return (
    <Badge variant="outline" className="gap-1.5 rounded-sm font-medium">
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {d ? t(`decidedBy.${d.key}`) : by}
    </Badge>
  );
}

/** The name of a user id, from config. */
export function useUserName(): (userId: string) => string {
  const config = useConfig();
  return (id) => config.users.find((u) => u.id === id)?.name ?? id;
}

/** `focusable` lets a link move focus here (the Summary tab's links into Details). */
export function SectionHeading({ children, id, className, focusable }: { children: ReactNode; id?: string; className?: string; focusable?: boolean }) {
  return (
    <h2 id={id} tabIndex={focusable ? -1 : undefined} className={cn("text-lg leading-[26px] font-semibold", focusable && "w-fit rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", className)}>
      {children}
    </h2>
  );
}

export function Label2({ children }: { children: ReactNode }) {
  return <span className="text-[13px] leading-5 font-medium text-muted-foreground">{children}</span>;
}
