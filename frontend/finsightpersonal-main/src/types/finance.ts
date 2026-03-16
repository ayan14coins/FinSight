export type TransactionType = 'credit' | 'debit' | 'transfer';

export type Category =
  | 'food_dining'
  | 'groceries'
  | 'transport'
  | 'fuel'
  | 'shopping'
  | 'subscriptions'
  | 'emi_loan'
  | 'utilities'
  | 'healthcare'
  | 'entertainment'
  | 'travel'
  | 'transfers'
  | 'atm_withdrawal'
  | 'income'
  | 'other';

export type EnrichmentStatus = 'pending' | 'done' | 'failed' | 'skipped';

export type AccountType = 'asset' | 'liability';

export type AccountCategory =
  | 'cash'
  | 'savings'
  | 'investment'
  | 'property'
  | 'vehicle'
  | 'loan'
  | 'credit_card'
  | 'other';

export interface Transaction {
  id: string;
  amount: number;
  type: TransactionType;
  category: Category;
  description: string;
  merchant: string;
  merchantRaw?: string;
  date: string; // ISO string
  source: 'sms' | 'manual';
  enrichmentStatus: EnrichmentStatus;
  llmConfidence?: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Budget {
  id: string;
  category: Category;
  limit: number;
  month: string; // YYYY-MM
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  accountCategory: AccountCategory;
  balance: number;
  currency: string;
  lastUpdated: string;
}

export interface NetWorthSnapshot {
  date: string;
  totalAssets: number;
  totalLiabilities: number;
  runningBalance: number;
  netWorth: number;
}

export interface DailyBudget {
  date: string; // YYYY-MM-DD
  limit: number;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  currency: string;
  smsParsingEnabled: boolean;
  smsNumbers: string[];
}

/** Categories that can have budgets set against them */
export const BUDGET_CATEGORIES: Category[] = [
  'food_dining', 'groceries', 'transport', 'fuel', 'shopping',
  'subscriptions', 'emi_loan', 'utilities', 'healthcare',
  'entertainment', 'travel', 'other',
];

export const CATEGORY_LABELS: Record<Category, string> = {
  food_dining: 'Food & Dining',
  groceries: 'Groceries',
  transport: 'Transport',
  fuel: 'Fuel',
  shopping: 'Shopping',
  subscriptions: 'Subscriptions',
  emi_loan: 'EMI / Loan Repayment',
  utilities: 'Utilities',
  healthcare: 'Healthcare',
  entertainment: 'Entertainment',
  travel: 'Travel',
  transfers: 'Transfers',
  atm_withdrawal: 'ATM Withdrawal',
  income: 'Income',
  other: 'Other',
};

export const CATEGORY_COLORS: Record<Category, string> = {
  food_dining: 'hsl(25, 95%, 53%)',
  groceries: 'hsl(80, 55%, 45%)',
  transport: 'hsl(210, 60%, 55%)',
  fuel: 'hsl(35, 80%, 50%)',
  shopping: 'hsl(330, 65%, 55%)',
  subscriptions: 'hsl(270, 55%, 55%)',
  emi_loan: 'hsl(0, 60%, 50%)',
  utilities: 'hsl(280, 55%, 55%)',
  healthcare: 'hsl(152, 55%, 45%)',
  entertainment: 'hsl(45, 90%, 50%)',
  travel: 'hsl(190, 60%, 45%)',
  transfers: 'hsl(200, 20%, 50%)',
  atm_withdrawal: 'hsl(220, 30%, 55%)',
  income: 'hsl(152, 70%, 40%)',
  other: 'hsl(220, 10%, 50%)',
};
