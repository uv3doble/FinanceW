import { useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import { useAppLock } from '../state/AppLockProvider';
import { useTutorial } from '../state/TutorialProvider';
import { useLocale } from '../state/LocaleProvider';
import { Button, Card, FONT, Icon, Text, useTheme } from './ui';
type Action = 'enable' | 'change' | 'remove-pin' | 'biometrics';
export function SecuritySettings() {
  const lock = useAppLock(); const { active: tutorialActive } = useTutorial(); const { t } = useLocale(); const { C, s } = useTheme();
  const [action, setAction] = useState<Action | null>(null); const [pin, setPin] = useState(''); const [next, setNext] = useState(''); const [confirm, setConfirm] = useState(''); const [biometricValue, setBiometricValue] = useState(false);
  function start(value: Action, biometric = false) { setAction(value); setPin(''); setNext(''); setConfirm(''); setBiometricValue(biometric); lock.clearError(); }
  function pinInput(label: string, value: string, onChange: (value: string) => void) { return <TextInput accessibilityLabel={t(label)} secureTextEntry value={value} onChangeText={text => { onChange(text.replace(/\D/g, '')); lock.clearError(); }} keyboardType="number-pad" autoComplete="off" textContentType="none" maxLength={4} editable={!lock.busy} placeholder={t(label)} placeholderTextColor={C.muted} style={{ fontFamily: FONT, fontSize: 17, color: C.ink, backgroundColor: C.bg, borderRadius: 15, padding: 16 }} />; }
  const needsNewPin = action === 'enable' || action === 'change';
  return <Card><View style={[s.row, { gap: 10 }]}><Icon name="lock-closed-outline" color={C.accent} /><Text style={s.sectionTitle}>{t('Seguridad')}</Text></View>
    <Text style={[s.muted, { fontSize: 12, lineHeight: 18, marginTop: 12 }]}>{t('Elige PIN, huella o ambos. Se bloquea al dejar la app en segundo plano.')}</Text>
    <View style={[s.between, { minHeight: 65, gap: 12 }]}><Text style={{ flex: 1, fontSize: 14 }}>{t('PIN de 4 dígitos')}</Text><Switch accessibilityLabel={t('Usar PIN de 4 dígitos')} value={lock.hasPin} disabled={lock.busy || tutorialActive} onValueChange={enabled => start(enabled ? 'enable' : 'remove-pin')} trackColor={{ false: C.track, true: C.accent }} thumbColor={lock.hasPin ? C.onAccent : C.muted} /></View>
    <View style={[s.between, { minHeight: 65, gap: 12 }]}><Text style={{ flex: 1, fontSize: 14 }}>{t('Huella')}</Text><Switch accessibilityLabel={t('Usar huella')} value={lock.biometrics} disabled={lock.busy || tutorialActive || (!lock.supported && !lock.biometrics)} onValueChange={enabled => {
      if (lock.hasPin) start('biometrics', enabled);
      else { setAction(null); setPin(''); setNext(''); setConfirm(''); void lock.configure('biometrics', '', undefined, undefined, enabled); }
    }} trackColor={{ false: C.track, true: C.accent }} thumbColor={lock.biometrics ? C.onAccent : C.muted} /></View>
    {!lock.supported && <Text style={[s.muted, { fontSize: 12, lineHeight: 18, marginBottom: 14 }]}>{t('Configura una huella o biometría de seguridad alta en tu teléfono.')}</Text>}
    {lock.hasPin && <Button secondary disabled={lock.busy || tutorialActive} onPress={() => start('change')}>{t('Cambiar PIN')}</Button>}
    {action && <View style={{ marginTop: 18, gap: 12 }}><Text style={{ fontSize: 15, fontWeight: '500' }}>{t(action === 'enable' ? 'Crea tu PIN' : action === 'change' ? 'Cambiar PIN' : action === 'remove-pin' ? 'Desactivar PIN' : 'Configurar huella')}</Text>
      {lock.hasPin && pinInput('PIN actual', pin, setPin)}
      {needsNewPin && <>{pinInput('Nuevo PIN de 4 dígitos', next, setNext)}{pinInput('Repite el PIN', confirm, setConfirm)}</>}
      {!lock.hasPin && lock.biometrics && <Text style={[s.muted, { fontSize: 12 }]}>{t('Confirma con tu huella para guardar el cambio.')}</Text>}
      <Button disabled={lock.busy || (lock.hasPin && pin.length !== 4) || (needsNewPin && (next.length !== 4 || confirm.length !== 4))} onPress={() => { void lock.configure(action, pin, next, confirm, biometricValue).then(success => { if (success) { setAction(null); setPin(''); setNext(''); setConfirm(''); } }); }}>{t(lock.busy ? 'Guardando…' : 'Guardar seguridad')}</Button><Button secondary disabled={lock.busy} onPress={() => { setAction(null); setPin(''); setNext(''); setConfirm(''); lock.clearError(); }}>{t('Cancelar')}</Button>
    </View>}
    {!!lock.error && <Text accessibilityRole="alert" style={{ color: C.danger, fontSize: 12, marginTop: 14 }}>{lock.error}</Text>}
  </Card>;
}
