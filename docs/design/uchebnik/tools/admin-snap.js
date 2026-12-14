// Вставляется через javascript_tool в окне браузера приложения на http://localhost:5173/admin, где владелец сам вошёл.
// Последняя строка задаёт режим: await __snap('before') — запомнить; await __snap('after') — сравнить с «before».
// Хранит снимок в IndexedDB этой вкладки (localStorage мал). Vite меняет CSS без перезагрузки — вход не теряется.
window.__snap = async (mode) => {
  const props = [...getComputedStyle(document.documentElement)].filter(n => !n.startsWith('--')).sort();
  const keyOf = el => {
    const parts = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      let i = 1; for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) i++;
      parts.unshift(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ':' + i);
    }
    return parts.join('>');
  };
  await document.fonts.ready;
  const rows = {};
  for (const el of document.querySelectorAll('body, body *')) {
    const k = keyOf(el) + (el.classList.length ? '.' + [...el.classList].join('.') : '');
    rows[k] = props.map(n => getComputedStyle(el).getPropertyValue(n));
    for (const pe of ['::before', '::after']) {
      const cs = getComputedStyle(el, pe);
      if (cs.content !== 'none' && cs.content !== 'normal') rows[k + pe] = props.map(n => cs.getPropertyValue(n));
    }
  }
  const db = await new Promise((ok, no) => { const r = indexedDB.open('stage8-snap', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = (m, f) => new Promise((ok, no) => { const t = db.transaction('s', m); const r = f(t.objectStore('s')); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); });
  if (mode === 'before') { await tx('readwrite', s => s.put({ props, rows, at: Date.now() }, 'before')); return { saved: Object.keys(rows).length }; }
  const a = await tx('readonly', s => s.get('before'));
  if (!a) return 'нет снимка before';
  const out = { elements: Object.keys(rows).length, missing: [], added: [], diff: {} };
  for (const k in a.rows) {
    if (!rows[k]) { out.missing.push(k); continue; }
    a.props.forEach((p, i) => { const j = props.indexOf(p); if (j >= 0 && a.rows[k][i] !== rows[k][j]) (out.diff[p] ||= []).push(`${k}: ${a.rows[k][i]} → ${rows[k][j]}`); });
  }
  for (const k in rows) if (!a.rows[k]) out.added.push(k);
  out.missing = out.missing.slice(0, 20); out.added = out.added.slice(0, 20);
  for (const p in out.diff) out.diff[p] = [out.diff[p].length, ...out.diff[p].slice(0, 3)];
  return out;
};
