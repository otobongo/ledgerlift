// Types for the six engine output files (one file = one API endpoint).
// Derived from profile/profile.txt. Amounts are decimal strings, always paired with a currency.

export interface MoneyJson {
  amount: string;
  currency: string;
}

export interface Account {
  account: string;
  name: string;
  type: "asset" | "liability" | "revenue" | "expense" | string;
}

export interface BankMatch {
  invoices: string[];
  kind: "full" | "partial" | "combined" | "overpayment" | "bank_fee" | string;
  decided_by: "rule" | "fuzzy_reference" | "model" | "person" | string;
  confidence: number;
  account?: string;
}

export interface BankTransaction {
  id: string;
  booking_date: string;
  value_date: string;
  amount: MoneyJson;
  currency: string;
  /** Absent when the role may not see it (server-side, see visibility.ts). */
  counterparty_name?: string;
  counterparty_iban?: string;
  /** Data field names the server sent masked. */
  _masked?: string[];
  reference: string;
  source: { file: string; id: string; load: string };
  match: BankMatch | null;
  decision_ids?: string[];
}

export interface DecisionOption {
  id: string;
  label: string;
  effect: string;
}

export interface DecisionReference {
  invoice?: string;
  file?: string;
  row?: number;
  transaction?: string;
  partner?: string;
}

export interface Decision {
  id: string;
  type: string;
  status: string;
  title: string;
  question: string;
  options: DecisionOption[];
  suggested_option: string | null;
  amount_affected: MoneyJson | null;
  references: DecisionReference[];
  why_suggested?: string;
  confidence?: number;
}

export interface Posting {
  account: string;
  debit: string;
  credit: string;
}

export interface InvoiceVersion {
  load: string;
  file: string;
  row: number;
  status_in_export: string;
  gross_in_export: MoneyJson;
}

export interface Classification {
  account: string;
  account_name: string;
  decided_by: "rule" | "model" | string;
  confidence: number;
  rule?: string;
  model_input?: string;
  needs_review?: boolean;
}

export interface Invoice {
  id: string;
  direction: "receivable" | "payable" | string;
  type: "invoice" | "credit_note" | string;
  partner_id: string;
  partner_name?: string;
  date: string;
  due_date: string;
  description: string;
  original: { net: MoneyJson; vat_rate_percent: number; vat: MoneyJson; gross: MoneyJson };
  booked: { net: MoneyJson; vat: MoneyJson; gross: MoneyJson };
  fx?: { rate_date: string; rate_usd_per_eur: string; rule: string };
  flags: string[];
  decision_ids: string[];
  source: { file: string; row: number; load: string };
  history: InvoiceVersion[];
  classification: Classification;
  postings: Posting[];
  payment: { status: string; paid: MoneyJson; open: MoneyJson };
  _masked?: string[];
}

export interface Partner {
  id: string;
  type: "customer" | "supplier" | string;
  name?: string;
  country: string | null;
  vat_id?: string;
  iban?: string;
  email?: string;
  contact_person?: string;
  city: string | null;
  flags: string[];
  source: { file: string; row: number; load: string };
  _masked?: string[];
}

export interface Load {
  id: string;
  kind: string;
  file: string;
  started_at: string;
  finished_at?: string;
  status: "succeeded" | "failed" | "running" | "waiting" | string;
  failed_step?: string;
  error?: string;
  rows_processed_before_failure?: number;
  retry_of?: string;
}

export interface Summary {
  customer: {
    name: string;
    chart_of_accounts: string;
    base_currency: string;
    migration_started: string;
    users: { name: string; role: string; can_see: string }[];
  };
  loads: Load[];
  counts: {
    invoice_rows_read: number;
    duplicate_rows_removed: number;
    invoices_loaded: number;
    invoices_corrected_in_later_export: number;
    partners_loaded: number;
    bank_transactions_loaded: number;
    bank_transactions_matched: number;
    rows_rejected: number;
    open_decisions: number;
    open_decisions_by_type: Record<string, number>;
  };
  totals_by_currency_original: Record<string, string>;
  balance_check: { debits_eur: string; credits_eur: string; balanced: boolean };
  open_items_eur_only: { receivables: string; payables: string; note: string };
}

/** The six files together. Any of them can be missing (the server answers null for a missing file). */
export interface EngineData {
  summary: Summary;
  invoices: Invoice[];
  bankTransactions: BankTransaction[];
  decisions: Decision[];
  partners: Partner[];
  accounts: Account[];
}

export const DATA_FILES = {
  summary: "summary.json",
  invoices: "invoices.json",
  bankTransactions: "bank_transactions.json",
  decisions: "decisions.json",
  partners: "partners.json",
  accounts: "accounts.json",
} as const;

export type DataFileKey = keyof typeof DATA_FILES;
