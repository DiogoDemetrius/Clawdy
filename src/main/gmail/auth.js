// Login com o Google (OAuth2 para apps desktop) usando o fluxo "loopback"
// com PKCE: abre o navegador, o Google redireciona para um servidor HTTP
// temporário em 127.0.0.1 e trocamos o código pelos tokens.
// A senha do Google nunca passa pelo app.
import http from 'node:http';
import { shell } from 'electron';
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library';
import { gmail as gmailApi } from '@googleapis/gmail';
import { store, encrypt, decrypt } from '../store.js';
import { GMAIL_SCOPES } from '../constants.js';

const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;

// ---------- Credenciais do cliente OAuth (client_secret.json) ----------

/** Valida e guarda (criptografado) o conteúdo do client_secret.json. */
export function importClientSecret(jsonText) {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  const c = data.installed || data.web;
  if (!c?.client_id || !c?.client_secret) {
    throw new Error('JSON sem client_id/client_secret. Baixe o JSON de um cliente OAuth do tipo "App para computador".');
  }
  if (data.web) {
    throw new Error('Este cliente é do tipo "Aplicativo da Web". Crie um do tipo "App para computador" (Desktop app).');
  }
  store.set('gmail.clientEnc', encrypt({ clientId: c.client_id, clientSecret: c.client_secret }));
}

export function hasClientSecret() {
  return !!decrypt(store.get('gmail.clientEnc'));
}

function newClient(redirectUri) {
  const c = decrypt(store.get('gmail.clientEnc'));
  if (!c) throw new Error('Importe primeiro o client_secret.json nas configurações.');
  return new OAuth2Client({ clientId: c.clientId, clientSecret: c.clientSecret, redirectUri });
}

// ---------- Cliente autenticado ----------

let cachedClient = null;

/** Retorna um OAuth2Client pronto para uso, ou null se não houver login. */
export function getAuthClient() {
  if (cachedClient) return cachedClient;
  const tokens = decrypt(store.get('gmail.tokenEnc'));
  if (!tokens) return null;
  const client = newClient();
  client.setCredentials(tokens);
  // Quando a biblioteca renova o access_token, salvamos o novo (mantendo o refresh_token).
  client.on('tokens', (fresh) => {
    const merged = { ...decrypt(store.get('gmail.tokenEnc')), ...fresh };
    store.set('gmail.tokenEnc', encrypt(merged));
  });
  cachedClient = client;
  return client;
}

export function isConnected() {
  return !!store.get('gmail.tokenEnc');
}

export function disconnect() {
  const client = cachedClient;
  cachedClient = null;
  store.set('gmail.tokenEnc', null);
  store.set('gmail.email', null);
  store.set('gmail.seenIds', []);
  store.set('gmail.lastCheck', 0);
  // Tenta revogar no Google (se falhar, tudo bem: o token local já foi apagado).
  client?.revokeCredentials().catch(() => {});
}

// ---------- Fluxo de login ----------

/** Abre o navegador para login e resolve com o e-mail conectado. */
export async function connect() {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const redirectUri = `http://127.0.0.1:${server.address().port}`;

  try {
    const client = newClient(redirectUri);
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    const state = Math.random().toString(36).slice(2);

    const authUrl = client.generateAuthUrl({
      access_type: 'offline', // queremos refresh_token
      prompt: 'consent',
      scope: GMAIL_SCOPES,
      code_challenge_method: CodeChallengeMethod.S256,
      code_challenge: codeChallenge,
      state,
    });

    // Espera o redirecionamento do Google com ?code=...
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Tempo esgotado esperando o login no navegador.')), LOGIN_TIMEOUT_MS);
      server.on('request', (req, res) => {
        const url = new URL(req.url, redirectUri);
        if (url.pathname !== '/') { res.writeHead(404).end(); return; }
        const err = url.searchParams.get('error');
        const gotCode = url.searchParams.get('code');
        const ok = !err && gotCode && url.searchParams.get('state') === state;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><meta charset="utf-8"><title>Clawdy</title>
          <body style="font-family:sans-serif;text-align:center;padding:48px;background:#faf3ee;color:#5a2e1c">
          <h2>${ok ? 'Pronto! O Clawdy foi conectado ao Gmail.' : 'Não foi possível conectar.'}</h2>
          <p>${ok ? 'Você já pode fechar esta aba.' : 'Volte ao Clawdy e tente de novo.'}</p></body>`);
        clearTimeout(timer);
        if (ok) resolve(gotCode);
        else reject(new Error(err ? `Login cancelado (${err}).` : 'Resposta inválida do Google.'));
      });
      shell.openExternal(authUrl);
    });

    const { tokens } = await client.getToken({ code, codeVerifier, redirect_uri: redirectUri });
    if (!tokens.refresh_token) {
      throw new Error('O Google não enviou refresh_token. Remova o acesso do app em myaccount.google.com/permissions e tente de novo.');
    }
    store.set('gmail.tokenEnc', encrypt(tokens));
    cachedClient = null;

    // Descobre qual conta foi conectada.
    const gmail = gmailApi({ version: 'v1', auth: getAuthClient() });
    const profile = await gmail.users.getProfile({ userId: 'me' });
    store.set('gmail.email', profile.data.emailAddress);
    // Começa a contar a partir de agora: não avisa e-mails antigos.
    store.set('gmail.lastCheck', Date.now());
    store.set('gmail.seenIds', []);
    return profile.data.emailAddress;
  } finally {
    server.close();
  }
}
