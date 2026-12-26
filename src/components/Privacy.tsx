import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useLocale } from '../state/LocaleProvider';
import { policy } from '../i18n/privacy';
import { Card, Icon, Text, useTheme } from './ui';

export function Privacy() {
  const { language } = useLocale();
  const { C, s } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const { title, sections } = policy[language];
  return <Card>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      onPress={() => setExpanded(!expanded)} style={s.between}>
      <Text style={s.sectionTitle}>{title}</Text>
      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} color={C.accent} />
    </Pressable>
    {expanded && <>
      {sections.map(([label, detail]) => <View key={label} style={{ marginTop: 18, gap: 6 }}>
        <Text style={{ fontWeight: '600' }}>{label}</Text>
        <Text selectable style={[s.muted, { lineHeight: 20 }]}>{detail}</Text>
      </View>)}
      <Text accessibilityRole="link" style={[s.link, { paddingVertical: 12 }]}
        onPress={() => void Linking.openURL('https://openai.com/policies/privacy-policy/')}>OpenAI ↗</Text>
    </>}
  </Card>;
}
