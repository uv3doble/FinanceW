import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pbkdf2Sync, webcrypto } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { runInNewContext } from 'node:vm';
import { CRYPTO_ORIGIN, CRYPTO_PAGE } from '../src/security/cryptoEnginePage.ts';
import { derivePasswordKey, deriveWithWebCrypto, installPasswordEngine } from '../src/security/passwordKdf.ts';
import { derivePin } from '../src/security/pin.ts';

test('accelerated derivation matches the existing PBKDF2 format for PINs and Unicode passwords', async () => {
  const salt = new Uint8Array(16).fill(7);
  for (const password of ['1234', 'Contraseña segura 🏝']) {
    const actual = await deriveWithWebCrypto(password, salt, 210000, webcrypto.subtle);
    assert.deepEqual(Buffer.from(actual), pbkdf2Sync(password, salt, 210000, 32, 'sha256'));
    assert.deepEqual(Buffer.from(await derivePasswordKey(password, salt, 210000)), Buffer.from(actual));
  }
});
test('PIN uses the mounted accelerated engine with unchanged parameters and wipes its returned key', async () => {
  let calls = 0, returned;
  const remove = installPasswordEngine(async (password, salt, iterations) => {
    calls++; assert.equal(password, '1234'); assert.equal(iterations, 210000); assert.equal(salt.length, 16);
    returned = new Uint8Array(pbkdf2Sync(password, salt, iterations, 32, 'sha256')); return returned;
  });
  try { assert.equal(await derivePin('1234', '07'.repeat(16)), pbkdf2Sync('1234', Buffer.alloc(16, 7), 210000, 32, 'sha256').toString('hex')); assert.equal(calls, 1); assert.ok(returned.every(byte => byte === 0)); }
  finally { remove(); }
});
test('engine failure does not silently retry the slow derivation or lower its work factor', async () => {
  let calls = 0; const remove = installPasswordEngine(async () => { calls++; throw Error('Engine unavailable'); });
  try { await assert.rejects(derivePin('1234', '00'.repeat(16)), /Engine unavailable/); assert.equal(calls, 1); }
  finally { remove(); }
  await assert.rejects(derivePasswordKey('1234', new Uint8Array(16), 1e10));
});
test('an old engine cleanup cannot disconnect a newer mounted engine', async () => {
  const removeOld = installPasswordEngine(async () => new Uint8Array(32).fill(1));
  const removeNew = installPasswordEngine(async () => new Uint8Array(32).fill(2));
  try { removeOld(); assert.equal((await derivePasswordKey('1234', new Uint8Array(16), 210000))[0], 2); }
  finally { removeNew(); }
});
test('locally bundled engine page uses real WebCrypto, returns compatible keys and clears request passwords', async () => {
  const messages = []; const window = { crypto: webcrypto, TextEncoder, ReactNativeWebView: { postMessage: raw => messages.push(JSON.parse(raw)) } };
  const source = CRYPTO_PAGE.match(/<script nonce="savia-local-crypto">([\s\S]*)<\/script>/)[1];
  runInNewContext(source, { window, crypto: webcrypto, TextEncoder, Uint8Array });
  assert.deepEqual(messages[0], { type: 'ready', supported: true });
  const password = '";evil(); // 🏝\u2028'; const request = { id: 'job', password, salt: '00'.repeat(16), iterations: 210000 };
  await window.saviaDerive(request);
  assert.equal(messages.at(-1).hex, pbkdf2Sync(password, Buffer.alloc(16), 210000, 32, 'sha256').toString('hex')); assert.equal(request.password, '');
  await window.saviaDerive({ id: 'bad', password: '1234', salt: '00'.repeat(16), iterations: 1 });
  assert.deepEqual(messages.at(-1), { type: 'error', id: 'bad' });
  assert.ok(CRYPTO_ORIGIN.endsWith('.invalid/')); assert.match(CRYPTO_PAGE, /connect-src 'none'/); assert.match(CRYPTO_PAGE, /default-src 'none'/); assert.ok(!CRYPTO_PAGE.includes('<script src='));
});
