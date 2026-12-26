import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import { createCipheriv, createHash, pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { toQR } from 'toqr';

const issuer = 'https://auth.openai.com';
const resource = 'https://api.openai.com/v1';
const base = 'http://127.0.0.1:8787';
const redirect = base + '/auth/callback';
const jwks = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'));
const random = () => randomBytes(32).toString('base64url');
const attempts = new Map();

export function authorization(host, previous) {
  const state = random(), nonce = random(), verifier = random();
  const url = new URL(issuer + '/api/accounts/authorize');
  url.search = new URLSearchParams({
    ...(previous ? { client_id: previous.client } : { client_id: 'dynamic_agent_client', agent_name_hint: 'FinanceW' }),
    ext_agent_host_id: host, response_type: 'code', redirect_uri: redirect,
    scope: 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
    resource, state, nonce, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  }).toString();
  return { url, state, nonce, verifier, previous };
}

export async function exchange(query, attempt, request = fetch, keys = jwks) {
  const client = query.get('client_id') || attempt.previous?.client;
  if (query.get('state') !== attempt.state || query.has('error') || !query.get('code') ||
      !client || client === 'dynamic_agent_client' || (attempt.previous && client !== attempt.previous.client)) throw Error();
  const response = await request(issuer + '/api/accounts/oauth/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    body: new URLSearchParams({ grant_type: 'authorization_code', code: query.get('code'),
      code_verifier: attempt.verifier, client_id: client, redirect_uri: redirect, resource }),
  });
  if (!response.ok) throw Error();
  const body = await response.json();
  const { payload } = await jwtVerify(body.id_token, keys, {
    issuer, audience: client, requiredClaims: ['exp', 'sub', 'nonce'], algorithms: ['RS256', 'ES256'],
  });
  if (payload.nonce !== attempt.nonce || (attempt.previous && payload.sub !== attempt.previous.subject)
      || !body.scope?.split(' ').includes('chatgpt.tokens.use.direct') || !body.refresh_token
      || !body.access_token || !(body.expires_in > 0)) throw Error();
  return { client, subject: payload.sub, email: payload.email || 'ChatGPT', access: body.access_token,
    refresh: body.refresh_token, expires: Date.now() + body.expires_in * 1000 };
}

// The browser receives only encrypted frames. The local helper never stores tokens.
export function frames(session, code) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = pbkdf2Sync(code, salt, 210000, 32, 'sha256');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  key.fill(0);
  const text = JSON.stringify({ session, until: Date.now() + 180000 });
  const sealed = Buffer.concat([iv, cipher.update(text), cipher.final(), cipher.getAuthTag()]).toString('base64');
  const chunks = sealed.match(/.{1,450}/g);
  if (chunks.length > 64) throw Error();
  return chunks.map((part, i) => ['savia1', salt.toString('hex'), i, chunks.length, part].join(':'));
}

function svg(content) {
  const qr = toQR(content);
  const size = Math.sqrt(qr.length);
  let path = '';
  qr.forEach((bit, i) => { if (bit) path += 'M' + i % size + ' ' + Math.floor(i / size) + 'h1v1h-1z'; });
  return '<svg viewBox="-4 -4 ' + (size + 8) + ' ' + (size + 8) + '" shape-rendering="crispEdges"><path d="' + path + '"/></svg>';
}

function serve() {
  const dir = join(homedir(), '.savia');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, 'registrations.json');
  let config;
  try { config = JSON.parse(readFileSync(file, 'utf8')); }
  catch (e) {
    if (e.code !== 'ENOENT') throw e;
    config = { host: 'urn:uuid:' + randomUUID(), accounts: [] };
    writeFileSync(file, JSON.stringify(config), { mode: 0o600 });
  }
  const expire = state => { clearTimeout(attempts.get(state)?.timer); attempts.delete(state); };
  createServer(async (req, res) => {
    const nonce = random();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-" + nonce + "'; frame-ancestors 'none'; base-uri 'none'");
    const page = html => res.end(`<!doctype html><html lang="es"><meta charset="utf-8"><title>FinanceW · ChatGPT</title>
      <style>body{background:#f7f4fa;color:#302538;font:18px/1.5 system-ui;margin:5vh auto;width:min(92%,490px)}main{padding:28px;background:white;border-radius:26px}b{color:#735477}h1{font-size:26px}input,button,select{display:block;padding:14px;font:inherit;border:1px solid #ddd;border-radius:14px;width:100%;box-sizing:border-box;margin:12px 0}button{background:#624865;color:white;cursor:pointer}svg{width:min(100%,57vh);height:auto;aspect-ratio:1}a{color:#624865}figure{margin:0;text-align:center}</style>
      <main><b>FinanceW</b>${html}</main></html>`);
    try {
      if (req.headers.host !== '127.0.0.1:8787' || !req.url.startsWith('/')) throw Error();
      const { pathname, searchParams } = new URL(req.url, base);
      if (req.method === 'GET' && pathname === '/') {
        const options = config.accounts.map((_, i) => '<option value="' + i + '">Cuenta ' + (i + 1) + '</option>').join('');
        return page(`<h1>Conectar ChatGPT</h1><p>En tu teléfono abre FinanceW → Asistente → Continuar con ChatGPT. Escribe aquí el código que ves en FinanceW.</p>
          <form action="/start" method="post">${options ? '<select name="account">' + options + '<option value="">Otra cuenta</option></select>' : ''}
          <input autofocus name="code" type="password" required minlength="12" maxlength="16" autocomplete="off" placeholder="Código de FinanceW">
          <button>Continuar con ChatGPT</button></form><small>Autoriza el uso de tu plan en OpenAI. El código protege la conexión con tu teléfono. No lo compartas.</small>`);
      }
      if (req.method === 'POST' && pathname === '/start' && req.headers.origin === base) {
        let raw = '';
        for await (const chunk of req) { raw += chunk; if (raw.length > 256) throw Error(); }
        const params = new URLSearchParams(raw);
        const code = params.get('code')?.replace(/[ -]/g, '').toUpperCase();
        if (!/^[0-9A-F]{12}$/.test(code) || attempts.size >= 10) throw Error();
        const attempt = authorization(config.host, params.get('account') ? config.accounts[Number(params.get('account'))] : null);
        const timer = setTimeout(() => expire(attempt.state), 600000);
        attempts.set(attempt.state, { ...attempt, code, timer });
        res.writeHead(303, { Location: attempt.url.href });
        return res.end();
      }
      if (req.method === 'GET' && pathname === '/auth/callback') {
        const state = searchParams.get('state'), attempt = attempts.get(state);
        if (!attempt) throw Error();
        expire(state);
        const session = await exchange(searchParams, attempt);
        if (!attempt.previous && !config.accounts.some(a => a.client === session.client)) {
          config.accounts.push({ client: session.client, subject: session.subject });
          writeFileSync(file, JSON.stringify(config), { mode: 0o600 });
        }
        const slides = frames(session, attempt.code).map(frame => '<figure hidden>' + svg(frame) + '</figure>').join('');
        return page(`<h1>Escanea desde FinanceW</h1><p>Mantén la cámara sobre el QR mientras cambia. Caduca en 3 minutos.</p>${slides}<div id="counter"></div>
          <script nonce="${nonce}">history.replaceState(null,'','/');const slides=document.querySelectorAll('figure');let i=0;
          function show(){slides.forEach((s,n)=>s.hidden=n!==i); document.querySelector('#counter').textContent=(i+1)+' / '+slides.length; i=(i+1)%slides.length}
          show();setInterval(show,850);setTimeout(()=>location.replace('/'),180000)</script>`);
      }
      res.writeHead(404); res.end();
    } catch {
      res.statusCode = 400;
      page('<h1>No se pudo vincular</h1><p>Verifica el código, la cuenta y el permiso para usar tu plan de ChatGPT.</p><a href="/">Intentar otra vez</a>');
    }
  }).listen(8787, '127.0.0.1', () => console.log('FinanceW · ' + base));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) serve();
