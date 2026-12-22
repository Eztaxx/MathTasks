/* Перегруппировка Vispārīgais līmenis (grade 10): 7 прикладных тем → 14
 * математических, контрольные — по новым темам. Таблица и правила —
 * scripts/lib/regroup-plan.mjs, её проверки — tests/regroup-visparigais.test.js.
 *
 *   node scripts/regroup-visparigais.mjs                 сухой прогон: проверки и план
 *   node scripts/regroup-visparigais.mjs --apply         запись (снимок → темы → подтемы →
 *                                                        задачи → новые работы → снять старые)
 *   node scripts/regroup-visparigais.mjs --redirects     пары старый → новый адрес для
 *                                                        public/data/slug-redirects.json (печать)
 *   node scripts/regroup-visparigais.mjs --redirects --write   то же, с записью в файл
 *   node scripts/regroup-visparigais.mjs --rollback <снимок.json> [--apply]   откат
 *
 * Что меняется в базе:
 *   topics     — 7 новых строк; у 358–364 название, описание, слаг, номер, раздел;
 *   subtopics  — topic_id, position, code, slug (хвост-код); id и названия те же;
 *   tasks      — topic_id задач перенесённых подтем; у заданий контрольных ещё
 *                topic_id и префикс названия («KD 10.6 A: …»);
 *   exam_papers и связки — новые работы по новым темам; 16 старых снимаются с
 *                публикации (не удаляются: на них ссылаются сдачи учеников).
 * Что не трогает: тексты и ответы задач, subtopic_id, student_progress,
 * cw_submissions. Номера задач в темах после переноса пересчитывает
 * scripts/renumber-tasks.mjs.
 *
 * Повторный запуск безопасен: каждая запись ставит целевое значение, уже
 * сделанное пропускается. Перед записью снимок — docs/backup/snapshots/
 * (в git не попадает); по нему --rollback возвращает прежнее.
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fetchAll } from './lib/fetch-all.mjs';
import {
  TOPICS, OLD_TOPICS, SUB_ID, SUBJECT, GRADE, OLD_PAPERS, checkPlan, subtopicTargets, slugWithCode,
  planPapers, taskPrefix, retitle, foreignItems,
} from './lib/regroup-plan.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const REDIRECTS = argv.includes('--redirects');
const WRITE = argv.includes('--write');
const ROLLBACK = argv.includes('--rollback') ? argv[argv.indexOf('--rollback') + 1] : null;
if (argv.includes('--rollback') && (!ROLLBACK || ROLLBACK.startsWith('--'))) {
  console.error('--rollback: укажите файл снимка (docs/backup/snapshots/regroup-visp-….json)');
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(join(ROOT, '.env'), 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#'))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
);
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!KEY || !env.SUPABASE_URL) { console.error('нет SUPABASE_URL или SUPABASE_SERVICE_ROLE_KEY в .env'); process.exit(1); }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
const getAll = path => fetchAll(env.SUPABASE_URL + '/rest/v1/' + path, H);
const q = v => encodeURIComponent(v);

async function rest(path, { method = 'GET', body, prefer = 'return=minimal' } = {}) {
  const res = await fetch(env.SUPABASE_URL + '/rest/v1/' + path, {
    method,
    headers: { ...H, 'Content-Type': 'application/json', Prefer: prefer },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

async function inPool(items, size, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const k = next++; await fn(items[k], k); }
  }));
}

const fail = problems => {
  console.error(`\nОСТАНОВКА — ${problems.length} проблем(ы), в базу ничего не записано:`);
  for (const p of problems.slice(0, 60)) console.error('  - ' + p);
  process.exit(2);
};

/* ── Чтение ─────────────────────────────────────────────────────────────── */

/* Подтема задания контрольной — из папок запусков add-papers (paper.mjs: поле sub),
   по названию задания без префикса. Берём запуск, который дошёл до публикации. */
async function runSubtopics() {
  const dir = join(ROOT, '.claude/skills/add-papers/state/runs');
  const bySlug = new Map();
  if (!existsSync(dir)) return bySlug;
  for (const run of readdirSync(dir).sort()) {
    const meta = join(dir, run, 'meta.json');
    const paper = join(dir, run, 'paper.mjs');
    if (!existsSync(meta) || !existsSync(paper)) continue;
    const m = JSON.parse(readFileSync(meta, 'utf8'));
    if (m.grade !== GRADE || !OLD_PAPERS.some(p => p.slug === m.slug)) continue;
    const published = existsSync(join(dir, run, 'state', 'published.json'));
    if (bySlug.has(m.slug) && !published) continue;
    const list = (await import(pathToFileURL(paper).href)).default;
    bySlug.set(m.slug, new Map(list.map(x => [String(x.title).trim(), x.sub])));
  }
  return bySlug;
}

const bare = title => String(title || '').replace(/^[^:]*:\s*/, '').trim();

async function load() {
  const topics = await getAll(`topics?select=id,title,title_lv,description,description_lv,slug,grade,position,subject_id&grade=eq.${GRADE}&order=id`);
  const tids = topics.map(t => t.id).join(',');
  const [subs, tasks, topicSlugs, subSlugs, papers, items, subjects] = await Promise.all([
    getAll(`subtopics?select=id,topic_id,code,slug,position&topic_id=in.(${tids})&order=id`),
    getAll(`tasks?select=id,topic_id,subtopic_id,is_published,position,title,title_lv&topic_id=in.(${tids})&order=id`),
    getAll('topics?select=id,slug&order=id'),
    getAll('subtopics?select=id,slug&order=id'),
    getAll('exam_papers?select=id,slug,is_published,kind&order=id'),
    getAll('exam_paper_items?select=paper_id,task_id,position&order=id'),
    getAll('subjects?select=id,slug&order=id'),
  ]);
  return { topics, subs, tasks, topicSlugs, subSlugs, papers, items, subjects };
}

/* ── Расчёт ─────────────────────────────────────────────────────────────── */

function compute(state, runSubs) {
  const problems = checkPlan();
  const { topics, subs, tasks, topicSlugs, subSlugs, papers, items, subjects } = state;
  // id разделов в таблице плана зашиты — сверяем со слагами в базе.
  for (const [slug, id] of Object.entries(SUBJECT)) {
    const row = subjects.find(s => s.id === id);
    if (!row || row.slug !== slug) problems.push(`раздел ${slug}: в базе под id ${id} ${row ? row.slug : 'ничего нет'}`);
  }
  const topicById = new Map(topics.map(t => [t.id, t]));

  // Темы: у каждой из 14 — id (старый, уже созданный или null — создать).
  const topicIds = TOPICS.map(t => {
    if (t.reuse) return t.reuse;
    const own = topics.find(x => x.slug === t.slug);
    return own ? own.id : null;
  });
  for (const t of TOPICS.filter(x => x.reuse)) {
    const row = topicById.get(t.reuse);
    if (!row) problems.push(`нет темы id ${t.reuse}`);
    else if (![OLD_TOPICS[t.reuse], t.slug].includes(row.slug)) problems.push(`у темы ${t.reuse} неожиданный слаг ${row.slug}`);
  }
  const known = new Set(topicIds.filter(Boolean));
  for (const t of topics) if (!known.has(t.id)) problems.push(`в ${GRADE} классе лишняя тема ${t.id} ${t.slug}`);
  TOPICS.forEach((t, i) => {
    const clash = topicSlugs.find(x => x.slug === t.slug && x.id !== topicIds[i]);
    if (clash) problems.push(`слаг темы ${t.slug} занят темой ${clash.id}`);
  });

  // Подтемы.
  const targets = subtopicTargets();
  const subById = new Map(subs.map(s => [s.id, s]));
  const wanted = new Set(Object.values(SUB_ID));
  for (const s of subs) if (!wanted.has(s.id)) problems.push(`лишняя подтема ${s.id} ${s.code} в ${GRADE} классе`);
  const subPlan = [];
  for (const tg of targets) {
    const s = subById.get(tg.id);
    if (!s) { problems.push(`нет подтемы ${tg.oldCode} (id ${tg.id})`); continue; }
    if (![tg.oldCode, tg.code].includes(s.code)) { problems.push(`у подтемы ${tg.id} код ${s.code}, ждали ${tg.oldCode} или ${tg.code}`); continue; }
    let slug, oldSlug;
    try {
      slug = slugWithCode(s.slug, s.code, tg.code);
      oldSlug = slugWithCode(s.slug, s.code, tg.oldCode);
    } catch (e) { problems.push(e.message); continue; }
    const clash = subSlugs.find(x => x.slug === slug && x.id !== s.id);
    if (clash) problems.push(`слаг подтемы ${slug} занят подтемой ${clash.id}`);
    subPlan.push({ ...tg, row: s, slug, oldSlug });
  }

  // Задачи без подтемы — только черновики заданий контрольных.
  const inPaper = new Set(items.map(i => i.task_id));
  for (const t of tasks) {
    if (t.subtopic_id != null) continue;
    if (t.is_published) problems.push(`опубликованная задача ${t.id} без подтемы`);
    else if (!inPaper.has(t.id)) problems.push(`черновик ${t.id} без подтемы не входит ни в одну работу`);
  }

  // Контрольные.
  const taskById = new Map(tasks.map(t => [t.id, t]));
  const paperBySlug = new Map(papers.map(p => [p.slug, p]));
  const oldPapers = OLD_PAPERS.map(rule => {
    const p = paperBySlug.get(rule.slug);
    if (!p) return { slug: rule.slug, items: [] };
    const subMap = runSubs.get(rule.slug);
    if (rule.split === 'sub' && !subMap) problems.push(`${rule.slug}: нет папки запуска add-papers с подтемами заданий`);
    return {
      id: p.id, slug: p.slug, published: p.is_published,
      items: items.filter(i => i.paper_id === p.id).map(i => {
        const task = taskById.get(i.task_id);
        if (!task) problems.push(`${rule.slug}: задание ${i.task_id} не в ${GRADE} классе`);
        return { task: i.task_id, position: i.position, sub: subMap?.get(bare(task?.title_lv || task?.title)) ?? null };
      }),
    };
  });
  const paperPlan = planPapers(oldPapers);
  problems.push(...paperPlan.problems);
  for (const p of paperPlan.papers) {
    const row = paperBySlug.get(p.slug);
    if (row && row.kind !== 'cw') problems.push(`слаг ${p.slug} занят работой другого вида`);
    p.id = row?.id ?? null;
  }
  for (const f of foreignItems(paperPlan.papers.filter(p => p.id), items, paperPlan.taskTopic.keys())) {
    problems.push(`${f.slug}: в работе уже другие задания (${f.tasks.join(', ')}) — повторный перенос вернул бы заменённые`);
  }
  // Задание → { тема, вариант } для префикса названия.
  const taskVariant = new Map();
  for (const p of paperPlan.papers) for (const t of p.items) taskVariant.set(t, { t: p.topicIndex, v: p.variant });
  // Тему и название меняем только у черновиков-заданий работы, не у задач каталога.
  for (const id of taskVariant.keys()) {
    const task = taskById.get(id);
    if (task && (task.subtopic_id != null || task.is_published)) problems.push(`задание ${id} работы — задача каталога, а не черновик работы`);
  }

  return { problems, topicIds, subPlan, oldPapers, paperPlan, taskVariant, taskById };
}

/* Незавершённые запуски потоков: вставлены, но не опубликованы и не закрыты.
   Их задачи несут topic_id момента выбора и после переноса не опубликуются. */
function unfinishedRuns() {
  const found = [];
  for (const base of ['.claude', '.agents']) {
    const sets = [[join(ROOT, base, 'skills/add-tasks/state/batches'), d => d], [join(ROOT, base, 'skills/add-papers/state/runs'), d => join(d, 'state')]];
    for (const [dir, stateOf] of sets) {
      if (!existsSync(dir)) continue;
      for (const run of readdirSync(dir)) {
        const st = stateOf(join(dir, run));
        if (existsSync(join(st, 'inserted.json')) && !existsSync(join(st, 'published.json')) && !existsSync(join(st, 'finished.json'))) {
          found.push(`${base}: ${run}`);
        }
      }
    }
  }
  return found;
}

/* На время записи — замки потоков 10 класса и общего потока: pick.mjs обоих
   скиллов увидит «ЗАНЯТО». Снимаются при выходе. */
const heldLocks = [];
const OWN_LOCK = 'regroup-visparigais';
function takeLocks() {
  for (const base of ['.claude', '.agents']) {
    for (const skill of ['add-tasks', 'add-papers']) {
      const dir = join(ROOT, base, 'skills', skill, 'state');
      if (!existsSync(dir)) continue;
      for (const key of ['10', 'all']) {
        const file = join(dir, `lock-${key}.json`);
        if (existsSync(file)) {
          let own = false;
          try { own = JSON.parse(readFileSync(file, 'utf8')).batch === OWN_LOCK; } catch { /* чужой */ }
          if (!own) continue;
        }
        writeFileSync(file, JSON.stringify({ batch: OWN_LOCK, run: OWN_LOCK, stream: key, startedAt: new Date().toISOString(), pid: process.pid }));
        heldLocks.push(file);
      }
    }
  }
}
process.on('exit', () => { for (const f of heldLocks) { try { unlinkSync(f); } catch { /* уже снят */ } } });
// Ctrl+C или закрытие окна: событие exit без этого не наступает, замки остались бы.
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(130));

function locks() {
  const found = [];
  for (const base of ['.claude', '.agents']) {
    for (const skill of ['add-tasks', 'add-papers']) {
      const dir = join(ROOT, base, 'skills', skill, 'state');
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir)) {
        if (!/^lock.*\.json$/.test(f)) continue;
        // Свой замок, брошенный прерванным запуском, — не помеха повтору.
        try { if (JSON.parse(readFileSync(join(dir, f), 'utf8')).batch === OWN_LOCK) continue; } catch { /* битый — считаем чужим */ }
        found.push(`${base}/skills/${skill}/state/${f}`);
      }
    }
  }
  return found;
}

const countPublished = tasks => {
  const by = new Map();
  for (const t of tasks) if (t.is_published && t.subtopic_id != null) by.set(t.subtopic_id, (by.get(t.subtopic_id) || 0) + 1);
  return by;
};

/* ── Переадресации ──────────────────────────────────────────────────────── */

function redirectsOf(plan) {
  const topic = {};
  for (const t of TOPICS) if (t.reuse) topic[OLD_TOPICS[t.reuse]] = t.slug;
  const subtopic = {};
  for (const s of plan.subPlan) if (s.oldSlug !== s.slug) subtopic[s.oldSlug] = s.slug;
  return { topic, subtopic, paper: plan.paperPlan.redirects };
}

function writeRedirects(pairs) {
  const file = join(ROOT, 'public/data/slug-redirects.json');
  const data = JSON.parse(readFileSync(file, 'utf8'));
  let added = 0;
  for (const table of ['topic', 'subtopic', 'paper']) {
    data[table] = data[table] || {};
    for (const [from, to] of Object.entries(pairs[table])) {
      if (data[table][from] !== to) added++;
      data[table][from] = to;
    }
  }
  writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
  console.log(`slug-redirects.json: записано, новых или изменённых пар ${added}`);
}

/* ── Откат ──────────────────────────────────────────────────────────────── */

const ORIGINAL_SLUGS = new Set(Object.values(OLD_TOPICS));
/** База ещё не тронута: старые слаги тем, ни одной новой темы, у подтем старые коды. */
function isOriginal(state) {
  const codeOf = new Map(Object.entries(SUB_ID).map(([code, id]) => [id, code]));
  return state.topics.length === 7 && state.topics.every(t => ORIGINAL_SLUGS.has(t.slug))
    && state.subs.every(s => codeOf.get(s.id) === s.code);
}
const snapshotIsOriginal = snap => Array.isArray(snap.topics) && snap.topics.length === 7 && snap.topics.every(t => ORIGINAL_SLUGS.has(t.slug));

async function rollback(file) {
  const snap = JSON.parse(readFileSync(file, 'utf8'));
  if (!snapshotIsOriginal(snap)) {
    console.error('Этот снимок сделан с уже частично перенесённой базы — откат по нему ничего не вернёт. Нужен первый снимок regroup-visp-….json.');
    process.exit(2);
  }
  const state = await load();
  const newTopicSlugs = TOPICS.filter(t => !t.reuse).map(t => t.slug);
  const createdTopics = state.topicSlugs.filter(x => newTopicSlugs.includes(x.slug) && !snap.topics.some(t => t.id === x.id));
  const snapPaperIds = new Set(snap.oldPapers.map(p => p.id));
  const plannedSlugs = new Set(snap.newPaperSlugs);
  const createdPapers = state.papers.filter(p => plannedSlugs.has(p.slug) && !snapPaperIds.has(p.id));
  const foreign = foreignItems(createdPapers, state.items, snap.tasks.map(t => t.id));
  if (foreign.length) {
    console.error('Откат остановлен: в новых работах есть задания, которых не было до переноса, — удаление работ их потеряет.');
    for (const f of foreign) console.error(`  ${f.slug}: ${f.tasks.join(', ')}`);
    process.exit(2);
  }
  const taskNow = new Map(state.tasks.map(t => [t.id, t]));
  const taskFix = snap.tasks.filter(t => {
    const now = taskNow.get(t.id);
    return now && (now.topic_id !== t.topic_id || now.title !== t.title || now.title_lv !== t.title_lv);
  });
  // Задачи, ушедшие в новые темы, в state.tasks тоже есть: load() читает все темы 10 класса.
  console.log(`Откат по ${file}:`);
  console.log(`  темы: вернуть ${snap.topics.length}, удалить созданные ${createdTopics.map(t => t.slug).join(', ') || '—'}`);
  console.log(`  подтемы: вернуть ${snap.subs.length}; задачи: вернуть тему или название у ${taskFix.length}`);
  console.log(`  работы: удалить новые ${createdPapers.length}, опубликовать снова ${snap.oldPapers.filter(p => p.is_published).length}`);
  if (!APPLY) { console.log('\nСухой прогон. Запись: добавьте --apply.'); return; }

  for (const t of snap.topics) {
    const { id, title, title_lv, description, description_lv, slug, position, subject_id } = t;
    await rest(`topics?id=eq.${id}`, { method: 'PATCH', body: { title, title_lv, description, description_lv, slug, position, subject_id } });
  }
  await inPool(snap.subs, 6, s => rest(`subtopics?id=eq.${s.id}`, { method: 'PATCH', body: { topic_id: s.topic_id, position: s.position, code: s.code, slug: s.slug } }));
  // Задачи подтем — и те, что появились после снимка: тема по подтеме.
  await inPool(snap.subs, 6, s => rest(`tasks?subtopic_id=eq.${s.id}&topic_id=neq.${s.topic_id}`, { method: 'PATCH', body: { topic_id: s.topic_id } }));
  await inPool(taskFix, 8, t => rest(`tasks?id=eq.${t.id}`, { method: 'PATCH', body: { topic_id: t.topic_id, title: t.title, title_lv: t.title_lv } }));
  const republish = snap.oldPapers.filter(p => p.is_published).map(p => p.id);
  if (republish.length) await rest(`exam_papers?id=in.(${republish.join(',')})`, { method: 'PATCH', body: { is_published: true } });
  if (createdPapers.length) await rest(`exam_papers?id=in.(${createdPapers.map(p => p.id).join(',')})`, { method: 'DELETE' });
  for (const t of createdTopics) {
    const [left] = await Promise.all([rest(`tasks?select=id&topic_id=eq.${t.id}&limit=1`, { prefer: '' })]);
    const subsLeft = await rest(`subtopics?select=id&topic_id=eq.${t.id}&limit=1`, { prefer: '' });
    if ((left || []).length || (subsLeft || []).length) { console.error(`  тема ${t.slug} не пуста — не удаляю`); continue; }
    await rest(`topics?id=eq.${t.id}`, { method: 'DELETE' });
  }
  console.log('Откат записан. Номера задач: node scripts/renumber-tasks.mjs, затем с --apply.');
}

/* ── Главное ────────────────────────────────────────────────────────────── */

if (ROLLBACK) {
  await rollback(ROLLBACK);
  process.exit(0);
}

console.log('Чтение базы…');
const runSubs = await runSubtopics();
const state = await load();
const plan = compute(state, runSubs);

if (REDIRECTS) {
  if (plan.problems.length) fail(plan.problems);
  // После переноса старый слаг подтемы по новому не восстановить (см. slugWithCode).
  const done = plan.subPlan.filter(s => s.row.code !== s.oldCode);
  if (done.length) fail([`перенос уже сделан у ${done.length} подтем: пары считаются только до него — они уже в slug-redirects.json`]);
  const pairs = redirectsOf(plan);
  console.log(JSON.stringify(pairs, null, 2));
  console.log(`\nтем ${Object.keys(pairs.topic).length}, подтем ${Object.keys(pairs.subtopic).length}, работ ${Object.keys(pairs.paper).length}`);
  if (WRITE) writeRedirects(pairs);
  process.exit(0);
}

const lockFiles = locks();
if (lockFiles.length) plan.problems.push(`идёт запуск потока задач или контрольных: ${lockFiles.join(', ')}`);
const pending = unfinishedRuns();
if (pending.length) plan.problems.push(`незавершённые запуски потоков: ${pending.join(', ')}`);
if (plan.problems.length) fail(plan.problems);

const before = countPublished(state.tasks);
const totalBefore = [...before.values()].reduce((a, b) => a + b, 0);

// План на экран.
console.log(`\nТемы (${TOPICS.length}):`);
TOPICS.forEach((t, i) => {
  const id = plan.topicIds[i];
  const row = state.topics.find(x => x.id === id);
  console.log(`  ${String(i + 1).padStart(2)}. ${id ? 'id ' + id : 'новая '} ${row && row.slug !== t.slug ? row.slug + ' → ' : ''}${t.slug} — ${t.title_lv} (${t.subs.length} подтем)`);
});
const moved = plan.subPlan.filter(s => s.row.topic_id !== plan.topicIds[s.topicIndex] || s.row.code !== s.code || s.row.position !== s.position || s.row.slug !== s.slug);
console.log(`\nПодтемы: ${plan.subPlan.length}, меняются ${moved.length}`);
for (const s of moved) console.log(`  ${s.row.code.padEnd(8)} → ${s.code.padEnd(8)} ${s.row.slug === s.slug ? '' : s.slug}`);
const taskMoves = state.tasks.filter(t => {
  if (t.subtopic_id != null) {
    const s = plan.subPlan.find(x => x.id === t.subtopic_id);
    return s && t.topic_id !== plan.topicIds[s.topicIndex];
  }
  const tv = plan.taskVariant.get(t.id);
  return tv && t.topic_id !== plan.topicIds[tv.t];
});
console.log(`\nЗадачи: опубликовано ${totalBefore}; меняют тему ${taskMoves.length} (новые темы получат id при записи — для них счёт по нынешней теме)`);
console.log(`\nНовые контрольные (${plan.paperPlan.papers.length}):`);
for (const p of plan.paperPlan.papers) console.log(`  ${p.id ? 'есть ' : 'новая'} ${p.slug} — ${p.items.length} заданий, ${p.minutes} мин`);
const toHide = plan.oldPapers.filter(p => p.published);
console.log(`\nСнять с публикации старые работы: ${toHide.length}`);
console.log(`Переадресации работ: ${Object.keys(plan.paperPlan.redirects).length}`);

if (!APPLY) {
  console.log('\nСухой прогон: в базу ничего не записано. Запись: --apply');
  process.exit(0);
}

/* ── Запись ─────────────────────────────────────────────────────────────── */

/* Снимок — только с исходной базы. Повторный запуск после обрыва берёт
   первый снимок: снимок полупереехавшей базы откатил бы «в никуда». */
const snapDir = join(ROOT, 'docs/backup/snapshots');
mkdirSync(snapDir, { recursive: true });
let snapFile;
if (isOriginal(state)) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  snapFile = join(snapDir, `regroup-visp-${stamp}.json`);
} else {
  // Последний снимок исходной базы (после цикла «перенос → откат → перенос» — свежий).
  const first = readdirSync(snapDir).filter(f => /^regroup-visp-.*\.json$/.test(f)).sort().reverse()
    .map(f => join(snapDir, f)).find(f => snapshotIsOriginal(JSON.parse(readFileSync(f, 'utf8'))));
  if (!first) fail(['база уже частично перенесена, а снимка исходного состояния нет в docs/backup/snapshots']);
  snapFile = first;
  console.log(`\nПовторный запуск: база уже частично перенесена, снимок — прежний ${snapFile}`);
}
takeLocks();
if (!existsSync(snapFile)) writeFileSync(snapFile, JSON.stringify({
  made: new Date().toISOString(),
  topics: state.topics,
  subs: state.subs,
  tasks: state.tasks.map(({ id, topic_id, position, title, title_lv }) => ({ id, topic_id, position, title, title_lv })),
  oldPapers: plan.oldPapers.filter(p => p.id).map(p => ({ id: p.id, slug: p.slug, is_published: p.published })),
  newPaperSlugs: plan.paperPlan.papers.map(p => p.slug),
}, null, 1));
console.log(`Снимок: ${snapFile}`);

// 1. Темы.
for (let i = 0; i < TOPICS.length; i++) {
  const t = TOPICS[i];
  const body = {
    title: t.title, title_lv: t.title_lv, description: t.description, description_lv: t.description_lv,
    slug: t.slug, position: i + 1, subject_id: t.subject, grade: GRADE,
  };
  if (plan.topicIds[i]) {
    await rest(`topics?id=eq.${plan.topicIds[i]}`, { method: 'PATCH', body });
  } else {
    const [row] = await rest('topics', { method: 'POST', body, prefer: 'return=representation' });
    plan.topicIds[i] = row.id;
    console.log(`  создана тема ${row.id} ${t.slug}`);
  }
}
console.log('1/5 темы записаны');

// 2. Подтемы и их задачи.
await inPool(plan.subPlan, 4, async s => {
  const tid = plan.topicIds[s.topicIndex];
  await rest(`subtopics?id=eq.${s.id}`, { method: 'PATCH', body: { topic_id: tid, position: s.position, code: s.code, slug: s.slug } });
  await rest(`tasks?subtopic_id=eq.${s.id}&topic_id=neq.${tid}`, { method: 'PATCH', body: { topic_id: tid } });
});
console.log('2/5 подтемы и их задачи записаны');

// 3. Задания контрольных: тема и префикс названия.
const drafts = [...plan.taskVariant.entries()].map(([id, tv]) => {
  const task = plan.taskById.get(id);
  const prefix = taskPrefix(tv.t, tv.v);
  return { id, body: { topic_id: plan.topicIds[tv.t], title: retitle(task.title, prefix), title_lv: retitle(task.title_lv || task.title, prefix) }, task };
}).filter(d => d.task.topic_id !== d.body.topic_id || d.task.title !== d.body.title || d.task.title_lv !== d.body.title_lv);
await inPool(drafts, 8, d => rest(`tasks?id=eq.${d.id}`, { method: 'PATCH', body: d.body }));
console.log(`3/5 задания контрольных: ${drafts.length}`);

// 4. Новые работы: состав, тема, затем публикация.
for (const p of plan.paperPlan.papers) {
  const body = { title: p.title, title_lv: p.title, minutes: p.minutes };
  if (!p.id) {
    const [row] = await rest('exam_papers', {
      method: 'POST', prefer: 'return=representation',
      body: { slug: p.slug, ...body, kind: 'cw', level: null, topic_id: null, parts: [], is_published: false },
    });
    p.id = row.id;
  } else {
    await rest(`exam_papers?id=eq.${p.id}`, { method: 'PATCH', body });
  }
  /* Состав: совпадает — не трогаем; иначе убираем лишнее и дописываем
     остальное поверх (upsert), не опустошая уже опубликованную работу. */
  const have = state.items.filter(i => i.paper_id === p.id).sort((a, b) => a.position - b.position);
  const same = have.length === p.items.length && have.every((i, k) => i.task_id === p.items[k] && i.position === k + 1);
  if (!same) {
    const extra = have.map(i => i.task_id).filter(t => !p.items.includes(t));
    if (extra.length) await rest(`exam_paper_items?paper_id=eq.${p.id}&task_id=in.(${extra.join(',')})`, { method: 'DELETE' });
    await rest('exam_paper_items?on_conflict=paper_id,task_id', {
      method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
      body: p.items.map((task_id, i) => ({ paper_id: p.id, task_id, position: i + 1, part: 1 })),
    });
  }
  const topicId = plan.topicIds[p.topicIndex];
  await rest(`exam_paper_topics?paper_id=eq.${p.id}&topic_id=neq.${topicId}`, { method: 'DELETE' });
  await rest('exam_paper_topics?on_conflict=paper_id,topic_id', {
    method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal', body: { paper_id: p.id, topic_id: topicId },
  });
}
await rest(`exam_papers?id=in.(${plan.paperPlan.papers.map(p => p.id).join(',')})`, { method: 'PATCH', body: { is_published: true } });
console.log(`4/5 новые работы опубликованы: ${plan.paperPlan.papers.length}`);

// 5. Старые работы — снять (не удалять).
const hideIds = plan.oldPapers.filter(p => p.id).map(p => p.id);
await rest(`exam_papers?id=in.(${hideIds.join(',')})&is_published=eq.true`, { method: 'PATCH', body: { is_published: false } });
console.log(`5/5 старые работы сняты: ${hideIds.length}`);

/* ── Проверка после ─────────────────────────────────────────────────────── */

const after = await load();
const problems = [];
const ordered = [...after.topics].sort((a, b) => a.position - b.position);
if (ordered.length !== TOPICS.length) problems.push(`тем ${ordered.length}, ждали ${TOPICS.length}`);
ordered.forEach((t, i) => {
  if (t.position !== i + 1) problems.push(`номера тем не подряд: ${t.slug} — ${t.position}`);
  if (t.slug !== TOPICS[i]?.slug || t.id !== plan.topicIds[i]) problems.push(`на месте ${i + 1} тема ${t.id} ${t.slug}`);
});
const subNow = new Map(after.subs.map(s => [s.id, s]));
if (after.subs.length !== plan.subPlan.length) problems.push(`подтем ${after.subs.length}, ждали ${plan.subPlan.length}`);
for (const s of plan.subPlan) {
  const r = subNow.get(s.id);
  if (!r || r.topic_id !== plan.topicIds[s.topicIndex] || r.position !== s.position || r.code !== s.code || r.slug !== s.slug) {
    problems.push(`подтема ${s.id} (${s.oldCode}) не на месте`);
  }
}
for (const t of after.tasks) {
  if (t.subtopic_id != null && subNow.get(t.subtopic_id)?.topic_id !== t.topic_id) problems.push(`задача ${t.id}: тема не совпадает с темой подтемы`);
  if (t.subtopic_id == null && t.is_published) problems.push(`опубликованная задача ${t.id} без подтемы`);
}
const nowCount = countPublished(after.tasks);
for (const [sub, n] of before) if (nowCount.get(sub) !== n) problems.push(`подтема ${sub}: было ${n} задач, стало ${nowCount.get(sub) || 0}`);
const totalAfter = [...nowCount.values()].reduce((a, b) => a + b, 0);
if (totalAfter !== totalBefore) problems.push(`опубликованных задач было ${totalBefore}, стало ${totalAfter}`);
const papersNow = new Map(after.papers.map(p => [p.id, p]));
for (const p of plan.paperPlan.papers) {
  if (!papersNow.get(p.id)?.is_published) problems.push(`работа ${p.slug} не опубликована`);
  const n = after.items.filter(i => i.paper_id === p.id).length;
  if (n !== p.items.length) problems.push(`в работе ${p.slug} ${n} заданий, ждали ${p.items.length}`);
}
for (const id of hideIds) if (papersNow.get(id)?.is_published) problems.push(`старая работа ${id} всё ещё опубликована`);

if (problems.length) {
  console.error(`\nПРОВЕРКА ПОСЛЕ — ${problems.length} проблем(ы):`);
  for (const p of problems.slice(0, 60)) console.error('  - ' + p);
  console.error(`Повторный запуск с --apply доделает пропущенное; откат: --rollback ${snapFile} --apply`);
  process.exit(2);
}
console.log(`\nГотово: ${TOPICS.length} тем, ${plan.subPlan.length} подтем, опубликованных задач ${totalAfter} (было ${totalBefore}), работ ${plan.paperPlan.papers.length}.`);
console.log('Дальше: node scripts/renumber-tasks.mjs (сухой прогон), затем с --apply.');
