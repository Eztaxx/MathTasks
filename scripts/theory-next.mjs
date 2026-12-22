/* Очередь конспектов «Теория» (public/data/theory). Правила текста — docs/theory.md.
     node scripts/theory-next.mjs                      — выбрать следующую тему, занять её и напечатать метку запуска
     node scripts/theory-next.mjs --check <метка>      — собрать index.json и проверить конспекты
     node scripts/theory-next.mjs --look               — чертежи темы картинками PNG, чтобы посмотреть глазами
     node scripts/theory-next.mjs --done <метка>       — проверить, закоммитить конспекты темы, снять замок
     node scripts/theory-next.mjs --release <метка> "причина" — бросить тему: черновики убрать в сторону, снять замок
     node scripts/theory-next.mjs --retry <код темы>   — вернуть отложенную тему в очередь
     node scripts/theory-next.mjs --status             — что осталось
   Базу только читает — открытым ключом сайта. Ничего не пушит: выкладка — решение владельца.
   Работает только в ветке theory, чтобы конспекты без просмотра не попали в master. */
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public/data/theory');
const SITE = 'https://mathtasks.lv';
const GRADES = [9, 8, 7]; // порядок классов; 10–12 — когда решит владелец
const HOLD = 90 * 60e3; // дольше запуск не живёт: замок старше — оборванный запуск
const MAX_TRIES = 3;
const SAMPLES = 5;

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trimEnd();
// Состояние — в каталоге git этого дерева: в коммит не попадёт и у каждого дерева своё.
const STATE = path.resolve(ROOT, git('rev-parse', '--git-path', 'theory-queue.json'));
const LOCK = `${STATE}.lock`;
const ASIDE = path.join(path.dirname(STATE), 'theory-drafts');
const REL = 'public/data/theory';
const INDEX = path.join(DIR, 'index.json');
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
const byCode = (a, b) => a.code.localeCompare(b.code, 'en', { numeric: true });
const [, , mode = '', arg = '', why = ''] = process.argv;
const stop = text => { console.log(text); process.exit(0); };
const fail = text => { console.error(text); process.exit(1); };

const state = { tries: {}, why: {}, failed: {}, ...readJson(STATE, {}) };
const save = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 2));

/* Замок: { token, code, subs: [{ id, code }], at }. Нечитаемый (оборвалась
   запись) — тоже замок, его возраст берём у файла: иначе очередь встала бы. */
function readLock(file = LOCK) {
  let at;
  try { at = fs.statSync(file).mtimeMs; } catch { return null; }
  return { token: '', code: '?', subs: [], at, ...readJson(file, {}) };
}
const writeLock = lock => fs.writeFileSync(LOCK, JSON.stringify({ ...lock, at: Date.now() }));
const unlock = () => fs.rmSync(LOCK, { force: true });
function ownLock(lock) {
  if (!lock) fail('Нет занятой темы.');
  if (!arg || arg !== lock.token) fail(`Метка не подходит: тему ${lock.code} держит другой запуск. Ничего не меняй и закончи.`);
  return lock;
}

// Файлы темы: конспекты и чертежи её подтем, больше ничего. Пути — от корня дерева.
const filesOf = subs => subs.flatMap(({ id }) => [`${id}.json`, `${id}.svg`, `${id}-2.svg`]).map(name => `${REL}/${name}`);
const INDEX_REL = `${REL}/index.json`;
const dirty = () => git('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all').split('\0').filter(Boolean).map(line => line.slice(3));
/* Чужое — всё изменённое в дереве, кроме файлов темы: и лишний файл в папке,
   и правка теста, которой запуск «починил» бы себе проверку. */
const foreign = subs => dirty().filter(name => name !== INDEX_REL && !filesOf(subs).includes(name));
const isCommitted = name => git('ls-tree', '--name-only', 'HEAD', '--', name) !== '';

/* Недописанное и лишнее — в сторону, а не в чужой коммит. Не удаляем: вдруг
   пригодится. Дерево theory — только для этой очереди, чужой работы тут нет. */
function setAside(names, label) {
  if (names.length) {
    const target = path.join(ASIDE, `${label}-${Date.now()}`);
    for (const name of names) {
      const from = path.join(ROOT, name);
      if (fs.existsSync(from)) {
        fs.mkdirSync(path.dirname(path.join(target, name)), { recursive: true });
        fs.copyFileSync(from, path.join(target, name));
      }
      git('reset', '-q', 'HEAD', '--', name); // после сорвавшегося коммита файл остаётся в индексе
      if (isCommitted(name)) git('checkout', 'HEAD', '--', name);
      else fs.rmSync(from, { force: true });
    }
    console.log(`Убрано в сторону (${label}): ${names.join(', ')} → ${target}`);
  }
  buildIndex();
}
const setAsideTopic = ({ code, subs }) => setAside(filesOf(subs).filter(name => dirty().includes(name)), code);

function buildIndex() {
  const saved = readJson(INDEX, []);
  const known = Array.isArray(saved) ? [...new Set(saved)] : [];
  const ids = fs.readdirSync(DIR).filter(name => /^\d+\.json$/.test(name)).map(name => Number(name.slice(0, -5)));
  const order = [...known.filter(id => ids.includes(id)), ...ids.filter(id => !known.includes(id)).sort((a, b) => a - b)];
  fs.writeFileSync(INDEX, `[${order.join(', ')}]\n`);
}

async function catalog() {
  const config = await (await fetch(`${SITE}/config.js`, { signal: AbortSignal.timeout(20000) })).text();
  const base = config.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0];
  const key = config.match(/(?:eyJ|sb_publishable_)[\w.-]+/)?.[0];
  if (!base || !key) throw new Error('в config.js сайта не нашёлся адрес базы');
  const get = async query => {
    const response = await fetch(`${base}/rest/v1/${query}`, { headers: { apikey: key }, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`${query.split('?')[0]}: ${response.status}`);
    return response.json();
  };
  const [topics, subs] = await Promise.all([
    get(`topics?select=id,grade,title,title_lv,slug,description_lv&grade=in.(${GRADES})`),
    get('subtopics?select=id,topic_id,code,title,title_lv,slug&limit=1000')
  ]);
  const list = topics
    .filter(topic => !/olimpi/i.test(`${topic.slug} ${topic.title_lv}`))
    .map(topic => {
      const own = subs.filter(sub => sub.topic_id === topic.id && /^\d+\.\d+\.\d+$/.test(sub.code || '')).sort(byCode);
      return { ...topic, subs: own, code: own[0]?.code.split('.').slice(0, 2).join('.') };
    })
    .filter(topic => topic.subs.length)
    .sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade) || byCode(a, b));
  return { get, list };
}

/* Готово то, что закоммичено: недописанные файлы оборванного запуска не считаются. */
const committed = () => new Set(git('ls-tree', '--name-only', 'HEAD', `${REL}/`).split('\n')
  .map(name => Number(name.match(/\/(\d+)\.json$/)?.[1])).filter(Boolean));

function check(lock) {
  writeLock(lock); // запуск жив — срок замка идёт заново
  const problems = [];
  for (const { id, code } of lock.subs) {
    const note = readJson(path.join(DIR, `${id}.json`), null);
    if (!note) problems.push(`${id}.json: нет файла или это не JSON`);
    else if (note.id !== id || note.code !== code) problems.push(`${id}.json: внутри id ${note.id} и код ${note.code}, а подтема — ${id}, ${code}`);
  }
  const other = foreign(lock.subs);
  if (other.length) problems.push(`изменены файлы не этой темы (верни их или убери): ${other.join(', ')}`);
  if (problems.length) { console.log(problems.join('\n')); return false; }
  buildIndex();
  const run = spawnSync('npx vitest run tests/theory.test.js', { cwd: ROOT, encoding: 'utf8', shell: true });
  const out = `${run.stdout}${run.stderr}`.replace(/\x1b\[[0-9;]*m/g, '');
  if (run.status !== 0) {
    console.log(out.split('\n').filter(line => /FAIL|Error|×|expected|received|^\s*[-+] /i.test(line)).slice(0, 40).join('\n') || out.slice(-3000));
    return false;
  }
  console.log(out.match(/Tests\s+.*/)?.[0] || 'тесты прошли');
  return true;
}

const deferred = () => Object.entries(state.failed).map(([code, reason]) => `Отложена ${code}: ${reason}`).join('\n');

/* Занять очередь. Старый замок сначала переименовываем: из двух запусков,
   увидевших его одновременно, это удастся одному. */
function acquire(token) {
  const old = readLock();
  if (old && Date.now() - old.at < HOLD) stop(`ЗАНЯТО: идёт запуск по теме ${old.code}`);
  if (old) {
    const taken = `${LOCK}.${token}`;
    try { fs.renameSync(LOCK, taken); } catch { stop('ЗАНЯТО: только что начался другой запуск'); }
    const fresh = Date.now() - readLock(taken).at < HOLD;
    if (fresh) { fs.renameSync(taken, LOCK); stop('ЗАНЯТО: только что начался другой запуск'); }
    fs.rmSync(taken, { force: true });
  }
  try { fs.writeFileSync(LOCK, JSON.stringify({ token, code: '(выбирается)', subs: [], at: Date.now() }), { flag: 'wx' }); }
  catch { stop('ЗАНЯТО: только что начался другой запуск'); }
}

const main = async () => {
  const branch = git('branch', '--show-current');
  if (branch !== 'theory' && mode !== '--status') fail(`Ветка «${branch}», а нужна theory: конспекты не должны попасть в master без просмотра.`);
  if (mode !== '--status' && fs.existsSync(path.resolve(ROOT, git('rev-parse', '--git-path', 'MERGE_HEAD')))) fail('В ветке theory не закончено слияние — нужна основная сессия.');
  const lock = readLock();

  if (mode === '--check') process.exit(check(ownLock(lock)) ? 0 : 1);

  if (mode === '--look') {
    const { default: sharp } = await import('sharp');
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'theory-'));
    const files = fs.readdirSync(DIR).filter(name => name.endsWith('.svg') && (!lock || lock.subs.some(sub => sub.id === parseInt(name, 10))));
    for (const name of files) {
      const png = path.join(out, name.replace('.svg', '.png'));
      await sharp(path.join(DIR, name), { density: 144 }).flatten({ background: '#fff' }).png().toFile(png);
      console.log(png);
    }
    stop(files.length ? 'Открой каждый файл инструментом Read.' : 'чертежей нет');
  }

  if (mode === '--release') {
    ownLock(lock);
    setAside(foreign(lock.subs), 'лишнее');
    setAsideTopic(lock);
    state.why[lock.code] = why || 'без причины';
    save();
    unlock();
    stop(`Тема ${lock.code} брошена (попытка ${state.tries[lock.code] || 1} из ${MAX_TRIES}), замок снят.`);
  }

  if (mode === '--retry') {
    if (!state.failed[arg]) fail(`Темы ${arg} нет среди отложенных.`);
    delete state.failed[arg];
    delete state.tries[arg];
    save();
    stop(`Тема ${arg} снова в очереди.`);
  }

  if (mode === '--done') {
    ownLock(lock);
    if (!check(lock)) fail('Проверка не прошла, коммита нет.');
    const paths = [...filesOf(lock.subs), INDEX_REL].filter(name => dirty().includes(name));
    if (paths.length) { // пусто — прошлый --done оборвался уже после коммита
      git('add', '--', ...paths);
      git('commit', '-m', `Теория: конспекты темы ${lock.code}\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`, '--', ...paths);
    }
    delete state.tries[lock.code];
    delete state.why[lock.code];
    save();
    unlock();
    stop(`Тема ${lock.code} закоммичена в ветку theory: ${git('log', '-1', '--format=%h')}`);
  }

  if (mode === '--status') {
    const { list } = await catalog();
    const done = committed();
    const open = list.filter(topic => topic.subs.some(sub => !done.has(sub.id)) && !state.failed[topic.code]);
    console.log(`Готово конспектов: ${done.size}. Осталось тем: ${open.length} из ${list.length}: ${open.map(topic => topic.code).join(', ')}`);
    if (deferred()) console.log(deferred());
    if (branch === 'theory' && dirty().length) console.log(`Не закоммичено: ${dirty().join(', ')}`);
    stop(lock ? `Занята тема ${lock.code}` : 'Замка нет');
  }

  if (mode) fail(`Неизвестный ключ ${mode}`);

  const token = randomBytes(3).toString('hex');
  acquire(token);
  // Убитый git оставляет index.lock, и без людей очередь встала бы. Замок темы наш — старше 10 минут он ничей.
  const gitLock = path.resolve(ROOT, git('rev-parse', '--git-path', 'index.lock'));
  try { if (Date.now() - fs.statSync(gitLock).mtimeMs > 10 * 60000) fs.rmSync(gitLock); } catch {}
  try {
    const { get, list } = await catalog();
    const done = committed();
    let topic;
    for (const candidate of list) {
      if (state.failed[candidate.code] || candidate.subs.every(sub => done.has(sub.id))) continue;
      if ((state.tries[candidate.code] || 0) >= MAX_TRIES) {
        setAsideTopic(candidate);
        state.failed[candidate.code] = `${MAX_TRIES} попытки не удались; последняя причина: ${state.why[candidate.code] || 'запуск оборвался'}`;
        save();
        continue;
      }
      topic = candidate;
      break;
    }
    if (!topic) { unlock(); stop(['ВСЁ ГОТОВО', deferred()].filter(Boolean).join('\n')); }
    const todo = topic.subs.filter(sub => !done.has(sub.id));
    setAside(foreign(todo), 'лишнее');
    const samples = await Promise.all(todo.map(sub => get(
      `tasks?select=condition_latex_lv,answer_latex_lv&is_published=eq.true&subtopic_id=eq.${sub.id}&order=position&limit=${SAMPLES * 9}`)));
    // Попытка считается, только когда есть с чем работать: сбой сети её не тратит.
    state.tries[topic.code] = (state.tries[topic.code] || 0) + 1;
    save();
    writeLock({ token, code: topic.code, subs: todo.map(({ id, code }) => ({ id, code })) });
    console.log(`МЕТКА ЗАПУСКА: ${token}\nТЕМА ${topic.code} (${topic.grade} класс), попытка ${state.tries[topic.code]} из ${MAX_TRIES}\nlv: ${topic.title_lv}\nru: ${topic.title}\nпрограмма: ${topic.description_lv || '—'}`);
    if (state.why[topic.code]) console.log(`Прошлая попытка не удалась: ${state.why[topic.code]}`);
    todo.forEach((sub, i) => {
      const half = fs.existsSync(path.join(DIR, `${sub.id}.json`)) ? ' — ФАЙЛ УЖЕ ЕСТЬ (прошлый запуск оборвался): проверь и допиши' : '';
      console.log(`\n## ${sub.code} → ${REL}/${sub.id}.json${half}\nlv: ${sub.title_lv}\nru: ${sub.title}\nЗадачи сайта (образец уровня, не копировать):`);
      const step = Math.max(1, Math.floor(samples[i].length / SAMPLES)); // через равные шаги — разные задачи
      samples[i].filter((_, k) => k % step === 0).slice(0, SAMPLES)
        .forEach(task => console.log(`- ${String(task.condition_latex_lv).replace(/\s+/g, ' ').slice(0, 260)} [${String(task.answer_latex_lv).slice(0, 60)}]`));
    });
  } catch (error) {
    unlock();
    fail(`Тему взять не вышло: ${error.message}. Замок снят, следующий запуск попробует снова.`);
  }
};
await main();
