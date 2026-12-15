// node docs/design/uchebnik/tools/styles.mjs <origin> <outdir> <net.json> <record|replay> [виды через запятую]
// Снимок вычисленных стилей каждого элемента (и ::before/::after с content) по страницам × ширинам × темам
// (PLAN-8, «Как доказываем», п. 3). Ответы базы и /api записываются в net.json (record) и потом отдаются
// из него же (replay) — чтобы до и после страницы строились на одних данных. Math.random — с затравкой.
// Сравнение — docs/design/uchebnik/tools/styles-diff.mjs <before> <after>.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const [O, OUT, NET, MODE = 'replay', ONLY] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const CH = '/topic/skola2030-g9-1-ka-define-un-raksturo-lidzigus-trijsturus';
const TASK = '/task/210-talesa-teorema-malu-dalisana-ar-paralelu-taisni';
const CW = '/control-work/skola2030-g9-1-ka-define-un-raksturo-lidzigus-trijsturus';
const ROUTES = [['home', '/ru/'], ['home-lv', '/'], ['chapter', '/ru' + CH], ['task', '/ru' + TASK], ['search', '/ru/search?q=trijst'],
  ['set', '/ru/set'], ['tasks', '/ru/tasks'], ['tags', '/ru/tags'], ['cws', '/ru/control-works'], ['cw', '/ru' + CW], ['progress', '/ru/progress'],
  ['about', '/ru/about'], ['privacy', '/ru/privacy'], ['404', '/ru/nope-xyz'], ['grade1', '/grade/1'],
  ['trainer', '/trainer'], ['duel', '/duel'], ['exams', '/exams'], ['mock', '/mock-exams'], ['plotter', '/plotter'],
  ['print', '/ru' + CH], ['admin', '/admin']];
const routes = ONLY ? ROUTES.filter(([n]) => ONLY.split(',').includes(n)) : ROUTES;
const net = MODE === 'record' ? {} : JSON.parse(fs.readFileSync(NET, 'utf8'));
const isData = u => /\.supabase\.co\/(rest|auth|functions)\//.test(u) || /^https?:\/\/[^/]+\/api\//.test(u);
// Порт localhost в ключ не входит: «до» и «после» снимаются на разных стендах (5182/5183), а /api — тот же.
const keyOf = req => req.method() + ' ' + req.url().replace(/^(https?:\/\/localhost):\d+/, '$1') + (req.postData() ? ' #' + crypto.createHash('sha1').update(req.postData()).digest('hex').slice(0, 12) : '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const misses = new Set();

for (const theme of ['light', 'dark']) for (const [w, h] of [[1440, 900], [390, 844]]) for (const [name, route] of routes) {
  const id = `${name}@${w}-${theme}`;
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage();
  await p.setBypassServiceWorker(true);
  const mob = w < 768;
  await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
  await p.setRequestInterception(true);
  p.on('request', req => {
    const u = req.url();
    if (!isData(u)) return req.continue();
    const k = keyOf(req);
    if (MODE === 'record') return req.continue();
    if (req.method() === 'OPTIONS') return req.respond({ status: 204, headers: { 'access-control-allow-origin': req.headers().origin || '*',
      'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', 'access-control-allow-headers': '*', 'access-control-max-age': '600' } });
    const hit = net[k];
    if (!hit) { misses.add(k); return req.respond({ status: 503, contentType: 'application/json', body: '{"replay":"miss"}' }); }
    // Записано на другом порту: разрешение CORS — для origin этого запроса.
    const headers = { ...hit.headers };
    if (headers['access-control-allow-origin'] && headers['access-control-allow-origin'] !== '*') headers['access-control-allow-origin'] = req.headers().origin || '*';
    req.respond({ status: hit.status, headers, body: Buffer.from(hit.body, 'base64') });
  });
  if (MODE === 'record') p.on('response', async res => {
    const req = res.request(); if (!isData(req.url()) || req.method() === 'OPTIONS') return;
    try {
      const body = await res.buffer();
      const hdr = {}; for (const [k, v] of Object.entries(res.headers())) if (/^(content-type|content-range|access-control-|cache-control)/i.test(k)) hdr[k] = v;
      net[keyOf(req)] = { status: res.status(), headers: hdr, body: body.toString('base64') };
    } catch {}
  });
  await p.goto(O + '/favicon.svg');
  await p.evaluate(t => {
    localStorage.setItem('math-tasks:grade', '9'); localStorage.setItem('math-tasks:start-seen', '1');
    localStorage.setItem('math-tasks:theme', t);
  }, theme);
  await p.evaluateOnNewDocument(() => {
    let s = 20261214; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  });
  if (process.env.INJECT_CSS) await p.evaluateOnNewDocument(css => document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st); }), process.env.INJECT_CSS); // только для обратной проверки
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(O + route, { waitUntil: 'networkidle0', timeout: 60000 }).catch(e => errs.push('goto ' + e.message));
  await sleep(1500);
  if (name === 'print') {
    await p.evaluate(() => { window.print = () => {}; });
    await p.click('#print-toggle-btn').catch(e => errs.push('click ' + e.message)); await sleep(600);
    await p.click('#print-submit').catch(e => errs.push('click ' + e.message)); await sleep(1500);
  }
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => document.getAnimations().forEach(a => { try { a.finish(); } catch {} }));
  await sleep(300);
  const snap = await p.evaluate(() => {
    const props = [...getComputedStyle(document.documentElement)].filter(n => !n.startsWith('--')).sort();
    // Ключ элемента: путь от ближайшего предка с id; шаг — тег, id, классы и номер среди соседей
    // с той же подписью. Удаление скрытого соседа с другой подписью не перенумеровывает остальных.
    const sig = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.classList.length ? '.' + [...e.classList].sort().join('.') : '');
    const keyOf = el => {
      const parts = [];
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        const s = sig(e);
        if (e.id) { parts.unshift(s); break; }
        let i = 1; for (let x = e.previousElementSibling; x; x = x.previousElementSibling) if (sig(x) === s) i++;
        parts.unshift(s + ':' + i);
      }
      return parts.join('>');
    };
    const rows = [];
    // Третье поле — виден ли элемент (есть ли у него рамки): удалённое скрытое не страшно, удалённое видимое — да.
    const put = (k, cs, vis) => rows.push([k, props.map(n => cs.getPropertyValue(n)), vis ? 1 : 0]);
    for (const el of document.querySelectorAll('*')) {
      if (el.closest('head') && el.tagName !== 'HEAD') continue;
      const k = keyOf(el);
      const vis = el.getClientRects().length > 0;
      put(k, getComputedStyle(el), vis);
      for (const pe of ['::before', '::after', '::marker', '::placeholder']) {
        const cs = getComputedStyle(el, pe);
        if (pe === '::marker' ? el.tagName === 'LI' : pe === '::placeholder' ? /^(INPUT|TEXTAREA)$/.test(el.tagName) : cs.content !== 'none' && cs.content !== 'normal') put(k + pe, cs, vis);
      }
    }
    window.__snapRows = rows;
    return { props, n: rows.length, cls: document.documentElement.className };
  });
  snap.rows = [];
  for (let i = 0; i < snap.n; i += 500) snap.rows.push(...await p.evaluate(i => window.__snapRows.slice(i, i + 500), i));
  delete snap.n;
  fs.writeFileSync(path.join(OUT, id + '.json.gz'), zlib.gzipSync(JSON.stringify({ ...snap, errs })));
  console.log(id, snap.rows.length, 'элементов', errs.length ? 'ERR ' + errs.join('; ').slice(0, 200) : '');
  await ctx.close();
}
if (MODE === 'record') fs.writeFileSync(NET, JSON.stringify(net));
if (misses.size) console.log('replay: нет в записи', misses.size, [...misses].slice(0, 8));
await b.close();
