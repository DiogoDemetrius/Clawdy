// Monta o conteúdo do balão conforme o tipo de aviso.
// Todo texto entra via textContent (nunca innerHTML) para evitar injeção de HTML
// vinda de assuntos de e-mail ou respostas.
const wrap = document.getElementById('wrap');
const card = document.getElementById('card');
const content = document.getElementById('content');
const closeBtn = document.getElementById('close');

// Quanto tempo cada tipo de balão fica na tela (ms). 0 = até fechar.
const DURATION = { email: 20000, emails: 20000, tip: 90000, info: 30000, thinking: 0 };

let hideTimer = null;
let remaining = 0;
let startedAt = 0;
let current = null;

// ---------- utilitários ----------
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'onclick') node.addEventListener('click', v);
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c != null) node.append(c);
  return node;
}

function button(label, onClick, primary = false) {
  return el('button', { class: `act${primary ? ' primary' : ''}`, onclick: (e) => { e.stopPropagation(); onClick(e); } }, label);
}

function startTimer(ms) {
  clearTimeout(hideTimer);
  remaining = ms;
  if (!ms) return;
  startedAt = Date.now();
  hideTimer = setTimeout(() => window.bubble.hide(), ms);
}

function reportSize() {
  if (!current) return; // nada para mostrar ainda
  // Altura do conteúdo + margens do #wrap. Medimos na hora (sem requestAnimationFrame,
  // que fica pausado enquanto a janela está escondida).
  window.bubble.resize(wrap.getBoundingClientRect().height);
}

// ---------- renderizadores por tipo ----------
const render = {
  email(p) {
    card.classList.add('clickable');
    card.onclick = () => window.bubble.action('openUrl', p.url);
    return [
      el('h1', {}, '📧 Novo e-mail'),
      el('p', { class: 'from' }, p.from),
      el('p', { class: 'subject' }, p.subject),
      p.snippet ? el('p', { class: 'snippet' }, p.snippet) : null,
      el('p', { class: 'muted' }, 'Clique para abrir no Gmail'),
    ];
  },

  emails(p) {
    card.classList.add('clickable');
    card.onclick = () => window.bubble.action('openUrl', p.url);
    const list = el('ul', { class: 'mails' }, ...p.items.map((m) =>
      el('li', {}, el('span', { class: 'from' }, m.from), ' — ', m.subject)));
    const more = p.count > p.items.length ? el('p', { class: 'muted' }, `+ ${p.count - p.items.length} outro(s)`) : null;
    return [el('h1', {}, `📬 ${p.count} e-mails novos`), list, more, el('p', { class: 'muted' }, 'Clique para abrir a Caixa de Entrada')];
  },

  thinking(p) {
    return [
      el('h1', {}, '💭 Pensando…'),
      el('p', {}, `Preparando dicas do Claude para ${p.app}`, el('span', { class: 'thinking-dots' }, el('span', {}, '.'), el('span', {}, '.'), el('span', {}, '.'))),
      el('p', { class: 'muted' }, 'Isso leva alguns segundos (máx. 60 s).'),
    ];
  },

  tip(p) {
    const title = `💡 Dicas para ${p.app}`;
    const list = el('ol', {}, ...p.tips.map((t) => el('li', {}, t)));
    const actions = el('div', { class: 'actions' });
    if (p.prompt) {
      const copy = button('Copiar prompt sugerido', () => {
        window.bubble.action('copyPrompt', p.prompt);
        copy.textContent = 'Copiado! ✓';
        setTimeout(() => { copy.textContent = 'Copiar prompt sugerido'; }, 1800);
      }, true);
      actions.append(copy);
    }
    actions.append(button('Gerar nova', () => window.bubble.action('regenerate')));
    return [
      el('h1', {}, title),
      p.cached ? el('p', { class: 'muted' }, 'Dica salva desta janela (últimos 10 min).') : null,
      list,
      actions,
    ];
  },

  info(p) {
    const actions = (p.actions || []).map((a, i) =>
      button(a.label, () => window.bubble.action(a.id, a.data), i === 0));
    return [
      el('h1', {}, p.title || 'Clawdy'),
      el('p', {}, p.text || ''),
      actions.length ? el('div', { class: 'actions' }, ...actions) : null,
    ];
  },
};

// ---------- eventos ----------
window.bubble.onShow((payload) => {
  current = payload;
  card.classList.remove('clickable');
  card.onclick = null;
  const fn = render[payload.kind] || render.info;
  content.replaceChildren(...fn(payload).filter(Boolean));
  // reinicia a animação de entrada
  card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
  reportSize();
  startTimer(DURATION[payload.kind] ?? 30000);
});

window.bubble.onPlace(({ side, tailX }) => {
  wrap.classList.toggle('above', side === 'above');
  wrap.classList.toggle('below', side === 'below');
  wrap.style.setProperty('--tail-x', `${Math.min(Math.max(tailX, 28), 292)}px`);
});

closeBtn.addEventListener('click', (e) => { e.stopPropagation(); window.bubble.hide(); });

// Pausa o tempo de sumir enquanto o mouse está em cima do balão.
card.addEventListener('mouseenter', () => {
  if (!hideTimer || !remaining) return;
  clearTimeout(hideTimer);
  hideTimer = null;
  remaining = Math.max(3000, remaining - (Date.now() - startedAt));
});
card.addEventListener('mouseleave', () => {
  if (current && remaining && !hideTimer) startTimer(remaining);
});

// Se o tamanho mudar (fontes carregando etc.), reavisa.
new ResizeObserver(reportSize).observe(wrap);
