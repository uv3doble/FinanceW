import { FlatList, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { dateLabel, money } from '../domain/finance';
import type { GoalEvent } from '../domain/ledger';
import { goalDeadline, goalHistory, goalProgress, goalSummary } from '../domain/goals';
import { useFinance } from '../state/FinanceProvider';
import { useLocale } from '../state/LocaleProvider';
import { useTutorial } from '../state/TutorialProvider';
import { GoalHistoryChart } from './GoalHistoryChart';
import { useLocalDay } from '../state/useLocalDay';
import { Button, Card, Icon, IconButton, Section, Text, useTheme } from './ui';

export function GoalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const { data, open } = useFinance(); const { t, locale } = useLocale(); const { C, s } = useTheme(); const insets = useSafeAreaInsets(); const tour = useTutorial();
  const today = useLocalDay();
  const goal = data.goals.find(goal => goal.id === id);
  function back() { if (router.canGoBack()) router.back(); else router.replace('/goals'); }
  if (!goal) return <View style={{ flex: 1, padding: 28, backgroundColor: C.bg, justifyContent: 'center', gap: 20 }}><Text style={{ fontSize: 23 }}>{t('No se encontró la meta.')}</Text><Button onPress={() => router.replace('/goals')}>{t('Ver metas')}</Button></View>;
  const progress = goalProgress(goal); const deadline = goalDeadline(goal, today); const history = goalHistory(goal); const summary = goalSummary(data); const circumference = 2 * Math.PI * 66;
  const amount = (value: number) => money(value, data.currency);
  function renderEvent(event: GoalEvent) {
    const deposit = event.amount > 0;
    return <View style={[s.row, { gap: 12, backgroundColor: C.surface, borderRadius: 17, padding: 16, marginBottom: 9 }]}><View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={deposit ? 'arrow-down-outline' : 'arrow-up-outline'} size={20} color={deposit ? C.accent : C.expense} /></View><View style={{ flex: 1, gap: 5 }}><Text style={{ fontSize: 14 }}>{t(deposit ? 'Aporte' : 'Retiro')}</Text><Text style={[s.muted, { fontSize: 11 }]}>{event.date === today ? t('Hoy') : dateLabel(event.date, locale)}</Text></View><Text style={{ color: deposit ? C.accent : C.ink, fontSize: 15, fontWeight: '500' }}>{deposit ? '+' : '−'}{amount(Math.abs(event.amount))}</Text></View>;
  }
  return <View style={{ flex: 1, backgroundColor: C.bg }}>
    <View style={[s.between, { paddingHorizontal: 18, paddingTop: insets.top + 12, paddingBottom: 16 }]}><View style={[s.row, { gap: 5, flex: 1 }]}><IconButton name="arrow-back-outline" label={t('Volver a Metas')} disabled={tour.active} onPress={back} /><Text numberOfLines={2} style={{ fontSize: 24, fontWeight: '600', flex: 1 }}>{goal.name}</Text></View><IconButton name="create-outline" label={t('Editar meta')} disabled={tour.active} onPress={() => open(`edit-goal:${id}`)} /></View>
    <FlatList<GoalEvent> style={{ flex: 1 }} data={history.events} keyExtractor={event => event.id} scrollEnabled={!tour.active} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 24 }}
      ListHeaderComponent={<>
        <Card><View style={{ alignItems: 'center' }}><View style={{ width: 160, height: 160 }}><Svg width={160} height={160} viewBox="0 0 160 160" accessible={false}><Circle cx={80} cy={80} r={66} fill="none" stroke={C.track} strokeWidth={10} /><Circle cx={80} cy={80} r={66} fill="none" stroke={goal.color} strokeWidth={10} strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - progress.percent / 100)} rotation={-90} origin="80, 80" /></Svg><View style={{ position: 'absolute', left: 34, top: 50, width: 92, height: 60, alignItems: 'center', justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={{ width: '100%', textAlign: 'center', fontSize: 31, lineHeight: 37, fontWeight: '600' }}>{Math.floor(progress.percent)}%</Text><Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={{ color: C.muted, width: '100%', textAlign: 'center', fontSize: 11, lineHeight: 16 }}>{t(progress.completed ? 'Completado' : 'Del objetivo')}</Text></View></View>{progress.completed && <Text style={{ color: C.accent, fontSize: 16, fontWeight: '500', marginTop: 10 }}>{t('Meta cumplida')}</Text>}</View>
          <View style={[s.row, { gap: 18, marginTop: 25 }]}><View style={{ flex: 1, gap: 8 }}><Text style={[s.muted, { fontSize: 12 }]}>{t('Apartado')}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 22, fontWeight: '500' }}>{amount(goal.saved)}</Text></View><View style={{ flex: 1, gap: 8 }}><Text style={[s.muted, { fontSize: 12 }]}>{t('Objetivo')}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 22, fontWeight: '500' }}>{amount(goal.target)}</Text></View></View>
          {!progress.completed && <Text style={{ color: C.accent, marginTop: 20, fontSize: 14 }}>{t('Faltan {amount}', { amount: amount(progress.remaining) })}</Text>}
        </Card>
        <GoalHistoryChart goal={goal} currency={data.currency} />
        {deadline && <Card style={{ marginTop: 15 }}><View style={[s.row, { gap: 12 }]}><Icon name="calendar-outline" color={deadline.overdue ? C.warning : C.accent} /><View style={{ flex: 1, gap: 5 }}><Text style={{ fontSize: 15 }}>{new Date(`${goal.deadline}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</Text><Text style={{ fontSize: 12, color: deadline.overdue ? C.warning : C.muted }}>{t(progress.completed ? 'Meta cumplida' : deadline.overdue ? 'Fecha superada' : deadline.days === 0 ? 'Vence hoy' : 'Quedan {days} días', { days: deadline.days })}</Text></View></View>{deadline.daily !== null && <View style={{ borderTopWidth: 1, borderColor: C.line, marginTop: 16, paddingTop: 14, gap: 6 }}><Text style={[s.muted, { fontSize: 12 }]}>{t('Ritmo diario sugerido')}</Text><Text style={{ fontSize: 20, fontWeight: '500' }}>{t('{amount} al día', { amount: amount(deadline.daily) })}</Text></View>}</Card>}
        <View style={[s.between, { marginTop: 20, paddingHorizontal: 3, gap: 12 }]}><Text style={[s.muted, { fontSize: 12, flex: 1 }]}>{t('Disponible para apartar')}</Text><Text style={{ fontSize: 14 }}>{amount(summary.available)}</Text></View>
        {summary.uncovered > 0 && <Text style={{ color: C.warning, fontSize: 12, lineHeight: 18, marginTop: 15 }}>{t('El saldo actual no cubre {amount} de tus metas.', { amount: amount(summary.uncovered) })}</Text>}
        <Section title={t('Historial')} />
        {history.previous > 0 && <Card style={{ marginBottom: 12 }}><View style={s.between}><Text style={[s.muted, { fontSize: 13 }]}>{t('Ahorro previo registrado')}</Text><Text style={{ fontSize: 14 }}>{amount(history.previous)}</Text></View></Card>}
      </>}
      renderItem={({ item }) => renderEvent(item)}
      ListEmptyComponent={history.previous > 0 ? undefined : <Text style={[s.muted, { textAlign: 'center', paddingVertical: 24 }]}>{t('Aún no hay aportes')}</Text>}
    />
    <View style={[s.row, { gap: 12, borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 22, paddingTop: 12, paddingBottom: Math.max(12, insets.bottom), backgroundColor: C.bg }]}>{goal.saved > 0 && <View style={{ flex: 1 }}><Button secondary={!progress.completed} disabled={tour.active} onPress={() => open(`goal-withdraw:${id}`)}>{t('Retirar')}</Button></View>}{!progress.completed && <View style={{ flex: 1 }}><Button disabled={tour.active} onPress={() => open(`goal-deposit:${id}`)}>{t('Aportar')}</Button></View>}</View>
  </View>;
}
