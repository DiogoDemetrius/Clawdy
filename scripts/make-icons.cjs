// Gera os PNGs de ícone a partir de build/icon.svg usando o próprio Electron.
// Uso: npx electron scripts/make-icons.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'build', 'icon.svg'), 'utf8');

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 512, height: 512, show: false, transparent: true, frame: false,
    webPreferences: { offscreen: true },
  });
  const html = `<html><body style="margin:0;background:transparent">${svg}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 500));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  const out = [
    [path.join(root, 'build', 'icon.png'), 512],
    [path.join(root, 'src', 'assets', 'icon.png'), 256],
    [path.join(root, 'src', 'assets', 'tray.png'), 64],
  ];
  for (const [file, size] of out) {
    fs.writeFileSync(file, img.resize({ width: size, height: size, quality: 'best' }).toPNG());
    console.log('gerado', path.relative(root, file));
  }
  app.quit();
});
