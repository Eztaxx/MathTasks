import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cwApi } from '../worker/cw.js';
import { parsePractice, practiceApi, tutorCode } from '../worker/tutor.js';

/* Код репетитора: приём решённых задач (worker/tutor.js), пометка контрольной,
   миграция 039 и браузерная часть (public/tutor-link.js). */

const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'service' };
const CODE = 'A1B2C3D4E5F6';
const NOW = Date.UTC(2026, 11, 21, 12);
const ev = (extra = {}) => ({ taskId: 11, outcome: 'correct', ms: 42000, at: NOW - 60000, ...extra });
const post = (path, body, headers = {}) => new Request(`https://mathtasks.lv${path}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body)
});
const network = (reply = 1, status = 200) => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify(typeof reply === 'function' ? reply(String(url)) : reply), { status });
  };
  return { calls, fetchImpl };
};

describe('код репетитора: проверка пачки', () => {
  it('код — ровно 12 знаков 0-9A-F, регистр не важен', () => {
    expect(tutorCode(' a1b2c3d4e5f6 ')).toBe(CODE);
    for (const bad of ['A1B2C3D4E5F', 'A1B2C3D4E5F6A', 'G1B2C3D4E5F6', '', null, 123, 'A1B2 C3D4E5F6']) expect(tutorCode(bad)).toBeNull();
  });

  it('чистит пачку: секунды, время ISO, старое выброшено, «из будущего» — время приёма', () => {
    const { value } = parsePractice({ code: CODE.toLowerCase(), events: [
      ev(), ev({ taskId: 12, outcome: 'hint', ms: 0 }), ev({ taskId: 13, outcome: 'wrong', ms: 99 * 60000 }),
      ev({ taskId: 14, at: NOW - 8 * 24 * 3600 * 1000 }), ev({ taskId: 15, at: NOW + 10 * 60000 })
    ] }, NOW);
    expect(value.p_code).toBe(CODE);
    expect(value.p_events).toEqual([
      { task_id: 11, outcome: 'correct', spent_sec: 42, at: new Date(NOW - 60000).toISOString() },
      { task_id: 12, outcome: 'hint', spent_sec: null, at: new Date(NOW - 60000).toISOString() },
      { task_id: 13, outcome: 'wrong', spent_sec: null, at: new Date(NOW - 60000).toISOString() },
      // часы устройства спешат — решение не теряется, время ставится по серверу
      { task_id: 15, outcome: 'correct', spent_sec: 42, at: new Date(NOW).toISOString() }
    ]);
  });

  it('отказывает в мусоре', () => {
    expect(parsePractice(null, NOW).error).toBe('bad_request');
    expect(parsePractice([], NOW).error).toBe('bad_request');
    expect(parsePractice({ code: 'x', events: [ev()] }, NOW).error).toBe('code');
    expect(parsePractice({ code: CODE, events: [] }, NOW).error).toBe('events');
    expect(parsePractice({ code: CODE, events: Array.from({ length: 51 }, () => ev()) }, NOW).error).toBe('events');
    expect(parsePractice({ code: CODE, events: [ev({ outcome: 'maybe' })] }, NOW).error).toBe('events');
    expect(parsePractice({ code: CODE, events: [ev({ taskId: '11' })] }, NOW).error).toBe('events');
    expect(parsePractice({ code: CODE, events: [ev({ at: '2026-12-21' })] }, NOW).error).toBe('events');
    expect(parsePractice({ code: CODE, events: [null] }, NOW).error).toBe('events');
    expect(parsePractice({ code: CODE, events: [ev({ taskId: 2 ** 63 })] }, NOW).error).toBe('events');
  });

  it('две проверки одной задачи «из будущего» не сливаются в одну строку', () => {
    const { value } = parsePractice({ code: CODE, events: [
      ev({ outcome: 'wrong', at: NOW + 3600000 }), ev({ outcome: 'correct', at: NOW + 3600001 })
    ] }, NOW);
    expect(value.p_events.map(e => [e.outcome, e.at])).toEqual([
      ['wrong', new Date(NOW).toISOString()], ['correct', new Date(NOW + 1).toISOString()]
    ]);
  });
});

describe('код репетитора: /api/cw/practice', () => {
  it('пишет пачку служебным ключом и отвечает, сколько записано', async () => {
    const { calls, fetchImpl } = network(2);
    const res = await cwApi(post('/api/cw/practice', { code: CODE, events: [ev({ at: Date.now() })] }), env, fetchImpl);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, saved: 2 });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://db.example/rest/v1/rpc/tutor_events_save');
    expect(calls[0].body.p_code).toBe(CODE);
  });

  it('чужой сайт, не POST, кривое тело, нет ключа — отказ без записи', async () => {
    const { calls, fetchImpl } = network();
    const body = { code: CODE, events: [ev({ at: Date.now() })] };
    expect((await cwApi(post('/api/cw/practice', body, { Origin: 'https://evil.example' }), env, fetchImpl)).status).toBe(403);
    expect((await cwApi(new Request('https://mathtasks.lv/api/cw/practice'), env, fetchImpl)).status).toBe(405);
    expect((await cwApi(post('/api/cw/practice', '{'), env, fetchImpl)).status).toBe(400);
    expect((await cwApi(post('/api/cw/practice', 'x'.repeat(17000)), env, fetchImpl)).status).toBe(400);
    expect((await cwApi(post('/api/cw/practice', { code: 'bad', events: [] }), env, fetchImpl)).status).toBe(400);
    expect((await cwApi(post('/api/cw/practice', body), {}, fetchImpl)).status).toBe(503);
    expect(calls).toHaveLength(0);
  });

  it('вся пачка устарела — ok без похода в базу', async () => {
    const { calls, fetchImpl } = network();
    const res = await practiceApi(post('/api/cw/practice', { code: CODE, events: [ev({ at: Date.now() - 30 * 864e5 })] }), env, fetchImpl);
    expect(await res.json()).toEqual({ ok: true, saved: 0 });
    expect(calls).toHaveLength(0);
  });

  it('счётчик частоты — по коду; превышен — 429', async () => {
    const keys = [];
    const limited = { ...env, DUEL_LIMIT: { limit: async ({ key }) => { keys.push(key); return { success: false }; } } };
    const { calls, fetchImpl } = network();
    const res = await cwApi(post('/api/cw/practice', { code: CODE, events: [ev({ at: Date.now() })] }), limited, fetchImpl);
    expect(res.status).toBe(429);
    expect(keys).toEqual([`tp:${CODE}`]);
    expect(calls).toHaveLength(0);
  });

  it('кода нет в реестре помощника — 409: ничего не записано, браузер подождёт', async () => {
    const { fetchImpl } = network(-1);
    const res = await cwApi(post('/api/cw/practice', { code: CODE, events: [ev({ at: Date.now() })] }), env, fetchImpl);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'unknown_code' });
  });

  it('база недоступна или упёрлась в потолок — 502, браузер пришлёт позже', async () => {
    const { fetchImpl } = network({ message: 'tutor_events: hourly cap reached' }, 400);
    expect((await cwApi(post('/api/cw/practice', { code: CODE, events: [ev({ at: Date.now() })] }), env, fetchImpl)).status).toBe(502);
  });
});

describe('код репетитора: контрольная', () => {
  const work = (extra = {}) => ({
    attempt: '0f8fad5b-d9cb-469f-a165-70867728950e', nick: 'Anna 10.b', kind: 'topic', topicId: 5, slug: 'visp-statistikas-elementi',
    score: 1, total: 1, grade: 10, lang: 'lv', answers: [{ taskId: 11, ok: true, answer: '5' }], ...extra
  });

  it('с кодом — после записи строка помечается им', async () => {
    const { calls, fetchImpl } = network(() => true);
    const res = await cwApi(post('/api/cw/submit', work({ tutorCode: CODE.toLowerCase() })), env, fetchImpl);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls.map(c => c.url.split('/').pop())).toEqual(['cw_submission_save', 'cw_submission_tag']);
    expect(calls[1].body).toEqual({ p_attempt: '0f8fad5b-d9cb-469f-a165-70867728950e', p_code: CODE });
    expect(calls[0].body).not.toHaveProperty('tutorCode');
  });

  it('без кода, с кривым кодом или если база не приняла работу — пометки нет', async () => {
    for (const extra of [{}, { tutorCode: 'nope' }]) {
      const { calls, fetchImpl } = network(() => true);
      await cwApi(post('/api/cw/submit', work(extra)), env, fetchImpl);
      expect(calls.map(c => c.url.split('/').pop())).toEqual(['cw_submission_save']);
    }
    const { calls, fetchImpl } = network(() => false);
    await cwApi(post('/api/cw/submit', work({ tutorCode: CODE })), env, fetchImpl);
    expect(calls).toHaveLength(1);
  });

  it('сбой пометки сдачу не ломает', async () => {
    let tags = 0;
    const fetchImpl = async url => String(url).endsWith('cw_submission_tag') ? (tags++, Promise.reject(new Error('net'))) : new Response('true');
    const res = await cwApi(post('/api/cw/submit', work({ tutorCode: CODE })), env, fetchImpl);
    expect(await res.json()).toEqual({ ok: true });
    expect(tags).toBe(2); // одна повторная попытка
  });

  it('сбой пометки на первой попытке — вторая помечает', async () => {
    let tags = 0;
    const fetchImpl = async url => String(url).endsWith('cw_submission_tag')
      ? (++tags === 1 ? new Response('{}', { status: 503 }) : new Response('true')) : new Response('true');
    const res = await cwApi(post('/api/cw/submit', work({ tutorCode: CODE })), env, fetchImpl);
    expect(await res.json()).toEqual({ ok: true });
    expect(tags).toBe(2);
  });
});

describe('миграция 039', () => {
  const sql = readFileSync(new URL('../supabase/migrations/039_tutor_practice.sql', import.meta.url), 'utf8');
  const code = sql.replace(/--.*$/gm, '');

  it('всё в одной транзакции с ограничением ожидания блокировки', () => {
    expect(code.trim()).toMatch(/^begin;\s*set local lock_timeout = '5s';/);
    expect(code).toMatch(/commit;\s*notify pgrst, 'reload schema';\s*$/);
  });

  it('пишет только служебная роль, сводку берут по ключу', () => {
    for (const fn of ['tutor_events_save\\(text, jsonb\\)', 'cw_submission_tag\\(uuid, text\\)']) {
      expect(code).toMatch(new RegExp(`revoke all on function public\\.${fn} from public, anon, authenticated;`));
      expect(code).toMatch(new RegExp(`grant execute on function public\\.${fn} to service_role;`));
    }
    expect(code).toMatch(/revoke all on function public\.tutor_summary\(text, text\[\], date\) from public, anon, authenticated;/);
    expect(code).toMatch(/grant execute on function public\.tutor_summary\(text, text\[\], date\) to anon, service_role;/);
    expect(code).toMatch(/hash := encode\(extensions\.digest\(p_key, 'sha256'\), 'hex'\)/);
    // Сводка пишет реестр кодов и чистит старое — значит, volatile (через GET её не вызвать).
    expect(code).toMatch(/function public\.tutor_summary\([^)]*\)\s*returns jsonb language plpgsql volatile/);
    expect(code).toMatch(/insert into public\.tutor_codes \(code, key_hash\)/);
    // Запись задач — только для кодов из реестра.
    expect(code).toMatch(/if not exists \(select 1 from public\.tutor_codes c where c\.code = p_code\) then return -1; end if;/);
    // Контрольная помечается и до первой сводки: реестр в cw_submission_tag не проверяется.
    expect(code.match(/from public\.tutor_codes c where c\.code = p_code/g)).toHaveLength(1);
    // Администратор может удалить по просьбе.
    expect(code).toMatch(/for delete to authenticated using \(\(select public\.is_admin\(\)\)\)/);
    // Таблицы закрыты от посетителей; ключей в репозитории нет — только хеши, и вставляются они вне миграции.
    expect(code).toMatch(/revoke all on public\.tutor_events from anon, authenticated;/);
    expect(code).toMatch(/revoke all on public\.tutor_keys from anon, authenticated;/);
    expect(code).toMatch(/revoke all on public\.tutor_codes from anon, authenticated;/);
    expect(code).not.toMatch(/insert into public\.tutor_keys/);
  });

  it('у функций — security definer и пустой search_path', () => {
    const heads = [...code.matchAll(/create or replace function public\.(\w+)\([^)]*\)\s*returns[^$]*\$\$/g)];
    expect(heads.map(m => m[1]).sort()).toEqual(['cw_submission_tag', 'tutor_events_save', 'tutor_summary']);
    for (const m of heads) expect(m[0]).toMatch(/security definer set search_path = ''/);
  });

  it('формат кода в базе — тот же, что в воркере', () => {
    expect(code.match(/'\^\[0-9A-F\]\{12\}\$'/g).length).toBeGreaterThanOrEqual(4);
  });
});

/* Браузерная часть — в песочнице с поддельными localStorage, history и fetch. */
function loadTutorLink(href, stored = {}, status = 200) {
  const store = { ...stored };
  const replaced = [];
  const sent = [];
  const timers = [];
  const context = {
    location: { href },
    history: { state: null, replaceState: (_s, _t, url) => replaced.push(url) },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    navigator: { onLine: true },
    document: {
      readyState: 'complete', documentElement: { lang: 'lv' }, visibilityState: 'visible',
      querySelector: () => null, getElementById: () => null, addEventListener: () => {}
    },
    fetch: (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return Promise.resolve({ ok: status < 300, status }); },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    confirm: () => true,
    URL,
    JSON,
    Date,
    Math
  };
  context.window = context;
  context.addEventListener = () => {};
  vm.runInNewContext(readFileSync(new URL('../public/tutor-link.js', import.meta.url), 'utf8'), context);
  return { api: context.MathTasksTutor, store, replaced, sent, timers };
}

describe('public/tutor-link.js', () => {
  it('код из адреса убирается и включается только кнопкой «Включить»', () => {
    const { api, store, replaced } = loadTutorLink(`https://mathtasks.lv/ru/subtopic/x-9-1-1?t=${CODE.toLowerCase()}&a=1#top`);
    expect(api.code()).toBe('');
    expect(store['math-tasks:tutor']).toBeUndefined();
    api.record(11, 'correct', 1000);
    expect(store['math-tasks:tutor-queue']).toBeUndefined(); // до согласия ничего не копится
    api.accept();
    expect(api.code()).toBe(CODE);
    expect(JSON.parse(store['math-tasks:tutor']).code).toBe(CODE);
    expect(replaced).toEqual(['/ru/subtopic/x-9-1-1?a=1#top']);
  });

  it('кривой код не запоминается, но из адреса тоже уходит', () => {
    const { api, replaced } = loadTutorLink('https://mathtasks.lv/?t=hello');
    expect(api.code()).toBe('');
    expect(replaced).toEqual(['/']);
  });

  it('без кода проверки никуда не уходят', () => {
    const { api, store, timers } = loadTutorLink('https://mathtasks.lv/');
    api.record(11, 'correct', 1000);
    expect(store['math-tasks:tutor-queue']).toBeUndefined();
    expect(timers).toHaveLength(0);
  });

  it('с кодом — очередь и отправка пачкой; «Отключить» стирает всё', async () => {
    const NOW = Date.now(); // свежие проверки: старше недели очередь не шлёт
    const { api, store, sent, timers } = loadTutorLink(`https://mathtasks.lv/?t=${CODE}`);
    api.accept();
    api.record(11, 'correct', 4000.4, NOW);
    api.record(12, 'wrong', 0, NOW + 1);
    api.record(13, 'nonsense', 0, NOW + 2);
    api.record('x', 'hint', 0, NOW + 3);
    expect(JSON.parse(store['math-tasks:tutor-queue'])).toEqual([
      { taskId: 11, outcome: 'correct', ms: 4000, at: NOW },
      { taskId: 12, outcome: 'wrong', ms: 0, at: NOW + 1 }
    ]);
    expect(timers.length).toBeGreaterThan(0);
    api.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('/api/cw/practice');
    expect(sent[0].body.events.map(e => e.taskId)).toEqual([11, 12]);
    api.disconnect();
    expect(api.code()).toBe('');
    expect(store['math-tasks:tutor']).toBeUndefined();
    expect(store['math-tasks:tutor-queue']).toBeUndefined();
  });

  it('свежая пачка уходит с кодом и после ответа убирается из очереди', async () => {
    const now = Date.now();
    const { api, store, sent } = loadTutorLink('https://mathtasks.lv/', {
      'math-tasks:tutor': JSON.stringify({ code: CODE, since: now }),
      'math-tasks:tutor-queue': JSON.stringify([{ taskId: 11, outcome: 'hint', ms: 0, at: now - 1000 }])
    });
    api.flush();
    expect(sent).toEqual([{ url: '/api/cw/practice', body: { code: CODE, events: [{ taskId: 11, outcome: 'hint', ms: 0, at: now - 1000 }] } }]);
    await new Promise(r => setTimeout(r, 0));
    expect(store['math-tasks:tutor-queue']).toBeUndefined();
  });

  for (const [status, what] of [[409, 'код ещё не в реестре'], [429, 'слишком часто'], [502, 'база недоступна']]) {
    it(`${status} (${what}) — очередь остаётся`, async () => {
      const now = Date.now();
      const queue = [{ taskId: 11, outcome: 'hint', ms: 0, at: now - 1000 }];
      const { api, store, sent } = loadTutorLink('https://mathtasks.lv/', {
        'math-tasks:tutor': JSON.stringify({ code: CODE, since: now }),
        'math-tasks:tutor-queue': JSON.stringify(queue)
      }, status);
      api.flush();
      await new Promise(r => setTimeout(r, 0));
      expect(sent).toHaveLength(1);
      expect(JSON.parse(store['math-tasks:tutor-queue'])).toEqual(queue);
      api.flush(); // пауза после отказа: сразу не повторяет
      expect(sent).toHaveLength(1);
    });
  }

  it('«Отключить» снимает код с неотправленных контрольных, а ссылка снова только предлагает', () => {
    const box = {
      a1: { body: { nick: CODE, tutorCode: CODE, score: 1 }, at: 1, version: 1 },
      a2: { body: { nick: 'Anna 10.b', tutorCode: CODE, score: 2 }, at: 1, version: 1 }
    };
    const { api, store } = loadTutorLink(`https://mathtasks.lv/?t=${CODE}`, { 'math-tasks:cw-outbox': JSON.stringify(box) });
    api.accept();
    api.disconnect();
    expect(api.code()).toBe('');
    expect(JSON.parse(store['math-tasks:cw-outbox'])).toEqual({ a2: { body: { nick: 'Anna 10.b', score: 2 }, at: 1, version: 1 } });
    const again = loadTutorLink(`https://mathtasks.lv/?t=${CODE}`, { ...store });
    expect(again.api.code()).toBe('');
    again.api.accept();
    expect(again.api.code()).toBe(CODE);
    // ссылка с другим кодом при включённом — тоже только предложение, без молчаливой замены
    const other = loadTutorLink('https://mathtasks.lv/?t=FFFFFFFFFFFF', { ...again.store });
    expect(other.api.code()).toBe(CODE);
    other.api.accept();
    expect(other.api.code()).toBe('FFFFFFFFFFFF');
  });

  it('подключён на главной до app.js, а app.js передаёт ему проверки и код контрольной', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
    expect(html.indexOf('/tutor-link.js?v=')).toBeGreaterThan(0);
    expect(html.indexOf('/tutor-link.js?v=')).toBeLessThan(html.indexOf('<script src="/app.js">'));
    expect(app).toMatch(/window\.MathTasksTutor\?\.record\(id, entry\.outcome, entry\.ms, entry\.at\)/);
    expect(app).toMatch(/tutorCode: tutorCode \|\| undefined/);
    // ник из кода считается при каждой отправке, а «Отключить» чистит ящик и в памяти вкладки
    expect(app).not.toMatch(/currentCwNick = tutorCode/);
    expect(app).toMatch(/window\.addEventListener\('mathtasks:tutor-off'/);
  });

  it('о коде сказано в политике на обоих языках', () => {
    const i18n = readFileSync(new URL('../public/i18n.js', import.meta.url), 'utf8');
    expect(i18n).toContain("<h2>Kods no skolotāja</h2>");
    expect(i18n).toContain("<h2>Код от учителя</h2>");
    // с кодом подсказка у поля ника говорит, что работа уйдёт учителю и без ника
    expect(i18n.match(/cw_nick_hint_tutor: '/g)).toHaveLength(2);
  });
});
