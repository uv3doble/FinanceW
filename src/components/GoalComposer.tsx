import { useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { money, parseMoney } from '../domain/finance';
import { localDate } from '../domain/ledger';
import { goalFundingPreview, goalProgress, goalSummary } from '../domain/goals';
import { useFinance, type GoalComposerMode } from '../state/FinanceProvider';
import { useLocale } from '../state/LocaleProvider';
import { TutorialSkipButton } from '../state/TutorialProvider';
import { CategoryIconPicker } from './CategoryIconPicker';
import { DateField } from './DateField';
import { FormModal } from './FormModal';
import { colorLabel } from './theme';
import { Button, FONT, Icon, IconButton, Text, useTheme } from './ui';

function recordId() { return `saving-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
export function GoalComposer({ mode }: { mode: GoalComposerMode }) {
  const { data, dispatch, close } = useFinance(); const { t } = useLocale(); const { C, s } = useTheme();
  const insets = useSafeAreaInsets(); const pathname = usePathname();
  const id = mode.includes(':') ? mode.slice(mode.indexOf(':') + 1) : '';
  const goal = data.goals.find(goal => goal.id === id); const editing = mode.startsWith('edit-goal:');
  const withdrawing = mode.startsWith('goal-withdraw:'); const funding = mode.startsWith('goal-deposit:') || withdrawing;
  const [operationId] = useState(recordId); const saving = useRef(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [name, setName] = useState(goal?.name ?? ''); const [amount, setAmount] = useState(editing && goal ? String(goal.target / 100) : '');
  const [icon, setIcon] = useState(goal?.icon ?? 'flag-outline'); const [color, setColor] = useState(goal?.color ?? C.accent); const [deadline, setDeadline] = useState(goal?.deadline ?? '');
  const colors = [...new Set([color, C.accent, '#66758B', '#9A7661', '#83708A', '#A05D68', '#8A7C56'])];
  const title = withdrawing ? t('Retirar de la meta') : funding ? t('Aportar a la meta') : editing ? t('Editar meta') : t('Nueva meta');
  const label = funding ? withdrawing ? t('Monto a retirar') : t('Monto del aporte') : t('Objetivo de ahorro');
  const inputStyle = { backgroundColor: C.surface, color: C.ink, fontFamily: FONT, fontSize: 17, padding: 18, borderRadius: 18 };
  const maxAmount = goal && funding ? withdrawing ? goal.saved : Math.max(0, Math.min(goalProgress(goal).remaining, goalSummary(data).available)) : 0;
  let enteredAmount = 0; try { enteredAmount = amount ? parseMoney(amount) : 0; } catch {}
  const preview = goal && funding ? goalFundingPreview(data, goal, enteredAmount, withdrawing) : null;
  function save() {
    if (saving.current) return; saving.current = true; setBusy(true); setError(''); let success = false;
    try {
      const cents = parseMoney(amount);
      if (mode !== 'goal' && !goal) throw new Error('No se encontró la meta.');
      if (funding) success = dispatch({ type: withdrawing ? 'withdraw-goal' : 'contribute', id, amount: cents, operationId });
      else if (editing) success = dispatch({ type: 'edit-goal', id, name, target: cents, icon, color, deadline: deadline || undefined });
      else success = dispatch({ type: 'goal', value: { id: operationId, name, target: cents, saved: 0, icon, color, deadline: deadline || undefined } });
      if (success) { Keyboard.dismiss(); close(); if (mode === 'goal') router.push({ pathname: '/goal/[id]', params: { id: operationId } }); }
    } catch (error) { setError(error instanceof Error ? error.message : 'Revisa los datos.'); }
    finally { if (!success) { saving.current = false; setBusy(false); } }
  }
  function remove() {
    if (!goal) return;
    Alert.alert(t('Eliminar meta'), t('Se eliminará esta meta y su historial. {amount} volverán al disponible.', { amount: money(goal.saved, data.currency) }), [
      { text: t('Cancelar'), style: 'cancel' },
      { text: t('Eliminar'), style: 'destructive', onPress: () => {
        if (dispatch({ type: 'delete-goal', id })) {
          close();
          if (pathname.startsWith('/goal/')) { if (router.canGoBack()) router.back(); else router.replace('/goals'); }
        }
      } },
    ]);
  }
  return <FormModal onClose={close}>
    <View style={{ paddingHorizontal: 24, paddingTop: insets.top + 12, paddingBottom: 12 }}><View style={s.between}><Text style={[s.title, { fontSize: 25, flex: 1 }]}>{title}</Text><IconButton name="close-outline" label={t('Cerrar')} onPress={close} /></View><TutorialSkipButton /></View>
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
      {funding ? <View style={[s.card, { marginTop: 14, gap: 13 }]}><View style={[s.row, { gap: 12 }]}><Icon name={goal?.icon ?? 'flag-outline'} color={goal?.color ?? C.accent} /><Text style={{ fontSize: 19, flex: 1, fontWeight: '500' }}>{goal?.name ?? t('No se encontró la meta.')}</Text></View><Text style={s.muted}>{t(withdrawing ? 'Apartado: {amount}' : 'Faltan {amount}', { amount: money(withdrawing ? goal?.saved ?? 0 : goal ? goalProgress(goal).remaining : 0, data.currency) })}</Text></View> : <>
        <Text style={[s.muted, { fontSize: 13, marginTop: 24, marginBottom: 10 }]}>{t('Nombre de la meta')}</Text><TextInput accessibilityLabel={t('Nombre de la meta')} style={inputStyle} value={name} onChangeText={setName} maxLength={60} placeholder={t('Ej. Fondo de emergencia')} placeholderTextColor={C.muted} autoCapitalize="sentences" />
      </>}
      <Text style={[s.muted, { fontSize: 13, marginTop: 26, marginBottom: 10 }]}>{label} · {data.currency}</Text><TextInput accessibilityLabel={label} style={[inputStyle, { fontSize: 34, fontWeight: '500' }]} value={amount} onChangeText={value => { setAmount(value); setError(''); }} keyboardType="decimal-pad" maxLength={13} placeholder="0.00" placeholderTextColor={C.muted} />
      {funding ? <>
        <View style={[s.between, { marginTop: 12 }]}><Text style={[s.muted, { fontSize: 12, flex: 1 }]}>{t(withdrawing ? 'Puedes retirar {amount}' : 'Puedes aportar {amount}', { amount: money(maxAmount, data.currency) })}</Text><Pressable accessibilityRole="button" disabled={maxAmount <= 0} onPress={() => setAmount(String(maxAmount / 100))} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}><Text style={{ color: maxAmount > 0 ? C.accent : C.muted, fontSize: 13 }}>{t('Usar máximo')}</Text></Pressable></View>
        {preview && <View style={[s.card, { marginTop: 18, gap: 16 }]}><Text style={{ fontSize: 15, fontWeight: '500' }}>{t('Así quedará tu dinero')}</Text>{[{ label: t('Disponible'), before: preview.beforeAvailable, after: preview.afterAvailable }, { label: t('En esta meta'), before: preview.beforeSaved, after: preview.afterSaved }].map(row => <View key={row.label} style={s.between}><Text style={[s.muted, { fontSize: 12, flex: 1 }]}>{row.label}</Text><View style={[s.row, { gap: 8 }]}><Text style={[s.muted, { fontSize: 12 }]}>{money(row.before, data.currency)}</Text><Icon name="arrow-forward-outline" size={14} color={C.muted} /><Text style={{ fontSize: 14, fontWeight: '500', color: preview.valid ? C.accent : C.muted }}>{money(enteredAmount > 0 ? row.after : row.before, data.currency)}</Text></View></View>)}</View>}
        <Text style={[s.muted, { fontSize: 12, lineHeight: 18, marginTop: 16 }]}>{t(withdrawing ? 'El retiro vuelve al disponible; no es un ingreso.' : 'El aporte sale del disponible y queda en esta meta; no es un gasto.')}</Text>
      </> : <>
        <View style={{ marginTop: 26 }}>{deadline ? <><View style={s.between}><Text style={[s.muted, { fontSize: 13 }]}>{t('Fecha objetivo')}</Text><IconButton name="close-outline" label={t('Quitar fecha objetivo')} onPress={() => setDeadline('')} /></View><DateField value={deadline} onChange={setDeadline} label={t('Fecha objetivo')} future showAction /></> : <Pressable accessibilityRole="button" onPress={() => setDeadline(localDate())} style={[s.row, { gap: 10, minHeight: 52 }]}><Icon name="calendar-outline" color={C.accent} size={20} /><Text style={{ color: C.accent, fontSize: 14 }}>{t('Añadir fecha objetivo')}</Text></Pressable>}</View>
        <Text style={[s.muted, { fontSize: 13, marginTop: 22, marginBottom: 12 }]}>{t('Icono')}</Text><CategoryIconPicker selected={icon} color={color} onSelect={setIcon} />
        <Text style={[s.muted, { fontSize: 13, marginTop: 26, marginBottom: 12 }]}>{t('Color')}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{colors.map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`${t('Color')} ${value}`} accessibilityState={{ selected: color === value }} onPress={() => setColor(value)} style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: value, alignItems: 'center', justifyContent: 'center' }}>{color === value && <Icon name="checkmark-outline" color={colorLabel(value)} />}</Pressable>)}</View>
        {editing && <View style={{ marginTop: 28 }}><Button secondary onPress={remove}>{t('Eliminar meta')}</Button></View>}
      </>}
    </ScrollView>
    <View testID="composer-save-footer" style={{ flexShrink: 0, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12, gap: 10 }}>{!!error && <Text accessibilityRole="alert" style={{ color: C.danger, fontSize: 13 }}>{t(error)}</Text>}<Button disabled={busy || (mode !== 'goal' && !goal) || (funding && !preview?.valid)} onPress={save}>{t(busy ? 'Guardando…' : funding ? withdrawing ? 'Retirar' : 'Aportar' : editing ? 'Guardar' : 'Crear meta')}</Button></View>
  </FormModal>;
}
