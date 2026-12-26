import { derivePasswordKey } from './passwordKdf.ts';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
export const KDF_ITERATIONS = 210000;
export type PinRecord = { salt: string; hash: string };
export type LockConfig = { version: 1; pin: PinRecord | null; biometrics: boolean; failures: number; retryAt: number };
export function validPin(pin: string) { return /^\d{4}$/.test(pin); }
export async function derivePin(pin: string, salt: string) {
  if (!validPin(pin) || !/^[a-f0-9]{32}$/.test(salt)) throw Error('El PIN debe tener 4 dígitos.');
  const bytes = await derivePasswordKey(pin, hexToBytes(salt), KDF_ITERATIONS);
  const hash = bytesToHex(bytes); bytes.fill(0); return hash;
}
export function sameHash(a: string, b: string) {
  if (a.length !== 64 || b.length !== 64) return false;
  let difference = 0; for (let i = 0; i < 64; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
export function readLockConfig(raw: string | null): LockConfig | null {
  if (raw === null) return null;
  const value = JSON.parse(raw);
  const validRecord = value?.pin === null || (typeof value?.pin === 'object' && /^[a-f0-9]{32}$/.test(value.pin?.salt ?? '') && /^[a-f0-9]{64}$/.test(value.pin?.hash ?? ''));
  if (value?.version !== 1 || !validRecord || (!value.pin && value.biometrics !== true) || typeof value.biometrics !== 'boolean' || !Number.isSafeInteger(value.failures) || value.failures < 0 || !Number.isSafeInteger(value.retryAt) || value.retryAt < 0) throw Error('No se pudo abrir la configuración de seguridad.');
  return value;
}
export function failedAttempt(config: LockConfig, now: number): LockConfig {
  const failures = Math.min(config.failures + 1, 100);
  return { ...config, failures, retryAt: failures < 5 ? 0 : now + Math.min(900000, 30000 * 2 ** Math.min(failures - 5, 5)) };
}
