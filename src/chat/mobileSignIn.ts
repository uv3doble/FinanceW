import { requireOptionalNativeModule } from 'expo';
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytes, randomUUID } from 'expo-crypto';
import { fetch } from 'expo/fetch';
import Storage from 'expo-sqlite/kv-store';
import { AppState, Linking } from 'react-native';
import { bytesToHex } from '@noble/hashes/utils.js';
import { connect } from './chatgpt';

type Registration = { client: string; subject: string };
type Callback = { code?: string; client?: string; error?: string };

const receiver = requireOptionalNativeModule<{
  start(state: string): string;
  awaitCallback(): Promise<Callback>;
  cancel(): void;
  validateIdentity(token: string, jwks: string, client: string, nonce: string): Promise<{ subject: string; email: string }>;
}>('FinanceWAuth');

const issuer = 'https://auth.openai.com';
const resource = 'https://api.openai.com/v1';
const hostKey = 'savia.chatgpt.host.v1';
const registrationKey = 'savia.chatgpt.registration.v1';
const planScope = 'chatgpt.tokens.use.direct';

export const mobileSignInAvailable = !!receiver;

// Keep authorization alive if Android remounts the assistant on the browser return.
type Pending = { controller: AbortController; result: Promise<string> };
let pending: Pending | undefined;

export function currentSignIn() { return pending; }

export function signInOnPhone() {
  if (pending) return pending;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 330000);
  const result = authorize(controller.signal).finally(() => {
    clearTimeout(timeout);
    pending = undefined;
  });
  pending = { controller, result };
  return pending;
}

function waitForApp(signal: AbortSignal) {
  if (signal.aborted) throw Error('cancel');
  if (AppState.currentState === 'active') return;
  return new Promise<void>((resolve, reject) => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        cleanup();
        resolve();
      }
    });
    function abort() { cleanup(); reject(Error('cancel')); }
    function cleanup() {
      subscription.remove();
      signal.removeEventListener('abort', abort);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

async function authorize(signal: AbortSignal) {
  if (!receiver || signal.aborted) throw Error('cancel');
  const active = receiver;
  const cancel = () => active.cancel();
  const hostId = Storage.getItemSync(hostKey) || 'urn:uuid:' + randomUUID();
  Storage.setItemSync(hostKey, hostId);
  const saved = Storage.getItemSync(registrationKey);
  const registration = saved && JSON.parse(saved) as Registration;
  const state = bytesToHex(getRandomBytes(32));
  const nonce = bytesToHex(getRandomBytes(32));
  const verifier = bytesToHex(getRandomBytes(32));
  const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier, { encoding: CryptoEncoding.BASE64 });
  const challenge = digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (signal.aborted) throw Error('cancel');

  const redirect = active.start(state);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const params = new URLSearchParams({
      ...(registration ? { client_id: registration.client } : { client_id: 'dynamic_agent_client', agent_name_hint: 'FinanceW' }),
      ext_agent_host_id: hostId, redirect_uri: redirect, response_type: 'code',
      scope: 'openid profile email offline_access resource.invoke ' + planScope,
      resource, state, nonce, code_challenge_method: 'S256', code_challenge: challenge,
    });
    const [callback] = await Promise.all([
      active.awaitCallback(),
      Linking.openURL(issuer + '/api/accounts/authorize?' + params.toString()),
    ]);
    await waitForApp(signal);
    if (callback.error === 'access_denied' || signal.aborted) throw Error('cancel');
    const client = callback.client || (registration ? registration.client : undefined);
    if (callback.error || !callback.code || !client || client === 'dynamic_agent_client' ||
        (registration && client !== registration.client)) throw Error('login');

    const response = await fetch(issuer + '/api/accounts/oauth/token', {
      method: 'POST', signal, redirect: 'error',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: client, code: callback.code,
        code_verifier: verifier, redirect_uri: redirect, resource }).toString(),
    });
    if (!response.ok) throw Error('exchange');
    const grant = await response.json();
    if (!grant.scope?.split(' ').includes(planScope)) throw Error('permission');
    if (!grant.access_token || !grant.refresh_token || !grant.id_token || !Number.isFinite(grant.expires_in) || grant.expires_in <= 0) throw Error('login');
    const keys = await fetch(issuer + '/.well-known/jwks.json', { signal, redirect: 'error' });
    if (!keys.ok) throw Error('keys');
    const identity = await active.validateIdentity(grant.id_token, await keys.text(), client, nonce)
      .catch(() => { throw Error('identity'); });
    if (registration && registration.subject !== identity.subject) throw Error('login');

    const email = await connect({ ...identity, client, access: grant.access_token, refresh: grant.refresh_token,
      expires: Date.now() + grant.expires_in * 1000 }, signal);
    Storage.setItemSync(registrationKey, JSON.stringify({ client, subject: identity.subject }));
    return email;
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
  }
}

export function forgetMobileRegistration() {
  Storage.removeItemSync(registrationKey);
}
