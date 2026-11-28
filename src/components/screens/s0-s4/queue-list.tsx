// S2 the queue: filters, groups by partner (money first), rows, bulk accept with blocked rows and reasons.
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, MessageSquare, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { useActions, useConfig, useCurrentUser, useEngineData, useFormat, useQueue, useWords } from "@/app/data";
import { pathFor, TRACE_PARAM } from "@/app/routes";
import { questionTypeWords, type CustomerConfig } from "@/domain/config";
import { fromJson } from "@/domain/money";
import { buildQueue, filterItems, nextOpen, type QueueGroup, type QueueItem, type QueueOrder } from "@/domain/queue";
import { showField } from "@/domain/visibility";
import { cn } from "@/lib/utils";
import { Fig, Notice, moneyText } from "./shared";

const BLOCK_KEY: Record<string, string> = {
  changesVat: "s2.block.changesVat",
  aboveLimit: "queue.aboveLimit",
  noSuggestion: "queue.noBulkSuggestion",
  noAmount: "s2.block.noAmount",
  otherCurrency: "s2.block.otherCurrency",
};

const SELECT = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none";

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

  const types = [...new Set(queue.items.map((i) => i.decision.type))];
  const partners = [...new Set(queue.items.map((i) => i.partnerId).filter((x): x is string => !!x))].map((id) => ({ id, name: partnerName(id) })).sort((a, b) => a.name.localeCompare(b.name));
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

  const groupName = (g: QueueGroup) => (g.kind === "partner" ? partnerName(g.partnerId) : g.type ? questionTypeWords(config.words, g.type).label : t("queue.noPartner"));

  return (
    <div className="flex flex-col gap-4">
      {heading}
      <p className="text-sm">{t("queue.progress", { answered: f.count(progress.answered), total: f.count(progress.total), amount: moneyText(f, progress.openAmount, t("queue.noAmount")) })}</p>
      <div className="flex flex-wrap items-center gap-3">
        {target && progress.open > 0 && (
          <Button asChild size="sm">
            <Link to={`${pathFor("question", { id: target })}${search}`}>{t("actions.continueQuestions")}</Link>
          </Button>
        )}
      </div>

      <form className="grid grid-cols-2 gap-3" onSubmit={(e) => e.preventDefault()} aria-label={t("s2.filters")}>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t("s2.filter.type")}
          <select className={SELECT} value={typeFilter} onChange={(e) => setParam("type", e.target.value)}>
            <option value="">{t("s2.filter.allTypes")}</option>
            {types.map((ty) => (
              <option key={ty} value={ty}>
                {questionTypeWords(config.words, ty).label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t("s2.filter.partner")}
          <select className={SELECT} value={partnerFilter} onChange={(e) => setParam("partner", e.target.value)}>
            <option value="">{t("s2.filter.allPartners")}</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          {t("s2.filter.order")}
          <select className={SELECT} value={order} onChange={(e) => setParam("order", e.target.value === config.ranking.default ? "" : e.target.value)}>
            {(["partner-money", "money", "type"] as const).map((o) => (
              <option key={o} value={o}>
                {t(`queue.orders.${o}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <Checkbox checked={vatFilter} onCheckedChange={(c) => setParam("vat", c === true ? "1" : "")} />
          {t("queue.canChangeVat")}
        </label>
        {anyFilter && filtered.length > 0 && (
          <div className="col-span-2">
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              {t("actions.clearFilters")}
            </Button>
          </div>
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

      {canBulk && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <Button
            size="sm"
            disabled={chosen.length === 0 || busy}
            onClick={accept}
            className="min-w-[11rem]"
          >
            {busy ? t("status.saving") : t("actions.acceptSuggestions", { count: chosen.length })}
          </Button>
          <button type="button" className="rounded-sm underline underline-offset-[3px] disabled:no-underline disabled:opacity-60" disabled={eligible.length === 0} onClick={() => setPicked(new Set(eligible.map((i) => i.decision.id)))}>
            {t("s2.selectEligible", { count: eligible.length })}
          </button>
          <span className="text-muted-foreground">{chosen.length > 0 ? t("s2.selected", { count: chosen.length }) : t("queue.bulkRecorded")}</span>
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

      <div onKeyDown={onKeyDown} className="flex flex-col gap-6">
        {groups.map((g) => {
          const collapsed = g.openCount === 0 && !open.has(g.key) && !g.items.some((i) => i.decision.id === selectedId) && g.kind !== "all";
          const name = groupName(g);
          return (
            <section key={g.key} aria-label={name} className="flex flex-col">
              {g.kind !== "all" && (
                <div className="flex items-baseline justify-between gap-3 border-b pb-1.5">
                  <h3 className="min-w-0 truncate text-sm font-semibold" title={name}>
                    {name}
                  </h3>
                  <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {t("queue.groupCount", { count: g.items.length })} · {moneyText(f, g.open.length ? g.open : g.total, t("queue.noAmount"))}
                    {collapsed || g.openCount === 0 ? (
                      <button type="button" className="ml-2 rounded-sm underline underline-offset-[3px]" aria-expanded={!collapsed} onClick={() => setOpen((s) => new Set(collapsed ? [...s, g.key] : [...s].filter((k) => k !== g.key)))}>
                        {collapsed ? t("s2.show") : t("s2.hide")}
                      </button>
                    ) : null}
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
  const config = useConfig();
  const d = item.decision;
  const typeLabel = questionTypeWords(config.words, d.type).label;
  const reason = canBulk && !item.answered && item.bulk.reason ? t(BLOCK_KEY[item.bulk.reason] ?? "s2.block.noAmount", { amount: limit }) : null;
  return (
    <li className={cn("grid items-start gap-x-2 border-b py-2.5", canBulk ? "grid-cols-[1.5rem_1fr_auto]" : "grid-cols-[1fr_auto]", selected && "bg-muted")}>
      {canBulk && (
        <div className="pt-0.5">
          <Checkbox checked={checked} disabled={!item.bulk.eligible} onCheckedChange={(c) => onCheck(c === true)} aria-label={t("s2.select", { title: d.title })} />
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
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {typeLabel} · {suggestion ? t("queue.suggested", { option: suggestion }) : t("s2.noSuggestionShort")}
          </span>
        </Link>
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
        {reason && <p className="px-1 text-xs text-muted-foreground">{reason}</p>}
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
