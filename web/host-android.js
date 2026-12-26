(function () {
  var N = window.Native; if (!N || window.host) return;
  var waiting = {}, streams = {}, shotCb = null, textCb = null;
  window.__cb = function (id, r) { var f = waiting[id]; if (f) { delete waiting[id]; f(r); } };
  window.__sev = function (id, type, data) {
    var f = streams[id]; if (!f) return;
    if (type === 'done') { delete streams[id]; f({ type: 'done', status: data.status, error: data.error }); } else f({ type: 'chunk', data: data });
  };
  window.__shared = function (d) { if (shotCb) shotCb(d); };
  window.__sharedText = function (t) { if (textCb) textCb(t); };
  function call(fn) { return new Promise(function (res) { var id = 'r' + Date.now() + Math.random().toString(36).slice(2); waiting[id] = res; try { fn(id); } catch (e) { delete waiting[id]; res({ status: 0, text: String(e) }); } }); }
  function fsx(op, a) { return new Promise(function (res) { try { res(JSON.parse(N.fs(op, JSON.stringify(a || {})))); } catch (e) { res({ ok: false, error: String(e) }); } }); }
  window.host = {
    kind: 'android',
    stream: function (id, o, cb) { streams[id] = cb; N.stream(id, o.url, o.key, JSON.stringify(o.body)); },
    cancel: function (id) { N.cancel(id); },
    request: function (o) { return call(function (id) { if (o.method === 'POST') N.post(id, o.url, o.key, JSON.stringify(o.body || {})); else N.get(id, o.url, o.key); }); },
    download: function (o) { return call(function (id) { N.download(id, o.url, o.key || '', o.ext || 'bin'); }).then(function (r) { return r.status === 200 ? { ok: true, path: r.text } : { ok: false, error: r.text }; }); },
    saveAs: function (o) { return call(function (id) { N.saveAs(id, o.name, o.mime || 'application/octet-stream', o.b64 || '', o.path || ''); }).then(function (r) { return { ok: r.status === 200 }; }); },
    pdf: function (o) { N.printPdf(o.html, o.name || 'document.pdf'); return Promise.resolve({ ok: true, printed: true }); },
    preview: function (html, title) { N.preview(html, title || ''); },
    copy: function (t) { N.copy(t); },
    fs: { list: function (p) { return fsx('list', { p: p }); }, read: function (p) { return fsx('read', { p: p }); }, readDataUrl: function (p) { return fsx('dataurl', { p: p }); }, write: function (p, c, b) { return fsx('write', { p: p, content: c, base64: b }); }, mkdir: function (p) { return fsx('mkdir', { p: p }); }, remove: function (p) { return fsx('remove', { p: p }); } },
    setKey: function (k) { return new Promise(function (res, rej) { var r = N.setKey(k); if (r === 'ok') res(true); else rej(new Error(r)); }); },
    hasKey: function () { return Promise.resolve(!!N.hasKey()); },
    clearKey: function () { N.clearKey(); return Promise.resolve(true); },
    setProvider: function (u) { N.setProvider(u); return Promise.resolve(true); },
    camera: function (kind) { return call(function (id) { N.media(id, kind); }).then(function (r) { if (r.status !== 200) return { ok: false }; try { return { ok: true, images: kind === 'photo' ? [r.text] : JSON.parse(r.text) }; } catch (e) { return { ok: false }; } }); },
    shot: function () { N.shotInApp(); },
    onShot: function (cb) { shotCb = cb; }, onText: function (cb) { textCb = cb; },
    syncConf: function (o) { N.setConf(JSON.stringify(o)); },
    bars: function (hex, light) { N.bars(hex, light); },
    floatOn: function () { return N.floatOn(); }, startFloat: function () { N.startFloat(); }, stopFloat: function () { N.stopFloat(); }
  };
  window.api = window.api || {}; window.api.fs = window.host.fs;
})();
