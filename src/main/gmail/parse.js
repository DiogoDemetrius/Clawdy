// Funções auxiliares para transformar a resposta da Gmail API em dados para o balão.

/** Lê um cabeçalho (From, Subject...) de uma mensagem da Gmail API. */
function header(msg, name) {
  const h = msg.payload?.headers?.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return h?.value || '';
}

/** "Maria Silva <maria@x.com>" -> "Maria Silva"; sem nome, devolve o e-mail. */
export function senderName(from) {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  if (m) return m[1].trim() || m[2].trim();
  return from.trim();
}

/** Decodifica entidades HTML que a API deixa no snippet (&#39;, &amp;...). */
function decodeEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

/** Link que abre a mensagem no Gmail web, na conta certa. */
export function messageUrl(email, threadId) {
  const user = email ? encodeURIComponent(email) : '0';
  return `https://mail.google.com/mail/u/${user}/#inbox/${threadId}`;
}

export function inboxUrl(email) {
  const user = email ? encodeURIComponent(email) : '0';
  return `https://mail.google.com/mail/u/${user}/#inbox`;
}

/** Converte uma mensagem da API no formato usado pelo balão. */
export function toMailItem(msg, email) {
  return {
    id: msg.id,
    from: senderName(header(msg, 'From')) || '(sem remetente)',
    subject: header(msg, 'Subject') || '(sem assunto)',
    snippet: decodeEntities(msg.snippet || '').slice(0, 140),
    url: messageUrl(email, msg.threadId),
    date: Number(msg.internalDate || 0),
  };
}
