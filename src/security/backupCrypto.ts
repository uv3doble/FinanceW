import { derivePasswordKey } from './passwordKdf.ts';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import { KDF_ITERATIONS } from './pin.ts';
import { MAX_BACKUP_CHARS, parseBackupPayload, type BackupPayload } from '../domain/backup.ts';
export type CryptoAdapter = {
  random: (length: number) => Promise<Uint8Array>;
  encrypt: (plain: Uint8Array, key: Uint8Array) => Promise<string>;
  decrypt: (sealed: string, key: Uint8Array) => Promise<Uint8Array>;
};
export function validateBackupPassword(password: string) { if (password.length < 8 || password.length > 128) throw Error('Usa una contraseña de 8 a 128 caracteres para la copia.'); }
async function keyFor(password: string, salt: string) { return derivePasswordKey(password, hexToBytes(salt), KDF_ITERATIONS); }
export async function sealBackup(payload: BackupPayload, password: string, crypto: CryptoAdapter) {
  validateBackupPassword(password); parseBackupPayload(JSON.stringify(payload));
  const salt = bytesToHex(await crypto.random(16)); const key = await keyFor(password, salt);
  try { return JSON.stringify({ app: 'savia', version: 1, encryption: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iterations: KDF_ITERATIONS, salt, sealed: await crypto.encrypt(new TextEncoder().encode(JSON.stringify(payload)), key) }); }
  finally { key.fill(0); }
}
export async function openBackup(raw: string, password: string, crypto: CryptoAdapter) {
  if (raw.length > MAX_BACKUP_CHARS) throw Error('La copia es demasiado grande.');
  let envelope;
  try { envelope = JSON.parse(raw); } catch { throw Error('El archivo no es una copia cifrada de FinanceW.'); }
  if (envelope?.app !== 'savia' || envelope.version !== 1 || envelope.encryption !== 'AES-256-GCM' || envelope.kdf !== 'PBKDF2-SHA256' || envelope.iterations !== KDF_ITERATIONS || typeof envelope.salt !== 'string' || !/^[a-f0-9]{32}$/.test(envelope.salt) || typeof envelope.sealed !== 'string' || envelope.sealed.length < 40 || !/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.sealed)) throw Error('El archivo no es una copia cifrada de FinanceW.');
  validateBackupPassword(password); const key = await keyFor(password, envelope.salt);
  let plain: Uint8Array;
  try { plain = await crypto.decrypt(envelope.sealed, key); }
  catch { throw Error('Contraseña incorrecta o copia dañada.'); }
  finally { key.fill(0); }
  try { return parseBackupPayload(new TextDecoder('utf-8', { fatal: true }).decode(plain)); }
  finally { plain.fill(0); }
}
