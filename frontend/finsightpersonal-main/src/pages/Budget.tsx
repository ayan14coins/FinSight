import { useState, useMemo, useEffect, useRef, useCallback, memo } from 'react';
import { format, addMonths, subMonths, isSameMonth } from 'date-fns';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useTransactions, useBudgets, useFinanceMeta } from '@/hooks/useFinanceData';
import { useCurrency } from '@/components/CurrencyProvider';
import { CATEGORY_LABELS, CATEGORY_COLORS, Category, Budget, BUDGET_CATEGORIES, DailyBudget } from '@/types/finance';
import { Plus, AlertTriangle, Trash2, Loader2, Pencil, ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { cn, formatAmount } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

const expenseCategories = BUDGET_CATEGORIES;

// ── Memoized budget card (prevents sibling re-render) ───────────────
interface BudgetCardProps {
  budget: Budget;
  spent: number;
  currency: string;
  isCurrentMonth: boolean;
  onEdit: (b: Budget) => void;
  onDelete: (t: { id: string; category: Category }) => void;
}
const BudgetCard = memo(function BudgetCard({ budget: b, spent, currency, isCurrentMonth, onEdit, onDelete }: BudgetCardProps) {
  const pct = Math.min((spent / b.limit) * 100, 100);
  const isOver = spent > b.limit;
  const isWarning = pct >= 80 && !isOver;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full" style={{ background: CATEGORY_COLORS[b.category] }} />
            <span className="text-sm font-medium">{CATEGORY_LABELS[b.category]}</span>
          </div>
          <div className="flex items-center gap-2">
            {(isOver || isWarning) && (
              <div className={cn('flex items-center gap-1 text-xs font-medium', isOver ? 'text-expense' : 'text-warning')}>
                <AlertTriangle className="h-3.5 w-3.5" />
                {isOver ? 'Exceeded' : 'Warning'}
              </div>
            )}
            {isCurrentMonth && (
              <>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onEdit(b)} aria-label={`Edit ${CATEGORY_LABELS[b.category]} budget`}>
                  <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onDelete({ id: b.id, category: b.category })} aria-label={`Delete ${CATEGORY_LABELS[b.category]} budget`}>
                  <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </>
            )}
          </div>
        </div>
        <Progress
          value={pct}
          className={cn('h-2.5', isOver ? '[&>div]:bg-expense' : isWarning ? '[&>div]:bg-warning' : '[&>div]:bg-income')}
        />
        <div className="flex justify-between mt-1.5 text-xs text-muted-foreground">
          <span>{formatAmount(spent, currency)} spent</span>
          <span>{formatAmount(b.limit, currency)} limit</span>
        </div>
      </CardContent>
    </Card>
  );
});

// ── Isolated Add-Budget dialog ──────────────────────────────────────
interface AddBudgetDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  setBudget: (b: Budget) => Promise<void>;
  viewMonth: string;
  currency: string;
}
const AddBudgetDialog = memo(function AddBudgetDialog({ open, onOpenChange, setBudget, viewMonth, currency }: AddBudgetDialogProps) {
  const { toast } = useToast();
  const [formCat, setFormCat] = useState<Category>('food_dining');
  const [formLimit, setFormLimit] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAdd = useCallback(async () => {
    const n = parseFloat(formLimit);
    if (!formLimit || isNaN(n) || n <= 0) {
      toast({ title: 'Invalid limit', description: 'Budget limit must be greater than 0.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      await setBudget({ id: `b_${formCat}_${viewMonth}`, category: formCat, limit: n, month: viewMonth });
      onOpenChange(false);
      setFormLimit('');
      toast({ title: 'Budget saved' });
    } catch (e) {
      toast({ title: 'Failed to save', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  }, [formLimit, formCat, viewMonth, setBudget, onOpenChange, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAdd(); }
  }, [handleAdd]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Set Category Budget</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2" onKeyDown={handleKeyDown}>
          <div>
            <Label className="text-xs">Category</Label>
            <Select value={formCat} onValueChange={v => setFormCat(v as Category)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {expenseCategories.map(c => (
                  <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Monthly Limit ({currency})</Label>
            <Input type="number" value={formLimit} onChange={e => setFormLimit(e.target.value)} placeholder="5000" />
          </div>
          <Button onClick={handleAdd} disabled={submitting} className="w-full">
            {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving…</> : 'Save Budget'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});

// ── Isolated Edit-Budget dialog ─────────────────────────────────────
interface EditBudgetDialogProps {
  budget: Budget | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  setBudget: (b: Budget) => Promise<void>;
  viewMonth: string;
  currency: string;
}
const EditBudgetDialog = memo(function EditBudgetDialog({ budget, open, onOpenChange, setBudget, viewMonth, currency }: EditBudgetDialogProps) {
  const { toast } = useToast();
  const [editLimit, setEditLimit] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const lastId = useMemo(() => budget?.id, [budget]);
  useMemo(() => {
    if (!budget) return;
    setEditLimit(String(budget.limit));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  const handleEdit = useCallback(async () => {
    if (!budget) return;
    const n = parseFloat(editLimit);
    if (!editLimit || isNaN(n) || n <= 0) {
      toast({ title: 'Invalid limit', description: 'Budget limit must be greater than 0.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      await setBudget({ id: budget.id, category: budget.category, limit: n, month: viewMonth });
      onOpenChange(false);
      toast({ title: 'Budget updated' });
    } catch (e) {
      toast({ title: 'Failed to update', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  }, [budget, editLimit, viewMonth, setBudget, onOpenChange, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEdit(); }
  }, [handleEdit]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit Budget</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2" onKeyDown={handleKeyDown}>
          <div>
            <Label className="text-xs">Category</Label>
            <Input value={budget ? CATEGORY_LABELS[budget.category] : ''} disabled className="bg-muted" />
          </div>
          <div>
            <Label className="text-xs">Monthly Limit ({currency})</Label>
            <Input type="number" value={editLimit} onChange={e => setEditLimit(e.target.value)} placeholder="5000" />
          </div>
          <Button onClick={handleEdit} disabled={submitting} className="w-full">
            {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving…</> : 'Save Changes'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});

// ── Isolated Daily Budget Card (owns its own input state → keystrokes stay local) ──
interface DailyBudgetCardProps {
  dailyBudget: DailyBudget | null;
  todaySpent: number;
  currency: string;
  setDailyBudget: (limit: number) => Promise<void>;
  clearDailyBudget: () => Promise<void>;
}
const DailyBudgetCard = memo(function DailyBudgetCard({ dailyBudget, todaySpent, currency, setDailyBudget, clearDailyBudget }: DailyBudgetCardProps) {
  const { toast } = useToast();
  const [dailyLimitInput, setDailyLimitInput] = useState('');
  const [dailySaving, setDailySaving] = useState(false);

  const handleSetDaily = useCallback(async () => {
    const n = parseFloat(dailyLimitInput);
    if (isNaN(n) || n <= 0) {
      toast({ title: 'Invalid limit', description: 'Daily limit must be > 0.', variant: 'destructive' });
      return;
    }
    setDailySaving(true);
    try {
      await setDailyBudget(n);
      setDailyLimitInput('');
      toast({ title: 'Daily limit set' });
    } catch (e) {
      toast({ title: 'Failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setDailySaving(false);
    }
  }, [dailyLimitInput, setDailyBudget, toast]);

  const handleClearDaily = useCallback(async () => {
    try {
      await clearDailyBudget();
      toast({ title: 'Daily limit removed' });
    } catch (e) {
      toast({ title: 'Failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    }
  }, [clearDailyBudget, toast]);

  return (
    <Card>
      <CardContent className="p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Today's Limit</span>
          {dailyBudget && (
            <Button variant="ghost" size="sm" className="text-xs h-6 text-muted-foreground" onClick={handleClearDaily}>
              <Trash2 className="h-3 w-3 mr-1" /> Remove
            </Button>
          )}
        </div>
        {dailyBudget ? (
          <>
            <Progress
              value={Math.min((todaySpent / dailyBudget.limit) * 100, 100)}
              className={cn('h-2.5',
                todaySpent > dailyBudget.limit
                  ? '[&>div]:bg-expense'
                  : todaySpent / dailyBudget.limit >= 0.8
                    ? '[&>div]:bg-warning'
                    : '[&>div]:bg-income',
              )}
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{formatAmount(todaySpent, currency)} spent today</span>
              <span>{formatAmount(dailyBudget.limit, currency)} limit</span>
            </div>
            {todaySpent > dailyBudget.limit && (
              <p className="text-xs text-expense font-medium flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Exceeded by {formatAmount(todaySpent - dailyBudget.limit, currency)}
              </p>
            )}
          </>
        ) : (
          <div className="flex gap-2">
            <Input
              type="number"
              placeholder={`Limit (${currency})`}
              value={dailyLimitInput}
              onChange={e => setDailyLimitInput(e.target.value)}
              className="h-8 text-sm"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSetDaily(); } }}
            />
            <Button size="sm" className="h-8 shrink-0" disabled={dailySaving} onClick={handleSetDaily}>
              {dailySaving ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Set'}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
});

// ── Main Budget page ────────────────────────────────────────────────────

export default function BudgetPage() {
  const { transactions } = useTransactions();
  const { budgets, setBudget, deleteBudget, dailyBudget, setDailyBudget, clearDailyBudget } = useBudgets();
  const { loaded } = useFinanceMeta();
  const { currency } = useCurrency();
  const { toast } = useToast();

  // Month navigator state
  const [viewDate, setViewDate] = useState(new Date());
  const viewMonth = format(viewDate, 'yyyy-MM');
  const isCurrentMonth = isSameMonth(viewDate, new Date());
  const isFutureMonth = viewDate > new Date() && !isCurrentMonth;

  // Dialog state (managed here so parent can trigger open)
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editBudget, setEditBudget] = useState<Budget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; category: Category } | null>(null);

  // ── Memoized derived data ──
  const spendingByCategory = useMemo(() => {
    const map: Partial<Record<Category, number>> = {};
    transactions
      .filter(t => t.type === 'debit' && t.date.startsWith(viewMonth))
      .forEach(t => {
        map[t.category] = (map[t.category] || 0) + t.amount;
      });
    return map;
  }, [transactions, viewMonth]);

  const monthBudgets = useMemo(() => budgets.filter(b => b.month === viewMonth), [budgets, viewMonth]);

  const prevMonth = format(subMonths(viewDate, 1), 'yyyy-MM');
  const prevMonthBudgets = useMemo(() => budgets.filter(b => b.month === prevMonth), [budgets, prevMonth]);
  const canCopyFromPrevMonth = isCurrentMonth && monthBudgets.length === 0 && prevMonthBudgets.length > 0;

  const unbudgetedSpending = useMemo(() => {
    const budgetedCats = new Set(monthBudgets.map(b => b.category));
    const unbudgetedMap: Partial<Record<Category, number>> = {};
    transactions
      .filter(t => t.type === 'debit' && t.date.startsWith(viewMonth) && !budgetedCats.has(t.category))
      .forEach(t => {
        unbudgetedMap[t.category] = (unbudgetedMap[t.category] || 0) + t.amount;
      });
    return Object.entries(unbudgetedMap)
      .map(([cat, amount]) => ({ category: cat as Category, amount: amount as number }))
      .sort((a, b) => b.amount - a.amount);
  }, [transactions, viewMonth, monthBudgets]);

  const totalBudget = useMemo(() => monthBudgets.reduce((s, b) => s + b.limit, 0), [monthBudgets]);
  const totalSpent = useMemo(() => monthBudgets.reduce((s, b) => s + (spendingByCategory[b.category] || 0), 0), [monthBudgets, spendingByCategory]);

  // Daily budget: today's total debit spending
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const todaySpent = useMemo(() => {
    let sum = 0;
    transactions.forEach(t => {
      if (t.type === 'debit' && t.date.startsWith(todayStr)) sum += t.amount;
    });
    return sum;
  }, [transactions, todayStr]);

  // Alert on budget warnings
  const didWarn = useRef(false);
  useEffect(() => {
    if (!loaded || didWarn.current || !isCurrentMonth) return;
    const key = 'finsight_budget_warned';
    if (sessionStorage.getItem(key)) { didWarn.current = true; return; }
    let fired = false;
    monthBudgets.forEach(b => {
      const spent = spendingByCategory[b.category] || 0;
      const pct = (spent / b.limit) * 100;
      if (pct >= 100) {
        fired = true;
        toast({
          title: `${CATEGORY_LABELS[b.category]} budget exceeded!`,
          description: `Spent ${formatAmount(spent, currency)} of ${formatAmount(b.limit, currency)}`,
          variant: 'destructive',
        });
      } else if (pct >= 80) {
        fired = true;
        toast({
          title: `${CATEGORY_LABELS[b.category]} budget warning`,
          description: `${Math.round(pct)}% used — ${formatAmount(b.limit - spent, currency)} remaining`,
        });
      }
    });
    if (fired) { sessionStorage.setItem(key, '1'); didWarn.current = true; }
  }, [loaded, isCurrentMonth, monthBudgets, spendingByCategory, currency, toast]);

  // ── Callbacks ──
  const openEdit = useCallback((b: Budget) => {
    setEditBudget(b);
    setEditDialogOpen(true);
  }, []);

  const handleDeleteTarget = useCallback((t: { id: string; category: Category }) => setDeleteTarget(t), []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await deleteBudget(deleteTarget.id);
      toast({ title: `${CATEGORY_LABELS[deleteTarget.category]} budget removed` });
    } catch (e) {
      toast({ title: 'Failed to delete', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setDeleteTarget(null);
    }
  }, [deleteTarget, deleteBudget, toast]);

  const handleCopyFromLastMonth = useCallback(async () => {
    try {
      for (const b of prevMonthBudgets) {
        await setBudget({ id: `b_${b.category}_${viewMonth}`, category: b.category, limit: b.limit, month: viewMonth });
      }
      toast({ title: `Copied ${prevMonthBudgets.length} budget(s) from ${format(subMonths(viewDate, 1), 'MMMM')}` });
    } catch (e) {
      toast({ title: 'Failed to copy', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    }
  }, [prevMonthBudgets, viewMonth, viewDate, setBudget, toast]);

  if (!loaded) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-4 max-w-lg mx-auto space-y-4">
      {/* Header with Month Navigator */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setViewDate(d => subMonths(d, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="text-center min-w-[120px]">
            <h1 className="text-xl font-bold">Budget</h1>
            <p className="text-xs text-muted-foreground">{format(viewDate, 'MMMM yyyy')}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={isFutureMonth}
            onClick={() => setViewDate(d => addMonths(d, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        {isCurrentMonth && (
          <Button size="sm" className="gap-1" onClick={() => setAddDialogOpen(true)}>
            <Plus className="h-4 w-4" /> Set Budget
          </Button>
        )}
        {!isCurrentMonth && (
          <Button variant="outline" size="sm" className="text-xs" onClick={() => setViewDate(new Date())}>
            Today
          </Button>
        )}
      </div>

      {/* Daily Budget Card (current month only, vanishes next day) */}
      {isCurrentMonth && (
        <DailyBudgetCard
          dailyBudget={dailyBudget}
          todaySpent={todaySpent}
          currency={currency}
          setDailyBudget={setDailyBudget}
          clearDailyBudget={clearDailyBudget}
        />
      )}

      {/* Summary row */}
      {monthBudgets.length > 0 && (
        <Card>
          <CardContent className="p-3 flex justify-between text-sm">
            <div>
              <span className="text-muted-foreground text-xs">Total Spent</span>
              <p className="font-semibold">{formatAmount(totalSpent, currency)}</p>
            </div>
            <div className="text-right">
              <span className="text-muted-foreground text-xs">Total Budget</span>
              <p className="font-semibold">{formatAmount(totalBudget, currency)}</p>
            </div>
            <div className="text-right">
              <span className="text-muted-foreground text-xs">Remaining</span>
              <p className={cn('font-semibold', totalBudget - totalSpent < 0 ? 'text-expense' : 'text-income')}>
                {formatAmount(totalBudget - totalSpent, currency)}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Budget Cards */}
      {monthBudgets.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground space-y-3">
          <p>{isCurrentMonth
            ? 'No budgets set for this month. Tap "Set Budget" to start.'
            : 'No budgets were set for this month.'}</p>
          {canCopyFromPrevMonth && (
            <Button variant="outline" size="sm" className="gap-2" onClick={handleCopyFromLastMonth}>
              <Copy className="h-3.5 w-3.5" /> Copy from {format(subMonths(viewDate, 1), 'MMMM')}
            </Button>
          )}
        </CardContent></Card>
      ) : (
        <div className="space-y-3">
          {monthBudgets.map(b => (
            <BudgetCard
              key={b.id}
              budget={b}
              spent={spendingByCategory[b.category] || 0}
              currency={currency}
              isCurrentMonth={isCurrentMonth}
              onEdit={openEdit}
              onDelete={handleDeleteTarget}
            />
          ))}
        </div>
      )}

      {/* Unbudgeted Spending */}
      {unbudgetedSpending.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Unbudgeted Spending</h2>
          {unbudgetedSpending.map(({ category, amount }) => (
            <Card key={category}>
              <CardContent className="p-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded-full" style={{ background: CATEGORY_COLORS[category] }} />
                  <span className="text-sm">{CATEGORY_LABELS[category]}</span>
                </div>
                <span className="text-sm font-medium text-expense">{formatAmount(amount, currency)}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Dialogs (isolated ⇒ form keystrokes don't re-render list) */}
      <AddBudgetDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} setBudget={setBudget} viewMonth={viewMonth} currency={currency} />
      <EditBudgetDialog budget={editBudget} open={editDialogOpen} onOpenChange={setEditDialogOpen} setBudget={setBudget} viewMonth={viewMonth} currency={currency} />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove budget?</AlertDialogTitle>
            <AlertDialogDescription>
              The {deleteTarget ? CATEGORY_LABELS[deleteTarget.category] : ''} budget will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
