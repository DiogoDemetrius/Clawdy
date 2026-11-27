// Captura (print) de UMA janela específica usando o desktopCapturer do Electron.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { app, desktopCapturer } from 'electron';

/**
 * Gera o PNG da janela indicada.
 * @param {{id:string,title:string}} win  janela retornada por getActiveWindow()
 * @param {'temp'|'pictures'} where  'temp' = arquivo temporário (Modo A); 'pictures' = Imagens/Clawdy (Modo B)
 * @returns {Promise<{file:string, dir:string|null}|null>}  dir = pasta temporária a apagar depois
 */
export async function captureWindow(win, where = 'temp') {
  if (!win) return null;
  const sources = await desktopCapturer.getSources({
    types: ['window'],
    thumbnailSize: { width: 1600, height: 1000 }, // tamanho máx.; mantém a proporção
    fetchWindowIcons: false,
  });
  // Casamos pelo identificador nativo (HWND/XID); se não achar, pelo título.
  const src =
    sources.find((s) => s.id.startsWith(`window:${win.id}:`)) ||
    sources.find((s) => s.name && s.name === win.title);
  if (!src || src.thumbnail.isEmpty()) return null;

  const png = src.thumbnail.toPNG();
  if (where === 'pictures') {
    const dir = path.join(app.getPath('pictures'), 'Clawdy');
    await fs.mkdir(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const file = path.join(dir, `clawdy-${stamp}.png`);
    await fs.writeFile(file, png);
    return { file, dir: null };
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'clawdy-'));
  const file = path.join(dir, 'janela.png');
  await fs.writeFile(file, png);
  return { file, dir };
}

/** Apaga a pasta temporária criada pela captura. */
export async function discardCapture(capture) {
  if (capture?.dir) await fs.rm(capture.dir, { recursive: true, force: true }).catch(() => {});
}
