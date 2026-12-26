import { useLocale } from '../state/LocaleProvider';
import { Pressable, View } from 'react-native';
import type { Category } from '../domain/ledger';
import { Icon, Text, useTheme } from './ui';
import { themedCategory } from './theme';

export function CategoryPicker({ categories, selected, onSelect }: { categories: Category[]; selected: string; onSelect: (id: string) => void }) {
  const { C } = useTheme(); const { categoryName, t } = useLocale();

  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>{categories.map(category => themedCategory(category, C)).map(category => <Pressable key={category.id} accessibilityRole="button" accessibilityLabel={t('Categoría {name}', { name: categoryName(category) })} accessibilityState={{ selected: selected === category.id }} onPress={() => onSelect(category.id)} style={({ pressed }) => ({ width: '31%', minHeight: 90, paddingVertical: 12, paddingHorizontal: 5, borderRadius: 17, alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: selected === category.id ? C.accent : C.line, backgroundColor: selected === category.id ? C.soft : C.surface, opacity: pressed ? 0.7 : 1 })}><View style={{ width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: `${category.color}18` }}><Icon name={category.icon} color={category.color} size={22} /></View><Text style={{ fontSize: 12, textAlign: 'center', color: C.ink, fontWeight: selected === category.id ? '600' : '400' }}>{categoryName(category)}</Text></Pressable>)}</View>;
}
