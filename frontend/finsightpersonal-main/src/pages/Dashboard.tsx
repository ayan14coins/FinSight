import React, { useMemo, useState, useCallback, memo, useRef, useEffect } from 'react';
import { format, parse, startOfDay, subDays, subWeeks, subMonths, isAfter, isBefore, parseISO, isToday, isYesterday } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTransactions, useAccounts, useBudgets, useFinanceMeta } from '@/hooks/useFinanceData';
import { useCurrency } from '@/components/CurrencyProvider';
import { CATEGORY_LABELS, CATEGORY_COLORS, Category, Transaction, NetWorthSnapshot } from '@/types/finance';
import { TrendingUp, TrendingDown, Wallet, Banknote, CalendarIcon, Loader2, Sun, Moon, Settings } from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn, formatAmount } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, BarChart, Bar,
  AreaChart, Area,
} from 'recharts';

// ── Lazy chart wrapper — only renders when scrolled into view ───────────
const LazyChart = memo(function LazyChart({ children, height = 'auto' }: { children: React.ReactNode; height?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { rootMargin: '100px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ minHeight: visible ? undefined : height }}>
      {visible ? children : null}
    </div>
  );
});

// ── Constants (hoisted outside component — zero re-allocation) ──────────
type ViewMode = 'all' | 'daily';
type TimeRange = '1D' | '1W' | '1M' | '3M' | '6M' | '1Y' | 'ALL';

const TIME_RANGES: TimeRange[] = ['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL'];

const TOOLTIP_STYLE = {
  background: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '8px',
  fontSize: '12px',
} as const;

function getDateLabel(date: Date): string {
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  const twoDaysAgo = subDays(new Date(), 2);
  if (startOfDay(date).getTime() === startOfDay(twoDaysAgo).getTime()) return format(twoDaysAgo, 'EEEE');
  return format(date, 'MMM d, yyyy');
}

// ── Memoized sub-components ─────────────────────────────────────────────

interface HeaderProps {
  theme: string;
  toggleTheme: () => void;
  onSettings: () => void;
}
const DashboardHeader = memo(function DashboardHeader({ theme, toggleTheme, onSettings }: HeaderProps) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight">FinSight</h1>
        <p className="text-xs text-muted-foreground">{format(new Date(), 'EEEE, MMM d')}</p>
      </div>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full" aria-label="Toggle theme">
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </Button>
        <Button variant="ghost" size="icon" onClick={onSettings} className="rounded-full" aria-label="Settings">
          <Settings className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
});

interface TimeRangeBarProps {
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
  timeRange: TimeRange;
  setTimeRange: (r: TimeRange) => void;
  customDate: Date;
  setCustomDate: (d: Date) => void;
}
const TimeRangeBar = memo(function TimeRangeBar({
  viewMode, setViewMode, timeRange, setTimeRange, customDate, setCustomDate,
}: TimeRangeBarProps) {
  const handleViewChange = useCallback((v: string) => setViewMode(v as ViewMode), [setViewMode]);
  const handleDateSelect = useCallback((d: Date | undefined) => { if (d) setCustomDate(d); }, [setCustomDate]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Tabs value={viewMode} onValueChange={handleViewChange} className="flex-1">
          <TabsList className="w-full">
            <TabsTrigger value="all" className="flex-1 text-xs">All</TabsTrigger>
            <TabsTrigger value="daily" className="flex-1 text-xs">Daily</TabsTrigger>
          </TabsList>
        </Tabs>
        {viewMode === 'daily' && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon" className="h-9 w-9 shrink-0">
                <CalendarIcon className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar mode="single" selected={customDate} onSelect={handleDateSelect} className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
        )}
      </div>

      {viewMode === 'daily' && (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm"
            className={cn('text-xs h-7 px-2', isToday(customDate) && 'bg-primary/10 text-primary font-semibold')}
            onClick={() => setCustomDate(new Date())}
          >Today</Button>
          <Button variant="ghost" size="sm"
            className={cn('text-xs h-7 px-2', isYesterday(customDate) && 'bg-primary/10 text-primary font-semibold')}
            onClick={() => setCustomDate(subDays(new Date(), 1))}
          >Yesterday</Button>
          <Button variant="ghost" size="sm"
            className={cn('text-xs h-7 px-2',
              startOfDay(customDate).getTime() === startOfDay(subDays(new Date(), 2)).getTime() && 'bg-primary/10 text-primary font-semibold'
            )}
            onClick={() => setCustomDate(subDays(new Date(), 2))}
          >{format(subDays(new Date(), 2), 'EEEE')}</Button>
          <span className="text-xs text-muted-foreground ml-auto font-medium">{getDateLabel(customDate)}</span>
        </div>
      )}

      {viewMode === 'all' && (
        <div className="flex gap-1 overflow-x-auto pb-1">
          {TIME_RANGES.map(r => (
            <Button key={r} variant={timeRange === r ? 'default' : 'outline'} size="sm"
              className="text-xs h-7 px-2.5 shrink-0" onClick={() => setTimeRange(r)}
            >{r}</Button>
          ))}
        </div>
      )}
    </div>
  );
});

interface SummaryCardsProps {
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  netWorth: number;
  currency: string;
}
const SummaryCards = memo(function SummaryCards({ totalIncome, totalExpenses, netSavings, netWorth, currency }: SummaryCardsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="h-4 w-4 text-income" />
            <span className="text-xs text-muted-foreground">Income</span>
          </div>
          <p className="text-lg font-bold text-income">{formatAmount(totalIncome, currency)}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <TrendingDown className="h-4 w-4 text-expense" />
            <span className="text-xs text-muted-foreground">Expenses</span>
          </div>
          <p className="text-lg font-bold text-expense">{formatAmount(totalExpenses, currency)}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Banknote className="h-4 w-4 text-primary" />
            <span className="text-xs text-muted-foreground">Net Savings</span>
          </div>
          <p className={cn('text-lg font-bold', netSavings >= 0 ? 'text-income' : 'text-expense')}>
            {netSavings < 0 ? '−' : '+'}{formatAmount(netSavings, currency)}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Wallet className="h-4 w-4 text-primary" />
            <span className="text-xs text-muted-foreground">Net Worth</span>
          </div>
          <p className={cn('text-lg font-bold', netWorth >= 0 ? 'text-income' : 'text-expense')}>
            {netWorth < 0 ? '−' : ''}{formatAmount(netWorth, currency)}
          </p>
        </CardContent>
      </Card>
    </div>
  );
});

// ── Chart sub-components ────────────────────────────────────────────────

interface TrendChartProps { data: { period: string; income: number; expense: number }[]; currency: string }
const TrendChart = memo(function TrendChart({ data, currency }: TrendChartProps) {
  const formatter = useCallback((value: number) => `${currency}${value.toLocaleString()}`, [currency]);
  if (data.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Income vs Expenses</CardTitle></CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="period" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={formatter} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line type="monotone" dataKey="income" stroke="hsl(var(--income))" strokeWidth={2} dot={false} name="Income" />
              <Line type="monotone" dataKey="expense" stroke="hsl(var(--expense))" strokeWidth={2} dot={false} name="Expenses" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
});

interface MeanMedianChartProps { data: { category: string; mean: number; median: number }[]; currency: string }
const MeanMedianChart = memo(function MeanMedianChart({ data, currency }: MeanMedianChartProps) {
  const formatter = useCallback((value: number) => `${currency}${value.toLocaleString()}`, [currency]);
  if (data.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Mean vs Median Spending</CardTitle></CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis type="number" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis dataKey="category" type="category" tick={{ fontSize: 9 }} width={80} stroke="hsl(var(--muted-foreground))" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={formatter} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="mean" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} name="Mean" />
              <Bar dataKey="median" fill="hsl(var(--accent))" radius={[0, 4, 4, 0]} name="Median" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
});

interface OverallMeanMedianChartProps { data: { label: string; mean: number; median: number }[]; currency: string }
const OverallMeanMedianChart = memo(function OverallMeanMedianChart({ data, currency }: OverallMeanMedianChartProps) {
  const formatter = useCallback((value: number) => `${currency}${value.toLocaleString()}`, [currency]);
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Overall Mean vs Median</CardTitle></CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={formatter} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="mean" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Mean" />
              <Bar dataKey="median" fill="hsl(var(--income))" radius={[4, 4, 0, 0]} name="Median" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
});

interface CategoryDonutProps { data: { name: string; value: number; color: string }[]; currency: string; maxLegend?: number }
const CategoryDonut = memo(function CategoryDonut({ data, currency, maxLegend = 6 }: CategoryDonutProps) {
  const formatter = useCallback((value: number) => `${currency}${value.toLocaleString()}`, [currency]);
  if (data.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Spending by Category</CardTitle></CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={3} dataKey="value">
                {data.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip formatter={formatter} contentStyle={TOOLTIP_STYLE} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {data.slice(0, maxLegend).map(c => (
            <div key={c.name} className="flex items-center gap-1.5 text-xs">
              <div className="h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
              <span className="text-muted-foreground">{c.name}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
});

interface DayOfWeekChartProps { data: { day: string; amount: number }[]; currency: string }
const DayOfWeekChart = memo(function DayOfWeekChart({ data, currency }: DayOfWeekChartProps) {
  const formatter = useCallback((value: number) => `${currency}${value.toLocaleString()}`, [currency]);
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Spending by Day of Week</CardTitle></CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="day" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={formatter} />
              <Bar dataKey="amount" fill="hsl(var(--expense))" radius={[4, 4, 0, 0]} name="Spent" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
});

interface SavingsRateChartProps { data: { month: string; rate: number }[] }
const SavingsRateChart = memo(function SavingsRateChart({ data }: SavingsRateChartProps) {
  const formatter = useCallback((value: number) => `${value}%`, []);
  if (data.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Savings Rate (%)</CardTitle></CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" unit="%" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={formatter} />
              <Area type="monotone" dataKey="rate" stroke="hsl(var(--income))" fill="hsl(var(--income) / 0.2)" strokeWidth={2} name="Savings Rate" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
});

interface NetWorthHistoryChartProps { data: NetWorthSnapshot[]; currency: string }
const NetWorthHistoryChart = memo(function NetWorthHistoryChart({ data, currency }: NetWorthHistoryChartProps) {
  const formatter = useCallback((value: number) => `${currency}${value.toLocaleString()}`, [currency]);
  if (data.length < 2) return null;
  const chartData = data.map(s => ({
    date: format(parseISO(s.date), 'MMM d'),
    netWorth: Math.round(s.netWorth),
    assets: Math.round(s.totalAssets),
    liabilities: Math.round(s.totalLiabilities),
  }));
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Net Worth Trend</CardTitle></CardHeader>
      <CardContent className="p-4 pt-0">
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={formatter} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Area type="monotone" dataKey="netWorth" stroke="hsl(var(--primary))" fill="hsl(var(--primary) / 0.15)" strokeWidth={2} name="Net Worth" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
});

interface DailyViewProps {
  dailyTxns: Transaction[];
  customDate: Date;
  categoryData: { name: string; value: number; color: string }[];
  currency: string;
}
const DailyView = memo(function DailyView({ dailyTxns, customDate, categoryData, currency }: DailyViewProps) {
  return (
    <div className="space-y-4">
      <CategoryDonut data={categoryData} currency={currency} maxLegend={5} />

      {dailyTxns.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Transactions — {getDateLabel(customDate)}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-2">
            {dailyTxns.map(t => (
              <div key={t.id} className="flex items-center justify-between py-2 border-b last:border-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{t.merchant}</p>
                  <p className="text-xs text-muted-foreground">{format(parseISO(t.date), 'h:mm a')} · {CATEGORY_LABELS[t.category as Category]}</p>
                </div>
                <span className={cn('text-sm font-semibold whitespace-nowrap ml-2', t.type === 'credit' ? 'text-income' : 'text-expense')}>
                  {t.type === 'credit' ? '+' : '-'}{formatAmount(t.amount, currency)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            No transactions for {getDateLabel(customDate)}
          </CardContent>
        </Card>
      )}
    </div>
  );
});

// ── Budget utilization mini-card (memo'd to prevent re-render on unrelated changes) ──
interface BudgetUtilCardProps {
  pct: number;
  totalSpent: number;
  totalBudget: number;
  currency: string;
}
const BudgetUtilCard = memo(function BudgetUtilCard({ pct, totalSpent, totalBudget, currency }: BudgetUtilCardProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-muted-foreground">Budget This Month</span>
          <span className={cn('text-xs font-semibold',
            pct > 100 ? 'text-expense' : pct > 80 ? 'text-warning' : 'text-income'
          )}>
            {pct}%
          </span>
        </div>
        <Progress
          value={Math.min(pct, 100)}
          className={cn('h-2',
            pct > 100 ? '[&>div]:bg-expense' : pct > 80 ? '[&>div]:bg-warning' : '[&>div]:bg-income'
          )}
        />
        <div className="flex justify-between mt-1.5 text-xs text-muted-foreground">
          <span>{formatAmount(totalSpent, currency)} spent</span>
          <span>{formatAmount(totalBudget, currency)} budget</span>
        </div>
      </CardContent>
    </Card>
  );
});

// ── Main Dashboard (thin orchestrator) ──────────────────────────────────

export default function Dashboard() {
  const { transactions } = useTransactions();
  const { accounts } = useAccounts();
  const { budgets } = useBudgets();
  const { netWorthHistory, loaded } = useFinanceMeta();
  const { theme, toggleTheme } = useTheme();
  const { currency } = useCurrency();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [customDate, setCustomDate] = useState<Date>(new Date());
  const [timeRange, setTimeRange] = useState<TimeRange>('ALL');

  // Stable callbacks for memo children
  const handleSetViewMode = useCallback((v: ViewMode) => setViewMode(v), []);
  const handleSetTimeRange = useCallback((r: TimeRange) => setTimeRange(r), []);
  const handleSetCustomDate = useCallback((d: Date) => setCustomDate(d), []);
  const handleGoSettings = useCallback(() => navigate('/settings'), [navigate]);

  // ── Filtered transactions ─────────────────────────────────────────────
  const dailyTxns = useMemo(() => {
    if (!loaded) return [];
    const start = startOfDay(customDate);
    const end = new Date(start.getTime() + 86400000);
    return transactions.filter(t => {
      const d = parseISO(t.date);
      return !isBefore(d, start) && isBefore(d, end);
    });
  }, [transactions, customDate, loaded]);

  const filteredTxns = useMemo(() => {
    if (!loaded) return transactions;
    if (timeRange === 'ALL') return transactions;
    const now = new Date();
    let start: Date;
    switch (timeRange) {
      case '1D': start = subDays(now, 1); break;
      case '1W': start = subWeeks(now, 1); break;
      case '1M': start = subMonths(now, 1); break;
      case '3M': start = subMonths(now, 3); break;
      case '6M': start = subMonths(now, 6); break;
      case '1Y': start = subMonths(now, 12); break;
      default: return transactions;
    }
    return transactions.filter(t => isAfter(parseISO(t.date), start));
  }, [transactions, timeRange, loaded]);

  const activeTxns = useMemo(
    () => viewMode === 'daily' ? dailyTxns : filteredTxns,
    [viewMode, dailyTxns, filteredTxns],
  );

  // ── Summary totals ────────────────────────────────────────────────────
  const { totalIncome, totalExpenses, netSavings } = useMemo(() => {
    let inc = 0, exp = 0;
    activeTxns.forEach(t => {
      if (t.type === 'credit') inc += t.amount;
      else if (t.type === 'debit') exp += t.amount;
    });
    return { totalIncome: inc, totalExpenses: exp, netSavings: inc - exp };
  }, [activeTxns]);

  const netWorth = useMemo(() => {
    let assets = 0, liabilities = 0;
    accounts.forEach(a => {
      if (a.type === 'liability') liabilities += a.balance;
      else assets += a.balance;
    });
    // Running balance = all-time income − all-time expenses (not filtered by time range)
    let runBal = 0;
    transactions.forEach(t => {
      if (t.type === 'credit') runBal += t.amount;
      else if (t.type === 'debit') runBal -= t.amount;
    });
    return (assets - liabilities) + runBal;
  }, [accounts, transactions]);

  // ── Chart data ────────────────────────────────────────────────────────
  const categoryData = useMemo(() => {
    const map: Partial<Record<Category, number>> = {};
    activeTxns.filter(t => t.type === 'debit').forEach(t => {
      map[t.category] = (map[t.category] || 0) + t.amount;
    });
    return Object.entries(map).map(([cat, value]) => ({
      name: CATEGORY_LABELS[cat as Category],
      value: Math.round(value as number),
      color: CATEGORY_COLORS[cat as Category],
    })).sort((a, b) => b.value - a.value);
  }, [activeTxns]);

  const trendData = useMemo(() => {
    if (activeTxns.length === 0) return [];
    const useDaily = timeRange === '1D' || timeRange === '1W';
    const map: Record<string, { income: number; expense: number }> = {};
    activeTxns.forEach(t => {
      const d = parseISO(t.date);
      const key = useDaily ? format(d, 'MMM d') : format(d, 'MMM yyyy');
      if (!map[key]) map[key] = { income: 0, expense: 0 };
      if (t.type === 'credit') map[key].income += t.amount;
      else if (t.type === 'debit') map[key].expense += t.amount;
    });
    return Object.entries(map).map(([period, vals]) => ({
      period,
      income: Math.round(vals.income),
      expense: Math.round(vals.expense),
    })).sort((a, b) => {
      const fmt = useDaily ? 'MMM d' : 'MMM yyyy';
      return parse(a.period, fmt, new Date()).getTime() - parse(b.period, fmt, new Date()).getTime();
    });
  }, [activeTxns, timeRange]);

  const meanMedianData = useMemo(() => {
    const catMap: Partial<Record<Category, number[]>> = {};
    activeTxns.filter(t => t.type === 'debit').forEach(t => {
      if (!catMap[t.category]) catMap[t.category] = [];
      catMap[t.category]!.push(t.amount);
    });
    return Object.entries(catMap).map(([cat, amounts]) => {
      const arr = (amounts as number[]).sort((a, b) => a - b);
      const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
      const mid = Math.floor(arr.length / 2);
      const median = arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
      return { category: CATEGORY_LABELS[cat as Category], mean: Math.round(mean), median: Math.round(median) };
    }).sort((a, b) => b.mean - a.mean);
  }, [activeTxns]);

  const overallMeanMedian = useMemo(() => {
    const expenses = activeTxns.filter(t => t.type === 'debit').map(t => t.amount);
    const incomes = activeTxns.filter(t => t.type === 'credit').map(t => t.amount);
    const calc = (arr: number[]) => {
      if (arr.length === 0) return { mean: 0, median: 0 };
      const sorted = [...arr].sort((a, b) => a - b);
      const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      return { mean: Math.round(mean), median: Math.round(median) };
    };
    const exp = calc(expenses);
    const inc = calc(incomes);
    return [
      { label: 'Spending', mean: exp.mean, median: exp.median },
      { label: 'Income', mean: inc.mean, median: inc.median },
    ];
  }, [activeTxns]);

  const topSpendingDays = useMemo(() => {
    const dayMap: Record<string, number> = {};
    activeTxns.filter(t => t.type === 'debit').forEach(t => {
      const key = format(parseISO(t.date), 'EEE');
      dayMap[key] = (dayMap[key] || 0) + t.amount;
    });
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days.map(d => ({ day: d, amount: Math.round(dayMap[d] || 0) }));
  }, [activeTxns]);

  const savingsRateData = useMemo(() => {
    const map: Record<string, { income: number; expense: number }> = {};
    activeTxns.forEach(t => {
      const key = format(parseISO(t.date), 'MMM yy');
      if (!map[key]) map[key] = { income: 0, expense: 0 };
      if (t.type === 'credit') map[key].income += t.amount;
      else if (t.type === 'debit') map[key].expense += t.amount;
    });
    return Object.entries(map).map(([month, v]) => ({
      month,
      rate: v.income > 0 ? Math.round(((v.income - v.expense) / v.income) * 100) : 0,
    })).sort((a, b) => {
      return parse(a.month, 'MMM yy', new Date()).getTime() - parse(b.month, 'MMM yy', new Date()).getTime();
    });
  }, [activeTxns]);

  // ── Budget utilization (current month) ─────────────────────────────────
  const budgetUtilization = useMemo(() => {
    const curMonth = format(new Date(), 'yyyy-MM');
    const monthBudgets = budgets.filter(b => b.month === curMonth);
    if (monthBudgets.length === 0) return null;
    const totalBudget = monthBudgets.reduce((s, b) => s + b.limit, 0);
    const totalSpent = monthBudgets.reduce((s, b) => {
      return s + transactions
        .filter(t => t.type === 'debit' && t.category === b.category && t.date.startsWith(curMonth))
        .reduce((sum, t) => sum + t.amount, 0);
    }, 0);
    const pct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
    return { totalBudget, totalSpent, pct };
  }, [budgets, transactions]);

  // ── Loading state ─────────────────────────────────────────────────────
  if (!loaded) return (
    <div className="flex flex-col items-center justify-center h-screen text-muted-foreground gap-2">
      <Loader2 className="h-6 w-6 animate-spin" />
      <span className="text-sm">Loading...</span>
    </div>
  );

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <div className="px-4 pt-4 pb-4 max-w-lg mx-auto space-y-4">
      <DashboardHeader theme={theme} toggleTheme={toggleTheme} onSettings={handleGoSettings} />

      <TimeRangeBar
        viewMode={viewMode} setViewMode={handleSetViewMode}
        timeRange={timeRange} setTimeRange={handleSetTimeRange}
        customDate={customDate} setCustomDate={handleSetCustomDate}
      />

      <SummaryCards
        totalIncome={totalIncome} totalExpenses={totalExpenses}
        netSavings={netSavings} netWorth={netWorth} currency={currency}
      />

      {/* Budget utilization mini-card */}
      {budgetUtilization && viewMode === 'all' && (
        <BudgetUtilCard
          pct={budgetUtilization.pct}
          totalSpent={budgetUtilization.totalSpent}
          totalBudget={budgetUtilization.totalBudget}
          currency={currency}
        />
      )}

      {/* === ALL VIEW === */}
      {viewMode === 'all' && (
        <div className="space-y-4">
          {activeTxns.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <Wallet className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
                <p className="text-sm font-medium">No transactions yet</p>
                <p className="text-xs text-muted-foreground mt-1">Add your first transaction to see charts and insights.</p>
              </CardContent>
            </Card>
          ) : (
            <>
              <TrendChart data={trendData} currency={currency} />
              <LazyChart height="280px"><NetWorthHistoryChart data={netWorthHistory} currency={currency} /></LazyChart>
              <LazyChart height="280px"><MeanMedianChart data={meanMedianData} currency={currency} /></LazyChart>
              <LazyChart height="280px"><OverallMeanMedianChart data={overallMeanMedian} currency={currency} /></LazyChart>
              <LazyChart height="280px"><CategoryDonut data={categoryData} currency={currency} /></LazyChart>
              <LazyChart height="240px"><DayOfWeekChart data={topSpendingDays} currency={currency} /></LazyChart>
              <LazyChart height="260px"><SavingsRateChart data={savingsRateData} /></LazyChart>
            </>
          )}
        </div>
      )}

      {/* === DAILY VIEW === */}
      {viewMode === 'daily' && (
        <DailyView dailyTxns={dailyTxns} customDate={customDate} categoryData={categoryData} currency={currency} />
      )}
    </div>
  );
}
