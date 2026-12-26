(function () {
  var A = window.api; if (!A || !A.stream || window.host) return;
  var handlers = {};
  A.onStream(function (e) { var h = handlers[e.id]; if (h) h(e); if (e.type === 'done') delete handlers[e.id]; });
  window.host = {
    kind: 'desktop', setLang: function (l) { return A.setLang(l); }, lite: !!A.lite, setLite: function (v) { return A.setLite(v); }, restart: function () { return A.restart(); },
    stream: function (id, o, cb) { handlers[id] = cb; A.stream(id, o); },
    cancel: function (id) { A.cancel(id); },
    request: function (o) { return A.request(o); },
    download: function (o) { return A.download(o); },
    saveAs: function (o) { return A.saveAs(o); },
    pdf: function (o) { return A.pdf(o); },
    copy: function (t) { A.copy(t); },
    fs: A.fs, fsGrants: A.fsGrants, fsGrant: A.fsGrant, fsUngrant: A.fsUngrant, fsOpenWs: A.fsOpenWs, fsEnable: A.fsEnable,
    setKey: function (k) { return A.setKey(k); }, hasKey: function () { return A.hasKey(); }, clearKey: function () { return A.clearKey(); }, setProvider: function (u) { return A.setProvider(u); },
    shot: function () { return A.shot(); },
    onShot: function (cb) { A.onShot(function (d) { cb('data:image/png;base64,' + d.b64); }); },
    onError: A.onError, onOp: A.onOp, onMode: A.onMode, onResetMods: A.onResetMods,
    opacity: A.opacity, mode: A.mode, ontop: A.ontop, hideMode: A.hideMode, win: A.win, resize: A.resize, openFolder: A.openFolder
  };
})();
