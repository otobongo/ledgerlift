// Display formatting from the customer's locale. Every figure on screen goes through these.
import type { CustomerConfig } from "@/domain/config";
import { formatMoney, type Money } from "@/domain/money";

export interface Formatter {
  money: (m: Money, opts?: { code?: boolean }) => string;
  count: (n: number) => string;
  percent: (n: number) => string;
  confidence: (n: number) => string;
  date: (iso: string) => string;
  dateTime: (iso: string) => string;
  time: (iso: string) => string;
  month: (yyyyMm: string) => string;
}

export function makeFormatter(config: Pick<CustomerConfig, "locale">): Formatter {
  const { numberLocale, dateLocale, timeZone } = config.locale;
  const n = new Intl.NumberFormat(numberLocale);
  const c = new Intl.NumberFormat(numberLocale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const d = new Intl.DateTimeFormat(dateLocale, { day: "numeric", month: "short", year: "numeric", timeZone });
  const dt = new Intl.DateTimeFormat(dateLocale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
  const t = new Intl.DateTimeFormat(dateLocale, { hour: "2-digit", minute: "2-digit", timeZone });
  const m = new Intl.DateTimeFormat(dateLocale, { month: "long", year: "numeric", timeZone: "UTC" });
  // Date-only strings are calendar dates: format them in UTC so the day never shifts.
  const dateOnly = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Intl.DateTimeFormat(dateLocale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`)) : d.format(new Date(iso)));
  return {
    money: (x, opts) => formatMoney(x, numberLocale, opts),
    count: (x) => n.format(x),
    percent: (x) => `${n.format(x)} %`,
    confidence: (x) => c.format(x),
    date: dateOnly,
    dateTime: (iso) => dt.format(new Date(iso)),
    time: (iso) => t.format(new Date(iso)),
    month: (ym) => m.format(new Date(`${ym}-01T00:00:00Z`)),
  };
}
