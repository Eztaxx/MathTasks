import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import {
  BACKUP_TABLES,
  MAX_FAILURES,
  MAX_SUBREQUESTS,
  PAGE_ROWS,
  STATE_PATH,
  afterKey,
  backupHealth,
  backupStep,
  copyOrder,
  expiredCopies,
  listBackups,
  partName,
  stampOf
} from '../worker/backup.js';
import { mirrorAndBackup } from '../worker/index.js';
import { MANUAL_TABLES, assembleDump, readPart, tablesToCheck } from '../scripts/lib/backup-parts.mjs';

afterEach(() => vi.unstubAllGlobals());

const env = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service' };
const T0 = Date.parse('2026-12-21T03:00:00Z');
const at = minutes => new Date(T0 + minutes * 60 * 1000);

const bytesOf = async body => (typeof body === 'string' ? Buffer.from(body) : Buffer.from(body));

/* Поддельные PostgREST и Storage. Таблицы — в памяти, фильтры «ключ >
   курсора» и or=() для составного ключа разбираются по-настоящему: тест
   проверяет, что копия не теряет и не повторяет строки. */
function fakeSupabase(tables, { images = [], fail = () => null, publicBucket = false } = {}) {
  const objects = new Map();
  const calls = [];
  const coerce = (text, sample) => (typeof sample === 'number' ? Number(text) : text);
  const unquote = text => text.replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
  const fetchMock = vi.fn(async (url, init = {}) => {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname);
    const method = init.method || 'GET';
    calls.push({ method, path, url: String(url) });
    const injected = fail({ method, path, url: String(url) });
    if (injected) return injected;

    if (path.startsWith('/rest/v1/')) {
      const name = path.slice('/rest/v1/'.length);
      if (!tables[name]) return new Response('{"code":"PGRST205","message":"нет таблицы"}', { status: 404 });
      const cols = u.searchParams.get('order').split(',').map(col => col.replace(/\.asc$/, ''));
      const cmp = (a, b) => {
        for (const col of cols) { if (a[col] < b[col]) return -1; if (a[col] > b[col]) return 1; }
        return 0;
      };
      let list = [...tables[name]].sort(cmp);
      for (const [key, value] of u.searchParams) {
        if (key === 'or') {
          const m = /^\((\w+)\.gt\.("(?:[^"\\]|\\.)*"),and\(\1\.eq\.("(?:[^"\\]|\\.)*"),(\w+)\.gt\.("(?:[^"\\]|\\.)*")\)\)$/.exec(value);
          if (!m) return new Response('bad or', { status: 400 });
          const [, a, va, , b, vb] = m;
          list = list.filter(row => row[a] > coerce(unquote(va), row[a])
            || (row[a] === coerce(unquote(va), row[a]) && row[b] > coerce(unquote(vb), row[b])));
        } else if (value.startsWith('gt.')) {
          list = list.filter(row => row[key] > coerce(value.slice(3), row[key]));
        }
      }
      list = list.slice(0, Number(u.searchParams.get('limit')));
      return new Response(JSON.stringify(list), { headers: { 'content-range': list.length ? `0-${list.length - 1}/*` : '*/*' } });
    }
    if (path === '/storage/v1/bucket/backups') return new Response(JSON.stringify({ id: 'backups', public: publicBucket }));
    if (path === '/storage/v1/bucket') return new Response(JSON.stringify([{ name: 'task-images', public: true }]));
    if (path === '/storage/v1/object/list/task-images') return new Response(JSON.stringify(images));
    if (path === '/storage/v1/object/list/backups') {
      const { prefix } = JSON.parse(init.body);
      const seen = new Map();
      for (const [key, value] of objects) {
        if (!key.startsWith(`${prefix}/`)) continue;
        const rest = key.slice(prefix.length + 1);
        const [head, ...tail] = rest.split('/');
        if (tail.length) seen.set(head, { name: head, id: null, metadata: null });
        else seen.set(head, { name: head, metadata: { size: value.length }, created_at: '2026-12-21T04:00:00Z' });
      }
      return new Response(JSON.stringify([...seen.values()].sort((x, y) => (x.name < y.name ? -1 : 1))));
    }
    if (path === '/storage/v1/object/backups' && method === 'DELETE') {
      for (const key of JSON.parse(init.body).prefixes) objects.delete(key);
      return new Response('[]');
    }
    if (path.startsWith('/storage/v1/object/backups/')) {
      const key = path.slice('/storage/v1/object/backups/'.length);
      if (method === 'POST') { objects.set(key, await bytesOf(init.body)); return new Response('{}'); }
      if (!objects.has(key)) return new Response('{"statusCode":"404","error":"not_found","message":"Object not found"}', { status: 400 });
      return new Response(objects.get(key));
    }
    return new Response('?', { status: 500 });
  });
  return { fetchMock, objects, calls };
}

const baseTables = () => ({
  subjects: [{ id: 1 }],
  topics: [{ id: 1, title: 'Daļas' }, { id: 2, title: 'Procenti' }],
  subtopics: [],
  tasks: Array.from({ length: 1234 }, (_, i) => ({ id: i + 1, title: `uzdevums ${i + 1}`, topic_id: 1 })),
  tags: [{ id: 1 }, { id: 2 }, { id: 3 }],
  // Составной ключ: у одной задачи несколько тегов, граница страницы режет задачу пополам.
  task_tags: Array.from({ length: 1201 }, (_, i) => ({ task_id: Math.floor(i / 3) + 1, tag_id: (i % 3) + 1 })),
  exam_papers: [],
  exam_paper_topics: [],
  exam_paper_items: [],
  task_reports: [{ id: 1, task_id: 5, message: 'опечатка' }],
  student_profiles: [{ id: 'a1' }, { id: 'b2' }],
  profile_members: [],
  student_progress: [],
  duel_runs: [],
  cw_submissions: [{ id: 1, nick: 'kaķis' }],
  push_subscriptions: [{ endpoint: 'https://fcm.googleapis.com/fcm/send/x,y(z)', profile_id: 'a1' }]
  // profiles нет — необязательная таблица пропускается
});

const readState = objects => JSON.parse(objects.get(STATE_PATH).toString('utf8'));

async function runToEnd(fake, { budget = MAX_SUBREQUESTS, startAt = 0, maxSteps = 40 } = {}) {
  vi.stubGlobal('fetch', fake.fetchMock);
  const steps = [];
  for (let i = 0; i < maxSteps; i++) {
    const before = fake.calls.length;
    const result = await backupStep(env, { now: at(startAt + i * 10), budget, start: i === 0, trigger: 'test' });
    steps.push({ result, requests: fake.calls.length - before });
    if (result.done) break;
  }
  return steps;
}

const pull = async (objects, stamp) => {
  const manifest = JSON.parse(objects.get(`snapshots/${stamp}/manifest.json`).toString('utf8'));
  return { manifest, dump: await assembleDump(manifest, async path => objects.get(path)) };
};

describe('копия частями: вспомогательное', () => {
  it('курсор — «после ключа», составной — через or=() с кавычками', () => {
    expect(afterKey('id', null)).toBe('');
    expect(afterKey('id', [500])).toBe('&id=gt.500');
    expect(afterKey('endpoint', ['https://a.b/x?y'])).toBe('&endpoint=gt.https%3A%2F%2Fa.b%2Fx%3Fy');
    expect(decodeURIComponent(afterKey('task_id,tag_id', [7, 2]))).toBe('&or=(task_id.gt."7",and(task_id.eq."7",tag_id.gt."2"))');
  });

  it('имена частей и время копии', () => {
    expect(stampOf(at(0))).toBe('2026-12-21T03-00-00');
    expect(partName('2026-12-21T03-00-00', 'tasks', 3)).toBe('snapshots/2026-12-21T03-00-00/tasks-0003.json.gz');
  });

  it('копируются сначала ссылающиеся таблицы', () => {
    const order = copyOrder().map(t => t.name);
    expect(order.indexOf('task_tags')).toBeLessThan(order.indexOf('tasks'));
    expect(order.indexOf('tasks')).toBeLessThan(order.indexOf('topics'));
    expect(order.indexOf('cw_submissions')).toBeLessThan(order.indexOf('exam_papers'));
    expect(BACKUP_TABLES.map(t => t.name)).toContain('cw_submissions');
    expect(BACKUP_TABLES.map(t => t.name)).toContain('push_subscriptions');
  });

  it('хранятся 14 свежих вместе со старыми цельными, самая свежая — всегда', () => {
    const copies = Array.from({ length: 16 }, (_, i) => ({ stamp: `2026-12-${String(i + 1).padStart(2, '0')}T03-00-00`, kind: i < 10 ? 'whole' : 'parts' }));
    const expired = expiredCopies(copies).map(c => c.stamp);
    expect(expired).toEqual(['2026-12-02T03-00-00', '2026-12-01T03-00-00']);
    expect(expiredCopies(copies.slice(0, 5))).toEqual([]);
    expect(expiredCopies(copies, 0).map(c => c.stamp)).not.toContain('2026-12-16T03-00-00');
  });

  it('копии нет дольше 36 часов — тревога', () => {
    const backups = [{ stamp: '2026-12-20T03-00-00' }, { stamp: '2026-12-07T03-00-00' }];
    expect(backupHealth(backups, new Date('2026-12-21T12:00:00Z'))).toEqual({ lastReadyAt: '2026-12-20T03:00:00.000Z', stale: false });
    expect(backupHealth(backups, new Date('2026-12-21T16:00:01Z')).stale).toBe(true);
    expect(backupHealth([], new Date()).stale).toBe(true);
  });

  it('повреждённая часть и не то число строк — отказ', async () => {
    const { gzipSync } = await import('node:zlib');
    expect(() => readPart(Buffer.from('мусор'), { file: 'x', rows: 1 })).toThrow(/повреждена/);
    expect(() => readPart(gzipSync('[{"id":1}]'), { file: 'x', rows: 2 })).toThrow(/строк 1/);
    expect(readPart(gzipSync('[{"id":1}]'), { file: 'x', rows: 1 })).toEqual([{ id: 1 }]);
  });
});

describe('копия частями: шаги', () => {
  it('копия за несколько шагов, каждый в пределах бюджета; сборка совпадает с базой', async () => {
    const tables = baseTables();
    const fake = fakeSupabase(tables, { images: [{ name: 'a.svg', metadata: { size: 3, mimetype: 'image/svg+xml' }, updated_at: 't' }] });
    const steps = await runToEnd(fake);
    expect(steps.at(-1).result.done).toBe(true);
    expect(steps.length).toBeGreaterThan(1);
    for (const step of steps) expect(step.requests).toBeLessThanOrEqual(MAX_SUBREQUESTS);

    const stamp = stampOf(at(0));
    const { manifest, dump } = await pull(fake.objects, stamp);
    expect(manifest.skipped).toHaveProperty('profiles');
    for (const [name, rows] of Object.entries(tables)) {
      expect(dump.tables[name], name).toEqual(rows.slice().sort((a, b) => (a.id ?? a.task_id) - (b.id ?? b.task_id) || (a.tag_id || 0) - (b.tag_id || 0)));
    }
    expect(dump.counts.tasks).toBe(1234);
    expect(dump.counts.task_tags).toBe(1201);
    expect(Object.keys(dump.tables)).toEqual(BACKUP_TABLES.map(t => t.name).filter(n => n !== 'profiles'));
    expect(dump.storage.files).toEqual([{ bucket: 'task-images', path: 'a.svg', type: 'image/svg+xml', size: 3, ref: 'files/task-images/a.svg' }]);
    // Части сжаты и в каждой не больше страницы.
    const tasksParts = manifest.tables.tasks.parts;
    expect(tasksParts).toHaveLength(Math.ceil(1234 / PAGE_ROWS));
    expect(JSON.parse(gunzipSync(fake.objects.get(tasksParts[0].file)).toString())).toHaveLength(PAGE_ROWS);

    // Опись — последней из файлов копии, после неё только уборка и состояние.
    const writes = fake.calls.filter(c => c.method === 'POST' && c.path.includes(`/snapshots/${stamp}/`)).map(c => c.path);
    expect(writes.at(-1)).toMatch(/manifest\.json$/);
    const state = readState(fake.objects);
    expect(state.current).toBe(null);
    expect(state.lastReady).toMatchObject({ stamp, rows: Object.values(tables).reduce((a, r) => a + r.length, 0) });
  });

  it('строка, удалённая или добавленная между шагами, не сбивает остальные', async () => {
    const tables = baseTables();
    const fake = fakeSupabase(tables);
    vi.stubGlobal('fetch', fake.fetchMock);
    // Бюджет на одну страницу за шаг.
    await backupStep(env, { now: at(0), budget: 5, start: true });
    await backupStep(env, { now: at(10), budget: 5 });
    // Дошли до задач? Нет — сначала ссылающиеся; ждём, пока задачи начнутся.
    let state = readState(fake.objects);
    for (let i = 2; !state.current.tables.tasks; i++) {
      await backupStep(env, { now: at(i * 10), budget: 5 });
      state = readState(fake.objects);
    }
    const copied = state.current.tables.tasks.rows;
    expect(copied).toBe(PAGE_ROWS);
    tables.tasks.splice(2, 1); // удалили уже скопированную
    tables.tasks.push({ id: 5000, title: 'новая', topic_id: 1 }); // добавили новую
    // Дальше — обычный бюджет: списку файлов нужно до 12 запросов за шаг.
    const steps = await runToEnd(fake, { startAt: 300, maxSteps: 60 });
    expect(steps.at(-1).result.done).toBe(true);
    const { dump } = await pull(fake.objects, stampOf(at(0)));
    const ids = dump.tables.tasks.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(3); // скопирована до удаления
    expect(ids).toContain(5000);
    expect(ids.length).toBe(1235);
  });

  it('сбой записи состояния: шаг повторяется, части не дублируются', async () => {
    let broken = 0;
    const fake = fakeSupabase(baseTables(), {
      fail: ({ method, path }) => (method === 'POST' && path.endsWith('state.json') && broken++ === 2
        ? new Response('сбой', { status: 503 }) : null)
    });
    vi.stubGlobal('fetch', fake.fetchMock);
    const steps = [];
    for (let i = 0; i < 40; i++) {
      const result = await backupStep(env, { now: at(i * 10), budget: 15, start: i === 0 }).catch(error => ({ thrown: error.message }));
      steps.push(result);
      if (result.done) break;
    }
    expect(steps.some(s => s.thrown)).toBe(true);
    expect(steps.at(-1).done).toBe(true);
    const { dump } = await pull(fake.objects, stampOf(at(0)));
    expect(dump.counts.tasks).toBe(1234);
    expect(new Set(dump.tables.tasks.map(t => t.id)).size).toBe(1234);
  });

  it('сбой базы: ошибка в состоянии, следующий шаг продолжает с того же места', async () => {
    let failed = false;
    const fake = fakeSupabase(baseTables(), {
      fail: ({ path, url }) => (path === '/rest/v1/tasks' && url.includes('id=gt.500') && !failed && (failed = true)
        ? new Response('{"code":"XX000"}', { status: 500 }) : null)
    });
    const steps = await runToEnd(fake);
    const failedStep = steps.find(s => s.result.error);
    expect(failedStep.result.error).toMatch(/tasks: 500/);
    expect(failedStep.result.failures).toBe(1);
    expect(steps.at(-1).result.done).toBe(true);
    expect(readState(fake.objects).lastError).toBe(null);
    const { dump } = await pull(fake.objects, stampOf(at(0)));
    expect(dump.counts.tasks).toBe(1234);
  });

  it(`${MAX_FAILURES} сбоев подряд — копия брошена, причина видна`, async () => {
    const fake = fakeSupabase(baseTables(), {
      fail: ({ path }) => (path === '/rest/v1/tasks' ? new Response('{"code":"XX000"}', { status: 500 }) : null)
    });
    vi.stubGlobal('fetch', fake.fetchMock);
    const steps = [];
    for (let i = 0; i < MAX_FAILURES + 3; i++) steps.push(await backupStep(env, { now: at(i * 10), start: i === 0 }));
    // Признак — ровно в том шаге, на котором копию бросили: по нему админка не обещает продолжения.
    const dropped = steps.filter(step => step.abandoned);
    expect(dropped).toHaveLength(1);
    expect(dropped[0]).toMatchObject({ done: false, failures: MAX_FAILURES });
    const state = readState(fake.objects);
    expect(state.current).toBe(null);
    expect(state.lastError.message).toMatch(/брошена после 6 сбоев/);
    expect([...fake.objects.keys()].some(k => k.endsWith('manifest.json'))).toBe(false);
  });

  it('обязательной таблицы нет — это сбой, а не пропуск', async () => {
    const tables = baseTables();
    delete tables.task_reports;
    const fake = fakeSupabase(tables);
    vi.stubGlobal('fetch', fake.fetchMock);
    const result = await backupStep(env, { now: at(0), start: true });
    expect(result.error).toMatch(/task_reports: 404/);
  });

  it('без задач опись не пишется', async () => {
    const tables = baseTables();
    tables.tasks = [];
    tables.task_tags = [];
    const steps = await runToEnd(fakeSupabase(tables), { maxSteps: 5 });
    expect(steps.at(-1).result.done).toBe(false);
    expect(steps.at(-1).result.error).toMatch(/не выгрузились/);
  });

  it('без начатой копии шаг по расписанию ничего не делает — один запрос', async () => {
    const fake = fakeSupabase(baseTables());
    vi.stubGlobal('fetch', fake.fetchMock);
    expect(await backupStep(env, { now: at(0) })).toEqual({ idle: true, requests: 1 });
    expect(fake.objects.size).toBe(0);
  });

  it('копия старше 8 часов брошена; ночью начинается новая', async () => {
    const fake = fakeSupabase(baseTables());
    vi.stubGlobal('fetch', fake.fetchMock);
    await backupStep(env, { now: at(0), budget: 5, start: true });
    expect(await backupStep(env, { now: at(9 * 60) })).toMatchObject({ idle: true });
    expect(readState(fake.objects).lastError.message).toMatch(/не успела за 8 часов/);
    const next = await backupStep(env, { now: at(24 * 60), start: true });
    expect(next.stamp).toBe(stampOf(at(24 * 60)));
  });

  it('уборка: 14 свежих вместе со старыми цельными, брошенная папка удаляется', async () => {
    const fake = fakeSupabase(baseTables());
    for (let day = 1; day <= 15; day++) fake.objects.set(`db/mathtasks-2026-12-${String(day).padStart(2, '0')}T03-00-33.json`, Buffer.from('{}'));
    fake.objects.set('snapshots/2026-12-20T03-00-00/tasks-0001.json.gz', Buffer.from('x')); // брошенная, без описи
    const steps = await runToEnd(fake);
    expect(steps.at(-1).result.done).toBe(true);
    const keys = [...fake.objects.keys()];
    expect(keys.some(k => k.startsWith('snapshots/2026-12-20T03-00-00/'))).toBe(false);
    const whole = keys.filter(k => k.startsWith('db/')).sort();
    expect(whole).toHaveLength(13); // 13 цельных + новая частями = 14
    expect(whole[0]).toBe('db/mathtasks-2026-12-03T03-00-33.json');
    expect(keys).toContain(`snapshots/${stampOf(at(0))}/manifest.json`);

    vi.stubGlobal('fetch', fake.fetchMock);
    const list = await listBackups(env, at(60));
    expect(list.backups).toHaveLength(14);
    expect(list.backups[0]).toMatchObject({ kind: 'parts', stamp: stampOf(at(0)) });
    expect(list.backups[1]).toMatchObject({ kind: 'whole', name: 'mathtasks-2026-12-15T03-00-33.json' });
    expect(list.health.stale).toBe(false);
    expect(list.current).toBe(null);
  });

  it('шаг по расписанию берёт запросы, оставшиеся от чертежей, — и когда чертежи упали', async () => {
    const step = vi.fn(async (_env, { budget }) => ({ budget }));
    const spend = n => async (_env, count) => { count.n += n; return { copied: 3, requests: n }; };
    expect(await mirrorAndBackup(env, spend(12), step)).toEqual({ files: { copied: 3, requests: 12 }, backup: { budget: MAX_SUBREQUESTS - 12 } });
    expect((await mirrorAndBackup(env, spend(43), step)).backup.skipped).toMatch(/мало запросов/);
    const late = await mirrorAndBackup(env, async (_env, count) => { count.n += 40; throw new Error('storage'); }, step);
    expect(late.files.error).toBe('storage');
    expect(late.backup.skipped).toMatch(/мало запросов \(5\)/);
  });

  it('пока идёт шаг (аренда), другой шаг — и кнопка — ждёт', async () => {
    const fake = fakeSupabase(baseTables());
    vi.stubGlobal('fetch', fake.fetchMock);
    await backupStep(env, { now: at(0), start: true });
    const state = readState(fake.objects);
    state.current.leaseUntil = at(14).toISOString(); // будто шаг идёт прямо сейчас
    fake.objects.set(STATE_PATH, Buffer.from(JSON.stringify(state)));
    expect(await backupStep(env, { now: at(12), start: true })).toMatchObject({ busy: true });
    expect(await backupStep(env, { now: at(13) })).toMatchObject({ busy: true });
    const before = readState(fake.objects).current.tables;
    expect(before).toEqual(state.current.tables);
  });

  it('срок копии вышел, но её шаг ещё идёт — копию не бросают посреди шага', async () => {
    const fake = fakeSupabase(baseTables());
    vi.stubGlobal('fetch', fake.fetchMock);
    await backupStep(env, { now: at(0), budget: 5, start: true });
    const state = readState(fake.objects);
    const late = 8 * 60 + 2; // минут: 8 часов уже прошли
    state.current.leaseUntil = at(late + 3).toISOString();
    fake.objects.set(STATE_PATH, Buffer.from(JSON.stringify(state)));
    expect(await backupStep(env, { now: at(late), start: true })).toMatchObject({ busy: true, stamp: stampOf(at(0)) });
    expect(readState(fake.objects)).toEqual(state);
    // Аренда кончилась — срок действует.
    expect(await backupStep(env, { now: at(late + 4) })).toMatchObject({ idle: true });
    expect(readState(fake.objects).lastError.message).toMatch(/не успела за 8 часов/);
  });

  // Копия, у которой уже пять сбоев подряд, а шестой шаг оборвала среда.
  const cutSixthTime = async () => {
    const fake = fakeSupabase(baseTables());
    vi.stubGlobal('fetch', fake.fetchMock);
    await backupStep(env, { now: at(0), budget: 15, start: true });
    const state = readState(fake.objects);
    state.current.failures = MAX_FAILURES - 1;
    state.current.leaseUntil = at(5).toISOString();
    fake.objects.set(STATE_PATH, Buffer.from(JSON.stringify(state)));
    const old = [...fake.objects.keys()].filter(k => k.startsWith(`snapshots/${stampOf(at(0))}/`));
    expect(old.length).toBeGreaterThan(0);
    return fake;
  };

  it('шестой обрыв пришёлся на ночной старт — новая копия начинается сразу', async () => {
    const fake = await cutSixthTime();
    const before = fake.calls.length;
    const result = await backupStep(env, { now: at(20), start: true });
    expect(fake.calls.length - before).toBeLessThanOrEqual(MAX_SUBREQUESTS);
    expect(result).toMatchObject({ stamp: stampOf(at(20)), failures: 0, abandoned: false });
    expect(readState(fake.objects).lastError.message).toMatch(/2026-12-21T03-00-00 брошена после 6 сбоев/);
    const steps = result.done ? [{ result }] : await runToEnd(fake, { startAt: 30 });
    expect(steps.at(-1).result).toMatchObject({ done: true, abandoned: false, stamp: stampOf(at(20)) });
    expect(readState(fake.objects).lastError).toBe(null);
    // Папку брошенной копии убрала уборка новой.
    expect([...fake.objects.keys()].some(k => k.startsWith(`snapshots/${stampOf(at(0))}/`))).toBe(false);
  });

  it('шестой обрыв, а шаг обычный — копия брошена, новая не начинается', async () => {
    const fake = await cutSixthTime();
    const result = await backupStep(env, { now: at(20) });
    expect(result).toMatchObject({ stamp: stampOf(at(0)), done: false, abandoned: true, failures: MAX_FAILURES });
    expect(result.error).toMatch(/оборвался/);
    expect(readState(fake.objects).current).toBe(null);
    expect(await backupStep(env, { now: at(30) })).toMatchObject({ idle: true });
  });

  it('аренда истекла без итога — прошлый шаг оборвала среда, это сбой', async () => {
    const fake = fakeSupabase(baseTables());
    vi.stubGlobal('fetch', fake.fetchMock);
    await backupStep(env, { now: at(0), start: true });
    const state = readState(fake.objects);
    state.current.leaseUntil = at(5).toISOString();
    fake.objects.set(STATE_PATH, Buffer.from(JSON.stringify(state)));
    const result = await backupStep(env, { now: at(10) });
    expect(result.done).toBe(false);
    expect(readState(fake.objects).lastError.message).toMatch(/оборвался/);
    // Шаг при этом прошёл: копия продвинулась и счётчик сбоев сброшен.
    expect(result.parts).toBeGreaterThan(state.current.tables ? Object.values(state.current.tables).reduce((n, t) => n + t.parts.length, 0) : 0);
    expect(result.failures).toBe(0);
  });

  it('позиция — по имени таблицы: сдвинутый номер не сбивает копию', async () => {
    const fake = fakeSupabase(baseTables());
    vi.stubGlobal('fetch', fake.fetchMock);
    await backupStep(env, { now: at(0), start: true });
    await backupStep(env, { now: at(10) });
    const state = readState(fake.objects);
    expect(state.current.tableName).toBeTruthy();
    state.current.table = 0; // как после выкладки с новой таблицей в списке
    fake.objects.set(STATE_PATH, Buffer.from(JSON.stringify(state)));
    const steps = await runToEnd(fake, { startAt: 20 });
    expect(steps.at(-1).result.done).toBe(true);
    const { dump } = await pull(fake.objects, stampOf(at(0)));
    expect(dump.counts.tasks).toBe(1234);
    expect(dump.counts.task_tags).toBe(1201);
  });

  it('открытый бакет — копия не пишется', async () => {
    const fake = fakeSupabase(baseTables(), { publicBucket: true });
    vi.stubGlobal('fetch', fake.fetchMock);
    await expect(backupStep(env, { now: at(0), start: true })).rejects.toThrow(/открыт/);
    expect(fake.objects.size).toBe(0);
  });

  it('повтор ключа при сборке — отказ', async () => {
    const fake = fakeSupabase(baseTables());
    await runToEnd(fake);
    const stamp = stampOf(at(0));
    const manifest = JSON.parse(fake.objects.get(`snapshots/${stamp}/manifest.json`).toString('utf8'));
    expect(manifest.keys.task_tags).toBe('task_id,tag_id');
    const { gzipSync } = await import('node:zlib');
    const first = manifest.tables.tasks.parts[0];
    const rows = JSON.parse(gunzipSync(fake.objects.get(first.file)).toString());
    rows[1] = rows[0];
    fake.objects.set(first.file, gzipSync(JSON.stringify(rows)));
    await expect(assembleDump(manifest, async path => fake.objects.get(path))).rejects.toThrow(/дважды/);
  });

  it('данные учеников — только в ночной копии, ручная берёт каталог', () => {
    const night = BACKUP_TABLES.filter(t => t.nightOnly).map(t => t.name);
    expect(night).toEqual(['profiles', 'student_profiles', 'profile_members', 'student_progress',
      'duel_runs', 'cw_submissions', 'push_subscriptions']);
    // Ровный список: новая таблица должна заставить решить, чьи в ней данные.
    expect(MANUAL_TABLES.map(t => t.name)).toEqual(['subjects', 'topics', 'subtopics', 'tasks', 'tags',
      'task_tags', 'exam_papers', 'exam_paper_topics', 'exam_paper_items', 'task_reports']);
    const script = readFileSync(new URL('../scripts/backup.mjs', import.meta.url), 'utf8');
    expect(script).toContain('for (const t of TABLES)');
    expect(script).toContain('MANUAL_TABLES as TABLES');
    expect(script).not.toContain('BACKUP_TABLES }');
    expect(script).toContain('of tablesToCheck(dump)');
  });

  it('ночная копия по-прежнему берёт данные учеников', async () => {
    const fake = fakeSupabase(baseTables());
    await runToEnd(fake);
    const manifest = JSON.parse(fake.objects.get(`snapshots/${stampOf(at(0))}/manifest.json`).toString('utf8'));
    expect(manifest.counts.student_profiles).toBe(2);
    for (const name of ['profile_members', 'student_progress', 'duel_runs']) expect(manifest.order).toContain(name);
  });

  it('проверка файла: данные учеников сверяются, если они в нём есть', () => {
    const names = tables => tablesToCheck({ tables }).map(t => t.name);
    const manual = MANUAL_TABLES.map(t => t.name);
    expect(names({})).toEqual(manual);
    expect(names({ student_profiles: [], cw_submissions: [{ id: 1 }] }))
      .toEqual([...manual, 'student_profiles', 'cw_submissions']);
  });
});
