/*
 * Дорисовка чертежей к опубликованным задачам — чистая логика без базы и .env (её проверяют тесты):
 * настройки, оценка кандидата, потолок подтемы, разбор файла решений модели.
 * Сами запуски — fig-pick.mjs и fig-check.mjs, инструкция — ../figfill.md.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { conditionPoints } from '../../../../scripts/lib/fig-core.mjs';

export const CONFIG = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'fig-fill.json'), 'utf8'));

/** Подтема в работе дорисовки? */
export const inScope = (code, cfg = CONFIG) => cfg.subs.some(p => code.startsWith(p)) && !cfg.exclude.includes(code);

/** Сколько ещё чертежей можно подтеме: доля от опубликованных минус уже привязанные и ждущие. */
export const slotsLeft = ({ grade, published, attached, queued }, cfg = CONFIG) =>
  Math.max(0, Math.floor((cfg.share[grade] ?? 0) * published) - attached - queued);

// Слова, при которых чертёж особенно нужен, и при которых он не нужен или вреден (подсказка модели, решает она).
const NEED = [
  [/вписан|описан|ievilkt|apvilkt/i, 'вписан/описан'],
  [/хорд|касательн|секущ|horda|pieskar/i, 'хорда/касательная'],
  [/по разные стороны|по одну сторону|pretējās pusēs|vienā pusē/i, 'стороны от прямой'],
  [/в (?:указанном |таком |этом |)порядке|secībā/i, 'порядок точек'],
  [/продолжени|pagarinājum/i, 'продолжение'],
  [/пересека|krustoj/i, 'пересечение'],
  [/больш\S* дуг|меньш\S* дуг/i, 'дуга'],
  [/биссектрис|медиан|высот|bisektris|mediān|augstum/i, 'линии треугольника'],
];
const AVOID = [
  [/постро|изобраз|начерт|konstru|uzzīmē/i, 'построение'],
  [/верно ли|правда ли|в любом|всегда ли|может ли|vai taisnība|vai ir taisnība|jebkur/i, 'общее утверждение'],
  [/определите вид|какой это треугольник|является ли|vai trijstūris ir|nosaki.*veidu/i, 'вид фигуры'],
  [/сколько существует|сколько можно|cik ir iespēj/i, 'перебор'],
  [/координат|koordinā|\(\s*-?\d+\s*;\s*-?\d+\s*\)/i, 'координаты'],
  [/час\S* стрел|pulkste/i, 'часы'],
  [/\$[^$]*\\angle\s*\d|угол \$\d|прям\S* \$[a-z]\$/i, 'углы номерами или прямые строчными'],
];

/** Оценка кандидата: число точек + слова «нужен» − слова «нельзя». */
export function scoreTask(cond) {
  const pts = conditionPoints(cond).size;
  const plus = NEED.filter(([re]) => re.test(cond)).map(([, w]) => w);
  const minus = AVOID.filter(([re]) => re.test(cond)).map(([, w]) => w);
  return { pts, plus, minus, score: (pts >= 4 ? pts : pts - 2) + 2 * plus.length - 6 * minus.length };
}

/** Привязать без просмотра (решение владельца 30.11.2026): «доказан» или «на просмотр» только потому, что ответ —
 *  рассуждение и сверять по чертежу нечего. Любое другое замечание (отметка не из условия, число не проверено,
 *  слово без факта) — чертёж откладывается без привязки. */
export const autoAttachable = (verdict, review = [], answer = '0') =>   // без ответа — как числовой: не привязывать
  verdict === 'proved' || (verdict === 'review' && review.length > 0 && review.every(x => /^нет ask: ответ по чертежу не сверен$/.test(x))
    // без ask сверять нечего — годится только ответ-рассуждение: в нём нет чисел (индексы A_1 не в счёт)
    && !/\d/.test(String(answer).replace(/_\{?\d+\}?/g, '')));

/** Решение по задаче окончательное (queued или skip): она больше не берётся. Неудачная попытка — нет. */
export const isDecided = d => Boolean(d?.status);

/** Неудачная пачка (--failed или брошенная): попытка засчитана; вторая неудача — задача больше не берётся. */
export function countFailure(decisions, ids, why, batch, date) {
  for (const id of ids) {
    if (isDecided(decisions[id])) continue;
    const attempts = (decisions[id]?.attempts || 0) + 1;
    decisions[id] = attempts >= 2 ? { status: 'skip', skip: 'failed', why, batch, date, attempts } : { attempts };
  }
  return decisions;
}

export const SKIP_CODES = ['build', 'general', 'kind', 'theory', 'plain', 'unsupported', 'failed'];

/** Разбор решения модели по одной задаче: ошибка (строка) или null. */
export function decisionProblem(entry) {
  if (!entry || typeof entry !== 'object') return 'нет решения: нужен { cls, fig } или { skip, why }';
  if ('skip' in entry) {
    if ('fig' in entry) return 'и skip, и fig — выбери одно';
    if (!SKIP_CODES.includes(entry.skip)) return `skip: '${entry.skip}' — допустимо ${SKIP_CODES.join(', ')}`;
    if (!String(entry.why || '').trim()) return 'skip без why — напиши причину словами';
    return null;
  }
  if (!['need', 'may'].includes(entry.cls)) return "cls должен быть 'need' или 'may'";
  if (typeof entry.fig !== 'function' && (typeof entry.fig !== 'object' || !entry.fig)) return 'fig: функция G => ({ … }) или объект';
  return null;
}
