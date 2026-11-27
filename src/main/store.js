// Armazenamento local (JSON na pasta de dados do app) de configurações,
// posição do mascote, token do Gmail (criptografado) e contadores de uso.
import Store from 'electron-store';
import { safeStorage } from 'electron';
import { DEFAULT_SHORTCUT } from './constants.js';

export const store = new Store({
  name: 'clawdy',
  defaults: {
    position: null, // { x, y } do mascote
    settings: {
      intervalMin: 1, // intervalo de verificação do Gmail (minutos)
      tipMode: 'A', // 'A' = dica no balão (Claude Code) | 'B' = só montar o prompt
      capture: false, // enviar captura da janela
      claudePath: '', // vazio = auto-detectar
      autostart: false,
      notificationsPaused: false,
      shortcut: DEFAULT_SHORTCUT,
    },
    gmail: {
      email: null,
      clientEnc: null, // client_secret.json criptografado
      tokenEnc: null, // tokens OAuth criptografados
      lastCheck: 0, // epoch em ms da última verificação
      seenIds: [], // ids já avisados (evita aviso duplicado)
    },
    usage: {}, // { '2026-11': { A: 3, B: 1 } }
  },
});

// ---------- Configurações ----------
export function getSettings() {
  return store.get('settings');
}

export function setSettings(partial) {
  const next = { ...getSettings(), ...partial };
  store.set('settings', next);
  return next;
}

// ---------- Criptografia local (DPAPI no Windows, libsecret/kwallet no Linux) ----------
export function encrypt(obj) {
  const text = JSON.stringify(obj);
  if (safeStorage.isEncryptionAvailable()) {
    return 'enc:' + safeStorage.encryptString(text).toString('base64');
  }
  // Sem cofre do sistema disponível (raro): guarda só ofuscado e avisa no log.
  console.warn('[clawdy] safeStorage indisponível: dado salvo sem criptografia forte.');
  return 'b64:' + Buffer.from(text, 'utf8').toString('base64');
}

export function decrypt(value) {
  if (!value) return null;
  try {
    if (value.startsWith('enc:')) {
      return JSON.parse(safeStorage.decryptString(Buffer.from(value.slice(4), 'base64')));
    }
    if (value.startsWith('b64:')) {
      return JSON.parse(Buffer.from(value.slice(4), 'base64').toString('utf8'));
    }
  } catch (err) {
    console.error('[clawdy] Falha ao descriptografar:', err.message);
  }
  return null;
}

// ---------- Contador de dicas por mês ----------
function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function countTip(mode) {
  const key = monthKey();
  const usage = store.get('usage');
  const month = usage[key] || { A: 0, B: 0 };
  month[mode] = (month[mode] || 0) + 1;
  usage[key] = month;
  store.set('usage', usage);
}

export function getMonthUsage() {
  const key = monthKey();
  return { month: key, ...({ A: 0, B: 0, ...(store.get('usage')[key] || {}) }) };
}
