import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAll, PAGE } from '../scripts/lib/fetch-all.mjs';

/* Поддельный PostgREST: отдаёт строки по заголовку Range, как настоящий,
   и запоминает запросы. */
const fakeTable = (total, { failAt, fail } = {}) => {
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, { headers }) => {
    calls.push({ url, range: headers.Range });
    const [from, to] = headers.Range.split('-').map(Number);
    if (from === failAt) return new Response('boom', { status: 500 });
    const failure = fail?.(from, to, calls.length);
    if (failure) return failure;
    const rows = [];
    for (let i = from; i <= Math.min(to, total - 1); i++) rows.push({ id: i + 1 });
    return new Response(JSON.stringify(rows), { status: 200 });
  }));
  return calls;
};

afterEach(() => vi.unstubAllGlobals());

describe('чтение таблицы Supabase целиком', () => {
  it('читает все страницы, а не первую тысячу', async () => {
    const calls = fakeTable(2420);
    const rows = await fetchAll('https://x/rest/v1/task_tags?select=*&order=task_id,tag_id', {});
    expect(rows).toHaveLength(2420);
    expect(new Set(rows.map(r => r.id)).size).toBe(2420);
    expect(calls.map(c => c.range)).toEqual([`0-${PAGE - 1}`, `${PAGE}-${2 * PAGE - 1}`, `${2 * PAGE}-${3 * PAGE - 1}`]);
  });

  it('ровно тысяча строк — дочитывает пустую страницу и останавливается', async () => {
    const calls = fakeTable(PAGE);
    expect(await fetchAll('https://x/rest/v1/tasks?select=id&order=id', {})).toHaveLength(PAGE);
    expect(calls).toHaveLength(2);
  });

  it('без order= не читает: страницы без порядка теряют и повторяют строки', async () => {
    const calls = fakeTable(10);
    await expect(fetchAll('https://x/rest/v1/tasks?select=id', {})).rejects.toThrow(/order=/);
    expect(calls).toHaveLength(0);
  });

  it('ошибка на второй странице — отказ, а не половина таблицы', async () => {
    const calls = fakeTable(1500, { failAt: PAGE });
    await expect(fetchAll('https://x/rest/v1/tasks?select=id&order=id', {})).rejects.toThrow(/500/);
    // Прочая ошибка не повторяется.
    expect(calls).toHaveLength(2);
  });

  const timeout = () => new Response('{"code":"57014","message":"canceling statement due to statement timeout"}', { status: 500 });
  const noSleep = { sleep: async () => {} };

  it('тайм-аут базы (57014) — та же страница заново, вдвое меньшая, и дальше меньшими', async () => {
    let failed = false;
    const calls = fakeTable(1800, { fail: from => (from === PAGE && !failed ? (failed = true, timeout()) : null) });
    const rows = await fetchAll('https://x/rest/v1/tasks?select=*&order=id', {}, noSleep);
    expect(rows).toHaveLength(1800);
    expect(new Set(rows.map(r => r.id)).size).toBe(1800);
    expect(calls.map(c => c.range)).toEqual([`0-${PAGE - 1}`, `${PAGE}-${2 * PAGE - 1}`, `${PAGE}-${PAGE + 499}`, `${PAGE + 500}-${PAGE + 999}`]);
  });

  it('сбой шлюза и обрыв сети — повтор того же размера', async () => {
    let n = 0;
    const calls = fakeTable(1200, { fail: from => (from === PAGE && ++n === 1 ? new Response('', { status: 503 }) : null) });
    const real = globalThis.fetch;
    let dropped = false;
    vi.stubGlobal('fetch', vi.fn(async (...args) => {
      if (!dropped) { dropped = true; throw new TypeError('fetch failed'); }
      return real(...args);
    }));
    const rows = await fetchAll('https://x/rest/v1/tasks?select=id&order=id', {}, noSleep);
    expect(rows).toHaveLength(1200);
    expect(calls.map(c => c.range)).toEqual([`0-${PAGE - 1}`, `${PAGE}-${2 * PAGE - 1}`, `${PAGE}-${2 * PAGE - 1}`]);
  });

  it('тайм-аут не проходит — отказ после повторов, а не часть таблицы', async () => {
    const calls = fakeTable(1500, { fail: from => (from >= PAGE ? timeout() : null) });
    const waits = [];
    await expect(fetchAll('https://x/rest/v1/tasks?select=id&order=id', {}, { sleep: async ms => { waits.push(ms); } })).rejects.toThrow(/57014/);
    expect(calls).toHaveLength(1 + 5);
    expect(waits).toEqual([1000, 4000, 9000, 16000]);
    expect(calls.at(-1).range).toBe(`${PAGE}-${PAGE + 124}`);
  });

  it('обрыв при чтении тела ответа — тоже повтор', async () => {
    let broken = false;
    fakeTable(1200, { fail: from => {
      if (from !== PAGE || broken) return null;
      broken = true;
      return { ok: true, status: 200, json: async () => { throw new TypeError('terminated'); } };
    } });
    const rows = await fetchAll('https://x/rest/v1/tasks?select=id&order=id', {}, noSleep);
    expect(rows).toHaveLength(1200);
  });

  it('таблица кончается ровно на уменьшенной странице — дочитывает пустую и останавливается', async () => {
    let failed = false;
    const calls = fakeTable(1500, { fail: from => (from === PAGE && !failed ? (failed = true, timeout()) : null) });
    expect(await fetchAll('https://x/rest/v1/tasks?select=id&order=id', {}, noSleep)).toHaveLength(1500);
    expect(calls.map(c => c.range)).toEqual([`0-${PAGE - 1}`, `${PAGE}-${2 * PAGE - 1}`, `${PAGE}-${PAGE + 499}`, `${PAGE + 500}-${PAGE + 999}`]);
  });

  it('Range не сработал (страница длиннее запрошенной) — отказ, а не повторы строк', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(Array.from({ length: PAGE + 5 }, (_, i) => ({ id: i }))), { status: 200 })));
    await expect(fetchAll('https://x/rest/v1/tasks?select=id&order=id', {}, noSleep)).rejects.toThrow(/Range/);
  });
});
