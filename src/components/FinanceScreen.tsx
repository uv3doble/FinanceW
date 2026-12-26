import type { TutorialId } from '../domain/tutorial';
import { useLocale } from '../state/LocaleProvider';
import { TutorialTarget, useTutorial } from '../state/TutorialProvider';
import { cadenceLabel } from '../i18n/locale';
import { Welcome } from './Welcome';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, TextInput, View, type FlatListInstance, type ScrollViewInstance, type FlatListProps } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { money } from '../domain/finance';
import { categoryFor, generalBalance, listCategories, type Entry } from '../domain/ledger';
import { goalSummary } from '../domain/goals';
import { goalActivity, monthRange, previousPeriod, queryEntries, totals, type ActivityItem, type DateRange, type EntryQuery } from '../domain/reporting';
import { useFinance } from '../state/FinanceProvider';
import { DateField } from './DateField';
import { ScheduleDictation } from './ScheduleDictation';
import { Agenda } from './Agenda';
import { useLocalDay } from '../state/useLocalDay';
import { GoalReport, Reports } from './Reports';
import { themedCategory } from './theme';
import { FadeContent, ShakeHint } from './Motion';
import { MovementActionButton } from './MovementActionButton';
import { Button, Card, FONT, Icon, IconButton, Section, Text, useTheme } from './ui';

const activityViewability = { itemVisiblePercentThreshold: 40 };
type Page = 'home' | 'activity' | 'recurring' | 'categories' | 'review';
export function FinanceScreen({ page }: { page: Page }) {
  const { t, locale, language, categoryName } = useLocale();
  const tour = useTutorial(); const { setMenuOpen } = tour;
  const listRef = useRef<FlatListInstance>(null); const scrollRef = useRef<ScrollViewInstance>(null); const scrollOffset = useRef(0);
  const reveal = useCallback((delta: number) => { const offset = Math.max(0, scrollOffset.current + delta); if (listRef.current) listRef.current.scrollToOffset({ offset, animated: false }); else scrollRef.current?.scrollTo({ y: offset, animated: false }); }, []);
  const { C, s } = useTheme();

  const { data, dispatch, open, mode } = useFinance();
  function launch(mode: Parameters<typeof open>[0]) { if (tour.canOpen(mode)) open(mode); } const insets = useSafeAreaInsets();
  const [offset, setOffset] = useState(0); const [hidden, setHidden] = useState({ balance: true, income: true, expense: false }); const [focused, setFocused] = useState(false); const [fabOpen, setFabOpen] = useState(false); const [incomeRules, setIncomeRules] = useState(false);
  const [visibleEntries, setVisibleEntries] = useState<Set<string>>(() => new Set());
  const onViewableItemsChanged = useCallback<NonNullable<FlatListProps<ActivityItem>['onViewableItemsChanged']>>(({ viewableItems }) => {
    const next = new Set(viewableItems.filter(item => item.isViewable).map(item => item.item.id));
    setVisibleEntries(previous => previous.size === next.size && [...next].every(id => previous.has(id)) ? previous : next);
  }, []);
  const [kind, setKind] = useState<'all' | ActivityItem['kind']>('all'); const [status, setStatus] = useState<'all' | Entry['status']>('all'); const [categoryId, setCategoryId] = useState(''); const [search, setSearch] = useState('');
  const today = useLocalDay();
  const now = new Date(today + 'T12:00:00'); const period = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const month = `${period.getFullYear()}-${String(period.getMonth() + 1).padStart(2, '0')}`;
  const amount = (value: number) => money(value, data.currency);
  const closeFab = useCallback(() => { setFabOpen(false); setMenuOpen(false); }, [setMenuOpen]);
  useFocusEffect(useCallback(() => { setFocused(true); return () => { setFocused(false); closeFab(); }; }, [closeFab]));
  const toggleVisibility = (key: keyof typeof hidden) => {
    if (tour.active && (key !== 'balance' || !tour.canUseTarget('balance'))) return;
    const update = () => {
      setHidden(previous => ({ ...previous, [key]: !hidden[key] }));
      if (key === 'balance') tour.interact({ type: 'balance' });
    };
    update();
  };
  const savings = goalSummary(data);
  const [range, setRange] = useState<DateRange>();
  const goalsOnly = kind === 'goal';
  const periodKey = range ? range.from + '/' + range.to : month;
  const { summary, list, reporting, previous, goalEvents } = useMemo(() => {
    const categoryLabels = Object.fromEntries(listCategories(data, true).map(category => [category.id, categoryName(category)]));
    const query: EntryQuery = { categoryLabels, month, range, kind: kind === 'goal' ? 'all' : kind, categoryId, search };
    const entries = goalsOnly || (page !== 'home' && page !== 'activity') ? [] : queryEntries(data, query);
    const reporting = entries.filter(entry => entry.status === 'confirmed');
    const goalEvents = page === 'home' || page === 'activity'
      ? goalActivity(data, query, [t('Aporte'), t('Retiro')]) : [];
    const list: ActivityItem[] = entries.filter(entry => status === 'all' || entry.status === status);
    if (status === 'all' || status === 'confirmed') {
      for (const event of goalEvents) list.push(event);
    }
    list.sort((a, b) => b.date.localeCompare(a.date));
    const previous = page === 'activity' && !goalsOnly
      ? previousPeriod(data, { ...query, month }, today) : { entries: [], month, range: undefined };
    return { summary: totals(reporting), list, reporting, previous, goalEvents };
  }, [data, categoryName, month, range, kind, categoryId, search, goalsOnly, page, status, today, t]);
  const titles: Record<Page, string> = { home: t("Inicio"), activity: t("Movimientos"), recurring: incomeRules ? t("Ingresos programados") : t("Gastos habituales"), categories: t("Categorías"), review: t("Agenda") };
  const categories = listCategories(data, page === 'activity').map(category => ({ ...themedCategory(category, C), name: categoryName(category) }));
  const sectionCategories = categories.filter(c => c.kind === (incomeRules ? 'income' : 'expense'));
  const rules = data.rules.filter(r => (r.kind === 'income') === incomeRules);
  function renderMonthPicker() {
    return <View style={[s.row, { gap: 7, marginBottom: 20 }]}><IconButton name="chevron-back-outline" label={t("Mes anterior")} disabled={!tour.canUseTarget('period')} onPress={() => { setOffset(offset - 1); tour.interact({ type: 'period' }); }} /><View style={{ flex: 1 }}><DateField value={`${month}-01`} monthOnly disabled={!tour.canUseTarget('period')} label={t("Mes")} onChange={value => { const date = new Date(`${value}T12:00:00`); setOffset((date.getFullYear() - now.getFullYear()) * 12 + date.getMonth() - now.getMonth()); tour.interact({ type: 'period' }); }} /></View><IconButton name="chevron-forward-outline" label={t("Mes siguiente")} disabled={offset >= 0 || !tour.canUseTarget('period')} onPress={() => { setOffset(offset + 1); tour.interact({ type: 'period' }); }} /></View>;
  }
  function renderPeriodPicker() {
    const initial = monthRange(month, today);
    return <>
      <ChipRow options={[['month', t('Mes')], ['range', t('Intervalo')]]}
        selected={range ? 'range' : 'month'}
        onSelect={value => setRange(value === 'month' ? undefined : range ?? initial)} />
      {!range ? renderMonthPicker() : <View style={{ gap: 8, marginBottom: 18 }}>
        <Text style={s.muted}>{t('Desde')}</Text>
        <DateField label="Desde" value={range.from} disabled={tour.active}
          onChange={from => setRange({ from, to: from > range.to ? from : range.to })} />
        <Text style={s.muted}>{t('Hasta')}</Text>
        <DateField label="Hasta" value={range.to} disabled={tour.active}
          onChange={to => setRange({ from: to < range.from ? to : range.from, to })} />
      </View>}
    </>;
  }
  function renderRow(entry: ActivityItem, previous?: ActivityItem, index = 0) {
    const dateText = new Date(entry.date + 'T12:00:00').toLocaleDateString(locale, {
      day: 'numeric', month: 'short', year: 'numeric',
    });
    const heading = previous?.date !== entry.date && (
      <Text style={{ color: C.muted, fontSize: 12, marginTop: 18, marginBottom: 9 }}>
        {entry.date === today ? t('Hoy') : dateText}
      </Text>
    );
    if (entry.kind === 'goal') {
      const deposit = entry.amount > 0;
      return <View>{heading}
        <Pressable accessibilityRole="button" disabled={tour.active}
          onPress={() => router.push({ pathname: '/goal/[id]', params: { id: entry.goalId } })}
          style={({ pressed }) => ({ ...s.row, gap: 12, padding: 16, minHeight: 78, backgroundColor: C.surface,
            borderRadius: 18, opacity: pressed ? 0.65 : 1 })}>
          <View style={{ padding: 10, backgroundColor: entry.color + '18', borderRadius: 14 }}>
            <Icon name={entry.icon} color={entry.color} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>{entry.name}</Text>
            <Text style={[s.muted, { fontSize: 11 }]}>{t(deposit ? 'Aporte a meta' : 'Retiro de meta')}</Text>
          </View>
          <Text style={{ fontSize: 13, fontWeight: '600', color: C.accent }}>
            {deposit ? '+' : '−'}{amount(Math.abs(entry.amount))}
          </Text>
        </Pressable>
      </View>;
    }
    const rawCategory = categoryFor(data, entry); const category = { ...themedCategory(rawCategory, C), name: categoryName(rawCategory) }; const note = entry.note || (entry.title !== entry.category ? entry.title : '');
    const statusLabel = entry.status === 'pending' ? t("Pendiente") : entry.status === 'cancelled' ? t("No ocurrió") : entry.automatic ? t("Automático") : '';
    return <View>{heading}<ShakeHint active={page === 'home' && focused && !mode && !tour.active && visibleEntries.has(entry.id)} triggerKey={month} delay={Math.min(index, 4) * 60}><Pressable accessibilityRole="button" accessibilityLabel={`${category.name}, ${amount(entry.amount)}, ${statusLabel || t("Confirmado")}, ${entry.date}. ${t('Editar')}`} disabled={tour.active} onPress={() => launch(`edit-entry:${entry.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, padding: 16, borderRadius: 18, minHeight: 78, opacity: pressed ? 0.65 : entry.status === 'cancelled' ? 0.58 : 1 })}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: `${category.color}18`, alignItems: 'center', justifyContent: 'center' }}><Icon name={category.icon} color={category.color} size={23} /></View>
      <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>{category.name}</Text>{!!note && <Text numberOfLines={1} style={{ color: C.muted, fontSize: 11, marginTop: 4 }}>{note}</Text>}{!!statusLabel && <Text style={{ color: entry.status === 'pending' ? C.warning : C.muted, fontSize: 10, marginTop: 4 }}>{statusLabel}</Text>}</View>
      <Text style={{ color: entry.status === 'cancelled' ? C.muted : entry.kind === 'income' ? C.accent : C.danger, fontWeight: '600', fontSize: 13, fontVariant: ['tabular-nums'], textDecorationLine: entry.status === 'cancelled' ? 'line-through' : 'none' }}>{entry.kind === 'income' ? '+' : '−'}{amount(entry.amount)}</Text>
    </Pressable></ShakeHint></View>;
  }
  const header = <View style={[s.between, { paddingTop: insets.top + 12, marginBottom: 20 }]}><View style={[s.row, { gap: 8, flex: 1 }]}><Text style={[s.title, { fontSize: 27, flexShrink: 1 }]}>{titles[page]}</Text></View>{page === 'home' && <TutorialTarget id="goals-link" enabled={focused} reveal={reveal}><Pressable accessibilityRole="button" accessibilityLabel={t('Metas')} disabled={tour.active} onPress={() => { if (!tour.active) router.push('/goals'); }} style={[s.row, { gap: 6, backgroundColor: C.soft, borderRadius: 14, paddingHorizontal: 12, minHeight: 44, marginRight: 8 }]}><Icon name="flag-outline" color={C.accent} size={18} /><Text style={{ color: C.accent, fontSize: 13, fontWeight: '500' }}>{t('Metas')}</Text></Pressable></TutorialTarget>}{page === 'home' && !tour.active && <View style={{ marginRight: 8 }}>
      <IconButton name="sparkles-outline" label={t('Asistente')} onPress={() => launch('assistant')} />
    </View>}<TutorialTarget id="settings" enabled={focused && page === 'home'} reveal={reveal}><IconButton name="options-outline" label={t("Ajustes")} disabled={!tour.canOpen('settings')} onPress={() => launch('settings')} /></TutorialTarget></View>;
  if (!data.onboarded) return <Welcome />;
  if (page === 'home' || page === 'activity') {
    return <View style={{ flex: 1, backgroundColor: C.bg }}><FlatList removeClippedSubviews={false} ref={listRef} onScroll={event => { scrollOffset.current = event.nativeEvent.contentOffset.y; tour.refresh(); }} onScrollBeginDrag={tour.beginScroll} onScrollEndDrag={tour.endScroll} onMomentumScrollBegin={tour.beginScroll} onMomentumScrollEnd={tour.endScroll} scrollEnabled={!tour.active} scrollEventThrottle={16} onViewableItemsChanged={page === 'home' ? onViewableItemsChanged : undefined} viewabilityConfig={activityViewability} extraData={visibleEntries} importantForAccessibility={fabOpen ? 'no-hide-descendants' : 'auto'} style={{ flex: 1, backgroundColor: C.bg }} data={list} keyExtractor={item => item.kind + ':' + item.id} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 22, paddingBottom: page === 'activity' ? 108 : 28 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<>{header}{page === 'activity' && renderPeriodPicker()}
        {page === 'home' ? <>
          <TutorialTarget id="balance" enabled={focused} reveal={reveal}><Card style={{ backgroundColor: C.soft, padding: 23 }}><View style={s.between}><Text style={{ color: C.muted, fontSize: 13 }}>{t("Saldo Total")}</Text><VisibilityToggle label={t("saldo total")} guideId="balance" hidden={hidden.balance} onPress={() => toggleVisibility('balance')} /></View><Text accessibilityLabel={hidden.balance ? t("Saldo total oculto") : undefined} numberOfLines={1} adjustsFontSizeToFit style={{ color: C.ink, fontSize: 40, fontWeight: '600', letterSpacing: -1, marginTop: 8, marginBottom: 5 }}>{hidden.balance ? '••••••' : amount(generalBalance(data))}</Text>{savings.saved > 0 && <View style={[s.row, { borderTopWidth: 1, borderColor: C.line, marginTop: 14, paddingTop: 14, gap: 20 }]}>{[{ label: t('Disponible'), value: generalBalance(data) - savings.saved }, { label: t('En metas'), value: savings.saved }].map(item => <View key={item.label} style={{ flex: 1, gap: 5 }}><Text style={[s.muted, { fontSize: 11 }]}>{item.label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 16, fontWeight: '500', color: item.value < 0 ? C.danger : C.ink }}>{hidden.balance ? '••••••' : amount(item.value)}</Text></View>)}</View>}</Card></TutorialTarget>
          <TutorialTarget id="period" enabled={focused} reveal={reveal}><View style={{ marginTop: 16 }}>{renderMonthPicker()}</View></TutorialTarget><FadeContent changeKey={month}><View style={[s.row, { gap: 12 }]}>{([{ key: 'income', label: t("Ingresos"), value: summary.income, color: C.accent, icon: 'arrow-down-outline' }, { key: 'expense', label: t("Gastos"), value: summary.expense, color: C.danger, icon: 'arrow-up-outline' }] as const).map(item => <HomeFlowCard key={item.key} label={item.label} value={hidden[item.key] ? '••••••' : `${item.key === 'expense' && item.value > 0 ? '−' : ''}${amount(item.value)}`} hidden={hidden[item.key]} icon={item.icon} color={item.color} onToggle={() => toggleVisibility(item.key)} />)}</View></FadeContent>
          <TutorialTarget id="activity" enabled={focused} reveal={reveal}><Section title={t("Actividad")} /></TutorialTarget>
        </> : <>
          <View style={[s.row, { gap: 10, backgroundColor: C.surface, paddingHorizontal: 15, borderRadius: 17, marginBottom: 13 }]}><Icon name="search-outline" color={C.muted} size={21} /><TextInput accessibilityLabel={t("Buscar movimientos")} editable={!tour.active} value={search} onChangeText={setSearch} placeholder={t("Buscar categoría, nota o meta")} placeholderTextColor={C.muted} style={{ flex: 1, minHeight: 52, fontFamily: FONT, color: C.ink, fontSize: 14 }} />{!!search && <IconButton name="close-outline" label={t("Limpiar búsqueda")} disabled={tour.active} onPress={() => setSearch('')} />}</View>
          <ChipRow options={[['all', t("Todos")], ['expense', t("Gastos")], ['income', t("Ingresos")], ['goal', t('Metas')]]} selected={kind} onSelect={value => { setKind(value as typeof kind); setCategoryId(''); setStatus('all'); }} />
          {!goalsOnly && <ChipRow options={[["", t("Todas las categorías")], ...categories.filter(c => kind === 'all' || c.kind === kind).map(c => [c.id, c.name] as [string, string])]} selected={categoryId} onSelect={setCategoryId} />}
          <FadeContent changeKey={`${periodKey}-${kind}-${categoryId}-${search}`} style={{ marginTop: 5 }}>
            <View pointerEvents={tour.active ? 'none' : 'auto'} accessibilityElementsHidden={tour.active}
              importantForAccessibility={tour.active ? 'no-hide-descendants' : 'auto'}>
              {kind === 'goal' ? <TutorialTarget id="reports" enabled={focused} reveal={reveal}><GoalReport events={goalEvents} amount={amount} /></TutorialTarget> :
                <Reports guideEnabled={focused} reveal={reveal} data={data} entries={reporting}
                  previousEntries={previous.entries} previousMonth={previous.month} previousRange={previous.range}
                  month={month} range={range} goalEvents={goalEvents}
                  kind={categories.find(category => category.id === categoryId)?.kind ?? kind} amount={amount} />}
            </View>
          </FadeContent>
          <Section title={t("Detalle")} />
          {!goalsOnly && <ChipRow options={[['all', t('Todos')], ['confirmed', t('Confirmados')], ['cancelled', t('Cancelados')]]}
            selected={status} onSelect={value => setStatus(value as typeof status)} />}
        </>}
      </>}
      renderItem={({ item, index }) => <View style={{ marginBottom: 9 }}>{renderRow(item, list[index - 1], index)}</View>}
      ListEmptyComponent={<Text style={{ color: C.muted, fontSize: 14, textAlign: 'center', paddingVertical: 30 }}>{search || categoryId || status !== 'all' ? t("Sin resultados con estos filtros") : range ? t("Sin actividad en este intervalo") : t("Sin actividad este mes")}</Text>}
    />{page === 'activity' && <MovementActionButton guideEnabled={focused} expanded={fabOpen} onToggle={() => { if (!tour.canUseTarget('add')) return; setFabOpen(!fabOpen); tour.setMenuOpen(!fabOpen); }} onClose={closeFab} onCreate={launch} />}</View>;
  }
  return <ScrollView keyboardShouldPersistTaps="handled" ref={scrollRef} onScroll={event => { scrollOffset.current = event.nativeEvent.contentOffset.y; tour.refresh(); }} onScrollBeginDrag={tour.beginScroll} onScrollEndDrag={tour.endScroll} onMomentumScrollBegin={tour.beginScroll} onMomentumScrollEnd={tour.endScroll} scrollEnabled={!tour.active} scrollEventThrottle={16} style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 22, paddingBottom: 30 }} showsVerticalScrollIndicator={false}>{header}
    {page === 'review' && <Agenda focused={focused} reveal={reveal} />}
    {(page === 'recurring' || page === 'categories') && <>
      <View style={[s.row, { gap: 10, marginBottom: 18 }]}>{[false, true].map(value => <View key={String(value)} style={{ flex: 1 }}><Button disabled={tour.active} secondary={incomeRules !== value} onPress={() => setIncomeRules(value)}>{value ? t("Ingresos") : t("Gastos")}</Button></View>)}</View>
      <TutorialTarget id={page === 'categories' ? 'categories' : 'recurring'} enabled={focused} reveal={reveal}><Button disabled={!tour.canUseTarget(page === 'categories' ? 'categories' : 'recurring')} onPress={() => launch(page === 'categories' ? incomeRules ? 'category-income' : 'category' : incomeRules ? 'rule-income' : 'rule')}>{page === 'categories' ? t("Nueva categoría") : incomeRules ? t("Nuevo ingreso") : t("Nuevo gasto habitual")}</Button></TutorialTarget>
      {page === 'recurring' && !tour.active && data.rules.some(rule => rule.active) && <ScheduleDictation />}
      {page === 'categories' ? <FadeContent changeKey={String(incomeRules)} style={{ marginTop: 18 }}><View style={{ gap: 10 }}>
        {sectionCategories.map(category => <View key={category.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 20, minHeight: 80, paddingRight: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Editar categoría {name}', { name: category.name })} disabled={tour.active} onPress={() => launch(`edit-category:${category.id}`)} style={({ pressed }) => ({ flex: 1, minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, opacity: pressed ? 0.65 : 1 })}>
            <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: `${category.color}18`, alignItems: 'center', justifyContent: 'center' }}><Icon name={category.icon} color={category.color} size={24} /></View>
            <Text numberOfLines={2} style={{ flex: 1, fontSize: 15, fontWeight: '500' }}>{category.name}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Borrar categoría {name}', { name: category.name })} disabled={tour.active} onPress={() => {
            if (tour.active) return;
            Alert.alert(t('Borrar categoría'), t('¿Borrar «{name}» de tus categorías? Los movimientos y programados existentes se conservan.', { name: category.name }), [
              { text: t('Cancelar'), style: 'cancel' },
              { text: t('Borrar'), style: 'destructive', onPress: () => dispatch({ type: 'delete-category', id: category.id }) },
            ], { cancelable: true });
          }} style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, opacity: tour.active ? 0.35 : pressed ? 0.6 : 1 })}><Icon name="trash-outline" color={C.danger} size={21} /></Pressable>
        </View>)}
        {!sectionCategories.length && <Card style={{ alignItems: 'center', paddingVertical: 28, gap: 12 }}><Icon name="pricetags-outline" color={C.accent} size={32} /><Text style={s.muted}>{t('Sin categorías')}</Text></Card>}
      </View></FadeContent> : <>
        <FadeContent changeKey={String(incomeRules)} style={{ marginTop: 18 }}>{rules.map(rule => { const rawCategory = categoryFor(data, rule); const category = { ...themedCategory(rawCategory, C), name: categoryName(rawCategory) }; const note = rule.note || (rule.name !== rule.category ? rule.name : ''); return <Pressable key={rule.id} disabled={tour.active} accessibilityRole="button" onPress={() => launch(`edit-rule:${rule.id}`)} style={{ marginBottom: 12 }}><Card><View style={[s.row, { gap: 12 }]}><View style={{ backgroundColor: `${category.color}18`, padding: 12, borderRadius: 15 }}><Icon name={category.icon} color={category.color} /></View><View style={{ flex: 1 }}><Text style={{ fontWeight: '500', fontSize: 15 }}>{category.name}</Text><Text style={[s.muted, { fontSize: 12, marginTop: 6 }]}>{!rule.active ? t("Pausado") : cadenceLabel(rule, language)}</Text>{!!note && <Text numberOfLines={1} style={[s.muted, { fontSize: 11, marginTop: 4 }]}>{note}</Text>}</View><Text style={{ fontWeight: '600', fontSize: 13 }}>{amount(rule.amount)}</Text></View></Card></Pressable>; })}</FadeContent>
        {!rules.length && <Card style={{ marginTop: 18, alignItems: 'center', paddingVertical: 28, gap: 12 }}><Icon name="calendar-outline" color={C.accent} size={32} /><Text style={s.muted}>{incomeRules ? t("Sin ingresos programados") : t("Sin gastos habituales")}</Text></Card>}
      </>}
    </>}
  </ScrollView>;
}
function HomeFlowCard({ label, value, hidden, icon, color, onToggle }: { label: string; value: string; hidden: boolean; icon: string; color: string; onToggle: () => void }) {
  const { s } = useTheme(); const { t } = useLocale();

  return <Card style={{ flex: 1, minHeight: 110, paddingHorizontal: 14, paddingVertical: 18, justifyContent: 'center' }}><View style={{ alignItems: 'center', gap: 7 }}><View style={[s.row, { gap: 5, paddingRight: 20, maxWidth: '100%' }]}><Icon name={icon} color={color} size={15} /><Text numberOfLines={1} adjustsFontSizeToFit style={[s.muted, { fontSize: 12 }]}>{label}</Text></View><Text accessibilityLabel={hidden ? t('{label} ocultos', { label }) : undefined} numberOfLines={1} adjustsFontSizeToFit style={{ width: '100%', textAlign: 'center', fontSize: 24, lineHeight: 30, fontWeight: '500', color: hidden ? undefined : color }}>{value}</Text></View><View style={{ position: 'absolute', right: 1, top: 0 }}><VisibilityToggle compact label={label.toLowerCase()} hidden={hidden} onPress={onToggle} /></View></Card>;
}
function VisibilityToggle({ label, hidden, onPress, compact = false, guideId }: { guideId?: TutorialId; label: string; hidden: boolean; onPress: () => void; compact?: boolean }) {
  const { C } = useTheme(); const { t } = useLocale(); const tour = useTutorial(); const blocked = !tour.canUseTarget(guideId);
 return <Pressable accessibilityRole="button" accessibilityLabel={t(hidden ? 'Mostrar {label}' : 'Ocultar {label}', { label })} disabled={blocked} accessibilityState={{ expanded: !hidden, disabled: blocked }} onPress={() => { if (!blocked) onPress(); }} style={({ pressed }) => ({ width: compact ? 44 : 48, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Icon name={hidden ? 'eye-off-outline' : 'eye-outline'} color={C.accent} size={compact ? 18 : 21} /></Pressable>; }
function ChipRow({ options, selected, onSelect }: { options: [string, string][]; selected: string; onSelect: (value: string) => void }) {
  const { C } = useTheme(); const tour = useTutorial();
 return <ScrollView scrollEnabled={!tour.active} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 13 }}>{options.map(([value, label]) => <Pressable key={value} disabled={tour.active} accessibilityRole="button" accessibilityState={{ selected: value === selected, disabled: tour.active }} onPress={() => { if (!tour.active) onSelect(value); }} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 17, borderRadius: 14, backgroundColor: value === selected ? C.accent : C.surface, opacity: pressed ? 0.7 : 1 })}><Text style={{ fontSize: 13, color: value === selected ? C.onAccent : C.muted }}>{label}</Text></Pressable>)}</ScrollView>; }
