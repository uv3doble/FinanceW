import { useLocale } from '../state/LocaleProvider';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Appearance } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { DEFAULT_THEME_ID, getTheme, isThemeId, type AppTheme, type ThemeColors, type ThemeId } from '../components/theme';
import { createThemeStyles } from '../components/themeStyles';

const KEY = 'savia.appearance.v1';
type ThemeContext = { themeId: ThemeId; theme: AppTheme; C: ThemeColors; s: ReturnType<typeof createThemeStyles>; setTheme: (id: ThemeId) => boolean };
const Context = createContext<ThemeContext | null>(null);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const [themeId, setThemeId] = useState<ThemeId>(() => {
    try { const stored = Storage.getItemSync(KEY); return isThemeId(stored) ? stored : DEFAULT_THEME_ID; }
    catch { return DEFAULT_THEME_ID; }
  });
  const setTheme = useCallback((id: ThemeId) => {
    if (!isThemeId(id)) return false;
    try { Storage.setItemSync(KEY, id); setThemeId(id); return true; }
    catch { Alert.alert(t("No se guardó la apariencia"), t("Inténtalo de nuevo.")); return false; }
  }, [t]);
  const theme = getTheme(themeId);
  useEffect(() => { Appearance.setColorScheme(theme.appearance); }, [theme.appearance]);
  useEffect(() => () => Appearance.setColorScheme('auto'), []);
  const s = useMemo(() => createThemeStyles(theme.colors), [theme]);
  const value = useMemo(() => ({ themeId, theme, C: theme.colors, s, setTheme }), [setTheme, s, theme, themeId]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useTheme() { const value = useContext(Context); if (!value) throw new Error('ThemeProvider required'); return value; }
