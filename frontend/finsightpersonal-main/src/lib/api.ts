/**
 * API layer for FinSight — backed by Capacitor plugin (Room SQLite on Android,
 * localStorage fallback in browser dev mode).
 *
 * Method signatures are kept identical to the old HTTP-based api so that
 * consuming components (FinanceProvider, pages) need zero changes.
 */

import { FinSightDb } from '@/plugins/FinSightDb';
import type { Transaction, Budget, Account, NetWorthSnapshot, DailyBudget } from '@/types/finance';

export interface TransactionManualPayload {
  amount: number;
  type: 'debit' | 'credit' | 'transfer';
  category: string;
  description?: string;
  merchant?: string;
  date: string;
  source?: 'sms' | 'manual';
  notes?: string;
}

export interface TransactionUpdatePayload {
  amount?: number;
  type?: 'debit' | 'credit' | 'transfer';
  category?: string;
  description?: string;
  merchant?: string;
  date?: string;
  notes?: string;
}

export const api = {
  // ── Transactions ──────────────────────────────────────────────────────

  async listTransactions(limit = 500, offset = 0): Promise<Transaction[]> {
    const { transactions } = await FinSightDb.listTransactions({ limit, offset });
    return transactions;
  },

  async addTransaction(payload: TransactionManualPayload): Promise<Transaction> {
    const { transaction } = await FinSightDb.addTransaction({
      amount: payload.amount,
      type: payload.type,
      category: payload.category as Transaction['category'],
      description: payload.description ?? '',
      merchant: payload.merchant ?? '',
      date: payload.date,
      source: payload.source ?? 'manual',
      enrichmentStatus: 'skipped',
      notes: payload.notes,
    } as Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>);
    return transaction;
  },

  async updateTransaction(id: string, payload: TransactionUpdatePayload): Promise<Transaction> {
    const { transaction } = await FinSightDb.updateTransaction({ id, ...payload } as { id: string } & Partial<Transaction>);
    return transaction;
  },

  async deleteTransaction(id: string): Promise<void> {
    await FinSightDb.deleteTransaction({ id });
  },

  // ── Budgets ───────────────────────────────────────────────────────────

  async listBudgets(month?: string): Promise<Budget[]> {
    const { budgets } = await FinSightDb.listBudgets(month ? { month } : undefined);
    return budgets;
  },

  async upsertBudget(payload: { category: string; limit: number; month: string }): Promise<Budget> {
    const { budget } = await FinSightDb.upsertBudget(payload);
    return budget;
  },

  async deleteBudget(id: string): Promise<void> {
    await FinSightDb.deleteBudget({ id });
  },

  // ── Accounts ──────────────────────────────────────────────────────────

  async listAccounts(): Promise<Account[]> {
    const { accounts } = await FinSightDb.listAccounts();
    return accounts;
  },

  async addAccount(payload: { name: string; type: string; balance: number; accountCategory?: string; currency?: string }): Promise<Account> {
    const { account } = await FinSightDb.addAccount({
      name: payload.name,
      type: payload.type as Account['type'],
      accountCategory: (payload.accountCategory ?? 'other') as Account['accountCategory'],
      balance: payload.balance,
      currency: payload.currency ?? '₹',
      lastUpdated: new Date().toISOString(),
    });
    return account;
  },

  async updateAccount(id: string, payload: { name: string; type: string; balance: number; accountCategory?: string; currency?: string }): Promise<Account> {
    const { account } = await FinSightDb.updateAccount({
      id,
      name: payload.name,
      type: payload.type as Account['type'],
      accountCategory: (payload.accountCategory ?? 'other') as Account['accountCategory'],
      balance: payload.balance,
      currency: payload.currency ?? '₹',
      lastUpdated: new Date().toISOString(),
    });
    return account;
  },

  async deleteAccount(id: string): Promise<void> {
    await FinSightDb.deleteAccount({ id });
  },

  // ── Settings ──────────────────────────────────────────────────────────

  async getSetting(key: string): Promise<string | null> {
    const { value } = await FinSightDb.getSetting({ key });
    return value;
  },

  async setSetting(key: string, value: string): Promise<void> {
    await FinSightDb.setSetting({ key, value });
  },

  // ── Net Worth ─────────────────────────────────────────────────────────

  async getNetWorth(): Promise<{ assets: number; liabilities: number; runningBalance: number; netWorth: number }> {
    return FinSightDb.getNetWorth();
  },

  // ── Net Worth Snapshots ──────────────────────────────────────────────

  async saveNetWorthSnapshot(snapshot: { date: string; totalAssets: number; totalLiabilities: number; runningBalance: number; netWorth: number }): Promise<void> {
    await FinSightDb.saveNetWorthSnapshot(snapshot);
  },

  async listNetWorthSnapshots(limit = 365): Promise<NetWorthSnapshot[]> {
    const { snapshots } = await FinSightDb.listNetWorthSnapshots({ limit });
    return snapshots;
  },

  // ── Daily Budget ───────────────────────────────────────────────────────

  async getDailyBudget(date: string): Promise<DailyBudget | null> {
    const { dailyBudget } = await FinSightDb.getDailyBudget({ date });
    return dailyBudget;
  },

  async setDailyBudget(date: string, limit: number): Promise<DailyBudget> {
    const { dailyBudget } = await FinSightDb.setDailyBudget({ date, limit });
    return dailyBudget;
  },

  async deleteDailyBudget(date: string): Promise<void> {
    await FinSightDb.deleteDailyBudget({ date });
  },
} as const;

