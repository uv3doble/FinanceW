import { useLocale } from '../state/LocaleProvider';
import { Pressable, View } from 'react-native';
import { weekDays, type Rule } from '../domain/ledger';
import { FadeContent } from './Motion';
import { MonthDaysPicker } from './MonthDaysPicker';
import { Icon, Text, useTheme } from './ui';

const options = [
  { value: 'daily', label: 'Diaria', detail: 'Todos los días', icon: 'sunny-outline' },
  { value: 'weekly', label: 'Semanal', detail: 'Elige los días', icon: 'calendar-outline' },
  { value: 'semimonthly', label: 'Quincenal', detail: 'Dos días del mes', icon: 'calendar-number-outline' },
  { value: 'monthly', label: 'Mensual', detail: 'Una vez al mes', icon: 'repeat-outline' },
] as const;
export function RecurrencePicker({ frequency, savedInterval = 1, selectedDays, monthDays, onFrequency, onDays, onMonthDays }: {
  frequency: Rule['frequency']; savedInterval?: number; selectedDays: number[]; monthDays: number[];
  onFrequency: (value: Rule['frequency']) => void; onDays: (value: number[]) => void; onMonthDays: (value: number[]) => void;
}) {
  const { t } = useLocale();
  const { C, s } = useTheme();

  return <View style={{ gap: 16 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{options.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={t(option.label)} accessibilityState={{ selected: frequency === option.value }} onPress={() => onFrequency(option.value)} style={({ pressed }) => ({ width: '47%', flexGrow: 1, minHeight: 86, padding: 15, borderRadius: 17, borderWidth: 1, borderColor: frequency === option.value ? C.accent : C.line, backgroundColor: frequency === option.value ? C.accent : C.surface, opacity: pressed ? 0.72 : 1 })}>
      <View style={[s.between, { gap: 5 }]}><Text style={{ color: frequency === option.value ? C.onAccent : C.ink, fontSize: 14, fontWeight: '500' }}>{t(option.label)}</Text><Icon name={option.icon} size={17} color={frequency === option.value ? C.onAccent : C.muted} /></View>
      <Text style={{ color: frequency === option.value ? C.onAccentMuted : C.muted, fontSize: 11, marginTop: 8 }}>{frequency === option.value && savedInterval > 1 ? t(frequency === 'daily' ? 'Guardada: cada {count} días' : frequency === 'weekly' ? 'Guardada: cada {count} semanas' : 'Guardada: cada {count} meses', { count: savedInterval }) : t(option.detail)}</Text>
    </Pressable>)}</View>
    {savedInterval > 1 && <Text style={[s.muted, { fontSize: 11, lineHeight: 16 }]}>{t("Toca una frecuencia para reemplazar la programación anterior.")}</Text>}
    <FadeContent changeKey={frequency}>
      {frequency === 'semimonthly' && <MonthDaysPicker days={monthDays} onChange={onMonthDays} />}
      {frequency === 'weekly' && <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{weekDays.map(day => <Pressable key={day.value} accessibilityRole="checkbox" accessibilityLabel={t(day.name)} accessibilityState={{ checked: selectedDays.includes(day.value) }} onPress={() => onDays(selectedDays.includes(day.value) ? selectedDays.filter(value => value !== day.value) : [...selectedDays, day.value])} style={{ width: '22%', minHeight: 49, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: selectedDays.includes(day.value) ? C.accent : C.line, backgroundColor: selectedDays.includes(day.value) ? C.soft : C.surface }}><Text style={{ fontSize: 14, fontWeight: selectedDays.includes(day.value) ? '600' : '400' }}>{t(day.short)}</Text></Pressable>)}</View>
        <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>{[{ label: t("Lun–Vie"), days: [1, 2, 3, 4, 5] }, { label: t("Fin de semana"), days: [6, 0] }, { label: t("Todos"), days: [0, 1, 2, 3, 4, 5, 6] }].map(option => <Pressable key={option.label} accessibilityRole="button" onPress={() => onDays(option.days)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}><Text style={{ color: C.accent, fontSize: 12 }}>{t(option.label)}</Text></Pressable>)}</View>
      </View>}
    </FadeContent>
  </View>;
}
