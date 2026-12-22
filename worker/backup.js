/* Ночная резервная копия и уведомления о сообщениях об ошибках.

   Копия базы снимается частями (backupStep). До 07.12.2026 воркер собирал
   её одним JSON за один вызов, но к 45 МБ это перестало влезать в лимиты
   бесплатного тарифа Cloudflare (память, запросы, процессор), и копии
   молча прекратились. Теперь:

     snapshots/<время>/<таблица>-0001.json.gz   страница таблицы (gzip)
     snapshots/<время>/storage.json             список файлов бакетов
     snapshots/<время>/manifest.json            опись — пишется ПОСЛЕДНЕЙ
     snapshots/state.json                       где остановились, история

   Копия готова, когда записана опись. Старт — ночью (BACKUP_CRON) или
   кнопкой в админке, продолжение — каждые 10 минут после копирования
   чертежей (MIRROR_CRON). Таблица читается по первичному ключу
   («ключ > последнего»), а не по смещению: между шагами база меняется,
   и смещение молча пропустило бы строку. Таблицы идут от ссылающихся к
   тем, на кого ссылаются: строка, добавленная во время копии, не окажется
   в копии без своей родительской. Части сжаты: несжатые 14 копий не
   влезли бы в 1 ГБ хранилища Supabase.

   Хранятся последние BACKUP_KEEP готовых копий — вместе со старыми
   цельными db/mathtasks-<время>.json, пока те не вытеснены. Сами файлы
   (чертежи) копирует отдельный шаг (mirrorStep): files/<бакет>/<путь>,
   только новые и изменившиеся. Цельный файл, который понимают
   backup --check и restore, собирает npm run backup:pull.

   Уведомления — каждые 10 минут (REPORTS_CRON): сообщения об ошибках,
   пришедшие за эти 10 минут, уходят в Telegram со ссылкой в редактор.
   Каждое сообщение попадает ровно в одно окно, поэтому помнить, что уже
   отправлено, не нужно.

   Секреты: SUPABASE_SERVICE_ROLE_KEY уже есть (им пишут дуэли). Для
   уведомлений нужны ещё два:
     npx wrangler secret put TELEGRAM_BOT_TOKEN
     npx wrangler secret put TELEGRAM_CHAT_ID
   Без них уведомлений просто нет. */

export const BACKUP_BUCKET = 'backups';
export const BACKUP_KEEP = 14;
export const BACKUP_CRON = '0 3 * * *';
export const REPORTS_CRON = '*/10 * * * *';
export const MIRROR_CRON = '5-59/10 * * * *';
// Бесплатный тариф Cloudflare — 50 запросов наружу за вызов; пять — в запас.
export const MAX_SUBREQUESTS = 45;
export const SNAPSHOT_DIR = 'snapshots';
export const STATE_PATH = `${SNAPSHOT_DIR}/state.json`;
export const PARTS_FORMAT = 'mathtasks-parts/1';
// Страница — 500 строк (у задач ~1 МБ текста); за шаг — не больше 10 страниц.
export const PAGE_ROWS = 500;
export const MAX_PAGES_PER_STEP = 10;
const MIN_PAGE_ROWS = 100;
// Копия, не готовая за 8 часов или упавшая 6 раз подряд, бросается.
export const SNAPSHOT_DEADLINE_MS = 8 * 60 * 60 * 1000;
export const MAX_FAILURES = 6;
// Готовой копии нет дольше 36 часов — в админке предупреждение.
export const STALE_MS = 36 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20 * 1000;
// Шаг заканчивает работу через 2 минуты; аренда — 5 минут (см. backupStep).
const STEP_TIME_MS = 2 * 60 * 1000;
const LEASE_MS = 5 * 60 * 1000;
const REPORT_WINDOW_MS = 10 * 60 * 1000;
const ORIGIN = 'https://mathtasks.lv';

/* Порядок — как в scripts/backup.mjs (он берёт список отсюда): сначала то,
   на что ссылаются. key — первичный ключ, по нему таблица читается
   страницами однозначно. Профили, дуэли, результаты контрольных и
   подписки на напоминания scripts/restore.mjs не возвращает, но в копии
   они есть — вернуть их можно руками. Коды переноса профиля
   (profile_transfer_codes) не берём: они живут 10 минут. */
export const BACKUP_TABLES = [
  { name: 'subjects', key: 'id' },
  { name: 'topics', key: 'id' },
  { name: 'subtopics', key: 'id' },
  { name: 'tasks', key: 'id' },
  { name: 'tags', key: 'id' },
  { name: 'task_tags', key: 'task_id,tag_id' },
  { name: 'exam_papers', key: 'id' },
  { name: 'exam_paper_topics', key: 'paper_id,topic_id' },
  { name: 'exam_paper_items', key: 'id' },
  { name: 'task_reports', key: 'id' },
  // nightOnly — данные учеников: только в ночной копии (живёт до двух
  // недель, как обещает политика); ручная npm run backup хранит копии
  // месяцами и их не берёт. profiles — роли, но строка с номером учётной
  // записи есть в ней и у каждого ученика.
  { name: 'profiles', key: 'id', optional: true, nightOnly: true },
  { name: 'student_profiles', key: 'id', optional: true, nightOnly: true },
  { name: 'profile_members', key: 'user_id', optional: true, nightOnly: true },
  { name: 'student_progress', key: 'profile_id', optional: true, nightOnly: true },
  { name: 'duel_runs', key: 'id', optional: true, nightOnly: true },
  { name: 'cw_submissions', key: 'id', optional: true, nightOnly: true },
  { name: 'push_subscriptions', key: 'endpoint', optional: true, nightOnly: true }
];

// Порядок копирования — обратный: сначала ссылающиеся таблицы.
export const copyOrder = () => [...BACKUP_TABLES].reverse();

const serviceHeaders = env => ({
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`
});

export const backupReady = env => Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);

/* Каждый запрос наружу на счету: у бесплатного тарифа их 50 на вызов.
   count.max — потолок шага: дойти до него значит ошибку, а не обрыв вызова
   средой посреди записи. Зависший запрос обрывается через 20 секунд. */
const counted = (count, url, init = {}) => {
  if (count) {
    if (count.max !== undefined && count.n >= count.max) throw new Error('шаг исчерпал лимит запросов');
    count.n++;
  }
  return fetch(url, { ...init, signal: init.signal || AbortSignal.timeout(FETCH_TIMEOUT_MS) });
};

// Сколько запросов шаг ещё может сделать.
const room = (count, need) => (count.max === undefined || count.n + need <= count.max)
  && (count.until === undefined || Date.now() < count.until);

async function storageJson(env, path, init = {}, count = null) {
  const response = await counted(count, `${env.SUPABASE_URL}/storage/v1/${path}`, {
    ...init,
    headers: { ...serviceHeaders(env), 'Content-Type': 'application/json', ...(init.headers || {}) }
  });
  if (!response.ok) throw new Error(`storage ${path}: ${response.status} ${(await response.text()).slice(0, 120)}`);
  return response.json();
}

// Бакет для копий — закрытый; создаётся при первом запуске.
async function ensureBucket(env, count) {
  const probe = await counted(count, `${env.SUPABASE_URL}/storage/v1/bucket/${BACKUP_BUCKET}`, { headers: serviceHeaders(env) });
  if (probe.ok) {
    // В копии данные учеников, а пути предсказуемы: открытый бакет — не писать.
    const bucket = await probe.json().catch(() => ({}));
    if (bucket?.public) throw new Error('бакет backups открыт для всех — закройте его в Supabase; копия не пишется');
    return;
  }
  await storageJson(env, 'bucket', {
    method: 'POST',
    body: JSON.stringify({ id: BACKUP_BUCKET, name: BACKUP_BUCKET, public: false })
  }, count);
}

const LIST_LIMIT = 1000;

async function listFolder(env, bucket, prefix, count = null) {
  const out = [];
  for (let offset = 0; ; offset += LIST_LIMIT) {
    const chunk = await storageJson(env, `object/list/${bucket}`, {
      method: 'POST',
      body: JSON.stringify({ prefix, limit: LIST_LIMIT, offset, sortBy: { column: 'name', order: 'asc' } })
    }, count);
    out.push(...chunk);
    if (chunk.length < LIST_LIMIT) return out;
  }
}

// Рекурсивного обхода у Storage API нет: у папки нет metadata, по нему и отличаем.
async function walk(env, bucket, prefix, depth, count) {
  if (depth > 4) return [];
  const files = [];
  for (const entry of await listFolder(env, bucket, prefix, count)) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.metadata) {
      files.push({ path, size: entry.metadata.size, type: entry.metadata.mimetype, updated: entry.updated_at || entry.metadata.lastModified || '' });
    } else {
      files.push(...await walk(env, bucket, path, depth + 1, count));
    }
  }
  return files;
}

async function putObject(env, path, body, type, count = null) {
  const response = await counted(count, `${env.SUPABASE_URL}/storage/v1/object/${BACKUP_BUCKET}/${path}`, {
    method: 'POST',
    headers: { ...serviceHeaders(env), 'Content-Type': type || 'application/octet-stream', 'x-upsert': 'true' },
    body
  });
  if (!response.ok) throw new Error(`запись ${path}: ${response.status} ${(await response.text()).slice(0, 120)}`);
}

async function removeObjects(env, paths, count) {
  if (!paths.length) return;
  await storageJson(env, `object/${BACKUP_BUCKET}`, { method: 'DELETE', body: JSON.stringify({ prefixes: paths }) }, count);
}

async function readManifest(env, count) {
  const response = await counted(count, `${env.SUPABASE_URL}/storage/v1/object/${BACKUP_BUCKET}/files/manifest.json`, { headers: serviceHeaders(env) });
  if (!response.ok) return {};
  try { return await response.json(); } catch { return {}; }
}

// Что лежит в бакетах сейчас (кроме самого «backups») — для ссылок в копии.
async function storageFiles(env, count) {
  const buckets = (await storageJson(env, 'bucket', {}, count)).filter(bucket => bucket.name !== BACKUP_BUCKET);
  const files = [];
  for (const bucket of buckets) {
    for (const file of await walk(env, bucket.name, '', 0, count)) {
      files.push({ ...file, bucket: bucket.name, ref: `files/${bucket.name}/${file.path}` });
    }
  }
  return { buckets: buckets.map(bucket => ({ name: bucket.name, public: bucket.public })), files };
}

const fileStamp = file => `${file.size}|${file.updated}`;

/* Шаг копирования файлов (MIRROR_CRON): новые и изменившиеся — в
   files/<бакет>/<путь>, сколько влезет в лимит запросов вызова; остальные
   докопирует следующий шаг. Сверка — по размеру и времени изменения. */
// count — общий счётчик: по нему вызывающий знает, сколько потрачено, даже если шаг упал.
export async function mirrorStep(env, count = { n: 0 }) {
  if (!backupReady(env)) return { copied: 0, skipped: 'нет ключа базы' };
  await ensureBucket(env, count);
  const { files } = await storageFiles(env, count);
  const manifest = await readManifest(env, count);
  const stale = files.filter(file => manifest[`${file.bucket}/${file.path}`] !== fileStamp(file));
  let copied = 0;
  for (const file of stale) {
    // Два запроса на файл и ещё один — записать список скопированного.
    if (count.n + 3 > MAX_SUBREQUESTS) break;
    const source = await counted(count, `${env.SUPABASE_URL}/storage/v1/object/${file.bucket}/${file.path}`, { headers: serviceHeaders(env) });
    if (!source.ok) continue; // файл могли удалить между списком и чтением
    await putObject(env, file.ref, await source.arrayBuffer(), file.type, count);
    manifest[`${file.bucket}/${file.path}`] = fileStamp(file);
    copied++;
  }
  if (copied) await putObject(env, 'files/manifest.json', JSON.stringify(manifest), 'application/json', count);
  return { copied, pending: stale.length - copied, requests: count.n };
}

/* ── Копия базы частями ───────────────────────────────────────────── */

// 2026-12-21T03:00:00.000Z → 2026-12-21T03-00-00 (так же названы старые цельные копии).
export const stampOf = date => new Date(date).toISOString().replace(/[:.]/g, '-').slice(0, 19);
const STAMP = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d$/;
export const stampTime = stamp => Date.parse(String(stamp).replace(/T(\d\d)-(\d\d)-(\d\d)$/, 'T$1:$2:$3Z'));
const WHOLE = /^mathtasks-(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d)\.json$/;

export const partName = (stamp, table, n) => `${SNAPSHOT_DIR}/${stamp}/${table}-${String(n).padStart(4, '0')}.json.gz`;

/* Условие «строки после курсора» для PostgREST. Составной ключ (a, b):
   a > A или (a = A и b > B). Значения в or=() — в кавычках, чтобы запятая
   или скобка в тексте не сломали разбор. */
const quoted = value => `"${String(value).replace(/["\\]/g, '\\$&')}"`;
export function afterKey(key, cursor) {
  if (!cursor) return '';
  const cols = key.split(',');
  if (cols.length === 1) return `&${cols[0]}=gt.${encodeURIComponent(cursor[0])}`;
  if (cols.length !== 2) throw new Error(`ключ ${key}: поддержаны один или два столбца`);
  const [a, b] = cols;
  const [va, vb] = cursor.map(quoted);
  return `&or=${encodeURIComponent(`(${a}.gt.${va},and(${a}.eq.${va},${b}.gt.${vb}))`)}`;
}

export const pageQuery = (table, cursor, rows) =>
  `${table.name}?select=*&order=${table.key.split(',').map(col => `${col}.asc`).join(',')}&limit=${rows}${afterKey(table.key, cursor)}`;

export const cursorOf = (row, key) => key.split(',').map(col => row[col]);

// «Таблицы нет» — единственная ошибка, которую прощает optional.
export const isMissingTable = (status, body) => status === 404 || /PGRST205|42P01/.test(String(body || ''));

export async function gzipText(text) {
  const stream = new Response(text).body.pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* Чтение состояния. «Файла нет» Supabase отдаёт как 400 с телом
   not_found — это пустое состояние; любой другой сбой — ошибка шага, иначе
   копия на каждом сбое начиналась бы заново. */
async function readState(env, count) {
  const response = await counted(count, `${env.SUPABASE_URL}/storage/v1/object/${BACKUP_BUCKET}/${STATE_PATH}`, { headers: serviceHeaders(env) });
  const text = await response.text();
  if (!response.ok) {
    if (response.status === 404 || /not_found|NoSuchKey|Bucket not found/i.test(text)) return {};
    throw new Error(`state.json: ${response.status} ${text.slice(0, 120)}`);
  }
  try {
    const state = JSON.parse(text);
    return state && typeof state === 'object' && !Array.isArray(state) ? state : {};
  } catch {
    return {};
  }
}

const newSnapshot = (now, trigger) => ({
  stamp: stampOf(now),
  startedAt: new Date(now).toISOString(),
  trigger,
  phase: 'tables',
  table: 0,
  tableName: null,
  cursor: null,
  tables: {},
  skipped: {},
  pageRows: {},
  storage: null,
  failures: 0,
  lastStepAt: null,
  error: null
});

const sum = (list, pick) => list.reduce((total, item) => total + (pick(item) || 0), 0);
const snapshotRows = current => sum(Object.values(current.tables), table => table.rows);
const snapshotBytes = current => sum(Object.values(current.tables), table => sum(table.parts, part => part.bytes));
const snapshotParts = current => sum(Object.values(current.tables), table => table.parts.length);

export function buildManifest(current, env, now) {
  const order = BACKUP_TABLES.map(table => table.name).filter(name => current.tables[name]);
  return {
    format: PARTS_FORMAT,
    stamp: current.stamp,
    takenAt: current.startedAt,
    finishedAt: new Date(now).toISOString(),
    project: env.SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0],
    source: 'worker',
    order,
    counts: Object.fromEntries(order.map(name => [name, current.tables[name].rows])),
    keys: Object.fromEntries(BACKUP_TABLES.filter(table => current.tables[table.name]).map(table => [table.name, table.key])),
    tables: Object.fromEntries(order.map(name => [name, current.tables[name]])),
    skipped: current.skipped,
    storage: current.storage
  };
}

/* Какие копии убрать: готовые (папки с описью и старые цельные файлы) —
   вместе, по времени снятия; остаются keep самых свежих. Самую свежую не
   трогаем никогда. */
export function expiredCopies(copies, keep = BACKUP_KEEP) {
  const sorted = [...copies].sort((a, b) => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0));
  return sorted.slice(Math.max(1, keep));
}

export function backupHealth(backups, now = new Date()) {
  const times = backups.map(backup => stampTime(backup.stamp)).filter(Number.isFinite);
  const last = times.length ? Math.max(...times) : null;
  return {
    lastReadyAt: last === null ? null : new Date(last).toISOString(),
    stale: last === null || new Date(now).getTime() - last > STALE_MS
  };
}

// Одна страница таблицы: прочитать, проверить, сжать, записать. Возвращает, кончилась ли таблица.
async function copyPage(env, current, table, count) {
  const entry = current.tables[table.name] || (current.tables[table.name] = { rows: 0, parts: [] });
  const rows = current.pageRows[table.name] || PAGE_ROWS;
  const response = await counted(count, `${env.SUPABASE_URL}/rest/v1/${pageQuery(table, current.cursor, rows)}`, { headers: serviceHeaders(env) });
  const text = (await response.text()).trim();
  if (!response.ok) {
    if (table.optional && isMissingTable(response.status, text)) {
      delete current.tables[table.name];
      current.skipped[table.name] = `нет таблицы (${response.status})`;
      return true;
    }
    if (/57014/.test(text) && rows > MIN_PAGE_ROWS) {
      // База не успела отдать страницу: в следующий раз — вдвое меньше.
      current.pageRows[table.name] = Math.max(MIN_PAGE_ROWS, Math.floor(rows / 2));
    }
    throw new Error(`${table.name}: ${response.status} ${text.slice(0, 120)}`);
  }
  if (text[0] !== '[' || text[text.length - 1] !== ']') throw new Error(`${table.name}: ответ базы оборван`);
  const list = JSON.parse(text);
  if (!Array.isArray(list) || list.length > rows) throw new Error(`${table.name}: неожиданный ответ базы`);
  if (list.length) {
    // Номер части зависит только от числа уже записанных: повтор шага перезапишет ту же часть.
    const file = partName(current.stamp, table.name, entry.parts.length + 1);
    const gz = await gzipText(text);
    await putObject(env, file, gz, 'application/gzip', count);
    entry.parts.push({ file, rows: list.length, bytes: gz.byteLength });
    entry.rows += list.length;
    current.cursor = cursorOf(list[list.length - 1], table.key);
  }
  return list.length < rows;
}

/* Уборка после новой описи. Источник правды — список бакета: папка без
   описи, которую не знает история, проверяется (есть ли manifest.json) и
   удаляется, только если описи нет. Возвращает false, если не хватило
   запросов, — тогда доделает следующий шаг. */
async function cleanup(env, current, state, count) {
  const folders = (await listFolder(env, BACKUP_BUCKET, SNAPSHOT_DIR, count))
    .filter(entry => !entry.metadata && STAMP.test(entry.name)).map(entry => entry.name);
  // История — только для показа; чего нет в бакете, того нет и в ней.
  state.history = (state.history || []).filter(item => item.stamp === current.stamp || folders.includes(item.stamp));
  const whole = (await listFolder(env, BACKUP_BUCKET, 'db', count))
    .filter(entry => entry.metadata && WHOLE.test(entry.name)).map(entry => entry.name);
  const known = new Set((state.history || []).map(item => item.stamp));
  known.add(current.stamp);
  const ready = [];
  for (const stamp of folders) {
    if (known.has(stamp)) { ready.push(stamp); continue; }
    if (!room(count, 2)) return false;
    const files = (await listFolder(env, BACKUP_BUCKET, `${SNAPSHOT_DIR}/${stamp}`, count)).filter(entry => entry.metadata);
    if (files.some(file => file.name === 'manifest.json')) { ready.push(stamp); continue; }
    await removeObjects(env, files.map(file => `${SNAPSHOT_DIR}/${stamp}/${file.name}`), count);
  }
  const copies = [
    ...ready.map(stamp => ({ stamp, kind: 'parts' })),
    ...whole.map(name => ({ stamp: WHOLE.exec(name)[1], kind: 'whole', name }))
  ];
  const expired = expiredCopies(copies).filter(copy => copy.stamp !== current.stamp);
  const oldWhole = expired.filter(copy => copy.kind === 'whole').map(copy => `db/${copy.name}`);
  if (oldWhole.length) {
    if (!room(count, 1)) return false;
    await removeObjects(env, oldWhole, count);
  }
  for (const copy of expired.filter(item => item.kind === 'parts')) {
    if (!room(count, 2)) return false;
    const files = (await listFolder(env, BACKUP_BUCKET, `${SNAPSHOT_DIR}/${copy.stamp}`, count)).filter(entry => entry.metadata);
    await removeObjects(env, files.map(file => `${SNAPSHOT_DIR}/${copy.stamp}/${file.name}`), count);
    state.history = (state.history || []).filter(item => item.stamp !== copy.stamp);
  }
  return true;
}

// Шаг: сколько влезет в лимит — страницы таблиц, список файлов, опись, уборка.
async function advance(env, current, state, count, now) {
  const order = copyOrder();
  let pages = 0;
  for (;;) {
    if (current.phase === 'tables') {
      /* Где остановились — по имени таблицы: если список таблиц поменяли
         (выкладка) посреди копии, номер сдвинулся бы, и курсор одной таблицы
         достался бы другой. */
      if (current.tableName) {
        const index = order.findIndex(table => table.name === current.tableName);
        if (index < 0) throw new Error(`таблицы ${current.tableName} больше нет в списке копии`);
        current.table = index;
      }
      if (current.table >= order.length) { current.phase = 'storage'; current.tableName = null; continue; }
      current.tableName = order[current.table].name;
      if (pages >= MAX_PAGES_PER_STEP || !room(count, 2)) return;
      pages++;
      if (await copyPage(env, current, order[current.table], count)) {
        current.table++;
        current.tableName = order[current.table]?.name || null;
        current.cursor = null;
      }
      continue;
    }
    if (current.phase === 'storage') {
      if (!room(count, 12)) return;
      const storage = await storageFiles(env, count);
      const body = JSON.stringify({
        buckets: storage.buckets,
        files: storage.files.map(({ bucket, path, type, size, ref }) => ({ bucket, path, type, size, ref }))
      });
      const file = `${SNAPSHOT_DIR}/${current.stamp}/storage.json`;
      await putObject(env, file, body, 'application/json', count);
      current.storage = { file, files: storage.files.length, bytes: body.length };
      current.phase = 'manifest';
      continue;
    }
    if (current.phase === 'manifest') {
      if (!room(count, 1)) return;
      /* Пустая выгрузка — почти наверняка сбой доступа, а не пустая база:
         такая копия вытеснила бы из хранилища хорошую. */
      if (!current.tables.tasks?.rows || !current.tables.topics?.rows) throw new Error('Задачи или темы не выгрузились — опись не записана');
      const manifest = buildManifest(current, env, now);
      await putObject(env, `${SNAPSHOT_DIR}/${current.stamp}/manifest.json`, JSON.stringify(manifest), 'application/json', count);
      const ready = { stamp: current.stamp, finishedAt: manifest.finishedAt, rows: snapshotRows(current), bytes: snapshotBytes(current), skipped: Object.keys(current.skipped) };
      state.lastReady = ready;
      state.history = [ready, ...(state.history || []).filter(item => item.stamp !== ready.stamp)].slice(0, 30);
      current.phase = 'cleanup';
      continue;
    }
    if (current.phase === 'cleanup') {
      if (!room(count, 3)) return;
      if (!(await cleanup(env, current, state, count))) return;
      current.phase = 'done';
      return;
    }
    return;
  }
}

export const snapshotProgress = current => current && ({
  stamp: current.stamp,
  phase: current.phase,
  startedAt: current.startedAt,
  tablesDone: Math.min(current.table, BACKUP_TABLES.length),
  tablesTotal: BACKUP_TABLES.length,
  parts: snapshotParts(current),
  rows: snapshotRows(current),
  failures: current.failures || 0,
  error: current.error || null
});

/* Один шаг копии. start — начать новую, если идущей нет (ночью и по
   кнопке); без него шаг только продолжает начатую (каждые 10 минут).
   budget — сколько запросов наружу шагу можно потратить, включая чтение и
   запись состояния.

   Шаг сначала записывает «аренду» (leaseUntil): пока она не истекла, другой
   шаг — кнопка или расписание — не начинается, иначе два шага читали бы
   одно состояние и делили бы таблицу на страницы по-разному. Шаг укладывается
   в STEP_TIME_MS, аренда длиннее. Аренда истекла, а итога нет — значит,
   прошлый шаг оборвала среда (процессор, память): это считается сбоем. */
export async function backupStep(env, { now = new Date(), budget = MAX_SUBREQUESTS, trigger = 'cron', start = false } = {}) {
  if (!backupReady(env)) throw new Error('Нет SUPABASE_URL или SUPABASE_SERVICE_ROLE_KEY в секретах воркера');
  const count = { n: 0, max: budget, until: Date.now() + STEP_TIME_MS };
  const at = new Date(now);
  const state = await readState(env, count);
  const fail = (current, message) => {
    current.failures = (current.failures || 0) + 1;
    current.error = String(message).slice(0, 300);
    state.lastError = { at: at.toISOString(), stamp: current.stamp, message: current.error };
    if (current.failures >= MAX_FAILURES) {
      state.lastError.message = `копия ${current.stamp} брошена после ${MAX_FAILURES} сбоев подряд: ${current.error}`;
      state.current = null;
    }
  };
  let current = state.current || null;
  let abandoned = false;
  // Идущий шаг важнее срока: иначе копию бросили бы посреди её же шага.
  if (current?.leaseUntil && at.getTime() < Date.parse(current.leaseUntil)) return { busy: true, ...snapshotProgress(current), requests: count.n };
  if (current && at.getTime() - Date.parse(current.startedAt) > SNAPSHOT_DEADLINE_MS) {
    state.lastError = { at: at.toISOString(), stamp: current.stamp, message: `копия ${current.stamp} не успела за 8 часов${current.error ? `: ${current.error}` : ''}` };
    current = state.current = null;
    abandoned = true;
  }
  if (current?.leaseUntil) {
    current.leaseUntil = null;
    fail(current, 'прошлый шаг оборвался, не записав итог (закрыли вкладку админки во время копии или лимит процессора/памяти воркера)');
    if (!state.current) {
      if (!start) {
        await putObject(env, STATE_PATH, JSON.stringify(state), 'application/json', count);
        return { ...snapshotProgress(current), done: false, abandoned: true, requests: count.n };
      }
      // Ночной запуск и кнопка — сразу новая копия: иначе её не было бы до следующей ночи.
      current = null;
    }
  }
  if (!current) {
    if (!start) {
      // Брошенную копию запомнить, чтобы админка показала причину.
      if (abandoned) await putObject(env, STATE_PATH, JSON.stringify(state), 'application/json', count);
      return { idle: true, requests: count.n };
    }
    await ensureBucket(env, count);
    current = state.current = newSnapshot(at, trigger);
  }

  current.lastStepAt = at.toISOString();
  current.leaseUntil = new Date(at.getTime() + LEASE_MS).toISOString();
  await putObject(env, STATE_PATH, JSON.stringify(state), 'application/json', count);
  current.leaseUntil = null;
  count.max = budget - 1; // последний запрос — запись итога
  try {
    await advance(env, current, state, count, at);
    current.failures = 0;
    current.error = null;
  } catch (error) {
    fail(current, error?.message || error);
  }
  const done = current.phase === 'done';
  if (done) {
    state.current = null;
    state.lastError = null;
  }
  count.max = budget;
  count.until = undefined;
  await putObject(env, STATE_PATH, JSON.stringify(state), 'application/json', count);
  // abandoned — копию бросили на этом шаге: продолжать нечего (админка говорит об этом прямо).
  return { ...snapshotProgress(current), done, abandoned: !done && !state.current, requests: count.n };
}

/* Список копий для админки: готовые частями (из истории состояния) и
   старые цельные, идущая копия, последняя ошибка и «свежесть». */
export async function listBackups(env, now = new Date()) {
  const state = await readState(env, null);
  const whole = (await listFolder(env, BACKUP_BUCKET, 'db'))
    .filter(entry => entry.metadata && WHOLE.test(entry.name))
    .map(entry => ({ name: entry.name, kind: 'whole', stamp: WHOLE.exec(entry.name)[1], size: entry.metadata.size, created: entry.created_at || entry.updated_at || '' }));
  const parts = (state.history || []).map(item => ({ name: item.stamp, kind: 'parts', stamp: item.stamp, size: item.bytes, rows: item.rows, created: item.finishedAt, skipped: item.skipped || [] }));
  const backups = [...parts, ...whole].sort((a, b) => (a.stamp < b.stamp ? 1 : -1));
  return {
    backups,
    current: snapshotProgress(state.current || null) || null,
    lastError: state.lastError || null,
    health: backupHealth(backups, now)
  };
}

/* ── Уведомления о сообщениях об ошибках ──────────────────────────── */

const KIND_TEXT = {
  condition: 'условие', answer: 'ответ', solution: 'решение',
  figure: 'чертёж', translation: 'перевод', other: 'другое'
};

export const notifyReady = env => Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID && backupReady(env));

// Текст уведомления — обычный, без разметки: в нём формулы и скобки.
export const reportMessage = (report, task) => [
  `Сообщение об ошибке · ${KIND_TEXT[report.kind] || report.kind} · ${String(report.lang || 'ru').toUpperCase()}`,
  `Задача #${report.task_id}${task?.title ? ` «${task.title}»` : ''}${task?.grade ? ` · ${task.grade} кл.` : ''}`,
  '',
  String(report.message || '').trim() || '(без текста)',
  '',
  `Исправить: ${ORIGIN}/admin#task-${report.task_id}`,
  // Версия того языка, на котором ученик писал: латышская — без префикса.
  `На сайте: ${ORIGIN}${report.lang === 'ru' ? '/ru' : ''}/task/${report.task_id}`
].join('\n');

export async function sendTelegram(env, text) {
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true })
  });
  if (!response.ok) throw new Error(`telegram ${response.status} ${(await response.text()).slice(0, 120)}`);
}

// Окно — последние 10 минут до запуска по расписанию: [начало, конец).
export const reportWindow = scheduledTime => {
  const end = new Date(Math.floor(Number(scheduledTime) / 60000) * 60000);
  return { from: new Date(end.getTime() - REPORT_WINDOW_MS), to: end };
};

export async function notifyReports(env, scheduledTime) {
  if (!notifyReady(env)) return { sent: 0, skipped: 'нет секретов Telegram' };
  const { from, to } = reportWindow(scheduledTime);
  const query = `task_reports?select=id,task_id,kind,message,lang,created_at`
    + `&created_at=gte.${encodeURIComponent(from.toISOString())}&created_at=lt.${encodeURIComponent(to.toISOString())}`
    + '&order=id&limit=20';
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${query}`, { headers: serviceHeaders(env) });
  if (!response.ok) throw new Error(`task_reports: ${response.status}`);
  const reports = await response.json();
  if (!reports.length) return { sent: 0 };

  const ids = [...new Set(reports.map(report => report.task_id))];
  const tasksResponse = await fetch(`${env.SUPABASE_URL}/rest/v1/tasks?select=id,title,grade&id=in.(${ids.join(',')})`, { headers: serviceHeaders(env) });
  const tasks = tasksResponse.ok ? await tasksResponse.json() : [];
  let sent = 0;
  for (const report of reports) {
    await sendTelegram(env, reportMessage(report, tasks.find(task => task.id === report.task_id)));
    sent++;
  }
  return { sent };
}
