// S2 the queue: filters, groups by partner (money first), rows, bulk accept with blocked rows and reasons.
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronRight, ChevronsUpDown, MessageSquare, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useActions, useConfig, useCurrentUser, useEngineData, useFormat, useQueue, useWords } from "@/app/data";
import { pathFor, TRACE_PARAM } from "@/app/routes";
import { questionTypeWords, type CustomerConfig } from "@/domain/config";
import { fromJson } from "@/domain/money";
import { buildQueue, filterItems, nextOpen, type QueueGroup, type QueueItem, type QueueOrder } from "@/domain/queue";
import { showField } from "@/domain/visibility";
import { cn } from "@/lib/utils";
import { Fig, Notice, moneyText } from "./shared";

export const BLOCK_KEY: Record<string, string> = {
  changesVat: "s2.block.changesVat",
  aboveLimit: "queue.aboveLimit",
  noSuggestion: "queue.noBulkSuggestion",
  needsChoice: "s2.block.needsChoice",
  noAmount: "s2.block.noAmount",
  otherCurrency: "s2.block.otherCurrency",
};

const SELECT = "h-8 w-auto max-w-[9.5rem] min-w-0 rounded-md border border-input bg-background px-2 text-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none";

export function useListSearch() {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.delete(TRACE_PARAM);
  const s = next.toString();
  return s ? `?${s}` : "";
}

/** The queue as the filters in the address see it: same groups for the list and for "Save and next". */
export function useFilteredGroups() {
  const config = useConfig();
  const full = config as unknown as CustomerConfig;
  const queue = useQueue();
  const [params] = useSearchParams();
  const order = (params.get("order") as QueueOrder | null) ?? config.ranking.default;
  const typeFilter = params.get("type") ?? "";
  const partnerFilter = params.get("partner") ?? "";
  const vatFilter = params.get("vat") === "1";
  const filtered = useMemo(
    () => (queue ? filterItems(queue.items, { type: typeFilter || undefined, partnerId: partnerFilter || undefined, canChangeVat: vatFilter ? true : undefined }) : []),
    [queue, typeFilter, partnerFilter, vatFilter],
  );
  const groups = useMemo(() => buildQueue(filtered, full, order), [filtered, full, order]);
  return { queue, order, groups, filtered, typeFilter, partnerFilter, vatFilter };
}

export function QueueList({ selectedId, heading, failedIds, notice }: { selectedId: string | null; heading: ReactNode; failedIds: Set<string>; notice: ReactNode }) {
  const t = useWords();
  const f = useFormat();
  const config = useConfig();
  const full = config as unknown as CustomerConfig;
  const data = useEngineData();
  const user = useCurrentUser();
  const actions = useActions();
  const queue = useQueue();
  const [params, setParams] = useSearchParams();
  const search = useListSearch();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [bulkError, setBulkError] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const { order, groups, filtered, typeFilter, partnerFilter, vatFilter } = useFilteredGroups();
  const canBulk = !!user?.can("bulkAccept");

  const partnerName = (id: string | null): string => {
    const p = data?.partners.find((x) => x.id === id);
    if (!p) return t("trace.notInData");
    const s = showField(full, user?.roleId ?? "", "partnerName", p.name);
    return s.access === "hide" ? t("fields.hidden") : s.text || t("trace.notInData");
  };
  const optionLabel = (item: QueueItem): string | null => item.decision.options.find((o) => o.id === item.decision.suggested_option)?.label ?? null;

  if (!queue) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        {heading}
        <span className="sr-only">{t("app.loading")}</span>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const anyFilter = !!(typeFilter || partnerFilter || vatFilter);
  const clear = () => {
    const next = new URLSearchParams(params);
    for (const k of ["type", "partner", "vat"]) next.delete(k);
    setParams(next, { replace: true });
  };

  // Type filter: only types that occur, with their question count. Partner filter: partners with questions, open count.
  const typeCount = new Map<string, number>();
  for (const i of queue.items) typeCount.set(i.decision.type, (typeCount.get(i.decision.type) ?? 0) + 1);
  const types = [...typeCount.keys()];
  const partnerIds = [...new Set(queue.items.map((i) => i.partnerId).filter((x): x is string => !!x))];
  const partners = partnerIds
    .map((id) => ({ id, name: partnerName(id), type: data?.partners.find((p) => p.id === id)?.type ?? "customer", open: queue.items.filter((i) => i.partnerId === id && !i.answered).length }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const nameCount = new Map<string, number>();
  for (const p of partners) nameCount.set(p.name, (nameCount.get(p.name) ?? 0) + 1);
  const { progress } = queue;
  const eligible = filtered.filter((i) => i.bulk.eligible);
  const chosen = [...picked].filter((id) => eligible.some((i) => i.decision.id === id));
  const target = nextOpen(groups, selectedId);

  async function accept() {
    setBusy(true);
    setBulkError(false);
    try {
      const r = await actions.bulkAccept(chosen);
      const now = new Date().toISOString();
      const who = user?.user.name ?? "";
      setDone(
        [t("s2.bulkDone", { count: r.accepted.length, name: who, date: f.date(now), time: f.time(now) }), r.skipped.length ? t("s2.bulkSkipped", { count: r.skipped.length }) : ""].filter(Boolean).join(" "),
      );
      setPicked(new Set());
    } catch {
      setBulkError(true);
    } finally {
      setBusy(false);
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const links = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-row-link]")];
    const i = links.indexOf(document.activeElement as HTMLElement);
    if (i === -1) return;
    e.preventDefault();
    links[Math.min(links.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus();
  };

  const groupName = (g: QueueGroup) => {
    if (g.kind !== "partner") return g.type ? questionTypeWords(config.words, g.type).label : t("queue.noPartner");
    const name = partnerName(g.partnerId);
    return (nameCount.get(name) ?? 0) > 1 ? `${name}, ${g.partnerId}` : name;
  };
  const groupKeys = groups.filter((g) => g.kind !== "all").map((g) => g.key);
  const collapseAll = () => {
    setClosed(new Set(groupKeys));
    setOpen(new Set());
  };
  const expandAll = () => {
    setClosed(new Set());
    setOpen(new Set(groupKeys));
  };

  return (
    <div className="surface flex flex-col gap-4">
      {heading}
      <p className="text-sm">{t("queue.progress", { answered: f.count(progress.answered), total: f.count(progress.total), amount: moneyText(f, progress.openAmount, t("queue.noAmount")) })}</p>
      <div className="flex flex-wrap items-center gap-3">
        {target && progress.open > 0 && (
          <Button asChild size="sm">
            <Link to={`${pathFor("question", { id: target })}${search}`}>{selectedId ? t("s2.nextOpen") : t("actions.continueQuestions")}</Link>
          </Button>
        )}
      </div>

      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => e.preventDefault()} aria-label={t("s2.filters")}>
        <select aria-label={t("s2.filter.type")} className={cn(SELECT, "max-w-none")} value={typeFilter} onChange={(e) => setParam("type", e.target.value)}>
          <option value="">{t("s2.filter.allTypes")}</option>
          {types.map((ty) => {
            const label = questionTypeWords(config.words, ty).label;
            return (
              <option key={ty} value={ty} label={`${label} (${f.count(typeCount.get(ty) ?? 0)})`}>
                {label}
              </option>
            );
          })}
        </select>
        <PartnerFilter partners={partners} value={partnerFilter} collides={(name) => (nameCount.get(name) ?? 0) > 1} onChange={(v) => setParam("partner", v)} />
        <label className="flex items-center gap-1.5 text-sm">
          <Checkbox checked={vatFilter} onCheckedChange={(c) => setParam("vat", c === true ? "1" : "")} />
          {t("queue.canChangeVat")}
        </label>
        <label className="ml-auto flex items-center gap-1.5 text-sm" title={t("s2.groupBy.note")}>
          <span className="text-muted-foreground">{t("s2.groupBy.label")}</span>
          <select aria-label={t("s2.groupBy.label")} aria-describedby="s2-order-note" className={cn(SELECT, "max-w-none")} value={order} onChange={(e) => setParam("order", e.target.value === config.ranking.default ? "" : e.target.value)}>
            {(["partner-money", "type", "money"] as const).map((o) => (
              <option key={o} value={o}>
                {t(`s2.groupBy.${o}`)}
              </option>
            ))}
          </select>
        </label>
        <span id="s2-order-note" className="sr-only">
          {t("s2.groupBy.note")}
        </span>
        {anyFilter && filtered.length > 0 && (
          <Button type="button" variant="ghost" size="xs" onClick={clear}>
            {t("actions.clearFilters")}
          </Button>
        )}
      </form>

      {notice}
      {done && <Notice tone="changed">{done}</Notice>}
      {bulkError && (
        <Notice
          tone="failed"
          title={t("s2.bulkFailed")}
          actions={
            <Button size="sm" variant="outline" onClick={accept} disabled={busy}>
              {t("app.retry")}
            </Button>
          }
        />
      )}

      {canBulk && chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <Button size="sm" disabled={busy} onClick={accept} className="min-w-[11rem]">
            {busy ? t("status.saving") : t("actions.acceptSuggestions", { count: chosen.length })}
          </Button>
          <span className="text-muted-foreground">
            {t("s2.selected", { count: chosen.length })}. {t("queue.bulkRecorded")}
          </span>
          <button type="button" className="rounded-sm underline underline-offset-[3px]" onClick={() => setPicked(new Set())}>
            {t("s2.clearSelection")}
          </button>
        </div>
      )}

      {progress.total > 0 && progress.open === 0 && (
        <Notice
          tone="verified"
          actions={
            user?.role.screens.includes("handover") ? (
              <Button asChild size="sm">
                <Link to={pathFor("handover")}>{t("actions.checkBeforeHandover")}</Link>
              </Button>
            ) : undefined
          }
        >
          {t("queue.empty")}
        </Notice>
      )}

      {filtered.length === 0 && queue.items.length > 0 && (
        <div className="flex flex-col items-start gap-2 py-4">
          <p>{t("queue.noMatch")}</p>
          <Button variant="outline" size="sm" onClick={clear}>
            {t("actions.clearFilters")}
          </Button>
        </div>
      )}
      {queue.items.length === 0 && <p className="py-4">{t("s2.none")}</p>}

      {canBulk && eligible.length > 0 && chosen.length === 0 && (
        <p className="text-sm">
          <button type="button" className="rounded-sm underline underline-offset-[3px]" onClick={() => setPicked(new Set(eligible.map((i) => i.decision.id)))}>
            {t("s2.selectEligible", { count: eligible.length })}
          </button>
        </p>
      )}

      {groupKeys.length > 1 && (
        <div className="flex gap-3 text-sm">
          <button type="button" className="rounded-sm underline underline-offset-[3px]" onClick={collapseAll}>
            {t("s2.collapseAll")}
          </button>
          <button type="button" className="rounded-sm underline underline-offset-[3px]" onClick={expandAll}>
            {t("s2.expandAll")}
          </button>
        </div>
      )}

      <div onKeyDown={onKeyDown} className="flex flex-col gap-6">
        {groups.map((g) => {
          const holdsSelected = g.items.some((i) => i.decision.id === selectedId);
          const collapsed = g.kind !== "all" && !holdsSelected && (closed.has(g.key) || (g.openCount === 0 && !open.has(g.key)));
          const toggle = () => {
            if (collapsed) {
              setClosed((s) => new Set([...s].filter((k) => k !== g.key)));
              setOpen((s) => new Set([...s, g.key]));
            } else {
              setClosed((s) => new Set([...s, g.key]));
              setOpen((s) => new Set([...s].filter((k) => k !== g.key)));
            }
          };
          const name = groupName(g);
          return (
            <section key={g.key} aria-label={name} className="flex flex-col">
              {g.kind !== "all" && (
                <div className="flex items-baseline justify-between gap-3 border-b pb-1.5">
                  <h2 className="min-w-0 truncate text-sm font-semibold" title={name}>
                    {name}
                  </h2>
                  <p className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
                    {t("queue.groupCount", { count: g.items.length })} · {moneyText(f, g.open.length ? g.open : g.total, t("queue.noAmount"))} · {t("s2.groupProgress", { answered: f.count(g.items.length - g.openCount), total: f.count(g.items.length) })}
                    {!holdsSelected && (
                      <button type="button" className="ml-2 rounded-sm underline underline-offset-[3px]" aria-expanded={!collapsed} onClick={toggle}>
                        {collapsed ? t("s2.show") : t("s2.hide")}
                      </button>
                    )}
                  </p>
                </div>
              )}
              {!collapsed && (
                <ul className="flex flex-col">
                  {g.items.map((item) => (
                    <Row
                      key={item.decision.id}
                      item={item}
                      selected={item.decision.id === selectedId}
                      canBulk={canBulk}
                      checked={picked.has(item.decision.id)}
                      onCheck={(c) => setPicked((s) => new Set(c ? [...s, item.decision.id] : [...s].filter((x) => x !== item.decision.id)))}
                      suggestion={optionLabel(item)}
                      failed={failedIds.has(item.decision.id)}
                      search={search}
                      limit={f.money(fromJson(config.thresholds.bulkAcceptLimit))}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Row({ item, selected, canBulk, checked, onCheck, suggestion, failed, search, limit }: { item: QueueItem; selected: boolean; canBulk: boolean; checked: boolean; onCheck: (c: boolean) => void; suggestion: string | null; failed: boolean; search: string; limit: string }) {
  const t = useWords();
  const f = useFormat();
  const d = item.decision;
  const blocked = canBulk && !item.answered && !item.bulk.eligible && item.bulk.reason ? t(BLOCK_KEY[item.bulk.reason] ?? "s2.block.noAmount", { amount: limit }) : undefined;
  return (
    <li className={cn("grid items-start gap-x-2 border-b py-2.5", canBulk ? "grid-cols-[1.5rem_1fr_auto]" : "grid-cols-[1fr_auto]", selected && "bg-muted")}>
      {canBulk && (
        <div className="pt-0.5">
          <Checkbox checked={checked} disabled={!item.bulk.eligible} title={blocked} onCheckedChange={(c) => onCheck(c === true)} aria-label={t("s2.select", { title: d.title })} />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <Link
          to={`${pathFor("question", { id: d.id })}${search}`}
          data-row-link
          aria-current={selected ? "true" : undefined}
          className="block rounded-sm px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <span className="line-clamp-2 text-sm font-medium">{d.title}</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{suggestion ? t("queue.suggested", { option: suggestion }) : t("s2.noSuggestionShort")}</span>
        </Link>
        {(item.canChangeVat || item.sharesRecordWith.length > 0 || item.noteCount > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {item.canChangeVat && (
              <Badge variant="outline" className="gap-1 rounded-sm border-attention-edge bg-attention-surface font-medium text-attention">
                <TriangleAlert aria-hidden className="size-3.5 text-attention-icon" strokeWidth={1.75} />
                {t("queue.canChangeVat")}
              </Badge>
            )}
            {item.sharesRecordWith.length > 0 && (
              <Badge variant="outline" className="rounded-sm font-medium">
                {t("queue.twoQuestions")}
              </Badge>
            )}
            {item.noteCount > 0 && (
              <Badge variant="outline" className="gap-1 rounded-sm font-medium">
                <MessageSquare aria-hidden className="size-3.5" strokeWidth={1.75} />
                {t("queue.fromAdvisor")}
              </Badge>
            )}
          </div>
        )}
        {item.currencyMismatch && item.amount && <p className="px-1 text-sm text-muted-foreground">{t("s2.currencyNote", { engine: item.engineCurrency ?? "", currency: item.amount.currency })}</p>}
      </div>
      <div className="flex flex-col items-end gap-1 text-sm">
        {item.amount ? (
          <Fig trace={`decision:${d.id}`} label={t("s2.label.amount", { amount: f.money(item.amount), title: d.title })}>
            {f.money(item.amount)}
          </Fig>
        ) : (
          <span className="text-muted-foreground">{t("queue.noAmount")}</span>
        )}
        <span className={cn("inline-flex items-center gap-1 text-xs", failed ? "font-medium text-failed" : "text-muted-foreground")}>
          {failed ? t("status.saveFailed") : item.answered ? t("status.answered") : t("status.open")}
          {selected && <ChevronRight aria-hidden className="size-3.5" strokeWidth={1.75} />}
        </span>
      </div>
    </li>
  );
}

/** S2 partner filter: a searchable list grouped into customers and suppliers, with the id and open count on each. */
function PartnerFilter({ partners, value, collides, onChange }: { partners: { id: string; name: string; type: string; open: number }[]; value: string; collides: (name: string) => boolean; onChange: (v: string) => void }) {
  const t = useWords();
  const f = useFormat();
  const [isOpen, setIsOpen] = useState(false);
  const chosen = partners.find((p) => p.id === value) ?? null;
  const label = (p: { name: string; id: string }) => (collides(p.name) ? `${p.name}, ${p.id}` : p.name);
  const groups = [
    { key: "customers", list: partners.filter((p) => p.type !== "supplier") },
    { key: "suppliers", list: partners.filter((p) => p.type === "supplier") },
  ].filter((g) => g.list.length);
  const pick = (v: string) => {
    onChange(v);
    setIsOpen(false);
  };
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" role="combobox" aria-expanded={isOpen} aria-label={t("s2.filter.partner")} className="h-8 max-w-[16rem] justify-between gap-1.5 rounded-md px-2 text-xs font-normal">
          <span className="truncate">{chosen ? label(chosen) : t("s2.filter.allPartners")}</span>
          <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 opacity-60" strokeWidth={1.75} />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0" align="start">
        <Command label={t("s2.filter.partnerSearch")}>
          <CommandInput placeholder={t("s2.filter.partnerSearch")} />
          <CommandList>
            <CommandEmpty>{t("s2.filter.partnerEmpty")}</CommandEmpty>
            <CommandGroup>
              <CommandItem value={`__all ${t("s2.filter.allPartners")}`} onSelect={() => pick("")}>
                <Check aria-hidden className={cn(value ? "opacity-0" : "opacity-100")} strokeWidth={1.75} />
                {t("s2.filter.allPartners")}
              </CommandItem>
            </CommandGroup>
            {groups.map((g) => (
              <CommandGroup key={g.key} heading={t(`s2.filter.${g.key}`)}>
                {g.list.map((p) => (
                  <CommandItem key={p.id} value={`${p.name} ${p.id}`} onSelect={() => pick(p.id)}>
                    <Check aria-hidden className={cn(value === p.id ? "opacity-100" : "opacity-0")} strokeWidth={1.75} />
                    <span className="tabular-nums">{t("s2.filter.partnerOption", { name: p.name, id: p.id, count: f.count(p.open) })}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
