import { useLocale } from '../state/LocaleProvider';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateLabel, parseMoney } from '../domain/finance';
import { categoryFor, listCategories, localDate, nextRuleDate, ruleMonthDays, type Entry, type Rule } from '../domain/ledger';
import { useFinance, type Composer as Mode, type GoalComposerMode } from '../state/FinanceProvider';
import { Button, FONT, Icon, IconButton, Text, useTheme } from './ui';
import { CategoryPicker } from './CategoryPicker';
import { DateField } from './DateField';
import { FormModal } from './FormModal';
import { CategoryIconPicker } from './CategoryIconPicker';
import { RecurrencePicker } from './RecurrencePicker';
import { colorLabel, themedCategory } from './theme';
import { LanguagePicker } from './LanguagePicker';
import { TutorialFormHint, TutorialSkipButton, useTutorial } from '../state/TutorialProvider';
import { TUTORIAL_GROUPS } from '../domain/tutorial';
import { BackupSettings } from './BackupSettings';
import { Privacy } from './Privacy';
import { SecuritySettings } from './SecuritySettings';
import { AppearancePicker } from './AppearancePicker';
import { Assistant } from '../chat/Assistant';
import { GoalComposer } from './GoalComposer';

function newRecordId() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
export function Composer() {
  const { mode } = useFinance();
  if (!mode) return null;
  if (mode === 'assistant') return <Assistant />;
  if (mode === 'goal' || mode.startsWith('edit-goal:') || mode.startsWith('goal-deposit:') || mode.startsWith('goal-withdraw:')) return <GoalComposer key={mode} mode={mode as GoalComposerMode} />;
  return <Form key={mode} mode={mode} />;
}
function Form({ mode }: { mode: Mode }) {
  const { t, locale, categoryName: displayCategoryName } = useLocale();
  const tutorial = useTutorial();
  const { C, s } = useTheme();

  const colors = [C.accent, '#66758B', '#9A7661', '#83708A', '#A05D68', '#8A7C56', C.muted];
  const inputStyle = { backgroundColor: C.surface, color: C.ink, fontFamily: FONT, fontSize: 16, padding: 17, borderRadius: 17 };
  const { data, dispatch, close } = useFinance(); const insets = useSafeAreaInsets(); const id = mode.includes(':') ? mode.slice(mode.indexOf(':') + 1) : '';
  const rule = mode.startsWith('edit-rule:') ? data.rules.find(r => r.id === id) : undefined;
  const entry = mode.startsWith('resolve:') || mode.startsWith('edit-entry:') ? data.transactions.find(e => e.id === id) : undefined;
  const editingCategory = mode.startsWith('edit-category:') ? listCategories(data).map(category => themedCategory(category, C)).find(c => c.id === id) : undefined;
  const isCategory = mode === 'category' || mode === 'category-income' || !!editingCategory;
  const isRule = mode === 'rule' || mode === 'rule-income' || !!rule;
  const initialKind = editingCategory?.kind || entry?.kind || rule?.kind || (['income', 'rule-income', 'category-income'].includes(mode) ? 'income' : 'expense');
  const [kind, setKind] = useState<Entry['kind']>(initialKind);
  const [categoryId, setCategoryId] = useState(entry ? categoryFor(data, entry).id : rule ? categoryFor(data, rule).id : listCategories(data).map(category => themedCategory(category, C)).find(c => c.kind === initialKind)?.id || '');
  const selectableCategories = listCategories(data, true).filter(category => !category.archived || category.id === entry?.categoryId || category.id === rule?.categoryId);
  const category = selectableCategories.map(category => themedCategory(category, C)).find(c => c.id === categoryId && c.kind === kind);
  const legacyNote = entry ? entry.note ?? (entry.title !== entry.category ? entry.title : '') : rule ? rule.note ?? (rule.name !== rule.category ? rule.name : '') : '';
  const [note, setNote] = useState(legacyNote); const [showNote, setShowNote] = useState(!!legacyNote);
  const [amount, setAmount] = useState(entry ? String(entry.amount / 100) : rule ? String(rule.amount / 100) : '');
  const [date, setDate] = useState(entry?.date || (rule ? nextRuleDate(rule, localDate(), data.transactions) : localDate())); const [dateChanged, setDateChanged] = useState(false);
  const [frequency, setFrequency] = useState<Rule['frequency']>(rule?.frequency === 'weekdays' ? 'weekly' : rule?.frequency || 'monthly');
  const [interval, setInterval] = useState(String(rule?.interval ?? 1));
  const [monthDays, setMonthDays] = useState<number[]>(rule?.frequency === 'semimonthly' ? ruleMonthDays(rule) : []);
  const [selectedDays, setSelectedDays] = useState<number[]>(rule?.frequency === 'weekdays' ? [1, 2, 3, 4, 5] : rule?.weekDays || [new Date(`${date}T12:00:00`).getDay()]);
  const [categoryName, setCategoryName] = useState(editingCategory ? displayCategoryName(editingCategory) : ''); const [icon, setIcon] = useState(editingCategory?.icon || 'grid-outline'); const [color, setColor] = useState(editingCategory?.color || colors[0]);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const title = mode === 'settings' ? t("Ajustes") : isCategory ? editingCategory ? t("Editar categoría") : t("Nueva categoría") : entry ? t("Editar movimiento") : rule ? kind === 'expense' ? t("Editar gasto habitual") : t("Editar ingreso programado") : isRule ? kind === 'expense' ? t("Nuevo gasto habitual") : t("Nuevo ingreso programado") : t("Nuevo movimiento");
  const scheduleDay = rule && !dateChanged && rule.frequency === frequency ? rule.day : Number(date.slice(-2));
  const intervalValue = frequency === 'semimonthly' ? 1 : Number(interval); const maxInterval = frequency === 'semimonthly' ? 1 : frequency === 'monthly' ? 12 : frequency === 'weekly' ? 52 : 365;
  const recheckToday = dateChanged && date === localDate() && rule && !data.transactions.some(item =>
    item.ruleId === rule.id && (item.scheduledDate ?? item.date) === date
  );
  const proposed: Rule = { id: 'preview-rule', name: '', amount: 1, category: category?.name || '', kind, ...rule, frequency, interval: intervalValue, weekDays: selectedDays, monthDays, start: rule && !dateChanged ? rule.start : date, through: recheckToday ? undefined : rule?.through, day: scheduleDay, active: true };
  const nextDate = isRule && Number.isInteger(intervalValue) && intervalValue > 0 && intervalValue <= maxInterval && (frequency !== 'weekly' || selectedDays.length) && (frequency !== 'semimonthly' || monthDays.length === 2 && monthDays[0] !== monthDays[1] && monthDays.every(day => day >= 1 && day <= 31)) ? nextRuleDate(proposed, localDate(), data.transactions) : null;
  function save() {
    if (busy) return; setBusy(true); setError('');
    try {
      const uid = newRecordId(); let success = false;
      if (isCategory) success = editingCategory
        ? dispatch({ type: 'edit-category', id, name: editingCategory && categoryName === displayCategoryName(editingCategory) ? editingCategory.name : categoryName, icon, color })
        : dispatch({ type: 'add-category', value: { id: uid, name: categoryName, kind, icon, color } });
      else {
        const cents = parseMoney(amount);
        if (isRule && frequency === 'semimonthly' && (monthDays.length !== 2 || monthDays[0] === monthDays[1] || monthDays.some(day => !Number.isInteger(day) || day < 1 || day > 31))) throw new Error(t("Elige dos días distintos del mes."));
        if (!category) throw new Error(t("Selecciona una categoría."));
        if (entry) success = dispatch({ type: 'edit-entry', id, amount: cents, date, categoryId, note });
        else if (rule) success = dispatch({ type: 'edit-rule', id, amount: cents, name: note.trim() || category.name, category: category.name, categoryId, note: note.trim(), frequency, interval: intervalValue, weekDays: selectedDays, ...(frequency === 'semimonthly' ? { monthDays: [...monthDays].sort((a, b) => a - b) } : {}), ...(dateChanged ? { start: date, day: Number(date.slice(-2)) } : frequency !== rule.frequency ? { day: Number(date.slice(-2)) } : {}) });
        else if (isRule) success = dispatch({ type: 'rule', value: { id: uid, name: note.trim() || category.name, amount: cents, category: category.name, categoryId, note: note.trim(), kind, frequency, interval: intervalValue, weekDays: selectedDays, ...(frequency === 'semimonthly' ? { monthDays: [...monthDays].sort((a, b) => a - b) } : {}), start: date, day: Number(date.slice(-2)), active: true } });
        else success = dispatch({ type: 'entry', value: { id: uid, title: category.name, amount: cents, kind, category: category.name, categoryId, note: note.trim(), date, status: 'confirmed' } });
      }
      if (success) close();
    } catch (e) { setError(e instanceof Error ? e.message : t("Revisa los datos.")); } finally { setBusy(false); }
  }
  return <FormModal onClose={close}><View style={{ paddingHorizontal: 24, paddingTop: insets.top + 12, paddingBottom: 12 }}><View style={s.between}><Text style={[s.title, { fontSize: 25, flex: 1 }]}>{title}</Text><IconButton name="close-outline" label={t("Cerrar")} onPress={close} /></View>{tutorial.active && <View style={s.between}><Text style={[s.muted, { fontSize: 12 }]}>{t('Tutorial')} · {tutorial.step.group}/{TUTORIAL_GROUPS}</Text><TutorialSkipButton /></View>}</View>
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
    <TutorialFormHint />
    {mode === 'settings' ? <View style={{ gap: 18, marginTop: 25 }}><LanguagePicker /><SecuritySettings /><BackupSettings /><AppearancePicker /><Privacy /><View style={s.card}><Text style={s.sectionTitle}>{t('Tutorial')}</Text><Text style={[s.muted, { marginTop: 9, marginBottom: 16 }]}>{t('Conoce FinanceW paso a paso.')}</Text><Button secondary disabled={tutorial.active} onPress={tutorial.start}>{t('Repetir tutorial')}</Button></View><View style={s.card}><Text style={s.sectionTitle}>{t("Datos locales")}</Text><Text style={[s.muted, { marginTop: 10 }]}>{data.currency} · {t('Este teléfono')}</Text></View><Button secondary disabled={tutorial.active} onPress={() => Alert.alert(t("Empezar de cero"), t("Se borrarán los registros financieros de este teléfono."), [{ text: t("Cancelar"), style: 'cancel' }, { text: t("Borrar"), style: 'destructive', onPress: () => { if (dispatch({ type: 'reset' })) { close(); router.replace('/'); } } }])}>{t("Empezar de cero")}</Button></View> : <>
      {!entry && !rule && !editingCategory && <View style={[s.row, { gap: 10, marginTop: 24 }]}>{(['expense', 'income'] as const).map(value => <View key={value} style={{ flex: 1 }}><Button secondary={kind !== value} onPress={() => { setKind(value); setCategoryId(listCategories(data).map(category => themedCategory(category, C)).find(c => c.kind === value)?.id || ''); }}>{value === 'expense' ? t("Gasto") : t("Ingreso")}</Button></View>)}</View>}
      {isCategory ? <>
        <Field label={t("Nombre de la categoría")}><TextInput accessibilityLabel={t("Nombre de la categoría")} style={inputStyle} value={categoryName} onChangeText={setCategoryName} placeholder={t("Ej. Mascotas")} placeholderTextColor={C.muted} maxLength={60} /></Field>
        <Field label={t("Icono")}><CategoryIconPicker selected={icon} color={color} onSelect={setIcon} /></Field>
        <Field label={t("Color")}><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{[...new Set([color, ...colors])].map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Color ${value}`} accessibilityState={{ selected: color === value }} onPress={() => setColor(value)} style={{ width: 48, height: 48, backgroundColor: value, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}>{color === value && <Icon name="checkmark-outline" color={colorLabel(value)} />}</Pressable>)}</View></Field>
      </> : <>
        {entry?.ruleId && <Text style={[s.muted, { marginTop: 18 }]}>{t("Solo esta ocasión")}</Text>}
        <Field label={t('Monto · {currency}', { currency: data.currency })}><TextInput accessibilityLabel={t("Monto")} style={[inputStyle, { fontSize: 34, fontWeight: '500' }]} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={13} placeholder="0.00" placeholderTextColor={C.muted} /></Field>
        {isRule && kind === 'income' && category?.id === 'salary' && <Text style={[s.muted, { marginTop: 8 }]}>{t("Antes de impuestos")}</Text>}
        <Field label={t("Categoría")}><CategoryPicker categories={selectableCategories.map(category => themedCategory(category, C)).filter(c => c.kind === kind)} selected={categoryId} onSelect={setCategoryId} /></Field>
        {isRule && <Field label={t("Repetición")}><RecurrencePicker frequency={frequency} savedInterval={intervalValue} selectedDays={selectedDays} monthDays={monthDays} onFrequency={value => { setFrequency(value); setInterval('1'); }} onDays={setSelectedDays} onMonthDays={setMonthDays} /></Field>}
        <Field label={isRule ? rule ? t("Aplicar desde") : t("Fecha de inicio") : t("Fecha")}><DateField value={date} label={isRule ? rule ? t("Aplicar desde") : t("Fecha de inicio") : t("Fecha")} onChange={value => { setDate(value); setDateChanged(true); }} future={isRule} showAction={isRule} /></Field>
        {isRule && <View style={{ gap: 8, marginTop: 15 }}>{frequency === 'monthly' && <Text style={[s.muted, { fontSize: 12 }]}>{t(intervalValue > 1 ? 'Día {day} de cada {count} meses' : 'Día {day} de cada mes', { day: scheduleDay, count: intervalValue })}</Text>}{nextDate && <View style={[s.row, { gap: 7 }]}><Icon name="arrow-forward-outline" size={14} color={C.accent} /><Text style={{ color: C.accent, fontSize: 12 }}>{t('Próxima: {date}', { date: dateLabel(nextDate, locale) })}</Text></View>}</View>}
        <View style={{ marginTop: 20 }}>{showNote ? <Field label={t("Nota opcional")}><TextInput accessibilityLabel={t("Nota opcional")} style={inputStyle} value={note} onChangeText={setNote} maxLength={120} placeholder={t("Ej. Almuerzo del trabajo")} placeholderTextColor={C.muted} /></Field> : <Pressable accessibilityRole="button" onPress={() => setShowNote(true)} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={s.link}>{t("Añadir nota")}</Text></Pressable>}</View>
        {isRule && <Text style={[s.muted, { marginTop: 10 }]}>{t("Se registra automáticamente en la fecha prevista. Puedes corregirlo en Agenda.")}</Text>}
      </>}
      {entry?.ruleId && entry.status !== 'cancelled' && <View style={{ marginTop: 12 }}><Button secondary onPress={() => { if (dispatch({ type: 'resolve', id, decision: 'cancel' })) close(); }}>{t("No ocurrió")}</Button></View>}
      {rule && <View style={{ marginTop: 12 }}><Button secondary onPress={() => { if (dispatch({ type: 'toggle-rule', id })) close(); }}>{rule.active ? t("Pausar programación") : t("Reanudar programación")}</Button></View>}
    </>}
  </ScrollView>{mode !== 'settings' && <View testID="composer-save-footer" style={{ flexShrink: 0, backgroundColor: C.bg, borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12, gap: 10 }}>
    {!!error && <Text accessibilityRole="alert" style={{ color: C.danger, fontSize: 13 }}>{t(error)}</Text>}
    <Button disabled={busy} onPress={save}>{busy ? t("Guardando…") : entry?.status === 'cancelled' ? t("Guardar y reactivar") : t("Guardar")}</Button>
  </View>}</FormModal>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const { C } = useTheme();
 return <View style={{ marginTop: 24 }}><Text style={{ color: C.muted, fontSize: 13, marginBottom: 11 }}>{label}</Text>{children}</View>; }
