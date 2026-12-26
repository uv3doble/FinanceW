import { TutorialCoach, TutorialTarget, useTutorial } from '../../state/TutorialProvider';
import { useLocale } from '../../state/LocaleProvider';
import { tutorialTab } from '../../domain/tutorial';
import { Tabs } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Text, useTheme } from '../../components/ui';
import { useFinance } from '../../state/FinanceProvider';
import { useReducedMotion } from '../../components/Motion';

const tabs: Record<string, { label: string; icon: string }> = {
  index: { label: 'Inicio', icon: 'grid-outline' }, activity: { label: 'Movimientos', icon: 'bar-chart-outline' },
  review: { label: 'Agenda', icon: 'time-outline' }, recurring: { label: 'Programados', icon: 'calendar-outline' }, categories: { label: 'Categorías', icon: 'shapes-outline' },
};
export default function Navigation() {
  const { t } = useLocale(); const tutorial = useTutorial();
  const { C, s } = useTheme();

  const { data } = useFinance(); const reduced = useReducedMotion(); const insets = useSafeAreaInsets();
  return <Tabs screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'fade' }} tabBar={({ state, navigateToTab }) => data.onboarded ? <View><TutorialCoach /><View style={[s.row, { backgroundColor: C.surface, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12), borderTopWidth: 1, borderColor: C.line }]}>{state.routes.map((route, index) => {
    const tab = tabs[route.name]; if (!tab) return null;
    const selected = state.index === index; const path = route.name === 'index' ? '/' : `/${route.name}`; const target = tutorialTab(path); const lit = tutorial.active && (selected || tutorial.targetId === target);
    return <TutorialTarget key={route.key} id={target} style={{ flex: 1 }}><Pressable accessibilityRole="tab" accessibilityLabel={t(tab.label)} disabled={!tutorial.canNavigate(path)} accessibilityState={{ selected, disabled: !tutorial.canNavigate(path) }} onPress={() => { if (tutorial.canNavigate(path)) navigateToTab(route.key); }} style={{ minHeight: 60, borderRadius: 16, marginHorizontal: 3, backgroundColor: lit ? '#FFFFFF' : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}><View style={{ backgroundColor: lit ? '#FFFFFF' : selected ? C.soft : 'transparent', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14 }}><Icon name={tab.icon} size={22} color={lit ? '#202632' : selected ? C.accent : C.muted} /></View><Text numberOfLines={1} adjustsFontSizeToFit style={{ color: lit ? '#202632' : selected ? C.accent : C.muted, fontSize: 11, fontWeight: selected ? '600' : '400', marginTop: 5, textAlign: 'center', width: '100%' }}>{t(tab.label)}</Text></Pressable></TutorialTarget>;
  })}</View></View> : null}>
    <Tabs.Screen name="index" /><Tabs.Screen name="activity" /><Tabs.Screen name="review" /><Tabs.Screen name="recurring" /><Tabs.Screen name="categories" />
  </Tabs>;
}
