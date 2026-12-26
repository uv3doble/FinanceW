import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { money } from '../domain/finance';
import { categoryFor, type Entry, type Rule } from '../domain/ledger';
import { scheduleAgenda } from '../domain/reporting';
import { useFinance } from '../state/FinanceProvider';
import { useLocale } from '../state/LocaleProvider';
import { TutorialTarget, useTutorial } from '../state/TutorialProvider';
import { useLocalDay } from '../state/useLocalDay';
import { Button, Card, Icon, Section, Text, useTheme } from './ui';
import { themedCategory } from './theme';

export function Agenda({ focused, reveal }: { focused: boolean; reveal: (delta: number) => void }) {
  const { data, open } = useFinance();
  const { t, locale, categoryName } = useLocale();
  const { C, s } = useTheme();
  const tour = useTutorial();
  const today = useLocalDay();
  const [limit, setLimit] = useState(10);
  const { upcoming, posted, history } = useMemo(() => scheduleAgenda(data, today), [data, today]);

  function row(item: Entry | Rule, date: string) {
    const future = 'frequency' in item;
    const cancelled = !future && item.status === 'cancelled';
    const category = categoryFor(data, item);
    const { icon, color } = themedCategory(category, C);
    const name = item.note || (future ? item.name : item.title);
    const label = name && name !== item.category ? name : categoryName(category);
    const when = new Date(date + 'T12:00:00').toLocaleDateString(locale, {
      day: 'numeric', month: 'short', year: 'numeric',
    });
    const status = future ? t('Programado') : cancelled ? t('No ocurrió') : t('Registrado');
    const income = item.kind === 'income';
    return (
      <Pressable key={item.id} accessibilityRole="button" disabled={tour.active}
        onPress={() => open(future ? `edit-rule:${item.id}` : `edit-entry:${item.id}`)}
        style={({ pressed }) => ({ opacity: pressed || cancelled ? 0.6 : 1, marginBottom: 10 })}>
        <Card style={{ ...s.row, gap: 12, padding: 15 }}>
          <Icon name={icon} color={color} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text numberOfLines={2} style={{ fontWeight: '500' }}>{label}</Text>
            <Text style={[s.muted, { fontSize: 11 }]}>{when} · {status}</Text>
          </View>
          <Text style={{ color: income ? C.accent : C.danger, fontWeight: '600', fontSize: 13,
            textDecorationLine: cancelled ? 'line-through' : 'none' }}>
            {income ? '+' : '−'}{money(item.amount, data.currency)}
          </Text>
          <Icon name="chevron-forward-outline" size={15} color={C.muted} />
        </Card>
      </Pressable>
    );
  }

  return <>
    <TutorialTarget id="review" enabled={focused} reveal={reveal}>
      <Card style={{ backgroundColor: C.soft, gap: 8 }}>
        <Text style={s.sectionTitle}>{t('Pagos y cobros automáticos')}</Text>
        <Text style={s.muted}>{t('Toca una fecha próxima para editar la programación o un registro para corregir solo esa ocasión.')}</Text>
      </Card>
    </TutorialTarget>
    {posted.length > 0 && <>
      <Section title={t('Hoy')} />
      {posted.map(entry => row(entry, entry.date))}
    </>}
    <Section title={t('Próximos')} />
    {upcoming.map(({ rule, date }) => row(rule, date))}
    {!upcoming.length && <Text style={s.muted}>{t('Crea un gasto o ingreso en Programados para verlo aquí.')}</Text>}
    {history.length > 0 && <>
      <Section title={t('Historial')} />
      {history.slice(0, limit).map(entry => row(entry, entry.date))}
      {history.length > limit && <Button secondary disabled={tour.active} onPress={() => setLimit(limit + 10)}>{t('Ver más')}</Button>}
    </>}
  </>;
}
