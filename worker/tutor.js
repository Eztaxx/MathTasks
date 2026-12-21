/* Практика ученика репетитора — по коду учителя.

     POST /api/cw/practice — пачка проверенных задач одного кода

   Код (12 знаков 0-9A-F) приходит в ссылке из помощника репетитора (?t=…);
   ученик включает его кнопкой (public/tutor-link.js), и, пока он включён, браузер присылает сюда, какие задачи ученик
   проверял: { code, events: [{ taskId, outcome: correct|hint|wrong, ms, at }] }.
   Воркер проверяет поля и пишет функцией tutor_events_save
   (supabase/migrations/039_tutor_practice.sql) служебным ключом. Сводку по
   кодам помощник берёт сам функцией tutor_summary со своим ключом.

   От мусора — как у результатов контрольных: только со страницы сайта,
   предел размера, счётчик частоты (привязка DUEL_LIMIT, по коду). База пишет
   только коды из реестра помощника (выдуманный код — 409, ничего не записано),
   сверяет задачи и держит потолок строк в час. Ответы не перепроверяются:
   это подсказка учителю, что ученик решал, а не оценка. */

export const TUTOR_CODE = /^[0-9A-F]{12}$/;
export const TUTOR_LIMITS = { events: 50, maxMs: 30 * 60 * 1000, ageMs: 7 * 24 * 3600 * 1000, aheadMs: 5 * 60 * 1000 };
const MAX_BODY = 16 * 1024;
const OUTCOMES = new Set(['correct', 'hint', 'wrong']);

const json = (data, status = 200, extraHeaders = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders }
});

/** Код из запроса: верхний регистр, ровно 12 знаков 0-9A-F. Иначе null. */
export function tutorCode(value) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return TUTOR_CODE.test(code) ? code : null;
}

/* Проверка пачки. { error } или { value } — уже очищенные поля для базы.
   Отдельно от запроса, чтобы проверить тестом без сети. now — для тестов. */
export function parsePractice(body, now = Date.now()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'bad_request' };
  const code = tutorCode(body.code);
  if (!code) return { error: 'code' };
  if (!Array.isArray(body.events) || !body.events.length || body.events.length > TUTOR_LIMITS.events) return { error: 'events' };
  const list = [];
  let ahead = 0;
  for (const item of body.events) {
    if (!item || typeof item !== 'object') return { error: 'events' };
    const taskId = Number.isSafeInteger(item.taskId) && item.taskId > 0 ? item.taskId : null;
    const outcome = OUTCOMES.has(item.outcome) ? item.outcome : null;
    let at = Number.isSafeInteger(item.at) ? item.at : null;
    if (!taskId || !outcome || at === null) return { error: 'events' };
    // Старое в базу не шлём: она всё равно пропустит. Время «из будущего» —
    // часы устройства спешат: ставим время приёма, иначе решение пропало бы молча.
    if (at < now - TUTOR_LIMITS.ageMs) continue;
    // +1 мс на каждое такое: две проверки одной задачи не сольются в одну строку.
    if (at > now + TUTOR_LIMITS.aheadMs) at = now + ahead++;
    const ms = Number.isInteger(item.ms) && item.ms > 0 && item.ms <= TUTOR_LIMITS.maxMs ? item.ms : 0;
    list.push({ task_id: taskId, outcome, spent_sec: ms ? Math.round(ms / 1000) : null, at: new Date(at).toISOString() });
  }
  return { value: { p_code: code, p_events: list } };
}

const foreignOrigin = request => {
  const origin = request.headers.get('origin');
  return Boolean(origin) && origin !== new URL(request.url).origin;
};

async function readBody(request) {
  try {
    const text = await request.text();
    return text.length > MAX_BODY ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/* Счётчик — по коду, а не по адресу: класс в школе выходит в сеть с одного
   адреса, и 25 учеников не должны мешать друг другу. Выдуманные коды не
   пишутся вовсе (реестр в базе), так что обход счётчика сменой кода ничего не даёт. */
async function tooOften(env, code) {
  if (!env.DUEL_LIMIT?.limit) return false;
  try {
    const { success } = await env.DUEL_LIMIT.limit({ key: `tp:${code}` });
    return !success;
  } catch {
    return false;
  }
}

const rpc = (env, name, body, fetchImpl) => fetchImpl(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
  method: 'POST',
  headers: {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(body)
}).catch(() => null);

export async function practiceApi(request, env, fetchImpl = fetch) {
  if (request.method !== 'POST') return json({ error: 'method' }, 405, { Allow: 'POST' });
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: 'unavailable' }, 503);
  if (foreignOrigin(request)) return json({ error: 'origin' }, 403);
  const body = await readBody(request);
  if (!body) return json({ error: 'bad_request' }, 400);
  const parsed = parsePractice(body);
  if (parsed.error) return json({ error: parsed.error }, 400);
  // Всё в пачке устарело — браузеру можно её выбросить.
  if (!parsed.value.p_events.length) return json({ ok: true, saved: 0 });
  if (await tooOften(env, parsed.value.p_code)) return json({ error: 'too_often' }, 429, { 'Retry-After': '60' });

  const response = await rpc(env, 'tutor_events_save', parsed.value, fetchImpl);
  if (!response?.ok) return json({ error: 'save' }, 502);
  const saved = await response.json().catch(() => null);
  // Кода нет в реестре: ученик новый (помощник занесёт его в течение часа) — браузер подождёт.
  if (saved === -1) return json({ error: 'unknown_code' }, 409);
  return json({ ok: true, saved: Number.isInteger(saved) && saved > 0 ? saved : 0 });
}

/* Контрольная сдана с кодом — пометить её строку. Сбой пометки не ломает сдачу
   (результат у учителя в админке есть и так): при сбое сети или базы — ещё
   одна попытка, потом помощник эту работу просто не увидит. */
export async function tagSubmission(env, attempt, code, fetchImpl = fetch) {
  if (!code) return false;
  for (let i = 0; i < 2; i++) {
    const response = await rpc(env, 'cw_submission_tag', { p_attempt: attempt, p_code: code }, fetchImpl);
    if (response?.ok) return (await response.json().catch(() => null)) === true;
  }
  return false;
}
