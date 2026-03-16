import { useMemo, useCallback } from 'react';
import { format, subMonths, parseISO } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useTransactions, useFinanceMeta } from '@/hooks/useFinanceData';
import { CATEGORY_LABELS, CATEGORY_COLORS, Category } from '@/types/finance';
import { AlertTriangle, TrendingUp, Lightbulb, Loader2 } from 'lucide-react';
import { useCurrency } from '@/components/CurrencyProvider';
import { formatAmount } from '@/lib/utils';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Area, AreaChart,
} from 'recharts';

const PRED_TOOLTIP_STYLE = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '8px',
  fontSize: '12px',
} as const;

export default function Predictions() {
  const { transactions } = useTransactions();
  const { loaded } = useFinanceMeta();
  const { currency } = useCurrency();

  const tooltipFmt = useCallback((value: number) => formatAmount(value, currency), [currency]);

  const monthlyData = useMemo(() => {
    if (!loaded) return [];
    const map: Record<string, { income: number; expenses: number }> = {};
    transactions.forEach(t => {
      const m = t.date.slice(0, 7);
      if (!map[m]) map[m] = { income: 0, expenses: 0 };
      if (t.type === 'credit') map[m].income += t.amount;
      else map[m].expenses += t.amount;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({
        month: format(new Date(month + '-01'), 'MMM yy'),
        rawMonth: month,
        ...data,
        savings: data.income - data.expenses,
      }));
  }, [transactions, loaded]);

  const hasEnoughData = monthlyData.length >= 6;

  const predictions = useMemo(() => {
    if (!hasEnoughData) return null;
    const recent = monthlyData.slice(-6);
    const avgExpense = recent.reduce((s, d) => s + d.expenses, 0) / 6;
    const avgIncome = recent.reduce((s, d) => s + d.income, 0) / 6;
    const avgSavings = avgIncome - avgExpense;

    // Simple linear trend
    const expenseTrend = (recent[5].expenses - recent[0].expenses) / 5;
    const incomeTrend = (recent[5].income - recent[0].income) / 5;

    const forecast = [];
    for (let i = 1; i <= 3; i++) {
      const nextMonth = format(subMonths(new Date(), -i), 'MMM yy');
      const projExpense = Math.max(0, avgExpense + expenseTrend * i);
      const projIncome = Math.max(0, avgIncome + incomeTrend * i);
      forecast.push({
        month: nextMonth,
        expenses: Math.round(projExpense),
        income: Math.round(projIncome),
        savings: Math.round(projIncome - projExpense),
        predicted: true,
      });
    }

    // Category breakdown prediction — simple averages over recent months
    const catAvg: { category: Category; avg: number }[] = [];
    const expCats: Partial<Record<Category, number>> = {};
    recent.forEach(m => {
      transactions
        .filter(t => t.type === 'debit' && t.date.startsWith(m.rawMonth))
        .forEach(t => {
          expCats[t.category] = (expCats[t.category] || 0) + t.amount;
        });
    });
    Object.entries(expCats).forEach(([cat, total]) => {
      catAvg.push({ category: cat as Category, avg: Math.round((total as number) / 6) });
    });
    catAvg.sort((a, b) => b.avg - a.avg);

    return {
      avgExpense: Math.round(avgExpense),
      avgIncome: Math.round(avgIncome),
      avgSavings: Math.round(avgSavings),
      forecast,
      catAvg,
      chartData: [...monthlyData.slice(-6).map(d => ({ ...d, predicted: false })), ...forecast],
    };
  }, [hasEnoughData, monthlyData, transactions]);

  if (!loaded) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );

  return (
    <div className="px-4 pt-4 pb-4 max-w-lg mx-auto space-y-4">
      <h1 className="text-xl font-bold">Predictions</h1>

      {!hasEnoughData ? (
        <Card>
          <CardContent className="p-6 text-center space-y-4">
            <AlertTriangle className="h-12 w-12 text-warning mx-auto" />
            <div>
              <h3 className="font-semibold text-lg">Insufficient Data</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Predictions require at least 6 months of transaction data.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{monthlyData.length} of 6 months</span>
                <span>{Math.round((monthlyData.length / 6) * 100)}%</span>
              </div>
              <Progress value={(monthlyData.length / 6) * 100} className="h-2" />
            </div>
            <p className="text-xs text-muted-foreground">
              Keep logging transactions — predictions will unlock automatically.
            </p>
          </CardContent>
        </Card>
      ) : predictions && (
        <>
          {/* Spending Forecast Chart */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Spending & Income Forecast
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={predictions.chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                    <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip
                      contentStyle={PRED_TOOLTIP_STYLE}
                      formatter={tooltipFmt}
                    />
                    <Area type="monotone" dataKey="income" stroke="hsl(var(--income))" fill="hsl(var(--income))" fillOpacity={0.15} strokeWidth={2} />
                    <Area type="monotone" dataKey="expenses" stroke="hsl(var(--expense))" fill="hsl(var(--expense))" fillOpacity={0.15} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="flex gap-4 mt-2 justify-center">
                <span className="flex items-center gap-1.5 text-xs"><div className="h-2 w-2 rounded-full bg-income" /> Income</span>
                <span className="flex items-center gap-1.5 text-xs"><div className="h-2 w-2 rounded-full bg-expense" /> Expenses</span>
              </div>
            </CardContent>
          </Card>

          {/* Savings Projection */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Savings Projection (Next 3 Months)</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              <div className="grid grid-cols-3 gap-3">
                {predictions.forecast.map(f => (
                  <div key={f.month} className="text-center p-3 rounded-lg bg-muted/50">
                    <p className="text-xs text-muted-foreground">{f.month}</p>
                    <p className="text-sm font-bold text-income mt-1">{formatAmount(f.savings, currency)}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Category Forecast */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Avg Monthly Spending by Category</CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-2">
              {predictions.catAvg.slice(0, 6).map(c => (
                <div key={c.category} className="flex items-center justify-between py-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLORS[c.category] }} />
                    <span className="text-sm">{CATEGORY_LABELS[c.category]}</span>
                  </div>
                  <span className="text-sm font-medium">{formatAmount(c.avg, currency)}/mo</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Tips */}
          <Card>
            <CardContent className="p-4 flex gap-3">
              <Lightbulb className="h-5 w-5 text-warning shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium">Spending Insight</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Based on your trends, your top spending category is{' '}
                  <strong>{CATEGORY_LABELS[predictions.catAvg[0]?.category]}</strong> at {formatAmount(predictions.catAvg[0]?.avg ?? 0, currency)}/month. Consider setting a budget to optimize savings.
                </p>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
