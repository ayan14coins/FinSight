/**
 * Dexie (IndexedDB) database for FinSight.
 *
 * This is the single source of truth for all local data in the browser.
 * When the app moves to Android via Capacitor, the FinSightDbWeb class
 * in plugins/FinSightDb.ts is the only file that gets swapped to use
 * the native SQLite bridge instead.
 */

import Dexie, { type Table } from 'dexie';
import type {
  Transaction,
  Budget,
  Account,
  Category,
  TransactionType,
  EnrichmentStatus,
  AccountType,
  AccountCategory,
} from '@/types/finance';

// ── Row interfaces (match Room entities from backend_offline/schema.md) ──

export interface TransactionRow {
  id: string;
  amount: number;
  type: TransactionType;
  category: Category;
  merchant: string;
  merchantRaw: string;
  description: string;
  date: string; // YYYY-MM-DD or ISO string
  source: 'sms' | 'manual';
  enrichmentStatus: EnrichmentStatus;
  llmConfidence: number;
  notes: string;
  accountId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetRow {
  id: string;
  category: Category;
  limit: number;
  month: string; // YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export interface AccountRow {
  id: string;
  name: string;
  type: AccountType;
  accountCategory: AccountCategory;
  balance: number;
  currency: string;
  icon: string;
  isActive: number; // 1 = active, 0 = inactive (numeric for IndexedDB index compatibility)
  createdAt: string;
  updatedAt: string;
}

export interface SmsQueueRow {
  id?: number; // auto-increment
  sender: string;
  body: string;
  receivedAt: number;
  status: 'pending' | 'processed' | 'failed' | 'ignored';
  transactionId?: string;
  createdAt: number;
}

export interface AppSettingRow {
  key: string;
  value: string;
}

export interface NetWorthSnapshotRow {
  date: string; // YYYY-MM-DD (primary key — one per day)
  totalAssets: number;
  totalLiabilities: number;
  runningBalance: number;
  netWorth: number;
}

export interface DailyBudgetRow {
  date: string; // YYYY-MM-DD (primary key)
  limit: number;
}

// ── Dexie database class ─────────────────────────────────────────────────

class FinSightDB extends Dexie {
  transactions!: Table<TransactionRow, string>;
  budgets!: Table<BudgetRow, string>;
  accounts!: Table<AccountRow, string>;
  smsQueue!: Table<SmsQueueRow, number>;
  appSettings!: Table<AppSettingRow, string>;
  netWorthSnapshots!: Table<NetWorthSnapshotRow, string>;
  dailyBudgets!: Table<DailyBudgetRow, string>;

  constructor() {
    super('FinSightDB');

    this.version(1).stores({
      transactions: 'id, date, category, type, accountId',
      budgets: 'id, [category+month], month',
      accounts: 'id, type, accountCategory, isActive',
      smsQueue: '++id, status, receivedAt',
      appSettings: 'key',
    });

    // v2: add netWorthSnapshots table
    this.version(2).stores({
      transactions: 'id, date, category, type, accountId',
      budgets: 'id, [category+month], month',
      accounts: 'id, type, accountCategory, isActive',
      smsQueue: '++id, status, receivedAt',
      appSettings: 'key',
      netWorthSnapshots: 'date',
    });

    // v3: add dailyBudgets table
    this.version(3).stores({
      transactions: 'id, date, category, type, accountId',
      budgets: 'id, [category+month], month',
      accounts: 'id, type, accountCategory, isActive',
      smsQueue: '++id, status, receivedAt',
      appSettings: 'key',
      netWorthSnapshots: 'date',
      dailyBudgets: 'date',
    });
  }
}

export const db = new FinSightDB();

// ── One-time migration from localStorage → Dexie ────────────────────────

const LS_KEYS = {
  transactions: 'finsight_transactions',
  budgets: 'finsight_budgets',
  accounts: 'finsight_accounts',
  settings: 'finsight_settings',
  migrated: 'finsight_dexie_migrated',
};

/**
 * Checks localStorage for old data and migrates it to Dexie.
 * Call this once at app startup (idempotent — skips if already migrated).
 */
export async function migrateFromLocalStorage(): Promise<void> {
  if (localStorage.getItem(LS_KEYS.migrated)) return;

  try {
    // Transactions
    const rawTxns = localStorage.getItem(LS_KEYS.transactions);
    if (rawTxns) {
      const txns: Transaction[] = JSON.parse(rawTxns);
      if (txns.length > 0) {
        const rows: TransactionRow[] = txns.map(t => ({
          id: t.id,
          amount: t.amount,
          type: t.type,
          category: t.category,
          merchant: t.merchant,
          merchantRaw: t.merchantRaw ?? '',
          description: t.description,
          date: t.date,
          source: t.source,
          enrichmentStatus: t.enrichmentStatus ?? 'skipped',
          llmConfidence: t.llmConfidence ?? 0,
          notes: t.notes ?? '',
          createdAt: t.createdAt ?? new Date().toISOString(),
          updatedAt: t.updatedAt ?? new Date().toISOString(),
        }));
        await db.transactions.bulkPut(rows);
      }
    }

    // Budgets
    const rawBudgets = localStorage.getItem(LS_KEYS.budgets);
    if (rawBudgets) {
      const budgets: Budget[] = JSON.parse(rawBudgets);
      if (budgets.length > 0) {
        const rows: BudgetRow[] = budgets.map(b => ({
          id: b.id,
          category: b.category,
          limit: b.limit,
          month: b.month,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }));
        await db.budgets.bulkPut(rows);
      }
    }

    // Accounts
    const rawAccounts = localStorage.getItem(LS_KEYS.accounts);
    if (rawAccounts) {
      const accounts: Account[] = JSON.parse(rawAccounts);
      if (accounts.length > 0) {
        const rows: AccountRow[] = accounts.map(a => ({
          id: a.id,
          name: a.name,
          type: a.type,
          accountCategory: a.accountCategory,
          balance: a.balance,
          currency: a.currency,
          icon: 'wallet',
          isActive: 1,
          createdAt: new Date().toISOString(),
          updatedAt: a.lastUpdated ?? new Date().toISOString(),
        }));
        await db.accounts.bulkPut(rows);
      }
    }

    // Settings
    const rawSettings = localStorage.getItem(LS_KEYS.settings);
    if (rawSettings) {
      const settings = JSON.parse(rawSettings);
      const entries: AppSettingRow[] = Object.entries(settings).map(([k, v]) => ({
        key: k,
        value: typeof v === 'string' ? v : JSON.stringify(v),
      }));
      await db.appSettings.bulkPut(entries);
    }

    // Mark done and clean up old keys
    localStorage.setItem(LS_KEYS.migrated, '1');
    Object.values(LS_KEYS).forEach(k => {
      if (k !== LS_KEYS.migrated) localStorage.removeItem(k);
    });
    // Also remove the dead net worth history key
    localStorage.removeItem('finsight_networth_history');
  } catch (err) {
    console.error('[FinSight] localStorage → Dexie migration failed:', err);
  }
}

// ── Repair: convert boolean isActive → numeric 1/0 ─────────────────────
// Older versions stored boolean true/false which Dexie indexed queries can't
// match with .equals(1). This one-time repair converts them to 1/0.

export async function repairAccountIsActive(): Promise<void> {
  try {
    const all = await db.accounts.toArray();
    const toFix = all.filter(a => typeof a.isActive !== 'number');
    if (toFix.length > 0) {
      await db.accounts.bulkPut(
        toFix.map(a => ({ ...a, isActive: a.isActive ? 1 : 0 }))
      );
    }
  } catch {
    // Repair silently
  }
}

// ── Helper: reset entire database ────────────────────────────────────────

export async function resetDatabase(): Promise<void> {
  await db.transactions.clear();
  await db.budgets.clear();
  await db.accounts.clear();
  await db.smsQueue.clear();
  await db.appSettings.clear();
  await db.netWorthSnapshots.clear();
  await db.dailyBudgets.clear();
  localStorage.removeItem(LS_KEYS.migrated);
}
