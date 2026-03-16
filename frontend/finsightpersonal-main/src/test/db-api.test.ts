/**
 * Integration tests for the Dexie database layer via the api wrapper.
 *
 * Uses fake-indexeddb so tests run in Node / jsdom without a browser.
 */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db, resetDatabase } from '@/lib/db';
import { api } from '@/lib/api';

// Wipe ALL tables before every test to guarantee isolation
beforeEach(async () => {
  await resetDatabase();
});

// ── Transactions ────────────────────────────────────────────────────────

describe('Transactions CRUD', () => {
  const payload = {
    amount: 500,
    type: 'debit' as const,
    category: 'food_dining',
    description: 'Lunch',
    merchant: 'Zomato',
    date: '2025-01-15',
    source: 'manual' as const,
  };

  it('adds and lists a transaction', async () => {
    const txn = await api.addTransaction(payload);
    expect(txn.id).toBeTruthy();
    expect(txn.amount).toBe(500);
    expect(txn.category).toBe('food_dining');

    const all = await api.listTransactions();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe(txn.id);
  });

  it('updates a transaction', async () => {
    const txn = await api.addTransaction(payload);
    const updated = await api.updateTransaction(txn.id, { amount: 750, description: 'Dinner' });
    expect(updated.amount).toBe(750);
    expect(updated.description).toBe('Dinner');
  });

  it('deletes a transaction', async () => {
    const txn = await api.addTransaction(payload);
    await api.deleteTransaction(txn.id);
    const all = await api.listTransactions();
    expect(all).toHaveLength(0);
  });

  it('respects limit and offset', async () => {
    for (let i = 0; i < 5; i++) {
      await api.addTransaction({ ...payload, description: `tx_${i}`, date: `2025-01-${String(10 + i).padStart(2, '0')}` });
    }
    const page1 = await api.listTransactions(2, 0);
    expect(page1).toHaveLength(2);

    const page2 = await api.listTransactions(2, 2);
    expect(page2).toHaveLength(2);

    // Pages should contain different transactions
    const ids1 = new Set(page1.map(t => t.id));
    const ids2 = new Set(page2.map(t => t.id));
    expect([...ids1].some(id => ids2.has(id))).toBe(false);
  });
});

// ── Budgets ─────────────────────────────────────────────────────────────

describe('Budgets CRUD', () => {
  it('upserts and lists budgets', async () => {
    const b = await api.upsertBudget({ category: 'food_dining', limit: 3000, month: '2025-01' });
    expect(b.id).toBeTruthy();
    expect(b.limit).toBe(3000);

    const all = await api.listBudgets('2025-01');
    expect(all).toHaveLength(1);
  });

  it('overwrites existing budget for same category+month', async () => {
    await api.upsertBudget({ category: 'food_dining', limit: 3000, month: '2025-01' });
    await api.upsertBudget({ category: 'food_dining', limit: 5000, month: '2025-01' });

    const all = await api.listBudgets('2025-01');
    expect(all).toHaveLength(1);
    expect(all[0].limit).toBe(5000);
  });

  it('deletes a budget', async () => {
    const b = await api.upsertBudget({ category: 'transport', limit: 1000, month: '2025-02' });
    await api.deleteBudget(b.id);
    const all = await api.listBudgets('2025-02');
    expect(all).toHaveLength(0);
  });
});

// ── Accounts ────────────────────────────────────────────────────────────

describe('Accounts CRUD', () => {
  const accPayload = {
    name: 'HDFC Savings',
    type: 'asset' as const,
    balance: 50000,
    accountCategory: 'savings',
    currency: '₹',
  };

  it('adds and lists an account', async () => {
    const acc = await api.addAccount(accPayload);
    expect(acc.id).toBeTruthy();
    expect(acc.name).toBe('HDFC Savings');

    const all = await api.listAccounts();
    expect(all).toHaveLength(1);
  });

  it('updates an account', async () => {
    const acc = await api.addAccount(accPayload);
    const updated = await api.updateAccount(acc.id, { ...accPayload, balance: 75000 });
    expect(updated.balance).toBe(75000);
  });

  it('soft-deletes an account (marks inactive)', async () => {
    const acc = await api.addAccount(accPayload);
    await api.deleteAccount(acc.id);

    // listAccounts only returns active accounts
    const visible = await api.listAccounts();
    expect(visible).toHaveLength(0);

    // But the row still exists in Dexie
    const raw = await db.accounts.get(acc.id);
    expect(raw).toBeTruthy();
    expect(raw!.isActive).toBe(0);
  });
});

// ── Settings ────────────────────────────────────────────────────────────

describe('Settings', () => {
  it('returns null for missing key', async () => {
    const val = await api.getSetting('nonexistent');
    expect(val).toBeNull();
  });

  it('sets and gets a setting', async () => {
    await api.setSetting('currency', '$');
    const val = await api.getSetting('currency');
    expect(val).toBe('$');
  });

  it('overwrites existing setting', async () => {
    await api.setSetting('currency', '₹');
    await api.setSetting('currency', '€');
    const val = await api.getSetting('currency');
    expect(val).toBe('€');
  });
});

// ── Net Worth ───────────────────────────────────────────────────────────

describe('Net Worth calculation', () => {
  it('returns zeros when empty', async () => {
    const nw = await api.getNetWorth();
    expect(nw.assets).toBe(0);
    expect(nw.liabilities).toBe(0);
    expect(nw.runningBalance).toBe(0);
    expect(nw.netWorth).toBe(0);
  });

  it('sums assets and liabilities from accounts', async () => {
    await api.addAccount({ name: 'Savings', type: 'asset', balance: 100000, accountCategory: 'savings', currency: '₹' });
    await api.addAccount({ name: 'Credit Card', type: 'liability', balance: 20000, accountCategory: 'credit_card', currency: '₹' });

    const nw = await api.getNetWorth();
    expect(nw.assets).toBe(100000);
    expect(nw.liabilities).toBe(20000);
  });

  it('includes running balance from transactions', async () => {
    await api.addTransaction({ amount: 50000, type: 'credit', category: 'income', description: 'Salary', date: '2025-01-01', source: 'manual' });
    await api.addTransaction({ amount: 5000, type: 'debit', category: 'food_dining', description: 'Groceries', date: '2025-01-02', source: 'manual' });

    const nw = await api.getNetWorth();
    expect(nw.runningBalance).toBe(45000); // 50000 - 5000
    expect(nw.netWorth).toBe(45000); // no accounts, so just running balance
  });

  it('excludes transfers from running balance', async () => {
    await api.addTransaction({ amount: 10000, type: 'transfer', category: 'transfers', description: 'Move funds', date: '2025-01-01', source: 'manual' });

    const nw = await api.getNetWorth();
    expect(nw.runningBalance).toBe(0);
  });
});

// ── Net Worth Snapshots ─────────────────────────────────────────────────

describe('Net Worth Snapshots', () => {
  it('saves and retrieves snapshots in chronological order', async () => {
    await api.saveNetWorthSnapshot({ date: '2025-01-01', totalAssets: 100, totalLiabilities: 20, runningBalance: 0, netWorth: 80 });
    await api.saveNetWorthSnapshot({ date: '2025-01-02', totalAssets: 110, totalLiabilities: 20, runningBalance: 0, netWorth: 90 });

    const snaps = await api.listNetWorthSnapshots();
    expect(snaps).toHaveLength(2);
    // Should be chronological (earliest first)
    expect(snaps[0].date).toBe('2025-01-01');
    expect(snaps[1].date).toBe('2025-01-02');
  });

  it('upserts snapshot for same date', async () => {
    await api.saveNetWorthSnapshot({ date: '2025-01-01', totalAssets: 100, totalLiabilities: 20, runningBalance: 0, netWorth: 80 });
    await api.saveNetWorthSnapshot({ date: '2025-01-01', totalAssets: 150, totalLiabilities: 20, runningBalance: 0, netWorth: 130 });

    const snaps = await api.listNetWorthSnapshots();
    expect(snaps).toHaveLength(1);
    expect(snaps[0].netWorth).toBe(130);
  });
});

// ── Database Reset ──────────────────────────────────────────────────────

describe('resetDatabase', () => {
  it('clears all tables', async () => {
    await api.addTransaction({ amount: 100, type: 'debit', category: 'other', description: 'test', date: '2025-01-01', source: 'manual' });
    await api.addAccount({ name: 'Test', type: 'asset', balance: 1000, accountCategory: 'cash', currency: '₹' });
    await api.setSetting('foo', 'bar');

    await resetDatabase();

    expect(await api.listTransactions()).toHaveLength(0);
    expect(await api.listAccounts()).toHaveLength(0);
    expect(await api.getSetting('foo')).toBeNull();
  });
});
