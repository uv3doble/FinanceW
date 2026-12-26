import { useLocale } from '../state/LocaleProvider';
import { Pressable, View } from 'react-native';
import { THEMES } from './theme';
import { Icon, Text, useTheme } from './ui';

export function AppearancePicker({ compact = false }: { compact?: boolean }) {
  const { t } = useLocale();
  const { C, s, themeId, setTheme } = useTheme();
  return <View style={s.card}><Text style={s.sectionTitle}>{t("Apariencia")}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 17 }}>{THEMES.map(theme => {
    const selected = theme.id === themeId; const colors = theme.colors;
    return <Pressable key={theme.id} accessibilityRole="radio" accessibilityLabel={t('Tema {name}', { name: t(theme.name) })} accessibilityState={{ checked: selected }} onPress={() => setTheme(theme.id)} style={({ pressed }) => ({ width: compact ? '29%' : '47%', flexGrow: 1, borderRadius: 17, padding: compact ? 6 : 10, borderWidth: 1.5, borderColor: selected ? C.accent : C.line, backgroundColor: C.surface, opacity: pressed ? 0.7 : 1 })}>
      <View accessible={false} style={{ backgroundColor: colors.bg, borderRadius: 11, padding: compact ? 6 : 10, height: compact ? 54 : 67, gap: 6 }}><View style={{ backgroundColor: colors.soft, height: 18, borderRadius: 5, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, justifyContent: 'space-between' }}><View style={{ height: 3, width: '44%', backgroundColor: colors.ink, borderRadius: 2 }} /><View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: colors.accent }} /></View><View style={{ flexDirection: 'row', gap: 5 }}><View style={{ flex: 1, height: 18, borderRadius: 5, backgroundColor: colors.surface }} /><View style={{ flex: 1, height: 18, borderRadius: 5, backgroundColor: colors.surface }} /></View></View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 3, marginTop: compact ? 3 : 9, minHeight: compact ? 26 : 30 }}><Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 12, fontWeight: selected ? '600' : '400', flexShrink: 1 }}>{t(theme.name)}</Text>{selected && <Icon name="checkmark-circle" color={C.accent} size={17} />}</View>
    </Pressable>;
  })}</View></View>;
}
