// Atalho global de teclado para esconder/mostrar o mascote.
import { globalShortcut } from 'electron';

let current = null;

/** Registra o atalho; devolve true se deu certo (false = combinação inválida ou já em uso). */
export function registerToggleShortcut(accelerator, onToggle) {
  if (current) globalShortcut.unregister(current);
  current = null;
  if (!accelerator) return false;
  try {
    const ok = globalShortcut.register(accelerator, onToggle);
    if (ok) current = accelerator;
    return ok;
  } catch {
    return false;
  }
}

export function unregisterAll() {
  globalShortcut.unregisterAll();
}
