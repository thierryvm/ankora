export type ThemeMode = "dark" | "light";
export type AccountRole = "main" | "savings" | "daily" | "cash" | "other";
export type CardNetwork = "bancontact" | "visa" | "mastercard" | "amex" | "savings";
export type CardTier = "classic" | "black" | "gold" | "platinum" | "rose";
export type RecurringKind = "income" | "fixed_bill" | "smoothed_provision";
export type Frequency = "monthly" | "quarterly" | "semiannual" | "annual";
export type CommitmentType = "tax_plan" | "loan" | "installment";
export type CommitmentStatus = "active" | "paused" | "completed";
export type TransactionKind = "income" | "expense" | "transfer";

export interface AppSettings {
  id: string;
  app_name: string;
  currency: string;
  theme: ThemeMode;
  savings_target_mode: SavingsMode;
  savings_target_amount: number;
  savings_target_percent: number;
  living_floor_amount: number;
}

export type SavingsMode = "smart" | "fixed" | "percent";

export interface Account {
  id: string;
  name: string;
  role: AccountRole;
  institution: string;
  balance: number;
  color: string;
  card_network: CardNetwork;
  card_tier: CardTier;
  iban: string;
  card_last4: string;
  sort_order: number;
}

export interface RecurringItem {
  id: string;
  title: string;
  kind: RecurringKind;
  amount: number;
  frequency: Frequency;
  account_id: string | null;
  provision_account_id: string | null;
  provisioned_so_far: number;
  due_day: number;
  next_due_date: string | null;
  /** Month (YYYY-MM) of the last payment when the bill is a loan. */
  loan_end_month?: string | null;
  /** Month (YYYY-MM) in which the loan was entered: earlier payments are taken as made. */
  loan_followed_from?: string | null;
  /** Paid by someone else: shown on its own, never part of a total or a balance. */
  tracked_only?: boolean;
  category: string;
  tax_category: string | null;
  paid_months: string[];
  active: boolean;
  notes: string;
}

export interface CommitmentPhase {
  id: string;
  commitment_id: string;
  phase_order: number;
  label: string;
  monthly_amount: number;
  months_count: number;
  months_paid: number;
  start_date: string | null;
  is_balloon_balance: boolean;
}

export interface Commitment {
  id: string;
  title: string;
  creditor: string;
  commitment_type: CommitmentType;
  total_initial: number;
  remaining_balance: number;
  account_id: string | null;
  tax_category: string | null;
  renegotiable: boolean;
  review_date: string | null;
  status: CommitmentStatus;
  paid_months: string[];
  notes: string;
  phases: CommitmentPhase[];
}

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  kind: TransactionKind;
  account_id: string | null;
  to_account_id: string | null;
  category: string;
  tax_category: string | null;
  tax_year: number;
  receipt_label: string | null;
  occurred_on: string;
  is_provision_transfer: boolean;
  notes: string;
  /** When it was saved here. Missing while it waits for the network. */
  created_at?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  avatar_url?: string | null;
  is_admin?: boolean;
  passkey_enabled: boolean;
  passkey_count?: number;
  mfa_enabled: boolean;
  mfa_verified_at?: string | null;
  mfa_backup_codes_count?: number;
  enabled_modules: {
    taxes: boolean;
    commitments: boolean;
    lissage: boolean;
    csvImport: boolean;
  };
}

export interface CategoryBudget {
  id: string;
  category: string;
  monthly_limit: number;
  color: string;
  active: boolean;
}

export interface SavingsGoal {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  icon: string;
  color: string;
  notes: string;
}

export type FeedbackKind = "bug" | "suggestion" | "coherence" | "question";
export type FeedbackStatus = "open" | "in_progress" | "resolved";

export interface UserFeedbackItem {
  id: string;
  kind: FeedbackKind;
  title: string;
  description: string;
  page_context: string;
  status: FeedbackStatus;
  admin_reply: string;
  user_email: string;
  created_at: string;
}

export interface BootstrapPayload {
  storageMode: "postgres" | "memory";
  storageNote?: string;
  user: UserProfile | null;
  settings: AppSettings;
  accounts: Account[];
  recurringItems: RecurringItem[];
  /** Kept apart from recurringItems so that no total can include them. */
  trackedLoans?: RecurringItem[];
  commitments: Commitment[];
  transactions: Transaction[];
  categoryBudgets: CategoryBudget[];
  savingsGoals: SavingsGoal[];
  feedbackItems: UserFeedbackItem[];
  readNotificationIds: string[];
}

export interface MonthlySummary {
  monthlyIncome: number;
  monthlyFixedBills: number;
  monthlySmoothedProvisions: number;
  monthlyCommitments: number;
  totalCommittedOutflows: number;
  availableAfterCommitted: number;
  recommendedFreeSavings: number;
  proactiveBufferAmount: number;
  proactiveHeadline: string;
  proactiveDetail: string;
  proactiveNextMonthTight: boolean;
  recommendedTransferToSavings: number;
  recommendedTransferToDaily: number;
  totalNetWorth: number;
  savingsAccountBalance: number;
  totalProvisionedReserve: number;
  savingsFreePocket: number;
  totalCommitmentsRemaining: number;
}

export interface UpcomingAlert {
  id: string;
  kind: "smoothed_due" | "commitment_review";
  title: string;
  dueDate: string;
  daysUntil: number;
  amount: number;
  provisionedSoFar?: number;
  urgency: "soon" | "upcoming";
  message: string;
}

export interface AnnualMonthProjection {
  monthIndex: number; // 0..11
  monthLabel: string;
  fullMonthLabel: string;
  yearMonth: string;
  income: number;
  fixedBills: number;
  smoothedTransfer: number;
  commitmentsDue: number;
  totalCommitted: number;
  freeSavings: number;
  transferToSavings: number;
  annualBillsDueCount: number;
  annualBillsDueAmount: number;
  annualBillsNames: string[];
  annualBillsDetails: { title: string; amount: number; frequency: Frequency }[];
  balloonReviewAlerts: string[];
  remainingForDaily: number;
}
