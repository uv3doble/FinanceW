import { useRef, useState } from 'react';
import { Alert, Keyboard, Platform, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useFinance } from '../state/FinanceProvider';
import { useAppLock } from '../state/AppLockProvider';
import { useTutorial } from '../state/TutorialProvider';
import { useLocale } from '../state/LocaleProvider';
import { createBackupPayload, MAX_BACKUP_CHARS, type BackupPayload } from '../domain/backup';
import { openBackup, sealBackup } from '../security/backupCrypto';
import { nativeBackupCrypto } from '../security/nativeBackup';
import { Button, Card, FONT, Icon, Text, useTheme } from './ui';
type Mode = 'phone' | 'share' | 'restore';
export function BackupSettings() {
  const { data, restore, close } = useFinance(); const lock = useAppLock(); const { active: tutorialActive } = useTutorial(); const { t, locale } = useLocale(); const { C, s } = useTheme();
  const [mode, setMode] = useState<Mode | null>(null); const [password, setPassword] = useState(''); const [confirm, setConfirm] = useState(''); const [fileContent, setFileContent] = useState(''); const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<BackupPayload | null>(null); const [busy, setBusy] = useState(false); const working = useRef(false); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  function reset(next: Mode | null) { setMode(next); setPassword(''); setConfirm(''); setFileContent(''); setFileName(''); setPreview(null); setError(''); setMessage(''); }
  function report(error: unknown) { const text = error instanceof Error ? error.message : 'No se pudo completar la copia.'; if (!/cancel|canceled|cancelled/i.test(text)) setError(t(text)); }
  async function select() {
    if (working.current) return; working.current = true; setBusy(true); reset(null);
    let cached: File | undefined;
    // Android grants access to the selected document. Expo Go can deny access to
    // the separate, unscoped cache path created by DocumentPicker.
    const copyToCacheDirectory = Platform.OS === 'ios';
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory });
      if (result.canceled) return;
      const asset = result.assets[0];
      const file = asset.file ?? new File(asset.uri);
      if (copyToCacheDirectory && file instanceof File) cached = file;
      if ((asset.size ?? file.size ?? 0) > MAX_BACKUP_CHARS) throw Error('La copia es demasiado grande.');
      const content = await file.text();
      if (content.length > MAX_BACKUP_CHARS) throw Error('La copia es demasiado grande.');
      setFileContent(content);
      setFileName(asset.name);
      setMode('restore');
    } catch (e) {
      const tooLarge = e instanceof Error && e.message === 'La copia es demasiado grande.';
      setError(t(tooLarge ? 'La copia es demasiado grande.' : 'No se pudo leer el archivo. Vuelve a seleccionarlo desde Archivos.'));
    }
    finally { try { cached?.delete(); } catch {} working.current = false; setBusy(false); }
  }
  async function run() {
    if (working.current || !mode) return; working.current = true; setBusy(true); setError(''); setMessage('');
    try {
      if (!lock.isUnlocked()) throw Error('Desbloquea FinanceW para continuar.');
      if (mode === 'restore') {
        const payload = await openBackup(fileContent, password, nativeBackupCrypto);
        Keyboard.dismiss();
        setPreview(payload);
        setPassword('');
        return;
      }
      if (password !== confirm) throw Error('Las contraseñas no coinciden.');
      const encrypted = await sealBackup(createBackupPayload(data), password, nativeBackupCrypto);
      const name = `FinanceW-${new Date().toISOString().replace(/[:.]/g, '-')}.financew`;
      if (mode === 'phone' && Platform.OS !== 'web') {
        const directory = await Directory.pickDirectoryAsync(); const file = directory.createFile(name, 'application/octet-stream');
        try { await file.write(encrypted); } catch (e) { try { file.delete(); } catch {} throw e; }
        reset(null); setMessage(t('Copia guardada en la carpeta elegida.'));
      } else {
        if (!await Sharing.isAvailableAsync()) throw Error('No hay aplicaciones disponibles para compartir la copia.');
        const file = new File(Paths.cache, name); file.create(); await file.write(encrypted);
        await Sharing.shareAsync(file.uri, { mimeType: 'application/octet-stream', dialogTitle: t('Guardar o compartir copia'), UTI: 'public.data' });
        reset(null); setMessage(t('Copia enviada al selector. Comprueba que se haya guardado en el destino.'));
      }
    } catch (e) { report(e); }
    finally { working.current = false; setBusy(false); }
  }
  function confirmRestore() {
    if (!preview || !lock.isUnlocked()) return;
    Alert.alert(t('Restaurar copia'), t('Se reemplazarán los datos actuales por los de esta copia. Tu PIN y huella se mantienen. ¿Continuar?'), [
      { text: t('Cancelar'), style: 'cancel' },
      { text: t('Restaurar'), style: 'destructive', onPress: () => {
        if (!lock.isUnlocked()) { setError(t('Desbloquea FinanceW para continuar.')); return; }
        if (restore(preview.ledger)) { reset(null); close(); router.replace('/'); }
      } },
    ]);
  }
  const passwordInput = (label: string, value: string, change: (value: string) => void) => <TextInput accessibilityLabel={t(label)} value={value} onChangeText={change} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={128} editable={!busy} placeholder={t(label)} placeholderTextColor={C.muted} style={{ fontFamily: FONT, color: C.ink, backgroundColor: C.bg, borderRadius: 15, fontSize: 15, padding: 16 }} />;
  return <Card><View style={[s.row, { gap: 10, marginBottom: 18 }]}><Icon name="cloud-upload-outline" color={C.accent} /><Text style={s.sectionTitle}>{t('Copia de seguridad')}</Text></View>
    {mode !== 'restore' && <View style={{ gap: 12 }}><Button secondary disabled={busy || tutorialActive} onPress={() => reset('phone')}>{t('Guardar en el teléfono')}</Button><Button secondary disabled={busy || tutorialActive} onPress={() => reset('share')}>{t('Guardar en la nube o compartir')}</Button><Button secondary disabled={busy || tutorialActive} onPress={() => { void select(); }}>{t('Restaurar')}</Button></View>}
    {!mode && <Text style={[s.muted, { fontSize: 12, lineHeight: 18, marginTop: 14 }]}>{t('Archivo cifrado con contraseña. Incluye movimientos, programados, categorías y metas.')}</Text>}
    {mode && <View style={{ gap: 12, marginTop: 20 }}><Text style={{ fontSize: 15, fontWeight: '500' }}>{t(mode === 'restore' ? 'Restaurar copia' : 'Protege tu copia')}</Text>
      {!!fileName && <Text numberOfLines={2} style={[s.muted, { fontSize: 12 }]}>{fileName}</Text>}
      {!preview && <>{mode === 'restore' && <Text style={[s.muted, { fontSize: 12, lineHeight: 18 }]}>{t('Introduce la contraseña que elegiste al guardar esta copia.')}</Text>}{passwordInput('Contraseña de la copia', password, setPassword)}{mode !== 'restore' && <>{passwordInput('Repite la contraseña', confirm, setConfirm)}<Text style={[s.muted, { fontSize: 12, lineHeight: 18 }]}>{t('Mínimo 8 caracteres. Guarda esta contraseña: la necesitarás para restaurar, incluso en otro teléfono.')}</Text></>}<Button disabled={busy || password.length < 8 || (mode !== 'restore' && confirm.length < 8)} onPress={() => { void run(); }}>{t(busy ? 'Procesando…' : mode === 'restore' ? 'Abrir copia' : 'Crear copia')}</Button></>}
      {preview && <><Text style={[s.muted, { fontSize: 12, lineHeight: 19 }]}>{new Date(preview.createdAt).toLocaleString(locale)} · {preview.ledger.currency}</Text><Text style={{ fontSize: 13 }}>{t('{transactions} movimientos · {goals} metas', { transactions: preview.ledger.transactions.length, goals: preview.ledger.goals.length })}</Text><Button onPress={confirmRestore}>{t('Restaurar esta copia')}</Button></>}
      <Button secondary disabled={busy} onPress={() => reset(null)}>{t('Cancelar')}</Button>
    </View>}
    {!!error && <Text accessibilityRole="alert" style={{ color: C.danger, fontSize: 12, lineHeight: 18, marginTop: 14 }}>{error}</Text>}
    {!!message && <Text accessibilityRole="alert" style={{ color: C.accent, fontSize: 12, lineHeight: 18, marginTop: 14 }}>{message}</Text>}
  </Card>;
}
