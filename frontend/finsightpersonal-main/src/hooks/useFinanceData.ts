/**
 * Thin re-export — all logic now lives in FinanceProvider context.
 * Keeping this file so existing `import { useFinanceData }` paths work.
 */
export { useFinance as useFinanceData } from '@/components/FinanceProvider';
export { useTransactions, useBudgets, useAccounts, useFinanceMeta } from '@/components/FinanceProvider';
