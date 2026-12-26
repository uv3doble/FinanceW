import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { categoryLabel, isLanguage, languages, translate, type Language } from '../i18n/locale';
import type { Category } from '../domain/ledger';

const KEY = 'savia.language.v1';
type LocaleContext = { language: Language; locale: string; setLanguage: (language: Language) => boolean; t: (source: string, values?: Record<string, string | number>) => string; categoryName: (category: Category) => string };
const Context = createContext<LocaleContext | null>(null);
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, updateLanguage] = useState<Language>(() => {
    try { const stored = Storage.getItemSync(KEY); return isLanguage(stored) ? stored : 'es'; } catch { return 'es'; }
  });
  const t = useCallback((source: string, values?: Record<string, string | number>) => translate(language, source, values), [language]);
  const setLanguage = useCallback((next: Language) => {
    if (!isLanguage(next)) return false;
    try { Storage.setItemSync(KEY, next); updateLanguage(next); return true; }
    catch { Alert.alert(t('No se guardó el idioma'), t('Inténtalo de nuevo.')); return false; }
  }, [t]);
  const categoryName = useCallback((category: Category) => categoryLabel(category, language), [language]);
  const value = useMemo(() => ({ language, locale: languages.find(item => item.id === language)!.locale, t, setLanguage, categoryName }), [language, t, setLanguage, categoryName]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useLocale() { const value = useContext(Context); if (!value) throw new Error('LocaleProvider required'); return value; }
