import { useLocale } from '../state/LocaleProvider';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Storage from 'expo-sqlite/kv-store';
import { Alert, AppState, Text, View } from 'react-native';
import { applyLedger, emptyLedger, migrateLedger, reconcile, type Ledger, type LedgerAction } from '../domain/ledger';
import { validateBackupLedger } from '../domain/backup';
import type { Finance } from '../domain/finance';

const PREVIEW_SCOPE = __DEV__ ? process.env.EXPO_PUBLIC_SAVIA_STORAGE_SCOPE : undefined;
export const FINANCE_STORAGE_KEY = PREVIEW_SCOPE ? `savia.finance.v2.${PREVIEW_SCOPE}` : 'savia.finance.v2';
const KEY = FINANCE_STORAGE_KEY;
export type GoalComposerMode = 'goal' | `edit-goal:${string}` | `goal-deposit:${string}` | `goal-withdraw:${string}`;
export type Composer = GoalComposerMode | 'assistant' | 'transaction' | 'income' | 'rule' | 'rule-income' | 'category' | 'category-income' | 'settings' | `resolve:${string}` | `edit-entry:${string}` | `edit-rule:${string}` | `edit-category:${string}`;
const Context = createContext<{ data: Ledger; dispatch: (action: LedgerAction) => boolean; commitChanges: (base: Ledger, changes: LedgerAction[]) => boolean; restore: (ledger: Ledger) => boolean; open: (mode: Composer) => void; close: () => void; mode: Composer | null } | null>(null);
export function FinanceProvider({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const [loaded] = useState(() => {
    try {
      const raw = Storage.getItemSync(KEY);
      const legacy = raw || PREVIEW_SCOPE ? null : Storage.getItemSync('savia.finance.v1');
      const data = raw ? JSON.parse(raw) as Ledger : legacy ? migrateLedger(JSON.parse(legacy) as Finance) : emptyLedger();
      if (data.version !== 2 || !Array.isArray(data.transactions) || !Array.isArray(data.rules) || !Array.isArray(data.goals) || !Number.isSafeInteger(data.initial)) throw new Error('Datos no compatibles.');
      const current = reconcile(data);
      if (!raw || current !== data) Storage.setItemSync(KEY, JSON.stringify(current));
      return { data: current, error: null };
    } catch { return { data: null, error: t("No se pudieron abrir tus datos locales. No se ha sobrescrito la información.") }; }
  });
  const [data, setData] = useState(loaded.data);
  const current = useRef(data);
  const [mode, setMode] = useState<Composer | null>(null);
  const dispatch = useCallback((action: LedgerAction) => {
    try {
      const next = applyLedger(current.current!, action);
      Storage.setItemSync(KEY, JSON.stringify(next)); current.current = next; setData(next); return true;
    } catch (error) { Alert.alert(t("No se guardó el cambio"), error instanceof Error ? t(error.message) : t("Inténtalo de nuevo.")); return false; }
  }, [t]);
  const commitChanges = useCallback((base: Ledger, changes: LedgerAction[]) => {
    try {
      if (base !== current.current || !changes.length) throw new Error('Los datos cambiaron. Solicita otra propuesta.');
      const next = changes.reduce((ledger, change) => applyLedger(ledger, change), base);
      validateBackupLedger(next);
      Storage.setItemSync(KEY, JSON.stringify(next));
      current.current = next;
      setData(next);
      return true;
    } catch (error) {
      Alert.alert(t('No se guardó el cambio'), t(error instanceof Error ? error.message : 'Inténtalo de nuevo.'));
      return false;
    }
  }, [t]);
  const restore = useCallback((ledger: Ledger) => {
    try {
      const next = validateBackupLedger(reconcile(validateBackupLedger(ledger), undefined, 100000));
      Storage.setItemSync(KEY, JSON.stringify(next)); current.current = next; setData(next); return true;
    } catch (error) { Alert.alert(t('No se restauró la copia'), t(error instanceof Error ? error.message : 'Inténtalo de nuevo.')); return false; }
  }, [t]);
  const close = useCallback(() => setMode(null), []);
  useEffect(() => {
    function refresh() {
      if (!current.current || AppState.currentState !== 'active') return;
      try {
        const next = reconcile(current.current);
        if (next !== current.current) { Storage.setItemSync(KEY, JSON.stringify(next)); current.current = next; setData(next); }
      } catch { Alert.alert(t("No se actualizaron los gastos"), t("No se pudo guardar la actualización local. Inténtalo de nuevo al abrir la app.")); }
    }
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    const timer = setInterval(refresh, 60000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [t]);
  if (!data) return <View style={{ flex: 1, padding: 32, justifyContent: 'center' }}><Text>{loaded.error}</Text></View>;
  return <Context.Provider value={{ data, dispatch, commitChanges, restore, mode, open: setMode, close }}>{children}</Context.Provider>;
}
export function useFinance() { const value = useContext(Context); if (!value) throw new Error('FinanceProvider required'); return value; }
