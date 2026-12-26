import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Platform, View, Text as NativeText } from 'react-native';
import { Composer } from '../components/Composer';
import { MotionProvider } from '../components/Motion';
import { FinanceProvider, useFinance } from '../state/FinanceProvider';
import { ThemeProvider, useTheme } from '../state/ThemeProvider';
import { LocaleProvider, useLocale } from '../state/LocaleProvider';
import { CryptoEngine } from '../components/CryptoEngine';
import { AppLockProvider } from '../state/AppLockProvider';
import { TutorialProvider } from '../state/TutorialProvider';

export const unstable_settings = { initialRouteName: '(main)' };
export default function Layout() { return <LocaleProvider><ThemeProvider><AppLayout /></ThemeProvider></LocaleProvider>; }
function AppLayout() {
  const { C, theme } = useTheme();
  const { t } = useLocale();
  const [ready, error] = useFonts({ FinanceWOutfit: require('../../assets/fonts/Outfit.ttf') });
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>{error ? <NativeText style={{ color: C.ink }}>{t('No se pudo cargar la tipografía. Vuelve a abrir la app.')}</NativeText> : <View style={{ width: 90, height: 8, borderRadius: 4, backgroundColor: C.soft }} />}</View>;
  return <MotionProvider><CryptoEngine /><AppLockProvider><FinanceProvider><TutorialProvider><StatusBar style={theme.appearance === 'dark' ? 'light' : 'dark'} /><AppScreens /></TutorialProvider></FinanceProvider></AppLockProvider></MotionProvider>;
}

function AppScreens() {
  const { C } = useTheme();
  const { mode } = useFinance();
  const covered = Platform.OS === 'android' && !!mode;
  return <>
    <View style={{ flex: 1 }} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'} pointerEvents={covered ? 'none' : 'auto'}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(main)" /><Stack.Screen name="goals" /><Stack.Screen name="goal/[id]" />
      </Stack>
    </View>
    <Composer />
  </>;
}
