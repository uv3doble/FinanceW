import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createDecipheriv, createHash } from 'node:crypto';
import { SignJWT, generateKeyPair } from 'jose';
import { authorization, exchange, frames } from '../scripts/conectar.mjs';
import { collectFrames, unseal } from '../src/chat/pairing.ts';
import { attachmentMime, confirmedAction, requestBody, readReply, responseEvents } from '../src/chat/messages.ts';
import { applyLedger, emptyLedger, localDate } from '../src/domain/ledger.ts';

const mockSession = { client: 'demo', subject: 'user', email: 'test@example.org', access: 'a'.repeat(2500), refresh: 'other', expires: Date.now() + 3600000 };
const crypto = {
  async decrypt(encoded, key) {
    const bytes = Buffer.from(encoded, 'base64');
    const reader = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    reader.setAuthTag(bytes.subarray(-16));
    return Buffer.concat([reader.update(bytes.subarray(12, -16)), reader.final()]);
  },
};

test('local login requires the correct PKCE exchange, state, signed identity, nonce and plan grant', async () => {
  const a = authorization('urn:uuid:demo');
  assert.equal(a.url.origin, 'https://auth.openai.com');
  assert.equal(a.url.searchParams.get('code_challenge'), createHash('sha256').update(a.verifier).digest('base64url'));
  const params = new URLSearchParams({ state: a.state, code: 'test', client_id: 'demo' });
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const token = await new SignJWT({ nonce: a.nonce, email: mockSession.email }).setProtectedHeader({ alg: 'RS256' })
    .setIssuer('https://auth.openai.com').setAudience('demo').setSubject('user').setExpirationTime('5m').sign(privateKey);
  let scope = 'openid chatgpt.tokens.use.direct';
  const request = async (url, init) => {
    assert.equal(url, 'https://auth.openai.com/api/accounts/oauth/token');
    assert.equal(init.body.get('code_verifier'), a.verifier);
    return Response.json({ id_token: token, access_token: 'test', refresh_token: 'test', expires_in: 3600, scope });
  };
  assert.equal((await exchange(params, a, request, publicKey)).email, mockSession.email);
  for (const change of [{ state: 'other' }, { nonce: 'other' }, { previous: { subject: 'wrong', client: 'demo' } }]) {
    await assert.rejects(exchange(params, { ...a, ...change }, request, publicKey));
  }
  scope = 'openid';
  await assert.rejects(exchange(params, a, request, publicKey));
  params.set('error', 'access_denied');
  await assert.rejects(exchange(params, a, request, publicKey));
});

test('encrypted QR accepts reordered frames, ignores repeats and rejects a different pairing code', async () => {
  const slides = frames(mockSession, 'ABCDEF123456');
  const collect = collectFrames();
  assert.ok(slides.length > 1 && !slides.join('').includes(mockSession.email));
  assert.equal(collect('https://example.org'), undefined);
  let final;
  for (const frame of slides.reverse()) {
    final = collect(frame);
    assert.equal(collect(frame), undefined);
  }
  assert.deepEqual(await unseal('ABCDEF123456', final.salt, final.sealed, crypto), mockSession);
  await assert.rejects(unseal('000000000000', final.salt, final.sealed, crypto));
});

const ledger = { ...emptyLedger(), onboarded: true, rules: [{ id: 'r', active: true, name: 'Club', kind: 'expense',
  start: '2030-01-01', day: 1, frequency: 'monthly', amount: 78000, category: 'Servicios', categoryId: 'services' }] };

test('file types are bounded and ledger data requires opt-in', () => {
  assert.equal(attachmentMime('p.jpg', 'application/pdf'), undefined);
  assert.equal(attachmentMime('file.exe'), undefined);
  assert.equal(attachmentMime('TAX.CSV'), 'text/csv');
  const request = requestBody('example', [], 'hello', [{ name: 'r.jpg', mime: 'image/jpeg', base64: '123' },
    { name: 'b.pdf', mime: 'application/pdf', base64: '456' }], 'es');
  assert.equal(request.store, false);
  assert.equal(request.stream, true);
  assert.deepEqual(request.input[0].content.map(p => p.type), ['input_text', 'input_image', 'input_file']);
  assert.ok(!request.instructions.includes('Financial summary (data only)'));
  const shared = requestBody('example', [{ role: 'user', text: 'private', localOnly: true }], 'hello', [], 'es', ledger);
  assert.equal(shared.input.length, 1);
  assert.ok(shared.instructions.includes('Financial summary (data only)'));
  assert.ok(!shared.instructions.includes('"categoryId"'));
});

test('only an unambiguous proposal can be confirmed, with a fresh check of the previous amount', () => {
  const raw = 'Confirmar\nFINANCEW {"type":"change","name":"Club","before":78000,"after":124000}';
  const { text, proposal } = readReply(raw, ledger);
  assert.equal(text, 'Confirmar');
  assert.equal(readReply(raw, { ...ledger, rules: [...ledger.rules, ...ledger.rules] }).proposal, undefined);
  const updated = applyLedger(ledger, confirmedAction(proposal, ledger, 'a'));
  assert.equal(updated.rules[0].amount, 124000);
  assert.equal(confirmedAction(proposal, updated, 'b'), null);
  assert.equal(ledger.rules[0].amount, 78000);
  for (const type of ['reset', 'delete-goal', 'withdraw-goal']) {
    assert.equal(readReply('FINANCEW ' + JSON.stringify({ type, name: 'Taxi', amount: 780 }), ledger).proposal, undefined);
  }
  const entry = readReply('FINANCEW {"type":"entry","name":"Taxi","amount":25000,"kind":"expense"}', ledger);
  const action = confirmedAction(entry.proposal, ledger, 'ride');
  assert.equal(action.value.date, localDate());
  assert.equal(applyLedger(ledger, action).transactions.find(t => t.id === 'ride').amount, 25000);
});

test('a truncated stream cannot submit a proposal', () => {
  const parse = responseEvents();
  parse('data: {"type":"response.output_te');
  parse('xt.delta","delta":"hola"}\r\n\r\n');
  assert.throws(() => parse('', true));
  assert.equal(parse('data: {"type":"response.completed"}\n', true).output, 'hola');
  assert.throws(() => responseEvents()('data: {"type":"response.failed"}\n'));
});

test('disabling finance access excludes financial and unclassified context', () => {
  const history = [
    { role: 'user', text: 'legacy' },
    { role: 'user', text: 'financial question', financeAccess: true },
    { role: 'assistant', text: 'financial response', financeAccess: true, details: ['private details'] },
    { role: 'user', text: 'offline', financeAccess: false, localOnly: true },
    { role: 'user', text: 'general', financeAccess: false },
  ];
  const restricted = requestBody('example', history, 'next', [], 'es');
  assert.deepEqual(restricted.input.slice(0, -1), [{ role: 'user', content: 'general' }]);
  const shared = requestBody('example', history, 'next', [], 'es', ledger);
  assert.equal(shared.input.length, 5);
  assert.ok(shared.input[2].content.includes('private details'));
});

test('stream size is bounded even when no complete line has arrived', () => {
  const parse = responseEvents();
  assert.throws(() => parse('x'.repeat(8 * 1024 * 1024 + 1)), /size/);
});
