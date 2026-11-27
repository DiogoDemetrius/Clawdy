// Modo B: "Só montar o prompt" — não chama o Claude (zero consumo).
import { clipboard, shell } from 'electron';
import { buildPastePrompt } from './promptBuilder.js';
import { captureWindow } from '../context/capture.js';
import { getSettings, countTip } from '../store.js';

export async function tipModeB(win) {
  const wantsCapture = getSettings().capture;
  const capture = wantsCapture ? await captureWindow(win, 'pictures').catch(() => null) : null;

  const prompt = buildPastePrompt(win, !!capture);
  clipboard.writeText(prompt);
  await shell.openExternal('https://claude.ai/new');
  countTip('B');

  let text = 'É só colar no Claude (Ctrl+V).';
  const actions = [];
  if (capture) {
    text += ' Não esqueça de anexar o print que salvei em Imagens/Clawdy.';
    actions.push({ id: 'showFile', label: 'Mostrar print', data: capture.file });
  } else if (wantsCapture) {
    text += ' (Não consegui capturar a janela desta vez.)';
  }
  return { kind: 'info', title: 'Prompt copiado!', text, actions };
}
