import { describe, expect, it } from 'vitest';
import { applyReplacements, checkInserted, checkReplacements, checkUnchanged, rollbackReplacements } from '../scripts/lib/replace-plan.mjs';
import { rollbackBlockers } from '../scripts/lib/paper-core.mjs';
import { foreignItems } from '../scripts/lib/regroup-plan.mjs';

/* Замена заданий в опубликованных контрольных: запись, обрыв посередине и откат — на подставной базе. */
const task = (id, extra = {}) => ({ id, topic_id: 7, subtopic_id: null, grade: 9, difficulty: 'Средний', is_published: false, position: id,
  title: `KD 9.1 A: vecs ${id}`, title_lv: `KD 9.1 A: vecs ${id}`, condition_latex_lv: `c${id}`, answer_latex_lv: `$${id}$`, ...extra });

/* w.lose(имя, n) — n-й вызов записывает в базу, но ответ теряется; w.fail — вызов не доходит до базы вовсе. */
function world() {
  const tasks = new Map([1, 2, 3, 4].map(id => [id, task(id)]));
  const items = new Map([[11, 10, 1, 1], [12, 10, 2, 2], [13, 10, 3, 3], [21, 20, 4, 1]].map(([id, paper_id, task_id, position]) => [id, { id, paper_id, task_id, part: 1, position }]));
  const sent = new Set();
  const plan = new Map(), calls = new Map();
  let nextTask = 100, nextItem = 1000, visible = null;
  const inPaper = p => [...items.values()].filter(i => i.paper_id === p).sort((a, b) => a.position - b.position);
  const real = {
    async itemsOfPaper(p) { return inPaper(p).map(i => ({ ...i })); },
    async titlesTaken(titles) { return [...tasks.values()].map(t => t.title).filter(t => titles.includes(t)); },
    async draftsByTitle(titles) { return [...tasks.values()].filter(t => !t.is_published && titles.includes(t.title)); },
    async insertTasks(rows) { return rows.map(r => { const id = nextTask++; tasks.set(id, { ...r, id }); return id; }); },
    async archive() { return 99; },
    async archiveAdd(a, ids) {
      for (const t of ids) {
        if (!tasks.has(t)) throw new Error('внешний ключ');
        if (!inPaper(a).some(i => i.task_id === t)) { const id = nextItem++; items.set(id, { id, paper_id: a, task_id: t, part: 1, position: t }); }
      }
    },
    async archiveRemove(a, ids) { for (const i of inPaper(a)) if (ids.includes(i.task_id)) items.delete(i.id); },
    async link(item, from, to) {
      const row = items.get(item);
      if (!row || row.task_id !== from) return 0;
      row.task_id = to;
      return 1;
    },
    async visible(ids) { return visible ?? ids.length; },
    async fate(id) {
      if (!tasks.has(id)) return 'gone';
      return sent.has(id) || [...items.values()].some(i => i.task_id === id) ? 'keep' : 'delete';
    },
    async deleteTask(id) { tasks.delete(id); },
  };
  const store = {};
  for (const [name, fn] of Object.entries(real)) {
    store[name] = async (...args) => {
      const n = (calls.get(name) || 0) + 1;
      calls.set(name, n);
      const how = plan.get(`${name}:${n}`);
      if (how === 'fail') throw new Error('сеть');
      const out = await fn(...args);
      if (how === 'lose') throw new Error('ответ потерян');
      return out;
    };
  }
  const arm = how => (name, n = 1) => plan.set(`${name}:${(calls.get(name) || 0) + n}`, how);
  const old = [11, 13, 21].map(id => {
    const item = { ...items.get(id) };
    return { slug: item.paper_id === 10 ? 'kd-a' : 'kd-b', item, task: { ...tasks.get(item.task_id) } };
  });
  const rowOf = id => ({ title: `KD 9.1 A: jauns ${id}`, is_published: false, condition_latex_lv: `n${id}`, answer_latex_lv: '$0$' });
  // Обрыв переживает только то, что попало в файл.
  const disk = { state: {} };
  const copy = s => JSON.parse(JSON.stringify(s));
  const run = fn => fn({ old, rowOf, state: copy(disk.state), save: s => { disk.state = copy(s); }, store });
  return {
    tasks, items, old, sent, disk,
    paper: p => inPaper(p).map(i => i.task_id),
    fresh: () => [...tasks.keys()].filter(id => id >= 100),
    fail: arm('fail'), lose: arm('lose'), seen: n => { visible = n; },
    apply: () => run(applyReplacements), rollback: () => run(rollbackReplacements),
    unchanged: () => checkUnchanged(old, old.map(o => tasks.get(o.task.id)), [...items.values()].filter(i => i.paper_id < 99), disk.state.map),
  };
}
const expectReplaced = w => {
  expect(w.paper(10)).toEqual([100, 2, 101]);
  expect(w.paper(20)).toEqual([102]);
  expect(w.paper(99)).toEqual([1, 3, 4]);
  expect(w.fresh()).toHaveLength(3);
};
const expectOriginal = w => {
  expect(w.paper(10)).toEqual([1, 2, 3]);
  expect(w.paper(20)).toEqual([4]);
  expect(w.paper(99)).toEqual([]);
  expect(w.fresh()).toEqual([]);
};

describe('замена заданий контрольных', () => {
  it('новое задание встаёт на место старого, старое — в архив и не меняется', async () => {
    const w = world();
    await w.apply();
    expectReplaced(w);
    expect(w.tasks.get(1).condition_latex_lv).toBe('c1');
    await w.apply(); // повтор ничего не меняет
    expectReplaced(w);
  });

  // Каждая запись: обрыв до неё и потеря ответа после неё.
  for (const how of ['fail', 'lose']) {
    for (const [name, n] of [['insertTasks', 1], ['archiveAdd', 1], ['link', 1], ['link', 2], ['link', 3]]) {
      const what = `${how === 'fail' ? 'обрыв до' : 'потерян ответ'} ${name} № ${n}`;
      it(`${what}: повтор доделывает без дублей`, async () => {
        const w = world();
        w[how](name, n);
        await expect(w.apply()).rejects.toThrow();
        expect([[1, 2, 3], [100, 2, 101]]).toContainEqual(w.paper(10)); // наполовину работа не остаётся
        expect(w.unchanged()).toEqual([]); // проверка перед записью повтор не блокирует
        await w.apply();
        expectReplaced(w);
      });
      it(`${what}: откат возвращает как было`, async () => {
        const w = world();
        w[how](name, n);
        await expect(w.apply()).rejects.toThrow();
        await w.rollback();
        expectOriginal(w);
      });
    }
    for (const [name, n] of [['link', 1], ['link', 3], ['deleteTask', 1], ['deleteTask', 2], ['archiveRemove', 1], ['archiveRemove', 3]]) {
      it(`откат прерван (${how === 'fail' ? 'обрыв до' : 'потерян ответ'} ${name} № ${n}): повтор завершает`, async () => {
        const w = world();
        await w.apply();
        w[how](name, n);
        await expect(w.rollback()).rejects.toThrow();
        await w.rollback();
        expectOriginal(w);
      });
    }
  }

  it('потерян ответ и на запись, и на возврат ссылки — повтор всё равно доделывает', async () => {
    const w = world();
    w.lose('link', 2);
    w.lose('link', 3);
    await expect(w.apply()).rejects.toThrow('вернуть работу');
    expect(w.unchanged()).toEqual([]);
    await w.apply();
    expectReplaced(w);
  });

  it('посетитель не видит новое задание — ссылки работы возвращаются', async () => {
    const w = world();
    w.seen(2);
    await expect(w.apply()).rejects.toThrow('посетитель видит');
    expect(w.paper(10)).toEqual([1, 2, 3]);
  });

  it('название занято чужой задачей — вставки нет', async () => {
    const w = world();
    w.tasks.set(50, { id: 50, title: 'KD 9.1 A: jauns 1', is_published: true });
    await expect(w.apply()).rejects.toThrow('уже есть');
    expect(w.paper(10)).toEqual([1, 2, 3]);
    expect(w.fresh()).toEqual([]);
  });

  it('уже сданное новое задание откат не удаляет, а оставляет в архиве', async () => {
    const w = world();
    await w.apply();
    w.sent.add(101);
    expect(await w.rollback()).toEqual([101]);
    expect(w.paper(10)).toEqual([1, 2, 3]);
    expect(w.paper(99)).toEqual([101]);
    expect(w.fresh()).toEqual([101]);
  });

  it('админка пересоздала строки состава — откат находит место по заданию', async () => {
    const w = world();
    await w.apply();
    for (const i of [...w.items.values()].filter(x => x.paper_id === 10)) {
      w.items.delete(i.id);
      w.items.set(i.id + 500, { ...i, id: i.id + 500 });
    }
    expect(w.unchanged()).toEqual([]);
    await w.rollback();
    expectOriginal(w);
  });

  it('на месте третье задание — откат пропускает его, остальные возвращает и сообщает', async () => {
    const w = world();
    await w.apply();
    w.items.get(11).task_id = 77;
    await expect(w.rollback()).rejects.toThrow('другое задание');
    expect(w.paper(10)).toEqual([77, 2, 3]);
    expect(w.paper(20)).toEqual([4]);
    expect(w.fresh()).toEqual([100]);
  });

  it('файл замен: пропуск, дубль, чужое поле и чужой префикс', () => {
    const { old } = world();
    const ok = old.map(o => ({ old: o.task.id, title: `KD 9.1 A: jauns ${o.task.id}`, c: 'c', a: 'a', s: 's' }));
    expect(checkReplacements(old, ok)).toEqual([]);
    expect(checkReplacements(old, ok.slice(1))).toHaveLength(1);
    expect(checkReplacements(old, [...ok, ok[0]])).toHaveLength(1);
    expect(checkReplacements(old, [{ ...ok[0], d: 'x' }, { ...ok[1], title: 'KD 9.1 B: x' }, ok[2]])).toHaveLength(2);
  });

  it('правка файла замен после вставки и пропавшее новое задание останавливают запись', () => {
    const { old } = world();
    const rowOf = id => task(id, { condition_latex_lv: `n${id}` });
    const map = { 1: 100, 3: 101 }; // четвёртое ещё не вставлено
    const rows = [{ ...rowOf(1), id: 100 }, { ...rowOf(3), id: 101 }];
    expect(checkInserted(old, rowOf, rows, map)).toEqual([]);
    expect(checkInserted(old, rowOf, rows.map(r => ({ ...r, position: 0 })), map)).toEqual([]);
    expect(checkInserted(old, id => ({ ...rowOf(id), answer_latex_lv: '$5$' }), rows, map)).toHaveLength(2);
    expect(checkInserted(old, rowOf, rows.slice(1), map)).toHaveLength(1);
  });

  it('база изменилась после выгрузки', () => {
    const w = world();
    const rows = () => w.old.map(o => ({ ...o.task }));
    const items = w.old.map(o => ({ ...o.item }));
    const swapped = items.map(i => (i.id === 13 ? { ...i, task_id: 8 } : i));
    expect(checkUnchanged(w.old, rows(), items)).toEqual([]);
    expect(checkUnchanged(w.old, rows().map(r => (r.id === 1 ? { ...r, answer_latex_lv: '$9$' } : r)), items)).toHaveLength(1);
    expect(checkUnchanged(w.old, rows(), items.map(i => (i.id === 13 ? { ...i, position: 9 } : i)))).toHaveLength(1);
    expect(checkUnchanged(w.old, rows(), swapped)).toHaveLength(1);
    expect(checkUnchanged(w.old, rows(), swapped, { 3: 8 })).toEqual([]);
  });
});

describe('защита от опасных откатов', () => {
  it('работу нельзя откатить удалением: общие задания, чужие задания, сдачи', () => {
    const base = { paperIds: [1], taskIds: [5, 6], submissions: 0 };
    const own = [{ paper_id: 1, task_id: 5 }, { paper_id: 1, task_id: 6 }];
    expect(rollbackBlockers({ ...base, items: own })).toEqual([]);
    expect(rollbackBlockers({ ...base, items: [] })).toEqual([]);
    expect(rollbackBlockers({ ...base, items: [...own, { paper_id: 2, task_id: 5 }] })).toHaveLength(1);
    expect(rollbackBlockers({ ...base, items: [...own, { paper_id: 1, task_id: 9 }] })).toHaveLength(1);
    expect(rollbackBlockers({ ...base, items: own, submissions: 2 })).toHaveLength(1);
  });

  it('перенос Vispārīgais видит заменённые задания', () => {
    const items = [{ paper_id: 1, task_id: 5 }, { paper_id: 1, task_id: 100 }, { paper_id: 2, task_id: 6 }];
    expect(foreignItems([{ id: 1, slug: 'a' }, { id: 2, slug: 'b' }], items, [5, 6])).toEqual([{ slug: 'a', tasks: [100] }]);
  });
});
