/*
 * Повторы: то же задание уже есть в базе — тот же вопрос с теми же числами.
 *
 * Зачем. 22.12.2026 у 161 задания опубликованных контрольных нашлась задача каталога с тем же
 * условием: ученик мог заранее решить её и увидеть ответ. Прежняя сверка искала только дословное
 * совпадение и только внутри темы работы, а больше половины повторов лежали в других темах.
 *
 * Как сравниваем (по латышскому тексту):
 *   дословно          — условие совпало после нормализации записи;
 *   формулы           — тот же набор формул и тот же ответ, слова похожи;
 *   числа             — тот же набор чисел и тот же ответ, слова похожи.
 * Уровни:
 *   error — дословно; или формулы + похожесть слов от ERROR_WORDS с опубликованной задачей;
 *   warn  — остальное: решает человек. Совпадение одних чисел ошибкой не бывает: среди таких
 *           пар каждая пятая — другой вопрос (x²+3x и x²−3x, другая сторона того же треугольника).
 *
 * Модуль чистый: база не нужна, строки передаёт вызывающий.
 */

export const ERROR_WORDS = 0.7;
const WARN_WORDS_FORMULAS = 0.2;
const LONG_FORMULA = 6; // такая формула («x^2-5x-14=0») сама по себе — примета: слова не важны
const WARN_WORDS_NUMBERS = 0.5;

const MATH = /\$\$([\s\S]+?)\$\$|(?<!\\)\$((?:\\\$|[^$])+?)\$/g;

/** Запись формулы без оформления: пробелы, \dfrac, \left, единицы в \text{}. */
export function plainFormula(src) {
  return String(src ?? '')
    .replace(/\\text\s*\{[^}]*\}(\^\{?\d\}?)?/g, '')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/\\(left|right|displaystyle|limits)(?![a-zA-Z])/g, '')
    .replace(/(?<!\\)\\(?:[,;:! ]|quad(?![a-zA-Z]))|~/g, '') // но не «\\ » — новая строка системы
    .replace(/\{,\}/g, '.')
    .replace(/\s+/g, '')
    .replace(/[.,;]+(?=\\\\|\\end)/g, '') // знаки в конце строк системы
    .replace(/\{(\w)\}/g, '$1')
    .replace(/(\d)\\?€/g, '$1');
}

const formulasOf = text => [...String(text ?? '').matchAll(MATH)].map(m => plainFormula(m[1] ?? m[2]).replace(/[.;,]+$/, ''));

/** Набор формул условия. Одиночные буквы («$x$», точка $M$) не считаются, однозначные числа — да. */
export const formulaKey = text => formulasOf(text).filter(f => f.length > 1 || /\d/.test(f)).sort().join('|');

/** Набор чисел условия со знаками: «−5x» и «5x» — разные. */
export function numberKey(text) {
  const plain = String(text ?? '').replace(MATH, (_, a, b) => ' ' + plainFormula(a ?? b) + ' ');
  const found = plain.match(/-?\d+(?:\.\d+)?/g) || [];
  return found.length > 1 ? found.sort().join(' ') : '';
}

/** Дословное совпадение: регистр, пробелы и оформление формул не важны, знаки, числа и единицы — важны. */
export const conditionKey = text => String(text ?? '')
  .replace(MATH, (_, a, b) => `$${plainFormula((a ?? b).replace(/\\text\s*\{([^}]*)\}/g, '«$1»'))}$`)
  .toLowerCase().replace(/\s+/g, ' ').replace(/ ?([.:;,?!]) ?/g, '$1').replace(/[.:]\$/g, ' $').trim();

/** Ответ без подписи и единиц; список корней — целиком, дробь a/b и десятичная — одно и то же. */
export function answerKey(answer) {
  const src = [...String(answer ?? '').matchAll(MATH)].map(m => m[1] ?? m[2]).join(';') || String(answer ?? '');
  const body = plainFormula(src).replace(/\^\{?\\circ\}?|\\%|\\pi(?=\\pi)/g, '');
  return body
    // Смешанное число: 4\frac{1}{4} — это 4,25, а не «4» и «0,25» подряд.
    .replace(/(?<![\d.^_])(\d+)\\frac\{?(\d+)\}?\{?(\d+)\}?/g, (m, n, a, b) => (Number(b) ? String(Number((Number(n) + a / b).toFixed(6))) : m))
    .replace(/\\frac\{?(\d+)\}?\{?(\d+)\}?/g, (m, a, b) => (Number(b) ? String(Number((a / b).toFixed(6))) : m))
    .split(/[;,](?![^(]*\))/)
    .map(part => part.replace(/^.*?(?<![<>\\])=/, ''))
    .map(part => (/^-?\d+\.\d+$/.test(part) ? String(Number(part)) : part))
    .filter(Boolean).join('|');
}

const stems = text => new Set(String(text ?? '').replace(MATH, ' ').toLowerCase().replace(/[^\p{L}]+/gu, ' ')
  .split(' ').filter(w => w.length > 3).map(w => w.slice(0, 5)));

/** Доля общих слов (по первым пяти буквам — падежи не мешают). Слов нет у обоих — 1. */
export function wordSimilarity(a, b) {
  const A = stems(a), B = stems(b);
  if (!A.size && !B.size) return 1;
  let common = 0;
  for (const w of A) if (B.has(w)) common++;
  return common / (A.size + B.size - common);
}

const conditionOf = row => row.condition_latex_lv || row.condition_latex || '';
const answerOf = row => row.answer_latex_lv || row.answer_latex || '';

/** Индекс строк базы: { id, condition_latex(_lv), answer_latex(_lv), is_published }. */
export function buildIndex(rows) {
  const index = { exact: new Map(), formulas: new Map(), numbers: new Map() };
  const put = (map, key, row) => { if (key) (map.get(key) || map.set(key, []).get(key)).push(row); };
  for (const row of rows) {
    const text = conditionOf(row);
    if (!text) continue;
    put(index.exact, conditionKey(text), row);
    put(index.formulas, formulaKey(text), row);
    put(index.numbers, numberKey(text), row);
  }
  return index;
}

/**
 * Повторы задания { c, a } (условие и ответ). exclude — id, которые не сравнивать (само задание, заменяемое).
 * Возвращает [{ id, level: 'error' | 'warn', why, words, row }], самые похожие первыми.
 */
export function findRepeats({ c, a }, index, { exclude = [] } = {}) {
  const skip = new Set(exclude);
  const found = new Map();
  const add = (row, level, why, words) => {
    const before = found.get(row.id);
    if (!before || (before.level === 'warn' && level === 'error')) found.set(row.id, { id: row.id, level, why, words, row });
  };
  for (const row of index.exact.get(conditionKey(c)) || []) {
    if (!skip.has(row.id)) add(row, 'error', 'условие совпадает', 1);
  }
  const mine = answerKey(a);
  const fk = formulaKey(c), nk = numberKey(c);
  const long = fk.split('|').some(f => f.length >= LONG_FORMULA);
  const compare = (rows, sameFormulas) => {
    for (const row of rows || []) {
      if (skip.has(row.id) || answerKey(answerOf(row)) !== mine) continue;
      const words = wordSimilarity(c, conditionOf(row));
      if (words < (!sameFormulas ? WARN_WORDS_NUMBERS : long ? 0 : WARN_WORDS_FORMULAS)) continue;
      const error = sameFormulas && words >= ERROR_WORDS && row.is_published;
      add(row, error ? 'error' : 'warn', sameFormulas ? 'те же формулы и ответ' : 'те же числа и ответ', words);
    }
  };
  if (fk) compare(index.formulas.get(fk), true);
  if (nk) compare(index.numbers.get(nk), false);
  return [...found.values()].sort((x, y) => (x.level === y.level ? y.words - x.words : x.level === 'error' ? -1 : 1));
}

/**
 * Задания контрольных для сверки новых задач каталога: { index, slugOf: id задания → слаг работы }.
 * papers — { id, slug, is_published }, items — состав, tasks — задания-черновики, archive — слаг архива заменённых.
 * Заменённое задание стоит в архиве и может остаться в старой снятой работе — его не берём; но если оно стоит
 * в опубликованной работе (откат), берём. Работы-черновики сверяем: скоро выйдут. Опубликованная задача,
 * поставленная в работу руками, — сама из каталога, её не берём.
 */
export function paperIndex({ papers, items, tasks, archive }) {
  const paperOf = new Map(papers.map(p => [Number(p.id), p]));
  const archived = new Set(items.filter(i => paperOf.get(Number(i.paper_id))?.slug === archive).map(i => Number(i.task_id)));
  const slugOf = new Map();
  for (const live of [false, true]) for (const i of items) { // опубликованные вторыми: в замечании — их слаг
    const paper = paperOf.get(Number(i.paper_id)), id = Number(i.task_id);
    if (!paper || paper.slug === archive || Boolean(paper.is_published) !== live || (!live && archived.has(id))) continue;
    slugOf.set(id, paper.slug);
  }
  return { slugOf, index: buildIndex(tasks.filter(t => !t.is_published && slugOf.has(Number(t.id)))) };
}

/**
 * Новая задача каталога { c, a } повторяет задание контрольной? Текст замечания или null.
 * Предупреждений здесь нет: у новой задачи сменить числа ничего не стоит, а среди «похожих» пар
 * 22.12.2026 треть оказалась той же задачей. Условие контрольной не печатаем — только работу и id.
 */
export function paperRepeat(task, { index, slugOf }) {
  const [r] = findRepeats(task, index);
  return r ? `повторяет задание контрольной ${slugOf.get(Number(r.id))} (#${r.id}): ${r.why}, слова ${Math.round(r.words * 100)} % — смени числа или вопрос` : null;
}

/** Строка для вывода: чем похоже и на что. */
export const repeatText = r => `${r.why} (слова ${Math.round(r.words * 100)} %): #${r.id}`
  + `${r.row.is_published ? '' : ' (черновик или другая работа)'} «${conditionOf(r.row).replace(/\s+/g, ' ').slice(0, 160)}»`;

/** Колонки, которые нужны индексу. */
export const REPEAT_COLS = 'id,is_published,condition_latex,condition_latex_lv,answer_latex,answer_latex_lv';
