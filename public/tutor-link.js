/* Код репетитора: ученик пришёл по ссылке из помощника репетитора (?t=<12 знаков 0-9A-F>).

   Сам параметр сразу убирается из адреса — чтобы ссылка, которой ученик поделится,
   не уносила код. Код включается только кнопкой: под шапкой строка «Учитель
   предлагает показывать ему твои результаты · Включить» (сам по ссылке ничего не
   отправляется — как и профиль, который просит согласия). Пока код включён:
   - под шапкой строка «Результаты видит твой учитель · Отключить»;
   - каждая проверенная задача (app.js → recordSolveEntry) встаёт в очередь и раз
     в минуту уходит на /api/cw/practice (worker/tutor.js);
   - контрольная уходит учителю с этим кодом и без ника (app.js → sendCwResult),
     поэтому подсказка у поля ника говорит об этом.
   «Отключить» стирает код и очередь и снимает код с неотправленных контрольных
   (и в ящике app.js — событием mathtasks:tutor-off): дальше ничего не отправляется.

   Всё — только в этом браузере; имени здесь нет. Политика — /privacy, раздел про код учителя. */
(function () {
  'use strict';

  var CODE_KEY = 'math-tasks:tutor';
  var QUEUE_KEY = 'math-tasks:tutor-queue';
  var CW_OUTBOX_KEY = 'math-tasks:cw-outbox'; // ящик контрольных (app.js)
  var CODE = /^[0-9A-F]{12}$/;
  var QUEUE_MAX = 300;
  var MAX_AGE = 7 * 24 * 3600 * 1000; // старше — база всё равно не примет
  var BATCH = 50;
  var PAUSE = 60 * 1000; // не чаще раза в минуту: на сервере счётчик 20 в минуту на код
  var UNKNOWN_PAUSE = 20 * 60 * 1000; // код ещё не в реестре учителя (до часа) — ждём

  var TEXT = {
    lv: {
      note: 'Rezultātus redz tavs skolotājs', off: 'Atslēgt', ask: 'Pārtraukt sūtīt rezultātus skolotājam šajā pārlūkā?',
      offer: 'Skolotājs aicina rādīt viņam tavus rezultātus', on: 'Ieslēgt'
    },
    ru: {
      note: 'Результаты видит твой учитель', off: 'Отключить', ask: 'Перестать отправлять результаты учителю из этого браузера?',
      offer: 'Учитель предлагает показывать ему твои результаты', on: 'Включить'
    }
  };

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* приватный режим — просто не запомнится */ }
  }

  function code() {
    var saved = read(CODE_KEY, null);
    return saved && typeof saved.code === 'string' && CODE.test(saved.code) ? saved.code : '';
  }

  function enable(value) {
    write(CODE_KEY, { code: value, since: Date.now() });
    write(QUEUE_KEY, null); // очередь прошлого кода не уходит под новым
  }

  /* ── Код из адреса ── */
  var offer = ''; // код из ссылки: включается только кнопкой «Включить»
  (function takeFromUrl() {
    var url;
    try { url = new URL(location.href); } catch (e) { return; }
    if (!url.searchParams.has('t')) return;
    var value = String(url.searchParams.get('t') || '').trim().toUpperCase();
    if (CODE.test(value) && value !== code()) offer = value;
    url.searchParams.delete('t');
    try { history.replaceState(history.state, '', url.pathname + url.search + url.hash); } catch (e) {}
  })();

  /* ── Очередь проверок ── */
  function queue() {
    var list = read(QUEUE_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  var timer = null;
  var busySince = 0; // запрос в пути; оборванный при заморозке вкладки — забываем через минуту
  var waitUntil = 0;

  function schedule(ms) {
    if (timer) return;
    timer = setTimeout(function () { timer = null; flush(); }, Math.max(ms, waitUntil - Date.now(), 0));
  }
  function pause(ms) {
    waitUntil = Date.now() + ms;
    if (timer) { clearTimeout(timer); timer = null; }
    schedule(ms);
  }

  function flush(keepalive) {
    var c = code();
    if (!c || navigator.onLine === false) return;
    var now = Date.now();
    if (busySince && now - busySince < PAUSE) return;
    if (!keepalive && now < waitUntil) { schedule(0); return; }
    var list = queue().filter(function (e) { return e && e.at > now - MAX_AGE; });
    if (!list.length) { write(QUEUE_KEY, null); return; }
    var batch = list.slice(0, BATCH);
    busySince = now;
    fetch('/api/cw/practice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: c, events: batch }),
      keepalive: !!keepalive
    }).then(function (res) {
      busySince = 0;
      if (res.status === 429) { pause(PAUSE); return; }
      if (res.status === 409) { pause(UNKNOWN_PAUSE); return; }
      // 400 — пачка испорчена (её не исправить), 2xx — принята: в обоих случаях убираем.
      if (res.ok || res.status === 400) {
        var sent = {};
        batch.forEach(function (e) { sent[e.taskId + ':' + e.at] = 1; });
        var rest = queue().filter(function (e) { return e && !sent[e.taskId + ':' + e.at]; });
        write(QUEUE_KEY, rest.length ? rest : null);
        waitUntil = Date.now() + PAUSE;
        if (rest.length) schedule(PAUSE);
        return;
      }
      pause(PAUSE * 5); // сервер или база недоступны — позже
    }).catch(function () {
      busySince = 0;
      pause(PAUSE * 5);
    });
  }

  /** Проверенная задача: outcome — correct | hint | wrong, ms — сколько решал (0 — неизвестно). */
  function record(taskId, outcome, ms, at) {
    if (!code()) return;
    var id = Number(taskId);
    if (!(id > 0) || ['correct', 'hint', 'wrong'].indexOf(outcome) < 0) return;
    var list = queue();
    list.push({ taskId: id, outcome: outcome, ms: ms > 0 ? Math.round(ms) : 0, at: Math.round(at || Date.now()) });
    write(QUEUE_KEY, list.slice(-QUEUE_MAX));
    schedule(15000);
  }

  /* Неотправленные контрольные: снять код, а работы, где ником служил код, — убрать
     (ника ученик не вписывал — значит, отправлять их не просил). */
  function dropCodeFromOutbox(c) {
    var box = read(CW_OUTBOX_KEY, null);
    if (!box || typeof box !== 'object') return;
    Object.keys(box).forEach(function (attempt) {
      var body = box[attempt] && box[attempt].body;
      if (!body) return;
      if (body.nick === c) delete box[attempt];
      else delete body.tutorCode;
    });
    write(CW_OUTBOX_KEY, Object.keys(box).length ? box : null);
  }

  function disconnect() {
    var c = code();
    write(CODE_KEY, null);
    write(QUEUE_KEY, null);
    if (c) {
      dropCodeFromOutbox(c);
      // Ящик контрольных живёт и в памяти вкладки (app.js) — пусть почистит и его.
      try { window.dispatchEvent(new CustomEvent('mathtasks:tutor-off', { detail: { code: c } })); } catch (e) {}
    }
    if (timer) { clearTimeout(timer); timer = null; }
    render();
  }

  /* ── Строка под шапкой и подсказка у ника ── */
  function lang() {
    var l = (window.MathTasksI18n && window.MathTasksI18n.getLang && window.MathTasksI18n.getLang()) || document.documentElement.lang;
    return l === 'ru' ? 'ru' : 'lv';
  }

  function style() {
    if (document.getElementById('tutor-link-style')) return;
    var s = document.createElement('style');
    s.id = 'tutor-link-style';
    s.textContent =
      '.tutor-link-bar{display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;' +
      'padding:6px var(--uc-pad,16px);font-size:14px;line-height:1.4;color:var(--uc-ink-2,#464C59);' +
      'background:var(--uc-sheet,#fff);border-bottom:1px solid var(--uc-rule-2,#D5DAE2)}' +
      '.tutor-link-bar svg{flex:none;color:var(--uc-ok,#237A35)}' +
      '.tutor-link-bar.is-offer svg{display:none}' +
      '.tutor-link-bar button{font:inherit;font-size:13px;padding:2px 10px;border-radius:var(--uc-r,8px);' +
      'border:1px solid var(--uc-rule-3,#C6CCD6);background:transparent;color:inherit;cursor:pointer}' +
      '.tutor-link-bar button:hover{border-color:var(--uc-ink-3,#5A606C)}' +
      '.tutor-link-bar button:focus-visible{outline:2px solid var(--uc-focus,#2155CD);outline-offset:2px}' +
      '@media print{.tutor-link-bar{display:none}}';
    document.head.appendChild(s);
  }

  function nickHint() {
    var el = document.querySelector('[data-i18n="cw_nick_hint"], [data-i18n="cw_nick_hint_tutor"]');
    if (!el) return;
    var key = code() ? 'cw_nick_hint_tutor' : 'cw_nick_hint';
    var t = window.MathTasksI18n && window.MathTasksI18n.t;
    var text = t ? t(key) : '';
    el.setAttribute('data-i18n', key);
    if (text && text !== key) el.textContent = text;
  }

  /** «Включить»: код из ссылки начинает работать. */
  function accept() {
    if (!offer) return;
    enable(offer);
    offer = '';
    render();
  }

  function onButton() {
    if (code()) {
      if (confirm(TEXT[lang()].ask)) disconnect();
    } else accept();
  }

  function render() {
    nickHint();
    var bar = document.getElementById('tutor-link-bar');
    // Ссылка с другим кодом (общий компьютер, новый код от учителя) — снова предложение:
    // иначе решения молча ушли бы под чужим кодом.
    var on = Boolean(code()) && !offer;
    if (!on && !offer) { if (bar) bar.remove(); return; }
    var t = TEXT[lang()];
    if (!bar) {
      var header = document.querySelector('header.nb-header, .admin-topbar');
      if (!header || !header.parentNode) return;
      style();
      bar = document.createElement('div');
      bar.id = 'tutor-link-bar';
      bar.className = 'tutor-link-bar';
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>' +
        '<span></span><button type="button"></button>';
      bar.querySelector('button').addEventListener('click', onButton);
      header.parentNode.insertBefore(bar, header.nextSibling);
    }
    bar.classList.toggle('is-offer', !on);
    bar.querySelector('span').textContent = on ? t.note : t.offer;
    bar.querySelector('button').textContent = on ? t.off : t.on;
  }

  window.MathTasksTutor = { code: code, record: record, flush: flush, accept: accept, disconnect: disconnect };

  // Скрипт стоит в конце страницы: шапка уже есть — рисуем сразу, без сдвига вёрстки.
  render();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  window.addEventListener('languagechange', render);
  window.addEventListener('online', function () { if (code() && queue().length) schedule(3000); });
  // Включили или отключили в другой вкладке — строка здесь тоже меняется.
  // Отключили в другой вкладке — и здесь ящик контрольных (в памяти app.js) должен забыть код.
  window.addEventListener('storage', function (e) {
    if (e && e.key !== CODE_KEY && e.key !== null) return;
    var old = null;
    try { old = e && e.oldValue ? JSON.parse(e.oldValue) : null; } catch (err) {}
    if (old && CODE.test(old.code || '') && !code()) {
      try { window.dispatchEvent(new CustomEvent('mathtasks:tutor-off', { detail: { code: old.code } })); } catch (err) {}
    }
    render();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && queue().length && Date.now() >= waitUntil) flush(true);
  });
  if (code() && queue().length) schedule(3000);
})();
