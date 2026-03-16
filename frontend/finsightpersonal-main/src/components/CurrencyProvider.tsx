import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import { api } from '@/lib/api';

interface CurrencyContextValue {
  currency: string;
  setCurrency: (c: string) => void;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: '₹',
  setCurrency: () => {},
});

export const useCurrency = () => useContext(CurrencyContext);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<string>(() => {
    // Read from localStorage first for instant render (no flash)
    // Eventually overwritten by Dexie value in useEffect
    try {
      const raw = localStorage.getItem('finsight_settings');
      if (raw) return JSON.parse(raw).currency || '₹';
    } catch { /* ignore */ }
    return '₹';
  });

  // On mount, read from Dexie (source of truth)
  useEffect(() => {
    api.getSetting('currency').then(v => {
      if (v) setCurrencyState(v);
    }).catch(() => {});
  }, []);

  const setCurrency = useCallback((c: string) => {
    setCurrencyState(c);
    // Persist to Dexie (source of truth)
    api.setSetting('currency', c).catch(() => {});
    // Also keep localStorage in sync for instant read on next load
    try {
      const raw = localStorage.getItem('finsight_settings');
      const settings = raw ? JSON.parse(raw) : {};
      settings.currency = c;
      localStorage.setItem('finsight_settings', JSON.stringify(settings));
    } catch { /* ignore */ }
  }, []);

  const value = useMemo(() => ({ currency, setCurrency }), [currency, setCurrency]);

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}
