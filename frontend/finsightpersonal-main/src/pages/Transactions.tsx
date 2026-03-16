import { useState, useMemo, useCallback, memo, useRef } from 'react';
import { format, parseISO } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useTransactions, useFinanceMeta } from '@/hooks/useFinanceData';
import { useCurrency } from '@/components/CurrencyProvider';
import { CATEGORY_LABELS, Category, Transaction, TransactionType } from '@/types/finance';
import { Plus, Search, Trash2, Pencil, Loader2, CalendarIcon, ArrowUpDown, X } from 'lucide-react';
import { cn, formatAmount } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { ToastAction } from '@/components/ui/toast';

const categories = Object.keys(CATEGORY_LABELS) as Category[];
const INITIAL_SHOW = 10;
const LOAD_BATCH = 50;

type SortOption = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc' | 'category_asc';
const SORT_LABELS: Record<SortOption, string> = {
  date_desc: 'Date (newest)',
  date_asc: 'Date (oldest)',
  amount_desc: 'Amount (high→low)',
  amount_asc: 'Amount (low→high)',
  category_asc: 'Category A–Z',
};

// ── Memoized transaction row ────────────────────────────────────────────
interface TxnRowProps {
  t: Transaction;
  currency: string;
  selected: boolean;
  bulkMode: boolean;
  onEdit: (t: Transaction) => void;
  onDelete: (id: string) => void;
  onToggleSelect: (id: string) => void;
}
const TxnRow = memo(function TxnRow({ t, currency, selected, bulkMode, onEdit, onDelete, onToggleSelect }: TxnRowProps) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b last:border-0">
      {bulkMode && (
        <Checkbox
          checked={selected}
          onCheckedChange={() => onToggleSelect(t.id)}
          aria-label={`Select ${t.merchant}`}
          className="mr-2"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{t.merchant}</p>
        <p className="text-xs text-muted-foreground">
          {format(parseISO(t.date), 'MMM d, yyyy')} · {CATEGORY_LABELS[t.category]}
          {t.source === 'sms' && <span className="ml-1 text-primary">· SMS</span>}
        </p>
      </div>
      <div className="flex items-center gap-2 ml-2">
        <span className={cn('text-sm font-semibold', t.type === 'credit' ? 'text-income' : 'text-expense')}>
          {t.type === 'credit' ? '+' : '-'}{formatAmount(t.amount, currency)}
        </span>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onEdit(t)} aria-label={`Edit ${t.merchant}`}>
          <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onDelete(t.id)} aria-label={`Delete ${t.merchant}`}>
          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </div>
    </div>
  );
});

// ── Stable option arrays for memo'd selects ────────────────────────────
const TYPE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'debit', label: 'Expense' },
  { value: 'credit', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
];
const CATEGORY_OPTIONS: readonly { value: string; label: string }[] = categories.map(c => ({ value: c, label: CATEGORY_LABELS[c] }));

// ── Memo'd form field primitives (isolate re-renders per field) ─────────
const FormInput = memo(function FormInput({ label, value, onValueChange, placeholder, type, className }: {
  label: string; value: string; onValueChange: (v: string) => void; placeholder?: string; type?: string; className?: string;
}) {
  return (
    <div className={className}>
      <Label className="text-xs">{label}</Label>
      <Input type={type} value={value} onChange={e => onValueChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
});

const FormSelect = memo(function FormSelect({ label, value, onValueChange, options, className }: {
  label: string; value: string; onValueChange: (v: string) => void; options: readonly { value: string; label: string }[]; className?: string;
}) {
  return (
    <div className={className}>
      <Label className="text-xs">{label}</Label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
});

const FormDatePicker = memo(function FormDatePicker({ label, value, onValueChange }: {
  label: string; value: Date; onValueChange: (d: Date) => void;
}) {
  const handleSelect = useCallback((d: Date | undefined) => { if (d) onValueChange(d); }, [onValueChange]);
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="w-full justify-start text-left font-normal h-10">
            <CalendarIcon className="mr-2 h-4 w-4" />
            {format(value, 'PPP')}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={value} onSelect={handleSelect} className="p-3 pointer-events-auto" />
        </PopoverContent>
      </Popover>
    </div>
  );
});

const FormSubmitButton = memo(function FormSubmitButton({ onClick, disabled, submitting, label, loadingLabel }: {
  onClick: () => void; disabled: boolean; submitting: boolean; label: string; loadingLabel: string;
}) {
  return (
    <Button onClick={onClick} disabled={disabled} className="w-full">
      {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> {loadingLabel}</> : label}
    </Button>
  );
});

// ── Isolated Add-Transaction dialog (own state ⇒ keystrokes don't re-render list) ──
interface AddTxnDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  addTxn: (t: Transaction) => Promise<void>;
  currency: string;
}
const AddTxnDialog = memo(function AddTxnDialog({ open, onOpenChange, addTxn, currency }: AddTxnDialogProps) {
  const { toast } = useToast();
  const [formAmount, setFormAmount] = useState('');
  const [formType, setFormType] = useState<TransactionType>('debit');
  const [formCategory, setFormCategory] = useState<Category>('food_dining');
  const [formMerchant, setFormMerchant] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formDate, setFormDate] = useState<Date>(new Date());
  const [submitting, setSubmitting] = useState(false);

  // Ref snapshot so handleAdd is stable (doesn't depend on form values)
  const formRef = useRef({ formAmount, formType, formCategory, formMerchant, formDesc, formNotes, formDate });
  formRef.current = { formAmount, formType, formCategory, formMerchant, formDesc, formNotes, formDate };

  const handleAdd = useCallback(async () => {
    const { formAmount, formType, formCategory, formMerchant, formDesc, formNotes, formDate } = formRef.current;
    const n = parseFloat(formAmount);
    if (isNaN(n) || n <= 0) {
      toast({ title: 'Invalid amount', description: 'Amount must be greater than 0.', variant: 'destructive' });
      return;
    }
    if (!formMerchant.trim()) {
      toast({ title: 'Merchant required', description: 'Please enter a merchant name.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      await addTxn({
        id: `txn_manual_${Date.now()}`,
        amount: n,
        type: formType,
        category: formCategory,
        description: formDesc || `Payment to ${formMerchant}`,
        merchant: formMerchant.trim(),
        date: formDate.toISOString(),
        source: 'manual',
        enrichmentStatus: 'skipped',
        notes: formNotes || undefined,
      });
      onOpenChange(false);
      setFormAmount(''); setFormMerchant(''); setFormDesc(''); setFormNotes(''); setFormDate(new Date());
      toast({ title: 'Transaction added' });
    } catch (e) {
      toast({ title: 'Failed to add', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  }, [addTxn, onOpenChange, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAdd(); }
  }, [handleAdd]);

  // Stable cast callbacks for typed selects
  const handleTypeChange = useCallback((v: string) => setFormType(v as TransactionType), []);
  const handleCategoryChange = useCallback((v: string) => setFormCategory(v as Category), []);

  const amountLabel = useMemo(() => `Amount (${currency})`, [currency]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Transaction</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2" onKeyDown={handleKeyDown}>
          <div className="grid grid-cols-2 gap-3">
            <FormInput label={amountLabel} value={formAmount} onValueChange={setFormAmount} placeholder="0" type="number" />
            <FormSelect label="Type" value={formType} onValueChange={handleTypeChange} options={TYPE_OPTIONS} />
          </div>
          <FormSelect label="Category" value={formCategory} onValueChange={handleCategoryChange} options={CATEGORY_OPTIONS} />
          <FormInput label="Merchant" value={formMerchant} onValueChange={setFormMerchant} placeholder="e.g. Swiggy" />
          <FormDatePicker label="Date" value={formDate} onValueChange={setFormDate} />
          <FormInput label="Description (optional)" value={formDesc} onValueChange={setFormDesc} placeholder="Description..." />
          <FormInput label="Notes (optional)" value={formNotes} onValueChange={setFormNotes} placeholder="Personal notes..." />
          <FormSubmitButton onClick={handleAdd} disabled={submitting} submitting={submitting} label="Add Transaction" loadingLabel="Adding…" />
        </div>
      </DialogContent>
    </Dialog>
  );
});

// ── Isolated Edit-Transaction dialog ────────────────────────────────────
interface EditTxnDialogProps {
  txn: Transaction | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  updateTxn: (t: Transaction) => Promise<void>;
  currency: string;
}
const EditTxnDialog = memo(function EditTxnDialog({ txn, open, onOpenChange, updateTxn, currency }: EditTxnDialogProps) {
  const { toast } = useToast();
  const [editAmount, setEditAmount] = useState('');
  const [editType, setEditType] = useState<TransactionType>('debit');
  const [editCategory, setEditCategory] = useState<Category>('food_dining');
  const [editMerchant, setEditMerchant] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDate, setEditDate] = useState<Date>(new Date());
  const [submitting, setSubmitting] = useState(false);

  // Sync local state when a new txn is selected for edit
  const lastId = useMemo(() => txn?.id, [txn]);
  useMemo(() => {
    if (!txn) return;
    setEditAmount(String(txn.amount));
    setEditType(txn.type);
    setEditCategory(txn.category);
    setEditMerchant(txn.merchant);
    setEditDesc(txn.description);
    setEditNotes(txn.notes || '');
    setEditDate(parseISO(txn.date));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  const handleEdit = useCallback(async () => {
    if (!txn) return;
    const n = parseFloat(editAmount);
    if (isNaN(n) || n <= 0) {
      toast({ title: 'Invalid amount', description: 'Amount must be greater than 0.', variant: 'destructive' });
      return;
    }
    if (!editMerchant.trim()) {
      toast({ title: 'Merchant required', description: 'Please enter a merchant name.', variant: 'destructive' });
      return;
    }
    setSubmitting(true);
    try {
      await updateTxn({
        ...txn,
        amount: n,
        type: editType,
        category: editCategory,
        merchant: editMerchant.trim(),
        description: editDesc || `Payment to ${editMerchant.trim()}`,
        date: editDate.toISOString(),
        notes: editNotes || undefined,
      });
      onOpenChange(false);
      toast({ title: 'Transaction updated' });
    } catch (e) {
      toast({ title: 'Failed to update', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  }, [txn, editAmount, editType, editCategory, editMerchant, editDesc, editNotes, editDate, updateTxn, onOpenChange, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEdit(); }
  }, [handleEdit]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit Transaction</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2" onKeyDown={handleKeyDown}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Amount ({currency})</Label>
              <Input type="number" value={editAmount} onChange={e => setEditAmount(e.target.value)} placeholder="0" />
            </div>
            <div>
              <Label className="text-xs">Type</Label>
              <Select value={editType} onValueChange={v => setEditType(v as TransactionType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="debit">Expense</SelectItem>
                  <SelectItem value="credit">Income</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-xs">Category</Label>
            <Select value={editCategory} onValueChange={v => setEditCategory(v as Category)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {categories.map(c => (
                  <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Merchant</Label>
            <Input value={editMerchant} onChange={e => setEditMerchant(e.target.value)} placeholder="e.g. Swiggy" />
          </div>
          <div>
            <Label className="text-xs">Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start text-left font-normal h-10">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {editDate ? format(editDate, 'PPP') : 'Pick a date'}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={editDate} onSelect={d => d && setEditDate(d)} className="p-3 pointer-events-auto" />
              </PopoverContent>
            </Popover>
          </div>
          <div>
            <Label className="text-xs">Description (optional)</Label>
            <Input value={editDesc} onChange={e => setEditDesc(e.target.value)} placeholder="Description..." />
          </div>
          <div>
            <Label className="text-xs">Notes (optional)</Label>
            <Input value={editNotes} onChange={e => setEditNotes(e.target.value)} placeholder="Personal notes..." />
          </div>
          <Button onClick={handleEdit} disabled={submitting} className="w-full">
            {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving…</> : 'Save Changes'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});

// ── Memoized header bar (won't re-render when dropdown menus interact) ──
interface TxnHeaderProps {
  bulkMode: boolean;
  onToggleBulk: () => void;
  onAdd: () => void;
}
const TxnHeader = memo(function TxnHeader({ bulkMode, onToggleBulk, onAdd }: TxnHeaderProps) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-xl font-bold">Transactions</h1>
      <div className="flex items-center gap-2">
        <Button
          variant={bulkMode ? 'secondary' : 'outline'}
          size="sm"
          className="text-xs"
          onClick={onToggleBulk}
        >
          {bulkMode ? 'Cancel' : 'Select'}
        </Button>
        <Button size="sm" className="gap-1" onClick={onAdd}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
    </div>
  );
});

// ── Memoized search input (isolated from dropdown interactions) ──
interface TxnSearchBarProps {
  search: string;
  onSearchChange: (v: string) => void;
}
const TxnSearchBar = memo(function TxnSearchBar({ search, onSearchChange }: TxnSearchBarProps) {
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input className="pl-9" placeholder="Search transactions..." value={search} onChange={e => onSearchChange(e.target.value)} />
    </div>
  );
});

// ── Memoized filter bar (dropdown hover stays local, search is separate) ──
interface TxnFilterBarProps {
  filterCat: string;
  onFilterCatChange: (v: string) => void;
  filterType: string;
  onFilterTypeChange: (v: string) => void;
  dateFrom: Date | undefined;
  onDateFromChange: (d: Date | undefined) => void;
  dateTo: Date | undefined;
  onDateToChange: (d: Date | undefined) => void;
  sortBy: SortOption;
  onSortByChange: (v: SortOption) => void;
}
const TxnFilterBar = memo(function TxnFilterBar({
  filterCat, onFilterCatChange,
  filterType, onFilterTypeChange,
  dateFrom, onDateFromChange,
  dateTo, onDateToChange,
  sortBy, onSortByChange,
}: TxnFilterBarProps) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Select value={filterCat} onValueChange={onFilterCatChange}>
          <SelectTrigger className="flex-1 text-xs h-8"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map(c => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterType} onValueChange={onFilterTypeChange}>
          <SelectTrigger className="w-28 text-xs h-8"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="credit">Income</SelectItem>
            <SelectItem value="debit">Expense</SelectItem>
            <SelectItem value="transfer">Transfer</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {/* Date range + Sort */}
      <div className="flex gap-2 items-center">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className={cn('text-xs h-8 gap-1', dateFrom && 'border-primary text-primary')}>
              <CalendarIcon className="h-3 w-3" />
              {dateFrom ? format(dateFrom, 'MMM d') : 'From'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateFrom} onSelect={d => onDateFromChange(d)} className="p-3 pointer-events-auto" />
          </PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className={cn('text-xs h-8 gap-1', dateTo && 'border-primary text-primary')}>
              <CalendarIcon className="h-3 w-3" />
              {dateTo ? format(dateTo, 'MMM d') : 'To'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateTo} onSelect={d => onDateToChange(d)} className="p-3 pointer-events-auto" />
          </PopoverContent>
        </Popover>
        {(dateFrom || dateTo) && (
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Clear date filter" onClick={() => { onDateFromChange(undefined); onDateToChange(undefined); }}>
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
        <Select value={sortBy} onValueChange={v => onSortByChange(v as SortOption)}>
          <SelectTrigger className="ml-auto w-auto text-xs h-8 gap-1">
            <ArrowUpDown className="h-3 w-3" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SORT_LABELS).map(([k, label]) => (
              <SelectItem key={k} value={k}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
});

// ── Main Transactions page ──────────────────────────────────────────────

export default function Transactions() {
  const { transactions, addTxn, updateTxn, deleteTxn, hasMoreTxns, loadMoreTxns } = useTransactions();
  const { loaded } = useFinanceMeta();
  const { currency } = useCurrency();
  const { toast } = useToast();

  // List-level state only (no form fields here ⇒ typing in dialogs won't re-render list)
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<Date | undefined>(undefined);
  const [dateTo, setDateTo] = useState<Date | undefined>(undefined);
  const [sortBy, setSortBy] = useState<SortOption>('date_desc');
  const [displayCount, setDisplayCount] = useState(INITIAL_SHOW);
  const [loadingMore, setLoadingMore] = useState(false);

  // Dialog open state (managed here so parent can trigger open)
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editTxn, setEditTxn] = useState<Transaction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  // Bulk select state
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  // Undo timer ref (clear on unmount or new delete)
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filtered = useMemo(() => {
    let result = transactions.filter(t => {
      if (search && !t.merchant.toLowerCase().includes(search.toLowerCase()) && !t.description.toLowerCase().includes(search.toLowerCase())) return false;
      if (filterCat !== 'all' && t.category !== filterCat) return false;
      if (filterType !== 'all' && t.type !== filterType) return false;
      if (dateFrom) {
        const d = t.date.slice(0, 10);
        if (d < format(dateFrom, 'yyyy-MM-dd')) return false;
      }
      if (dateTo) {
        const d = t.date.slice(0, 10);
        if (d > format(dateTo, 'yyyy-MM-dd')) return false;
      }
      return true;
    });
    // Sort
    result = [...result].sort((a, b) => {
      switch (sortBy) {
        case 'date_desc': return b.date.localeCompare(a.date);
        case 'date_asc': return a.date.localeCompare(b.date);
        case 'amount_desc': return b.amount - a.amount;
        case 'amount_asc': return a.amount - b.amount;
        case 'category_asc': return (CATEGORY_LABELS[a.category] ?? '').localeCompare(CATEGORY_LABELS[b.category] ?? '');
        default: return 0;
      }
    });
    return result;
  }, [transactions, search, filterCat, filterType, dateFrom, dateTo, sortBy]);

  const activeFilterCount = useMemo(() => {
    let c = 0;
    if (filterCat !== 'all') c++;
    if (filterType !== 'all') c++;
    if (dateFrom) c++;
    if (dateTo) c++;
    if (search) c++;
    return c;
  }, [filterCat, filterType, dateFrom, dateTo, search]);

  const visibleTxns = useMemo(() => filtered.slice(0, displayCount), [displayCount, filtered]);
  const hasMore = filtered.length > displayCount;

  const openEdit = useCallback((t: Transaction) => {
    setEditTxn(t);
    setEditDialogOpen(true);
  }, []);

  const handleDelete = useCallback((id: string) => setDeleteTarget(id), []);

  const confirmDeleteTxn = useCallback(async () => {
    if (!deleteTarget) return;
    // Snapshot the transaction before deleting (for undo)
    const snapshot = transactions.find(t => t.id === deleteTarget);
    try {
      await deleteTxn(deleteTarget);
      setDeleteTarget(null);
      // Show undo toast with 5s buffer
      if (snapshot) {
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        const { dismiss } = toast({
          title: 'Transaction deleted',
          description: `${snapshot.merchant} — tap Undo to restore`,
          duration: 5000,
          action: (
            <ToastAction altText="Undo delete" onClick={async () => {
              if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
              try {
                await addTxn(snapshot);
                toast({ title: 'Transaction restored' });
              } catch {
                toast({ title: 'Undo failed', variant: 'destructive' });
              }
            }}>Undo</ToastAction>
          ),
        });
        undoTimerRef.current = setTimeout(() => { dismiss(); undoTimerRef.current = null; }, 5000);
      }
    } catch (e) {
      toast({ title: 'Failed to delete', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
      setDeleteTarget(null);
    }
  }, [deleteTarget, deleteTxn, addTxn, transactions, toast]);

  // Stable callbacks for memo'd header / filter bar
  const handleToggleBulk = useCallback(() => { setBulkMode(m => !m); setSelectedIds(new Set()); }, []);
  const handleOpenAdd = useCallback(() => setAddDialogOpen(true), []);
  const handleSortByChange = useCallback((v: SortOption) => setSortBy(v), []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Opens the bulk delete confirmation dialog
  const handleBulkDeleteClick = useCallback(() => {
    if (selectedIds.size === 0) return;
    setBulkDeleteConfirm(true);
  }, [selectedIds]);

  const confirmBulkDelete = useCallback(async () => {
    setBulkDeleteConfirm(false);
    if (selectedIds.size === 0) return;
    // Snapshot selected transactions for undo
    const snapshots = transactions.filter(t => selectedIds.has(t.id));
    const count = snapshots.length;
    setBulkDeleting(true);
    try {
      for (const id of selectedIds) {
        await deleteTxn(id);
      }
      setSelectedIds(new Set());
      setBulkMode(false);
      // Show undo toast with 5s buffer
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      const { dismiss } = toast({
        title: `Deleted ${count} transaction(s)`,
        description: 'Tap Undo to restore them',
        duration: 5000,
        action: (
          <ToastAction altText="Undo bulk delete" onClick={async () => {
            if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
            try {
              for (const s of snapshots) await addTxn(s);
              toast({ title: `${count} transaction(s) restored` });
            } catch {
              toast({ title: 'Undo failed', variant: 'destructive' });
            }
          }}>Undo</ToastAction>
        ),
      });
      undoTimerRef.current = setTimeout(() => { dismiss(); undoTimerRef.current = null; }, 5000);
    } catch (e) {
      toast({ title: 'Bulk delete failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBulkDeleting(false);
    }
  }, [selectedIds, transactions, deleteTxn, addTxn, toast]);

  if (!loaded) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-4 max-w-lg mx-auto space-y-4">
      <TxnHeader bulkMode={bulkMode} onToggleBulk={handleToggleBulk} onAdd={handleOpenAdd} />

      {/* Search (isolated memo) */}
      <TxnSearchBar search={search} onSearchChange={setSearch} />

      {/* Filters */}
      <TxnFilterBar
        filterCat={filterCat} onFilterCatChange={setFilterCat}
        filterType={filterType} onFilterTypeChange={setFilterType}
        dateFrom={dateFrom} onDateFromChange={setDateFrom}
        dateTo={dateTo} onDateToChange={setDateTo}
        sortBy={sortBy} onSortByChange={handleSortByChange}
      />

      {/* Filter count + bulk actions */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {visibleTxns.length} of {filtered.length}
          {activeFilterCount > 0 && ` (${activeFilterCount} filter${activeFilterCount > 1 ? 's' : ''})`}
          {filtered.length !== transactions.length && ` · ${transactions.length} total`}
        </span>
        {bulkMode && selectedIds.size > 0 && (
          <Button
            variant="destructive"
            size="sm"
            className="text-xs h-7 gap-1"
            disabled={bulkDeleting}
            onClick={handleBulkDeleteClick}
          >
            {bulkDeleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
            Delete {selectedIds.size}
          </Button>
        )}
      </div>

      {/* Recent Transactions Header */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Recent Transactions</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-0">
          {filtered.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">No transactions found</p>}
          {visibleTxns.map(t => (
            <TxnRow
              key={t.id}
              t={t}
              currency={currency}
              selected={selectedIds.has(t.id)}
              bulkMode={bulkMode}
              onEdit={openEdit}
              onDelete={handleDelete}
              onToggleSelect={toggleSelect}
            />
          ))}
          {hasMore && (
            <Button
              variant="ghost"
              className="w-full mt-3 text-xs text-muted-foreground"
              onClick={() => setDisplayCount(c => c + LOAD_BATCH)}
            >
              Show more ({filtered.length - displayCount} remaining of {filtered.length})
            </Button>
          )}
          {displayCount > INITIAL_SHOW && (
            <Button
              variant="ghost"
              className="w-full mt-3 text-xs text-muted-foreground"
              onClick={() => setDisplayCount(INITIAL_SHOW)}
            >
              Show less
            </Button>
          )}
          {hasMoreTxns && (
            <Button
              variant="outline"
              className="w-full mt-3 text-xs gap-2"
              disabled={loadingMore}
              onClick={async () => {
                setLoadingMore(true);
                try { await loadMoreTxns(); } finally { setLoadingMore(false); }
              }}
            >
              {loadingMore ? <><Loader2 className="h-3 w-3 animate-spin" /> Loading…</> : 'Load next 500 transactions'}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Add & Edit dialogs (isolated sub-components ⇒ form keystrokes don't re-render list) */}
      <AddTxnDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} addTxn={addTxn} currency={currency} />
      <EditTxnDialog txn={editTxn} open={editDialogOpen} onOpenChange={setEditDialogOpen} updateTxn={updateTxn} currency={currency} />

      {/* Single Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete transaction?</AlertDialogTitle>
            <AlertDialogDescription>
              The transaction will be removed. You'll have 5 seconds to undo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDeleteTxn}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation */}
      <AlertDialog open={bulkDeleteConfirm} onOpenChange={setBulkDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selectedIds.size} transaction(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              All selected transactions will be removed. You'll have 5 seconds to undo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmBulkDelete}
            >
              Delete {selectedIds.size}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
