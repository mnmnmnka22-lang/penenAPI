(() => {
'use strict';
const $ = (i) => document.getElementById(i);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const raf = window.requestAnimationFrame ? (f) => window.requestAnimationFrame(f) : (f) => setTimeout(f, 16);
const toB64 = (s) => btoa(unescape(encodeURIComponent(s)));
const fmtSize = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' МБ' : n > 1024 ? Math.round(n / 1024) + ' КБ' : n + ' Б';
const mk = (tag, text, fn, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (fn) e.addEventListener('click', fn); if (cls) e.className = cls; return e; };

// ---------- платформа ----------
const H = window.host || (() => {
  const ctrls = {}; let memKey = '';
  const kk = (k) => k === '@secure' ? memKey : k;
  return {
    kind: 'web',
    async setKey(k) { memKey = k; return true; }, async hasKey() { return !!memKey; }, async clearKey() { memKey = ''; return true; }, async setProvider() { return true; },
    stream(id, o, cb) {
      const ac = new AbortController(); ctrls[id] = ac;
      fetch(o.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + kk(o.key) }, body: JSON.stringify(o.body), signal: ac.signal }).then(async (r) => {
        const rd = r.body.getReader(), dc = new TextDecoder();
        for (;;) { const { done, value } = await rd.read(); if (done) break; cb({ type: 'chunk', data: dc.decode(value, { stream: true }) }); }
        cb({ type: 'done', status: r.status });
      }).catch((e) => cb({ type: 'done', status: ac.signal.aborted ? -1 : 0, error: String(e) }));
    },
    cancel(id) { if (ctrls[id]) ctrls[id].abort(); },
    async request(o) { try { const r = await fetch(o.url, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + kk(o.key) }, body: o.body ? JSON.stringify(o.body) : undefined }); return { status: r.status, text: await r.text() }; } catch (e) { return { status: 0, text: String(e) }; } },
    async download() { return { ok: false, error: 'недоступно в браузере' }; },
    async saveAs(o) { const a = document.createElement('a'); a.href = 'data:' + (o.mime || 'application/octet-stream') + ';base64,' + o.b64; a.download = o.name; document.body.appendChild(a); a.click(); a.remove(); return { ok: true }; },
    async pdf() { return { ok: false }; },
    copy(t) { if (navigator.clipboard) navigator.clipboard.writeText(t); },
    fs: null
  };
})();
const DSK = H.kind === 'desktop', AND = H.kind === 'android';
document.body.classList.add(DSK ? 'dsk' : AND ? 'andr' : 'webp');

// ---------- настройки ----------
const DEF = { prov: 'https://routerai.ru/api/v1', base: '', model: 'deepseek/deepseek-v4-pro', imgm: 'openai/gpt-image-2', vidm: 'runway/gen-4.5', sys: 'Отвечай по-русски, кратко и по делу.', perf: null, catalog: '', author: '', shotp: 'Что на скриншоте? Если там задача или вопрос — реши/ответь.', fop: 95, theme: 'black', auto: false, top: true, op: 100, mode: 'full', hm: 'protect', fsOn: true };
const T = (s) => (window.i18n ? window.i18n.t(s) : s);
let conf = Object.assign({}, DEF, LS.get('conf', {}));
const SECURE = '@secure';   // ключ хранится только в защищённом хранилище платформы и подставляется нативным кодом
let hasKey = false; const legacyKey = conf.key || ''; delete conf.key;
if (conf.perf == null && conf.eco === true) conf.perf = 'eco'; delete conf.eco;
// режимы: эконом / баланс / качество
const PERF = () => conf.perf || 'balanced';
const IMG_MAX = { eco: 1024, balanced: 1600, quality: 2400 }, IMG_Q = { eco: 0.75, balanced: 0.88, quality: 0.93 }, STREAM_MS = { eco: 250, balanced: 90, quality: 50 };
const baseUrl = () => String(conf.prov === 'custom' ? conf.base : conf.prov).replace(/\/+$/, '');
const saveConf = () => { LS.set('conf', conf); syncHost(); };
function colors() { const cs = getComputedStyle(document.documentElement), g = (n) => cs.getPropertyValue(n).trim(); return { bg: g('--bg'), text: g('--text'), a: g('--a'), b: g('--b'), onacc: g('--onacc'), panel: g('--panel'), panel2: g('--panel2'), line: g('--line'), mut: g('--mut') }; }
function syncHost() { try { if (H.syncConf) H.syncConf(Object.assign({}, conf, { colors: colors(), baseEff: baseUrl() })); } catch {} }
let toastT = 0;
function toast(t) {
  let e = $('toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; document.getElementById('app').appendChild(e); }
  e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200);
}


function dialog(msg, def, withInput) {
  return new Promise((res) => {
    const ov = document.createElement('div'); ov.className = 'ov open'; ov.style.zIndex = 250;
    const s = document.createElement('section'); s.style.maxWidth = '380px';
    const p = document.createElement('div'); p.textContent = msg; s.appendChild(p);
    let inp; if (withInput) { inp = document.createElement('input'); inp.type = 'text'; inp.value = def || ''; s.appendChild(inp); }
    const row = document.createElement('div'); row.className = 'row'; const done = (v) => { ov.remove(); res(v); };
    const ok = mk('button', 'OK', () => done(withInput ? inp.value : true), 'p'), no = mk('button', 'Отмена', () => done(withInput ? null : false));
    row.append(no, ok); s.appendChild(row); ov.appendChild(s); document.getElementById('app').appendChild(ov);
    if (inp) { inp.focus(); inp.select(); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); if (e.key === 'Escape') no.click(); }); }
  });
}
const askText = (m, d) => dialog(m, d, true), askConfirm = (m) => dialog(m, '', false);

// ---------- база чатов (IndexedDB) ----------
const DB = (() => {
  let db;
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('sai', 2);
    r.onupgradeneeded = () => { const d = r.result; ['meta', 'chat', 'themes'].forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); }); };
    r.onsuccess = () => { db = r.result; res(); }; r.onerror = () => rej(r.error);
  });
  const tx = (stores, mode, f) => new Promise((res, rej) => { const t = db.transaction(stores, mode); const out = f(t); t.oncomplete = () => res(out && 'result' in out ? out.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return {
    open,
    meta: () => tx('meta', 'readonly', (t) => t.objectStore('meta').getAll()),
    get: (id) => tx('chat', 'readonly', (t) => t.objectStore('chat').get(id)),
    put: (c) => tx(['meta', 'chat'], 'readwrite', (t) => { t.objectStore('chat').put(c); t.objectStore('meta').put({ id: c.id, title: c.title, updated: c.updated }); }),
    del: (id) => tx(['meta', 'chat'], 'readwrite', (t) => { t.objectStore('chat').delete(id); t.objectStore('meta').delete(id); }),
    all: () => tx('chat', 'readonly', (t) => t.objectStore('chat').getAll()),
    themesAll: () => tx('themes', 'readonly', (t) => t.objectStore('themes').getAll()),
    themePut: (x) => tx('themes', 'readwrite', (t) => { t.objectStore('themes').put(x); }),
    themeDel: (id) => tx('themes', 'readwrite', (t) => { t.objectStore('themes').delete(id); }),
    clear: () => tx(['meta', 'chat'], 'readwrite', (t) => { t.objectStore('chat').clear(); t.objectStore('meta').clear(); })
  };
})();

// ---------- markdown ----------
function mdHtml(t) {
  try { return DOMPurify.sanitize(marked.parse(String(t), { gfm: true, breaks: true }), { ADD_ATTR: ['target'] }); }
  catch (e) { return esc(t).replace(/\n/g, '<br>'); }
}
const isFullHtml = (s) => /<!doctype html|<html[\s>]|<body[\s>]/i.test(s) || (/<script[\s>]/i.test(s) && /<(div|canvas|button|svg|main|section)[\s>]/i.test(s));
function extractHtml(text) {
  let best = '', m; const re = /```(?:html|HTML|htm)[ \t]*\r?\n([\s\S]*?)```/g;
  while ((m = re.exec(text))) if (isFullHtml(m[1]) && m[1].length > best.length) best = m[1];
  return best;
}
function enhance(el) {
  el.querySelectorAll('pre').forEach((pre) => {
    if (pre.parentNode.classList && pre.parentNode.classList.contains('cb')) return;
    const code = pre.querySelector('code'), txt = (code || pre).textContent;
    const lm = code && code.className.match(/language-([\w+#.-]+)/), lang = lm ? lm[1] : 'код';
    const box = document.createElement('div'); box.className = 'cb';
    const head = document.createElement('div'); head.className = 'ch';
    const sp = document.createElement('span'); sp.textContent = lang; head.appendChild(sp);
    if (/^(html?|xml)$/i.test(lang) && isFullHtml(txt)) { const b = mk('button', '▶ Запустить', () => openArtifact(txt)); b.style.marginLeft = 'auto'; head.appendChild(b); }
    const cp = mk('button', 'Копировать', () => { H.copy(txt); cp.textContent = '✓ Скопировано'; setTimeout(() => cp.textContent = 'Копировать', 1300); });
    if (!head.querySelector('button')) cp.style.marginLeft = 'auto';
    head.appendChild(cp);
    pre.replaceWith(box); box.appendChild(head); box.appendChild(pre);
  });
}

// ---------- темы ----------
const BUILTIN = [['black', 'Чёрная', '#000000', '#f2f2f2'], ['violet', 'Фиолетовая', '#0b0b10', '#7c5cff'], ['claude', 'Тёплая (Claude)', '#1f1e1d', '#d97757'], ['ocean', 'Океан', '#07121c', '#2f9bff'], ['emerald', 'Изумруд', '#08130e', '#2fd18b'], ['light', 'Светлая', '#faf9f5', '#c96442']];
// [название, фон, акцент 1, акцент 2, светлая?]
const GEN = [
  ['Полночь', '#0a0e1a', '#5b8cff', '#9b7bff'], ['Закат', '#140a0c', '#ff6a3d', '#ffb347'], ['Сакура', '#14090f', '#ff7eb6', '#ffc2d9'],
  ['Лаванда', '#100c18', '#b794f6', '#7dd3fc'], ['Мята', '#08130f', '#5eead4', '#a7f3d0'], ['Лес', '#0b130b', '#7bc86c', '#d9e76a'],
  ['Кофе', '#17110d', '#c8905a', '#e8c39e'], ['Графит', '#121316', '#8ea1b9', '#c3cfdd'], ['Рубин', '#140607', '#e5383b', '#ff8a80'],
  ['Золото', '#12100a', '#f4c542', '#ffe28a'], ['Неон', '#07070d', '#00f0ff', '#ff2bd6'], ['Киберпанк', '#0d0a14', '#fcee0a', '#ff2a6d'],
  ['Арктика', '#08141a', '#67e8f9', '#e0f2fe'], ['Вулкан', '#150905', '#ff5a1f', '#ffd000'], ['Космос', '#05030f', '#8b5cf6', '#22d3ee'],
  ['Бургунди', '#160a10', '#c2185b', '#f48fb1'], ['Хаки', '#11120a', '#a3b18a', '#dad7cd'], ['Индиго', '#0a0b1f', '#6366f1', '#a5b4fc'],
  ['Бирюза', '#051518', '#14b8a6', '#38bdf8'], ['Матрица', '#020a04', '#22ff55', '#9bffb0'],
  ['Слоновая кость', '#f7f3ea', '#8a6d3b', '#c9a96b', 1], ['Небо', '#eef6ff', '#2f80ed', '#56ccf2', 1], ['Персик', '#fff4ee', '#ff7a59', '#ffb199', 1],
  ['Мятный лёд', '#eefaf5', '#10b981', '#6ee7b7', 1], ['Лаванда светлая', '#f4f0ff', '#7c3aed', '#c4b5fd', 1], ['Роза', '#fff0f4', '#e11d6a', '#fb8fb5', 1],
  ['Бумага', '#f5f5f4', '#44403c', '#a8a29e', 1], ['Лимон', '#fffbe6', '#ca9a04', '#facc15', 1], ['Сталь', '#eef1f5', '#475569', '#94a3b8', 1], ['Лагуна', '#e8f4f8', '#0891b2', '#67e8f9', 1]
].map((t, i) => ({ id: 'g' + (i + 1), name: t[0], bg: t[1], a: t[2], b: t[3], light: !!t[4] }));
const hx = (h) => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const toHex = (a) => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = hx(a), y = hx(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = hx(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const rgba = (h, al) => { const [r, g, b] = hx(h); return `rgba(${r},${g},${b},${al})`; };
function genVars(t) {
  const tx = t.light ? '#1c1b19' : '#f1f1f1';
  return {
    '--bg': t.bg, '--panel': t.light ? mix(t.bg, '#ffffff', .65) : mix(t.bg, tx, .04), '--panel2': mix(t.bg, tx, t.light ? .05 : .08),
    '--line': mix(t.bg, tx, t.light ? .14 : .15), '--text': tx, '--mut': mix(t.bg, tx, .55), '--a': t.a, '--b': t.b,
    '--onacc': lum(t.a) > .6 ? '#000000' : '#ffffff', '--g1': rgba(t.a, t.light ? .1 : .17), '--g2': rgba(t.b, t.light ? .08 : .1), '--ub': mix(t.bg, t.a, t.light ? .16 : .3)
  };
}
const VARS = ['--bg', '--panel', '--panel2', '--line', '--text', '--mut', '--a', '--b', '--onacc', '--g1', '--g2', '--ub'];
const ALL = [...BUILTIN.map(([id, name, bg, a]) => ({ id, name, bg, a })), ...GEN];

let userThemes = {};   // темы из каталога и созданные самим пользователем (хранятся в IndexedDB)
function swatchStyle(t) { return t.photos && t.photos[0] ? 'background:url(' + JSON.stringify(t.photos[0]).slice(1, -1) + ') center/cover' : 'background:linear-gradient(135deg,' + t.bg + ' 50%,' + t.a + ' 50%)'; }
function renderThemes() {
  const box = $('themes');
  box.innerHTML = ALL.map(t => `<button class="sw" data-t="${t.id}" title="${esc(t.name)}" style="background:linear-gradient(135deg,${t.bg} 50%,${t.a} 50%)"></button>`).join('')
    + Object.values(userThemes).map(t => `<button class="sw" data-t="${esc(t.id)}" title="${esc(t.name)}" style="${esc(swatchStyle(t))}"></button>`).join('');
  box.querySelectorAll('.sw').forEach(b => b.onclick = () => { applyTheme(b.dataset.t); saveConf(); });
  box.querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.t === conf.theme));
}
function applyWall(t) {
  const root = document.documentElement;
  if (t && t.wall && t.photos && t.photos[0]) {
    const dim = Math.max(0, Math.min(0.9, +t.dim || 0.55)), c = hx(t.bg);
    root.style.setProperty('--wall', 'url("' + t.photos[0] + '")'); root.style.setProperty('--wallov', 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + dim + ')'); document.body.classList.add('wall');
  } else { root.style.removeProperty('--wall'); root.style.removeProperty('--wallov'); document.body.classList.remove('wall'); }
}
function applyTheme(id) {
  let g = GEN.find(t => t.id === id) || userThemes[id];
  if (!g && /^u_/.test(id)) { id = 'black'; }
  conf.theme = id; const root = document.documentElement;
  VARS.forEach(v => root.style.removeProperty(v));
  if (g) { root.dataset.theme = 'custom'; const v = genVars(g); Object.keys(v).forEach(k => root.style.setProperty(k, v[k])); }
  else root.dataset.theme = id;
  applyWall(g && g.wall ? g : null);
  document.querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.dataset.t === id));
  try { const bg = getComputedStyle(root).getPropertyValue('--bg').trim(); if (H.bars && /^#[0-9a-f]{6}$/i.test(bg)) H.bars(bg, lum(bg) > 0.6); } catch {}
}
renderThemes();

// ---------- состояние чата ----------
let showAll = false, chats = [], cur = null, mode = 'chat', pending = [], busy = false, stopFlag = false, curStream = null, fmt = 'docx';
const flags = { think: false, web: false };
const opt = { n: 1, ar: '1:1', dur: 5, res: '720p' };
const FMT = [['docx', 'Word'], ['xlsx', 'Excel'], ['pptx', 'PowerPoint'], ['pdf', 'PDF'], ['md', 'Markdown'], ['txt', 'Текст'], ['html', 'HTML'], ['csv', 'CSV'], ['json', 'JSON'], ['code', 'Код']];
const MODES = { image: ['🖼', 'Создать изображение', 'Опиши картинку, которую нужно создать'], video: ['🎬', 'Создать видео', 'Опиши видео (можно прикрепить картинку как первый кадр)'], file: ['📄', 'Создать файл', 'Опиши, какой файл нужен'], app: ['🧩', 'Создать приложение', 'Опиши приложение, игру или страницу'], research: ['🔬', 'Глубокое исследование', 'Тема для подробного исследования'], study: ['🎓', 'Учёба', 'Что хочешь изучить или разобрать?'] };
const hero = $('hero');
const SUG = [['🖼 Создать изображение', 'image', '', 'Космонавт верхом на лошади, акварель'], ['🎬 Сделать видео', 'video', '', 'Закат над океаном, плавный пролёт камеры'], ['📝 Документ Word', 'file', 'docx', 'Резюме для менеджера по продажам'], ['📊 Таблица Excel', 'file', 'xlsx', 'Бюджет на месяц с формулами и итогами'], ['📽 Презентация', 'file', 'pptx', 'Презентация «Как работает блокчейн», 7 слайдов'], ['🧩 Приложение', 'app', '', 'Игра «Змейка» со счётом и рекордом']];
SUG.forEach(([t, m, f, p]) => $('sug').appendChild(mk('button', t, () => { if (f) fmt = f; setMode(m); $('inp').value = T(p); autosize(); $('inp').focus(); })));

// ---------- боковая панель: история ----------
const closeSide = () => $('app').classList.remove('sideopen');
function closePop() { document.querySelectorAll('.pmenu').forEach((e) => e.remove()); }
function popMenu(anchor, items) {
  closePop();
  const r = anchor.getBoundingClientRect(), m = document.createElement('div'); m.className = 'pmenu';
  items.forEach(([t, f]) => { const i = document.createElement('div'); i.className = 'mi'; i.textContent = t; i.addEventListener('click', () => { closePop(); f(); }); m.appendChild(i); });
  document.body.appendChild(m);
  const w = m.offsetWidth || 190; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - (m.offsetHeight || 120) - 8, r.bottom + 4)) + 'px';
  setTimeout(() => document.addEventListener('click', closePop, { once: true }), 0);
}
async function refreshList() { try { chats = (await DB.meta()).sort((a, b) => b.updated - a.updated); } catch { chats = []; } renderList(); }
function renderList() {
  const q = ($('search').value || '').trim().toLowerCase(), box = $('chats'); box.innerHTML = '';
  const n = new Date(), sod = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(); let last = '';
  chats.filter((c) => !q || String(c.title).toLowerCase().includes(q)).forEach((c) => {
    const g = c.updated >= sod ? 'Сегодня' : c.updated >= sod - 864e5 ? 'Вчера' : c.updated >= sod - 7 * 864e5 ? 'Эта неделя' : 'Раньше';
    if (g !== last) { const h = document.createElement('div'); h.className = 'grp'; h.textContent = g; box.appendChild(h); last = g; }
    const d = document.createElement('div'); d.className = 'ci' + (cur && cur.id === c.id ? ' on' : '');
    const s = document.createElement('span'); s.textContent = c.title;
    const mo = mk('button', '⋯', (e) => { e.stopPropagation(); popMenu(mo, [['Переименовать', () => renameChat(c.id)], ['Экспорт (.md)', () => exportChat(c.id)], ['Удалить', () => delChat(c.id)]]); }, 'mo');
    d.append(s, mo); d.addEventListener('click', () => { openChat(c.id); closeSide(); }); box.appendChild(d);
  });
  if (!box.children.length) { const e = document.createElement('div'); e.className = 'sub'; e.style.padding = '10px'; e.textContent = q ? 'Ничего не найдено' : 'Пока нет чатов'; box.appendChild(e); }
}
function newChat() {
  if (busy) stop();
  showAll = false; cur = { id: uid(), title: 'Новый чат', created: Date.now(), updated: Date.now(), messages: [] };
  pending = []; renderPend(); mode = 'chat'; renderModes(); renderOpts(); renderChat(); renderList(); closeSide(); $('inp').focus();
}
async function openChat(id) { if (busy) stop(); const c = await DB.get(id); if (!c) return; showAll = false; cur = c; renderChat(); renderList(); }
async function saveCur() { if (!cur || !cur.messages.length) return; cur.updated = Date.now(); try { await DB.put(cur); } catch (e) { toast('Не удалось сохранить чат: ' + e); } await refreshList(); }
async function delChat(id) { await DB.del(id); if (cur && cur.id === id) newChat(); await refreshList(); }
async function renameChat(id) { const c = await DB.get(id); if (!c) return; const t = await askText('Название чата', c.title); if (t && t.trim()) { c.title = t.trim().slice(0, 80); await DB.put(c); if (cur && cur.id === id) { cur.title = c.title; $('ttl').textContent = c.title; } await refreshList(); } }
function chatToMd(c) {
  return '# ' + c.title + '\n\n' + c.messages.map((m) => '**' + (m.role === 'user' ? T('Вы') : T('Ассистент')) + ':**\n\n' + (m.content || (m.ctx || '')) + '\n').join('\n---\n\n');
}
async function exportChat(id) { const c = id === cur?.id ? cur : await DB.get(id); if (!c) return; const r = await H.saveAs({ name: (c.title.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 50) || 'chat') + '.md', mime: 'text/markdown', b64: toB64(chatToMd(c)) }); if (r && r.ok) toast('Чат сохранён'); }

// ---------- сообщения ----------
function scrollDown() { const c = $('chat'); c.scrollTop = c.scrollHeight; }
function renderChat() {
  const box = $('chat'); box.innerHTML = '';
  $('ttl').textContent = cur && cur.messages.length ? cur.title : 'Новый чат';
  if (!cur || !cur.messages.length) { box.appendChild(hero); return; }
  const w = document.createElement('div'); w.className = 'wrap'; w.id = 'msgs'; box.appendChild(w);
  const all = cur.messages, start = (!showAll && all.length > 60) ? all.length - 60 : 0;
  if (start > 0) { const b = mk('button', 'Показать предыдущие сообщения (' + start + ')', () => { showAll = true; renderChat(); }); b.style.cssText = 'display:block;margin:8px auto'; w.appendChild(b); }
  for (let i = start; i < all.length; i++) w.appendChild(msgEl(all[i], i === all.length - 1));
  scrollDown();
}
function addMsg(m) {
  let w = $('msgs');
  if (!w) { $('chat').innerHTML = ''; w = document.createElement('div'); w.className = 'wrap'; w.id = 'msgs'; $('chat').appendChild(w); }
  const el = msgEl(m, true); w.appendChild(el); scrollDown(); return el;
}
function fillUser(b, m) {
  b.innerHTML = '';
  if (m.atts && m.atts.length) {
    const a = document.createElement('div'); a.className = 'att';
    m.atts.forEach((x) => { if (x.kind === 'image') { const i = document.createElement('img'); i.src = x.dataUrl; a.appendChild(i); } else { const c = document.createElement('span'); c.className = 'chip'; c.textContent = '📄 ' + x.name; a.appendChild(c); } });
    b.appendChild(a);
  }
  if (m.mode && m.mode !== 'chat' && MODES[m.mode]) { const c = document.createElement('div'); c.className = 'sub ui'; c.textContent = MODES[m.mode][0] + ' ' + MODES[m.mode][1]; b.appendChild(c); }
  if (m.content) b.appendChild(document.createTextNode(m.content));
}
const FICON = { docx: '📝', xlsx: '📊', pptx: '📽', pdf: '📕', html: '🌐', md: '📃', txt: '📃', csv: '📊', json: '🧾' };
const extOf = (n) => (String(n).split('.').pop() || '').toLowerCase();
const fileUrl = (p) => /^[a-z]:[\\/]/i.test(p) ? 'file:///' + p.replace(/\\/g, '/') : 'file://' + p;
function renderAI(bub, m, final) {
  bub.innerHTML = '';
  if (m.reasoning) { const d = document.createElement('details'); d.className = 'think'; const s = document.createElement('summary'); s.textContent = 'Размышление'; d.appendChild(s); d.appendChild(document.createTextNode(m.reasoning)); if (!final) d.open = true; bub.appendChild(d); }
  const body = document.createElement('div'); body.className = 'md';
  if (m.content) body.innerHTML = mdHtml(m.content);
  else if (m.status) body.innerHTML = '<span class="dots"><i></i><i></i><i></i></span> <span class="sub ui">' + esc(m.status) + '</span>';
  else if (!(m.media && m.media.length)) body.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
  bub.appendChild(body);
  if (m.content && m.status) { const s = document.createElement('div'); s.className = 'sub ui'; s.textContent = m.status; bub.appendChild(s); }
  (m.media || []).forEach((x) => {
    const w = document.createElement('div'); w.className = 'mm';
    if (x.type === 'image') {
      const g = document.createElement('div'); g.className = 'imgs'; const i = document.createElement('img'); i.src = x.dataUrl || x.url; g.appendChild(i); w.appendChild(g);
      const mb = document.createElement('div'); mb.className = 'mb';
      mb.appendChild(mk('button', 'Скачать', async () => { const du = x.dataUrl || ''; const mm = du.match(/^data:([^;]+);base64,(.*)$/); const r = mm ? await H.saveAs({ name: 'image.' + (mm[1].split('/')[1] || 'png').replace('jpeg', 'jpg'), mime: mm[1], b64: mm[2] }) : { ok: false }; toast(r && r.ok ? 'Сохранено' : 'Не удалось сохранить'); }));
      mb.appendChild(mk('button', '🎬 В видео', () => { pending = [{ kind: 'image', name: 'frame.png', dataUrl: x.dataUrl || x.url }]; renderPend(); setMode('video'); $('inp').focus(); }));
      w.appendChild(mb);
    } else if (x.type === 'video') {
      const g = document.createElement('div'); g.className = 'imgs'; const v = document.createElement('video'); v.controls = true; v.preload = 'metadata'; v.playsInline = true; v.src = x.path ? fileUrl(x.path) : x.url; g.appendChild(v); w.appendChild(g);
      const mb = document.createElement('div'); mb.className = 'mb';
      mb.appendChild(mk('button', 'Скачать видео', async () => { const r = await H.saveAs({ name: 'video.mp4', mime: 'video/mp4', path: x.path || '' }); toast(r && r.ok ? 'Сохранено' : 'Не удалось сохранить'); }));
      w.appendChild(mb);
    } else if (x.type === 'file') {
      const c = document.createElement('div'); c.className = 'fc';
      c.innerHTML = '<div class="fi">' + (FICON[extOf(x.name)] || '📄') + '</div><div><div class="fn">' + esc(x.name) + '</div><div class="fs">' + (x.size ? fmtSize(x.size) : extOf(x.name).toUpperCase()) + '</div></div>';
      const fb = document.createElement('div'); fb.className = 'fb';
      if (extOf(x.name) === 'html' && x.text) fb.appendChild(mk('button', '▶ Открыть', () => openArtifact(x.text)));
      fb.appendChild(mk('button', 'Скачать', () => downloadFile(x), 'p')); c.appendChild(fb); w.appendChild(c);
    }
    bub.appendChild(w);
  });
  if (final) {
    enhance(body);
    const h = m.content ? extractHtml(m.content) : '';
    if (h) { const b = mk('button', '▶ Открыть приложение', () => openArtifact(h), 'p artbtn'); bub.appendChild(b); }
  }
}
function msgEl(m, isLast) {
  const row = document.createElement('div'); row.className = 'm ' + (m.role === 'user' ? 'user' : 'ai') + (m.err ? ' err' : ''); row.dataset.id = m.id;
  if (m.role === 'user') {
    const col = document.createElement('div'); col.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;max-width:92%;gap:2px;min-width:0';
    const b = document.createElement('div'); b.className = 'bub'; fillUser(b, m); col.appendChild(b);
    const a = document.createElement('div'); a.className = 'acts';
    if (m.content) a.appendChild(mk('button', 'Копировать', () => H.copy(m.content)));
    a.appendChild(mk('button', 'Изменить', () => editMsg(m))); col.appendChild(a); row.appendChild(col);
  } else {
    const av = document.createElement('div'); av.className = 'av'; av.textContent = 'P'; row.appendChild(av);
    const col = document.createElement('div'); col.style.cssText = 'flex:1;min-width:0';
    const b = document.createElement('div'); b.className = 'bub'; renderAI(b, m, true); col.appendChild(b);
    const a = document.createElement('div'); a.className = 'acts'; a.dataset.acts = '1'; col.appendChild(a); row.appendChild(col);
    setActs(row, m, isLast);
  }
  return row;
}
function setActs(row, m, isLast) {
  const a = row.querySelector('[data-acts]'); if (!a) return; a.innerHTML = '';
  if (m.content && !m.err) {
    a.appendChild(mk('button', 'Копировать', () => { H.copy(m.content); toast('Скопировано'); }));
    a.appendChild(mk('button', 'Сохранить как…', (e) => saveAsMenu(e.currentTarget, m)));
  }
  if (isLast && cur && cur.messages.some((x) => x.role === 'user') && !m.media) a.appendChild(mk('button', '↻ Заново', regen));
}
function editMsg(m) {
  if (busy) return; const i = cur.messages.findIndex((x) => x.id === m.id); if (i < 0) return;
  $('inp').value = m.content || ''; pending = (m.atts || []).slice(); renderPend(); cur.messages.length = i; mode = m.mode && MODES[m.mode] ? m.mode : 'chat'; renderModes(); renderOpts(); renderChat(); autosize(); $('inp').focus();
}
async function regen() {
  if (busy || !cur) return; let i = cur.messages.length - 1; while (i >= 0 && cur.messages[i].role !== 'user') i--; if (i < 0) return;
  const um = cur.messages[i]; cur.messages.length = i + 1; renderChat(); await runFor(um);
}

// ---------- ввод ----------
function autosize() { const t = $('inp'); t.style.height = 'auto'; t.style.height = Math.min(180, t.scrollHeight) + 'px'; }
function renderPend() {
  const p = $('pend'); p.innerHTML = '';
  pending.forEach((x, i) => {
    const t = document.createElement('div'); t.className = 'th';
    if (x.kind === 'image') { const im = document.createElement('img'); im.src = x.dataUrl; t.appendChild(im); } else { const f = document.createElement('div'); f.className = 'fl'; f.textContent = '📄 ' + x.name; t.appendChild(f); }
    t.appendChild(mk('button', '✕', () => { pending.splice(i, 1); renderPend(); })); p.appendChild(t);
  });
}
function renderModes() {
  const p = $('modes'); p.innerHTML = '';
  const chip = (txt, on, close) => { const c = document.createElement('span'); c.className = 'chip' + (on ? ' on' : ''); c.appendChild(document.createTextNode(txt)); c.appendChild(mk('button', '✕', close)); p.appendChild(c); };
  if (mode !== 'chat' && MODES[mode]) chip(MODES[mode][0] + ' ' + MODES[mode][1], true, () => setMode('chat'));
  if (flags.think) chip('🧠 Размышление', false, () => { flags.think = false; renderModes(); });
  if (flags.web) chip('🌐 Веб-поиск', false, () => { flags.web = false; renderModes(); });
}
function sel(vals, cur_, on, fmtf) { const s = document.createElement('select'); vals.forEach((v) => { const o = document.createElement('option'); o.value = v; o.textContent = fmtf ? fmtf(v) : v; if (String(v) === String(cur_)) o.selected = true; s.appendChild(o); }); s.addEventListener('change', () => on(s.value)); return s; }
function renderOpts() {
  const o = $('opts'); o.innerHTML = '';
  if (mode === 'image') { o.append(sel([1, 2, 3, 4], opt.n, (v) => opt.n = +v, (v) => v + ' шт.'), sel(['1:1', '16:9', '9:16', '4:3', '3:4'], opt.ar, (v) => opt.ar = v)); }
  else if (mode === 'video') { o.append(sel(['16:9', '9:16', '1:1'], opt.ar === '1:1' ? '16:9' : opt.ar, (v) => opt.ar = v), sel([3, 5, 8, 10], opt.dur, (v) => opt.dur = +v, (v) => v + ' сек'), sel(['480p', '720p', '1080p'], opt.res, (v) => opt.res = v)); if (opt.ar === '1:1') opt.ar = '16:9'; }
  else if (mode === 'file') FMT.forEach(([id, name]) => { const c = document.createElement('span'); c.className = 'chip' + (fmt === id ? ' on' : ''); c.style.cursor = 'pointer'; c.textContent = name; c.addEventListener('click', () => { fmt = id; renderOpts(); }); o.appendChild(c); });
}
function setMode(m) {
  mode = m; closePlus(); if (m === 'image' && opt.ar === '16:9' && false) opt.ar = '1:1';
  renderModes(); renderOpts(); $('inp').placeholder = m !== 'chat' && MODES[m] ? MODES[m][2] : 'Спросите что угодно'; $('inp').focus();
}
function setBusy(b) { busy = b; $('go').textContent = b ? '■' : '↑'; $('go').title = b ? 'Остановить' : 'Отправить'; document.body.classList.toggle('busy', b); }
function stop() { stopFlag = true; if (curStream) H.cancel(curStream); }

// ---------- меню «+» ----------
const MENU = [
  { ic: '📎', t: 'Добавить фото и файлы', s: 'Изображения, PDF, текст, таблицы', f: () => $('file').click() },
  { ic: '📸', t: 'Скриншот экрана', s: 'Прикрепить снимок', f: () => H.shot && H.shot(), need: 'shot' },
  { ic: '📷', t: 'Сделать фото', s: 'Снять на камеру', f: () => addCamera('photo'), need: 'camera' },
  { ic: '🎥', t: 'Снять видео', s: 'Нейросеть увидит кадры из видео', f: () => addCamera('video'), need: 'camera' },
  { ic: '🎞', t: 'Видео из галереи', s: 'Возьму кадры по ходу ролика', f: () => addCamera('pickvideo'), need: 'camera' },
  { sep: 1 },
  { ic: '🖼', t: 'Создать изображение', s: 'По описанию', f: () => setMode('image') },
  { ic: '🎬', t: 'Создать видео', s: 'Из текста или картинки', f: () => setMode('video') },
  { ic: '📄', t: 'Создать файл', s: 'Word, Excel, PowerPoint, PDF, код…', f: () => setMode('file') },
  { ic: '🧩', t: 'Создать приложение', s: 'Откроется сразу готовым', f: () => setMode('app') },
  { sep: 1 },
  { ic: '🧠', t: 'Размышление', s: 'Дольше думает над сложным', tog: 'think' },
  { ic: '🌐', t: 'Веб-поиск', s: 'Если поддерживает провайдер', tog: 'web' },
  { ic: '🔬', t: 'Глубокое исследование', s: 'Подробный отчёт с выводами', f: () => setMode('research') },
  { ic: '🎓', t: 'Учёба и обучение', s: 'Объясняет шаг за шагом', f: () => setMode('study') },
  { sep: 1 },
  { ic: '✨', t: 'Улучшить мой промпт', s: 'Перепишу запрос точнее', f: () => improvePrompt() }
];
function closePlus() { $('plusmenu').classList.remove('open'); }
function buildPlus() {
  const pm = $('plusmenu'); pm.innerHTML = '';
  MENU.forEach((it) => {
    if (it.sep) { const s = document.createElement('div'); s.className = 'sep'; pm.appendChild(s); return; }
    if (it.need === 'shot' && (!H.shot || AND)) return;
    if (it.need === 'camera' && !H.camera) return;
    const d = document.createElement('div'); d.className = 'mi';
    d.innerHTML = '<span class="ic">' + it.ic + '</span><div>' + it.t + '<small>' + (it.s || '') + '</small></div>';
    if (it.tog) { const t = document.createElement('div'); t.className = 'tg' + (flags[it.tog] ? ' on' : ''); t.style.marginLeft = 'auto'; d.appendChild(t); }
    d.addEventListener('click', () => { if (it.tog) { flags[it.tog] = !flags[it.tog]; renderModes(); buildPlus(); } else { closePlus(); it.f(); } });
    pm.appendChild(d);
  });
}
$('plus').addEventListener('click', (e) => { e.stopPropagation(); buildPlus(); $('plusmenu').classList.toggle('open'); });
document.addEventListener('click', (e) => { if (!e.target.closest('#plusmenu') && e.target.id !== 'plus') closePlus(); });

// ---------- вложения ----------
const LIBS = { docx: 'libs/docx.umd.js', xlsx: 'libs/xlsx.full.min.js', pptx: 'libs/pptxgen.bundle.js' }, libP = {};
const libReady = { docx: () => window.docx, xlsx: () => window.XLSX, pptx: () => window.PptxGenJS };
function loadLib(n) {
  if (libReady[n]()) return Promise.resolve();
  if (!libP[n]) libP[n] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIBS[n]; s.onload = () => res(); s.onerror = () => { delete libP[n]; rej(new Error('Не удалось загрузить библиотеку ' + n)); }; document.head.appendChild(s); });
  return libP[n];
}
function shrink(src, maxSide, quality) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, (maxSide || IMG_MAX[PERF()]) / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', quality || IMG_Q[PERF()])); };
    img.onerror = () => res(null); img.src = src;
  });
}
const readDataUrl = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
async function addFiles(files) {
  for (const f of files) {
    const n = f.name || 'file', t = f.type || '';
    try {
      if (t.startsWith('image/')) { const u = await shrink(URL.createObjectURL(f)); if (u) pending.push({ kind: 'image', name: n, dataUrl: u }); }
      else if (t === 'application/pdf' || /\.pdf$/i.test(n)) { if (f.size > 12e6) { toast('PDF больше 12 МБ'); continue; } pending.push({ kind: 'pdf', name: n, dataUrl: await readDataUrl(f) }); }
      else if (/\.(xlsx|xls|ods)$/i.test(n)) { await loadLib('xlsx'); const wb = XLSX.read(await f.arrayBuffer()); pending.push({ kind: 'text', name: n, text: wb.SheetNames.map((s) => '# ' + s + '\n' + XLSX.utils.sheet_to_csv(wb.Sheets[s])).join('\n\n').slice(0, 200000) }); }
      else { if (f.size > 2e6) { toast(n + ': файл больше 2 МБ'); continue; } const tx = await f.text(); if (tx.indexOf('\u0000') >= 0) { toast(n + ': такой формат не поддерживается (нужны изображения, PDF, таблицы и текстовые файлы)'); continue; } pending.push({ kind: 'text', name: n, text: tx.slice(0, 200000) }); }
    } catch (e) { toast(n + ': ' + e.message); }
  }
  renderPend();
}
$('file').addEventListener('change', async (e) => { const fl = Array.from(e.target.files); e.target.value = ''; await addFiles(fl); });
$('inp').addEventListener('paste', (e) => { const fl = []; for (const it of (e.clipboardData && e.clipboardData.items) || []) if (it.kind === 'file') { const f = it.getAsFile(); if (f) fl.push(f); } if (fl.length) { e.preventDefault(); addFiles(fl); } });
['dragover', 'drop'].forEach((ev) => $('main').addEventListener(ev, (e) => { e.preventDefault(); if (ev === 'drop' && e.dataTransfer && e.dataTransfer.files.length) addFiles(Array.from(e.dataTransfer.files)); }));
if (H.onShot) H.onShot(async (url) => { const u = await shrink(url); if (u) { pending.push({ kind: 'image', name: 'screenshot.jpg', dataUrl: u }); renderPend(); if (conf.auto) send(); else $('inp').focus(); } });
if (H.onText) H.onText((t) => { $('inp').value = t; autosize(); $('inp').focus(); });
async function addCamera(kind) {
  const r = await H.camera(kind); if (!r || !r.ok || !r.images || !r.images.length) return;
  r.images.forEach((u, i) => pending.push({ kind: 'image', name: (kind === 'photo' ? 'photo' : 'видео-кадр ' + (i + 1) + '-' + r.images.length) + '.jpg', dataUrl: u, video: kind !== 'photo' }));
  renderPend(); if (kind !== 'photo') toast('Из видео взято кадров: ' + r.images.length); if (conf.auto) send();
}
if (!H.shot && !H.camera) $('cam').style.display = 'none';
if (H.camera) { $('cam').title = 'Камера'; }

// ---------- запросы к модели ----------
const CAPS = 'Если пользователь просит приложение, игру, калькулятор, страницу, виджет или прототип — верни ОДИН полный самодостаточный HTML-документ (CSS и JS внутри; библиотеки можно подключать с cdnjs.cloudflare.com или cdn.jsdelivr.net) в блоке ```html — приложение откроется автоматически. В остальных случаях отвечай обычным текстом в Markdown. Ты умеешь создавать изображения, видео и файлы (Word, Excel, PowerPoint, PDF и др.) — пользователь включает это кнопкой «+» рядом с полем ввода.';
const APP_SYS = 'Режим «Создать приложение»: сделай красивое, работающее одностраничное приложение по запросу. Один полный HTML-файл в блоке ```html: адаптивный, с аккуратным современным дизайном, без заглушек и TODO. Перед кодом — 1-2 предложения, после кода — краткие подсказки по использованию.';
const RES_SYS = 'Режим «Глубокое исследование»: проведи тщательное исследование темы. Структура: краткое резюме, ключевые факты и цифры, разные точки зрения, таблица сравнения если уместно, выводы и что остаётся неизвестным, источники (при доступе к поиску — со ссылками). Пиши подробно и аккуратно, помечай неуверенные утверждения.';
const STUDY_SYS = 'Режим «Учёба»: ты терпеливый репетитор. Объясняй пошагово от простого к сложному, приводи примеры, в конце задай 2-3 проверочных вопроса и предложи следующий шаг. Если пользователь решает задачу — сначала подскажи ход решения, а не выдавай готовый ответ.';
function sysPrompt(md) { let s = (conf.sys || '').trim() + '\n\n' + CAPS; if (md === 'app') s += '\n\n' + APP_SYS; if (md === 'research') s += '\n\n' + RES_SYS; if (md === 'study') s += '\n\n' + STUDY_SYS; return s.trim(); }
function toApiContent(m, withImages) {
  const atts = m.atts || []; let text = m.content || '';
  atts.filter((a) => a.kind === 'text').forEach((a) => { text += '\n\n[Файл ' + a.name + ']\n' + a.text; });
  const imgs = atts.filter((a) => a.kind === 'image'), pdfs = atts.filter((a) => a.kind === 'pdf');
  const vf = imgs.filter((a) => a.video).length; if (vf) text += '\n[Приложено ' + vf + ' кадров из видео по порядку времени — рассмотри их как последовательность]';
  if (!imgs.length && !pdfs.length) return text || '(пусто)';
  const parts = [{ type: 'text', text: text || 'Посмотри вложения.' }];
  if (withImages) { imgs.forEach((i) => parts.push({ type: 'image_url', image_url: { url: i.dataUrl } })); pdfs.forEach((p) => parts.push({ type: 'file', file: { filename: p.name, file_data: p.dataUrl } })); }
  else parts[0].text += '\n[вложений: ' + (imgs.length + pdfs.length) + ' — не показаны]';
  return parts;
}
function buildMessages(md) {
  const arr = []; let budget = 2;
  for (let i = cur.messages.length - 1; i >= 0; i--) {
    const m = cur.messages[i]; if (m.err) continue;
    if (m.role === 'user') { const has = (m.atts || []).some((a) => a.kind === 'image' || a.kind === 'pdf'); const w = has && budget > 0; if (w) budget--; arr.push({ role: 'user', content: toApiContent(m, w) }); }
    else { const c = m.content || m.ctx; if (c) arr.push({ role: 'assistant', content: c }); }
  }
  arr.reverse(); return [{ role: 'system', content: sysPrompt(md) }, ...arr];
}
const api = (path, method, body) => H.request({ url: baseUrl() + path, key: SECURE, method, body });
const parseJ = (t) => { try { return JSON.parse(t); } catch { return null; } };
function apiErr(r) { const j = parseJ(r.text); const m = j && j.error ? (j.error.message || JSON.stringify(j.error)) : ''; return 'Ошибка ' + r.status + ': ' + String(m || r.text || 'нет ответа').slice(0, 500); }
function parseJsonLoose(t) { t = String(t).replace(/```(?:json)?/g, '').trim(); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); }

function streamChat(body, onDelta) {
  return new Promise((resolve) => {
    const id = uid(); curStream = id; let buf = '', raw = '', got = false;
    const line = (l) => {
      l = l.trim(); if (!l.startsWith('data:')) return; got = true; const d = l.slice(5).trim(); if (d === '[DONE]') return;
      const j = parseJ(d); if (!j) return; const dl = j.choices && j.choices[0] && j.choices[0].delta;
      if (dl) { if (dl.content) onDelta('c', dl.content); const r = dl.reasoning || dl.reasoning_content; if (r) onDelta('r', r); }
    };
    H.stream(id, { url: baseUrl() + '/chat/completions', key: SECURE, body: Object.assign({}, body, { stream: true }) }, (ev) => {
      if (ev.type === 'chunk') { raw += ev.data; buf += ev.data; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } }
      else if (ev.type === 'done') {
        if (buf.trim()) line(buf);
        const ok = ev.status >= 200 && ev.status < 300;
        if (ok && !got) { const j = parseJ(raw); const c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content; if (c) onDelta('c', c); }
        resolve({ status: ev.status, error: ok ? '' : (ev.error || '') || apiErr({ status: ev.status, text: raw }) });
      }
    });
  });
}
function dropMsg(am, row) { const i = cur.messages.indexOf(am); if (i >= 0) cur.messages.splice(i, 1); if (row && row.remove) row.remove(); if (!cur.messages.length) renderChat(); }

async function runText(um) {
  const am = { id: uid(), role: 'assistant', content: '', reasoning: '', mode: um.mode }; cur.messages.push(am);
  const row = addMsg(am), bub = row.querySelector('.bub');
  const body = { model: conf.model, messages: buildMessages(um.mode) };
  if (flags.think) body.reasoning = { effort: um.mode === 'research' ? 'high' : 'medium' };
  if (flags.web || um.mode === 'research') body.plugins = [{ id: 'web' }];
  let pend = false; const upd = () => { pend = false; renderAI(bub, am, false); scrollDown(); };
  const res = await streamChat(body, (k, t) => { if (k === 'c') am.content += t; else am.reasoning += t; if (!pend) { pend = true; setTimeout(upd, STREAM_MS[PERF()]); } });
  if (res.status === -1) { if (!am.content) { dropMsg(am, row); return; } am.stopped = true; }
  else if (res.status < 200 || res.status >= 300) { if (!am.content) { am.err = true; am.content = res.error; } }
  else if (!am.content && !am.reasoning) { am.err = true; am.content = 'Пустой ответ модели.'; }
  row.classList.toggle('err', !!am.err); renderAI(bub, am, true); setActs(row, am, true); scrollDown();
  if (!am.err) { const h = extractHtml(am.content); if (h) openArtifact(h, um.mode === 'app' ? 'Приложение' : 'Предпросмотр'); }
}

// ---------- изображения ----------
async function runImage(um) {
  const am = { id: uid(), role: 'assistant', content: '', status: 'Создаю изображение…', mode: 'image', media: [] }; cur.messages.push(am);
  const row = addMsg(am), bub = row.querySelector('.bub');
  try {
    let prompt = um.content || 'Изображение'; if (opt.ar !== '1:1') prompt += ' (формат кадра ' + opt.ar + ')';
    const body = { model: conf.imgm, prompt, n: opt.n };
    const refs = (um.atts || []).filter((a) => a.kind === 'image'); if (refs.length) body.input_references = refs.map((r) => ({ type: 'image_url', image_url: { url: r.dataUrl } }));
    let r = await api('/images', 'POST', body); if (r.status === 404) r = await api('/images/generations', 'POST', body);
    if (r.status < 200 || r.status >= 300) throw new Error(apiErr(r));
    const j = parseJ(r.text) || {};
    const items = (j.data || []).map((d) => d.b64_json ? { type: 'image', dataUrl: 'data:image/png;base64,' + d.b64_json } : d.url ? { type: 'image', url: d.url, dataUrl: d.url } : null).filter(Boolean);
    if (!items.length) throw new Error('Модель не вернула изображений: ' + String(r.text).slice(0, 200));
    am.media = items; am.status = ''; am.ctx = '[Создано изображение по запросу: ' + prompt + ']';
    renderAI(bub, am, true); setActs(row, am, true); scrollDown();
  } catch (e) { dropMsg(am, row); throw e; }
}

// ---------- видео ----------
async function runVideo(um) {
  const am = { id: uid(), role: 'assistant', content: '', status: 'Отправляю задачу…', mode: 'video', media: [] }; cur.messages.push(am);
  const row = addMsg(am), bub = row.querySelector('.bub');
  try {
    const body = { model: conf.vidm, prompt: um.content || 'Видео', aspect_ratio: opt.ar, duration: opt.dur, resolution: opt.res };
    const refs = (um.atts || []).filter((a) => a.kind === 'image'); if (refs.length) body.frame_images = [{ type: 'image_url', image_url: { url: refs[0].dataUrl }, frame_type: 'first_frame' }];
    const r = await api('/videos', 'POST', body); if (r.status < 200 || r.status >= 300) throw new Error(apiErr(r));
    const job = parseJ(r.text) || {}; if (!job.id && !job.polling_url) throw new Error('Неожиданный ответ: ' + String(r.text).slice(0, 200));
    const purl = new URL(job.polling_url || ('/videos/' + job.id), baseUrl() + '/').toString();
    const t0 = Date.now(); let st = job.status || 'pending', last = job;
    while (!stopFlag && st !== 'completed') {
      if (['failed', 'cancelled', 'expired'].includes(st)) throw new Error('Генерация видео: ' + st + (last.error ? ' — ' + (last.error.message || last.error) : ''));
      if (Date.now() - t0 > 20 * 60 * 1000) throw new Error('Превышено время ожидания видео');
      am.status = 'Генерирую видео… ' + Math.round((Date.now() - t0) / 1000) + ' с'; renderAI(bub, am, false); scrollDown();
      await sleep(5000); if (stopFlag) break;
      const pr = await H.request({ url: purl, key: SECURE, method: 'GET' });
      if (pr.status >= 200 && pr.status < 300) { last = parseJ(pr.text) || last; st = last.status || st; }
    }
    if (stopFlag) { dropMsg(am, row); return; }
    const u = (last.unsigned_urls || [])[0]; if (!u) throw new Error('Видео готово, но ссылка не пришла');
    am.status = 'Скачиваю видео…'; renderAI(bub, am, false);
    const same = new URL(u, baseUrl() + '/').origin === new URL(baseUrl() + '/').origin;
    let d = await H.download({ url: u, key: same ? SECURE : '', ext: 'mp4' });
    if (!d.ok && !same) d = await H.download({ url: u, key: SECURE, ext: 'mp4' });
    if (d.ok) am.media = [{ type: 'video', path: d.path }];
    else { am.media = [{ type: 'video', url: u }]; am.content = 'Не удалось скачать видео автоматически: ' + (d.error || '') + '\n\n[Открыть ссылку](' + u + ')'; }
    am.status = ''; am.ctx = '[Создано видео по запросу: ' + (um.content || '') + ']';
    renderAI(bub, am, true); setActs(row, am, true); scrollDown();
  } catch (e) { dropMsg(am, row); throw e; }
}

// ---------- файлы ----------
const MIME = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', pdf: 'application/pdf', md: 'text/markdown', txt: 'text/plain', html: 'text/html', csv: 'text/csv', json: 'application/json' };
const FILE_SYS = (f) => 'Ты создаёшь файл по просьбе пользователя. Нужный формат: ' + (f === 'code' ? 'исходный код / любой текстовый файл (выбери подходящее расширение сам)' : f.toUpperCase()) + '. Верни СТРОГО один JSON-объект без markdown и текста вокруг:\n{"filename":"имя.' + (f === 'code' ? 'ext' : f) + '","title":"заголовок документа","summary":"что внутри, 1 предложение","content":...}\nПоле content зависит от формата:\n- docx и pdf: массив блоков [{"t":"h1|h2|h3|p|ul|ol|table|code|quote|hr","text":"...","items":["..."],"rows":[["..."]]}] (в text можно **жирный** и *курсив*; table — rows, первая строка заголовок; ul/ol — items).\n- xlsx: {"sheets":[{"name":"Лист1","rows":[["Колонка A","Колонка B"],[1,2],["Итого","=SUM(B2:B3)"]]}]} (формулы — строкой с "=").\n- pptx: {"slides":[{"title":"...","bullets":["..."],"notes":"заметки докладчика"}]} (первый слайд титульный: title и одна строка подзаголовка в bullets).\n- md, txt, html, csv, json, код: content — строка с ПОЛНЫМ содержимым файла (для html — полный самодостаточный документ).\nПереводы строк внутри JSON-строк пиши как \\n, кавычки экранируй. Содержимое должно быть полным, качественным и на языке пользователя.';
const inl = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
function mdToBlocks(md) {
  const L = String(md).replace(/\r/g, '').split('\n'), out = []; let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^```/.test(l)) { const c = []; i++; while (i < L.length && !/^```/.test(L[i])) c.push(L[i++]); i++; out.push({ t: 'code', text: c.join('\n') }); }
    else if (/^#{1,6}\s/.test(l)) { const n = Math.min(3, l.match(/^#+/)[0].length); out.push({ t: 'h' + n, text: l.replace(/^#+\s*/, '') }); i++; }
    else if (/^\s*[-*+]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*[-*+]\s+/.test(L[i])) it.push(L[i++].replace(/^\s*[-*+]\s+/, '')); out.push({ t: 'ul', items: it }); }
    else if (/^\s*\d+[.)]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*\d+[.)]\s+/.test(L[i])) it.push(L[i++].replace(/^\s*\d+[.)]\s+/, '')); out.push({ t: 'ol', items: it }); }
    else if (/^\s*\|/.test(l)) { const rows = []; while (i < L.length && /^\s*\|/.test(L[i])) { const r = L[i++].trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim()); if (!r.every((x) => /^:?-{2,}:?$/.test(x))) rows.push(r); } out.push({ t: 'table', rows }); }
    else if (/^>\s?/.test(l)) { const q = []; while (i < L.length && /^>\s?/.test(L[i])) q.push(L[i++].replace(/^>\s?/, '')); out.push({ t: 'quote', text: q.join(' ') }); }
    else if (/^---+\s*$/.test(l)) { out.push({ t: 'hr' }); i++; }
    else if (!l.trim()) i++;
    else { const p = []; while (i < L.length && L[i].trim() && !/^(```|#{1,6}\s|\s*[-*+]\s+|\s*\d+[.)]\s+|\s*\||>|---)/.test(L[i])) p.push(L[i++]); out.push({ t: 'p', text: p.join(' ') }); }
  }
  return out;
}
function asBlocks(c) { if (Array.isArray(c)) return c; if (c && Array.isArray(c.blocks)) return c.blocks; return mdToBlocks(typeof c === 'string' ? c : JSON.stringify(c, null, 2)); }
function blocksToHtml(title, blocks) {
  const b = blocks.map((x) => {
    const t = x.t || 'p';
    if (/^h[1-3]$/.test(t)) return '<' + t + '>' + inl(x.text || '') + '</' + t + '>';
    if (t === 'ul' || t === 'ol') return '<' + t + '>' + (x.items || []).map((i) => '<li>' + inl(i) + '</li>').join('') + '</' + t + '>';
    if (t === 'table') return '<table>' + (x.rows || []).map((r, ri) => '<tr>' + r.map((c) => (ri ? '<td>' : '<th>') + inl(c) + (ri ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</table>';
    if (t === 'code') return '<pre>' + esc(x.text || '') + '</pre>';
    if (t === 'quote') return '<blockquote>' + inl(x.text || '') + '</blockquote>';
    if (t === 'hr') return '<hr>';
    return '<p>' + inl(x.text || '') + '</p>';
  }).join('\n');
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(title || '') + '</title><style>@page{size:A4;margin:18mm}body{font:12pt/1.55 "Segoe UI",Arial,sans-serif;color:#111}h1{font-size:22pt}h2{font-size:16pt}h3{font-size:13pt}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #999;padding:5px 8px;text-align:left}th{background:#eee}pre{background:#f4f4f4;padding:10px;border-radius:6px;white-space:pre-wrap;font:10pt Consolas,monospace}blockquote{border-left:3px solid #aaa;margin:8px 0;padding-left:12px;color:#444}</style></head><body>' + (title ? '<h1>' + esc(title) + '</h1>' : '') + b + '</body></html>';
}
async function buildDocx(title, blocks) {
  await loadLib('docx'); const D = window.docx, kids = [];
  const runs = (t) => { const o = []; String(t || '').split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/).forEach((p) => { if (!p) return; if (p.startsWith('**') && p.length > 4) o.push(new D.TextRun({ text: p.slice(2, -2), bold: true })); else if (p.startsWith('*') && p.length > 2) o.push(new D.TextRun({ text: p.slice(1, -1), italics: true })); else o.push(new D.TextRun(p)); }); return o; };
  if (title) kids.push(new D.Paragraph({ heading: D.HeadingLevel.TITLE, children: [new D.TextRun(title)] }));
  blocks.forEach((b) => {
    const t = b.t || 'p';
    if (/^h[1-3]$/.test(t)) kids.push(new D.Paragraph({ heading: D.HeadingLevel['HEADING_' + t[1]], children: runs(b.text) }));
    else if (t === 'ul' || t === 'ol') (b.items || []).forEach((it, i) => kids.push(new D.Paragraph(t === 'ul' ? { children: runs(it), bullet: { level: 0 } } : { children: runs((i + 1) + '. ' + it), indent: { left: 360 } })));
    else if (t === 'table') { const rows = (b.rows || []).map((r, ri) => new D.TableRow({ children: r.map((c) => new D.TableCell({ children: [new D.Paragraph({ children: [new D.TextRun({ text: String(c), bold: ri === 0 })] })] })) })); if (rows.length) kids.push(new D.Table({ rows, width: { size: 100, type: D.WidthType.PERCENTAGE } })); }
    else if (t === 'code') kids.push(new D.Paragraph({ children: [new D.TextRun({ text: String(b.text || ''), font: 'Consolas' })] }));
    else if (t === 'quote') kids.push(new D.Paragraph({ children: runs(b.text), indent: { left: 560 } }));
    else if (t === 'hr') kids.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } } }));
    else kids.push(new D.Paragraph({ children: runs(b.text) }));
  });
  if (!kids.length) kids.push(new D.Paragraph(''));
  return await D.Packer.toBase64String(new D.Document({ sections: [{ children: kids }] }));
}
async function buildXlsx(spec) {
  await loadLib('xlsx'); const wb = XLSX.utils.book_new(); const sheets = Array.isArray(spec) ? spec : (spec.sheets || []);
  (sheets.length ? sheets : [{ name: 'Лист1', rows: [[]] }]).forEach((s, i) => {
    const rows = (s.rows || []).map((r) => r.map((c) => (typeof c === 'string' && c.charAt(0) === '=' && c.length > 1) ? { t: 'n', f: c.slice(1) } : c));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), String(s.name || 'Лист' + (i + 1)).replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Лист' + (i + 1));
  });
  return XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
}
async function buildPptx(spec) {
  await loadLib('pptx'); const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE'; const slides = Array.isArray(spec) ? spec : (spec.slides || []);
  slides.forEach((s, i) => {
    const sl = p.addSlide(), bl = (s.bullets || []).map(String);
    if (i === 0 && bl.length <= 1) { sl.background = { color: '1F2937' }; sl.addText(String(s.title || ''), { x: 0.8, y: 2.3, w: 11.7, h: 1.4, fontSize: 40, bold: true, align: 'center', color: 'FFFFFF' }); if (bl[0]) sl.addText(bl[0], { x: 0.8, y: 3.8, w: 11.7, h: 1, fontSize: 22, align: 'center', color: 'CBD5E1' }); }
    else { sl.addText(String(s.title || ''), { x: 0.6, y: 0.4, w: 12.1, h: 0.9, fontSize: 30, bold: true, color: '111827' }); sl.addText(bl.map((t) => ({ text: t, options: { bullet: true, breakLine: true } })), { x: 0.8, y: 1.5, w: 11.7, h: 5.2, fontSize: 20, valign: 'top', color: '1F2937' }); }
    if (s.notes) sl.addNotes(String(s.notes));
  });
  return await p.write('base64');
}
async function buildFile(spec, fm) {
  let name = String(spec.filename || ('file.' + (fm === 'code' ? 'txt' : fm))).replace(/[\\/:*?"<>|]+/g, '_'), c = spec.content;
  if (fm !== 'code') name = name.replace(/\.[^.]*$/, '') + '.' + fm; else if (!/\.\w+$/.test(name)) name += '.txt';
  const ext = extOf(name);
  if (fm === 'docx') { const b64 = await buildDocx(spec.title || '', asBlocks(c)); return { type: 'file', name, mime: MIME.docx, b64, size: Math.round(b64.length * 0.75) }; }
  if (fm === 'xlsx') { const b64 = await buildXlsx(c || {}); return { type: 'file', name, mime: MIME.xlsx, b64, size: Math.round(b64.length * 0.75) }; }
  if (fm === 'pptx') { const b64 = await buildPptx(c || {}); return { type: 'file', name, mime: MIME.pptx, b64, size: Math.round(b64.length * 0.75) }; }
  if (fm === 'pdf') return { type: 'file', name, mime: MIME.pdf, html: blocksToHtml(spec.title || '', asBlocks(c)) };
  const text = typeof c === 'string' ? c : JSON.stringify(c, null, 2), b64 = toB64(text);
  return { type: 'file', name, mime: MIME[ext] || 'text/plain', b64, size: text.length, text: ext === 'html' ? text : undefined };
}
async function runFile(um) {
  const am = { id: uid(), role: 'assistant', content: '', status: 'Готовлю файл…', mode: 'file', media: [] }; cur.messages.push(am);
  const row = addMsg(am), bub = row.querySelector('.bub'), fm = fmt;
  try {
    const msgs = [{ role: 'system', content: FILE_SYS(fm) }, { role: 'user', content: toApiContent(um, true) }];
    const body = { model: conf.model, messages: msgs };
    const r = await api('/chat/completions', 'POST', body); if (r.status < 200 || r.status >= 300) throw new Error(apiErr(r));
    let content = ''; try { content = JSON.parse(r.text).choices[0].message.content || ''; } catch { throw new Error('Пустой ответ модели'); }
    let spec = null; try { spec = parseJsonLoose(content); } catch {
      am.status = 'Исправляю формат…'; renderAI(bub, am, false);
      const r2 = await api('/chat/completions', 'POST', { model: conf.model, messages: [...msgs, { role: 'assistant', content }, { role: 'user', content: 'Верни тот же результат как ОДИН валидный JSON-объект (filename, title, summary, content). Переводы строк в строках — \\n, кавычки экранируй. Без markdown.' }] });
      try { spec = parseJsonLoose(JSON.parse(r2.text).choices[0].message.content || ''); } catch {}
    }
    if (!spec) throw new Error('Не удалось разобрать ответ модели — попробуй переформулировать');
    am.status = 'Собираю файл…'; renderAI(bub, am, false);
    const file = await buildFile(spec, fm);
    am.media = [file]; am.status = ''; am.content = String(spec.summary || 'Файл готов.'); am.ctx = '[Создан файл ' + file.name + ': ' + am.content + ']';
    renderAI(bub, am, true); setActs(row, am, true); scrollDown();
  } catch (e) { dropMsg(am, row); throw e; }
}
async function downloadFile(f) {
  try {
    if (f.html && !f.b64) { const r = await H.pdf({ html: f.html, name: f.name }); if (r && r.b64) { const s = await H.saveAs({ name: f.name, mime: MIME.pdf, b64: r.b64 }); toast(s && s.ok ? 'Сохранено' : 'Не сохранено'); } else if (r && r.printed) toast('Выбери «Сохранить как PDF» в окне печати'); else toast('Не удалось создать PDF'); return; }
    const s = await H.saveAs({ name: f.name, mime: f.mime, b64: f.b64 }); toast(s && s.ok ? 'Сохранено' : 'Не сохранено');
  } catch (e) { toast('Ошибка: ' + e.message); }
}
function saveAsMenu(anchor, m) {
  const items = [['Markdown (.md)', 'md'], ['Текст (.txt)', 'txt'], ['HTML (.html)', 'html'], ['Word (.docx)', 'docx'], ['PDF (.pdf)', 'pdf']].map(([t, f]) => [t, async () => {
    const title = cur.title || 'Ответ', blocks = mdToBlocks(m.content);
    try {
      let file;
      if (f === 'md' || f === 'txt') file = { name: 'answer.' + f, mime: MIME[f], b64: toB64(m.content) };
      else if (f === 'html') file = { name: 'answer.html', mime: MIME.html, b64: toB64(blocksToHtml(title, blocks)) };
      else if (f === 'docx') file = { name: 'answer.docx', mime: MIME.docx, b64: await buildDocx(title, blocks) };
      else file = { name: 'answer.pdf', mime: MIME.pdf, html: blocksToHtml(title, blocks) };
      await downloadFile(file);
    } catch (e) { toast('Ошибка: ' + e.message); }
  }]);
  popMenu(anchor, items);
}

// ---------- отправка ----------
function addErr(t) { const m = { id: uid(), role: 'assistant', content: t, err: true }; cur.messages.push(m); addMsg(m); }
async function runFor(um) {
  stopFlag = false; setBusy(true);
  try {
    if (um.mode === 'image') await runImage(um); else if (um.mode === 'video') await runVideo(um); else if (um.mode === 'file') await runFile(um); else await runText(um);
  } catch (e) { addErr(String((e && e.message) || e)); }
  finally { setBusy(false); curStream = null; await saveCur(); }
}
async function improvePrompt() {
  const t = $('inp').value.trim(); if (!t) { toast(T('Сначала напиши запрос в поле ввода')); return; }
  if (!hasKey) { openOv('modal'); toast(T('Вставь API-ключ в настройках')); return; }
  toast(T('Улучшаю…'));
  const r = await api('/chat/completions', 'POST', { model: conf.model, messages: [{ role: 'system', content: "Rewrite the user's prompt so it is clearer, more specific and complete. Keep the original language and intent. Output ONLY the improved prompt, with no commentary." }, { role: 'user', content: t }] });
  if (r.status >= 200 && r.status < 300) { try { const c = (JSON.parse(r.text).choices[0].message.content || '').trim(); if (c) { $('inp').value = c; autosize(); toast(T('Промпт улучшен')); return; } } catch {} }
  toast(apiErr(r));
}
async function send() {
  if (busy) return;
  const text = $('inp').value.trim(); if (!text && !pending.length) return;
  if (!hasKey) { openOv('modal'); toast('Вставь API-ключ в настройках'); return; }
  if (pending.some((a) => a.kind === 'image') && capsOf(conf.model).vision === false) toast(T('Эта модель, похоже, не видит картинки — выбери модель с 👁'));
  if (!cur) newChat();
  const um = { id: uid(), role: 'user', content: text, atts: pending.slice(), mode };
  cur.messages.push(um); if (cur.messages.length === 1) cur.title = (text || (um.atts[0] && um.atts[0].name) || 'Новый чат').slice(0, 48);
  addMsg(um); $('ttl').textContent = cur.title;
  $('inp').value = ''; autosize(); pending = []; renderPend();
  if (mode !== 'chat') { mode = 'chat'; renderModes(); renderOpts(); $('inp').placeholder = 'Спросите что угодно'; }
  await runFor(um);
}
$('go').addEventListener('click', () => busy ? stop() : send());
$('inp').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !AND) { e.preventDefault(); send(); } });
$('inp').addEventListener('input', autosize);
$('newchat').addEventListener('click', newChat);
$('search').addEventListener('input', renderList);
$('menu').addEventListener('click', () => $('app').classList.add('sideopen'));
$('sclose').addEventListener('click', closeSide);
$('scrim').addEventListener('click', closeSide);

// ---------- панели и предпросмотр приложения ----------
const setPct = (el) => el && el.style.setProperty('--pct', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
// ---------- возможности моделей ----------
let modelsInfo = LS.get('minfo', {});
const VIS_RE = /vision|-vl|vl-|4o|gpt-4|gpt-5|gemini|claude|llava|pixtral|omni|molmo|internvl/i;
function capsOf(id) {
  const i = modelsInfo[id]; if (i) return i;
  return { vision: VIS_RE.test(id) ? true : undefined, reason: /r1|reason|think|o1|o3|o4|gpt-5|-v4/i.test(id) ? true : undefined, img: /image|flux|dall|sdxl|imagen/i.test(id), vid: /video|veo|sora|runway|kling|seedance|wan|hailuo|pika/i.test(id) };
}
const capBadges = (id) => { const c = capsOf(id), a = []; if (c.vision) a.push('👁'); if (c.files) a.push('📎'); if (c.reason) a.push('🧠'); if (c.img) a.push('🖼'); if (c.vid) a.push('🎬'); return a.join(' '); };
function capLine(id) { const c = capsOf(id), a = []; if (c.vision) a.push('👁 видит картинки'); if (c.files) a.push('📎 читает файлы'); if (c.reason) a.push('🧠 рассуждает'); if (c.img) a.push('🖼 создаёт изображения'); if (c.vid) a.push('🎬 создаёт видео'); return a.length ? 'Возможности: ' + a.join(' · ') : 'нет данных о возможностях'; }
function refreshCaps() { [['model', 'cap_model'], ['imgm', 'cap_imgm'], ['vidm', 'cap_vidm']].forEach(([i, c]) => { const v = $(i).value.trim(); $(c).textContent = v ? capLine(v) : ''; }); }
['model', 'imgm', 'vidm'].forEach((i) => $(i).addEventListener('input', refreshCaps));
function modelPicker(input, kind) {
  const ids = Object.keys(modelsInfo).filter((id) => { const c = modelsInfo[id]; return kind === 'chat' ? c.chat : kind === 'img' ? c.img : c.vid; });
  if (!ids.length) { toast(T('Сначала нажми «Загрузить модели с сервера»')); return; }
  const ov = document.createElement('div'); ov.className = 'ov open'; ov.style.zIndex = 240;
  const s = document.createElement('section'); s.style.maxWidth = '460px';
  const q = document.createElement('input'); q.type = 'text'; q.placeholder = 'Поиск модели';
  const list = document.createElement('div'); list.className = 'mpl';
  const leg = document.createElement('div'); leg.className = 'sub'; leg.textContent = '👁 видит картинки · 📎 читает файлы · 🧠 рассуждает · 🖼 создаёт изображения · 🎬 создаёт видео';
  const render = () => {
    list.innerHTML = ''; const f = q.value.trim().toLowerCase();
    ids.filter((id) => !f || id.toLowerCase().includes(f)).slice(0, 200).forEach((id) => {
      const r = document.createElement('div'); r.className = 'mi'; const a = document.createElement('span'); a.style.flex = '1'; a.textContent = id; const b = document.createElement('span'); b.textContent = capBadges(id); r.append(a, b);
      r.addEventListener('click', () => { input.value = id; ov.remove(); refreshCaps(); }); list.appendChild(r);
    });
  };
  q.addEventListener('input', render); s.append(q, leg, list, mk('button', 'Закрыть', () => ov.remove())); ov.appendChild(s);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) ov.remove(); }); $('app').appendChild(ov); render(); q.focus();
}
document.querySelectorAll('.mp').forEach((b) => b.addEventListener('click', () => modelPicker($(b.dataset.for), b.dataset.kind)));
// ---------- язык ----------
const DEF_SYS = { ru: 'Отвечай по-русски, кратко и по делу.', en: 'Answer in English, concisely and to the point.' }, DEF_SHOT = { ru: 'Что на скриншоте? Если там задача или вопрос — реши/ответь.', en: 'What is in the screenshot? If it contains a task or a question, solve/answer it.' };
function setLang(l) {
  const old = conf.lang || 'en'; conf.lang = l;
  if (!conf.sys || conf.sys === DEF_SYS[old]) conf.sys = DEF_SYS[l]; if (!conf.shotp || conf.shotp === DEF_SHOT[old]) conf.shotp = DEF_SHOT[l];
  window.i18n.set(l); saveConf(); fillSettings(); try { if (H.setLang) H.setLang(l); } catch {}
}
$('lang').addEventListener('change', () => setLang($('lang').value));
const flash = (t) => { $('st').textContent = t; setTimeout(() => { if ($('st').textContent === t) $('st').textContent = ''; }, 3500); };
function openOv(id) { ['modal', 'modsp', 'catalog'].forEach((x) => $(x).classList.toggle('open', x === id)); if (id === 'modal') fillSettings(); }
function closeOv() { ['modal', 'modsp', 'catalog'].forEach((x) => $(x).classList.remove('open')); try { applyTheme(conf.theme); } catch {} }
$('tog').addEventListener('click', () => openOv('modal'));
$('claude').addEventListener('click', () => openOv('modsp'));
$('close').addEventListener('click', closeOv); $('mclose').addEventListener('click', closeOv); $('catclose').addEventListener('click', closeOv);
['modal', 'modsp', 'catalog'].forEach((id) => $(id).addEventListener('mousedown', (e) => { if (e.target.id === id) closeOv(); }));

const SHIM = '<script>try{localStorage.getItem("x")}catch(e){var __m={},__s={getItem:function(k){return k in __m?__m[k]:null},setItem:function(k,v){__m[k]=String(v)},removeItem:function(k){delete __m[k]},clear:function(){__m={}},key:function(i){return Object.keys(__m)[i]||null}};try{Object.defineProperty(window,"localStorage",{value:__s,configurable:true});Object.defineProperty(window,"sessionStorage",{value:__s,configurable:true})}catch(e2){}}<\/script>';
function wrapHtml(h) {
  if (!/<html[\s>]|<!doctype/i.test(h)) h = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + h + '</body></html>';
  return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, (m) => m + SHIM) : SHIM + h;
}
let artHtml = '';
function showTab(t) { $('frame').style.display = t === 'app' ? 'block' : 'none'; $('artcode').style.display = t === 'code' ? 'block' : 'none'; $('tabapp').classList.toggle('on', t === 'app'); $('tabcode').classList.toggle('on', t === 'code'); }
function openArtifact(h, title) {
  artHtml = h;
  if (H.preview) { H.preview(wrapHtml(h), title || 'Приложение'); return; }
  $('arttl').textContent = title || 'Приложение'; $('frame').srcdoc = wrapHtml(h); $('artcode').textContent = h; showTab('app'); $('art').classList.add('open');
}
$('tabapp').addEventListener('click', () => showTab('app')); $('tabcode').addEventListener('click', () => showTab('code'));
$('artre').addEventListener('click', () => { $('frame').srcdoc = ''; setTimeout(() => $('frame').srcdoc = wrapHtml(artHtml), 30); });
$('artfull').addEventListener('click', () => $('art').classList.toggle('full'));
$('artclose').addEventListener('click', () => { $('art').classList.remove('open', 'full'); $('frame').srcdoc = ''; });
$('artsave').addEventListener('click', async () => { const r = await H.saveAs({ name: 'app.html', mime: 'text/html', b64: toB64(artHtml) }); toast(r && r.ok ? 'Сохранено' : 'Не сохранено'); });

// ---------- настройки ----------
function applyEco() { document.body.classList.toggle('eco', PERF() === 'eco'); document.body.classList.toggle('hq', PERF() === 'quality'); }
function fillSettings() {
  $('lang').value = conf.lang || 'en';
  $('perf').value = PERF(); if (DSK) $('lite').checked = litePending !== null ? litePending : !!H.lite;
  $('prov').value = [...$('prov').options].some((o) => o.value === conf.prov) ? conf.prov : 'custom'; $('cw').style.display = $('prov').value === 'custom' ? 'block' : 'none';
  $('base').value = conf.base || ''; $('key').value = ''; updateKeyUi(); $('model').value = conf.model; $('imgm').value = conf.imgm; $('vidm').value = conf.vidm; $('sys').value = conf.sys; $('auto').checked = !!conf.auto;
  if (DSK) { $('op').value = conf.op; setPct($('op')); $('hm').value = conf.hm; $('top').checked = conf.top !== false; }
  if (AND) { $('shotp').value = conf.shotp; $('fop').value = conf.fop; setPct($('fop')); floatState(); }
  refreshCaps();
}
function updateKeyUi() {
  $('key').placeholder = hasKey ? '•••••••• ключ сохранён и скрыт — введи новый, чтобы заменить' : 'sk-...';
  $('keystate').textContent = hasKey ? '🔒 Ключ хранится в защищённом хранилище устройства и недоступен для страниц, скриптов и экспорта' : 'Ключ не задан';
  $('keydel').style.display = hasKey ? 'inline-block' : 'none';
}
async function commitKey() {
  const v = $('key').value.trim();
  if (v) { try { await H.setKey(v); hasKey = true; $('key').value = ''; } catch (e) { flash('Не удалось сохранить ключ: ' + (e && e.message || e)); } }
  updateKeyUi();
}
$('keydel').addEventListener('click', async () => { if (!(await askConfirm('Удалить сохранённый API-ключ?'))) return; await H.clearKey(); hasKey = false; updateKeyUi(); });
function readSettings() {
  conf.prov = $('prov').value; conf.base = $('base').value.trim();
  conf.model = $('model').value.trim() || DEF.model; conf.imgm = $('imgm').value.trim() || DEF.imgm; conf.vidm = $('vidm').value.trim() || DEF.vidm;
  conf.sys = $('sys').value; conf.auto = $('auto').checked; conf.perf = $('perf').value;
  if (DSK) { conf.hm = $('hm').value; conf.top = $('top').checked; conf.op = +$('op').value; }
  if (AND) { conf.shotp = $('shotp').value; conf.fop = +$('fop').value; }
}
$('prov').addEventListener('change', () => $('cw').style.display = $('prov').value === 'custom' ? 'block' : 'none');
$('save').addEventListener('click', async () => { readSettings(); await commitKey(); saveConf(); try { if (H.setProvider) await H.setProvider(baseUrl()); } catch {} applyEco(); $('autob').classList.toggle('on', !!conf.auto); applyDesktopPrefs(); flash('Сохранено'); });
$('autob').addEventListener('click', () => { conf.auto = !conf.auto; $('autob').classList.toggle('on', conf.auto); saveConf(); toast(conf.auto ? 'Скриншот будет отправляться сразу' : 'Авто-отправка выключена'); });
$('lm').addEventListener('click', async () => {
  readSettings(); await commitKey(); if (!hasKey) { flash('Сначала вставь ключ'); return; }
  flash('Загружаю список моделей…');
  const r = await H.request({ url: baseUrl() + '/models', key: SECURE, method: 'GET' }); const j = parseJ(r.text); const list = (j && (j.data || j)) || [];
  if (!Array.isArray(list) || !list.length) { flash('Ошибка: ' + String(r.text).slice(0, 120)); return; }
  modelsInfo = {};
  list.forEach((m) => {
    const id = m.id || m.name; if (!id) return; const a = m.architecture || {}, inp = a.input_modalities || m.input_modalities || [], out = a.output_modalities || m.output_modalities || [], sp = m.supported_parameters || [], h = capsOf(id);
    modelsInfo[id] = { chat: out.length ? out.includes('text') : !(h.img || h.vid), img: out.length ? out.includes('image') : !!h.img, vid: out.length ? out.includes('video') : !!h.vid, vision: inp.length ? inp.includes('image') : h.vision, files: inp.length ? (inp.includes('file') || inp.includes('pdf')) : undefined, reason: sp.length ? (sp.includes('reasoning') || sp.includes('include_reasoning')) : h.reason };
  });
  LS.set('minfo', modelsInfo); refreshCaps();
  const T = [], I = [], V = [];
  list.forEach((m) => { const id = m.id || m.name; if (!id) return; const out = (m.architecture && m.architecture.output_modalities) || m.output_modalities || []; if (out.includes('video')) V.push(id); else if (out.includes('image') && !out.includes('text')) I.push(id); else if (out.includes('image')) { I.push(id); T.push(id); } else T.push(id); });
  if (!I.length) list.forEach((m) => /image|flux|dall|sdxl|imagen|midjourney/i.test(m.id) && I.push(m.id));
  if (!V.length) list.forEach((m) => /video|veo|sora|runway|kling|seedance|wan|hailuo|pika/i.test(m.id) && V.push(m.id));
  const fill = (id, a) => $(id).innerHTML = a.map((x) => '<option value="' + esc(x) + '">').join('');
  fill('mlist', T); fill('imlist', I); fill('vmlist', V);
  flash('Моделей: ' + list.length + ' (чат ' + T.length + ', изображения ' + I.length + ', видео ' + V.length + '). Начни вводить название в нужном поле.');
});
$('expall').addEventListener('click', async () => { const a = await DB.all(); const r = await H.saveAs({ name: 'chats.json', mime: 'application/json', b64: toB64(JSON.stringify(a)) }); flash(r && r.ok ? 'Сохранено' : 'Не сохранено'); });
$('clrall').addEventListener('click', async () => { if (!(await askConfirm('Удалить все чаты? Это нельзя отменить.'))) return; await DB.clear(); await refreshList(); newChat(); closeOv(); });

// ---------- возможности ПК ----------
function applyDesktopPrefs() { if (!DSK) return; try { H.hideMode(conf.hm); H.ontop(conf.top !== false); } catch {} }
let litePending = null;
if (DSK) {
  $('dskset').style.display = 'flex'; let mini = false;
  $('lite').addEventListener('change', async () => { litePending = $('lite').checked; await H.setLite(litePending); if (await askConfirm('Режим применится после перезапуска. Перезапустить сейчас?')) H.restart(); });
  const setOp = (v) => H.opacity(Math.max(20, Math.min(100, v)) / 100);
  $('opm').addEventListener('click', () => setOp(conf.op - 10)); $('opp').addEventListener('click', () => setOp(conf.op + 10));
  $('op').addEventListener('input', () => { setPct($('op')); setOp(+$('op').value); });
  H.onOp((v) => { conf.op = Math.round(v * 100); $('opv').textContent = conf.op + '%'; $('op').value = conf.op; setPct($('op')); LS.set('conf', conf); });
  H.onMode((m) => { mini = m === 'mini'; document.body.classList.toggle('mini', mini); const a = $('app'); a.classList.remove('swap'); void a.offsetWidth; a.classList.add('swap'); setTimeout(() => a.classList.remove('swap'), 400); conf.mode = m; LS.set('conf', conf); });
  $('mt').addEventListener('click', () => H.mode(mini ? 'full' : 'mini'));
  $('mmini').addEventListener('click', () => { H.mode('mini'); closeOv(); }); $('mfull').addEventListener('click', () => { H.mode('full'); closeOv(); });
  $('wmin').addEventListener('click', () => H.win('min')); $('wcl').addEventListener('click', () => H.win('close'));
  $('folder').addEventListener('click', () => H.openFolder());
  if (H.onError) H.onError((e) => toast(String(e)));
  if (H.onResetMods) H.onResetMods(() => { LS.set('mods', []); location.reload(); });
  const g = $('grip');
  g.addEventListener('pointerdown', (e) => { g.setPointerCapture(e.pointerId); const sx = e.screenX, sy = e.screenY, w0 = window.outerWidth, h0 = window.outerHeight; g.onpointermove = (ev) => H.resize(w0 + ev.screenX - sx, h0 + ev.screenY - sy); g.onpointerup = () => { g.onpointermove = null; g.onpointerup = null; }; });
}

// ---------- возможности Android ----------
function floatState() { if (!AND) return false; let on = false; try { on = H.floatOn(); } catch {} $('fltoggle').textContent = on ? 'Выключить плавающую кнопку' : 'Включить плавающую кнопку'; $('fltoggle').classList.toggle('p', !on); return on; }
if (AND) {
  window.__floatState = floatState;
  $('fltoggle').addEventListener('click', () => { readSettings(); saveConf(); if (floatState()) H.stopFloat(); else H.startFloat(); closeOv(); });
  $('fop').addEventListener('input', () => setPct($('fop'))); $('fop').addEventListener('change', () => { readSettings(); saveConf(); });
  window.__back = () => {
    if (document.querySelector('.pmenu')) { closePop(); return true; }
    if ($('plusmenu').classList.contains('open')) { closePlus(); return true; }
    const o = document.querySelector('.ov.open'); if (o) { o.classList.remove('open'); return true; }
    if ($('art').classList.contains('open')) { $('art').classList.remove('open'); return true; }
    if ($('app').classList.contains('sideopen')) { closeSide(); return true; }
    return false;
  };
}
$('cam').addEventListener('click', () => { if (H.camera) addCamera('photo'); else if (H.shot) H.shot(); });

// ---------- помощник: изменение приложения ----------
let mods = [], draft = null;
const MOD_SYS = `Ты — встроенный помощник, который переделывает приложение (одна страница: чат с нейросетью, история чатов, создание файлов/изображений/видео, предпросмотр приложений). Пользователь описывает, что изменить: оформление, иконки, объём, анимации, новые кнопки и мини-функции. Ответь СТРОГО одним JSON-объектом без markdown и текста вокруг:
{"explanation":"что сделано, 1-2 предложения по-русски","css":"дополнительный CSS или пустая строка","js":"дополнительный JavaScript или пустая строка","files":[{"path":"папка/имя.ext","content":"текст файла"}]}
Поле files необязательно. Если сначала нужно посмотреть файлы, верни вместо итога {"need":{"list":["."],"read":["notes.txt"]},"explanation":"зачем"} — приложение пришлёт содержимое, затем ты вернёшь итог (до 4 таких запросов).
В строках JSON переводы строк пиши как \\n, кавычки экранируй. Код делай компактным.
УМЕЕШЬ: любой CSS поверх существующего (цвета бери из переменных --bg,--panel,--panel2,--line,--text,--mut,--a,--b,--onacc,--ub,--g1,--g2 — тогда правка работает со всеми темами). Элементы: #app, #side, #newchat, #chats, .ci, #hd, #ttl, #cam, #claude, #tog, #chat, .m(.user/.ai), .bub, .av, .cb (блок кода), .fc (карточка файла), .imgs, .acts, #composer, .box, #plus, #inp, #autob, #go, #plusmenu, .mi, .chip, #art (панель предпросмотра), .ov (панели). Объём и глубина: многослойные box-shadow, градиенты, блики ::before, filter:drop-shadow, text-shadow, transform:perspective, анимации @keyframes, backdrop-filter. SVG-иконки (viewBox 0 0 24 24, stroke:currentColor, fill:none) вставляй в кнопки через JS el.innerHTML — можно рисовать свои иконки и логотипы; новые кнопки и панели через document.createElement; MutationObserver на #chat. Картинки только как data: URI.
ФАЙЛЫ (если доступ включён): у тебя есть своя папка (путь "."), в ней можно создавать текстовые файлы и подпапки. Файлы из поля files создаются после подтверждения пользователя. Читать код страницы можно как app:index.html (только чтение). Из JS доступны window.api.fs.list/read/readDataUrl/write/mkdir/remove(путь…) — Promise с {ok,data|error}. Вне своей папки, к настройкам, ключам и коду приложения доступа нет — не пытайся.
ПРАВИЛА: JS оборачивай в IIFE, не объявляй глобальные const/let; НЕ читай и не отправляй наружу API-ключ, не делай сетевых запросов; не ломай чат, ввод и кнопки; текст читаем в светлых и тёмных темах. Нативный код (хоткеи, захват экрана, плавающая кнопка) менять нельзя — если просят, объясни в explanation и верни пустые css и js.`;
const fsx = H.fs || null;
function snap() {
  const c = $('app').cloneNode(true);
  const ch = c.querySelector('#chat'); if (ch) ch.innerHTML = ''; ['pend', 'frame', 'artcode', 'chats'].forEach((id) => { const e = c.querySelector('#' + id); if (e) e.innerHTML = ''; });
  c.querySelectorAll('[src],[srcdoc]').forEach((e) => { e.removeAttribute('src'); e.removeAttribute('srcdoc'); }); c.querySelectorAll('.sw,option,#sug button,#plusmenu *').forEach((e) => e.remove());
  return c.outerHTML.replace(/\s+/g, ' ').slice(0, 14000);
}
function applyMod(m) {
  if (m.css) { const s = document.createElement('style'); s.dataset.mod = m.id; s.textContent = m.css; document.head.appendChild(s); }
  if (m.js) { try { (0, eval)(m.js); } catch (e) { console.error(e); } }
}
function loadMods() { mods = LS.get('mods', []); mods.forEach(applyMod); renderMods(); }
function renderMods() {
  $('mlist2').innerHTML = mods.length ? mods.map((m) => '<div class="modi"><span>' + esc(m.prompt).slice(0, 80) + '</span><button data-id="' + m.id + '">✕</button></div>').join('') : '<div class="sub">Пока нет правок</div>';
  $('mlist2').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { mods = mods.filter((m) => m.id !== b.dataset.id); LS.set('mods', mods); location.reload(); }));
}
$('mreset').addEventListener('click', () => { LS.set('mods', []); location.reload(); });
$('mcancel').addEventListener('click', () => { draft = null; $('mres').style.display = 'none'; });
function showDraft(expl) {
  $('mexp').textContent = expl; const fl = draft.files || [];
  $('mcode').textContent = (draft.css ? '/* CSS */\n' + draft.css + '\n\n' : '') + (draft.js ? '// JS\n' + draft.js + '\n\n' : '') + (fl.length ? '// ФАЙЛЫ (будут созданы)\n' + fl.map((f) => '• ' + f.path + ' (' + f.content.length + ' симв.)\n' + f.content.slice(0, 400) + (f.content.length > 400 ? '\n…' : '')).join('\n\n') : '');
  $('mst').textContent = ''; $('mres').style.display = 'flex'; $('mapply').disabled = !draft.css && !draft.js && !fl.length;
}
$('mapply').addEventListener('click', async () => {
  if (!draft) return; const fl = draft.files || [], errs = []; let okn = 0;
  for (const f of fl) { const w = fsx ? await fsx.write(f.path, f.content) : { ok: false, error: 'файлы недоступны' }; if (w.ok) okn++; else errs.push(f.path + ': ' + w.error); }
  if (draft.css || draft.js) { const rec = { id: draft.id, prompt: draft.prompt, css: draft.css, js: draft.js }; mods.push(rec); LS.set('mods', mods); applyMod(rec); }
  draft = null; $('mres').style.display = 'none'; $('mprompt').value = ''; renderMods(); renderFiles();
  $('mst').textContent = 'Применено ✓' + (fl.length ? ' Файлов создано: ' + okn + '/' + fl.length + '.' : '') + (errs.length ? ' Не удалось: ' + errs.join('; ') : '');
});
const PRESETS = [
  { n: '🧊 Объёмный вид', css: `#app{box-shadow:0 30px 60px -14px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.08)}
#side{box-shadow:10px 0 30px -22px rgba(0,0,0,.9)}#hd{background:linear-gradient(180deg,rgba(255,255,255,.06),transparent);box-shadow:0 10px 20px -14px rgba(0,0,0,.8)}
button{border-top-color:rgba(255,255,255,.16);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),inset 0 -2px 0 rgba(0,0,0,.35),0 6px 14px -7px rgba(0,0,0,.7)}
button:hover{transform:translateY(-1px)}button:active{transform:translateY(1px);box-shadow:inset 0 3px 8px rgba(0,0,0,.55)}
button.p,#go,#autob.on,.chip.on{box-shadow:inset 0 1px 0 rgba(255,255,255,.4),inset 0 -3px 0 rgba(0,0,0,.25),0 12px 24px -10px var(--a)}
.box{box-shadow:inset 0 2px 8px rgba(0,0,0,.45),0 10px 24px -14px rgba(0,0,0,.8)}
.m.user .bub,.cb,.fc,#plusmenu,.pmenu{box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 12px 26px -16px rgba(0,0,0,.8)}
textarea,input[type=text],input[type=password],select{box-shadow:inset 0 3px 8px rgba(0,0,0,.5)}
.logo,.av{box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 8px 16px -6px var(--a)}.imgs img,.imgs video{box-shadow:0 16px 30px -16px rgba(0,0,0,.9)}` },
  { n: '🪟 Стекло', css: `#app{background:radial-gradient(800px 460px at 85% -10%,var(--g1),transparent 60%),radial-gradient(700px 400px at -10% 110%,var(--g2),transparent 60%),color-mix(in srgb,var(--bg) 62%,transparent);backdrop-filter:blur(26px) saturate(150%);border-color:rgba(255,255,255,.14)}
#side{background:color-mix(in srgb,var(--panel) 45%,transparent);backdrop-filter:blur(14px)}#hd{background:color-mix(in srgb,var(--bg) 40%,transparent)}
.box,.cb,.fc,textarea,input[type=text],input[type=password],select{background:color-mix(in srgb,var(--panel) 45%,transparent);backdrop-filter:blur(10px)}
.m.user .bub{background:color-mix(in srgb,var(--ub) 70%,transparent)}.ov{background:color-mix(in srgb,var(--bg) 55%,transparent);backdrop-filter:blur(16px)}
button{background:color-mix(in srgb,var(--panel2) 50%,transparent);backdrop-filter:blur(8px)}` },
  { n: '✨ Неон', css: `#app{border-color:var(--a);box-shadow:0 0 0 1px color-mix(in srgb,var(--a) 50%,transparent),0 0 36px -6px var(--a)}
.sbtop b,#ttl{text-shadow:0 0 14px var(--a)}.logo,.av{box-shadow:0 0 18px var(--a)}button.p,#go,#autob.on{box-shadow:0 0 20px -2px var(--a)}
.m.user .bub{border-color:var(--a);box-shadow:0 0 16px -8px var(--a)}.box:focus-within{border-color:var(--a);box-shadow:0 0 22px -6px var(--a)}
@keyframes glowp{50%{box-shadow:0 0 0 1px color-mix(in srgb,var(--a) 50%,transparent),0 0 52px -4px var(--a)}}#app{animation:glowp 4s ease-in-out infinite}` },
  { n: '🎨 Иконки на кнопках', js: `(function(){var S=function(p){return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block">'+p+'</svg>'};var M={plus:'<path d="M12 5v14M5 12h14"/>',go:'<path d="M12 19V5M5 12l7-7 7 7"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',opm:'<path d="M5 12h14"/>',opp:'<path d="M12 5v14M5 12h14"/>',mt:'<rect x="4" y="6" width="16" height="12" rx="3"/>',wmin:'<path d="M6 18h12"/>',wcl:'<path d="M6 6l12 12M18 6L6 18"/>',cam:'<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',autob:'<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>'};Object.keys(M).forEach(function(k){var e=document.getElementById(k);if(e){e.innerHTML=S(M[k]);e.style.display=e.style.display}});var g=document.getElementById('go');if(g)g.style.display='grid'})();` },
  { n: '🔠 Крупнее', css: `body{font-size:17px}.bub{font-size:1.02em}textarea,input[type=text],input[type=password],select{font-size:16px}` },
  { n: '🔹 Компактно', css: `body{font-size:13.5px}.m{margin:8px 0}.box textarea{min-height:32px}#side{--side:236px}` }
];
$('chips').innerHTML = PRESETS.map((p, i) => '<button data-i="' + i + '">' + p.n + '</button>').join('');
$('chips').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const p = PRESETS[+b.dataset.i], nm = p.n.replace(/^\S+\s/, ''); draft = { id: uid(), prompt: nm, css: p.css || '', js: p.js || '', files: [] }; showDraft('Готовый стиль «' + nm + '». Нажми «Применить».'); }));
async function runNeed(n) {
  let out = '';
  for (const p of (n.list || []).slice(0, 5)) { const r = fsx ? await fsx.list(String(p)) : { ok: false, error: 'файлы недоступны' }; out += 'LIST ' + p + ': ' + (r.ok ? JSON.stringify(r.data.items.slice(0, 200)) : 'ОШИБКА: ' + r.error) + '\n'; }
  for (const p of (n.read || []).slice(0, 5)) { const r = fsx ? await fsx.read(String(p)) : { ok: false, error: 'файлы недоступны' }; out += 'READ ' + p + ':\n' + (r.ok ? r.data.text.slice(0, 20000) : 'ОШИБКА: ' + r.error) + '\n---\n'; }
  return out.slice(0, 60000) || 'пусто';
}
const chatCall = (body) => H.request({ url: baseUrl() + '/chat/completions', key: SECURE, method: 'POST', body });
$('mgen').addEventListener('click', async () => {
  const ask = $('mprompt').value.trim(); if (!ask) return;
  if (!hasKey) { $('mst').textContent = 'Сначала вставь API ключ в настройках'; return; }
  const fsOn = $('fson').checked && !!fsx;
  $('mgen').disabled = true; $('mres').style.display = 'none';
  const dots = (t) => $('mst').innerHTML = t + ' <span class="dots"><i></i><i></i><i></i></span>'; dots('Генерирую');
  let info = 'доступ к файлам выключен: поле files и window.api.fs использовать нельзя.';
  if (fsOn) { const l = await fsx.list('.'); info = 'доступ включён. Папка помощника (путь ".") содержит: ' + (l.ok ? JSON.stringify(l.data.items.slice(0, 60)) : '[]') + '. Код страницы можно читать (только чтение): app:index.html.'; }
  const msgs = [{ role: 'system', content: MOD_SYS }, { role: 'user', content: 'Текущая разметка:\n' + snap() + '\n\nУже применённые правки: ' + JSON.stringify(mods.slice(-6).map((m) => ({ запрос: m.prompt, css: (m.css || '').slice(0, 500), js: (m.js || '').slice(0, 300) }))) + '\n\nФайлы: ' + info + '\n\nЗапрос: ' + ask }];
  let j = null, err = '';
  for (let round = 0; round < 5; round++) {
    const r = await chatCall({ model: conf.model, messages: msgs });
    if (r.status < 200 || r.status >= 300) { err = apiErr(r); break; }
    let content = ''; try { content = JSON.parse(r.text).choices[0].message.content || ''; } catch { err = 'Пустой ответ модели'; break; }
    let p = null;
    try { p = parseJsonLoose(content); } catch {
      dots('Исправляю формат');
      const r2 = await chatCall({ model: conf.model, messages: [...msgs, { role: 'assistant', content }, { role: 'user', content: 'Верни тот же результат как ОДИН валидный JSON-объект. Переводы строк — \\n, кавычки экранируй. Без markdown.' }] });
      try { p = parseJsonLoose(JSON.parse(r2.text).choices[0].message.content || ''); } catch {}
    }
    if (!p) { err = 'Не удалось разобрать ответ модели, попробуй переформулировать'; break; }
    if (p.need && fsOn && round < 4) { dots('Смотрю файлы'); const res = await runNeed(p.need); msgs.push({ role: 'assistant', content }, { role: 'user', content: 'Результаты запроса файлов:\n' + res + '\nТеперь верни итоговый JSON (explanation, css, js, files) или ещё один need.' }); continue; }
    j = p; break;
  }
  $('mgen').disabled = false;
  if (!j) { $('mst').textContent = err || 'Не получилось'; return; }
  const files = (Array.isArray(j.files) && fsOn ? j.files : []).filter((f) => f && typeof f.path === 'string' && typeof f.content === 'string').slice(0, 10);
  draft = { id: uid(), prompt: ask, css: String(j.css || ''), js: String(j.js || ''), files }; showDraft(j.explanation || 'Готово');
});
$('fson').addEventListener('change', () => { conf.fsOn = $('fson').checked; saveConf(); if (H.fsEnable) H.fsEnable(conf.fsOn); renderFiles(); });
async function renderFiles() {
  const box = $('fsgl'); box.innerHTML = ''; if (!fsx) { box.innerHTML = '<div class="sub">Файлы недоступны в этой версии</div>'; return; }
  const l = await fsx.list('.'); const it = l.ok ? l.data.items : [];
  it.forEach((f) => { const d = document.createElement('div'); d.className = 'modi'; const s = document.createElement('span'); s.textContent = (f.type === 'dir' ? '📁 ' : '📄 ') + f.name; d.append(s, mk('button', '✕', async () => { await fsx.remove(f.name); renderFiles(); })); box.appendChild(d); });
  if (!it.length) box.innerHTML = '<div class="sub">Папка помощника пока пуста</div>';
  if (H.fsGrants) { const g = await H.fsGrants(); g.forEach((p) => { const d = document.createElement('div'); d.className = 'modi'; const s = document.createElement('span'); s.textContent = '🔓 ' + p; d.append(s, mk('button', '✕', async () => { await H.fsUngrant(p); renderFiles(); })); box.appendChild(d); }); }
}
if (H.fsGrant) { $('fsgrant').addEventListener('click', async () => { const r = await H.fsGrant(); if (r && r.error) $('mst').textContent = r.error; renderFiles(); }); $('fsopen').addEventListener('click', () => H.fsOpenWs()); }
else $('fsbtns').style.display = 'none';


// ---------- каталог тем ----------
const COLRE = /^#[0-9a-fA-F]{6}$/, IMGRE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
// Тема — это 4 безопасных поля (цвета, флаги) и до 3 фото. Никакого чужого кода и CSS.
function cleanPack(p, fixedId) {
  if (!p || typeof p !== 'object') throw new Error('Неверный формат темы');
  const t = { id: 'u_' + String(fixedId || p.id || uid()).replace(/[^\w-]/g, '').slice(0, 28), name: String(p.name || '').trim().slice(0, 40), author: String(p.author || '').trim().slice(0, 30), desc: String(p.desc || '').trim().slice(0, 200), bg: p.bg, a: p.a, b: p.b, light: false, wall: !!p.wall, dim: Math.max(0, Math.min(0.9, +p.dim || 0.55)), photos: [] };
  if (!t.name) throw new Error('У темы нет названия');
  ['bg', 'a', 'b'].forEach((k) => { if (!COLRE.test(t[k])) throw new Error('Неверный цвет: ' + k); });
  t.light = lum(t.bg) > 0.6;
  (Array.isArray(p.photos) ? p.photos : []).slice(0, 3).forEach((u) => { if (typeof u === 'string' && u.length < 360000 && IMGRE.test(u)) t.photos.push(u); });
  return t;
}
const packOf = (t) => ({ v: 1, name: t.name, author: t.author, desc: t.desc, bg: t.bg, a: t.a, b: t.b, wall: t.wall, dim: t.dim, photos: t.photos });
async function loadUserThemes() { try { userThemes = {}; (await DB.themesAll()).forEach((t) => { userThemes[t.id] = t; }); } catch {} renderThemes(); }
async function saveUserTheme(t) { await DB.themePut(t); userThemes[t.id] = t; renderThemes(); }
async function delUserTheme(id) { await DB.themeDel(id); delete userThemes[id]; if (conf.theme === id) { applyTheme('black'); saveConf(); } renderThemes(); }

const catUrl = () => String(conf.catalog || '').trim().replace(/\/+$/, '');
const catIsIndex = () => /\.json(\?.*)?$/i.test(catUrl());
const catOk = (u) => /^https:\/\//i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(u);
const catBase = () => catIsIndex() ? catUrl() : catUrl() + '/';
const abs = (u) => { try { return new URL(u, catBase()).toString(); } catch { return ''; } };
async function catGet(url) { const r = await H.request({ url, key: '', method: 'GET' }); if (r.status < 200 || r.status >= 300) throw new Error('Каталог ответил ' + r.status); return r.text; }
async function catList() {
  const u = catUrl(); if (!u) return null; if (!catOk(u)) throw new Error('Адрес каталога должен начинаться с https://');
  const j = parseJ(await catGet(catIsIndex() ? u : u + '/api/themes')); const list = j && (j.themes || j);
  if (!Array.isArray(list)) throw new Error('Каталог вернул неожиданный ответ'); return list.slice(0, 200);
}
async function catInstall(item) {
  const text = await catGet(abs(item.pack || ('/api/themes/' + item.id)));
  const t = cleanPack(parseJ(text), 'c' + item.id); await saveUserTheme(t); applyTheme(t.id); saveConf(); return t;
}
async function catPublish(t) {
  const u = catUrl(); if (!u || catIsIndex()) throw new Error('Публикация работает только с сервером каталога (не с index.json)');
  const r = await H.request({ url: u + '/api/themes', key: '', method: 'POST', body: packOf(t) });
  const j = parseJ(r.text) || {}; if (r.status < 200 || r.status >= 300) throw new Error(j.error || ('Сервер ответил ' + r.status));
  return j;
}
async function exportTheme(t) { const r = await H.saveAs({ name: t.name.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40) + '.penentheme.json', mime: 'application/json', b64: toB64(JSON.stringify(packOf(t))) }); toast(r && r.ok ? 'Тема сохранена в файл' : 'Не сохранено'); }

const dv = (cls, text) => { const e = document.createElement('div'); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function cardEl(t, thumbCss, buttons) {
  const c = dv('tcard'), pv = dv('pv'); pv.style.cssText = thumbCss; c.appendChild(pv);
  const tb = dv('tb'); tb.appendChild((() => { const b = document.createElement('b'); b.textContent = t.name; return b; })());
  const sub = (t.author ? 'от ' + t.author : '') + (t.downloads != null ? (t.author ? ' · ' : '') + '⬇ ' + t.downloads : ''); if (sub) tb.appendChild(dv('d', sub));
  if (t.desc) tb.appendChild(dv('d', t.desc));
  const sw = dv('colrow'); [t.bg, t.a, t.b].forEach((k) => { const s = dv(); s.style.cssText = 'width:18px;height:18px;border-radius:50%;border:1px solid var(--line);background:' + (COLRE.test(k) ? k : '#888'); sw.appendChild(s); }); tb.appendChild(sw);
  const bt = dv('tbtn'); buttons.forEach((b) => bt.appendChild(b)); tb.appendChild(bt); c.appendChild(tb); return c;
}
const gradCss = (t) => 'background:linear-gradient(135deg,' + (COLRE.test(t.bg) ? t.bg : '#000') + ' 50%,' + (COLRE.test(t.a) ? t.a : '#888') + ' 50%)';
let catTabNow = 'cat';
function catTab(t) {
  catTabNow = t; document.querySelectorAll('#cattabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
  const box = $('catpane'); box.innerHTML = ''; ({ cat: paneCat, mine: paneMine, new: paneNew })[t](box);
}
document.querySelectorAll('#cattabs button').forEach((b) => b.addEventListener('click', () => catTab(b.dataset.t)));
$('themecat').addEventListener('click', () => { openOv('catalog'); catTab('cat'); });

async function paneCat(box) {
  const row = dv('row'), inp = document.createElement('input'); inp.type = 'text'; inp.value = conf.catalog || ''; inp.placeholder = 'Адрес каталога: https://… (сервер) или ссылка на index.json';
  const go = mk('button', 'Подключить', () => { conf.catalog = inp.value.trim(); saveConf(); catTab('cat'); }, 'p'); row.append(inp, go); row.style.alignItems = 'center'; inp.style.flex = '3';
  const S = (window.PENEN_CONFIG && window.PENEN_CONFIG.catalogServers) || [];
  if (S.length) {
    if (!conf.catalog) { conf.catalog = S[0].url; saveConf(); inp.value = conf.catalog; }
    const sel = document.createElement('select'); S.forEach((s) => { const o = document.createElement('option'); o.value = s.url; o.textContent = s.name; sel.appendChild(o); });
    const oc = document.createElement('option'); oc.value = ''; oc.textContent = 'Свой адрес…'; sel.appendChild(oc);
    sel.value = S.some((s) => s.url === conf.catalog) ? conf.catalog : ''; inp.style.display = sel.value ? 'none' : '';
    sel.addEventListener('change', () => { if (sel.value) { conf.catalog = sel.value; saveConf(); catTab('cat'); } else inp.style.display = ''; });
    box.appendChild(dv('sub', 'Сервер каталога')); box.appendChild(sel);
  }
  box.appendChild(row);
  if (!catUrl()) { box.appendChild(dv('sub', 'Каталог — это общий сервер тем (папка server в проекте) или файл index.json на GitHub. Вставь адрес, и ты увидишь все темы, сможешь скачать их и опубликовать свои. Без адреса работают «Мои темы» и обмен файлами.')); return; }
  const st = dv('sub', 'Загружаю каталог…'); box.appendChild(st);
  let list; try { list = await catList(); } catch (e) { st.textContent = 'Не удалось открыть каталог: ' + e.message; return; }
  st.textContent = list.length ? 'Тем в каталоге: ' + list.length : 'В каталоге пока нет тем — опубликуй первую во вкладке «Создать».';
  const grid = dv('tgrid');
  list.forEach((it) => {
    let t; try { t = cleanPack(Object.assign({}, it, { photos: [] }), 'c' + it.id); } catch { return; }
    t.downloads = it.downloads;
    const thumb = it.thumb ? "background:#222 url('" + abs(it.thumb).replace(/'/g, '%27') + "') center/cover" : gradCss(t);
    const get = mk('button', '⬇ Скачать', async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = '…'; try { await catInstall(it); b.textContent = '✓ Установлена'; toast('Тема «' + t.name + '» установлена и применена'); } catch (er) { b.disabled = false; b.textContent = '⬇ Скачать'; toast(er.message); } }, 'p');
    const rep = mk('button', '⚑', async () => { if (catIsIndex()) return; if (!(await askConfirm('Пожаловаться на эту тему?'))) return; await H.request({ url: catUrl() + '/api/themes/' + encodeURIComponent(it.id) + '/report', key: '', method: 'POST', body: {} }); toast('Жалоба отправлена'); });
    grid.appendChild(cardEl(t, thumb, catIsIndex() ? [get] : [get, rep]));
  });
  box.appendChild(grid);
}
function paneMine(box) {
  const row = dv('row'); row.append(mk('button', 'Импорт из файла', () => $('themefile').click()), mk('button', '＋ Создать новую', () => catTab('new'), 'p')); box.appendChild(row);
  const arr = Object.values(userThemes); if (!arr.length) { box.appendChild(dv('sub', 'Пока нет своих тем. Скачай из каталога, импортируй файл или создай свою.')); return; }
  const grid = dv('tgrid');
  arr.forEach((t) => {
    const b1 = mk('button', conf.theme === t.id ? '✓ Применена' : 'Применить', () => { applyTheme(t.id); saveConf(); catTab('mine'); }, 'p');
    const b2 = mk('button', 'В файл', () => exportTheme(t));
    const b3 = mk('button', 'Опубликовать', async (e) => { const b = e.currentTarget; if (!catUrl() || catIsIndex()) { toast('Сначала подключи сервер каталога во вкладке «Каталог»'); return; } if (!(await askConfirm('Опубликовать «' + t.name + '» в общий каталог? Её фото увидят все.'))) return; b.disabled = true; try { const r = await catPublish(t); toast(r.status === 'approved' ? 'Опубликовано!' : 'Отправлено на проверку — появится после модерации'); } catch (er) { toast(er.message); } b.disabled = false; });
    const b4 = mk('button', '🗑', async () => { if (await askConfirm('Удалить тему «' + t.name + '»?')) { await delUserTheme(t.id); catTab('mine'); } });
    grid.appendChild(cardEl(t, t.photos[0] ? "background:#222 url('" + t.photos[0] + "') center/cover" : gradCss(t), [b1, b2, b3, b4]));
  });
  box.appendChild(grid);
}
$('themefile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { if (f.size > 1.5e6) throw new Error('Файл слишком большой'); const t = cleanPack(JSON.parse(await f.text())); await saveUserTheme(t); applyTheme(t.id); saveConf(); toast('Тема «' + t.name + '» импортирована'); catTab('mine'); } catch (er) { toast('Не удалось импортировать: ' + er.message); }
});
let draftPhotos = [];
function paneNew(box) {
  const cs = getComputedStyle(document.documentElement), g = (n, d) => { const v = cs.getPropertyValue(n).trim(); return COLRE.test(v) ? v : d; };
  const f = { bg: g('--bg', '#000000'), a: g('--a', '#7c5cff'), b: g('--b', '#3ea6ff') };
  const fld = (label, el) => { const w = document.createElement('div'); const l = document.createElement('label'); l.textContent = label; w.append(l, el); return w; };
  const name = document.createElement('input'); name.type = 'text'; name.maxLength = 40; name.placeholder = 'Название темы';
  const author = document.createElement('input'); author.type = 'text'; author.maxLength = 30; author.placeholder = 'Твой ник (необязательно)'; author.value = conf.author || '';
  const desc = document.createElement('textarea'); desc.rows = 2; desc.maxLength = 200; desc.placeholder = 'Короткое описание';
  const col = (k, t) => { const i = document.createElement('input'); i.type = 'color'; i.value = f[k]; i.addEventListener('input', () => { f[k] = i.value; if (live.checked) preview(); }); const l = document.createElement('label'); l.append(i, document.createTextNode(t)); return l; };
  const colors = dv('colrow'); colors.append(col('bg', 'Фон'), col('a', 'Акцент 1'), col('b', 'Акцент 2'));
  const live = document.createElement('input'); live.type = 'checkbox'; const liveL = document.createElement('label'); liveL.className = 'chk'; liveL.append(live, (() => { const s = document.createElement('span'); s.textContent = 'Показывать изменения сразу на всём приложении'; return s; })());
  const mkT = () => ({ id: 'u_draft', name: name.value.trim() || 'Без названия', author: author.value.trim(), desc: desc.value.trim(), bg: f.bg, a: f.a, b: f.b, light: lum(f.bg) > 0.6, wall: wall.checked, dim: +dim.value / 100, photos: draftPhotos });
  const preview = () => { const t = mkT(); const root = document.documentElement; VARS.forEach((v) => root.style.removeProperty(v)); root.dataset.theme = 'custom'; const v = genVars(t); Object.keys(v).forEach((k) => root.style.setProperty(k, v[k])); applyWall(t.wall ? t : null); };
  live.addEventListener('change', () => { if (live.checked) preview(); else applyTheme(conf.theme); });
  const ph = dv('pths'), renderPh = () => { ph.innerHTML = ''; draftPhotos.forEach((u, i) => { const w = dv('th'); const im = document.createElement('img'); im.src = u; w.appendChild(im); w.appendChild(mk('button', '✕', () => { draftPhotos.splice(i, 1); renderPh(); })); ph.appendChild(w); }); };
  const add = mk('button', '＋ Добавить фото (до 3)', () => { if (draftPhotos.length >= 3) { toast('Не больше 3 фото'); return; } $('themephoto').click(); });
  $('themephoto').onchange = async (e) => {
    const fl = Array.from(e.target.files); e.target.value = '';
    for (const file of fl) { if (draftPhotos.length >= 3) break; let u = null; for (const [mx, q] of [[900, 0.8], [800, 0.65], [640, 0.5]]) { u = await shrink(URL.createObjectURL(file), mx, q); if (u && u.length < 340000) break; } if (u && u.length < 340000) draftPhotos.push(u); else toast('Фото слишком тяжёлое'); }
    renderPh(); if (live.checked) preview();
  };
  const wall = document.createElement('input'); wall.type = 'checkbox'; const wallL = document.createElement('label'); wallL.className = 'chk'; wallL.append(wall, (() => { const s = document.createElement('span'); s.textContent = 'Первое фото — фон чата'; return s; })());
  const dim = document.createElement('input'); dim.type = 'range'; dim.min = 0; dim.max = 90; dim.value = 55; dim.addEventListener('input', () => { setPct(dim); if (live.checked) preview(); }); wall.addEventListener('change', () => { if (live.checked) preview(); });
  box.append(fld('Название', name), fld('Автор', author), fld('Описание', desc), fld('Цвета', colors), liveL, fld('Фото для каталога (видны всем)', (() => { const w = dv(); w.append(ph, add); w.style.cssText = 'display:flex;flex-direction:column;gap:8px'; return w; })()), wallL, fld('Затемнение фона-фото', dim));
  setPct(dim); renderPh();
  const save = async (publish) => {
    try {
      const t = cleanPack(Object.assign(mkT(), { id: uid() })); conf.author = author.value.trim(); await saveUserTheme(t); applyTheme(t.id); saveConf(); draftPhotos = [];
      if (publish) { if (!catUrl() || catIsIndex()) { toast('Тема сохранена. Чтобы опубликовать, подключи сервер каталога'); } else { const r = await catPublish(t); toast(r.status === 'approved' ? 'Тема сохранена и опубликована!' : 'Тема сохранена и отправлена на проверку'); } } else toast('Тема сохранена');
      catTab('mine');
    } catch (e) { toast(e.message); }
  };
  const row = dv('row'); row.append(mk('button', 'Сохранить', () => save(false)), mk('button', 'Сохранить и опубликовать', () => save(true), 'p')); box.appendChild(row);
  box.appendChild(dv('sub', 'Публикуя тему, ты разрешаешь всем видеть и скачивать её вместе с фото. Не добавляй чужие фото и личные данные.'));
}

// ---------- запуск ----------
async function init() {
  try { await DB.open(); } catch (e) { toast('История чатов недоступна: ' + e); }
  try { if (legacyKey) { await H.setKey(legacyKey); saveConf(); } hasKey = !!(await H.hasKey()); } catch {}
  try { if (H.setProvider) await H.setProvider(baseUrl()); } catch {}
  if (conf.perf == null) { conf.perf = (AND || H.lite) ? 'eco' : 'balanced'; LS.set('conf', conf); }
  if (H.lite) document.body.classList.add('lite'); applyEco();
  if (!conf.lang) { conf.lang = 'en'; if (conf.sys === DEF_SYS.ru) conf.sys = DEF_SYS.en; if (conf.shotp === DEF_SHOT.ru) conf.shotp = DEF_SHOT.en; LS.set('conf', conf); }
  window.i18n.set(conf.lang); try { if (H.setLang) H.setLang(conf.lang); } catch {}
  await loadUserThemes(); applyTheme(conf.theme || 'black'); fillSettings(); $('autob').classList.toggle('on', !!conf.auto); $('fson').checked = conf.fsOn !== false;
  if (DSK) { try { H.hideMode(conf.hm); H.opacity((conf.op || 100) / 100); H.ontop(conf.top !== false); if (conf.mode === 'mini') H.mode('mini'); } catch {} }
  if (H.fsEnable) H.fsEnable(conf.fsOn !== false);
  loadMods(); renderFiles(); await refreshList(); newChat(); syncHost();
}
init();
})();
