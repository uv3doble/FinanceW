import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { money } from '../domain/finance';
import { nextRuleDate } from '../domain/ledger';
import { scheduleCommand } from '../domain/scheduleCommand';
import { useFinance } from '../state/FinanceProvider';
import { useLocale } from '../state/LocaleProvider';
import { useLocalDay } from '../state/useLocalDay';
import { Button, Card, FONT, Icon, Text, useTheme } from './ui';

export function ScheduleDictation() {
  const { data, dispatch } = useFinance();
  const { t, locale } = useLocale();
  const { C, s } = useTheme();
  const today = useLocalDay();
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState('');
  const proposal = scheduleCommand(text, data.rules);
  const rule = proposal?.matches.length === 1 ? proposal.matches[0] : undefined;
  const next = rule && nextRuleDate(rule, today, data.transactions);
  const format = (value: number) => money(value, data.currency);

  function confirm() {
    if (!rule || !proposal) return;
    const success = dispatch({
      type: 'edit-rule', id: rule.id, name: rule.name, amount: proposal.after,
      category: rule.category, categoryId: rule.categoryId,
    });
    if (success) {
      setSaved(t('Nuevo monto de {name}: {amount}', { name: rule.name, amount: format(proposal.after) }));
      setExpanded(false);
      setText('');
    }
  }

  return <View style={{ marginTop: 12, gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => {
      setExpanded(!expanded);
      setSaved('');
      setText('');
    }} style={[s.row, { minHeight: 46, gap: 8, justifyContent: 'center' }]}>
      <Icon name={expanded ? 'close-outline' : 'mic-outline'} color={C.accent} size={19} />
      <Text style={{ color: C.accent, fontWeight: '500' }}>{t(expanded ? 'Cerrar dictado' : 'Dictar cambio de monto')}</Text>
    </Pressable>
    {saved !== '' && <Text accessibilityLiveRegion="polite" style={s.muted}>{saved}</Text>}
    {expanded && <Card style={{ gap: 12 }}>
      <Text style={s.muted}>{t('Usa el micrófono del teclado. Di el nombre del movimiento, el monto actual y el nuevo.')}</Text>
      <TextInput autoFocus value={text} onChangeText={setText} accessibilityLabel={t('Cambio de monto')}
        maxLength={180} placeholder={t('Dicta el cambio de monto')} placeholderTextColor={C.muted}
        style={{ color: C.ink, fontFamily: FONT, minHeight: 52, padding: 12, borderRadius: 12, backgroundColor: C.bg }} />
      {text.trim() !== '' && !rule && <Text accessibilityLiveRegion="polite" style={s.muted}>
        {t(!proposal ? 'Indica el monto actual y el nuevo con cifras.'
          : proposal.matches.length ? 'Hay varias coincidencias. Elige la programación en la lista.'
            : 'Revisa el nombre y el monto actual de la programación activa.')}
      </Text>}
      {rule && proposal && next && <>
        <Text style={{ fontWeight: '500' }}>{rule.name} · {t(rule.kind === 'income' ? 'Ingreso' : 'Gasto')}</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 19, fontWeight: '600' }}>
          {format(proposal.before)} → {format(proposal.after)}
        </Text>
        <Text style={s.muted}>{t('Aplicar desde')} · {new Date(next + 'T12:00:00').toLocaleDateString(locale)}</Text>
        <Button onPress={confirm}>{t('Confirmar cambio')}</Button>
      </>}
    </Card>}
  </View>;
}
