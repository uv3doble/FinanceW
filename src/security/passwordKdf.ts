import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
export type PasswordDeriver = (password: string, salt: Uint8Array, iterations: number) => Promise<Uint8Array>;
let installed: PasswordDeriver | null = null;
export function installPasswordEngine(engine: PasswordDeriver) {
  installed = engine;
  return () => { if (installed === engine) installed = null; };
}
export async function deriveWithWebCrypto(password: string, salt: Uint8Array, iterations: number, subtle: SubtleCrypto) {
  const encoded = new TextEncoder().encode(password);
  try {
    const key = await subtle.importKey('raw', encoded, 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations }, key, 256));
  } finally { encoded.fill(0); }
}
export const derivePasswordKey: PasswordDeriver = async (password, salt, iterations) => {
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > 210000 || salt.length !== 16 || password.length > 128) throw Error('No se pudo preparar la seguridad. Inténtalo de nuevo.');
  if (installed) return installed(password, salt, iterations);
  if (globalThis.crypto?.subtle) return deriveWithWebCrypto(password, salt, iterations, globalThis.crypto.subtle);
  // Portable fallback for environments without a mounted native engine.
  return pbkdf2Async(sha256, password, salt, { c: iterations, dkLen: 32, asyncTick: 12 });
};
