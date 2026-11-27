// Verificação periódica da Caixa de Entrada (categoria Principal).
// Não usa o Claude: é só a Gmail API.
import { gmail as gmailApi } from '@googleapis/gmail';
import { store, getSettings } from '../store.js';
import { getAuthClient, isConnected } from './auth.js';
import { toMailItem, inboxUrl } from './parse.js';

const MAX_SEEN = 500; // quantos ids lembrar para evitar avisos repetidos

let timer = null;
let running = false;
let handlers = { onMail: () => {}, onError: () => {} };

/** Inicia o ciclo de verificação. handlers: { onMail(payload), onError(kind, message) } */
export function startPoller(h) {
  handlers = { ...handlers, ...h };
  schedule(5000); // primeira verificação logo após abrir o app
}

/** Reinicia o relógio (ex.: mudou o intervalo nas configurações). */
export function restartPoller() {
  schedule(1000);
}

export function stopPoller() {
  clearTimeout(timer);
  timer = null;
}

function schedule(delay) {
  clearTimeout(timer);
  const interval = Math.max(1, Number(getSettings().intervalMin) || 1) * 60 * 1000;
  timer = setTimeout(async () => {
    await checkNow();
    schedule(interval);
  }, delay ?? interval);
}

/** Ao retomar as notificações, ignora o que chegou durante a pausa. */
export function resetCheckpoint() {
  store.set('gmail.lastCheck', Date.now());
}

/** Faz uma verificação agora. Retorna o número de e-mails novos. */
export async function checkNow({ force = false } = {}) {
  if (running) return 0;
  if (!isConnected()) return 0;
  if (getSettings().notificationsPaused && !force) return 0;

  running = true;
  try {
    const auth = getAuthClient();
    if (!auth) return 0;
    const gmail = gmailApi({ version: 'v1', auth });
    const email = store.get('gmail.email');

    const startedAt = Date.now();
    let lastCheck = store.get('gmail.lastCheck') || 0;
    if (!lastCheck) {
      // Primeira verificação: só marca o ponto de partida.
      store.set('gmail.lastCheck', startedAt);
      return 0;
    }

    // O filtro "after:" do Gmail usa segundos; damos 2 min de folga e
    // filtramos com precisão pelo internalDate logo abaixo.
    const afterSec = Math.floor(lastCheck / 1000) - 120;
    const q = `in:inbox category:primary is:unread after:${afterSec}`;
    const list = await gmail.users.messages.list({ userId: 'me', q, maxResults: 25 });
    const seen = new Set(store.get('gmail.seenIds'));
    const candidates = (list.data.messages || []).filter((m) => !seen.has(m.id));

    const items = [];
    for (const m of candidates) {
      const full = await gmail.users.messages.get({
        userId: 'me',
        id: m.id,
        format: 'metadata',
        metadataHeaders: ['From', 'Subject'],
      });
      const item = toMailItem(full.data, email);
      seen.add(m.id);
      // Só o que chegou depois da última verificação (com 1 min de tolerância de relógio).
      if (item.date >= lastCheck - 60 * 1000) items.push(item);
    }

    store.set('gmail.seenIds', [...seen].slice(-MAX_SEEN));
    store.set('gmail.lastCheck', startedAt);

    if (items.length === 1) {
      handlers.onMail({ kind: 'email', ...items[0] });
    } else if (items.length > 1) {
      items.sort((a, b) => b.date - a.date);
      handlers.onMail({ kind: 'emails', count: items.length, items: items.slice(0, 3), url: inboxUrl(email) });
    }
    return items.length;
  } catch (err) {
    const msg = err?.response?.data?.error_description || err?.message || String(err);
    if (/invalid_grant|unauthorized|401/i.test(msg)) {
      handlers.onError('auth', 'O acesso ao Gmail expirou ou foi revogado. Reconecte nas configurações.');
    } else if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|EAI_AGAIN|network/i.test(msg)) {
      console.warn('[clawdy] Sem rede para verificar e-mails:', msg); // silencioso: tenta no próximo ciclo
    } else {
      handlers.onError('other', `Erro ao verificar o Gmail: ${msg}`);
    }
    return 0;
  } finally {
    running = false;
  }
}
