import { hexToBytes } from '@noble/hashes/utils.js';
import { derivePasswordKey } from '../security/passwordKdf.ts';
import { KDF_ITERATIONS } from '../security/pin.ts';
import type { CryptoAdapter } from '../security/backupCrypto.ts';

export type Session = {
  client: string; subject: string; email: string; access: string; refresh: string; expires: number;
};

export function collectFrames() {
  const parts = new Map<number, string>();
  let salt = '', count = 0;
  return (frame: string) => {
    const match = /^savia1:([a-f0-9]{32}):(\d{1,2}):(\d{1,2}):([A-Za-z0-9+/=]{1,450})$/.exec(frame);
    if (!match) return;
    const index = Number(match[2]), total = Number(match[3]);
    if (index >= total || total > 64 || (salt && (salt !== match[1] || total !== count)) || parts.has(index)) return;
    salt = match[1]; count = total;
    parts.set(index, match[4]);
    const sealed = parts.size === count ? Array.from({ length: count }, (_, i) => parts.get(i)).join('') : '';
    return { salt, sealed, received: parts.size, count };
  };
}

export async function unseal(code: string, salt: string, sealed: string, crypto: CryptoAdapter): Promise<Session> {
  const key = await derivePasswordKey(code, hexToBytes(salt), KDF_ITERATIONS);
  try {
    const bytes = await crypto.decrypt(sealed, key);
    try {
      const { session, until } = JSON.parse(new TextDecoder().decode(bytes));
      const now = Date.now();
      if (!Number.isFinite(until) || until < now || until > now + 300000 || !Number.isFinite(session.expires)
        || session.expires <= now || [session.client, session.subject, session.email, session.access, session.refresh]
          .some(v => typeof v !== 'string' || !v || v.length > 20000)) throw Error();
      return session;
    } finally { bytes.fill(0); }
  } finally { key.fill(0); }
}
