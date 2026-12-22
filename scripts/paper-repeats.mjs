/*
 * Какие задания опубликованных контрольных повторяют задачи каталога. Только чтение.
 *
 *   node scripts/paper-repeats.mjs            список; код 2 — есть явные повторы
 *   node scripts/paper-repeats.mjs --json     то же для других скриптов
 *
 * «Повтор» — то же условие; «похоже» — те же формулы или числа и тот же ответ: среди них бывают
 * и другие вопросы, решает человек. Правила — scripts/lib/repeat-core.mjs.
 */
import { dbContext } from './lib/paper-core.mjs';
import { REPEAT_COLS, buildIndex, findRepeats, repeatText } from './lib/repeat-core.mjs';

const JSON_OUT = process.argv.includes('--json');
const { fetchAll } = await dbContext();
const [tasks, items, papers] = await Promise.all([
  fetchAll(`tasks?select=${REPEAT_COLS}&order=id`),
  fetchAll('exam_paper_items?select=paper_id,task_id,position&order=paper_id,position,id'),
  fetchAll('exam_papers?select=id,slug&kind=eq.cw&is_published=eq.true&order=id'),
]);
const slugOf = new Map(papers.map(p => [p.id, p.slug]));
const byId = new Map(tasks.map(t => [t.id, t]));
const catalog = buildIndex(tasks.filter(t => t.is_published));
const found = [];
let own = 0;
for (const i of items) {
  if (!slugOf.has(i.paper_id)) continue;
  const t = byId.get(i.task_id);
  // Задача каталога, поставленная в работу руками, — не повтор, а она сама.
  if (!t || t.is_published) { own++; continue; }
  const [r] = findRepeats({ c: t.condition_latex_lv || t.condition_latex, a: t.answer_latex_lv || t.answer_latex }, catalog);
  if (r) found.push({ slug: slugOf.get(i.paper_id), position: i.position, task: t.id, catalog: r.id, level: r.level, text: repeatText(r), condition: t.condition_latex_lv });
}
if (JSON_OUT) console.log(JSON.stringify(found));
else {
  found.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
  for (const f of found) console.log(`${f.level === 'error' ? 'ПОВТОР' : 'похоже'} ${f.slug} № ${f.position} (${f.task}): «${String(f.condition).replace(/\s+/g, ' ').slice(0, 160)}»\n    ${f.text}`);
  console.log(`\nработ ${papers.length}; повторов ${found.filter(f => f.level === 'error').length}, похожих ${found.filter(f => f.level === 'warn').length}${own ? `; задач каталога прямо в работах ${own}` : ''}`);
}
process.exitCode = found.some(f => f.level === 'error') ? 2 : 0;
