const os = require('os');
const { app, BrowserWindow, ipcMain, desktopCapturer, screen, shell, nativeImage, dialog, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');

let uIOhook = null, UiohookKey = null;
try { ({ uIOhook, UiohookKey } = require('uiohook-napi')); } catch (e) { console.error('uiohook failed', e); }

const confFile = () => path.join(app.getPath('userData'), 'config.json');
const shotsDir = () => { const d = path.join(app.getPath('pictures'), 'ScreenshotAI'); fs.mkdirSync(d, { recursive: true }); return d; };
const readConf = () => { try { return JSON.parse(fs.readFileSync(confFile(), 'utf8')); } catch { return {}; } };
const writeConf = (c) => fs.writeFileSync(confFile(), JSON.stringify(c, null, 2));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Папка данных: если осталась от прежней версии (screenshot-ai) — продолжаем ею пользоваться, чтобы чаты и настройки не пропали.
{ const ad = app.getPath('appData'), legacy = path.join(ad, 'screenshot-ai'); app.setPath('userData', fs.existsSync(legacy) ? legacy : path.join(ad, 'penenAPI')); }
// ---------- лёгкий режим для слабых ПК ----------
const flagsFile = () => path.join(app.getPath('userData'), 'flags.json');
let flags = null;
try { flags = JSON.parse(fs.readFileSync(flagsFile(), 'utf8')); } catch {}
if (!flags) { // при первом запуске сами определяем слабый компьютер
  flags = { lite: os.totalmem() <= 4.5 * 1024 ** 3 || os.cpus().length <= 2 };
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(flagsFile(), JSON.stringify(flags)); } catch {}
}
if (flags.lite) {
  app.disableHardwareAcceleration();               // без GPU-процесса: меньше памяти и нагрузки на слабых видеокартах
  app.commandLine.appendSwitch('renderer-process-limit', '1');
  app.commandLine.appendSwitch('js-flags', '--max-old-space-size=192');
  app.commandLine.appendSwitch('disable-background-networking');
}
ipcMain.on('lite:get', (e) => { e.returnValue = !!flags.lite; });
ipcMain.handle('lite:set', (_, v) => { flags.lite = !!v; try { fs.writeFileSync(flagsFile(), JSON.stringify(flags)); } catch {} return true; });
ipcMain.handle('app:restart', () => { app.relaunch(); app.exit(0); });
const EN = {
  'Некорректный ключ': 'Invalid key',
  'Ключ нельзя отправлять на «': 'The key cannot be sent to “',
  '» — адрес не подтверждён в настройках': '” — the address is not approved in settings',
  'Путь вне папки помощника': 'Path is outside the assistant folder',
  'Файл слишком большой': 'File is too large',
  'Этот файл недоступен': 'This file is not available',
  'Это не папка': 'Not a folder',
  'Это не файл': 'Not a file',
  'Бинарный файл': 'Binary file',
  'Это не картинка': 'Not an image',
  'Файлы такого типа создавать нельзя': 'This file type cannot be created',
  'Файл больше 5 МБ': 'File is larger than 5 MB',
  'По этому пути папка': 'This path is a folder',
  'Корневую папку удалять нельзя': 'The root folder cannot be deleted',
  'Неизвестная операция': 'Unknown operation',
  'Выбери картинки': 'Choose pictures',
  'Без разрешения «Поверх других окон» плавающая кнопка не работает': 'The floating button does not work without the “Display over other apps” permission',
  'Запись экрана не разрешена': 'Screen recording was not allowed',
  'Не удалось открыть картинку': 'Could not open the image',
  'Включи «Поверх других окон» для penenAPI и вернись назад': 'Enable “Display over other apps” for penenAPI and come back',
  'Сначала включи плавающую кнопку в настройках': 'First enable the floating button in settings',
  'Не удалось сделать скриншот': 'Could not take a screenshot',
  'Новый адрес провайдера': 'New provider address',
  'Отправлять ваш API-ключ на «': 'Send your API key to “',
  '»? Разрешай, только если доверяешь этому серверу.': '”? Allow only if you trust this server.',
  'Разрешить': 'Allow',
  'Отмена': 'Cancel',
  'Выбери видео': 'Choose a video',
  'Скопировано': 'Copied',
  'Не удалось запустить: ': 'Could not start: ',
  'Плавающая кнопка включена': 'Floating button is on',
  'Плавающая кнопка': 'Floating button',
  'Плавающая кнопка выключена из-за бездействия': 'Floating button turned off due to inactivity',
  'Нет разрешения «Поверх других окон»': 'No “Display over other apps” permission',
  'Спросить ещё…': 'Ask more…',
  'Не удалось показать окно: ': 'Could not show the window: ',
  'Что на скриншоте? Если там задача или вопрос — реши/ответь.': 'What is in the screenshot? If it contains a task or a question, solve/answer it.',
  '[скриншот]': '[screenshot]',
  'Думаю…': 'Thinking…',
  'Нет API-ключа. Открой приложение и вставь его в настройках.': 'No API key. Open the app and paste it in Settings.',
  'Ошибка: ': 'Error: ',
  'Ошибка ': 'Error ',
  'Приложение': 'App',
  'Файл больше 2 МБ': 'File is larger than 2 MB',
  'Бинарный файл, читать как текст нельзя': 'Binary file, cannot be read as text',
  'Картинка больше 5 МБ': 'Image is larger than 5 MB',
  'Нет содержимого': 'No content',
  'Путь вне папок, разрешённых помощнику': 'Path is outside the folders allowed for the assistant',
  'Это защищённый файл — доступ закрыт': 'This is a protected file — access denied',
  'Помощник просит разрешение': 'The assistant asks for permission',
  'Доступ помощника к файлам выключен': 'Assistant file access is turned off',
  'Файлы такого типа (exe, dll, bat, ps1 и т. п.) создавать нельзя': 'Files of this type (exe, dll, bat, ps1, etc.) cannot be created',
  'Помощник хочет ПЕРЕЗАПИСАТЬ файл:\n': 'The assistant wants to OVERWRITE a file:\n',
  'Пользователь отказал': 'The user declined',
  'Помощник хочет УДАЛИТЬ:\n': 'The assistant wants to DELETE:\n',
  'Папка, с которой может работать помощник': 'Folder the assistant may work with',
  'Нельзя дать доступ к корню диска': 'Cannot grant access to a drive root',
  'Папка слишком широкая или содержит файлы приложения. Выбери конкретную папку, например «Документы» или «Рабочий стол».': 'The folder is too broad or contains app files. Pick a specific folder, e.g. “Documents” or “Desktop”.',
  'Шифрование недоступно в этой системе': 'Encryption is not available on this system',
  'Ключ будет передаваться только на этот сервер. Разрешай, только если доверяешь ему.': 'The key will be sent only to this server. Allow only if you trust it.'
};
const L = (ru) => (flags.lang !== 'ru' && EN[ru]) || ru;
ipcMain.handle('lang:set', (_, l) => { flags.lang = l === 'ru' ? 'ru' : 'en'; try { fs.writeFileSync(flagsFile(), JSON.stringify(flags)); } catch {} return true; });
let win;
let curOp = 1, hideMode = 'protect', mode = 'full', savedBounds = null;
const MIN = { full: [640, 480], mini: [320, 280] };

function setOp(v) { curOp = Math.min(1, Math.max(0.2, Number(v) || 1)); win.setOpacity(curOp); win.webContents.send('op', curOp); }

function createWindow() {
  win = new BrowserWindow({
    width: 1000, height: 720, frame: false, transparent: !flags.lite, backgroundColor: flags.lite ? '#000000' : '#00000000',
    resizable: false, hasShadow: false, icon: path.join(__dirname, 'icon.ico'), alwaysOnTop: true, title: 'penenAPI',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  win.setMenuBarVisibility(false);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.loadFile(path.join(__dirname, 'index.html'));
}

async function takeShot() {
  // protect: окно остаётся на экране, но на время съёмки исключается из захвата (без мигания)
  const protect = hideMode === 'protect';
  if (protect) { win.setContentProtection(true); await sleep(60); }
  else { win.setOpacity(0); await sleep(160); }
  try {
    const d = screen.getPrimaryDisplay();
    const { width, height } = d.size;
    const sf = d.scaleFactor || 1;
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(width * sf), height: Math.round(height * sf) } });
    const src = sources.find(s => String(s.display_id) === String(d.id)) || sources[0];
    const png = src.thumbnail.toPNG();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(shotsDir(), `shot_${stamp}.png`);
    fs.writeFileSync(file, png);
    return { file, b64: png.toString('base64') };
  } finally {
    if (protect) win.setContentProtection(false); else win.setOpacity(curOp);
  }
}

async function doShot(auto) {
  try {
    const { file, b64 } = await takeShot();
    win && win.webContents.send('shot', { file, b64, auto });
  } catch (e) {
    win && win.webContents.send('error', String(e));
  }
}

ipcMain.handle('conf:get', () => readConf());
ipcMain.handle('conf:set', (_, c) => { writeConf(c); return true; });
ipcMain.handle('shot', () => doShot(false));
ipcMain.handle('ontop', (_, v) => { win.setAlwaysOnTop(!!v, 'screen-saver'); return !!v; });
ipcMain.handle('opacity', (_, v) => { setOp(v); return true; });
ipcMain.handle('hidemode', (_, v) => { hideMode = v === 'opacity' ? 'opacity' : 'protect'; return hideMode; });
function setWinSize(w, h) {
  const b = win.getBounds();
  const tgt = { x: b.x, y: b.y, width: Math.round(w), height: Math.round(h) };
  win.setMinimumSize(0, 0); win.setMaximumSize(0, 0);
  win.setBounds(tgt);
  let n = 0;
  const chk = () => { const c = win.getBounds(); if ((c.width !== tgt.width || c.height !== tgt.height) && n++ < 5) { win.setBounds(tgt); setTimeout(chk, 60); } };
  setTimeout(chk, 60);
}
ipcMain.handle('mode', (_, m) => {
  const want = m === 'mini' ? 'mini' : 'full';
  if (want !== mode) {
    if (want === 'mini') { savedBounds = win.getBounds(); setWinSize(420, 540); }
    else { setWinSize(savedBounds ? savedBounds.width : 1000, savedBounds ? savedBounds.height : 720); }
    mode = want;
  }
  win.webContents.send('mode', mode);
  return mode;
});
ipcMain.on('resize', (_, { w, h }) => {
  const m = MIN[mode];
  win.setSize(Math.max(m[0], Math.round(w)), Math.max(m[1], Math.round(h)));
});
ipcMain.on('win', (_, a) => { if (a === 'min') win.minimize(); if (a === 'close') win.close(); });
ipcMain.handle('models', async (_, { baseUrl, key }) => {
  try {
    const r = await fetch(baseUrl.replace(/\/+$/, '') + '/models', { headers: { Authorization: 'Bearer ' + key } });
    const j = await r.json();
    if (!r.ok) return { ok: false, text: JSON.stringify(j).slice(0, 400) };
    return { ok: true, ids: (j.data || []).map(x => x.id).filter(Boolean) };
  } catch (e) { return { ok: false, text: String(e) }; }
});
const modsFile = () => path.join(app.getPath('userData'), 'mods.json');
const readMods = () => { try { return JSON.parse(fs.readFileSync(modsFile(), 'utf8')); } catch { return []; } };
ipcMain.handle('mods:get', () => readMods());
ipcMain.handle('mods:set', (_, m) => { fs.writeFileSync(modsFile(), JSON.stringify(m, null, 2)); return true; });
ipcMain.handle('mods:run', async (_, code) => { try { await win.webContents.executeJavaScript(String(code)); return { ok: true }; } catch (e) { return { ok: false, text: String(e) }; } });
ipcMain.handle('seticon', (_, dataUrl) => { try { const img = nativeImage.createFromDataURL(String(dataUrl)); if (img.isEmpty()) return false; win.setIcon(img); return true; } catch { return false; } });
ipcMain.handle('reload', () => { win.webContents.reload(); return true; });
ipcMain.handle('open-folder', () => shell.openPath(shotsDir()));
ipcMain.handle('api', async (_, { baseUrl, key, body }) => {
  try {
    const r = await fetch(baseUrl.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(body)
    });
    const text = await r.text();
    return { ok: r.ok, status: r.status, text };
  } catch (e) { return { ok: false, status: 0, text: String(e) }; }
});

// ---------- файлы помощника (песочница) ----------
const fsp = fs.promises;
const wsDir = () => { const d = path.join(app.getPath('userData'), 'workspace'); fs.mkdirSync(d, { recursive: true }); return d; };
const grantsFile = () => path.join(app.getPath('userData'), 'fs-grants.json');
const readGrants = () => { try { return JSON.parse(fs.readFileSync(grantsFile(), 'utf8')).filter(p => typeof p === 'string'); } catch { return []; } };
const writeGrants = (g) => fs.writeFileSync(grantsFile(), JSON.stringify(g, null, 2));
let fsOn = true;
const lc = (s) => (process.platform === 'win32' ? s.toLowerCase() : s);
const inside = (child, parent) => { const r = path.relative(lc(path.resolve(parent)), lc(path.resolve(child))); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
const realOf = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
function realpathLoose(abs) {
  let cur = abs; const rest = [];
  for (;;) {
    try { return path.join(fs.realpathSync(cur), ...rest.reverse()); }
    catch { const parent = path.dirname(cur); if (parent === cur) return abs; rest.push(path.basename(cur)); cur = parent; }
  }
}
const protectedDirs = () => [path.dirname(process.execPath), process.resourcesPath, app.getAppPath(), __dirname, process.env.WINDIR, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData].filter(Boolean).map(realOf);
const BAD_NAME = /^(\.env.*|id_rsa.*|id_ed25519.*|.*\.(pem|key|pfx|p12|kdbx|ppk))$/i;
const BAD_EXT = /\.(exe|dll|bat|cmd|ps1|vbs|vbe|msi|lnk|scr|sys|com|reg|hta|cpl|jar|msc|wsf)$/i;
function isProtected(real) {
  if (protectedDirs().some(d => inside(real, d))) return true;
  const ud = realOf(app.getPath('userData'));
  if (inside(real, ud) && !inside(real, realOf(wsDir()))) return true;
  return BAD_NAME.test(path.basename(real));
}
function resolveSafe(p) {
  const base = wsDir();
  const abs = path.isAbsolute(String(p)) ? path.resolve(String(p)) : path.resolve(base, String(p || '.'));
  const real = realpathLoose(abs);
  const roots = [base, ...readGrants()].map(realOf);
  const root = roots.find(r => inside(real, r));
  if (!root) throw new Error(L('Путь вне папок, разрешённых помощнику'));
  if (isProtected(real)) throw new Error(L('Это защищённый файл — доступ закрыт'));
  return { abs: real, root, inWs: inside(real, realOf(wsDir())) };
}
async function confirmFs(text) {
  const r = await dialog.showMessageBox(win, { type: 'warning', buttons: [L('Разрешить'), L('Отмена')], defaultId: 1, cancelId: 1, title: L('Помощник просит разрешение'), message: text });
  return r.response === 0;
}
const IMG = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
async function fsDo(op, a) {
  if (!fsOn) throw new Error(L('Доступ помощника к файлам выключен'));
  if (op === 'read' && String(a.p || '').startsWith('app:')) {
    const n = String(a.p).slice(4);
    if (!['index.html', 'app.js'].includes(n)) throw new Error(L('Этот файл недоступен'));
    const t = await fsp.readFile(path.join(__dirname, n), 'utf8');
    return { text: t.slice(0, 60000), truncated: t.length > 60000, readonly: true };
  }
  const s = resolveSafe(a.p);
  switch (op) {
    case 'list': {
      if (!(await fsp.stat(s.abs)).isDirectory()) throw new Error(L('Это не папка'));
      const out = [];
      for (const e of (await fsp.readdir(s.abs, { withFileTypes: true })).slice(0, 500)) {
        const full = path.join(s.abs, e.name); if (isProtected(full)) continue;
        let size = 0; if (e.isFile()) { try { size = (await fsp.stat(full)).size; } catch {} }
        out.push({ name: e.name, type: e.isDirectory() ? 'dir' : 'file', size });
      }
      return { path: s.abs, items: out };
    }
    case 'read': {
      const st = await fsp.stat(s.abs); if (!st.isFile()) throw new Error(L('Это не файл'));
      if (st.size > 2 * 1024 * 1024) throw new Error(L('Файл больше 2 МБ'));
      const buf = await fsp.readFile(s.abs);
      if (buf.subarray(0, 4000).includes(0)) throw new Error(L('Бинарный файл, читать как текст нельзя'));
      const t = buf.toString('utf8'); return { text: t.slice(0, 200000), truncated: t.length > 200000 };
    }
    case 'dataurl': {
      const mime = IMG[path.extname(s.abs).toLowerCase()]; if (!mime) throw new Error(L('Это не картинка'));
      const st = await fsp.stat(s.abs); if (st.size > 5 * 1024 * 1024) throw new Error(L('Картинка больше 5 МБ'));
      return 'data:' + mime + ';base64,' + (await fsp.readFile(s.abs)).toString('base64');
    }
    case 'write': {
      if (BAD_EXT.test(s.abs)) throw new Error(L('Файлы такого типа (exe, dll, bat, ps1 и т. п.) создавать нельзя'));
      if (typeof a.content !== 'string') throw new Error(L('Нет содержимого'));
      const buf = a.base64 ? Buffer.from(a.content, 'base64') : Buffer.from(a.content, 'utf8');
      if (buf.length > 5 * 1024 * 1024) throw new Error(L('Файл больше 5 МБ'));
      const exists = fs.existsSync(s.abs);
      if (exists && fs.statSync(s.abs).isDirectory()) throw new Error(L('По этому пути папка'));
      if (exists && !s.inWs && !(await confirmFs(L('Помощник хочет ПЕРЕЗАПИСАТЬ файл:\n') + s.abs))) throw new Error(L('Пользователь отказал'));
      await fsp.mkdir(path.dirname(s.abs), { recursive: true });
      await fsp.writeFile(s.abs, buf); return { path: s.abs, size: buf.length };
    }
    case 'mkdir': await fsp.mkdir(s.abs, { recursive: true }); return { path: s.abs };
    case 'remove': {
      if (lc(s.abs) === lc(s.root)) throw new Error(L('Корневую папку удалять нельзя'));
      if (!s.inWs && !(await confirmFs(L('Помощник хочет УДАЛИТЬ:\n') + s.abs))) throw new Error(L('Пользователь отказал'));
      const st = await fsp.stat(s.abs);
      if (st.isDirectory()) { if (s.inWs) await fsp.rm(s.abs, { recursive: true }); else await fsp.rmdir(s.abs); } else await fsp.unlink(s.abs);
      return { path: s.abs };
    }
    default: throw new Error(L('Неизвестная операция'));
  }
}
ipcMain.handle('fs:op', async (_, op, a) => { try { return { ok: true, data: await fsDo(op, a || {}) }; } catch (e) { return { ok: false, error: String(e.message || e) }; } });
ipcMain.handle('fs:enable', (_, v) => { fsOn = !!v; return fsOn; });
ipcMain.handle('fs:grants', () => readGrants());
ipcMain.handle('fs:ungrant', (_, p) => { writeGrants(readGrants().filter(x => x !== p)); return true; });
ipcMain.handle('fs:openws', () => shell.openPath(wsDir()));
ipcMain.handle('fs:grant', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: L('Папка, с которой может работать помощник') });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const p = realOf(r.filePaths[0]);
  if (path.parse(p).root === p) return { error: L('Нельзя дать доступ к корню диска') };
  const ud = realOf(app.getPath('userData'));
  if (isProtected(p) || [...protectedDirs(), ud].some(d => inside(d, p))) return { error: L('Папка слишком широкая или содержит файлы приложения. Выбери конкретную папку, например «Документы» или «Рабочий стол».') };
  const g = readGrants(); if (!g.includes(p)) { g.push(p); writeGrants(g); }
  return { ok: true };
});

// ---------- защищённое хранение ключа ----------
const { safeStorage } = require('electron');
const secretFile = () => path.join(app.getPath('userData'), 'secret.bin');
const provFile = () => path.join(app.getPath('userData'), 'providers.json');
const BUILTIN_HOSTS = ['routerai.ru', 'api.deepseek.com'];
const approvedHosts = () => { try { return JSON.parse(fs.readFileSync(provFile(), 'utf8')); } catch { return []; } };
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
const hostAllowed = (u) => { const h = hostOf(u); return !!h && (BUILTIN_HOSTS.includes(h) || approvedHosts().includes(h)); };
function getKey() { try { if (!safeStorage.isEncryptionAvailable()) return ''; return safeStorage.decryptString(fs.readFileSync(secretFile())); } catch { return ''; } }
// Страница никогда не видит ключ: она передаёт метку '@secure', а ключ подставляется здесь и только для разрешённых адресов.
function resolveKey(url, key) {
  if (key === '@secure') { if (!hostAllowed(url)) throw new Error(L('Ключ нельзя отправлять на «') + hostOf(url) + L('» — адрес не подтверждён в настройках')); return getKey(); }
  return '';
}
const authH = (k) => (k ? { Authorization: 'Bearer ' + k } : {});
ipcMain.handle('key:set', (_, k) => {
  k = String(k || '').trim(); if (!k || k.length > 600) throw new Error(L('Некорректный ключ'));
  if (!safeStorage.isEncryptionAvailable()) throw new Error(L('Шифрование недоступно в этой системе'));
  fs.writeFileSync(secretFile(), safeStorage.encryptString(k)); return true;
});
ipcMain.handle('key:has', () => !!getKey());
ipcMain.handle('key:clear', () => { try { fs.unlinkSync(secretFile()); } catch {} return true; });
ipcMain.handle('provider:set', async (_, url) => {
  const h = hostOf(url); if (!h) return false; if (hostAllowed(url)) return true;
  const local = /^(localhost|127\.0\.0\.1)$/.test(h);
  if (!/^https:\/\//i.test(url) && !(local && /^http:\/\//i.test(url))) return false;
  const r = await dialog.showMessageBox(win, { type: 'warning', buttons: [L('Разрешить'), L('Отмена')], defaultId: 1, cancelId: 1, title: L('Новый адрес провайдера'), message: L('Отправлять ваш API-ключ на «') + h + '»?', detail: L('Ключ будет передаваться только на этот сервер. Разрешай, только если доверяешь ему.') });
  if (r.response !== 0) return false;
  const a = approvedHosts(); a.push(h); fs.writeFileSync(provFile(), JSON.stringify(a)); return true;
});

// ---------- сеть, файлы, PDF ----------
const streams = new Map();
ipcMain.handle('stream:start', async (e, id, { url, key, body }) => {
  const ac = new AbortController(); streams.set(id, ac);
  const send = (o) => { try { if (!e.sender.isDestroyed()) e.sender.send('stream:ev', Object.assign({ id }, o)); } catch {} };
  try {
    const k = resolveKey(url, key);
    const r = await fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Accept: 'text/event-stream' }, authH(k)), body: JSON.stringify(body), signal: ac.signal });
    const reader = r.body.getReader(), dec = new TextDecoder();
    for (;;) { const { done, value } = await reader.read(); if (done) break; send({ type: 'chunk', data: dec.decode(value, { stream: true }) }); }
    send({ type: 'done', status: r.status });
  } catch (err) { send({ type: 'done', status: ac.signal.aborted ? -1 : 0, error: ac.signal.aborted ? '' : String(err.message || err) }); }
  finally { streams.delete(id); }
  return true;
});
ipcMain.on('stream:cancel', (_, id) => { const a = streams.get(id); if (a) a.abort(); });
ipcMain.handle('http:request', async (_, { url, key, method, body }) => {
  try {
    const k = resolveKey(url, key);
    const r = await fetch(url, { method: method || 'GET', headers: Object.assign({ 'Content-Type': 'application/json' }, authH(k)), body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, text: await r.text() };
  } catch (err) { return { status: 0, text: String(err.message || err) }; }
});
ipcMain.handle('http:download', async (_, { url, key, ext }) => {
  try {
    const k = resolveKey(url, key);
    const dir = path.join(app.getPath('userData'), 'media'); fs.mkdirSync(dir, { recursive: true });
    const r = await fetch(url, { headers: authH(k) });
    if (!r.ok) return { ok: false, error: 'HTTP ' + r.status };
    const file = path.join(dir, Date.now() + '.' + String(ext || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 5));
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return { ok: true, path: file };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('file:saveas', async (_, { name, b64, path: src }) => {
  try {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), String(name || 'file').replace(/[\\/:*?"<>|]+/g, '_')) });
    if (r.canceled || !r.filePath) return { ok: false };
    if (src && fs.existsSync(src) && inside(src, path.join(app.getPath('userData'), 'media'))) fs.copyFileSync(src, r.filePath);
    else fs.writeFileSync(r.filePath, Buffer.from(b64 || '', 'base64'));
    return { ok: true, path: r.filePath };
  } catch (err) { return { ok: false, error: String(err) }; }
});
ipcMain.handle('file:pdf', async (_, { html }) => {
  const tmp = path.join(app.getPath('temp'), 'penenapi_' + Date.now() + '.html');
  let w = null;
  try {
    fs.writeFileSync(tmp, String(html), 'utf8');
    w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    await w.loadFile(tmp);
    const buf = await w.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
    return { ok: true, b64: buf.toString('base64') };
  } catch (err) { return { ok: false, error: String(err) }; }
  finally { try { if (w) w.destroy(); } catch {} try { fs.unlinkSync(tmp); } catch {} }
});
ipcMain.handle('clip:copy', (_, t) => { clipboard.writeText(String(t)); return true; });

app.whenReady().then(() => {
  createWindow();
  if (uIOhook) {
    const down = new Set(); let fired = false;
    const MINUS = [UiohookKey.Minus, UiohookKey.NumpadSubtract], EQ = [UiohookKey.Equal];
    uIOhook.on('keydown', (e) => {
      down.add(e.keycode);
      if (e.ctrlKey && e.altKey && e.keycode === UiohookKey.ArrowUp) setOp(curOp + 0.1);
      if (e.ctrlKey && e.altKey && e.keycode === UiohookKey.ArrowDown) setOp(curOp - 0.1);
      if (e.ctrlKey && e.altKey && e.keycode === UiohookKey.R) { try { fs.writeFileSync(modsFile(), '[]'); } catch {} win.webContents.send('reset-mods'); }
      const m = MINUS.some(k => down.has(k)), q = EQ.some(k => down.has(k));
      if (m && q && !fired) { fired = true; doShot(true); }
    });
    uIOhook.on('keyup', (e) => { down.delete(e.keycode); if (!MINUS.some(k => down.has(k)) || !EQ.some(k => down.has(k))) fired = false; });
    uIOhook.start();
  }
});
app.on('window-all-closed', () => { try { uIOhook && uIOhook.stop(); } catch {} app.quit(); });
