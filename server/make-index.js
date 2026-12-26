#!/usr/bin/env node
/*
 * Собирает СТАТИЧЕСКИЙ каталог тем для GitHub (без сервера).
 *   node server/make-index.js catalog
 * В папке catalog/themes/ лежат файлы *.penentheme.json (их присылают люди через Pull Request).
 * Скрипт создаёт catalog/index.json и catalog/thumbs/*.jpg.
 * В приложении укажи адрес:  https://raw.githubusercontent.com/<пользователь>/<репозиторий>/main/catalog/index.json
 */
const fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || 'catalog'), tdir = path.join(root, 'themes'), thumbs = path.join(root, 'thumbs');
const COLRE = /^#[0-9a-fA-F]{6}$/, IMGRE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
fs.mkdirSync(thumbs, { recursive: true });
const out = [];
for (const f of fs.readdirSync(tdir).filter((x) => x.endsWith('.json')).sort()) {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(tdir, f), 'utf8')), id = f.replace(/\.penentheme\.json$|\.json$/, '').replace(/[^\w-]/g, '').slice(0, 40);
    if (!p.name || !['bg', 'a', 'b'].every((k) => COLRE.test(p[k]))) throw new Error('нет названия или неверные цвета');
    const photos = (p.photos || []).filter((u) => typeof u === 'string' && u.length < 360000 && IMGRE.test(u)).slice(0, 3);
    let thumb; if (photos[0]) { const m = /^data:image\/(\w+);base64,(.*)$/.exec(photos[0]); thumb = 'thumbs/' + id + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]); fs.writeFileSync(path.join(root, thumb), Buffer.from(m[2], 'base64')); }
    out.push({ id, name: String(p.name).slice(0, 40), author: String(p.author || '').slice(0, 30), desc: String(p.desc || '').slice(0, 200), bg: p.bg, a: p.a, b: p.b, wall: !!p.wall, dim: p.dim, thumb, pack: 'themes/' + f });
  } catch (e) { console.error('Пропущен', f, '—', e.message); }
}
fs.writeFileSync(path.join(root, 'index.json'), JSON.stringify({ themes: out }, null, 2));
console.log('Тем в каталоге:', out.length);
