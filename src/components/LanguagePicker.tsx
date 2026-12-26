import { Pressable, View } from 'react-native';
import { languages } from '../i18n/locale';
import { useLocale } from '../state/LocaleProvider';
import { Icon, Text, useTheme } from './ui';

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { C, s } = useTheme(); const { language, setLanguage, t } = useLocale();
  return <View style={compact ? undefined : s.card}><Text style={s.sectionTitle}>{t('Idioma')}</Text><View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10, marginTop: 15 }}>{languages.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={item.name} accessibilityState={{ checked: language === item.id }} onPress={() => setLanguage(item.id)} style={{ flex: 1, minHeight: 56, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: language === item.id ? C.accent : C.line, backgroundColor: language === item.id ? C.soft : C.surface, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontSize: 15 }}>{item.name}</Text>{language === item.id && <Icon name="checkmark-circle" color={C.accent} size={19} />}</Pressable>)}</View></View>;
}
