/*
 * Чтение таблицы Supabase целиком.
 *
 * PostgREST отдаёт не больше 1000 строк за запрос и режет молча: ни
 * ошибки, ни признака обрезки в ответе. Так restore.mjs видел в task_tags
 * 1000 строк из 1420 и звал «вернуть» 420 связок, которые в базе есть.
 * Поэтому таблицу читаем страницами через заголовок Range.
 *
 * Порядок обязателен и должен быть однозначным — по ключу таблицы: без
 * него страницы на стыках теряют и повторяют строки, а число строк при
 * этом сходится, и обрыв не виден. Запрос без order= помощник не
 * выполняет, чтобы скопированный в новый скрипт вызов не унёс эту ошибку.
 *
 * Тайм-аут базы. У запросов с открытым ключом предел около 3 с, а страница
 * tasks?select=* (1000 строк, ~2 МБ) под нагрузкой идёт то 0,7 с, то 4 с —
 * 13.12.2026 ежедневная проверка упала на 12-й тысяче строк с кодом 57014
 * («canceling statement due to statement timeout»). Такую страницу читаем
 * заново и вдвое меньшей (до 125 строк), следующие — тоже меньшими; сбой
 * шлюза (502–504), обрыв сети и попытка дольше TIMEOUT — заново того же
 * размера. Всё с паузой, не больше RETRIES повторов на страницу и с
 * записью в stderr; прочие ошибки — сразу отказ.
 */

export const PAGE = 1000;
const MIN_PAGE = 125;
const RETRIES = 4;
const TIMEOUT = 60_000; // одна попытка, мс (у fetch по умолчанию — 5 минут)
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function fetchAll(url, headers, { sleep = pause } = {}) {
  if (!/[?&]order=/.test(url)) {
    throw new Error(`Чтение без порядка: ${url} — добавьте order= по ключу таблицы`);
  }
  const rows = [];
  let size = PAGE;
  for (let from = 0; ;) {
    let failure = '';
    let chunk = null;
    for (let attempt = 0; attempt <= RETRIES; attempt++) {
      if (attempt) {
        console.warn(`fetchAll: ${failure} — повтор ${attempt}/${RETRIES}, страница ${size} строк с ${from}`);
        await sleep(1000 * attempt * attempt);
      }
      let res, body;
      try {
        res = await fetch(url, { headers: { ...headers, Range: `${from}-${from + size - 1}` }, signal: AbortSignal.timeout(TIMEOUT) });
        // Тело читаем внутри try: 2 МБ страницы могут оборваться и после заголовков.
        if (res.ok) { chunk = await res.json(); break; }
        body = (await res.text()).slice(0, 200);
      } catch (err) {
        failure = `${url} → сеть: ${err.message}`;
        continue;
      }
      failure = `${url} → ${res.status} ${body}`;
      if (body.includes('57014')) size = Math.max(MIN_PAGE, Math.floor(size / 2));
      else if (![502, 503, 504].includes(res.status)) break;
    }
    // Ошибка на любой странице — таблица не прочитана: неполный список
    // выдал бы имеющиеся строки за пропавшие.
    if (!chunk) throw new Error(failure);
    // Range отброшен по дороге — страница длиннее запрошенной: дальше пошли бы повторы строк.
    if (chunk.length > size) throw new Error(`${url} → ${chunk.length} строк вместо не больше ${size}: заголовок Range не сработал`);
    rows.push(...chunk);
    if (chunk.length < size) return rows;
    from += size;
  }
}
