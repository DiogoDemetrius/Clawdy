// Constantes compartilhadas pelo processo principal.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Pasta src/ (funciona tanto em desenvolvimento quanto dentro do app.asar).
export const SRC_DIR = path.resolve(__dirname, '..');
export const ASSETS_DIR = path.join(SRC_DIR, 'assets');
export const PRELOAD_DIR = path.join(SRC_DIR, 'preload');
export const RENDERER_DIR = path.join(SRC_DIR, 'renderer');

export const IS_WIN = process.platform === 'win32';
export const IS_LINUX = process.platform === 'linux';

// Tamanho da janela do mascote (só o personagem; o balão é outra janela).
export const MASCOT_SIZE = { width: 120, height: 120 };

// Tempo de vida da dica em cache por janela (10 minutos).
export const TIP_CACHE_TTL_MS = 10 * 60 * 1000;

// Timeout do Claude Code no Modo A (60 segundos).
export const CLAUDE_TIMEOUT_MS = 60 * 1000;

// Escopo mínimo necessário: leitura do Gmail.
export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.readonly'];

export const DEFAULT_SHORTCUT = 'CommandOrControl+Alt+C';
