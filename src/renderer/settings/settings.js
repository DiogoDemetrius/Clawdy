// Tela de configurações: lê o estado do processo principal e salva mudanças na hora.
const api = window.settingsApi;
const $ = (id) => document.getElementById(id);

function msg(id, text, ok = true) {
  const n = $(id);
  n.textContent = text;
  n.className = `msg ${text ? (ok ? 'ok' : 'err') : ''}`;
}

async function load() {
  const s = await api.get();
  $('version').textContent = `Versão ${s.version} · ${s.platform === 'win32' ? 'Windows' : 'Linux'}`;

  // Gmail
  $('gmailStatus').textContent = s.gmail.connected
    ? `Conectado: ${s.gmail.email || '(conta)'}`
    : s.gmail.hasClient ? 'Credenciais importadas — falta conectar' : 'Não conectado';
  $('btnConnect').disabled = !s.gmail.hasClient;
  $('btnConnect').textContent = s.gmail.connected ? 'Reconectar' : '2. Conectar com Google';
  $('btnDisconnect').disabled = !s.gmail.connected;
  $('btnCheck').disabled = !s.gmail.connected;
  $('interval').value = s.settings.intervalMin;
  $('paused').checked = s.settings.notificationsPaused;

  // Dicas
  document.querySelectorAll('input[name=mode]').forEach((r) => { r.checked = r.value === s.settings.tipMode; });
  $('capture').checked = s.settings.capture;

  // Sistema
  $('autostart').checked = s.autostart;
  if (document.activeElement !== $('shortcut')) $('shortcut').value = s.settings.shortcut;

  // Uso
  $('month').textContent = `(${s.usage.month})`;
  $('usageA').textContent = s.usage.A;
  $('usageB').textContent = s.usage.B;
}

function showClaude(st) {
  $('claudePath').textContent = st.path || 'não encontrado';
  if (!st.installed) {
    $('claudeStatus').textContent = '❌ Não instalado (ou caminho inválido). Veja o README para instalar.';
  } else {
    const login = st.loggedIn === true ? '✅ login encontrado' : '⚠️ login não detectado: rode "claude" e use /login';
    $('claudeStatus').textContent = `${st.version} · ${login}`;
  }
}

// ---------- Gmail ----------
$('btnImport').onclick = async () => {
  const r = await api.importClient();
  if (r.canceled) return;
  msg('gmailMsg', r.ok ? 'Credenciais importadas. Agora clique em "Conectar com Google".' : r.error, r.ok);
  load();
};

$('btnConnect').onclick = async () => {
  msg('gmailMsg', 'Abrindo o navegador… faça login e autorize o Clawdy.');
  $('btnConnect').disabled = true;
  const r = await api.connectGmail();
  msg('gmailMsg', r.ok ? `Conectado como ${r.email}! 🎉` : r.error, r.ok);
  load();
};

$('btnDisconnect').onclick = async () => {
  await api.disconnectGmail();
  msg('gmailMsg', 'Gmail desconectado e token apagado deste computador.');
  load();
};

$('btnCheck').onclick = () => api.checkNow();

$('interval').onchange = () => api.set({ intervalMin: $('interval').value }).then(load);
$('paused').onchange = () => api.set({ notificationsPaused: $('paused').checked });

// ---------- Dicas ----------
document.querySelectorAll('input[name=mode]').forEach((r) => {
  r.onchange = () => api.set({ tipMode: r.value });
});
$('capture').onchange = () => api.set({ capture: $('capture').checked });
$('btnAuto').onclick = async () => { $('claudePath').textContent = 'detectando…'; showClaude(await api.autoClaude()); };
$('btnChoose').onclick = async () => showClaude(await api.chooseClaude());

// ---------- Sistema ----------
$('autostart').onchange = () => api.set({ autostart: $('autostart').checked }).then(load);
$('shortcut').onchange = async () => {
  const r = await api.set({ shortcut: $('shortcut').value.trim() });
  msg('shortcutMsg', r.ok ? 'Atalho salvo.' : r.error, r.ok);
  if (!r.ok) load();
};

api.onChanged(load);
load();
api.claudeStatus().then(showClaude);
