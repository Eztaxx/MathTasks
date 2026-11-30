/*
 * Дорисовка чертежей, шаг 1: выбрать пачку опубликованных задач без чертежа (инструкция — ../figfill.md).
 *
 *   node .claude/skills/add-tasks/scripts/fig-pick.mjs            замок + пачка из 10 задач, печать условий
 *   node .claude/skills/add-tasks/scripts/fig-pick.mjs --dry      то же без замка и без пачки (посмотреть)
 *   node .claude/skills/add-tasks/scripts/fig-pick.mjs --status   счёт по подтемам и журнал
 *
 * База только читается. Коды выхода: 3 — занято (идёт другой запуск), 4 — кандидатов нет, 5 — очередь полна.
 * Состояние: state/figfill/decisions.json (решение по каждой задаче, чтобы она не возвращалась),
 * state/figfill/log.jsonl, пачка — state/batches/<дата>-f<класс>/meta.json, замок — state/lock-figs.json.
 */
import { existsSync, mkdirSync, appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATE, REST, fetchAll, readJson, writeJson, batchDir, batchIds, lockInfo, takeLock, LOCK_MINUTES } from './common.mjs';
import { CONFIG, inScope, slotsLeft, scoreTask, isDecided, countFailure } from './fig-fill-core.mjs';

async function main() {
  const args = process.argv.slice(2);
  const DRY = args.includes('--dry'), STATUS = args.includes('--status');
  const DIR = join(STATE, 'figfill');
  mkdirSync(DIR, { recursive: true });
  const DEC_FILE = join(DIR, 'decisions.json');
  const flog = e => appendFileSync(join(DIR, 'log.jsonl'), JSON.stringify({ time: new Date().toISOString(), ...e }) + '\n');
  const STORAGE = REST.replace(/\/rest\/v1\/$/, '/storage/v1/object/public/task-images/');

  // Очередь чертежей (и потоков, и дорисовки) и открытые пачки дорисовки
  const decisions = readJson(DEC_FILE, {});
  const lock = lockInfo('figs');
  const live = lock && !lock.stale ? lock.batch : null;
  const queue = [], openIds = new Set();
  for (const b of batchIds()) {
    const list = readJson(join(batchDir(b), 'figs.json'));
    if (Array.isArray(list)) for (const e of list) queue.push(e);
    const meta = readJson(join(batchDir(b), 'meta.json'));
    if (meta?.kind !== 'figfill' || existsSync(join(batchDir(b), 'closed.json'))) continue;
    // открытая пачка без живого замка — запуск умер: закрыть как неудачную, задачи вернутся в отбор (вторая неудача — пропуск)
    if (b !== live && !DRY && !STATUS && lockInfo('figs')?.batch !== b) {   // замок перечитан: пачку могли только что начать
      countFailure(decisions, meta.ids, 'пачка брошена (запуск не закончился)', b, new Date().toISOString());
      writeJson(DEC_FILE, decisions);
      writeJson(join(batchDir(b), 'closed.json'), { abandoned: true, time: new Date().toISOString() });
      flog({ type: 'abandoned', batch: b });
      console.log(`брошенная пачка ${b} закрыта`);
      continue;
    }
    for (const id of meta.ids) openIds.add(id);
  }
  const inQueue = new Set(queue.map(e => e.id));
  const waiting = queue.filter(e => e.status === 'queued');

  if (!STATUS && !DRY && lock && !lock.stale) {
    console.log(`ЗАНЯТО: идёт дорисовка пачки ${lock.batch} (${Math.round(lock.ageMin)} мин из ${LOCK_MINUTES}). Ничего не делаю.`);
    return void (process.exitCode = 3);
  }
  if (!STATUS && waiting.length >= CONFIG.queueMax) {
    console.log(`ОЧЕРЕДЬ ПОЛНА: ${waiting.length} чертежей ждут просмотра владельцем (предел ${CONFIG.queueMax}). Ничего не делаю.`);
    return void (process.exitCode = 5);
  }

  const topics = await fetchAll(`topics?select=id,grade&grade=in.(${CONFIG.grades.join(',')})&order=id`);
  const gradeOf = Object.fromEntries(topics.map(t => [t.id, t.grade]));
  const subs = (await fetchAll(`subtopics?select=id,topic_id,code,title&topic_id=in.(${topics.map(t => t.id).join(',')})&order=id`))
    .filter(s => inScope(s.code)).map(s => ({ ...s, grade: gradeOf[s.topic_id] }));
  const tasks = subs.length ? await fetchAll(`tasks?select=id,subtopic_id,condition_latex,condition_latex_lv,answer_latex,condition_image&is_published=eq.true&subtopic_id=in.(${subs.map(s => s.id).join(',')})&order=id`) : [];

  const bySub = new Map(subs.map(s => [s.id, { ...s, published: 0, attached: 0, queued: 0, cands: [] }]));
  for (const t of tasks) {
    const s = bySub.get(t.subtopic_id);
    s.published++;
    if (t.condition_image) s.attached++;
    else if (waiting.some(e => e.id === t.id) || openIds.has(t.id)) s.queued++;
    else if (!isDecided(decisions[t.id]) && !inQueue.has(t.id)) s.cands.push({ ...t, ...scoreTask(t.condition_latex) });
  }

  if (STATUS) {
    for (const s of [...bySub.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })))
      console.log(`${s.code.padEnd(7)} опубл. ${String(s.published).padStart(3)}  с чертежом ${String(s.attached).padStart(3)}  в работе ${String(s.queued).padStart(2)}  ещё можно ${String(slotsLeft(s)).padStart(3)}  кандидатов ${String(s.cands.filter(c => c.score > 0).length).padStart(3)}  ${s.title.slice(0, 45)}`);
    const dec = Object.values(decisions);
    console.log(`решений: ${dec.length} (привязано ${dec.filter(d => d.status === 'attached').length}, отложено ${dec.filter(d => d.skip === 'held').length}, пропуск ${dec.filter(d => d.status === 'skip' && d.skip !== 'held').length}, в очереди ${dec.filter(d => d.status === 'queued').length}); ждут просмотра ${waiting.length}`);
    console.log(lock ? `замок: пачка ${lock.batch}, ${Math.round(lock.ageMin)} мин${lock.stale ? ' (брошен)' : ''}` : 'замка нет');
    const logFile = join(DIR, 'log.jsonl');
    if (existsSync(logFile)) for (const l of readFileSync(logFile, 'utf8').trim().split(/\r?\n/).slice(-8)) console.log('  ' + l);
    return void (process.exitCode = 0);
  }

  // Класс по порядку из настроек: первый, где есть подтема с местом и кандидатами с оценкой > 0
  let picked = [], grade = null;
  for (const g of CONFIG.grades) {
    const pool = [];
    for (const s of [...bySub.values()].filter(s => s.grade === g)) {
      const left = slotsLeft(s);
      if (left) pool.push(...s.cands.filter(c => c.score > 0).sort((a, b) => b.score - a.score || a.id - b.id).slice(0, left).map(c => ({ ...c, sub: s })));
    }
    if (!pool.length) continue;
    // самые нужные — первыми; не больше 5 из одной подтемы, чтобы пачка не была однообразной
    pool.sort((a, b) => b.score - a.score || a.id - b.id);
    const perSub = {};
    for (const c of pool) { if (picked.length >= CONFIG.batchSize) break; if ((perSub[c.sub.id] = (perSub[c.sub.id] || 0) + 1) <= 5) picked.push(c); }
    grade = g; break;
  }
  if (!picked.length) { console.log('КАНДИДАТОВ НЕТ: во всех подтемах достигнута доля или подходящих задач не осталось.'); return void (process.exitCode = 4); }

  // Старый файл task-<id>-v1.svg в бакете (снятый раньше чертёж) — figs.mjs --attach принял бы его как свой: такие пропускаем
  const stale = [];
  for (const c of picked) {
    const r = await fetch(STORAGE + `condition/task-${c.id}-v1.svg`, { method: 'HEAD' }).catch(() => null);
    if (r?.ok) stale.push(c.id);
    else if (!r || r.status !== 400 && r.status !== 404) { console.log(`#${c.id}: бакет не ответил (${r?.status ?? 'сеть'}) — в этот раз не беру`); c.unsure = true; }
  }
  if (stale.length) {
    if (!DRY) {
      for (const id of stale) decisions[id] = { status: 'skip', skip: 'unsupported', why: 'в бакете уже лежит task-<id>-v1.svg', date: new Date().toISOString() };
      writeJson(DEC_FILE, decisions);
    }
    console.log(`пропущены (в бакете старый файл): ${stale.join(', ')}`);
  }
  picked = picked.filter(c => !stale.includes(c.id) && !c.unsure);
  if (!picked.length) { console.log('КАНДИДАТОВ НЕТ в этой пачке — следующий запуск возьмёт другие.'); return void (process.exitCode = 4); }

  const pad = n => String(n).padStart(2, '0'), now = new Date();
  let batch = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}-f${grade}`;
  while (existsSync(batchDir(batch))) batch += 'x';
  if (!DRY) {
    const again = lockInfo('figs');   // мог начаться другой запуск, пока шли запросы
    if (again && !again.stale) { console.log(`ЗАНЯТО: только что начата пачка ${again.batch}. Ничего не делаю.`); return void (process.exitCode = 3); }
    mkdirSync(batchDir(batch), { recursive: true });
    takeLock(batch, 'figs');
    writeJson(join(batchDir(batch), 'meta.json'), { kind: 'figfill', grade, ids: picked.map(c => c.id), createdAt: now.toISOString() });
    flog({ type: 'pick', batch, grade, ids: picked.map(c => c.id) });
  }
  console.log(`${DRY ? 'СУХОЙ ПРОГОН, пачка была бы' : 'ПАЧКА'} ${batch}: ${grade} класс, задач ${picked.length}; ждут просмотра ${waiting.length} из ${CONFIG.queueMax}`);
  for (const c of picked) {
    console.log(`\n#${c.id}  ${c.sub.code} ${c.sub.title}  | точек ${c.pts}, оценка ${c.score}${c.plus.length ? ', нужен: ' + c.plus.join(', ') : ''}${c.minus.length ? ', осторожно: ' + c.minus.join(', ') : ''}`);
    console.log('RU: ' + c.condition_latex);
    console.log('LV: ' + c.condition_latex_lv);
    console.log('Ответ: ' + c.answer_latex);
  }
  if (!DRY) console.log(`\nДальше: файл specs.mjs в своём scratchpad (формат — figfill.md), затем\n  node .claude/skills/add-tasks/scripts/fig-check.mjs ${batch} <путь к specs.mjs>`);
}
await main();
