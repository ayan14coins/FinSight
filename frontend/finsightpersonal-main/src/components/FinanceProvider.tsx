import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Transaction, Budget, Account, NetWorthSnapshot, DailyBudget } from '@/types/finance';
import { api, TransactionManualPayload } from '@/lib/api';
import { migrateFromLocalStorage, repairAccountIsActive } from '@/lib/db';
import { format } from 'date-fns';

// ── Context shapes ───────────────────────────────────────────────────────

interface TransactionCtx {
  transactions: Transaction[];
  hasMoreTxns: boolean;
  addTxn: (t: Transaction) => Promise<void>;
  updateTxn: (t: Transaction) => Promise<void>;
  deleteTxn: (id: string) => Promise<void>;
  loadMoreTxns: () => Promise<void>;
}

interface BudgetCtx {
  budgets: Budget[];
  setBudget: (b: Budget) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  dailyBudget: DailyBudget | null;
  setDailyBudget: (limit: number) => Promise<void>;
  clearDailyBudget: () => Promise<void>;
}

interface AccountCtx {
  accounts: Account[];
  addAcc: (a: Account) => Promise<void>;
  updateAcc: (a: Account) => Promise<void>;
  deleteAcc: (id: string) => Promise<void>;
}

interface MetaCtx {
  netWorthHistory: NetWorthSnapshot[];
  loaded: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/** Combined type (backward-compat for useFinanceData). */
export interface FinanceContextValue extends TransactionCtx, BudgetCtx, AccountCtx, MetaCtx {}

// ── Contexts (one per domain ⇒ changing transactions won't re-render Budget/Accounts) ──

const TransactionContext = createContext<TransactionCtx | null>(null);
const BudgetContext      = createContext<BudgetCtx | null>(null);
const AccountContext     = createContext<AccountCtx | null>(null);
const MetaContext        = createContext<MetaCtx | null>(null);

// ── Domain hooks (granular subscriptions) ────────────────────────────────

export function useTransactions(): TransactionCtx {
  const ctx = useContext(TransactionContext);
  if (!ctx) throw new Error('useTransactions must be used within <FinanceProvider>');
  return ctx;
}

export function useBudgets(): BudgetCtx {
  const ctx = useContext(BudgetContext);
  if (!ctx) throw new Error('useBudgets must be used within <FinanceProvider>');
  return ctx;
}

export function useAccounts(): AccountCtx {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccounts must be used within <FinanceProvider>');
  return ctx;
}

export function useFinanceMeta(): MetaCtx {
  const ctx = useContext(MetaContext);
  if (!ctx) throw new Error('useFinanceMeta must be used within <FinanceProvider>');
  return ctx;
}

/** Backward-compatible hook — returns all domains combined.
 *  Prefer the granular hooks above to reduce re-renders. */
export function useFinance(): FinanceContextValue {
  return { ...useTransactions(), ...useBudgets(), ...useAccounts(), ...useFinanceMeta() };
}

// ── Provider ─────────────────────────────────────────────────────────────
export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgetsState, setBudgetsState] = useState<Budget[]>([]);
  const [dailyBudget, setDailyBudgetState] = useState<DailyBudget | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [netWorthHistory, setNetWorthHistory] = useState<NetWorthSnapshot[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMoreTxns, setHasMoreTxns] = useState(false);
  const txnOffsetRef = useRef(0);
  const TXN_PAGE = 500;

  // ── Load all data from local DB ──────────────────────────────────────
  const fetchAll = useCallback(async () => {
    try {
      await migrateFromLocalStorage();
      await repairAccountIsActive();
      const [txns, bdgs, accs] = await Promise.all([
        api.listTransactions(TXN_PAGE, 0),
        api.listBudgets(),
        api.listAccounts(),
      ]);
      setTransactions(txns);
      setBudgetsState(bdgs);
      setAccounts(accs);

      // Load today's daily budget (if any)
      const today = format(new Date(), 'yyyy-MM-dd');
      const db_ = await api.getDailyBudget(today);
      setDailyBudgetState(db_);
      txnOffsetRef.current = txns.length;
      setHasMoreTxns(txns.length >= TXN_PAGE);

      // Record today's net worth snapshot (skip if already saved today)
      try {
        const history = await api.listNetWorthSnapshots(365);
        const today = format(new Date(), 'yyyy-MM-dd');
        const alreadySaved = history.length > 0 && history[history.length - 1].date === today;
        if (!alreadySaved) {
          const nw = await api.getNetWorth();

          // Running balance from all transactions: income − expenses
          let runBal = 0;
          txns.forEach(t => {
            if (t.type === 'credit') runBal += t.amount;
            else if (t.type === 'debit') runBal -= t.amount;
          });

          await api.saveNetWorthSnapshot({
            date: today,
            totalAssets: nw.assets,
            totalLiabilities: nw.liabilities,
            runningBalance: runBal,
            netWorth: (nw.assets - nw.liabilities) + runBal,
          });
          const updated = await api.listNetWorthSnapshots(365);
          setNetWorthHistory(updated);
        } else {
          setNetWorthHistory(history);
        }
      } catch {
        // Non-critical — don't block loading
      }

      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load data');
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ── Load more transactions (pagination) ──────────────────────────────
  const loadMoreTxns = useCallback(async () => {
    const nextPage = await api.listTransactions(TXN_PAGE, txnOffsetRef.current);
    if (nextPage.length > 0) {
      setTransactions(prev => [...prev, ...nextPage]);
      txnOffsetRef.current += nextPage.length;
    }
    setHasMoreTxns(nextPage.length >= TXN_PAGE);
  }, []);

  // ── Transactions ─────────────────────────────────────────────────────
  const addTxn = useCallback(async (t: Transaction) => {
    const payload: TransactionManualPayload = {
      amount: t.amount,
      type: t.type,
      category: t.category,
      description: t.description,
      merchant: t.merchant,
      date: t.date,
      source: t.source,
      notes: t.notes,
    };
    const created = await api.addTransaction(payload);
    setTransactions(prev => [created, ...prev]);
  }, []);

  const updateTxn = useCallback(async (t: Transaction) => {
    const updated = await api.updateTransaction(t.id, {
      amount: t.amount,
      type: t.type,
      category: t.category,
      description: t.description,
      merchant: t.merchant,
      date: t.date,
      notes: t.notes,
    });
    setTransactions(prev => prev.map(x => (x.id === updated.id ? updated : x)));
  }, []);

  const deleteTxn = useCallback(async (id: string) => {
    await api.deleteTransaction(id);
    setTransactions(prev => prev.filter(x => x.id !== id));
  }, []);

  // ── Budgets ──────────────────────────────────────────────────────────
  const setBudget = useCallback(async (b: Budget) => {
    const saved = await api.upsertBudget({
      category: b.category,
      limit: b.limit,
      month: b.month,
    });
    setBudgetsState(prev => {
      const idx = prev.findIndex(x => x.category === saved.category && x.month === saved.month);
      const next = [...prev];
      if (idx >= 0) next[idx] = saved;
      else next.push(saved);
      return next;
    });
  }, []);

  const deleteBudget = useCallback(async (id: string) => {
    await api.deleteBudget(id);
    setBudgetsState(prev => prev.filter(x => x.id !== id));
  }, []);

  const setDailyBudget = useCallback(async (limit: number) => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const saved = await api.setDailyBudget(today, limit);
    setDailyBudgetState(saved);
  }, []);

  const clearDailyBudget = useCallback(async () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    await api.deleteDailyBudget(today);
    setDailyBudgetState(null);
  }, []);

  // ── Accounts ─────────────────────────────────────────────────────────
  const addAcc = useCallback(async (a: Account) => {
    const created = await api.addAccount({
      name: a.name,
      type: a.type,
      balance: a.balance,
      accountCategory: a.accountCategory,
      currency: a.currency,
    });
    setAccounts(prev => [...prev, created]);
  }, []);

  const updateAcc = useCallback(async (a: Account) => {
    const updated = await api.updateAccount(a.id, {
      name: a.name,
      type: a.type,
      balance: a.balance,
      accountCategory: a.accountCategory,
      currency: a.currency,
    });
    setAccounts(prev => prev.map(x => (x.id === updated.id ? updated : x)));
  }, []);

  const deleteAcc = useCallback(async (id: string) => {
    await api.deleteAccount(id);
    setAccounts(prev => prev.filter(x => x.id !== id));
  }, []);

  // ── Memoized context values (each only changes when its own data changes) ──

  const txnValue = useMemo<TransactionCtx>(() => ({
    transactions, hasMoreTxns, addTxn, updateTxn, deleteTxn, loadMoreTxns,
  }), [transactions, hasMoreTxns, addTxn, updateTxn, deleteTxn, loadMoreTxns]);

  const budgetValue = useMemo<BudgetCtx>(() => ({
    budgets: budgetsState, setBudget, deleteBudget,
    dailyBudget, setDailyBudget, clearDailyBudget,
  }), [budgetsState, setBudget, deleteBudget, dailyBudget, setDailyBudget, clearDailyBudget]);

  const accountValue = useMemo<AccountCtx>(() => ({
    accounts, addAcc, updateAcc, deleteAcc,
  }), [accounts, addAcc, updateAcc, deleteAcc]);

  const metaValue = useMemo<MetaCtx>(() => ({
    netWorthHistory, loaded, error, reload: fetchAll,
  }), [netWorthHistory, loaded, error, fetchAll]);

  return (
    <MetaContext.Provider value={metaValue}>
      <TransactionContext.Provider value={txnValue}>
        <BudgetContext.Provider value={budgetValue}>
          <AccountContext.Provider value={accountValue}>
            {children}
          </AccountContext.Provider>
        </BudgetContext.Provider>
      </TransactionContext.Provider>
    </MetaContext.Provider>
  );
}
