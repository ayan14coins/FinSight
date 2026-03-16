import { useState, useRef, useEffect, useCallback, memo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useTheme } from '@/components/ThemeProvider';
import { resetDatabase } from '@/lib/db';
import { api } from '@/lib/api';
import { useCurrency } from '@/components/CurrencyProvider';
import { useFinanceMeta } from '@/hooks/useFinanceData';
import { CATEGORY_LABELS, Category, Transaction, TransactionType } from '@/types/finance';
import { Download, Upload, Moon, Sun, Smartphone, Info, Trash2, Loader2, FileDown, FileUp } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const VALID_TYPES = new Set(['debit', 'credit', 'transfer']);
const VALID_CATEGORIES = new Set(Object.keys(CATEGORY_LABELS));

// ── Isolated Clear Data Dialog (owns confirmText state → keystrokes stay local) ──
interface ClearDataDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  reload: () => Promise<void>;
}
const ClearDataDialog = memo(function ClearDataDialog({ open, onOpenChange, reload }: ClearDataDialogProps) {
  const { toast } = useToast();
  const [confirmText, setConfirmText] = useState('');

  const handleOpenChange = useCallback((v: boolean) => {
    onOpenChange(v);
    if (!v) setConfirmText('');
  }, [onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clear All Data</DialogTitle>
          <DialogDescription>
            This action cannot be undone. All transactions, budgets, and accounts will be permanently deleted.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          <p className="text-sm text-muted-foreground">
            Type <span className="font-mono font-semibold text-foreground">DELETE</span> to confirm:
          </p>
          <Input
            value={confirmText}
            onChange={e => setConfirmText(e.target.value)}
            placeholder="DELETE"
          />
          <Button
            variant="destructive"
            className="w-full"
            disabled={confirmText !== 'DELETE'}
            onClick={async () => {
              await resetDatabase();
              await reload();
              handleOpenChange(false);
              toast({ title: 'All data cleared', description: 'Your database has been reset.' });
            }}
          >
            Permanently Delete Everything
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const { setCurrency, currency: currentCurrency } = useCurrency();
  const { reload } = useFinanceMeta();
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [importing, setImporting] = useState(false);
  const [jsonExporting, setJsonExporting] = useState(false);
  const [jsonImporting, setJsonImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);

  // Load settings from Dexie on mount
  useEffect(() => {
    api.getSetting('smsParsingEnabled').then(v => {
      if (v !== null) setSmsEnabled(v === 'true');
    }).catch(() => {});
  }, []);

  const handleCurrencyChange = useCallback((v: string) => {
    setCurrency(v);
  }, [setCurrency]);

  const handleSmsToggle = useCallback((v: boolean) => {
    setSmsEnabled(v);
    api.setSetting('smsParsingEnabled', String(v)).catch(() => {});
  }, []);

  const handleExportCSV = useCallback(async () => {
    try {
      const txns = await api.listTransactions(50000);
      if (txns.length === 0) {
        toast({ title: 'No data', description: 'No transactions to export.' });
        return;
      }
      const headers = 'Date,Type,Category,Merchant,Amount,Description,Source\n';
      const rows = txns.map(t =>
        `${t.date},${t.type},${t.category},"${t.merchant}",${t.amount},"${t.description}",${t.source}`
      ).join('\n');
      const blob = new Blob([headers + rows], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `finsight_export_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Exported!', description: `${txns.length} transactions downloaded as CSV.` });
    } catch {
      toast({ title: 'Export failed', description: 'Could not read transactions from local database.', variant: 'destructive' });
    }
  }, [toast]);

  const handleImportCSV = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const lines = text.split('\n').filter(l => l.trim());
      if (lines.length < 2) throw new Error('CSV has no data rows');

      // Parse header to find column indices
      const header = lines[0].split(',').map(h => h.trim().toLowerCase());
      const col = (name: string) => header.indexOf(name);
      const iDate = col('date'), iType = col('type'), iCategory = col('category');
      const iMerchant = col('merchant'), iAmount = col('amount'), iDesc = col('description');
      const iSource = col('source');

      if (iDate < 0 || iAmount < 0) throw new Error('CSV must have at least "Date" and "Amount" columns');

      let imported = 0;
      for (let i = 1; i < lines.length; i++) {
        // Simple CSV parse — handles quoted fields
        const fields = lines[i].match(/(".*?"|[^,]+)/g)?.map(f => f.replace(/^"|"$/g, '').trim()) ?? [];
        if (fields.length === 0) continue;

        const date = fields[iDate] || '';
        const amount = parseFloat(fields[iAmount] || '0');
        if (!date || isNaN(amount) || amount <= 0) continue;

        const type = (iType >= 0 && VALID_TYPES.has(fields[iType]) ? fields[iType] : 'debit') as TransactionType;
        const category = (iCategory >= 0 && VALID_CATEGORIES.has(fields[iCategory]) ? fields[iCategory] : 'other') as Category;
        const merchant = iMerchant >= 0 ? fields[iMerchant] || 'Unknown' : 'Unknown';
        const description = iDesc >= 0 ? fields[iDesc] || '' : '';
        const source = iSource >= 0 && fields[iSource] === 'sms' ? 'sms' as const : 'manual' as const;

        const txn: Transaction = {
          id: `import_${Date.now()}_${i}`,
          amount, type, category, merchant, description, date,
          source,
          enrichmentStatus: 'skipped',
        };
        await api.addTransaction({
          amount: txn.amount, type: txn.type, category: txn.category,
          description: txn.description, merchant: txn.merchant, date: txn.date,
          source: txn.source,
        });
        imported++;
      }

      await reload();
      toast({ title: 'Import complete', description: `${imported} transaction(s) imported.` });
    } catch (err) {
      toast({ title: 'Import failed', description: err instanceof Error ? err.message : 'Could not parse CSV.', variant: 'destructive' });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [toast, reload]);

  /* ── JSON Full Backup Export ─────────────────────────────────────────── */
  const handleExportJSON = useCallback(async () => {
    setJsonExporting(true);
    try {
      const [transactions, budgets, accounts, snapshots] = await Promise.all([
        api.listTransactions(50000),
        api.listBudgets(),
        api.listAccounts(),
        api.listNetWorthSnapshots(50000),
      ]);
      const backup = {
        version: 1,
        exportedAt: new Date().toISOString(),
        transactions,
        budgets,
        accounts,
        netWorthSnapshots: snapshots,
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finsight_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Backup exported!', description: `${transactions.length} transactions, ${budgets.length} budgets, ${accounts.length} accounts saved.` });
    } catch {
      toast({ title: 'Export failed', description: 'Could not export backup.', variant: 'destructive' });
    } finally {
      setJsonExporting(false);
    }
  }, [toast]);

  /* ── JSON Full Backup Import ─────────────────────────────────────────── */
  const handleImportJSON = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setJsonImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object') throw new Error('Invalid JSON file');

      // Clear existing data first
      await resetDatabase();

      let txnCount = 0, budgetCount = 0, acctCount = 0, snapCount = 0;

      // Import transactions
      if (Array.isArray(data.transactions)) {
        for (const t of data.transactions) {
          if (!t.date || !t.amount) continue;
          await api.addTransaction({
            amount: t.amount,
            type: t.type || 'debit',
            category: t.category || 'other',
            description: t.description || '',
            merchant: t.merchant || 'Unknown',
            date: t.date,
            source: t.source || 'manual',
          });
          txnCount++;
        }
      }

      // Import budgets
      if (Array.isArray(data.budgets)) {
        for (const b of data.budgets) {
          if (!b.category || !b.month || !b.limit) continue;
          await api.upsertBudget({ category: b.category, limit: b.limit, month: b.month });
          budgetCount++;
        }
      }

      // Import accounts
      if (Array.isArray(data.accounts)) {
        for (const a of data.accounts) {
          if (!a.name) continue;
          await api.addAccount({
            name: a.name,
            type: a.type || 'asset',
            balance: a.balance ?? 0,
            accountCategory: a.accountCategory || 'other',
            currency: a.currency || '₹',
          });
          acctCount++;
        }
      }

      // Import net worth snapshots
      if (Array.isArray(data.netWorthSnapshots)) {
        for (const s of data.netWorthSnapshots) {
          if (!s.date) continue;
          await api.saveNetWorthSnapshot({
            date: s.date,
            totalAssets: s.totalAssets ?? 0,
            totalLiabilities: s.totalLiabilities ?? 0,
            runningBalance: s.runningBalance ?? 0,
            netWorth: s.netWorth ?? 0,
          });
          snapCount++;
        }
      }

      await reload();
      toast({
        title: 'Backup restored!',
        description: `Imported ${txnCount} transactions, ${budgetCount} budgets, ${acctCount} accounts, ${snapCount} snapshots.`,
      });
    } catch (err) {
      toast({ title: 'Import failed', description: err instanceof Error ? err.message : 'Could not parse JSON.', variant: 'destructive' });
    } finally {
      setJsonImporting(false);
      if (jsonFileInputRef.current) jsonFileInputRef.current.value = '';
    }
  }, [toast, reload]);

  return (
    <div className="px-4 pt-4 pb-4 max-w-lg mx-auto space-y-4">
      <h1 className="text-xl font-bold">Settings</h1>

      {/* Theme */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              <div>
                <p className="text-sm font-medium">Dark Mode</p>
                <p className="text-xs text-muted-foreground">Toggle between light and dark theme</p>
              </div>
            </div>
            <Switch
              checked={theme === 'dark'}
              onCheckedChange={checked => setTheme(checked ? 'dark' : 'light')}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Currency</p>
              <p className="text-xs text-muted-foreground">Display currency symbol</p>
            </div>
            <Select value={currentCurrency} onValueChange={handleCurrencyChange}>
              <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="₹">₹ INR</SelectItem>
                <SelectItem value="$">$ USD</SelectItem>
                <SelectItem value="€">€ EUR</SelectItem>
                <SelectItem value="£">£ GBP</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* SMS Settings */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Smartphone className="h-4 w-4" /> SMS Parsing
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Auto-parse SMS</p>
              <p className="text-xs text-muted-foreground">Automatically read bank SMS messages</p>
            </div>
            <Switch
              checked={smsEnabled}
              onCheckedChange={handleSmsToggle}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            SMS parsing requires native Android permissions. Build with Capacitor to enable this feature.
          </p>
        </CardContent>
      </Card>

      {/* Import / Export */}
      <Card>
        <CardContent className="p-4 space-y-2">
          <Button variant="outline" className="w-full gap-2" onClick={handleExportCSV}>
            <Download className="h-4 w-4" /> Export Transactions (CSV)
          </Button>
          <input
            type="file"
            accept=".csv"
            ref={fileInputRef}
            className="hidden"
            onChange={handleImportCSV}
          />
          <Button
            variant="outline"
            className="w-full gap-2"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
          >
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {importing ? 'Importing…' : 'Import Transactions (CSV)'}
          </Button>
          <p className="text-xs text-muted-foreground text-center">
            CSV must have columns: date, amount, type, category, description (optional)
          </p>
        </CardContent>
      </Card>

      {/* JSON Full Backup */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Full Backup (JSON)</CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-2">
          <Button
            variant="outline"
            className="w-full gap-2"
            disabled={jsonExporting}
            onClick={handleExportJSON}
          >
            {jsonExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            {jsonExporting ? 'Exporting…' : 'Export Full Backup'}
          </Button>
          <input
            type="file"
            accept=".json"
            ref={jsonFileInputRef}
            className="hidden"
            onChange={handleImportJSON}
          />
          <Button
            variant="outline"
            className="w-full gap-2"
            disabled={jsonImporting}
            onClick={() => jsonFileInputRef.current?.click()}
          >
            {jsonImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
            {jsonImporting ? 'Restoring…' : 'Restore from Backup'}
          </Button>
          <p className="text-xs text-muted-foreground text-center">
            Exports all transactions, budgets, accounts & snapshots. Restore replaces all existing data.
          </p>
        </CardContent>
      </Card>

      {/* Clear All Data */}
      <Card>
        <CardContent className="p-4">
          <Button variant="destructive" className="w-full gap-2" onClick={() => setClearDialogOpen(true)}>
            <Trash2 className="h-4 w-4" /> Clear All Data
          </Button>
          <p className="text-xs text-muted-foreground mt-2 text-center">
            Permanently deletes all transactions, budgets, and accounts.
          </p>
        </CardContent>
      </Card>

      <ClearDataDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen} reload={reload} />

      {/* About */}
      <Card>
        <CardContent className="p-4 flex items-start gap-3">
          <Info className="h-4 w-4 mt-0.5 text-muted-foreground" />
          <div>
            <p className="text-sm font-medium">FinSight v1.0</p>
            <p className="text-xs text-muted-foreground mt-1">
              A personal finance tracking app with SMS parsing, budget management, and predictive analysis.
              Built for Android with Capacitor.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
