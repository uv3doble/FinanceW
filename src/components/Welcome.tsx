import { useState } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseMoney } from '../domain/finance';
import { useFinance } from '../state/FinanceProvider';
import { useLocale } from '../state/LocaleProvider';
import { useTutorial } from '../state/TutorialProvider';
import { FadeContent } from './Motion';
import { AppearancePicker } from './AppearancePicker';
import { LanguagePicker } from './LanguagePicker';
import { Button, FONT, Icon, Text, useTheme } from './ui';

export function Welcome() {
  const { C, s } = useTheme(); const { t } = useLocale(); const { dispatch } = useFinance(); const { start } = useTutorial(); const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<'welcome' | 'setup'>('welcome'); const [currency, setCurrency] = useState('DOP'); const [initial, setInitial] = useState(''); const [error, setError] = useState('');
  function begin() {
    try {
      const amount = !initial.trim() || /^0([.,]0{1,2})?$/.test(initial.trim()) ? 0 : parseMoney(initial);
      if (dispatch({ type: 'setup', initial: amount, currency })) { Keyboard.dismiss(); start(); }
    } catch (error) { setError(error instanceof Error ? error.message : 'Revisa el saldo.'); }
  }
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding" enabled={Platform.OS === 'ios'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 28, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 30 }}>
    <Image source={require('../../assets/icon.png')} style={{ width: 68, height: 68, borderRadius: 20 }} />
    <FadeContent changeKey={phase}><Text style={[s.title, { fontSize: 36, marginTop: 28, lineHeight: 43 }]}>{t(phase === 'welcome' ? 'Bienvenido a FinanceW.' : 'Tu punto de partida')}</Text>
      <Text style={[s.muted, { marginTop: 12, lineHeight: 22 }]}>{t(phase === 'welcome' ? 'Tu dinero, en un solo lugar.' : 'Elige tu moneda y el dinero que tienes hoy.')}</Text>
      {phase === 'welcome' ? <View style={{ marginTop: 24, gap: 18 }}><LanguagePicker compact /><AppearancePicker compact /></View> : <>
        <Text style={{ color: C.muted, fontSize: 13, marginTop: 30, marginBottom: 11 }}>{t('Moneda')}</Text><View style={[s.row, { gap: 10 }]}>{['DOP', 'USD', 'EUR'].map(value => <View key={value} style={{ flex: 1 }}><Button secondary={currency !== value} onPress={() => setCurrency(value)}>{value}</Button></View>)}</View>
        <Text style={{ color: C.muted, fontSize: 13, marginTop: 25, marginBottom: 11 }}>{t('Saldo inicial')}</Text><TextInput accessibilityLabel={t('Saldo inicial')} value={initial} onChangeText={value => { setInitial(value); setError(''); }} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={C.muted} maxLength={13} style={{ backgroundColor: C.surface, color: C.ink, fontFamily: FONT, fontSize: 32, padding: 20, borderRadius: 22 }} />
        {!!error && <Text accessibilityRole="alert" style={{ color: C.danger, marginTop: 15 }}>{t(error)}</Text>}
      </>}
    </FadeContent>
    <View style={{ flex: 1, minHeight: 32 }} />
    <View style={{ gap: 10 }}><Button onPress={phase === 'welcome' ? () => setPhase('setup') : begin}>{t(phase === 'welcome' ? 'Continuar' : 'Comenzar tutorial')}</Button>{phase === 'setup' && <Button secondary onPress={() => setPhase('welcome')}>{t('Anterior')}</Button>}</View>
    <View style={[s.row, { justifyContent: 'center', gap: 6, marginTop: 20 }]}><Icon name="lock-closed-outline" color={C.muted} size={14} /><Text style={{ color: C.muted, fontSize: 12 }}>{t('Datos guardados en tu teléfono')}</Text></View>
  </ScrollView></KeyboardAvoidingView>;
}
