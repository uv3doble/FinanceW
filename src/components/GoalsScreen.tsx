import { FlatList, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { money } from '../domain/finance';
import { goalProgress, goalSummary } from '../domain/goals';
import type { Goal } from '../domain/ledger';
import { useFinance } from '../state/FinanceProvider';
import { useLocale } from '../state/LocaleProvider';
import { useTutorial } from '../state/TutorialProvider';
import { GrowingBar } from './Motion';
import { Welcome } from './Welcome';
import { Button, Card, Icon, IconButton, Text, useTheme } from './ui';

export function GoalsScreen() {
  const { data, open } = useFinance(); const { C, s } = useTheme(); const { t } = useLocale(); const tour = useTutorial(); const insets = useSafeAreaInsets();
  const summary = goalSummary(data); const goals = [...data.goals].reverse().sort((a, b) => Number(goalProgress(a).completed) - Number(goalProgress(b).completed));
  if (!data.onboarded) return <Welcome />;
  function back() { if (router.canGoBack()) router.back(); else router.replace('/'); }
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <View style={[s.between, { paddingHorizontal: 18, paddingTop: insets.top + 12, paddingBottom: 18 }]}><View style={[s.row, { gap: 6 }]}><IconButton name="arrow-back-outline" label={t('Volver a Inicio')} disabled={tour.active} onPress={back} /><Text style={[s.title, { fontSize: 29 }]}>{t('Metas')}</Text></View>{!!goals.length && <IconButton name="add-outline" label={t('Nueva meta')} disabled={tour.active} onPress={() => open('goal')} />}</View>
    <FlatList style={{ flex: 1 }} data={goals} keyExtractor={goal => goal.id} scrollEnabled={!tour.active} contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 28, flexGrow: 1 }} showsVerticalScrollIndicator={false}
      ListHeaderComponent={goals.length ? <>
        <Card style={{ backgroundColor: C.soft, marginBottom: 20 }}><Text style={[s.muted, { fontSize: 12 }]}>{t('Apartado en metas')}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 34, fontWeight: '600', marginTop: 10 }}>{money(summary.saved, data.currency)}</Text><View style={[s.between, { borderTopWidth: 1, borderColor: C.line, marginTop: 18, paddingTop: 15, gap: 10 }]}><Text style={[s.muted, { flex: 1, fontSize: 12 }]}>{t('Disponible para apartar')}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 16, fontWeight: '500', flexShrink: 1 }}>{money(summary.available, data.currency)}</Text></View></Card>
        {summary.uncovered > 0 && <Card style={{ marginBottom: 18 }}><View style={[s.row, { gap: 10 }]}><Icon name="alert-circle-outline" color={C.warning} size={22} /><Text style={{ color: C.warning, fontSize: 13, lineHeight: 19, flex: 1 }}>{t('El saldo actual no cubre {amount} de tus metas.', { amount: money(summary.uncovered, data.currency) })}</Text></View></Card>}
        <View style={[s.between, { marginBottom: 15 }]}><Text style={s.sectionTitle}>{t('Tus objetivos')}</Text>{summary.completed > 0 && <Text style={[s.muted, { fontSize: 12 }]}>{t('{count} cumplidas', { count: summary.completed })}</Text>}</View>
      </> : undefined}
      renderItem={({ item }) => <GoalCard goal={item} />}
      ListEmptyComponent={<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 50, gap: 18 }}><View style={{ width: 88, height: 88, borderRadius: 30, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="flag-outline" color={C.accent} size={38} /></View><Text style={{ fontSize: 25, fontWeight: '500', textAlign: 'center' }}>{t('Tu próxima meta empieza aquí')}</Text><Text style={[s.muted, { lineHeight: 21, textAlign: 'center', marginBottom: 8 }]}>{t('Define un objetivo y aparta dinero a tu ritmo.')}</Text><View style={{ width: '100%' }}><Button disabled={tour.active} onPress={() => open('goal')}>{t('Crear meta')}</Button></View></View>}
    />
  </View>;
}
function GoalCard({ goal }: { goal: Goal }) {
  const { data, open } = useFinance(); const { t, locale } = useLocale(); const { C, s } = useTheme(); const tour = useTutorial(); const progress = goalProgress(goal);
  function detail() { if (!tour.active) router.push({ pathname: '/goal/[id]', params: { id: goal.id } }); }
  return <Card style={{ marginBottom: 15 }}><Pressable accessibilityRole="button" accessibilityLabel={t('Ver meta {name}', { name: goal.name })} disabled={tour.active} onPress={detail}>
    <View style={[s.row, { gap: 12 }]}><View style={{ width: 45, height: 45, borderRadius: 15, backgroundColor: `${goal.color}20`, alignItems: 'center', justifyContent: 'center' }}><Icon name={goal.icon ?? 'flag-outline'} color={goal.color} size={23} /></View><View style={{ flex: 1, gap: 5 }}><Text numberOfLines={2} style={{ fontSize: 18, fontWeight: '500' }}>{goal.name}</Text>{progress.completed ? <Text style={{ color: C.accent, fontSize: 12 }}>{t('Meta cumplida')}</Text> : goal.deadline ? <Text style={[s.muted, { fontSize: 11 }]}>{new Date(`${goal.deadline}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}</Text> : null}</View><Icon name={progress.completed ? 'checkmark-circle-outline' : 'chevron-forward-outline'} color={progress.completed ? C.accent : C.muted} size={21} /></View>
    <View style={[s.between, { marginTop: 20, marginBottom: 12, gap: 10 }]}><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 25, fontWeight: '500', flex: 1 }}>{money(goal.saved, data.currency)}</Text><Text style={[s.muted, { fontSize: 13 }]}>{Math.floor(progress.percent)}%</Text></View><GrowingBar percent={progress.percent} color={goal.color} track={C.track} /><Text style={[s.muted, { fontSize: 12, marginTop: 10 }]}>{t('de {amount}', { amount: money(goal.target, data.currency) })}</Text>
  </Pressable>{!progress.completed && <View style={{ marginTop: 18 }}><Button secondary disabled={tour.active} onPress={() => open(`goal-deposit:${goal.id}`)}>{t('Aportar')}</Button></View>}</Card>;
}
