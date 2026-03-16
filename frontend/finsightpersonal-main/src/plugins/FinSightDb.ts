/**
 * FinSightDb — Capacitor plugin bridge to Room (SQLite) on Android.
 *
 * On native (Android) this calls into the Kotlin FinSightDbPlugin.
 * In browser (dev mode) it falls back to Dexie (IndexedDB) via the WebFallback class.
 */

import { registerPlugin, WebPlugin } from '@capacitor/core';
import type { Transaction, Budget, Account, AppSettings, NetWorthSnapshot, DailyBudget } from '@/types/finance';
import { db, type TransactionRow, type BudgetRow, type AccountRow, type AppSettingRow, type NetWorthSnapshotRow, type DailyBudgetRow } from '@/lib/db';

// ── Plugin interface ────────────────────────────────────────────────────

export interface FinSightDbPlugin {
  // Transactions
  listTransactions(options?: { limit?: number; offset?: number }): Promise<{ transactions: Transaction[] }>;
  addTransaction(data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<{ transaction: Transaction }>;
  updateTransaction(data: { id: string } & Partial<Transaction>): Promise<{ transaction: Transaction }>;
  deleteTransaction(data: { id: string }): Promise<void>;

  // Budgets
  listBudgets(options?: { month?: string }): Promise<{ budgets: Budget[] }>;
  upsertBudget(data: { category: string; limit: number; month: string }): Promise<{ budget: Budget }>;
  deleteBudget(data: { id: string }): Promise<void>;

  // Accounts
  listAccounts(): Promise<{ accounts: Account[] }>;
  addAccount(data: Omit<Account, 'id'>): Promise<{ account: Account }>;
  updateAccount(data: Account): Promise<{ account: Account }>;
  deleteAccount(data: { id: string }): Promise<void>;

  // Settings
  getSetting(data: { key: string }): Promise<{ value: string | null }>;
  setSetting(data: { key: string; value: string }): Promise<void>;
  getAllSettings(): Promise<{ settings: Record<string, string> }>;

  // Dashboard aggregation
  getNetWorth(): Promise<{ assets: number; liabilities: number; runningBalance: number; netWorth: number }>;

  // Net worth history
  saveNetWorthSnapshot(data: { date: string; totalAssets: number; totalLiabilities: number; runningBalance: number; netWorth: number }): Promise<void>;
  listNetWorthSnapshots(options?: { limit?: number }): Promise<{ snapshots: NetWorthSnapshot[] }>;

  // Daily budget
  getDailyBudget(data: { date: string }): Promise<{ dailyBudget: DailyBudget | null }>;
  setDailyBudget(data: { date: string; limit: number }): Promise<{ dailyBudget: DailyBudget }>;
  deleteDailyBudget(data: { date: string }): Promise<void>;

  // Event listener for SMS-based transaction adds (Phase 3)
  addListener(
    eventName: 'transactionAdded',
    listenerFunc: (data: { transaction: Transaction }) => void,
  ): Promise<{ remove: () => void }>;
}

// ── Web fallback (Dexie / IndexedDB) for browser development ────────────

class FinSightDbWeb extends WebPlugin implements FinSightDbPlugin {
  private genId(): string {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  // ── Transactions ──────────────────────────────────────────────────────

  async listTransactions(options?: { limit?: number; offset?: number }) {
    const limit = options?.limit ?? 500;
    const offset = options?.offset ?? 0;
    const all = await db.transactions.orderBy('date').reverse().offset(offset).limit(limit).toArray();
    const transactions: Transaction[] = all.map(r => this.rowToTxn(r));
    return { transactions };
  }

  async addTransaction(data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = new Date().toISOString();
    const row: TransactionRow = {
      id: this.genId(),
      amount: data.amount,
      type: data.type,
      category: data.category,
      merchant: data.merchant,
      merchantRaw: data.merchantRaw ?? '',
      description: data.description,
      date: data.date,
      source: data.source,
      enrichmentStatus: data.enrichmentStatus ?? 'skipped',
      llmConfidence: data.llmConfidence ?? 0,
      notes: data.notes ?? '',
      createdAt: now,
      updatedAt: now,
    };
    await db.transactions.put(row);
    return { transaction: this.rowToTxn(row) };
  }

  async updateTransaction(data: { id: string } & Partial<Transaction>) {
    const existing = await db.transactions.get(data.id);
    if (!existing) throw new Error(`Transaction ${data.id} not found`);
    const updated: TransactionRow = {
      ...existing,
      ...(data.amount !== undefined && { amount: data.amount }),
      ...(data.type !== undefined && { type: data.type }),
      ...(data.category !== undefined && { category: data.category }),
      ...(data.merchant !== undefined && { merchant: data.merchant }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.date !== undefined && { date: data.date }),
      ...(data.notes !== undefined && { notes: data.notes ?? '' }),
      updatedAt: new Date().toISOString(),
    };
    await db.transactions.put(updated);
    return { transaction: this.rowToTxn(updated) };
  }

  async deleteTransaction(data: { id: string }) {
    await db.transactions.delete(data.id);
  }

  // ── Budgets ───────────────────────────────────────────────────────────

  async listBudgets(options?: { month?: string }) {
    let rows: BudgetRow[];
    if (options?.month) {
      rows = await db.budgets.where('month').equals(options.month).toArray();
    } else {
      rows = await db.budgets.toArray();
    }
    const budgets: Budget[] = rows.map(r => ({
      id: r.id,
      category: r.category,
      limit: r.limit,
      month: r.month,
    }));
    return { budgets };
  }

  async upsertBudget(data: { category: string; limit: number; month: string }) {
    const existing = await db.budgets
      .where('[category+month]')
      .equals([data.category, data.month])
      .first();

    const now = new Date().toISOString();
    if (existing) {
      const updated: BudgetRow = { ...existing, limit: data.limit, updatedAt: now };
      await db.budgets.put(updated);
      return { budget: { id: updated.id, category: updated.category, limit: updated.limit, month: updated.month } as Budget };
    }

    const row: BudgetRow = {
      id: this.genId(),
      category: data.category as Budget['category'],
      limit: data.limit,
      month: data.month,
      createdAt: now,
      updatedAt: now,
    };
    await db.budgets.put(row);
    return { budget: { id: row.id, category: row.category, limit: row.limit, month: row.month } as Budget };
  }

  async deleteBudget(data: { id: string }) {
    await db.budgets.delete(data.id);
  }

  // ── Accounts ──────────────────────────────────────────────────────────

  async listAccounts() {
    const rows = await db.accounts.where('isActive').equals(1).toArray();
    const accounts: Account[] = rows.map(r => this.rowToAccount(r));
    return { accounts };
  }

  async addAccount(data: Omit<Account, 'id'>) {
    const now = new Date().toISOString();
    const row: AccountRow = {
      id: this.genId(),
      name: data.name,
      type: data.type,
      accountCategory: data.accountCategory,
      balance: data.balance,
      currency: data.currency,
      icon: 'wallet',
      isActive: 1,
      createdAt: now,
      updatedAt: now,
    };
    await db.accounts.put(row);
    return { account: this.rowToAccount(row) };
  }

  async updateAccount(data: Account) {
    const existing = await db.accounts.get(data.id);
    if (!existing) throw new Error(`Account ${data.id} not found`);
    const updated: AccountRow = {
      ...existing,
      name: data.name,
      type: data.type,
      accountCategory: data.accountCategory,
      balance: data.balance,
      currency: data.currency,
      updatedAt: new Date().toISOString(),
    };
    await db.accounts.put(updated);
    return { account: this.rowToAccount(updated) };
  }

  async deleteAccount(data: { id: string }) {
    // Soft-delete: mark as inactive so transaction references stay valid
    const existing = await db.accounts.get(data.id);
    if (existing) {
      await db.accounts.put({ ...existing, isActive: 0, updatedAt: new Date().toISOString() });
    }
  }

  // ── Settings ──────────────────────────────────────────────────────────

  async getSetting(data: { key: string }) {
    const row = await db.appSettings.get(data.key);
    return { value: row?.value ?? null };
  }

  async setSetting(data: { key: string; value: string }) {
    await db.appSettings.put({ key: data.key, value: data.value });
  }

  async getAllSettings() {
    const rows = await db.appSettings.toArray();
    const settings: Record<string, string> = {};
    rows.forEach(r => { settings[r.key] = r.value; });
    return { settings };
  }

  // ── Net Worth ─────────────────────────────────────────────────────────

  async getNetWorth() {
    const accounts = await db.accounts.where('isActive').equals(1).toArray();

    let assets = 0, liabilities = 0;
    accounts.forEach(a => {
      if (a.type === 'liability') liabilities += a.balance;
      else assets += a.balance;
    });

    return {
      assets,
      liabilities,
      runningBalance: 0,
      netWorth: assets - liabilities,
    };
  }

  // ── Net Worth Snapshots ───────────────────────────────────────────────

  async saveNetWorthSnapshot(data: { date: string; totalAssets: number; totalLiabilities: number; runningBalance: number; netWorth: number }) {
    const row: NetWorthSnapshotRow = {
      date: data.date,
      totalAssets: data.totalAssets,
      totalLiabilities: data.totalLiabilities,
      runningBalance: data.runningBalance,
      netWorth: data.netWorth,
    };
    await db.netWorthSnapshots.put(row); // upsert by date key
  }

  async listNetWorthSnapshots(options?: { limit?: number }) {
    const limit = options?.limit ?? 365;
    const rows = await db.netWorthSnapshots.orderBy('date').reverse().limit(limit).toArray();
    // Return in chronological order
    const snapshots: NetWorthSnapshot[] = rows.reverse().map(r => ({
      date: r.date,
      totalAssets: r.totalAssets,
      totalLiabilities: r.totalLiabilities,
      runningBalance: r.runningBalance,
      netWorth: r.netWorth,
    }));
    return { snapshots };
  }

  // ── Daily Budgets ─────────────────────────────────────────────────────

  async getDailyBudget(data: { date: string }) {
    const row = await db.dailyBudgets.get(data.date);
    return { dailyBudget: row ? { date: row.date, limit: row.limit } as DailyBudget : null };
  }

  async setDailyBudget(data: { date: string; limit: number }) {
    const row: DailyBudgetRow = { date: data.date, limit: data.limit };
    await db.dailyBudgets.put(row);
    return { dailyBudget: { date: row.date, limit: row.limit } as DailyBudget };
  }

  async deleteDailyBudget(data: { date: string }) {
    await db.dailyBudgets.delete(data.date);
  }

  // ── Row ↔ Domain helpers ──────────────────────────────────────────────

  private rowToTxn(r: TransactionRow): Transaction {
    return {
      id: r.id,
      amount: r.amount,
      type: r.type,
      category: r.category,
      merchant: r.merchant,
      merchantRaw: r.merchantRaw || undefined,
      description: r.description,
      date: r.date,
      source: r.source,
      enrichmentStatus: r.enrichmentStatus,
      llmConfidence: r.llmConfidence || undefined,
      notes: r.notes || undefined,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  private rowToAccount(r: AccountRow): Account {
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      accountCategory: r.accountCategory,
      balance: r.balance,
      currency: r.currency,
      lastUpdated: r.updatedAt,
    };
  }
}

// ── Plugin registration ─────────────────────────────────────────────────

export const FinSightDb = registerPlugin<FinSightDbPlugin>('FinSightDb', {
  web: () => new FinSightDbWeb(),
});
