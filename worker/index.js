/* Воркер обслуживает такие адреса, всё остальное отдаёт статика:
     /sitemap.xml      — карта сайта из каталога Supabase
     /task/<id>-<slug> — мета-теги Open Graph для ботов мессенджеров
     /api/duel/*       — попытки дуэлей и таблица лидеров (worker/duel-api.js)
     /api/contact      — форма «Написать нам» со страницы /privacy (worker/contact.js)
     /api/cw/submit    — результат контрольной для учителя (worker/cw.js)
     /api/backup/*     — копии базы для админки, только администратору
     другие /api/*     — 404 в JSON (прокси к Gemini убран 15.12.2026)

   Раньше это лежало в папке functions/ — соглашение Cloudflare Pages.
   Проект живёт на Workers, где эта папка не выполняется вовсе, поэтому
   карта сайта отдавала HTML главной, а превью ссылок не работали.

   Переменные задаются командой:
     npx wrangler secret put SUPABASE_URL
     npx wrangler secret put SUPABASE_KEY */

import { isLocalizablePath, latexToPlainText, makeSlug, toLangPath,
  gradeSlug, langOfPath
} from './lib.js';
import { CANONICAL_ORIGIN, SITE_COVER, gradeLabelOf, renderPage } from './seo.js';
import { duelApi } from './duel-api.js';
import { contactApi } from './contact.js';
import { cwApi } from './cw.js';
import { BACKUP_CRON, MAX_SUBREQUESTS, MIRROR_CRON, backupStep, listBackups, mirrorStep, notifyReady, notifyReports, sendTelegram } from './backup.js';
import { SUBREQUEST_LIMIT, isRemindTime, pushKey, remindDue } from './push.js';

// Адрес по названию — та же функция, что на сайте: одна таблица букв, с латышскими.
const slugify = makeSlug;

const escapeHtml = value => String(value || '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const json = (data, status = 200, extraHeaders = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders }
});

const supabaseKeyOf = env => env.SUPABASE_KEY || env.SUPABASE_ANON_KEY;

/* Заголовки безопасности для ответов, которые воркер собирает сам (API,
   карта сайта, превью для ботов, 404 сборки, assetlinks). Ответы статики
   и страниц получают свои из public/_headers — их сюда не пропускаем:
   строгий CSP ниже, попав на страницу (например, на 304 из кэша), сломал бы её.
   Значения — как в _headers; CSP — «ничего не грузить», страниц тут нет. */
const OWN_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=2592000'
};
const OWN_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const PREVIEW_CSP = "default-src 'none'; img-src https:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

// csp: true — строгий OWN_CSP, false — без CSP, строка — своя политика.
function ownResponse(response, request, { csp = true } = {}) {
  // Редирект (Response.redirect) уже готов и неизменяем — отдаём как есть.
  if (response.status >= 300 && response.status < 400) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(OWN_HEADERS)) if (!headers.has(name)) headers.set(name, value);
  if (csp && !headers.has('Content-Security-Policy')) headers.set('Content-Security-Policy', typeof csp === 'string' ? csp : OWN_CSP);
  if (new URL(request.url).hostname.endsWith('.workers.dev')) headers.set('X-Robots-Tag', 'noindex');
  return new Response(request.method === 'HEAD' ? null : response.body,
    { status: response.status, statusText: response.statusText, headers });
}

const PAGE = 1000;

async function readSupabase(env, path) {
  const key = supabaseKeyOf(env);
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const rows = [];

  /* Читаем страницами. Предел выдачи задан на стороне Supabase и
     срабатывает молча: ни ошибки, ни признака обрезки в теле. Один
     запрос на всю таблицу означал бы, что после какого-то числа задач
     карта сайта перестанет их упоминать, и заметить это будет негде. */
  for (let from = 0; ; from += PAGE) {
    const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
      headers: { ...headers, Range: `${from}-${from + PAGE - 1}`, 'Range-Unit': 'items' }
    });
    if (!response.ok) throw new Error(`supabase ${response.status}`);
    const chunk = await response.json();
    rows.push(...chunk);
    if (chunk.length < PAGE) break;
    /* Страховка от бесконечного цикла, если сервер перестанет сокращать
       выдачу: карта сайта всё равно ограничена пятьюдесятью тысячами. */
    if (rows.length >= 60000) break;
  }
  return rows;
}

/* ── Карта сайта ─────────────────────────────────────────────────── */

const CROSS_TAG_SLUGS = [
  'algebriskie-parveidojumi', 'vienadojumi', 'nevienadibas', 'funkcijas', 'grafiki',
  'koordinatu-metode', 'vektori', 'trigonometrija', 'planimetrija', 'stereometrija',
  'merijumi', 'dalas-procenti', 'dalamiba', 'pakapes-saknes', 'logaritmi',
  'virknes', 'kombinatorika', 'varbutiba', 'statistika', 'matematiska-analize',
  'modelesana', 'teksta-uzdevumi', 'pieradijumi'
];

/* Cloudflare отдаёт файлы страниц без расширения и перенаправляет на такой
   адрес с .html. В карту идёт то, что отдаётся, а не то, что редиректит.
   Русской версии по адресу у этих страниц нет: /ru/exams вернул бы
   оболочку приложения, то есть копию главной. */
const SINGLE_LANGUAGE_PAGES = new Set(['/exams', '/mock-exams', '/trainer', '/plotter', '/duel']);
const BASE_SITEMAP_PATHS = [
  '/', '/tasks', '/tags', '/about', '/privacy', '/control-works', '/exams',
  '/mock-exams', '/trainer', '/plotter', '/duel', '/grade/visparigais',
  '/grade/matematika-1', '/grade/matematika-2'
];

function buildSitemapPaths({ subjects = [], topics = [], tasks = [], tags = [], subtopics = [] } = {}) {
  let paths = BASE_SITEMAP_PATHS.concat(CROSS_TAG_SLUGS.map(slug => `/tag/${slug}`));

  const grades = [...new Set(topics.map(t => t.grade).filter(Boolean))].sort((a, b) => a - b).map(gradeSlug);
  /* Тема или подтема без задач — пустая страница: в карту её не даём, а
     сама страница помечена noindex (seo.js). Появятся задачи — вернётся. */
  const topicsWithTasks = new Set(tasks.map(t => t.topic_id).filter(Boolean));
  const subtopicsWithTasks = new Set(tasks.map(t => t.subtopic_id).filter(Boolean));
  const known = tasks.length > 0;
  topics = topics.filter(t => !known || t.id === undefined || topicsWithTasks.has(t.id));
  subtopics = (subtopics || []).filter(s => !known || s.id === undefined || subtopicsWithTasks.has(s.id));
  const tagSlugs = (tags && tags.length > 0) ? tags.map(t => t.slug) : CROSS_TAG_SLUGS;
  paths = paths
    .concat(grades.map(g => `/grade/${g}`))
    .concat(subjects.map(s => `/subject/${s.slug}`))
    .concat(topics.map(t => `/topic/${t.slug}`))
    .concat((subtopics || []).map(s => `/subtopic/${s.slug}`))
    // /control-work/* не попадает: контрольная повторяет задачи темы и помечена noindex (seo.js).
    .concat(grades.map(g => `/grade/${g}/tasks`))
    .concat(tagSlugs.map(slug => `/tag/${slug}`))
    .concat(tasks.map(t => `/task/${t.id}-${slugify(t.title_lv || t.title)}`));

  return [...new Set(paths)];
}

/* Дата последнего изменения страницы. updated_at есть только у задач,
   поэтому свежесть списка — это свежесть самой свежей задачи в нём: именно
   её появление и меняет страницу. Страницы без своего содержимого («О
   проекте», тренажёры) даты не получают: выдуманный lastmod поисковик
   быстро перестаёт принимать всерьёз. */
function buildSitemapDates({ subjects = [], topics = [], tasks = [], subtopics = [] } = {}) {
  const dates = new Map();
  const bump = (path, value) => {
    const day = String(value || '').slice(0, 10);
    if (!path || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    const known = dates.get(path);
    if (!known || known < day) dates.set(path, day);
  };
  const topicById = new Map(topics.map(topic => [topic.id, topic]));
  const subjectById = new Map(subjects.map(subject => [subject.id, subject]));
  const subtopicById = new Map((subtopics || []).map(sub => [sub.id, sub]));

  for (const task of tasks) {
    const day = task.updated_at || task.created_at;
    bump(`/task/${task.id}-${slugify(task.title_lv || task.title)}`, day);
    bump('/', day);
    bump('/tasks', day);
    const topic = topicById.get(task.topic_id);
    if (topic) {
      bump(`/topic/${topic.slug}`, day);
      if (topic.grade) {
        bump(`/grade/${gradeSlug(topic.grade)}`, day);
        bump(`/grade/${gradeSlug(topic.grade)}/tasks`, day);
      }
      const subject = subjectById.get(topic.subject_id);
      if (subject) bump(`/subject/${subject.slug}`, day);
    }
    const sub = subtopicById.get(task.subtopic_id);
    if (sub) bump(`/subtopic/${sub.slug}`, day);
  }
  return dates;
}

/* У страниц каталога две языковые версии: латышская без префикса и русская
   на /ru/…. В карту идут обе, и у каждой — ссылки на обе версии
   (xhtml:link hreflang, x-default — латышская). Файлы — trainer.html,
   exams.html — одноязычные по адресу и идут одной строкой. Слаг задачи
   один для обеих версий — из латышского названия. */
function buildSitemapXml(paths, origin = 'https://mathtasks.lv', dates = new Map()) {
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const entries = [];
  for (const p of new Set(paths)) {
    const pathOnly = p.split(/[?#]/)[0];
    const day = dates.get(pathOnly);
    const lastmod = day ? `<lastmod>${day}</lastmod>` : '';
    if (SINGLE_LANGUAGE_PAGES.has(pathOnly) || !isLocalizablePath(pathOnly)) {
      entries.push(`  <url><loc>${escapeHtml(cleanOrigin + p)}</loc>${lastmod}</url>`);
      continue;
    }
    const rest = p.slice(pathOnly.length);
    const lv = cleanOrigin + toLangPath(pathOnly, 'lv') + rest;
    const ru = cleanOrigin + toLangPath(pathOnly, 'ru') + rest;
    const alternates = [['lv', lv], ['ru', ru], ['x-default', lv]]
      .map(([lang, href]) => `\n    <xhtml:link rel="alternate" hreflang="${lang}" href="${escapeHtml(href)}"/>`)
      .join('');
    entries.push(`  <url><loc>${escapeHtml(lv)}</loc>${lastmod}${alternates}\n  </url>`);
    entries.push(`  <url><loc>${escapeHtml(ru)}</loc>${lastmod}${alternates}\n  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>`;
}

async function sitemap(request, env) {
  const origin = new URL(request.url).origin;
  let paths;
  let dates = new Map();

  if (env.SUPABASE_URL && supabaseKeyOf(env)) {
    try {
      const [subjects, topics, tasks, tags, subtopics] = await Promise.all([
        readSupabase(env, 'subjects?select=id,slug'),
        readSupabase(env, 'topics?select=id,slug,grade,subject_id'),
        // Черновики в карту не попадают — их и на сайте не видно.
        readSupabase(env, 'tasks?select=id,title,title_lv,topic_id,subtopic_id,updated_at,created_at&is_published=eq.true'),
        readSupabase(env, 'tags?select=slug').catch(() => []),
        // Подтемы появляются миграцией 020: до неё запрос падает, карта живёт без них.
        readSupabase(env, 'subtopics?select=id,slug').catch(() => [])
      ]);
      paths = buildSitemapPaths({ subjects, topics, tasks, tags, subtopics });
      dates = buildSitemapDates({ subjects, topics, tasks, subtopics });
    } catch (error) {
      // Каталог не прочитался — отдаём статические адреса, а не пустоту.
      console.error('sitemap:', error.message);
      paths = buildSitemapPaths();
    }
  } else {
    paths = buildSitemapPaths();
  }

  // Адреса в карте — всегда основного домена: там же указывает и canonical.
  const body = buildSitemapXml(paths, origin.endsWith('.workers.dev') ? CANONICAL_ORIGIN : origin, dates);

  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
}

/* ── Превью ссылки на задачу для ботов ───────────────────────────── */

const BOT_PATTERNS = ['telegrambot', 'whatsapp', 'facebookexternalhit', 'twitterbot',
  'vkshare', 'discordbot', 'slackbot', 'linkedinbot', 'viber', 'applebot'];

const isSocialBot = ua => BOT_PATTERNS.some(bot => (ua || '').toLowerCase().includes(bot));

/* Бот мессенджера формулы не рисует, поэтому LaTeX переводится в обычные
   символы. Сам перевод живёт в lib.js (latexToPlainText): им же пользуются
   страницы для поисковиков (seo.js) и описание задачи в приложении. */
const cleanLatexForPreview = (latex = '') => latexToPlainText(latex, 200);

const PREVIEW_TEXT = {
  lv: { fallback: 'Matemātikas uzdevums ar atbildi, zīmējumu un soli pa solim atrisinājumu.', link: 'Skatīt uzdevumu MathTasks portālā' },
  ru: { fallback: 'Задача по математике с ответом, чертежом и пошаговым решением.', link: 'Открыть задачу на MathTasks' }
};

/* Картинка превью: мессенджеры не рисуют SVG, а condition_image — обычно
   путь в бакете (condition/….svg), а не адрес. Берём его, только если это
   готовый адрес растровой картинки; иначе — обложку сайта. */
const RASTER_URL = /^https:\/\/\S+\.(png|jpe?g|webp|gif)(\?\S*)?$/i;
const previewImage = (image, siteOrigin) =>
  (RASTER_URL.test(String(image || '')) ? image : `${siteOrigin || CANONICAL_ORIGIN}${SITE_COVER}`);

function renderTaskPreviewHtml(task, { url, origin, lang = 'lv' } = {}) {
  const taskUrl = url || (origin ? `${origin}/task/${task.id}` : `/task/${task.id}`);
  const siteOrigin = origin || (url ? new URL(url).origin : '');
  const ru = lang === 'ru';
  const text = PREVIEW_TEXT[ru ? 'ru' : 'lv'];

  /* Превью читают боты мессенджеров: языка посетителя у них нет, есть
     только адрес. /ru/task/… — русский, остальное — латышский; другой
     язык остаётся запасным, если перевода у записи нет. */
  const pick = (lv, rus) => (ru ? (rus && String(rus).trim()) || lv : (lv && String(lv).trim()) || rus) || '';
  const topicName = pick(task.topics?.title_lv, task.topics?.title);
  const topicTitle = topicName ? ` • ${topicName}` : '';
  const gradeLabel = task.topics?.grade ? ` [${gradeLabelOf(task.topics.grade, ru ? 'ru' : 'lv')}]` : '';
  const pageTitle = `${pick(task.title_lv, task.title)}${gradeLabel}${topicTitle} — MathTasks`;
  const description = cleanLatexForPreview(pick(task.condition_latex_lv, task.condition_latex)) || text.fallback;
  const imageUrl = previewImage(task.condition_image, siteOrigin);

  return `<!DOCTYPE html>
<html lang="${ru ? 'ru' : 'lv'}">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${escapeHtml(taskUrl)}">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:image" content="${escapeHtml(imageUrl)}">
  <meta property="og:site_name" content="MathTasks — Skola2030">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}">
  <link rel="canonical" href="${escapeHtml(taskUrl)}">
</head>
<body>
  <h1>${escapeHtml(pick(task.title_lv, task.title))}</h1>
  <p>${escapeHtml(description)}</p>
  <p><a href="${escapeHtml(taskUrl)}">${text.link}</a></p>
</body>
</html>`;
}

async function taskPreview(request, env, taskId) {
  if (!env.SUPABASE_URL || !supabaseKeyOf(env)) return null;
  let task;
  try {
    const rows = await readSupabase(env,
      `tasks?id=eq.${taskId}&is_published=eq.true&select=id,title,title_lv,condition_latex,condition_latex_lv,condition_image,topics(title,title_lv,grade)&limit=1`);
    task = rows && rows[0];
  } catch (error) {
    console.error('og:', error.message);
    return null;
  }
  if (!task) return null;

  // Адрес — основного домена и без меток (utm и т. п.), как canonical у страниц.
  const { pathname } = new URL(request.url);
  const html = renderTaskPreviewHtml(task, { url: CANONICAL_ORIGIN + pathname, origin: CANONICAL_ORIGIN, lang: langOfPath(pathname) });

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }
  });
}

/* Роль спрашиваем у самой базы: rpc/is_admin с токеном пользователя.
   Supabase сам проверит подпись и срок токена, а is_admin() — та же
   функция, что защищает таблицы, так что правило одно на всё. */
async function isAdminToken(env, token) {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: 'POST',
    headers: { apikey: supabaseKeyOf(env), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}'
  });
  return response.ok && (await response.json()) === true;
}

/* Ручной запуск копии, список копий и пробное уведомление — только
   администратору (его токен из админки) или тому, у кого есть служебный
   ключ базы: им проверяют работу копирования из терминала. */
const sameSecret = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

async function isStaffRequest(request, env) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;
  if (env.SUPABASE_SERVICE_ROLE_KEY && sameSecret(token, env.SUPABASE_SERVICE_ROLE_KEY)) return true;
  try {
    return await isAdminToken(env, token);
  } catch {
    return false;
  }
}

async function backupApi(request, env, url) {
  if (!(await isStaffRequest(request, env))) return json({ error: 'Только для администратора — войдите в админку.' }, 403, { 'Cache-Control': 'no-store' });
  const noStore = { 'Cache-Control': 'no-store' };
  try {
    if (url.pathname === '/api/backup/list' && request.method === 'GET') {
      return json({ ...(await listBackups(env)), notify: notifyReady(env) }, 200, noStore);
    }
    /* Один шаг копии частями: начинает новую, если идущей нет, иначе
       продолжает. Админка зовёт его, пока не придёт done; закрыли вкладку —
       доделает расписание. */
    if (url.pathname === '/api/backup/run' && request.method === 'POST') {
      return json(await backupStep(env, { trigger: 'manual', start: true }), 200, noStore);
    }
    if (url.pathname === '/api/backup/notify-test' && request.method === 'POST') {
      if (!notifyReady(env)) return json({ error: 'Секреты TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID не заданы.' }, 501, noStore);
      await sendTelegram(env, 'MathTasks: уведомления о сообщениях об ошибках работают.');
      return json({ sent: 1 }, 200, noStore);
    }
  } catch (error) {
    return json({ error: error.message }, 502, noStore);
  }
  return json({ error: 'Нет такого действия.' }, 404, noStore);
}

/* ── Файлы сборки с устаревшим хешем ─────────────────────────────── */

/* Выкладка сразу удаляет прежние файлы сборки, а новая страница расходится
   по серверам не мгновенно: несколько секунд посетителю ещё отдаётся старая,
   и она просит assets/style-<старый хеш>.css. Статика отвечает на это
   SPA-оболочкой (text/html) — браузер отказывается её применять, и сайт
   показывается без стилей. Такой запрос получает текущий файл того же вида
   (имя из свежего index.html); под старым именем его не кэшируем. */
const STALE_ASSET = /^\/assets\/([A-Za-z0-9]+)-[\w-]+\.(css|js)$/;

async function serveAsset(request, env) {
  const response = await env.ASSETS.fetch(request);
  const url = new URL(request.url);
  const isHtml = (response.headers.get('content-type') || '').includes('text/html');
  const stale = isHtml && url.pathname.match(STALE_ASSET);
  /* Файла нет, и на устаревший хеш он не похож: Cloudflare подставляет
     оболочку приложения, и /assets/nothing.txt отвечал HTML с кодом 200.
     В папке сборки лежат только файлы — значит, это 404. */
  if (!stale) return isHtml ? ownResponse(new Response('Not found', { status: 404 }), request) : response;

  const [, name, ext] = stale;
  const shell = await (await env.ASSETS.fetch(new Request(new URL('/', url)))).text();
  /* С редизайна «Начала» стили собираются в nachala-<хеш>.css: страница,
     закэшированная до него, просит style-<хеш>.css (админка — admin-<хеш>.css) —
     отдаём новый файл. */
  const current = shell.match(new RegExp(`/assets/${name}-[\\w-]+\\.${ext}`))
    || ((name === 'style' || name === 'admin') && ext === 'css' ? shell.match(/\/assets\/nachala-[\w-]+\.css/) : null);
  if (!current || current[0] === url.pathname) return ownResponse(new Response('Not found', { status: 404 }), request);

  const fresh = await env.ASSETS.fetch(new Request(new URL(current[0], url)));
  const headers = new Headers(fresh.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(fresh.body, { status: fresh.status, headers });
}

/* ── Приложение в Google Play ────────────────────────────────────── */

/* Приложение из Google Play (TWA, пакет lv.mathtasks.app) открывает сайт
   без адресной строки, только если сайт подтверждает, что приложение —
   его. Подтверждение — отпечатки ключей подписи в секрете
   ANDROID_CERT_SHA256, через запятую: ключ из PWABuilder и ключ подписи
   Google Play (docs/android.md). Без секрета — 404, как до приложения. */
const ANDROID_PACKAGE = 'lv.mathtasks.app';
const CERT_FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

function assetLinks(env) {
  const fingerprints = String(env.ANDROID_CERT_SHA256 || '')
    .split(/[\s,]+/)
    .map(value => value.trim().toUpperCase())
    .filter(value => CERT_FINGERPRINT.test(value));
  if (fingerprints.length === 0) return new Response('Not found', { status: 404 });
  return json([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: fingerprints }
  }], 200, { 'Cache-Control': 'public, max-age=3600' });
}

export {
  CROSS_TAG_SLUGS,
  BASE_SITEMAP_PATHS,
  BOT_PATTERNS,
  slugify,
  escapeHtml,
  cleanLatexForPreview,
  isSocialBot,
  buildSitemapDates,
  buildSitemapPaths,
  buildSitemapXml,
  renderTaskPreviewHtml,
  sitemap,
  taskPreview,
  serveAsset,
  assetLinks,
  OWN_HEADERS,
  OWN_CSP,
  PREVIEW_CSP,
  ownResponse,
  reportsAndReminders
};

/* Вызов каждые 10 минут: сообщения об ошибках в Telegram, а в начале часа
   ещё и напоминания позаниматься (своего расписания у них нет — лимит
   тарифа, worker/push.js). Запросы наружу у вызова общие, 50 штук: сколько
   потратили отчёты, столько меньше пушей. Сбой отчётов напоминаниям не мешает. */
const REPORTS_WORST_CASE = 22; // task_reports + tasks + до 20 сообщений в Telegram
const SUBREQUEST_RESERVE = 3;

const reportsSubrequests = result => {
  if (!result || result.error) return REPORTS_WORST_CASE;
  if (result.skipped) return 0;
  return result.sent ? result.sent + 2 : 1;
};

// Итог в журнал воркера: со сбоем — как ошибка, чтобы его было видно в фильтре по уровню.
const logResult = (label, result) => (result?.error ? console.error : console.log)(label, JSON.stringify(result));

async function reportsAndReminders(env, scheduledTime, notify = notifyReports, remind = remindDue) {
  const reports = await notify(env, scheduledTime).catch(error => ({ error: String(error?.message || error) }));
  if (!isRemindTime(scheduledTime)) return reports;
  // Итог отчётов — сразу: если пуши оборвёт лимит среды, строка про Telegram всё равно останется.
  logResult('[reports]', reports);
  // На платном тарифе запросов наружу больше — тогда задать переменную SUBREQUEST_LIMIT.
  const limit = Number(env.SUBREQUEST_LIMIT) > 0 ? Number(env.SUBREQUEST_LIMIT) : SUBREQUEST_LIMIT;
  const maxPushes = limit - SUBREQUEST_RESERVE - reportsSubrequests(reports) - 2;
  const reminders = await remind(env, scheduledTime, fetch, { maxPushes })
    .catch(error => ({ error: String(error?.message || error) }));
  return { reminders };
}

/* Каждые 10 минут со сдвигом в 5: сначала новые чертежи, потом шаг идущей
   копии базы — на запросы, что остались от чертежей. Счётчик общий: даже
   если копирование чертежей упало, известно, сколько запросов оно съело. */
const MIN_BACKUP_BUDGET = 8;
export async function mirrorAndBackup(env, mirror = mirrorStep, step = backupStep) {
  const count = { n: 0 };
  const files = await mirror(env, count).catch(error => ({ error: String(error?.message || error) }));
  const budget = MAX_SUBREQUESTS - count.n;
  const backup = budget >= MIN_BACKUP_BUDGET
    ? await step(env, { budget }).catch(error => ({ error: String(error?.message || error) }))
    : { skipped: `мало запросов (${budget})` };
  return { files, backup };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const own = (response, options) => ownResponse(response, request, options);

    // Карта сайта — без CSP: иначе браузер не покажет XML с оформлением.
    if (url.pathname === '/sitemap.xml') return own(await sitemap(request, env), { csp: false });
    if (url.pathname === '/.well-known/assetlinks.json') return own(assetLinks(env));
    if (url.pathname === '/api/push/key') return own(pushKey(env));
    if (url.pathname.startsWith('/api/duel/')) return own(await duelApi(request, env));
    if (url.pathname === '/api/contact') return own(await contactApi(request, env));
    if (url.pathname.startsWith('/api/cw/')) return own(await cwApi(request, env));
    if (url.pathname.startsWith('/api/backup/')) return own(await backupApi(request, env, url));
    // Неизвестный /api/* — JSON 404, а не страница сайта из статики (например, убранный /api/gemini).
    if (url.pathname.startsWith('/api/')) return own(json({ error: 'not_found' }, 404, { 'Cache-Control': 'no-store' }));
    if (url.pathname.startsWith('/assets/')) return serveAsset(request, env);

    /* До 27.09.2026 латышская версия жила на /lv/…, теперь она на адресах
       без префикса (русская — на /ru/…). Старые ссылки ведут туда же. */
    if (url.pathname === '/lv' || url.pathname.startsWith('/lv/')) {
      return Response.redirect(new URL((url.pathname.slice(3) || '/') + url.search, url).toString(), 301);
    }

    // Страница задачи: ботам отдаём мета-теги, людям — обычное приложение.
    const taskMatch = url.pathname.match(/^(?:\/ru)?\/task\/(\d+)/);
    if (taskMatch && isSocialBot(request.headers.get('user-agent'))) {
      const preview = await taskPreview(request, env, taskMatch[1]);
      // Сборщик превью (iMessage) может открывать страницу браузером: картинке og:image нужен img-src.
      if (preview) return own(preview, { csp: PREVIEW_CSP });
    }

    /* Отдельных страниц под /ru не существует: /ru/trainer отдал бы оболочку
       главной с кодом 200. Уводим на сам адрес. */
    const langPage = url.pathname.match(/^\/ru\/(trainer|exams|mock-exams|plotter|duel)(?:\.html|\/)?$/);
    if (langPage) return Response.redirect(new URL(`/${langPage[1]}${url.search}`, url).toString(), 301);

    // Уровни средней школы живут по словам: /grade/10 → /grade/visparigais.
    const numericLevel = url.pathname.match(/^(\/ru)?\/grade\/(10|11|12)(\/tasks)?\/?$/);
    if (numericLevel) {
      const target = new URL(`${numericLevel[1] || ''}/grade/${gradeSlug(numericLevel[2])}${numericLevel[3] || ''}${url.search}`, url);
      return Response.redirect(target.toString(), 301);
    }

    /* Через renderPage идёт всё: для известного адреса он подставляет
       заголовок, описание и canonical; файл (картинку, скрипт, отдельную
       страницу) отдаёт как есть; а на неизвестном адресе возвращает честный
       404 вместо оболочки приложения с кодом 200. Раньше сюда попадали
       только известные адреса, и ветка с 404 была недостижима. */
    return renderPage(request, env);
  },

  /* По расписанию (wrangler.jsonc, triggers.crons): ночью — начало
     резервной копии, каждые 10 минут — уведомления о новых сообщениях об
     ошибках, со сдвигом в 5 минут — копирование новых чертежей и следующий
     шаг копии базы, а в начале часа вместе с уведомлениями — напоминания
     позаниматься.
     Итог пишется в журнал воркера: wrangler tail или панель Cloudflare. */
  async scheduled(event, env, ctx) {
    const job = event.cron === BACKUP_CRON ? backupStep(env, { trigger: 'night', start: true })
      : event.cron === MIRROR_CRON ? mirrorAndBackup(env)
      : reportsAndReminders(env, event.scheduledTime);
    ctx.waitUntil(job
      .then(result => {
        const nested = result?.reminders?.error || result?.files?.error || result?.backup?.error;
        logResult(`[${event.cron}]`, nested && !result.error ? { ...result, error: nested } : result);
      })
      .catch(error => console.error(`[${event.cron}]`, error.message)));
  }
};
