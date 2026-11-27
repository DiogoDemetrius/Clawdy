// Guarda a última dica de cada janela por 10 minutos (só em memória).
import { TIP_CACHE_TTL_MS } from '../constants.js';

const cache = new Map();

function keyOf(win) {
  return win ? `${win.exe}|${win.title}` : 'desconhecida';
}

export function getCachedTip(win) {
  const k = keyOf(win);
  const hit = cache.get(k);
  if (!hit) return null;
  if (Date.now() - hit.ts > TIP_CACHE_TTL_MS) { cache.delete(k); return null; }
  return hit;
}

export function setCachedTip(win, tip) {
  // Limpa itens vencidos para não crescer indefinidamente.
  for (const [k, v] of cache) if (Date.now() - v.ts > TIP_CACHE_TTL_MS) cache.delete(k);
  cache.set(keyOf(win), { ...tip, ts: Date.now() });
}
