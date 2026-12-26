import { fetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { actionGuide, financeTools, prepare, records, type Plan } from './actions';
import type { Language } from '../i18n/locale';
import { getRandomBytesAsync, randomUUID } from 'expo-crypto';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';
import Storage from 'expo-sqlite/kv-store';
import { nativeBackupCrypto } from '../security/nativeBackup';
import type { Session } from './pairing';
import { requestBody, responseEvents, type Attachment, type Turn } from './messages';
import type { Ledger } from '../domain/ledger';

const keyName = 'savia.chatgpt.key.v1';
const record = 'savia.chatgpt.sealed.v1';
const resource = 'https://api.openai.com/v1';
const oauth = 'https://auth.openai.com/api/accounts/oauth/';
export const usageUrl = 'https://chatgpt.com/settings/usage';
const permissions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

async function load() {
  const encrypted = Storage.getItemSync(record);
  if (!encrypted) return null;
  const key = await SecureStore.getItemAsync(keyName, permissions);
  if (!key) return null;
  const raw = await nativeBackupCrypto.decrypt(encrypted, hexToBytes(key));
  try { return JSON.parse(new TextDecoder().decode(raw)) as Session; }
  finally { raw.fill(0); }
}
export async function account() {
  const session = await load();
  return session ? { email: session.email, subject: session.subject } : null;
}

async function save(session: Session) {
  let key = await SecureStore.getItemAsync(keyName, permissions);
  if (!key) {
    key = bytesToHex(await getRandomBytesAsync(32));
    await SecureStore.setItemAsync(keyName, key, permissions);
  }
  const raw = new TextEncoder().encode(JSON.stringify(session));
  try { Storage.setItemSync(record, await nativeBackupCrypto.encrypt(raw, hexToBytes(key))); }
  finally { raw.fill(0); }
}

async function tokenPost(path: string, params: Record<string, string>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(oauth + path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(), signal: controller.signal, redirect: 'error' });
  } finally { clearTimeout(timer); }
}

// Serialize rotating refresh tokens and sign-out across close/reopen.
let updates = Promise.resolve();
function serialize<T>(task: () => Promise<T>) {
  const next = updates.then(task);
  updates = next.then(() => {}, () => {});
  return next;
}

export function disconnect() {
  return serialize(async () => {
    try {
      const session = await load();
      return !session || (await tokenPost('revoke', { token: session.refresh, token_type_hint: 'refresh_token', client_id: session.client })).ok;
    } catch { return false; }
    finally {
      Storage.removeItemSync(record);
      await SecureStore.deleteItemAsync(keyName, permissions);
    }
  });
}

function activeSession() {
  return serialize(async () => {
    const previous = await load();
    if (!previous) throw Error('login');
    if (previous.expires > Date.now() + 90000) return previous;
    const response = await tokenPost('token', { client_id: previous.client, grant_type: 'refresh_token',
      refresh_token: previous.refresh, resource });
    if (!response.ok) throw Error(response.status === 400 ? 'login' : 'network');
    const grant = await response.json();
    if (!grant.access_token || !(grant.expires_in > 0) || (grant.scope && !grant.scope.split(' ').includes('chatgpt.tokens.use.direct'))) throw Error('login');
    const next = { ...previous, access: grant.access_token, refresh: grant.refresh_token || previous.refresh,
      expires: Date.now() + grant.expires_in * 1000 };
    await save(next);
    return next;
  });
}

export type Model = { slug: string; display_name: string };
export async function availableModels(signal: AbortSignal, session?: Session): Promise<Model[]> {
  session ??= await activeSession();
  const response = await fetch(resource + '/models', { headers: { Authorization: 'Bearer ' + session.access }, signal, redirect: 'error' });
  check(response.status);
  const models = (await response.json()).models;
  if (!Array.isArray(models)) throw Error('model');
  const choices = models.filter(m => m.visibility === 'list' && typeof m.slug === 'string' && m.slug)
    .map(m => ({ slug: m.slug, display_name: m.display_name || m.slug }));
  if (!choices.length) throw Error('model');
  return choices;
}

function check(status: number) {
  if (status === 429) throw Error('limit');
  if (status === 401 || status === 403) throw Error('login');
  if (status < 200 || status >= 300) throw Error(status === 400 ? 'unsupported' : 'network');
}

export async function connect(session: Session, signal: AbortSignal) {
  // The model catalog is fetched independently after the session is saved.
  return serialize(async () => {
    if (signal.aborted || await load()) throw Error('login');
    await save(session);
    return session.email;
  });
}

async function stream(session: Session, body: object, signal: AbortSignal, progress: (text: string) => void) {
  const response = await fetch(resource + '/responses', {
    method: 'POST', signal, redirect: 'error',
    headers: { Authorization: 'Bearer ' + session.access, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(body),
  });
  check(response.status);
  const reader = response.body?.getReader();
  if (!reader) throw Error('network');
  const decoder = new TextDecoder(), events = responseEvents();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      const result = events(decoder.decode(value, { stream: !done }), done);
      if (result.complete && (result.output.trim() || result.calls.length)) return result;
      if (done) throw Error('network');
      progress(result.output.split(/(?:^|\n)FINANCEW/)[0]);
    }
  } finally { await reader.cancel().catch(() => {}); }
}

export async function chat(history: Turn[], prompt: string, files: Attachment[], language: Language, data: Ledger | undefined,
  signal: AbortSignal, progress: (text: string) => void, model: string, owner: string): Promise<{ text: string; plan?: Plan }> {
  const session = await activeSession();
  if (session.subject !== owner) throw Error('login');
  if (!model) throw Error('model');
  const request = requestBody(model, history, prompt, files, language, data);
  if (!data) return { text: (await stream(session, request, signal, progress)).output };
  const input: unknown[] = [...request.input];
  const body = { ...request, input, tools: financeTools, include: ['reasoning.encrypted_content'] };
  for (let round = 0; round < 8; round++) {
    let result;
    try {
      result = await stream(session, body, signal, progress);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'unsupported' || round > 0) throw error;
      // Models without tool support can still stage changes from a bounded ledger snapshot.
      const snapshot = ['categories', 'rules', 'goals', 'transactions'].map(collection => ({
        collection, ...records(data, { collection }),
      }));
      const instructions = [request.instructions,
        'For this model use the following partial records instead of function calls. Ask if a target is missing.',
        JSON.stringify(snapshot), actionGuide,
        'For explicitly requested changes append a final line starting with FINANCEW followed by a JSON array of changes. Never use markdown for the array.',
      ].join('\n');
      const fallback = await stream(session, { ...request, instructions }, signal, progress);
      const marker = /(?:^|\n)FINANCEW\s+(\[[\s\S]*\])\s*$/.exec(fallback.output);
      if (!marker) return { text: fallback.output };
      try {
        return { text: fallback.output.slice(0, marker.index).trim(), plan: prepare(data, JSON.parse(marker[1]), language, randomUUID) };
      } catch { throw Error('invalid-action'); }
    }
    if (!result.calls.length) return { text: result.output };
    const changes: unknown[] = [];
    const outputs = [];
    let failure = '';
    for (const call of result.calls) {
      let output: unknown;
      try {
        const args = JSON.parse(call.arguments);
        const name = call.name.replace(/^financew\./, '');
        if (name === 'records') output = records(data, args);
        else if (name === 'prepare' && Array.isArray(args.changes) && args.changes.length) {
          changes.push(...args.changes);
          output = { status: 'pending' };
        } else throw Error('invalid-action');
      } catch {
        failure = 'Invalid tool arguments. Retry the entire request.';
      }
      outputs.push({ type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(output ?? { error: failure }) });
    }
    if (changes.length && !failure) {
      try {
        const plan = prepare(data, changes, language, randomUUID);
        return { text: result.output, plan };
      } catch (error) {
        failure = error instanceof Error ? error.message : 'invalid-action';
      }
    }
    if (failure) {
      for (const out of outputs) out.output = JSON.stringify({ error: failure, status: 'Nothing staged. Correct and resubmit the entire batch or ask the user.' });
    }
    input.push(...result.items.map(({ id, ...item }) => item), ...outputs);
    progress('');
  }
  throw Error('invalid-action');
}
