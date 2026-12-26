import { TutorialTarget } from '../state/TutorialProvider';
import { useLocale } from '../state/LocaleProvider';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, useAnimatedValue, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { categoryBreakdown, categoryChanges, goalTotals, monthWeeks, percentChange, rangeFlow, reportMetrics, totals, type DateRange, type GoalActivity } from '../domain/reporting';
import { categoryFor, localDate, type Entry, type Ledger } from '../domain/ledger';
import { FadeContent, GrowingBar, GrowingColumn, useReducedMotion } from './Motion';
import { Card, Icon, Text, useTheme } from './ui';
import { themedCategory } from './theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
type Group = ReturnType<typeof categoryBreakdown>[number];
export function Reports({ data, entries, previousEntries, previousMonth, previousRange, month, range, goalEvents, kind, amount, guideEnabled = false, reveal }: {
  guideEnabled?: boolean; reveal?: (delta: number) => void; data: Ledger; entries: Entry[]; previousEntries: Entry[]; previousMonth: string; previousRange?: DateRange; range?: DateRange; goalEvents: GoalActivity[]; month: string; kind: 'all' | Entry['kind']; amount: (value: number) => string;
}) {
  const { t, locale, categoryName } = useLocale();
  const percentage = (value: number) => `${value.toLocaleString(locale, { maximumFractionDigits: 1 })}%`;
  const categoryTrend = (change: number | null, month: string) => change === null ? t('Sin registro en {month}', { month }) : `${change > 0 ? '+' : ''}${percentage(change)} vs. ${month}`;
  const { C, s } = useTheme();
  const EXPENSE = C.expense;

  const [chartKind, setChartKind] = useState<Entry['kind']>('expense');
  const visibleKind = kind === 'all' ? chartKind : kind;
  const comparisons = categoryChanges(data, entries, previousEntries, visibleKind);
  const groups = comparisons.filter(group => group.count > 0).map(group => ({ ...group, category: { ...themedCategory(group.category, C), name: categoryName(group.category) } })); const inactive = comparisons.filter(group => group.state === 'inactive').map(group => ({ ...group, category: { ...group.category, name: categoryName(group.category) } }));
  const metrics = reportMetrics(entries, range ?? month);
  const previous = totals(previousEntries); const reference = visibleKind === 'expense' ? previous.expense : previous.income;
  const current = visibleKind === 'expense' ? metrics.expense : metrics.income; const change = percentChange(current, reference);
  const flow = range ? rangeFlow(entries, range, locale) : { buckets: monthWeeks(entries, month), label: 'Por semana' };
  const max = flow.buckets.reduce((largest, bucket) => Math.max(largest, bucket.income, bucket.expense), 1);
  const periodKey = range ? range.from + '/' + range.to : month;
  const shortDate = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString(locale,
    { year: 'numeric', month: 'short', day: 'numeric' });
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const selected = groups.find(group => group.category.id === categoryId);
  const activeWeek = flow.buckets.find(week => `${periodKey}:${week.label}` === selectedWeek);
  const top = groups[0]; const largest = visibleKind === 'expense' ? metrics.largestExpense : metrics.largestIncome;
  const referenceLabel = previousRange ? t('período anterior') : new Date(`${previousMonth}-01T12:00:00`).toLocaleDateString(locale, { month: 'short' });
  return <View style={{ gap: 16 }}>
    <TutorialTarget id="reports" enabled={guideEnabled} reveal={reveal}><Card style={{ backgroundColor: C.soft, padding: 23 }}>
      <View style={s.between}><Text style={{ color: C.muted, fontSize: 12 }}>{range
        ? t(kind === 'all' ? 'Balance del período' : kind === 'income' ? 'Ingresos del período' : 'Gastos del período')
        : t(kind === 'all' ? 'Balance del mes' : kind === 'income' ? 'Ingresos del mes' : 'Gastos del mes')}</Text><Icon name="analytics-outline" color={C.accent} size={21} /></View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 34, fontWeight: '600', letterSpacing: -1, marginTop: 14, color: kind === 'all' && metrics.net < 0 ? C.danger : C.ink }}>{amount(kind === 'all' ? metrics.net : kind === 'income' ? metrics.income : metrics.expense)}</Text>
      {kind === 'all' && <View style={[s.row, { gap: 18, marginTop: 20 }]}><SummaryValue label={t("Ingresos")} value={amount(metrics.income)} color={C.accent} /><SummaryValue label={t("Gastos")} value={amount(metrics.expense)} color={EXPENSE} /></View>}
      {kind === 'all' && metrics.usedIncomePercent !== null && <View style={{ borderTopWidth: 1, borderColor: C.line, marginTop: 18, paddingTop: 14 }}><Text style={[s.muted, { fontSize: 12 }]}>{t('{percent} de los ingresos gastados', { percent: percentage(metrics.usedIncomePercent) })}</Text><View style={{ marginTop: 9 }}><GrowingBar percent={metrics.usedIncomePercent} color={metrics.usedIncomePercent > 100 ? C.danger : C.accent} track={C.track} /></View></View>}
      {previousRange && <Text style={[s.muted, { fontSize: 11, marginTop: 12 }]}>
        {t('Período anterior')} · {shortDate(previousRange.from)} – {shortDate(previousRange.to)}
      </Text>}
    </Card></TutorialTarget>
    {goalEvents.length > 0 && <GoalReport events={goalEvents} amount={amount} />}
    {kind === 'all' && <View style={[s.row, { gap: 8, backgroundColor: C.soft, padding: 5, borderRadius: 17 }]}>{(['expense', 'income'] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: chartKind === value }} onPress={() => { setChartKind(value); setCategoryId(null); }} style={{ flex: 1, minHeight: 45, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: chartKind === value ? C.surface : 'transparent' }}><Text style={{ fontSize: 13, fontWeight: chartKind === value ? '600' : '400', color: chartKind === value ? C.ink : C.muted }}>{value === 'expense' ? t("Analizar gastos") : t("Analizar ingresos")}</Text></Pressable>)}</View>}
    <FadeContent changeKey={`${month}-${visibleKind}-${entries.map(e => `${e.id}:${e.amount}`).join(',')}`}><View style={{ gap: 16 }}>
      <Card>
        <View style={s.between}><Text style={s.sectionTitle}>{t("Por categoría")}</Text><Text style={[s.muted, { fontSize: 11 }]}>{groups.length} {groups.length === 1 ? t("categoría") : t("categorías")}</Text></View>
          <View style={{ alignItems: 'center', marginTop: 18, marginBottom: 14 }}><View style={{ width: 202, height: 202 }}><Donut groups={groups} selectedId={selected?.category.id} onSelect={id => setCategoryId(id === categoryId ? null : id)} /><View pointerEvents="none" style={{ position: 'absolute', left: 50, top: 63, width: 102, height: 76, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><Text numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.2} style={[s.muted, { width: '100%', textAlign: 'center', fontSize: 10, lineHeight: 14 }]}>{selected?.category.name || (visibleKind === 'expense' ? t("Total de gastos") : t("Total de ingresos"))}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} maxFontSizeMultiplier={1.2} style={{ width: '100%', textAlign: 'center', fontSize: 21, lineHeight: 26, fontWeight: '600', marginTop: 3 }}>{amount(selected?.amount ?? current)}</Text><Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={[s.muted, { width: '100%', textAlign: 'center', fontSize: 10, lineHeight: 14, marginTop: 3 }]}>{selected ? percentage(selected.percent) : t('{count} movimientos', { count: visibleKind === 'expense' ? metrics.expenseCount : metrics.incomeCount })}</Text></View></View></View>
          {groups.map(group => <Pressable key={group.category.id} accessibilityRole="button" accessibilityState={{ selected: selected?.category.id === group.category.id }} accessibilityLabel={`${group.category.name}, ${amount(group.amount)}, ${percentage(group.percent)}, ${t('{count} movimientos', { count: group.count })}, ${categoryTrend(group.changePercent, referenceLabel)}`} onPress={() => setCategoryId(categoryId === group.category.id ? null : group.category.id)} style={({ pressed }) => ({ marginTop: 5, padding: 11, marginHorizontal: -8, borderRadius: 14, backgroundColor: selected?.category.id === group.category.id ? C.bg : 'transparent', opacity: pressed ? 0.65 : 1 })}>
            <View style={[s.between, { marginBottom: 10 }]}><View style={[s.row, { flex: 1, gap: 9 }]}><View style={{ backgroundColor: `${group.category.color}18`, padding: 8, borderRadius: 11 }}><Icon name={group.category.icon} color={group.category.color} size={18} /></View><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '500' }}>{group.category.name}</Text><Text style={[s.muted, { fontSize: 10, marginTop: 3 }]}>{t('{count} mov. · Prom. {amount}', { count: group.count, amount: amount(group.average) })}</Text></View></View><View style={{ alignItems: 'flex-end', gap: 3 }}><Text style={{ fontSize: 13, fontWeight: '600' }}>{amount(group.amount)}</Text><Text style={[s.muted, { fontSize: 11 }]}>{percentage(group.percent)}</Text></View></View><GrowingBar percent={group.percent} color={group.category.color} track={C.bg} /><Text style={{ color: group.changePercent === null || group.changePercent === 0 ? C.muted : (visibleKind === 'expense' ? group.changePercent < 0 : group.changePercent > 0) ? C.accent : EXPENSE, fontSize: 10, marginTop: 7 }}>{categoryTrend(group.changePercent, referenceLabel)}</Text>
          </Pressable>)}
        {!groups.length && <Text style={[s.muted, { textAlign: 'center', marginBottom: 14 }]}>{t(visibleKind === 'expense' ? 'Sin gastos confirmados' : 'Sin ingresos confirmados')}</Text>}
        {inactive.length > 0 && <View style={{ borderTopWidth: 1, borderColor: C.line, marginTop: 14, paddingTop: 14, gap: 11 }}><Text style={[s.muted, { fontSize: 11 }]}>{t(visibleKind === 'expense' ? 'Sin gastos en este período' : 'Sin ingresos en este período')}</Text>{inactive.map(group => <View key={group.category.id} style={s.between}><Text numberOfLines={1} style={[s.muted, { flex: 1, fontSize: 12 }]}>{group.category.name}</Text><Text style={[s.muted, { fontSize: 10 }]}>{referenceLabel} · {amount(group.previousAmount)}</Text></View>)}</View>}
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Metric label={t("Promedio diario")} value={amount(visibleKind === 'expense' ? metrics.dailyExpense : metrics.days ? Math.round(metrics.income / metrics.days) : 0)} icon="calendar-outline" detail={t('{count} días del período', { count: metrics.days })} />
        <Metric label={`Vs. ${referenceLabel}`} value={change === null ? '—' : `${change > 0 ? '+' : ''}${percentage(change)}`} icon="swap-vertical-outline" detail={reference ? amount(reference) : t("Sin base para comparar")} color={change !== null && change !== 0 ? (visibleKind === 'expense' ? change < 0 : change > 0) ? C.accent : C.danger : C.ink} />
        <Metric label={visibleKind === 'expense' ? t("Gasto típico") : t("Promedio por mov.")} value={visibleKind === 'expense' ? metrics.medianExpense === null ? '—' : amount(metrics.medianExpense) : metrics.incomeCount ? amount(Math.round(metrics.income / metrics.incomeCount)) : '—'} icon="calculator-outline" detail={visibleKind === 'expense' ? t(metrics.expenseCount === 1 ? 'Mediana · {count} gasto' : 'Mediana · {count} gastos', { count: metrics.expenseCount }) : t("Por ingreso")} />
        <Metric label={t("Movimientos")} value={String(visibleKind === 'expense' ? metrics.expenseCount : metrics.incomeCount)} icon="receipt-outline" detail={t("Confirmados")} />
      </View>
      {(top || largest) && <Card>
        {top && <View style={[s.row, { gap: 12 }]}><View style={{ backgroundColor: `${top.category.color}18`, padding: 12, borderRadius: 15 }}><Icon name={top.category.icon} color={top.category.color} /></View><View style={{ flex: 1 }}><Text style={[s.muted, { fontSize: 11 }]}>{visibleKind === 'expense' ? t("Donde más gastas") : t("Tu principal ingreso")}</Text><Text style={{ fontSize: 16, fontWeight: '500', marginTop: 5 }}>{top.category.name}</Text></View><Text style={{ fontSize: 18, fontWeight: '600' }}>{percentage(top.percent)}</Text></View>}
        {largest && <View style={[s.between, { marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderColor: C.line }]}><View style={{ flex: 1 }}><Text style={[s.muted, { fontSize: 11 }]}>{visibleKind === 'expense' ? t("Gasto más alto") : t("Ingreso más alto")}</Text><Text numberOfLines={1} style={{ fontSize: 12, marginTop: 5 }}>{categoryName(categoryFor(data, largest))} · {shortDate(largest.date)}</Text></View><Text style={{ fontSize: 15, fontWeight: '600' }}>{amount(largest.amount)}</Text></View>}
      </Card>}
    </View></FadeContent>
    <Card><View style={s.between}><Text style={s.sectionTitle}>{t(range ? 'Flujo del período' : 'Flujo del mes')}</Text><Text style={[s.muted, { fontSize: 10 }]}>{t(flow.label)}</Text></View>
      <View style={[s.row, { gap: 18, marginTop: 17 }]}>{kind !== 'expense' && <Legend color={C.accent} label={t("Ingresos")} />}{kind !== 'income' && <Legend color={EXPENSE} label={t("Gastos")} />}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16 }}
        contentContainerStyle={{ flexGrow: 1, height: 155, alignItems: 'flex-end', gap: 8 }}>{flow.buckets.map(week => <Pressable key={week.label} accessibilityRole="button" accessibilityState={{ selected: activeWeek?.label === week.label }} accessibilityLabel={t('Días {days}: ingresos {income}, gastos {expense}', { days: week.label, income: amount(week.income), expense: amount(week.expense) })} onPress={() => setSelectedWeek(selectedWeek === `${periodKey}:${week.label}` ? null : `${periodKey}:${week.label}`)} style={{ flexGrow: 1, minWidth: range ? 60 : 42, minHeight: 150, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: activeWeek?.label === week.label ? C.bg : 'transparent', borderRadius: 12, paddingTop: 12 }}><View style={{ height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 5, borderBottomWidth: 1, borderColor: C.track }}>{kind !== 'expense' && <GrowingColumn percent={week.income / max * 100} color={C.accent} />}{kind !== 'income' && <GrowingColumn percent={week.expense / max * 100} color={EXPENSE} />}</View><Text style={[s.muted, { fontSize: 10, marginTop: 14, marginBottom: 10 }]}>{week.label}</Text></Pressable>)}</ScrollView>
      {activeWeek && <FadeContent changeKey={activeWeek.label}><View style={[s.row, { gap: 14, marginTop: 16 }]}>{kind !== 'expense' && <SummaryValue label={t("Ingresos")} value={amount(activeWeek.income)} color={C.accent} />}{kind !== 'income' && <SummaryValue label={t("Gastos")} value={amount(activeWeek.expense)} color={EXPENSE} />}</View></FadeContent>}
      <Text style={[s.muted, { fontSize: 10, marginTop: 17 }]}>{t("Solo movimientos confirmados")}{!range && month === localDate().slice(0, 7) ? t(" · Comparación al mismo día del mes") : ''}</Text>
    </Card>
  </View>;
}
export function GoalReport({ events, amount }: { events: GoalActivity[]; amount: (value: number) => string }) {
  const { C, s } = useTheme();
  const { t } = useLocale();
  const { deposits, withdrawals, net } = goalTotals(events);
  return <Card style={{ gap: 14 }}>
    <View style={s.between}>
      <Text style={s.sectionTitle}>{t('Ahorro neto en metas')}</Text>
      <Icon name="flag-outline" color={C.accent} />
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 26, fontWeight: '600' }}>{amount(net)}</Text>
    <View style={[s.row, { gap: 14 }]}>
      <SummaryValue label={t('Aportes')} value={amount(deposits)} color={C.accent} />
      <SummaryValue label={t('Retiros')} value={amount(withdrawals)} color={C.expense} />
    </View>
    <Text style={[s.muted, { fontSize: 12 }]}>
      {t('Apartar o retirar dinero cambia tu disponible y conserva el saldo total.')}
    </Text>
  </Card>;
}
function Donut({ groups, selectedId, onSelect }: { groups: Group[]; selectedId?: string; onSelect: (id: string) => void }) {
  const { C } = useTheme();

  const reduced = useReducedMotion(); const progress = useAnimatedValue(1);
  const signature = groups.map(group => `${group.category.id}:${group.amount}`).join(',');
  useEffect(() => {
    if (reduced) { progress.setValue(1); return; }
    progress.setValue(0); const animation = Animated.timing(progress, { toValue: 1, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    animation.start(); return () => animation.stop();
  }, [signature, progress, reduced]);
  const circumference = 2 * Math.PI * 78;
  return <Svg width={202} height={202} viewBox="0 0 202 202" accessible={false}><Circle cx={101} cy={101} r={78} stroke={C.track} strokeWidth={22} fill="none" />{groups.map((group, index) => {
    const length = circumference * group.percent / 100; const start = circumference * groups.slice(0, index).reduce((sum, item) => sum + item.percent, 0) / 100;
    const arc = Math.max(0, length - (groups.length > 1 ? Math.min(3, length * 0.1) : 0));
    return <AnimatedCircle key={group.category.id} cx={101} cy={101} r={78} fill="none" stroke={group.category.color} strokeWidth={selectedId === group.category.id ? 27 : 22} strokeDasharray={progress.interpolate({ inputRange: [0, 1], outputRange: [`0 ${circumference}`, `${arc} ${circumference}`] })} strokeDashoffset={-start} rotation={-90} origin="101, 101" opacity={selectedId && selectedId !== group.category.id ? 0.25 : 1} onPress={() => onSelect(group.category.id)} />;
  })}</Svg>;
}
function Metric({ label, value, icon, detail, color }: { label: string; value: string; icon: string; detail: string; color?: string }) {
  const { C, s } = useTheme();
 return <Card style={{ width: '48%', flexGrow: 1, padding: 17 }}><Icon name={icon} color={C.muted} size={20} /><Text style={[s.muted, { fontSize: 11, marginTop: 12 }]}>{label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 23, fontWeight: '600', marginTop: 8, color: color ?? C.ink }}>{value}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={[s.muted, { fontSize: 10, marginTop: 8 }]}>{detail}</Text></Card>; }
function SummaryValue({ label, value, color }: { label: string; value: string; color: string }) {
  const { s } = useTheme();
 return <View style={{ flex: 1, gap: 6 }}><View style={[s.row, { gap: 5 }]}><View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: color }} /><Text style={[s.muted, { fontSize: 11 }]}>{label}</Text></View><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 17, fontWeight: '500' }}>{value}</Text></View>; }
function Legend({ color, label }: { color: string; label: string }) {
  const { s } = useTheme();
 return <View style={[s.row, { gap: 6 }]}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} /><Text style={[s.muted, { fontSize: 11 }]}>{label}</Text></View>; }
