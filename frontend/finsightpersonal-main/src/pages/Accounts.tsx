import { useState, useEffect, useMemo, useCallback, memo, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAccounts, useFinanceMeta } from '@/hooks/useFinanceData';
import { useCurrency } from '@/components/CurrencyProvider';
import { Account, AccountType, AccountCategory } from '@/types/finance';
import {
  Plus, Pencil, Trash2, Loader2, Wallet, TrendingUp, TrendingDown,
  Banknote, PiggyBank, LineChart, Home, Car, Landmark, CreditCard, Lock, Unlock, ShieldAlert, type LucideIcon,
} from 'lucide-react';
import { cn, formatAmount } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';

const ACCOUNT_CATEGORY_ICONS: Record<AccountCategory, LucideIcon> = {
  cash: Banknote,
  savings: PiggyBank,
  investment: LineChart,
  property: Home,
  vehicle: Car,
  loan: Landmark,
  credit_card: CreditCard,
  other: Wallet,
};

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  asset: 'Asset',
  liability: 'Liability',
};

const ACCOUNT_CATEGORY_LABELS: Record<AccountCategory, string> = {
  cash: 'Cash',
  savings: 'Savings',
  investment: 'Investment',
  property: 'Property',
  vehicle: 'Vehicle',
  loan: 'Loan',
  credit_card: 'Credit Card',
  other: 'Other',
};

const ASSET_CATEGORIES: AccountCategory[] = ['cash', 'savings', 'investment', 'property', 'vehicle', 'other'];
const LIABILITY_CATEGORIES: AccountCategory[] = ['loan', 'credit_card', 'other'];

function genId() {
  return `acc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ── Memoized account card (prevents re-render when sibling updates) ──
interface AccountCardProps {
  account: Account;
  currency: string;
  onEdit: (a: Account) => void;
  onDelete: (a: { id: string; name: string }) => void;
}
const AccountCard = memo(function AccountCard({ account: a, currency, onEdit, onDelete }: AccountCardProps) {
  const Icon = ACCOUNT_CATEGORY_ICONS[a.accountCategory] ?? Wallet;
  return (
    <Card>
      <CardContent className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className={cn(
            'h-9 w-9 rounded-full flex items-center justify-center text-white shrink-0',
            a.type === 'asset' ? 'bg-income' : 'bg-expense',
          )}>
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-sm truncate">{a.name}</p>
            <p className="text-xs text-muted-foreground">{ACCOUNT_CATEGORY_LABELS[a.accountCategory]}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={cn('font-semibold text-sm', a.type === 'asset' ? 'text-income' : 'text-expense')}>
            {formatAmount(a.balance, a.currency || currency)}
          </span>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onEdit(a)} aria-label={`Edit ${a.name}`}>
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onDelete({ id: a.id, name: a.name })} aria-label={`Delete ${a.name}`}>
            <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
});

// ── Isolated Add-Account dialog ──────────────────────────────────────
interface AddAccDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  addAcc: (a: Account) => Promise<void>;
  currency: string;
}
const AddAccDialog = memo(function AddAccDialog({ open, onOpenChange, addAcc, currency }: AddAccDialogProps) {
  const { toast } = useToast();
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<AccountType>('asset');
  const [formCategory, setFormCategory] = useState<AccountCategory>('savings');
  const [formBalance, setFormBalance] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const categoryChoices = formType === 'asset' ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;

  const handleAdd = useCallback(async () => {
    const bal = parseFloat(formBalance);
    if (!formName.trim()) { toast({ title: 'Name required', variant: 'destructive' }); return; }
    if (!formBalance || isNaN(bal)) { toast({ title: 'Invalid balance', variant: 'destructive' }); return; }
    setSubmitting(true);
    try {
      await addAcc({ id: genId(), name: formName.trim(), type: formType, accountCategory: formCategory, balance: bal, currency, lastUpdated: new Date().toISOString() });
      onOpenChange(false);
      setFormName(''); setFormType('asset'); setFormCategory('savings'); setFormBalance('');
      toast({ title: 'Account added' });
    } catch (e) {
      toast({ title: 'Failed to add', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  }, [formName, formType, formCategory, formBalance, currency, addAcc, onOpenChange, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAdd(); }
  }, [handleAdd]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Account</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2" onKeyDown={handleKeyDown}>
          <div>
            <Label className="text-xs">Account Name</Label>
            <Input value={formName} onChange={e => setFormName(e.target.value)} placeholder="e.g. HDFC Savings" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Type</Label>
              <Select value={formType} onValueChange={v => { setFormType(v as AccountType); setFormCategory(v === 'asset' ? 'savings' : 'loan'); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Category</Label>
              <Select value={formCategory} onValueChange={v => setFormCategory(v as AccountCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {categoryChoices.map(c => (
                    <SelectItem key={c} value={c}>{ACCOUNT_CATEGORY_LABELS[c]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-xs">Balance ({currency})</Label>
            <Input type="number" value={formBalance} onChange={e => setFormBalance(e.target.value)} placeholder="0" />
          </div>
          <Button onClick={handleAdd} disabled={submitting} className="w-full">
            {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Adding…</> : 'Add Account'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});

// ── Isolated Edit-Account dialog ─────────────────────────────────────
interface EditAccDialogProps {
  account: Account | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  updateAcc: (a: Account) => Promise<void>;
  currency: string;
}
const EditAccDialog = memo(function EditAccDialog({ account, open, onOpenChange, updateAcc, currency }: EditAccDialogProps) {
  const { toast } = useToast();
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<AccountType>('asset');
  const [editCategory, setEditCategory] = useState<AccountCategory>('savings');
  const [editBalance, setEditBalance] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const editCategoryChoices = editType === 'asset' ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;

  // Sync on new account selection
  const lastId = useMemo(() => account?.id, [account]);
  useMemo(() => {
    if (!account) return;
    setEditName(account.name);
    setEditType(account.type);
    setEditCategory(account.accountCategory);
    setEditBalance(String(account.balance));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  const handleEdit = useCallback(async () => {
    if (!account) return;
    const bal = parseFloat(editBalance);
    if (!editName.trim()) { toast({ title: 'Name required', variant: 'destructive' }); return; }
    if (!editBalance || isNaN(bal)) { toast({ title: 'Invalid balance', variant: 'destructive' }); return; }
    setSubmitting(true);
    try {
      await updateAcc({ ...account, name: editName.trim(), type: editType, accountCategory: editCategory, balance: bal, currency, lastUpdated: new Date().toISOString() });
      onOpenChange(false);
      toast({ title: 'Account updated' });
    } catch (e) {
      toast({ title: 'Failed to update', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  }, [account, editName, editType, editCategory, editBalance, currency, updateAcc, onOpenChange, toast]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEdit(); }
  }, [handleEdit]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit Account</DialogTitle></DialogHeader>
        <div className="space-y-3 pt-2" onKeyDown={handleKeyDown}>
          <div>
            <Label className="text-xs">Account Name</Label>
            <Input value={editName} onChange={e => setEditName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Type</Label>
              <Select value={editType} onValueChange={v => { setEditType(v as AccountType); setEditCategory(v === 'asset' ? 'savings' : 'loan'); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Category</Label>
              <Select value={editCategory} onValueChange={v => setEditCategory(v as AccountCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {editCategoryChoices.map(c => (
                    <SelectItem key={c} value={c}>{ACCOUNT_CATEGORY_LABELS[c]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-xs">Balance ({currency})</Label>
            <Input type="number" value={editBalance} onChange={e => setEditBalance(e.target.value)} />
          </div>
          <Button onClick={handleEdit} disabled={submitting} className="w-full">
            {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Saving…</> : 'Save Changes'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});

// ── Main Accounts page ──────────────────────────────────────────────────

const LOCK_KEY = 'accountsLocked';

export default function AccountsPage() {
  const { accounts, addAcc, updateAcc, deleteAcc } = useAccounts();
  const { loaded } = useFinanceMeta();
  const { currency } = useCurrency();
  const { toast } = useToast();

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editAccount, setEditAccount] = useState<Account | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  // ── Lock state ────────────────────────────────────────────────────────
  const [locked, setLocked] = useState(false);
  const [lockLoaded, setLockLoaded] = useState(false);
  // Pending action awaiting guard confirmation
  const [guardAction, setGuardAction] = useState<(() => void) | null>(null);

  // Keep a ref so `guarded` callback is stable (doesn't depend on `locked`)
  const lockedRef = useRef(locked);
  useEffect(() => { lockedRef.current = locked; }, [locked]);

  useEffect(() => {
    api.getSetting(LOCK_KEY).then(v => {
      setLocked(v === 'true');
      setLockLoaded(true);
    });
  }, []);

  const handleLock = useCallback(async () => {
    await api.setSetting(LOCK_KEY, 'true');
    setLocked(true);
    toast({ title: 'Accounts locked', description: 'Changes now require confirmation.' });
  }, [toast]);

  const handleUnlock = useCallback(async () => {
    await api.setSetting(LOCK_KEY, 'false');
    setLocked(false);
    toast({ title: 'Accounts unlocked' });
  }, [toast]);

  /** Wrap an action through the guard dialog when locked */
  const guarded = useCallback((action: () => void) => {
    if (lockedRef.current) {
      setGuardAction(() => action);   // store the callback
    } else {
      action();
    }
  }, []);

  const confirmGuard = useCallback(() => {
    guardAction?.();
    setGuardAction(null);
  }, [guardAction]);

  // Memoized derived data
  const totalAssets = useMemo(() =>
    accounts.filter(a => a.type === 'asset').reduce((s, a) => s + a.balance, 0),
    [accounts]
  );
  const totalLiabilities = useMemo(() =>
    accounts.filter(a => a.type === 'liability').reduce((s, a) => s + a.balance, 0),
    [accounts]
  );
  const netWorth = totalAssets - totalLiabilities;

  const assetAccounts = useMemo(() => accounts.filter(a => a.type === 'asset'), [accounts]);
  const liabilityAccounts = useMemo(() => accounts.filter(a => a.type === 'liability'), [accounts]);

  const openEdit = useCallback((a: Account) => {
    guarded(() => {
      setEditAccount(a);
      setEditDialogOpen(true);
    });
  }, [guarded]);

  const handleDeleteTarget = useCallback((t: { id: string; name: string }) => {
    guarded(() => setDeleteTarget(t));
  }, [guarded]);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await deleteAcc(deleteTarget.id);
      toast({ title: `${deleteTarget.name} removed` });
    } catch (e) {
      toast({ title: 'Failed to delete', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setDeleteTarget(null);
    }
  }, [deleteTarget, deleteAcc, toast]);

  if (!loaded || !lockLoaded) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="px-4 pt-4 pb-4 max-w-lg mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Accounts</h1>
        <div className="flex items-center gap-2">
          {accounts.length > 0 && (
            locked ? (
              <Button size="sm" variant="outline" className="gap-1 text-yellow-600 border-yellow-400" onClick={handleUnlock}>
                <Lock className="h-3.5 w-3.5" /> Locked
              </Button>
            ) : (
              <Button size="sm" variant="outline" className="gap-1" onClick={handleLock}>
                <Unlock className="h-3.5 w-3.5" /> Lock
              </Button>
            )
          )}
          <Button size="sm" className="gap-1" onClick={() => guarded(() => setAddDialogOpen(true))}>
            <Plus className="h-4 w-4" /> Add
          </Button>
        </div>
      </div>

      {/* Lock status banner */}
      {locked && (
        <div className="flex items-center gap-2 rounded-md border border-yellow-300 bg-yellow-50 dark:bg-yellow-950/30 dark:border-yellow-800 px-3 py-2 text-xs text-yellow-700 dark:text-yellow-400">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          Accounts are locked. Edits require confirmation.
        </div>
      )}

      {/* Net Worth Summary */}
      <div className="grid grid-cols-3 gap-2">
        <Card>
          <CardContent className="p-3 text-center">
            <TrendingUp className="h-4 w-4 mx-auto text-income mb-1" />
            <p className="text-xs text-muted-foreground">Assets</p>
            <p className="font-semibold text-sm text-income">{formatAmount(totalAssets, currency)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <TrendingDown className="h-4 w-4 mx-auto text-expense mb-1" />
            <p className="text-xs text-muted-foreground">Liabilities</p>
            <p className="font-semibold text-sm text-expense">{formatAmount(totalLiabilities, currency)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 text-center">
            <Wallet className="h-4 w-4 mx-auto text-primary mb-1" />
            <p className="text-xs text-muted-foreground">Net Worth</p>
            <p className={cn('font-semibold text-sm', netWorth >= 0 ? 'text-income' : 'text-expense')}>
              {formatAmount(netWorth, currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Assets */}
      {assetAccounts.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Assets</h2>
          {assetAccounts.map(a => (
            <AccountCard key={a.id} account={a} currency={currency} onEdit={openEdit} onDelete={handleDeleteTarget} />
          ))}
        </div>
      )}

      {/* Liabilities */}
      {liabilityAccounts.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Liabilities</h2>
          {liabilityAccounts.map(a => (
            <AccountCard key={a.id} account={a} currency={currency} onEdit={openEdit} onDelete={handleDeleteTarget} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {accounts.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            No accounts yet. Tap "Add" to track your assets and liabilities.
          </CardContent>
        </Card>
      )}

      {/* Dialogs (isolated ⇒ form keystrokes don't re-render list) */}
      <AddAccDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} addAcc={addAcc} currency={currency} />
      <EditAccDialog account={editAccount} open={editDialogOpen} onOpenChange={setEditDialogOpen} updateAcc={updateAcc} currency={currency} />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The account will be permanently removed.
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

      {/* Guard dialog — shown when locked accounts are being modified */}
      <AlertDialog open={!!guardAction} onOpenChange={open => { if (!open) setGuardAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-yellow-500" /> Accounts Locked
            </AlertDialogTitle>
            <AlertDialogDescription>
              Your accounts are locked to prevent accidental changes. Are you sure you want to proceed?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmGuard}>
              Yes, Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
