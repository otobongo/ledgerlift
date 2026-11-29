// Exact money. Amounts are held as integer minor units (bigint, 2 decimals) per currency.
// Never floats, never two currencies in one sum.

export interface Money {
  currency: string;
  /** Hundredths of the currency unit. */
  minor: bigint;
}

const AMOUNT = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

export function parseAmount(amount: string): bigint {
  const m = AMOUNT.exec(amount.trim());
  if (!m) throw new Error("Not a decimal amount");
  const sign = m[1] ? -1n : 1n;
  const whole = BigInt(m[2] ?? "0");
  const frac = BigInt(((m[3] ?? "") + "00").slice(0, 2));
  return sign * (whole * 100n + frac);
}

export function money(amount: string, currency: string): Money {
  return { currency, minor: parseAmount(amount) };
}

export function fromJson(m: { amount: string; currency: string }): Money {
  return money(m.amount, m.currency);
}

export function zero(currency: string): Money {
  return { currency, minor: 0n };
}

function same(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new Error(`Currency mismatch: ${a.currency} and ${b.currency}`);
}

export function add(a: Money, b: Money): Money {
  same(a, b);
  return { currency: a.currency, minor: a.minor + b.minor };
}

export function sub(a: Money, b: Money): Money {
  same(a, b);
  return { currency: a.currency, minor: a.minor - b.minor };
}

export function neg(a: Money): Money {
  return { currency: a.currency, minor: -a.minor };
}

export function abs(a: Money): Money {
  return { currency: a.currency, minor: a.minor < 0n ? -a.minor : a.minor };
}

export function compare(a: Money, b: Money): number {
  same(a, b);
  return a.minor === b.minor ? 0 : a.minor < b.minor ? -1 : 1;
}

export function isZero(a: Money): boolean {
  return a.minor === 0n;
}

/** Plain decimal string with a dot, as in the data: "-1234.50". */
export function toDecimalString(a: Money): string {
  const negative = a.minor < 0n;
  const v = negative ? -a.minor : a.minor;
  const whole = v / 100n;
  const frac = (v % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

export function toJson(a: Money): { amount: string; currency: string } {
  return { amount: toDecimalString(a), currency: a.currency };
}

/**
 * Display format from the design brief: ISO code, then the number; minus before the number.
 * Grouping and decimal marks come from the configured number locale.
 */
export function formatMoney(a: Money, numberLocale: string, opts: { code?: boolean } = {}): string {
  const negative = a.minor < 0n;
  const v = negative ? -a.minor : a.minor;
  const whole = v / 100n;
  const frac = (v % 100n).toString().padStart(2, "0");
  const nf = new Intl.NumberFormat(numberLocale, { useGrouping: true });
  const decimal = nf.formatToParts(1.5).find((p) => p.type === "decimal")?.value ?? ".";
  const number = `${negative ? "-" : ""}${nf.format(whole)}${decimal}${frac}`;
  return opts.code === false ? number : `${a.currency} ${number}`;
}

/** A sum per currency. Keys are ISO codes. Currencies are never added together. */
export class MoneyBag {
  private readonly sums = new Map<string, bigint>();

  add(m: Money | { amount: string; currency: string }): this {
    const v = "minor" in m ? m : fromJson(m);
    this.sums.set(v.currency, (this.sums.get(v.currency) ?? 0n) + v.minor);
    return this;
  }

  get(currency: string): Money {
    return { currency, minor: this.sums.get(currency) ?? 0n };
  }

  has(currency: string): boolean {
    return this.sums.has(currency);
  }

  currencies(order: string[] = []): string[] {
    const keys = [...this.sums.keys()];
    return keys.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== ib) return (ia === -1 ? 1e9 : ia) - (ib === -1 ? 1e9 : ib);
      return a.localeCompare(b);
    });
  }

  list(order: string[] = []): Money[] {
    return this.currencies(order).map((c) => this.get(c));
  }

  get size(): number {
    return this.sums.size;
  }
}
