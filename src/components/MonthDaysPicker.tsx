import { useLocale } from '../state/LocaleProvider';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, useTheme } from './ui';

export function MonthDaysPicker({ days, onChange }: { days: number[]; onChange: (value: number[]) => void }) {
  const { t } = useLocale();
  const { C, s } = useTheme();

  const [choosing, setChoosing] = useState<0 | 1 | null>(null);
  return <View style={{ gap: 12 }}>
    <View style={[s.row, { gap: 10 }]}>{([0, 1] as const).map(index => <Pressable key={index} accessibilityRole="button" accessibilityLabel={`${t(index === 0 ? 'Primer día' : 'Segundo día')}: ${days[index] || t('Elegir')}`} accessibilityState={{ expanded: choosing === index }} onPress={() => setChoosing(choosing === index ? null : index)} style={{ flex: 1, minHeight: 86, padding: 15, backgroundColor: choosing === index ? C.soft : C.surface, borderRadius: 17, borderWidth: 1, borderColor: choosing === index ? C.accent : C.line }}><View style={s.between}><Text style={[s.muted, { fontSize: 11 }]}>{index === 0 ? t("Primer día") : t("Segundo día")}</Text><Icon name="calendar-number-outline" size={16} color={C.accent} /></View><Text style={{ marginTop: 9, fontSize: days[index] ? 24 : 16, fontWeight: '500' }}>{days[index] || t("Elegir")}</Text></Pressable>)}</View>
    {choosing !== null && <View style={{ backgroundColor: C.surface, padding: 12, borderRadius: 18 }}><Text style={[s.muted, { fontSize: 12, marginBottom: 12 }]}>{t(choosing === 0 ? 'Elige el primer día' : 'Elige el segundo día')}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{Array.from({ length: 31 }, (_, index) => index + 1).map(day => {
      const disabled = day === days[choosing === 0 ? 1 : 0]; const selected = day === days[choosing];
      return <Pressable key={day} disabled={disabled} accessibilityRole="button" accessibilityLabel={t('Día {day}', { day })} accessibilityState={{ selected, disabled }} onPress={() => { const next = [days[0] || 0, days[1] || 0]; next[choosing] = day; onChange(next); setChoosing(null); }} style={{ width: '13%', minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: selected ? C.accent : C.bg, opacity: disabled ? 0.28 : 1 }}><Text style={{ fontSize: 14, color: selected ? C.onAccent : C.ink }}>{day}</Text></Pressable>;
    })}</View></View>}
    {days.some(day => day > 28) && <Text style={[s.muted, { fontSize: 11, lineHeight: 16 }]}>{t("Si un mes no tiene ese día, se usa su último día.")}</Text>}
    {days.length === 2 && days.every(day => day >= 28) && <Text style={[s.muted, { fontSize: 11, lineHeight: 16 }]}>{t("En meses cortos pueden coincidir; se mantienen las dos ocasiones.")}</Text>}
  </View>;
}
