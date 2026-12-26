import { useLocale } from '../state/LocaleProvider';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { localDate } from '../domain/ledger';
import { Icon, Text, useTheme } from './ui';

export function DateField({ value, onChange, label = 'Fecha', future = false, monthOnly = false, showAction = false, disabled = false }: { value: string; onChange: (value: string) => void; label?: string; future?: boolean; monthOnly?: boolean; showAction?: boolean; disabled?: boolean }) {
  const { t, locale } = useLocale();
  const { C, s } = useTheme();

  const [show, setShow] = useState(false);
  const date = new Date(`${value}T12:00:00`);
  const pickerDate = future && value < localDate() ? new Date(`${localDate()}T12:00:00`) : date;
  function choose() {
    if (disabled) return;
    if (Platform.OS === 'android') DateTimePickerAndroid.open({ value: pickerDate, mode: 'date', display: 'calendar', maximumDate: future ? undefined : new Date(), minimumDate: future ? new Date(new Date().setHours(0, 0, 0, 0)) : undefined, onChange: (event, chosen) => { if (event.type === 'set' && chosen) onChange(localDate(chosen)); } });
    else setShow(true);
  }
  return <View><Pressable disabled={disabled} accessibilityState={{ disabled }} accessibilityRole="button" accessibilityLabel={`${t(label)}: ${value}`} accessibilityHint={t("Abre el calendario para elegir otra fecha")} onPress={choose} style={[s.between, { minHeight: 60, padding: 16, backgroundColor: C.surface, borderRadius: 16 }]}><View style={[s.row, { gap: 10, flex: 1 }]}><Icon name="calendar-outline" color={C.accent} size={21} /><Text numberOfLines={2} style={{ flex: 1, color: C.ink, fontSize: 15, lineHeight: 21 }}>{date.toLocaleDateString(locale, monthOnly ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' })}</Text></View>{showAction ? <Text style={{ color: C.accent, fontSize: 12, fontWeight: '500' }}>{t("Elegir")}</Text> : <Icon name="chevron-down-outline" color={C.muted} size={18} />}</Pressable>{show && <DateTimePicker locale={locale} value={pickerDate} mode="date" maximumDate={future ? undefined : new Date()} minimumDate={future ? new Date(new Date().setHours(0, 0, 0, 0)) : undefined} onChange={(event, chosen) => { setShow(false); if (event.type === 'set' && chosen) onChange(localDate(chosen)); }} />}</View>;
}
