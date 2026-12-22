/*
 * Замена заданий в опубликованных контрольных: новое задание на то же место, старое — в архив.
 * Зачем и почему не правка на месте — scripts/lib/replace-plan.mjs.
 *
 *   node scripts/replace-paper-tasks.mjs <пачка> --export --ids 21709,21712   выгрузка старых заданий (только чтение)
 *   node scripts/replace-paper-tasks.mjs <пачка>                              проверки, база не меняется
 *   node scripts/replace-paper-tasks.mjs <пачка> --apply                      запись (страж спросит владельца)
 *   node scripts/replace-paper-tasks.mjs <пачка> --rollback [--apply]         откат, без --apply — только показать
 *
 * Пачка — папка .claude/skills/add-papers/state/replace/<пачка>/ (в git не идёт: там ответы). Один класс, до 20 заданий.
 *   old.json      — выгрузка: старые задания, строки состава;
 *   context.md    — работы целиком и парные варианты, для автора;
 *   replace.mjs   — пишет автор: export default [{ old, title, c, a, s }]; title — полное, с префиксом «KD 9.8 A:»;
 *   verify.py     — независимый пересчёт; последняя строка — JSON {полное название: значение ученика};
 *   blind.json    — только новые условия, без ответов: для того, кто пересчитывает;
 *   state/replaced.json — что записано; по нему продолжается прерванный запуск и делается откат.
 *
 * Коды выхода: 0 — чисто или записано, 2 — список проблем, 1 — ошибка.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, checkPaper, dbContext, flat, norm, taskRow, visibleTaskCount } from './lib/paper-core.mjs';
import { REPEAT_COLS, answerKey, buildIndex, findRepeats, repeatText } from './lib/repeat-core.mjs';
import {
  ARCHIVE_SLUG, ARCHIVE_TITLE, ROW_COLS, adoptPending, applyReplacements, byPaper, checkInserted, checkReplacements, checkUnchanged, rollbackReplacements,
} from './lib/replace-plan.mjs';
import { exitSafely } from './lib/exit-safely.mjs';
import { allLocks } from '../.claude/skills/add-papers/scripts/common.mjs';

const argv = process.argv.slice(2);
const FLAGS = ['--export', '--ids', '--apply', '--rollback'];
const idsArg = argv.includes('--ids') ? argv[argv.indexOf('--ids') + 1] : null;
const batch = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--ids');
const unknown = argv.filter(a => a.startsWith('--') && !FLAGS.includes(a));
const EXPORT = argv.includes('--export'), APPLY = argv.includes('--apply'), ROLLBACK = argv.includes('--rollback');
if (!batch || !/^[a-z0-9-]+$/.test(batch) || unknown.length || (EXPORT && (APPLY || ROLLBACK || !idsArg))) {
  console.log('использование: replace-paper-tasks.mjs <пачка> --export --ids 1,2,3 | <пачка> [--apply] | <пачка> --rollback [--apply]');
  process.exit(1);
}
const MAX_TASKS = 20;
const dir = join(ROOT, '.claude/skills/add-papers/state/replace', batch);
const STATE = join(dir, 'state');
const statePath = join(STATE, 'replaced.json');
const readState = () => (existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {});
const save = state => { // через временный файл: обрыв посреди записи не оставит битый JSON
  mkdirSync(STATE, { recursive: true });
  writeFileSync(statePath + '.tmp', JSON.stringify(state, null, 1) + '\n');
  renameSync(statePath + '.tmp', statePath);
};
const one = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const inList = ids => `in.(${ids.join(',')})`;

const db = await dbContext();
const { rest, fetchAll } = db;

/* ── База глазами replace-plan.mjs ──────────────────────────────────────── */
const ITEM_COLS = 'id,paper_id,task_id,part,position';
const store = {
  tasks: ids => fetchAll(`tasks?select=*&id=${inList(ids)}&order=id`),
  itemsOfPaper: id => fetchAll(`exam_paper_items?select=${ITEM_COLS}&paper_id=eq.${id}&order=part,position,id`),
  async titlesTaken(titles) {
    const want = new Set(titles.map(norm));
    const rows = await fetchAll('tasks?select=id,title,title_lv&order=id');
    return [...new Set(rows.flatMap(r => [r.title, r.title_lv]).filter(t => t && want.has(norm(t))))];
  },
  async draftsByTitle(titles) {
    const want = new Set(titles);
    return (await fetchAll('tasks?select=id,title,condition_latex_lv,answer_latex_lv&is_published=eq.false&subtopic_id=is.null&order=id')).filter(t => want.has(t.title));
  },
  async insertTasks(rows) {
    const got = await rest('tasks', { method: 'POST', body: rows, prefer: 'return=representation' });
    // Порядок ответа не обещан — сопоставляем по названию (оно уникально).
    const byTitle = new Map(got.map(r => [r.title, r.id]));
    return rows.map(r => byTitle.get(r.title)).filter(Boolean);
  },
  async archive() {
    const [have] = await rest(`exam_papers?select=id,is_published&slug=eq.${ARCHIVE_SLUG}`);
    if (have?.is_published) throw new Error('архив заменённых заданий опубликован — снимите его с публикации');
    if (have) return have.id;
    const [made] = await rest('exam_papers', {
      method: 'POST', prefer: 'return=representation',
      body: { slug: ARCHIVE_SLUG, title: ARCHIVE_TITLE, title_lv: ARCHIVE_TITLE, kind: 'cw', level: null, topic_id: null, minutes: 40, parts: [], is_published: false },
    });
    return made.id;
  },
  archiveAdd: (archive, ids) => rest('exam_paper_items?on_conflict=paper_id,task_id', {
    method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal',
    body: ids.map(id => ({ paper_id: archive, task_id: id, part: 1, position: id })),
  }),
  archiveRemove: (archive, ids) => rest(`exam_paper_items?paper_id=eq.${archive}&task_id=${inList(ids)}`, { method: 'DELETE' }),
  async link(itemId, from, to) {
    const got = await rest(`exam_paper_items?id=eq.${itemId}&task_id=eq.${from}`, { method: 'PATCH', body: { task_id: to }, prefer: 'return=representation' });
    return got.length;
  },
  visible: ids => visibleTaskCount(db.env, ids),
  async fate(id) {
    const [row] = await rest(`tasks?select=id,is_published&id=eq.${id}`);
    if (!row) return 'gone';
    const inPapers = await rest(`exam_paper_items?select=id&task_id=eq.${id}&limit=1`);
    const sent = await rest(`cw_submissions?select=id&answers=cs.${encodeURIComponent(JSON.stringify([{ task_id: id }]))}&limit=1`);
    return !row.is_published && !inPapers.length && !sent.length ? 'delete' : 'keep';
  },
  deleteTask: id => rest(`tasks?id=eq.${id}&is_published=eq.false`, { method: 'DELETE' }),
};

const stop = async (problems, tail) => {
  for (const p of problems) console.log('  ' + p);
  console.log(tail);
  await exitSafely(2);
};

/* ── Выгрузка ───────────────────────────────────────────────────────────── */
if (EXPORT) {
  if (existsSync(statePath)) await stop(['пачка уже записывалась (state/replaced.json)'], 'выгрузка не перезаписана');
  const ids = [...new Set(idsArg.split(',').map(Number))];
  if (!ids.length || ids.some(id => !Number.isInteger(id) || id < 1) || ids.length > MAX_TASKS) await stop([`нужны id заданий через запятую, не больше ${MAX_TASKS}`], 'не выгружено');
  const [rows, items, papers, topics] = await Promise.all([
    store.tasks(ids),
    fetchAll(`exam_paper_items?select=${ITEM_COLS}&task_id=${inList(ids)}&order=id`),
    fetchAll('exam_papers?select=id,slug,title_lv,kind,is_published,minutes&kind=eq.cw&order=id'),
    fetchAll('topics?select=id,slug,grade,position,title_lv&order=id'),
  ]);
  const paperById = new Map(papers.map(p => [p.id, p])), topicById = new Map(topics.map(t => [t.id, t]));
  const problems = [], old = [];
  for (const id of ids) {
    const task = rows.find(r => r.id === id);
    const live = items.filter(i => i.task_id === id && paperById.get(i.paper_id)?.is_published);
    if (!task) { problems.push(`${id}: нет в базе`); continue; }
    if (live.length !== 1) { problems.push(`${id}: стоит в ${live.length} опубликованных работах, нужна одна`); continue; }
    if (task.is_published || task.subtopic_id != null) problems.push(`${id}: задача каталога, а не задание работы`);
    if (task.condition_image || task.solution_image || task.answer_check) problems.push(`${id}: рисунок или ключ сверки — эту замену скрипт не умеет`);
    const paper = paperById.get(live[0].paper_id);
    old.push({ slug: paper.slug, minutes: paper.minutes, paperTitle: paper.title_lv, topic: topicById.get(task.topic_id)?.slug, item: live[0], task });
  }
  if (new Set(old.map(o => o.task.grade)).size > 1) problems.push('задания разных классов — одна пачка на класс');
  if (problems.length) await stop(problems, 'не выгружено');
  old.sort((a, b) => a.item.paper_id - b.item.paper_id || a.item.position - b.item.position);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'old.json'), JSON.stringify(old, null, 1) + '\n');

  // Для автора: работа целиком и парные варианты — чтобы не подсказать соседнее задание и не повторить ответ пары.
  const catalog = buildIndex((await fetchAll(`tasks?select=${REPEAT_COLS}&is_published=eq.true&order=id`)));
  const lines = [];
  const slugs = [...byPaper(old).keys()];
  for (const slug of slugs) {
    const family = papers.filter(p => p.is_published && p.slug.replace(/-[a-z]$/, '') === slug.replace(/-[a-z]$/, ''));
    for (const p of family.sort((a, b) => (b.slug === slug) - (a.slug === slug))) {
      const its = await store.itemsOfPaper(p.id);
      const ts = new Map((await store.tasks(its.map(i => i.task_id))).map(t => [t.id, t]));
      lines.push(`\n## ${p.slug === slug ? '' : 'пара: '}${p.slug}`);
      for (const i of its) {
        const t = ts.get(i.task_id), mark = p.slug === slug && ids.includes(t.id);
        lines.push(`${mark ? '>>> ' : ''}${i.position}. ${mark ? `[${t.id}] ${t.title_lv} · ${t.difficulty} · ` : ''}${one(t.condition_latex_lv)} => ${one(t.answer_latex_lv)}`);
        if (mark) {
          lines.push(`    решение: ${one(t.solution_latex_lv)}`);
          for (const r of findRepeats({ c: t.condition_latex_lv, a: t.answer_latex_lv }, catalog).slice(0, 2)) lines.push(`    каталог: ${repeatText(r)}`);
        }
      }
    }
  }
  writeFileSync(join(dir, 'context.md'), lines.join('\n') + '\n');
  console.log(`выгружено заданий ${old.length} из работ: ${slugs.join(', ')}\n${dir}`);
  await exitSafely(0);
}

/* ── Проверки ───────────────────────────────────────────────────────────── */
if (!existsSync(join(dir, 'old.json'))) { console.log(`нет выгрузки ${join(dir, 'old.json')}`); await exitSafely(1); }
const old = JSON.parse(readFileSync(join(dir, 'old.json'), 'utf8'));
const state = readState();
const adopted = await adoptPending(state, store);
if (adopted) console.log(`прошлый запуск вставил заданий ${adopted}, но не успел это записать — нашёл их по названию`);

if (ROLLBACK) {
  const done = old.filter(o => state.map?.[o.task.id]);
  if (!done.length) {
    // Вставка не дошла до базы: файл состояния только мешает выгрузить пачку заново.
    if (APPLY && existsSync(statePath)) renameSync(statePath, join(STATE, `replaced-empty-${Date.now()}.json`));
    await stop(['по этой пачке ничего не записано'], 'откатывать нечего');
  }
  console.log(`Откат пачки ${batch}: вернуть старые задания ${done.map(o => o.task.id).join(', ')}, новые ${done.map(o => state.map[o.task.id]).join(', ')} удалить`);
  if (!APPLY) { console.log('Сухой прогон. Запись: добавьте --apply.'); await exitSafely(0); }
  try {
    await rollbackReplacements({ old: done, state, save, store, log: console.log });
  } catch (e) {
    console.log(`сбой: ${e.message}\nповторите --rollback --apply — продолжит с этого места`);
    await exitSafely(1);
  }
  renameSync(statePath, join(STATE, `replaced-rolled-back-${Date.now()}.json`));
  const seen = await visibleTaskCount(db.env, done.map(o => o.task.id));
  if (seen !== done.length) await stop([`посетитель видит старых заданий ${seen < 0 ? '? (не удалось проверить)' : seen} из ${done.length}`], 'откат записан, но видимость не подтверждена');
  await exitSafely(0);
}

for (const f of ['replace.mjs', 'verify.py']) if (!existsSync(join(dir, f))) { console.log(`нет ${join(dir, f)}`); await exitSafely(1); }
const replacements = (await import(pathToFileURL(join(dir, 'replace.mjs')).href + `?t=${Date.now()}`)).default;
const problems = checkReplacements(old, replacements);
if (problems.length) await stop(problems, 'исправьте replace.mjs');
const newOf = new Map(replacements.map(r => [r.old, r]));
const topicOf = new Map(old.map(o => [o.task.id, o.task]));
const rowOf = id => {
  const o = topicOf.get(id), r = newOf.get(id);
  return { ...taskRow({ ...r, d: o.difficulty }, o.grade, o.topic_id), position: o.position, is_published: false };
};
writeFileSync(join(dir, 'blind.json'), JSON.stringify(replacements.map(({ title, c }) => ({ title, c })), null, 1) + '\n');

const data = {
  grade: old[0].task.grade, figures: {},
  papers: [...byPaper(old)].map(([slug, group]) => ({
    slug, title: group[0].paperTitle, minutes: group[0].minutes, topics: [group[0].topic],
    tasks: group.map(o => { const r = newOf.get(o.task.id); return { topic: o.topic, title: r.title, c: r.c, a: r.a, s: r.s, d: o.task.difficulty, fig: null }; }),
  })),
};
problems.push(...checkPaper(dir, data));

const fresh = Object.values(state.map || {});
const [rows, items, base, family] = await Promise.all([
  store.tasks(old.map(o => o.task.id)),
  fetchAll(`exam_paper_items?select=${ITEM_COLS}&paper_id=${inList([...new Set(old.map(o => o.item.paper_id))])}&order=id`),
  fetchAll(`tasks?select=${REPEAT_COLS}&order=id`),
  fetchAll('exam_papers?select=id,slug&kind=eq.cw&is_published=eq.true&order=id'),
]);
problems.push(...checkUnchanged(old, rows, items, state.map));
if (fresh.length) problems.push(...checkInserted(old, rowOf, await store.tasks(fresh), state.map));
for (const l of allLocks()) if (!l.stale) problems.push(`идёт запуск автопотока контрольных: ${l.run}`);

// Повторы: каталог, задания других работ, сама пачка и старое задание. Своих уже вставленных не считаем.
const oldIds = old.map(o => o.task.id);
const index = buildIndex(base);
const own = buildIndex(replacements.map(r => ({ id: r.title, is_published: false, condition_latex_lv: r.c, answer_latex_lv: r.a })));
const oldIndex = buildIndex(old.map(o => o.task));
const similar = [];
for (const r of replacements) {
  const found = [...findRepeats(r, index, { exclude: [...oldIds, ...fresh] }), ...findRepeats(r, own, { exclude: [r.title] })];
  for (const x of found) (x.level === 'error' ? problems : similar).push(`${r.title}: ${x.level === 'error' ? 'повтор — ' : ''}${repeatText(x)}`);
  for (const x of findRepeats(r, oldIndex)) problems.push(`${r.title}: то же, что заменяемое задание #${x.id}`);
}

// Тот же номер парного варианта: одинаковый ответ — подсказка соседу по парте.
const baseById = new Map(base.map(t => [t.id, t]));
await Promise.all([...byPaper(old)].flatMap(([slug, group]) => family
  .filter(p => p.slug !== slug && p.slug.replace(/-[a-z]$/, '') === slug.replace(/-[a-z]$/, ''))
  .map(async p => {
    const its = await store.itemsOfPaper(p.id);
    for (const o of group) {
      const twin = baseById.get(its.find(i => i.position === o.item.position)?.task_id);
      // Сосед заменяется этой же пачкой — сверяем с его новым ответом.
      if (twin && answerKey(newOf.get(twin.id)?.a || twin.answer_latex_lv || twin.answer_latex) === answerKey(newOf.get(o.task.id).a)) similar.push(`${newOf.get(o.task.id).title}: ответ как у № ${o.item.position} в ${p.slug}`);
    }
  })));

console.log(`пачка ${batch}: заданий ${old.length}, работ ${data.papers.length}; проблем: ${problems.length}, посмотреть глазами: ${similar.length}`);
for (const s of similar) console.log('  ПОСМОТРЕТЬ ' + s);
if (problems.length) await stop(problems, 'не записываю');
for (const o of old) {
  const r = newOf.get(o.task.id);
  console.log(`\n${o.slug} № ${o.item.position} (${o.task.id}, ${o.task.difficulty})\n  было:  ${one(o.task.condition_latex_lv)} => ${one(o.task.answer_latex_lv)}\n  стало: ${one(r.c)} => ${one(r.a)}`);
}
if (!APPLY) { console.log(`\nСухой прогон, база не тронута. Превью: ${join(STATE, 'preview.html')}`); await exitSafely(0); }

/* ── Запись ─────────────────────────────────────────────────────────────── */
const snapDir = join(ROOT, 'docs/backup/snapshots');
mkdirSync(snapDir, { recursive: true });
const snap = join(snapDir, `replace-cw-${batch}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`);
writeFileSync(snap, JSON.stringify({ batch, old, rows, items, state }, null, 1) + '\n');
console.log(`\nснимок: ${snap}`);
console.log('Кто открыл работу до замены и сдаст после, у учителя не появится — записывать вечером или в каникулы.');
const published = base.filter(t => t.is_published).length;
const papersBefore = new Map();
for (const [slug, group] of byPaper(old)) papersBefore.set(slug, await store.itemsOfPaper(group[0].item.paper_id));
try {
  await applyReplacements({ old, rowOf, state, save, store, log: console.log });
} catch (e) {
  console.log(`сбой: ${e.message}`);
  console.log('повторите --apply (продолжит с этого места) или --rollback --apply');
  await exitSafely(1);
}

// После записи: состав, тексты и каталог.
const after = [];
for (const [slug, group] of byPaper(old)) {
  const now = await store.itemsOfPaper(group[0].item.paper_id), was = papersBefore.get(slug);
  const shape = list => list.map(i => `${i.id}:${i.part}:${i.position}`).join();
  if (shape(now) !== shape(was)) after.push(`${slug}: состав или порядок изменился`);
  for (const o of group) {
    const item = now.find(i => i.part === o.item.part && i.position === o.item.position);
    if (item?.task_id !== state.map[o.task.id]) after.push(`${slug} № ${o.item.position}: на месте не новое задание`);
  }
}
after.push(...checkInserted(old, rowOf, await store.tasks(Object.values(state.map)), state.map));
const nowPublished = (await fetchAll('tasks?select=id&is_published=eq.true&order=id')).length;
if (nowPublished !== published) after.push(`опубликованных задач каталога было ${published}, стало ${nowPublished}`);
const seenNew = await visibleTaskCount(db.env, Object.values(state.map));
if (seenNew !== old.length) after.push(`посетитель видит новых заданий ${seenNew < 0 ? '? (не удалось проверить)' : seenNew} из ${old.length}`);
const seenOld = await visibleTaskCount(db.env, oldIds);
if (seenOld > 0) after.push(`посетитель ещё видит старых заданий: ${seenOld}`);
if (after.length) await stop(after, 'записано, но проверка нашла расхождения — разберите до следующей пачки');
console.log(`\nГотово: заменено ${old.length}. ${old.map(o => `${o.task.id}→${state.map[o.task.id]}`).join(', ')}`);
console.log(`откат: node scripts/replace-paper-tasks.mjs ${batch} --rollback --apply`);
await exitSafely(0);
