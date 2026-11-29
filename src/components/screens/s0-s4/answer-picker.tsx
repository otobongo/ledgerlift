// S3 second-step answers: a searchable list of the partner's open invoices or credit notes, or a validated VAT ID field.
// Candidates and the VAT ID check come from the domain (pickers.ts), the same rules the server applies on save.
import { useId, useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useConfig, useCurrentUser, useEngineData, useFormat, useWords } from "@/app/data";
import type { CustomerConfig } from "@/domain/config";
import { indexData, partnerOfDecision } from "@/domain/indexes";
import { pickerCandidates, vatIdProblem, type PickerCandidate, type PickerKind } from "@/domain/pickers";
import type { Decision } from "@/domain/types";
import { showField } from "@/domain/visibility";
import { cn } from "@/lib/utils";

export function AnswerPicker({ decision, kind, value, onChange, disabled, showProblem }: { decision: Decision; kind: PickerKind; value: string; onChange: (v: string) => void; disabled: boolean; showProblem: boolean }) {
  return kind === "vatId" ? (
    <VatIdField decision={decision} value={value} onChange={onChange} disabled={disabled} showProblem={showProblem} />
  ) : (
    <RecordCombobox decision={decision} kind={kind} value={value} onChange={onChange} disabled={disabled} showProblem={showProblem} />
  );
}

function RecordCombobox({ decision, kind, value, onChange, disabled, showProblem }: { decision: Decision; kind: "invoice" | "creditNote"; value: string; onChange: (v: string) => void; disabled: boolean; showProblem: boolean }) {
  const t = useWords();
  const f = useFormat();
  const data = useEngineData();
  const config = useConfig() as unknown as CustomerConfig;
  const user = useCurrentUser();
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const candidates = useMemo(() => (data ? pickerCandidates(indexData(data), decision, kind) : []), [data, decision, kind]);
  const partnerName = (c: PickerCandidate) => {
    const s = showField(config, user?.roleId ?? "", "partnerName", data?.partners.find((p) => p.id === c.invoice.partner_id)?.name ?? c.invoice.partner_name);
    return s.access === "hide" ? c.invoice.partner_id : s.text || c.invoice.partner_id;
  };
  const line = (c: PickerCandidate) => t("s3.picker.option", { id: c.invoice.id, date: f.date(c.invoice.date), open: f.money(c.open) });
  const diff = (c: PickerCandidate) => (!c.difference ? "" : c.difference.minor === 0n ? t("s3.picker.sameAmount") : t("s3.picker.difference", { amount: f.money(c.difference) }));
  const chosen = candidates.find((c) => c.invoice.id === value) ?? null;
  const same = candidates.filter((c) => c.samePartner);
  const others = candidates.filter((c) => !c.samePartner);
  const words = `s3.picker.${kind}`;

  if (!candidates.length) return <p className="text-sm text-muted-foreground">{t(`${words}.none`)}</p>;

  const item = (c: PickerCandidate) => (
    <CommandItem
      key={c.invoice.id}
      value={`${c.invoice.id} ${partnerName(c)} ${c.invoice.partner_id} ${f.money(c.open)}`}
      onSelect={() => {
        onChange(c.invoice.id);
        setOpen(false);
      }}
      className="items-start"
    >
      <Check aria-hidden className={cn("mt-0.5", value === c.invoice.id ? "opacity-100" : "opacity-0")} strokeWidth={1.75} />
      <span className="flex min-w-0 flex-col">
        <span className="tabular-nums">
          <span className="font-mono text-[13px]">{c.invoice.id}</span>
          {`, ${f.date(c.invoice.date)}, `}
          {t("s3.picker.openAmount", { amount: f.money(c.open) })}
        </span>
        <span className="text-xs text-muted-foreground">
          {partnerName(c)}
          {diff(c) ? `, ${diff(c)}` : ""}
        </span>
      </span>
    </CommandItem>
  );

  return (
    <div className="flex flex-col gap-1.5">
      <Label id={labelId}>{t(`${words}.label`)}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-labelledby={labelId}
            aria-invalid={showProblem && !chosen ? true : undefined}
            disabled={disabled}
            className="h-auto min-h-9 w-full max-w-[56ch] justify-between rounded-md py-1.5 text-left font-normal"
          >
            <span className={cn("truncate tabular-nums", !chosen && "text-muted-foreground")}>{chosen ? line(chosen) : t(`${words}.placeholder`)}</span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 opacity-60" strokeWidth={1.75} />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(36rem,calc(100vw-2rem))] p-0" align="start">
          <Command label={t(`${words}.search`)}>
            <CommandInput placeholder={t(`${words}.search`)} />
            <CommandList>
              <CommandEmpty>{t(`${words}.empty`)}</CommandEmpty>
              {same.length > 0 && <CommandGroup heading={t(`${words}.samePartner`)}>{same.map(item)}</CommandGroup>}
              {others.length > 0 && <CommandGroup heading={t(`${words}.others`)}>{others.map(item)}</CommandGroup>}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {chosen && diff(chosen) && <p className="text-sm text-muted-foreground">{diff(chosen)}</p>}
      {showProblem && !chosen && <p className="text-sm text-failed">{t("s3.picker.required")}</p>}
    </div>
  );
}

function VatIdField({ decision, value, onChange, disabled, showProblem }: { decision: Decision; value: string; onChange: (v: string) => void; disabled: boolean; showProblem: boolean }) {
  const t = useWords();
  const data = useEngineData();
  const id = useId();
  const country = useMemo(() => (data ? partnerOfDecision(indexData(data), decision)?.country ?? null : null), [data, decision]);
  const problem = vatIdProblem(value, country);
  const visible = problem && (showProblem || (value.length > 0 && problem !== "empty"));
  const prefix = country === "GR" ? "EL" : country ?? "DE";
  const example = prefix === "DE" ? "DE123456789" : `${prefix}12345678`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{t("s3.picker.vatId.label")}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        maxLength={40}
        aria-invalid={visible ? true : undefined}
        aria-describedby={`${id}-hint${visible ? ` ${id}-problem` : ""}`}
        className="max-w-[24ch] font-mono"
      />
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        {t("s3.picker.vatId.hint", { example })}
      </p>
      {visible && (
        <p id={`${id}-problem`} className="text-sm text-failed">
          {t(`s3.picker.vatId.problem.${problem}`, { country: country ?? "" })}
        </p>
      )}
    </div>
  );
}
