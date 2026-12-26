import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { derivePin, failedAttempt, readLockConfig, sameHash, validPin } from '../src/security/pin.ts';
import { openBackup, sealBackup } from '../src/security/backupCrypto.ts';
import { createBackupPayload, parseBackupPayload, validateBackupLedger } from '../src/domain/backup.ts';
import { applyLedger, emptyLedger, generalBalance, localDate } from '../src/domain/ledger.ts';
const crypto = {
  random: async length => new Uint8Array(randomBytes(length)),
  encrypt: async (plain, key) => { const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv); return Buffer.concat([iv, cipher.update(plain), cipher.final(), cipher.getAuthTag()]).toString('base64'); },
  decrypt: async (sealed, key) => { const bytes = Buffer.from(sealed, 'base64'), cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12)); cipher.setAuthTag(bytes.subarray(-16)); return new Uint8Array(Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()])); },
};
function fixture() {
  let data = applyLedger(emptyLedger(), { type: 'setup', initial: 100000, currency: 'DOP' });
  data = applyLedger(data, { type: 'entry', value: { id: 'lunch', title: 'Comida', category: 'Alimentación', categoryId: 'food', kind: 'expense', amount: 1000, status: 'confirmed', date: localDate() } });
  data = applyLedger(data, { type: 'goal', value: { id: 'trip', name: 'Viaje ágil 🏝', target: 10000, saved: 0, color: '#123456' } });
  data = applyLedger(data, { type: 'contribute', id: 'trip', amount: 2000, operationId: 'deposit' });
  return applyLedger(data, { type: 'delete-category', id: 'food' });
}
test('PIN validates four digits and its salted verifier changes with the salt', async () => {
  for (const pin of ['0000', '1234']) assert.ok(validPin(pin));
  for (const pin of ['123', '12345', 'abcd', '12 4']) assert.ok(!validPin(pin));
  const hash = await derivePin('1234', '00'.repeat(16));
  assert.equal(hash.length, 64); assert.ok(sameHash(hash, await derivePin('1234', '00'.repeat(16))));
  assert.ok(!sameHash(hash, await derivePin('1234', '01'.repeat(16)))); assert.ok(!sameHash(hash, '1234'));
});
test('PIN lock settings reject corrupted data; cooldown escalates and survives reload', () => {
  let config = { version: 1, pin: { salt: '00'.repeat(16), hash: 'ab'.repeat(32) }, biometrics: false, failures: 0, retryAt: 0 };
  assert.equal(readLockConfig(null), null);
  for (let i = 1; i <= 5; i++) config = failedAttempt(config, 100000);
  assert.equal(config.retryAt, 130000); assert.deepEqual(readLockConfig(JSON.stringify(config)), config);
  assert.equal(failedAttempt(config, 130000).retryAt, 190000);
  assert.throws(() => readLockConfig('{}')); assert.throws(() => readLockConfig(JSON.stringify({ ...config, retryAt: -1 })));
});
test('backup validates complete local data including goals, unicode and deleted categories', () => {
  const data = fixture(); const before = JSON.stringify(data); const payload = createBackupPayload(data);
  const parsed = parseBackupPayload(JSON.stringify(payload));
  assert.equal(generalBalance(parsed.ledger), generalBalance(data)); assert.equal(parsed.ledger.goals[0].saved, 2000);
  assert.equal(parsed.ledger.goals[0].history[0].id, 'deposit'); assert.equal(parsed.ledger.categories.find(c => c.id === 'food').archived, true);
  assert.equal(JSON.stringify(data), before); assert.equal(parsed.ledger.goals[0].name, 'Viaje ágil 🏝');
  assert.equal(Object.hasOwn(payload, 'pin'), false);
});
test('backup rejects malformed finances before changing existing data', () => {
  const data = fixture(), before = JSON.stringify(data); const clone = () => JSON.parse(before);
  let bad = clone(); bad.transactions[0].amount = -1; assert.throws(() => validateBackupLedger(bad));
  bad = clone(); bad.transactions.push(bad.transactions[0]); assert.throws(() => validateBackupLedger(bad));
  bad = clone(); bad.transactions[0].date = '2026-02-30'; assert.throws(() => validateBackupLedger(bad));
  bad = clone(); bad.transactions[0].categoryId = 'missing'; assert.throws(() => validateBackupLedger(bad));
  bad = clone(); bad.goals[0].history[0].amount = 9000; assert.throws(() => validateBackupLedger(bad));
  bad = clone(); bad.rules = [{ id: 'r', name: 'R', category: 'Salario', kind: 'income', amount: 1000, start: localDate(), day: 17, frequency: 'weekly', weekDays: [], active: true }]; assert.throws(() => validateBackupLedger(bad));
  assert.equal(JSON.stringify(data), before);
});
test('encrypted backup restores exactly; wrong password and changed bytes fail authentication', async () => {
  const payload = createBackupPayload(fixture()); const password = 'Una contraseña segura 2026';
  const sealed = await sealBackup(payload, password, crypto);
  assert.ok(!sealed.includes('Viaje')); assert.ok(!sealed.includes('transactions'));
  const parsed = await openBackup(sealed, password, crypto); assert.deepEqual(parsed, JSON.parse(JSON.stringify(payload)));
  await assert.rejects(openBackup(sealed, 'Otra contraseña', crypto), /incorrecta o copia dañada/);
  const tampered = JSON.parse(sealed); const bytes = Buffer.from(tampered.sealed, 'base64'); bytes[20] ^= 1; tampered.sealed = bytes.toString('base64');
  await assert.rejects(openBackup(JSON.stringify(tampered), password, crypto), /incorrecta o copia dañada/);
  tampered.iterations = 1; await assert.rejects(openBackup(JSON.stringify(tampered), password, crypto), /no es una copia/);
});
test('every export uses fresh salt and nonce and enforces a separate backup password', async () => {
  const payload = createBackupPayload(fixture()); const a = JSON.parse(await sealBackup(payload, 'password-123', crypto)), b = JSON.parse(await sealBackup(payload, 'password-123', crypto));
  assert.notEqual(a.salt, b.salt); assert.notEqual(a.sealed, b.sealed);
  await assert.rejects(sealBackup(payload, '1234', crypto), /8 a 128/);
  await assert.rejects(openBackup('{}', 'password-123', crypto), /no es una copia/);
});

test('biometric-only lock is valid without a PIN and legacy PIN records remain compatible', () => {
  const biometricOnly = { version: 1, pin: null, biometrics: true, failures: 0, retryAt: 0 };
  assert.deepEqual(readLockConfig(JSON.stringify(biometricOnly)), biometricOnly);
  assert.deepEqual(readLockConfig(JSON.stringify(failedAttempt(biometricOnly, 1000))).pin, null);
  assert.throws(() => readLockConfig(JSON.stringify({ ...biometricOnly, biometrics: false })));
  assert.throws(() => readLockConfig(JSON.stringify({ ...biometricOnly, pin: undefined })));
  assert.throws(() => readLockConfig(JSON.stringify({ ...biometricOnly, pin: {} })));
  const legacy = { ...biometricOnly, pin: { salt: '00'.repeat(16), hash: 'ab'.repeat(32) }, biometrics: false };
  assert.deepEqual(readLockConfig(JSON.stringify(legacy)), legacy);
});
