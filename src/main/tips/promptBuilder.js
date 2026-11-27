// Monta os prompts a partir do contexto da janela ativa.

function describe(win) {
  if (!win) return '- Aplicativo: não identificado (talvez a área de trabalho)';
  const lines = [`- Aplicativo: ${win.app}${win.exe && win.exe !== win.app ? ` (processo: ${win.exe})` : ''}`];
  if (win.webApp) lines.push(`- Site/app web provável: ${win.webApp}`);
  lines.push(`- Título da janela: "${(win.title || '(sem título)').slice(0, 300)}"`);
  return lines.join('\n');
}

/**
 * Modo A: prompt para o Claude Code (claude -p). Pede resposta em JSON
 * para o app conseguir mostrar as dicas e o botão "Copiar prompt sugerido".
 */
export function buildTipPrompt(win, capturePath) {
  return [
    'Você é o Clawdy, um mascote que ensina pessoas a aproveitar o Claude (claude.ai, app do Claude no computador e no celular, Projetos, Artefatos, conectores como Gmail/Drive/Calendar, Claude no Chrome, Claude Code) no dia a dia.',
    '',
    'Neste momento o usuário está usando:',
    describe(win),
    capturePath
      ? `\nHá uma captura de tela dessa janela em: ${capturePath}\nAbra essa imagem com a ferramenta Read para entender o que está sendo feito. Não comente dados pessoais que aparecerem nela.`
      : '',
    '',
    'Tarefa: escreva 3 dicas curtas e práticas, em português do Brasil, de como ele poderia usar o Claude naquilo que está fazendo agora (no máximo 80 palavras somando as 3), e 1 prompt pronto para ele colar no Claude.',
    'Seja concreto para esse app/tarefa; evite dicas genéricas. Não use ferramentas além de ler a imagem (se houver).',
    '',
    'Responda SOMENTE com JSON válido, sem markdown nem texto extra, neste formato:',
    '{"dicas":["dica 1","dica 2","dica 3"],"prompt":"prompt pronto para colar"}',
  ].join('\n');
}

/** Modo B: prompt que o próprio usuário cola no claude.ai. */
export function buildPastePrompt(win, withScreenshot) {
  const where = win
    ? `Estou usando ${win.webApp ? `${win.webApp} no ${win.app}` : win.app} agora, na janela "${(win.title || '').slice(0, 300)}".`
    : 'Estou trabalhando no meu computador agora.';
  return [
    where,
    withScreenshot ? 'Anexei um print dessa janela para você ver o que estou fazendo.' : '',
    'Me dê 3 dicas curtas e práticas de como você pode me ajudar com o que estou fazendo neste momento,',
    'e no final escreva 1 prompt pronto que eu possa usar em seguida para começar.',
  ].filter(Boolean).join(' ');
}
