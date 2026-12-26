import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { getRandomBytesAsync } from 'expo-crypto';
import { bytesToHex } from '@noble/hashes/utils.js';
import { derivePin, failedAttempt, readLockConfig, sameHash, validPin, type LockConfig } from '../security/pin';
import { useLocale } from './LocaleProvider';
import { AppLockScreen } from '../components/AppLockScreen';
const KEY = 'savia.app-lock.v1';
const STORE_OPTIONS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
type AppLockContext = {
  ready: boolean; locked: boolean; enabled: boolean; hasPin: boolean; biometrics: boolean; supported: boolean; busy: boolean; error: string; loadError: boolean;
  isUnlocked: () => boolean; retryAt: number; reload: () => Promise<void>; clearError: () => void;
  unlockPin: (pin: string) => Promise<boolean>; unlockBiometric: () => Promise<boolean>;
  configure: (action: 'enable' | 'change' | 'disable' | 'remove-pin' | 'biometrics', pin: string, nextPin?: string, confirm?: string, biometricValue?: boolean) => Promise<boolean>;
};
const Context = createContext<AppLockContext | null>(null);
export function AppLockProvider({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const [config, setConfig] = useState<LockConfig | null>(null); const configRef = useRef(config);
  const [ready, setReady] = useState(false); const [locked, setLocked] = useState(true); const [entered, setEntered] = useState(false);
  const [loadError, setLoadError] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const working = useRef(false); const session = useRef(false);
  const [supported, setSupported] = useState(false); const mounted = useRef(true); const epoch = useRef(0);
  const [active, setActive] = useState(AppState.currentState !== 'background'); const foreground = useRef(AppState.currentState);
  const invalidate = useCallback(() => { epoch.current++; }, []);
  const clearError = useCallback(() => setError(''), []);
  const checkSupport = useCallback(async () => {
    try { return await LocalAuthentication.hasHardwareAsync() && await LocalAuthentication.isEnrolledAsync() && (Platform.OS !== 'android' || await LocalAuthentication.getEnrolledLevelAsync() === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG); } catch { return false; }
  }, []);
  const reload = useCallback(async () => {
    setLoadError(false); setError('');
    try {
      const next = readLockConfig(await SecureStore.getItemAsync(KEY, STORE_OPTIONS));
      if (!mounted.current) return;
      configRef.current = next; setConfig(next); setLocked(!!next); setEntered(!next); session.current = !next; setReady(true);
    } catch { if (mounted.current) { setReady(false); setLoadError(true); setError(t('No se pudo abrir la configuración de seguridad.')); } }
  }, [t]);
  useEffect(() => {
    mounted.current = true; const loading = setTimeout(() => { void reload(); }, 0);
    void checkSupport().then(value => { if (mounted.current) setSupported(value); });
    const listener = AppState.addEventListener('change', state => {
      foreground.current = state; setActive(state === 'active');
      if (state === 'background' || (state === 'inactive' && !working.current)) {
        invalidate(); if (configRef.current) session.current = false; if (configRef.current) setLocked(true);
        if (Platform.OS === 'android') void LocalAuthentication.cancelAuthenticate().catch(() => {});
      }
      if (state === 'active') void checkSupport().then(value => { if (mounted.current) setSupported(value); });
    });
    return () => { mounted.current = false; invalidate(); clearTimeout(loading); listener.remove(); };
    // Language changes must not reload the lock configuration or lock an active session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkSupport, invalidate]);
  const persist = useCallback(async (next: LockConfig | null) => {
    if (next) await SecureStore.setItemAsync(KEY, JSON.stringify(next), STORE_OPTIONS); else await SecureStore.deleteItemAsync(KEY, STORE_OPTIONS);
    if (mounted.current) { configRef.current = next; setConfig(next); }
  }, []);
  const execute = useCallback(async (operation: (ticket: number) => Promise<boolean>) => {
    if (working.current || foreground.current === 'background' || foreground.current === 'inactive') return false;
    working.current = true; setBusy(true); setError('');
    try { return await operation(epoch.current); }
    catch (e) { if (mounted.current) setError(t(e instanceof Error ? e.message : 'No se guardó la seguridad. Inténtalo de nuevo.')); return false; }
    finally { working.current = false; if (mounted.current) setBusy(false); }
  }, [t]);
  const currentTicket = useCallback((ticket: number) => mounted.current && ticket === epoch.current && foreground.current !== 'background' && foreground.current !== 'inactive', []);
  const verify = useCallback(async (pin: string, ticket: number) => {
    const current = configRef.current;
    if (!current?.pin || !validPin(pin)) throw Error('El PIN debe tener 4 dígitos.');
    if (current.retryAt > Date.now()) throw Error('Demasiados intentos. Espera antes de volver a probar.');
    const hash = await derivePin(pin, current.pin.salt);
    if (!currentTicket(ticket)) return false;
    if (!sameHash(hash, current.pin.hash)) { await persist(failedAttempt(current, Date.now())); throw Error('PIN incorrecto.'); }
    await persist({ ...current, failures: 0, retryAt: 0 }); return currentTicket(ticket);
  }, [currentTicket, persist]);
  const unlockPin = useCallback((pin: string) => execute(async ticket => {
    if (!await verify(pin, ticket)) return false;
    session.current = true; setLocked(false); setEntered(true); return true;
  }), [execute, verify]);
  const authenticateBiometric = useCallback(async (ticket: number, message: string) => {
    if (!await checkSupport()) throw Error('Configura una huella o biometría de seguridad alta en tu teléfono.');
    if (!currentTicket(ticket)) return false;
    const result = await LocalAuthentication.authenticateAsync({ promptMessage: message, cancelLabel: t('Cancelar'), disableDeviceFallback: true, fallbackLabel: '', biometricsSecurityLevel: 'strong' });
    if (!currentTicket(ticket)) return false;
    if (!result.success) {
      if (!['user_cancel', 'app_cancel', 'system_cancel'].includes(result.error)) throw Error(configRef.current?.pin ? 'No se pudo verificar tu identidad. Usa tu PIN.' : 'No se pudo verificar tu identidad. Inténtalo de nuevo.');
      return false;
    }
    return true;
  }, [checkSupport, currentTicket, t]);
  const unlockBiometric = useCallback(() => execute(async ticket => {
    if (!configRef.current?.biometrics || !await authenticateBiometric(ticket, t('Desbloquear FinanceW'))) return false;
    await persist({ ...configRef.current!, failures: 0, retryAt: 0 });
    if (!currentTicket(ticket)) return false;
    session.current = true; setLocked(false); setEntered(true); return true;
  }), [authenticateBiometric, currentTicket, execute, persist, t]);
  const configure = useCallback<AppLockContext['configure']>((action, pin, nextPin, confirm, biometricValue) => execute(async ticket => {
    const current = configRef.current;
    if ((action === 'enable' || action === 'change') && (!validPin(nextPin ?? '') || nextPin !== confirm)) throw Error(nextPin !== confirm ? 'Los PIN no coinciden.' : 'El PIN debe tener 4 dígitos.');
    if (action === 'enable' && current?.pin) return false;
    if ((action === 'change' || action === 'remove-pin') && !current?.pin) return false;
    // Changes authenticate against an existing method. Biometric-only setups never need an app PIN.
    let verifiedBiometric = false;
    if (current?.pin) { if (!await verify(pin, ticket)) return false; }
    else if (current?.biometrics) {
      if (!await authenticateBiometric(ticket, t('Confirmar seguridad'))) return false;
      verifiedBiometric = true;
    }
    if (!currentTicket(ticket)) return false;
    if (action === 'enable' || action === 'change') {
      const salt = bytesToHex(await getRandomBytesAsync(16)); const hash = await derivePin(nextPin!, salt);
      if (!currentTicket(ticket)) return false;
      await persist({ version: 1, pin: { salt, hash }, biometrics: !!current?.biometrics, failures: 0, retryAt: 0 });
    } else if (action === 'disable') {
      if (!current) return false;
      await persist(null);
    } else if (action === 'remove-pin') {
      await persist(current?.biometrics ? { ...current, pin: null, failures: 0, retryAt: 0 } : null);
    } else {
      if (biometricValue && !verifiedBiometric && !await authenticateBiometric(ticket, t('Activar huella'))) return false;
      if (!biometricValue && !current) return false;
      const next: LockConfig = { version: 1, pin: current?.pin ?? null, biometrics: !!biometricValue, failures: 0, retryAt: 0 };
      if (!currentTicket(ticket)) return false;
      await persist(next.pin || next.biometrics ? next : null);
    }
    if (currentTicket(ticket)) { session.current = true; setLocked(false); setEntered(true); } else if (configRef.current) setLocked(true);
    return currentTicket(ticket);
  }), [authenticateBiometric, currentTicket, execute, persist, t, verify]);
  const isUnlocked = useCallback(() => session.current && foreground.current !== 'background' && foreground.current !== 'inactive', []);
  const value = useMemo(() => ({ isUnlocked, ready, locked, enabled: !!config, hasPin: !!config?.pin, biometrics: !!config?.biometrics, supported, busy, error, loadError, retryAt: config?.retryAt ?? 0, reload, clearError, unlockPin, unlockBiometric, configure }), [isUnlocked, ready, locked, config, supported, busy, error, loadError, reload, clearError, unlockPin, unlockBiometric, configure]);
  return <Context.Provider value={value}><View style={{ flex: 1 }}>{ready && entered && <View style={{ flex: 1 }} pointerEvents={locked || !active ? 'none' : 'auto'} accessibilityElementsHidden={locked || !active} importantForAccessibility={locked || !active ? 'no-hide-descendants' : 'auto'}>{children}</View>}<AppLockScreen visible={!ready || locked || !active} /></View></Context.Provider>;
}
export function useAppLock() { const value = useContext(Context); if (!value) throw Error('AppLockProvider required'); return value; }
