// P2P для Windows: отдельное окно с приложением P2P. Само приложение (сайт) обновляется само — переустанавливать программу не нужно.
const { app, BrowserWindow, shell, Menu, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');

const URL = 'https://roza54468542-lgtm.github.io/limity/p2p/';
const ALLOW = [/^https:\/\/roza54468542-lgtm\.github\.io\/limity\//, /^https:\/\/[^/]*\.firebaseapp\.com\//, /^https:\/\/accounts\.google\.com\//];
const stateFile = () => path.join(app.getPath('userData'), 'window.json');
let win;

if (!app.requestSingleInstanceLock()) { app.quit(); }
else app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

function loadState() { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch (e) { return { width: 1440, height: 900 }; } }
function saveState() { try { if (!win) return; const b = win.getNormalBounds(); fs.writeFileSync(stateFile(), JSON.stringify(Object.assign(b, { max: win.isMaximized() }))); } catch (e) {} }

function create() {
  nativeTheme.themeSource = 'dark';
  const st = loadState();
  win = new BrowserWindow({
    x: st.x, y: st.y, width: st.width || 1440, height: st.height || 900, minWidth: 380, minHeight: 600,
    backgroundColor: '#0b0d10', title: 'P2P', icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, spellcheck: false }
  });
  Menu.setApplicationMenu(null);
  if (st.max) win.maximize();
  // P2P на ноуте сразу открывается на весь экран (F11 — выйти/вернуть)
  win.once('ready-to-show', () => { win.show(); win.setFullScreen(true); });
  win.loadURL(URL);
  // ссылки на Telegram, OKX, Bybit и т.п. — в обычном браузере
  win.webContents.setWindowOpenHandler(({ url }) => { if (ALLOW.some(r => r.test(url))) return { action: 'allow' }; shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!ALLOW.some(r => r.test(url))) { e.preventDefault(); shell.openExternal(url); } });
  // F5 / Ctrl+R — обновить, Ctrl+Shift+R — обновить без кэша, Ctrl +/−/0 — масштаб, F11 — во весь экран
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    const k = i.key.toLowerCase(), c = i.control || i.meta;
    if (k === 'f5' || (c && k === 'r')) { e.preventDefault(); (i.shift ? win.webContents.reloadIgnoringCache() : win.webContents.reload()); }
    else if (k === 'f11') { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
    else if (c && (k === '=' || k === '+')) { e.preventDefault(); win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5); }
    else if (c && k === '-') { e.preventDefault(); win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5); }
    else if (c && k === '0') { e.preventDefault(); win.webContents.setZoomLevel(0); }
    else if (k === 'f12') { e.preventDefault(); win.webContents.toggleDevTools(); }
  });
  // нет интернета при запуске — показываем понятный экран и пробуем снова
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="background:#0b0d10;color:#eef1f5;font:16px system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center"><div><h2>Нет связи</h2><p style="color:#8b93a1">Проверь интернет — попробую снова через 5 секунд.</p></div><script>setTimeout(function(){location.href=' + JSON.stringify(URL) + '},5000)</script></body>'));
  });
  ['resize', 'move', 'close'].forEach(ev => win.on(ev, saveState));
  win.on('closed', () => { win = null; });
}

app.setAppUserModelId('ua.p2p.desktop');   // уведомления Windows от имени «P2P»
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
