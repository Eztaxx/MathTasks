/*
 * Дорисовка чертежей, шаг 2: проверить решения модели по пачке и поставить чертежи в очередь владельца.
 *
 *   node .claude/skills/add-tasks/scripts/fig-check.mjs <пачка> <путь к specs.mjs>            проверка
 *   node .claude/skills/add-tasks/scripts/fig-check.mjs <пачка> <путь к specs.mjs> --queue    очередь + решения, пачка закрыта
 *   node .claude/skills/add-tasks/scripts/fig-check.mjs <пачка> --failed "причина"            не вышло: пачка закрыта, задачи вернутся в отбор
 *
 * specs.mjs: export default { <id>: { cls: 'need'|'may', fig: G => ({…}) } | { skip: '<код>', why: '…' }, … } —
 * решение по каждой задаче пачки. Условие и ответ берутся из базы (только чтение), не из файла.
 * Очередь — state/batches/<пачка>/figs.json + figs/task-<id>.svg, тот же формат, что у потоков:
 * просмотр и привязка — figs.mjs владельцем (автозапуск figs.mjs не вызывает).
 */
import { existsSync, mkdirSync, writeFileSync, copyFileSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { STATE, ROOT, lib, fetchAll, readJson, writeJson, batchDir, releaseLock } from './common.mjs';
import { decisionProblem, countFailure } from './fig-fill-core.mjs';

async function main() {
  const args = process.argv.slice(2);
  const QUEUE = args.includes('--queue');
  const failedAt = args.indexOf('--failed');
  const [batch, specsArg] = args.filter((a, i) => !a.startsWith('--') && (failedAt < 0 || i !== failedAt + 1));
  const DIR = join(STATE, 'figfill');
  mkdirSync(DIR, { recursive: true });
  const DEC_FILE = join(DIR, 'decisions.json');
  const flog = e => appendFileSync(join(DIR, 'log.jsonl'), JSON.stringify({ time: new Date().toISOString(), ...e }) + '\n');

  const meta = batch ? readJson(join(batchDir(batch), 'meta.json')) : null;
  if (!meta || meta.kind !== 'figfill') { console.log('использование: fig-check.mjs <пачка дорисовки> <specs.mjs> [--queue] | <пачка> --failed "причина"'); return void (process.exitCode = 1); }
  if (existsSync(join(batchDir(batch), 'closed.json'))) { console.log(`пачка ${batch} уже закрыта`); releaseLock(batch); return void (process.exitCode = 0); }
  const decisions = readJson(DEC_FILE, {});
  const now = () => new Date().toISOString();
  const close = info => { writeJson(join(batchDir(batch), 'closed.json'), { ...info, time: now() }); releaseLock(batch); };

  if (failedAt >= 0) {
    const why = String(args[failedAt + 1] || '').trim() || 'без причины';
    // попытка засчитана; вторая неудача — задача больше не берётся
    writeJson(DEC_FILE, countFailure(readJson(DEC_FILE, {}), meta.ids, why, batch, now()));
    close({ failed: why });
    flog({ type: 'failed', batch, why });
    console.log(`пачка ${batch} закрыта как неудачная: ${why}`);
    return void (process.exitCode = 0);
  }
  if (!specsArg) { console.log('нужен путь к specs.mjs'); return void (process.exitCode = 1); }

  const specs = (await import(pathToFileURL(resolve(specsArg)).href + '?t=' + Date.now())).default;
  if (!specs || typeof specs !== 'object') { console.log('specs.mjs: нужен export default { <id>: … }'); return void (process.exitCode = 1); }
  const { checkFig } = await import(pathToFileURL(join(ROOT, 'scripts/lib/fig-core.mjs')).href);
  const figlib = await import(pathToFileURL(join(ROOT, 'scripts/figs/figlib.mjs')).href);
  const rows = Object.fromEntries((await fetchAll(`tasks?select=id,is_published,condition_image,condition_latex,condition_latex_lv,answer_latex&id=in.(${meta.ids.join(',')})&order=id`)).map(r => [r.id, r]));

  const problems = [], results = [];
  for (const k of Object.keys(specs)) if (!meta.ids.includes(Number(k))) problems.push(`#${k}: не из этой пачки`);
  for (const id of meta.ids) {
    const e = specs[id], row = rows[id];
    const p = decisionProblem(e);
    if (p) { problems.push(`#${id}: ${p}`); continue; }
    if (!row) { problems.push(`#${id}: задачи нет в базе`); continue; }
    if ('skip' in e) { results.push({ id, skip: e.skip, why: e.why }); console.log(`#${id}: пропуск (${e.skip}) — ${e.why}`); continue; }
    try {
      const spec = typeof e.fig === 'function' ? e.fig(figlib) : e.fig;
      if (!spec || typeof spec !== 'object' || !spec.pts) { problems.push(`#${id}: fig должна вернуть { pts, draw, given, ask } (return)`); continue; }
      const r = checkFig(spec, { condition: row.condition_latex, conditionLv: row.condition_latex_lv, answer: row.answer_latex, lib });
      if (r.verdict === 'error') { problems.push(`#${id}: чертёж: ${r.errors.join('; ')}`); continue; }
      results.push({ id, cls: e.cls, verdict: r.verdict, review: r.review, svg: r.svg });
      console.log(`#${id}: ${e.cls}, ${r.verdict === 'proved' ? 'доказан' : 'на просмотр — ' + r.review.join('; ')}`);
    } catch (err) { problems.push(`#${id}: fig: ${err.message}`); }
  }
  const figsN = results.filter(r => r.svg).length;
  console.log(`чертежей ${figsN}, пропусков ${results.length - figsN}, ошибок ${problems.length}`);
  if (problems.length) {
    for (const p of problems) console.log('✗ ' + p);
    console.log('исправь specs.mjs и запусти снова; не выходит — у этой задачи { skip: \'failed\', why: \'…\' }');
    return void (process.exitCode = 1);
  }
  if (!QUEUE) { console.log('чисто. Записать: тот же запуск с --queue'); return void (process.exitCode = 0); }

  // Очередь: ещё раз — задача опубликована и чертежа у неё нет (могли привязать, пока шла пачка)
  const dir = batchDir(batch);
  mkdirSync(join(dir, 'figs'), { recursive: true });
  const queue = [];
  for (const r of results) {
    const row = rows[r.id];
    if (r.svg && (!row.is_published || row.condition_image)) { console.log(`#${r.id}: уже не нужен (снята или есть чертёж) — пропуск`); decisions[r.id] = { status: 'skip', skip: 'unsupported', why: 'задача изменилась', batch, date: now() }; continue; }
    if (r.svg) {
      writeFileSync(join(dir, 'figs', `task-${r.id}.svg`), r.svg);
      queue.push({ id: r.id, verdict: r.verdict, review: r.review, status: 'queued', cls: r.cls });
      decisions[r.id] = { status: 'queued', cls: r.cls, batch, date: now() };
    } else decisions[r.id] = { status: 'skip', skip: r.skip, why: r.why, batch, date: now() };
  }
  writeJson(join(dir, 'figs.json'), queue);
  copyFileSync(resolve(specsArg), join(dir, 'specs.mjs'));
  // свежее чтение: пока шла проверка, другой запуск мог записать свои решения — пишем только задачи этой пачки
  writeJson(DEC_FILE, { ...readJson(DEC_FILE, {}), ...Object.fromEntries(meta.ids.filter(id => decisions[id]).map(id => [id, decisions[id]])) });
  close({ queued: queue.map(q => q.id), skipped: results.filter(r => !r.svg).map(r => r.id) });
  flog({ type: 'queued', batch, grade: meta.grade, ids: queue.map(q => q.id), proved: queue.filter(q => q.verdict === 'proved').map(q => q.id), skipped: results.filter(r => !r.svg).map(r => [r.id, r.skip]) });
  console.log(`в очереди на просмотр: ${queue.length}; пропущено: ${results.length - figsN}. Пачка ${batch} закрыта, замок снят.`);
}
await main();
