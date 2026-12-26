#!/usr/bin/env node
/*
 * penenAPI — сервер каталога тем. Без зависимостей, Node 18+.
 *
 * Запуск:  ADMIN_TOKEN=длинный-секрет node catalog-server.js
 * Переменные окружения:
 *   PORT          порт (по умолчанию 8787)
 *   DATA_DIR      где хранить темы (по умолчанию ./data)
 *   ADMIN_TOKEN   секрет для модерации (страница /admin). БЕЗ него новые темы не публикуются.
 *   AUTO_APPROVE  1 = публиковать сразу без проверки (не рекомендуется для открытого каталога)
 *   TRUST_PROXY   1 = брать IP из X-Forwarded-For (если сервер стоит за nginx/Cloudflare)
 *
 * Тема — это цвета + до 3 фото (data-URL). Чужой код и CSS не принимаются.
 */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = +process.env.PORT || 8787, DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const ADMIN = process.env.ADMIN_TOKEN || '', AUTO = process.env.AUTO_APPROVE === '1', PROXY = process.env.TRUST_PROXY === '1';
const DIR = path.join(DATA, 'themes'); fs.mkdirSync(DIR, { recursive: true });
const COLRE = /^#[0-9a-fA-F]{6}$/, IMGRE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/, IDRE = /^[a-f0-9]{10}$/;
const MAX_BODY = 1_000_000, MAX_PHOTO = 340_000;

const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
function clean(p) {
  if (!p || typeof p !== 'object') throw new Error('Неверный формат');
  const t = { name: String(p.name || '').trim().slice(0, 40), author: String(p.author || '').trim().slice(0, 30), desc: String(p.desc || '').trim().slice(0, 200), bg: p.bg, a: p.a, b: p.b, wall: !!p.wall, dim: Math.max(0, Math.min(0.9, +p.dim || 0.55)), photos: [] };
  if (!t.name) throw new Error('Нужно название');
  for (const k of ['bg', 'a', 'b']) if (!COLRE.test(t[k])) throw new Error('Неверный цвет: ' + k);
  t.light = lum(t.bg) > 0.6;
  for (const u of (Array.isArray(p.photos) ? p.photos : []).slice(0, 3)) if (typeof u === 'string' && u.length < MAX_PHOTO && IMGRE.test(u)) t.photos.push(u);
  return t;
}
const file = (id) => path.join(DIR, id + '.json');
const load = (id) => { if (!IDRE.test(id)) return null; try { return JSON.parse(fs.readFileSync(file(id), 'utf8')); } catch { return null; } };
const save = (t) => fs.writeFileSync(file(t.id), JSON.stringify(t));
const all = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => load(f.slice(0, -5))).filter(Boolean);
const brief = (t) => ({ id: t.id, name: t.name, author: t.author, desc: t.desc, bg: t.bg, a: t.a, b: t.b, light: t.light, wall: t.wall, dim: t.dim, downloads: t.downloads || 0, created: t.created, thumb: '/api/themes/' + t.id + '/thumb', pack: '/api/themes/' + t.id });
const hits = new Map();
function limited(key, max, ms) { const now = Date.now(), a = (hits.get(key) || []).filter((x) => now - x < ms); if (a.length >= max) { hits.set(key, a); return true; } a.push(now); hits.set(key, a); return false; }
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) { const f = a.filter((x) => now - x < 3600_000); f.length ? hits.set(k, f) : hits.delete(k); } }, 600_000).unref();

function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(code, Object.assign({ 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }, extra));
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
const json = (res, code, o) => send(res, code, o);
function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0, over = false; const chunks = [];
    req.setTimeout(20000, () => req.destroy());
    req.on('data', (c) => {
      n += c.length;
      if (n > 20_000_000) { req.destroy(); return; }          // совсем огромное — обрываем
      if (n > MAX_BODY) { over = true; chunks.length = 0; return; } // просто отбрасываем и ответим 413
      if (!over) chunks.push(c);
    });
    req.on('end', () => { if (over) return reject(Object.assign(new Error('Слишком большой запрос'), { code: 413 })); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('Некорректный JSON')); } });
    req.on('error', reject);
  });
}
const isAdmin = (req) => { if (!ADMIN) return false; const h = String(req.headers.authorization || ''); const a = Buffer.from(h.replace(/^Bearer\s+/i, '')), b = Buffer.from(ADMIN); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const ADMIN_PAGE = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Модерация</title>
<style>body{font:15px system-ui;background:#111;color:#eee;max-width:900px;margin:20px auto;padding:0 12px}.c{border:1px solid #333;border-radius:12px;padding:12px;margin:12px 0}img{max-height:160px;border-radius:8px;margin:4px}button{padding:6px 12px;margin:4px;border-radius:8px;border:1px solid #444;background:#222;color:#eee;cursor:pointer}.sw{display:inline-block;width:20px;height:20px;border-radius:50%;margin-right:4px;border:1px solid #555}</style>
<h2>Темы на проверке</h2><div id=l></div>
<script>
let T=sessionStorage.t||prompt('Токен администратора');sessionStorage.t=T;
const H=()=>({Authorization:'Bearer '+T});
async function load(){const r=await fetch('/api/admin/themes',{headers:H()});if(!r.ok){l.textContent='Нет доступа';sessionStorage.removeItem('t');return}
const a=await r.json();l.innerHTML=a.length?'':'Пусто';a.forEach(t=>{const d=document.createElement('div');d.className='c';
d.innerHTML='<b></b> <i></i> ['+t.status+']<p></p>';d.querySelector('b').textContent=t.name;d.querySelector('i').textContent=t.author||'';d.querySelector('p').textContent=t.desc||'';
[t.bg,t.a,t.b].forEach(c=>{const s=document.createElement('span');s.className='sw';s.style.background=c;d.appendChild(s)});
d.appendChild(document.createElement('br'));(t.photos||[]).forEach(u=>{const i=document.createElement('img');i.src=u;d.appendChild(i)});d.appendChild(document.createElement('br'));
[['approve','Опубликовать'],['reject','Скрыть'],['delete','Удалить']].forEach(([a,n])=>{const b=document.createElement('button');b.textContent=n;b.onclick=async()=>{await fetch('/api/admin/themes/'+t.id+'/'+a,{method:'POST',headers:H()});load()};d.appendChild(b)});l.appendChild(d)})}
load();
</script>`;

http.createServer(async (req, res) => {
  const ip = (PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
  const url = new URL(req.url, 'http://x'), p = url.pathname.replace(/\/+$/, '') || '/', m = req.method;
  try {
    if (m === 'OPTIONS') return send(res, 204, '');
    if (p === '/' && m === 'GET') return send(res, 200, 'penenAPI theme catalog\nGET /api/themes\n', 'text/plain; charset=utf-8');
    if (p === '/admin' && m === 'GET') return send(res, 200, ADMIN_PAGE, 'text/html; charset=utf-8', { 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'" });
    if (p === '/api/themes' && m === 'GET') return json(res, 200, { themes: all().filter((t) => t.status === 'approved').sort((a, b) => b.created - a.created).slice(0, 200).map(brief) });
    if (p === '/api/themes' && m === 'POST') {
      if (limited('post:' + ip, 5, 3600_000)) return json(res, 429, { error: 'Слишком много публикаций, попробуй позже' });
      let t; try { t = clean(await readBody(req)); } catch (e) { return json(res, e.code === 413 ? 413 : 400, { error: e.message }); }
      t.id = crypto.randomBytes(5).toString('hex'); t.created = Date.now(); t.downloads = 0; t.reports = 0; t.status = AUTO ? 'approved' : 'pending';
      save(t); return json(res, 201, { id: t.id, status: t.status });
    }
    let mm;
    if ((mm = p.match(/^\/api\/themes\/([a-f0-9]{10})$/)) && m === 'GET') {
      const t = load(mm[1]); if (!t || t.status !== 'approved') return json(res, 404, { error: 'Не найдено' });
      t.downloads = (t.downloads || 0) + 1; save(t);
      return json(res, 200, { v: 1, name: t.name, author: t.author, desc: t.desc, bg: t.bg, a: t.a, b: t.b, wall: t.wall, dim: t.dim, photos: t.photos });
    }
    if ((mm = p.match(/^\/api\/themes\/([a-f0-9]{10})\/thumb$/)) && m === 'GET') {
      const t = load(mm[1]); if (!t || t.status !== 'approved' || !t.photos[0]) return send(res, 404, 'no');
      const x = /^data:(image\/[a-z]+);base64,(.*)$/.exec(t.photos[0]); return send(res, 200, Buffer.from(x[2], 'base64'), x[1], { 'Cache-Control': 'public, max-age=3600' });
    }
    if ((mm = p.match(/^\/api\/themes\/([a-f0-9]{10})\/report$/)) && m === 'POST') {
      if (limited('rep:' + ip, 20, 3600_000)) return json(res, 429, { error: 'Слишком много жалоб' });
      const t = load(mm[1]); if (!t) return json(res, 404, { error: 'Не найдено' });
      t.reports = (t.reports || 0) + 1; if (t.reports >= 3 && t.status === 'approved') t.status = 'hidden'; save(t); return json(res, 200, { ok: true });
    }
    if (p === '/api/admin/themes' && m === 'GET') { if (!isAdmin(req)) return json(res, 401, { error: 'Нет доступа' }); return json(res, 200, all().filter((t) => t.status !== 'approved').sort((a, b) => b.created - a.created)); }
    if ((mm = p.match(/^\/api\/admin\/themes\/([a-f0-9]{10})\/(approve|reject|delete)$/)) && m === 'POST') {
      if (!isAdmin(req)) return json(res, 401, { error: 'Нет доступа' });
      const t = load(mm[1]); if (!t) return json(res, 404, { error: 'Не найдено' });
      if (mm[2] === 'delete') fs.unlinkSync(file(t.id)); else { t.status = mm[2] === 'approve' ? 'approved' : 'hidden'; if (mm[2] === 'approve') t.reports = 0; save(t); }
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'Не найдено' });
  } catch (e) { console.error(e); return json(res, 500, { error: 'Ошибка сервера' }); }
}).listen(PORT, () => console.log('Каталог тем: http://localhost:' + PORT + (ADMIN ? '  (модерация: /admin)' : '  (ADMIN_TOKEN не задан — новые темы НЕ публикуются, пока не включишь AUTO_APPROVE=1 или токен)')));
