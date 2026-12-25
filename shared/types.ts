export interface User {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  // Avatar tint the user picked (PATCH /api/users/me). Selected by the team queries,
  // absent elsewhere — the web components used to reach it through an `as any` cast.
  color?: string | null;
  created_at: string;
}

export interface Team {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  members?: TeamMember[];
}

export interface TeamMember {
  team_id: string;
  user_id: string;
  role: "owner" | "member";
  joined_at: string;
  user?: User;
}

export interface Payment {
  id: string;
  team_id: string | null;
  user_id: string;
  name: string;
  amount: number;
  currency: string;
  bank?: string | null; // a shared/banks.ts id
  start_date: string;
  day_of_month: number;
  total_installments: number;
  paid_installments: number;
  created_at: string;
  overrides?: PaymentOverride[];
  user?: User;
}

// One amount in a specific currency. Used for multi-currency installment overrides.
export interface CurrencyAmount {
  currency: string;
  amount: number;
}

export interface PaymentOverride {
  id: string;
  payment_id: string;
  installment_index: number;
  due_date: string | null;   // 'yyyy-MM-dd'
  amount: number | null;     // legacy single-currency amount (still honored)
  amounts?: CurrencyAmount[] | null; // multi-currency lines; takes precedence over `amount`
  created_at: string;
}

export interface PaymentInstallment {
  index: number;
  dueDate: Date;
  amount: number;
  amounts?: CurrencyAmount[]; // present when the installment has multi-currency override lines
  isPaid: boolean;
  overridden?: boolean;
}

// A forward-effective day-of-month change for a recurring series: from `from`
// (a 'yyyy-MM-01' period) onward, the series falls on `day` instead of the base
// day_of_month. Latest applicable change wins; see effectiveDayForMonth.
export interface DayChange {
  from: string; // 'yyyy-MM-01'
  day: number;
}

// A forward-effective monthly amount of a recurring series; null: typed in every month. It names its
// currency, so a later currency change of the series does not relabel the months before it.
export interface AmountChange {
  from: string; // 'yyyy-MM-01'
  amount: number | null;
  currency: string;
}

export interface RecurringPayment {
  id: string;
  team_id: string | null;
  user_id: string;
  name: string;
  currency: string;
  bank?: string | null; // a shared/banks.ts id
  day_of_month: number;
  start_month: string;       // 'yyyy-MM-01'
  end_month: string | null;  // 'yyyy-MM-01' | null
  created_at: string;
  entries?: RecurringEntry[];
  day_changes?: DayChange[] | null; // forward day-of-month changes, sorted by `from`
  amount_changes?: AmountChange[] | null; // the monthly amount over time, sorted by `from`
  user?: User;
}

// A line of a month. `kept`: stored by the app when the monthly amount changed after the month was paid,
// not typed. It holds only while the month is paid.
export interface EntryAmount extends CurrencyAmount {
  kept?: boolean;
}

export interface RecurringEntry {
  id: string;
  recurring_id: string;
  period: string;            // 'yyyy-MM-01'
  amount: number | null;     // legacy single-currency amount (still honored)
  // Multi-currency lines; takes precedence over `amount`. Empty: kept too, of a month paid without an amount.
  amounts?: EntryAmount[] | null;
  is_paid: boolean;
  paid_at: string | null;
  due_date: string | null;   // 'yyyy-MM-dd' | null
  created_at: string;
}

export interface Occurrence {
  kind: "installment" | "recurring";
  sourceId: string;
  name: string;
  bank?: string | null;
  currency: string;
  user_id: string;
  team_id: string | null;
  dueDate: Date;
  amount: number | null;
  seriesAmount?: CurrencyAmount; // the monthly amount of a recurring series in this month, when it has one
  amountFromSeries?: boolean; // `amount` is that one, not this month's own
  amountKept?: boolean; // paid at `amount`, or without one, before the monthly amount changed
  isPaid: boolean;
  installmentIndex?: number;
  totalInstallments?: number;
  period?: string;
  entryId?: string | null;
  overridden?: boolean;
}

export type GoldType = "BILEZIK" | "GRAM_ALTIN" | "CEYREK_ALTIN" | "YARIM_ALTIN" | "TAM_ALTIN";
export type FiatCurrency = "USD" | "EUR" | "GBP" | "TRY";
export type Currency = FiatCurrency | GoldType;

export interface Asset {
  id: string;
  user_id: string;
  team_id: string | null;
  bank_name: string;
  currency: Currency;
  // For fiat: face value. For BILEZIK/GRAM_ALTIN: grams. For CEYREK/YARIM/TAM: adet (pieces).
  amount: number;
  created_at: string;
  checked_at?: string | null; // when the owner last looked at the amount; null when unknown
  user?: User;
}

export interface ExchangeRates {
  // USD per 1 unit of each currency/asset type
  USD: number;          // 1
  EUR: number;          // USD per 1 EUR
  GBP: number;          // USD per 1 GBP
  TRY: number;          // USD per 1 TRY
  BILEZIK: number;      // USD per 1 gram (22 ayar bilezik)
  GRAM_ALTIN: number;   // USD per 1 gram
  CEYREK_ALTIN: number; // USD per 1 piece
  YARIM_ALTIN: number;  // USD per 1 piece
  TAM_ALTIN: number;    // USD per 1 piece
  fetchedAt: string;
  goldError?: string | null;
}

export type EventStatus = "open" | "closed";

export interface SplitEvent {
  id: string;
  name: string;
  event_date: string | null;
  created_by: string;
  status: EventStatus;
  created_at: string;
}

export interface EventParticipant {
  id: string;
  event_id: string;
  user_id: string | null;
  display_name: string | null;
  created_at: string;
  user?: Pick<User, "id" | "name" | "email" | "color"> | null;
}

export interface EventExpenseShare {
  participant_id: string;
  amount_minor: number;
}

export interface EventExpense {
  id: string;
  event_id: string;
  description: string;
  amount_minor: number;
  currency: string;
  paid_by: string;
  spent_on: string;
  created_by: string | null; // null: that person deleted their account
  created_at: string;
  shares: EventExpenseShare[];
}

export interface EventSettlement {
  id: string;
  event_id: string;
  from_participant: string;
  to_participant: string;
  amount_minor: number;
  currency: string;
  created_by: string | null; // null: that person deleted their account
  created_at: string;
}

export interface EventDetail extends SplitEvent {
  participants: EventParticipant[];
  expenses: EventExpense[];
  settlements: EventSettlement[];
}

// GET /api/events row: the caller's own net per currency (positive = owed to them).
export interface EventSummary extends SplitEvent {
  my_balance: Record<string, number>;
}

export type ExpenseSplitInput =
  | { kind: "equal"; participant_ids: string[] }
  | { kind: "exact"; shares: EventExpenseShare[] };

export interface ExpenseInput {
  description: string;
  amount_minor: number;
  currency: string;
  paid_by: string;
  spent_on: string;
  split: ExpenseSplitInput;
}
