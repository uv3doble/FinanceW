import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { getRandomBytes } from 'expo-crypto';
import { bytesToHex } from '@noble/hashes/utils.js';
import { Button, Card, Icon, Text, useTheme } from '../components/ui';
import { useLocale } from '../state/LocaleProvider';
import { useAppLock } from '../state/AppLockProvider';
import { nativeBackupCrypto } from '../security/nativeBackup';
import { collectFrames, unseal } from './pairing';
import { availableModels, connect } from './chatgpt';

export function ConnectChat({ done }: { done: (email: string) => void }) {
  const { t } = useLocale();
  const { C, s } = useTheme();
  const { locked } = useAppLock();
  const [code] = useState(() => bytesToHex(getRandomBytes(6)).toUpperCase());
  const [permission, request] = useCameraPermissions();
  const [scan, setScan] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const collect = useRef(collectFrames());
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function start() {
    setError(''); setStatus('');
    if (!permission?.granted && !(await request()).granted) {
      setError(t('Permite el acceso a la cámara para leer el QR.'));
      return;
    }
    collect.current = collectFrames();
    setScan(true);
  }

  async function receive(value: string) {
    if (pending.current || locked) return;
    const part = collect.current(value);
    if (!part) return;
    setStatus(t('Leyendo QR') + ' · ' + part.received + ' / ' + part.count);
    if (!part.sealed) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setScan(false); setStatus('');
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const session = await unseal(code, part.salt, part.sealed, nativeBackupCrypto);
      await availableModels(controller.signal, session);
      const email = await connect(session, controller.signal);
      done(email);
    } catch {
      setError(t('No se pudo conectar. Revisa tu conexión y genera otro QR con el código de esta pantalla.'));
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setBusy(false);
    }
  }

  return <ScrollView contentContainerStyle={{ gap: 15, padding: 22 }}>
    <Card style={{ gap: 14 }}>
      <Icon name="shield-checkmark-outline" color={C.accent} size={30} />
      <Text style={s.sectionTitle}>{t('Usa tu plan de ChatGPT')}</Text>
      <Text style={s.muted}>{t('Abre esta dirección en el PC donde ejecutas FinanceW. Escribe el código e inicia sesión en OpenAI.')}</Text>
      <Text selectable style={{ fontWeight: '500' }}>http://127.0.0.1:8787</Text>
      <View style={{ backgroundColor: C.soft, borderRadius: 16, padding: 16 }}>
        <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 24, fontWeight: '600', textAlign: 'center', letterSpacing: 2 }}>{code.match(/.{4}/g)?.join(' ')}</Text>
      </View>
      <Text style={{ fontSize: 13, color: C.muted }}>{t('No compartas el código. Mantén la cámara sobre el QR hasta que termine de leerlo.')}</Text>
      {scan && !locked && <View style={{ overflow: 'hidden', borderRadius: 16, aspectRatio: 1 }}>
        <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => void receive(data)}
          onMountError={() => { setScan(false); setError(t('No se pudo abrir la cámara.')); }} />
      </View>}
      {!!status && <Text accessibilityLiveRegion="polite">{status}</Text>}
      {!!error && <Text accessibilityRole="alert" style={{ color: C.danger }}>{error}</Text>}
      {permission && !permission.granted && !permission.canAskAgain
        ? <Button onPress={() => void Linking.openSettings()}>{t('Abrir ajustes')}</Button>
        : <Button disabled={busy} onPress={() => scan ? setScan(false) : void start()}>{t(busy ? 'Conectando…' : scan ? 'Detener cámara' : 'Escanear QR')}</Button>}
    </Card>
    <Text style={s.muted}>{t('Si la página no abre, inicia el conector en el PC con npm run conectar. Solo lo necesitas para vincular tu cuenta.')}</Text>
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://code.claude.com/docs/en/legal-and-compliance')} style={{ paddingVertical: 12 }}>
      <Text style={s.muted}>{t('Claude no permite iniciar sesión con una suscripción personal en FinanceW. Ver condiciones de Anthropic.')} ↗</Text>
    </Pressable>
  </ScrollView>;
}
