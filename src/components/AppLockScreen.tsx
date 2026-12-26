import { useEffect, useState } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppLock } from '../state/AppLockProvider';
import { useLocale } from '../state/LocaleProvider';
import { Button, FONT, Text, useTheme } from './ui';
export function AppLockScreen({ visible }: { visible: boolean }) {
  return <Modal visible={visible} animationType="none" presentationStyle="fullScreen" onRequestClose={() => {}}>{visible && <LockContents />}</Modal>;
}
function LockContents() {
  const lock = useAppLock(); const { t } = useLocale(); const { C, s } = useTheme(); const insets = useSafeAreaInsets(); const [pin, setPin] = useState(''); const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (lock.retryAt <= Date.now()) return; const refresh = setTimeout(() => setNow(Date.now()), 0); const timer = setInterval(() => setNow(Date.now()), 1000); return () => { clearTimeout(refresh); clearInterval(timer); }; }, [lock.retryAt]);
  const seconds = Math.max(0, Math.ceil((lock.retryAt - now) / 1000));
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding" enabled={Platform.OS === 'ios'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 32, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}>
    <Image source={require('../../assets/icon.png')} style={{ width: 70, height: 70, borderRadius: 22, alignSelf: 'center', marginBottom: 24 }} />
    <Text style={[s.title, { fontSize: 32, textAlign: 'center' }]}>{t('FinanceW')}</Text>
    {!lock.ready ? <View style={{ gap: 18, marginTop: 22 }}><Text style={[s.muted, { textAlign: 'center' }]}>{t(lock.loadError ? 'No se pudo abrir la configuración de seguridad.' : 'Abriendo…')}</Text>{lock.loadError && <Button onPress={() => { void lock.reload(); }}>{t('Reintentar')}</Button>}</View> : lock.enabled ? <>
      <Text style={[s.muted, { textAlign: 'center', marginTop: 10, marginBottom: 28 }]}>{t(lock.hasPin ? 'Introduce tu PIN para entrar' : 'Desbloquea con tu huella')}</Text>
      {lock.hasPin && <TextInput accessibilityLabel={t('PIN de 4 dígitos')} secureTextEntry keyboardType="number-pad" maxLength={4} editable={!lock.busy} value={pin} onChangeText={value => { setPin(value.replace(/\D/g, '')); lock.clearError(); }} placeholder="••••" placeholderTextColor={C.muted} autoComplete="off" textContentType="none" style={{ fontFamily: FONT, color: C.ink, backgroundColor: C.surface, padding: 20, borderRadius: 20, fontSize: 30, textAlign: 'center', letterSpacing: 14 }} />}
      {!!lock.error && <Text accessibilityRole="alert" style={{ color: C.danger, textAlign: 'center', marginTop: 16 }}>{lock.error}</Text>}
      {lock.hasPin && seconds > 0 && <Text style={[s.muted, { textAlign: 'center', marginTop: 16 }]}>{t('Espera {seconds} s', { seconds })}</Text>}
      <View style={{ gap: 14, marginTop: 24 }}>{lock.hasPin && <Button disabled={lock.busy || pin.length !== 4 || seconds > 0} onPress={() => { Keyboard.dismiss(); void lock.unlockPin(pin).then(success => { if (!success) setPin(''); }); }}>{t(lock.busy ? 'Verificando…' : 'Entrar')}</Button>}{lock.biometrics && <Button secondary={lock.hasPin} disabled={lock.busy} onPress={() => { void lock.unlockBiometric(); }}>{t('Usar huella')}</Button>}</View>
    </> : null}
  </ScrollView></KeyboardAvoidingView>;
}
