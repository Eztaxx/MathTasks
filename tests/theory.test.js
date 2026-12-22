import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import '../public/plotter.js';
import { drawingIssues, numberMismatch } from '../public/lib.js';
import { formulas, near, answerParts, unchecked, identical, pointCheck, isWholeSide } from './theory-answer.js';

/* Конспекты «Теория» (public/data/theory): ошибка в них хуже ошибки в
   задаче — по конспекту учатся. Здесь проверяется всё, что можно проверить
   без человека: оба языка, формулы, числа в примерах. */
// KaTeX той же версии, что на сайте; файл — UMD, поэтому как в add-tasks (common.mjs).
const katexModule = { exports: {} };
new Function('module', 'exports', readFileSync(new URL('../.claude/skills/add-tasks/vendor/katex.min.js', import.meta.url), 'utf8'))(katexModule, katexModule.exports);
const katex = katexModule.exports;
const { parseExpr } = globalThis.MathPlotter;
const dir = new URL('../public/data/theory/', import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const ids = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'));
const notes = ids.map(id => JSON.parse(readFileSync(new URL(`${id}.json`, dir), 'utf8')));

const pairs = note => [
  ['правило', note.rule], ['ошибка', note.mistake],
  ...note.examples.flatMap((ex, i) => [[`пример ${i + 1}: условие`, ex.task], [`пример ${i + 1}: решение`, ex.steps], [`пример ${i + 1}: ответ`, ex.answer]])
];

describe('теория: список и файлы', () => {
  it('index.json — ровно те файлы, что лежат рядом', () => {
    const files = readdirSync(dir).filter(name => name !== 'index.json' && name.endsWith('.json')).map(name => Number(name.replace('.json', '')));
    expect([...ids].sort((a, b) => a - b)).toEqual(files.sort((a, b) => a - b));
    expect(new Set(ids).size).toBe(ids.length);
    notes.forEach((note, i) => expect(note.id).toBe(ids[i]));
    expect(new Set(notes.map(note => note.code)).size).toBe(notes.length);
  });
});

describe.each(notes.map(note => [note.code, note]))('теория %s', (_, note) => {
  it('оба языка, без разметки, не длиннее экрана', () => {
    expect(note.code).toMatch(/^\d+\.\d+\.\d+$/);
    expect(note.examples.length).toBeGreaterThanOrEqual(1);
    expect(note.examples.length).toBeLessThanOrEqual(2);
    for (const [name, pair] of pairs(note)) {
      for (const lang of ['lv', 'ru']) {
        expect(pair[lang]?.trim(), `${name} ${lang}`).toBeTruthy();
        expect(pair[lang], `${name} ${lang}`).not.toMatch(/<\/?[a-z]|&[a-z]+;/i);
        expect(pair[lang].length, `${name} ${lang}`).toBeLessThanOrEqual(600);
        expect((pair[lang].match(/\$/g) || []).length % 2, `${name} ${lang}: пара $`).toBe(0);
        expect(pair[lang], `${name} ${lang}`).not.toMatch(/\$\$|\*\*|^#|\p{Extended_Pictographic}/mu);
      }
      // Есть слова вне формул — русский текст должен быть русским, а не копией латышского.
      const words = pair.ru.replace(/\$[^$]*\$/g, ' ');
      if (/\p{L}{3,}/u.test(words)) expect(words, `${name} ru`).toMatch(/[а-яё]{3,}/i);
      expect(words, `${name} ru: единицы по-русски, буквы — в формулах`).not.toMatch(/[a-zāčēģīķļņšūž]/);
      expect(numberMismatch(pair.ru, pair.lv), `${name}: числа в двух языках`).toBe(null);
      expect(pair.lv, name).not.toMatch(/[а-яё]/i);
      // Формулы в двух языках — одни и те же и в том же порядке.
      expect(formulas(pair.lv), name).toEqual(formulas(pair.ru));
    }
  });

  it('формулы собираются без ошибок', () => {
    for (const [name, pair] of pairs(note)) {
      expect(formulas(pair.lv).join(' '), `${name}: слова и единицы — вне формул`).not.toMatch(/\\(text|mathrm|textrm|mbox|operatorname)/);
      for (const tex of [...formulas(pair.lv), ...formulas(pair.ru)]) {
        expect(() => katex.renderToString(tex, { throwOnError: true, strict: 'error' }), `${name}: ${tex}`).not.toThrow();
      }
    }
  });

  it('числа примеров сходятся с условием', () => {
    for (const example of note.examples) {
      // Без чисел (определение, признак) проверять нечего — тогда причина словами.
      expect(example.answer.lv + example.answer.ru).not.toMatch(/Atbilde|Ответ/i); // слово ставит страница
      const answer = example.answer.lv;
      expect(answer.replace(/\$[^$]*\$/g, ' '), 'числа ответа — внутри $…$').not.toMatch(/\d/);
      if (!example.check.length) expect(example.noCheck, 'нет ни проверок, ни причины').toBeTruthy();
      expect(unchecked(answer, example.task.lv, example.check, example.noCheck, parseExpr), 'в ответе не проверено').toEqual([]);
      for (const { expr, x, is, same, as, given } of example.check) {
        if (given) { // выразить букву: ответ подставляется в эту формулу (unchecked)
          expect(formulas(example.task.lv).map(tex => tex.replace(/\s/g, ''))).toContain(given.replace(/\s/g, ''));
          continue;
        }
        if (same) { // тождество: выражение из условия и ответ
          expect(isWholeSide(same, example.task.lv), `«${same}» — не вся формула условия`).toBe(true);
          expect(as.replace(/\s/g, '')).not.toBe(same.replace(/\s/g, ''));
          expect(identical(same, as, /(>|\\geq?(slant)?)\s*0/.test(example.task.lv)), `${same} = ${as}`).toBe(true);
          continue;
        }
        const value = parseExpr(expr)(x ?? 0);
        // Число само себя не подтверждает: нужно вычисление.
        if (x === undefined) expect(expr, 'проверка без вычисления').toMatch(/[\d)i]\s*[-+*/^]\s*[\d(a-z]|[a-z]\(/);
        // Проверяем то самое выражение, что в условии и на рисунке, а не похожее.
        // Без x это вычисление из решения: {"expr": "sqrt(6^2+8^2)", "is": "10"}.
        if (x !== undefined) expect(pointCheck({ x, is }, parseExpr(expr), example.task.lv, answer).known, `«${expr}» — не сторона равенства из условия или ответа`).toBe(true);
        if (example.figure?.abc && x !== undefined) {
          const [a, b, c] = example.figure.abc;
          expect(a * x * x + b * x + c).toBeCloseTo(value, 9);
        }
        const label = `${expr} при x = ${x}: ${value}`;
        if (is === '<0') expect(value, label).toBeLessThan(0);
        else if (is === '>0') expect(value, label).toBeGreaterThan(0);
        else expect(near(value, Number(is)), label).toBe(true);
      }
    }
  });
});

describe('теория: разбор ответа', () => {
  const values = tex => answerParts(tex).map(part => part.vars ? part.tex : Number(part.value.toFixed(6)));
  it.each([
    ['$x_1 = -1$, $x_2 = 2{,}5$', [-1, 2.5]], ['$f(2) = 5$', [5]], ['$S_{ABC} = 24$ cm$^2$', [24]], ['$h_a = 5$', [5]],
    ['$x \\leqslant 3$', [3]], ['$x \\approx 2{,}3$', [2.3]], ['$x \\in (-2; 3)$', [-2, 3]], ['$x \\in (-\\infty; -2] \\cup [3; +\\infty)$', [-2, 3]],
    ['$-3 < x \\le 5$', [-3, 5]], ['$A \\cup B = \\{1; 2; 5\\}$', [1, 2, 5]], ['$2^7$', [128]], ['$3{,}2 \\cdot 10^5$', [320000]],
    ['$\\dfrac{\\sqrt{3}}{2}$', [0.866025]], ['$2\\dfrac{1}{3}$', [2.333333]], ['$\\angle ABC = 30^\\circ$', [30]], ['$AB = 4\\sqrt{3}$ cm', [6.928203]],
    ['$25\\pi$', [78.539816]], ['$x = \\pm 3$', [3, -3]], ['$P(A) = \\dfrac{1}{6}$', [0.166667]], ['$(1; -4)$', [1, -4]], ['$40\\%$', [40]],
    ['$\\triangle ABC \\sim \\triangle DEF$', []], ['$y = 2x + 1$', ['2x + 1']], ['$6x^5y^2$', ['6x^5y^2']], ['$y = x$', ['x']], ['$a_{10} = 29$', [29]],
    ['$1\\,500$', [1500]], ['$12\\ 000$', [12000]], ['$A(2; 3)$', [2, 3]], ['$\\angle 1 = 40^\\circ$', [40]], ['$x \\in \\mathbb{R}$', []], ['$\\frac12$', [0.5]]
  ])('%s', (tex, expected) => expect(values(tex)).toEqual(expected));

  const left = (answer, task, check, noCheck) => unchecked(answer, task, check, noCheck, parseExpr);
  it('верные ответы проходят', () => {
    expect(left('$x = 4$', '$2x + 3 = 11$', [{ expr: '2*x+3', x: 4, is: '11' }])).toEqual([]);
    expect(left('$x = 4$', '$2x + 3 = x + 7$', [{ expr: '2*x+3', x: 4, is: '11' }])).toEqual([]);
    expect(left('$x = 6$', '$\\dfrac{x}{2} + 1 = 4$', [{ expr: 'x/2+1', x: 6, is: '4' }])).toEqual([]);
    expect(left('$x \\in (-2; 3)$', '$x^2 - x - 6 < 0$', [{ expr: 'x^2-x-6', x: -2, is: '0' }, { expr: 'x^2-x-6', x: 3, is: '0' }])).toEqual([]);
    expect(left('$x \\approx 2{,}3$', '', [{ expr: '16/7', is: '2.28571429' }])).toEqual([]);
    expect(left('$y = 2x + 1$', '$A(0; 1)$, $B(3; 7)$', [{ expr: '2*x+1', x: 0, is: '1' }, { expr: '2*x+1', x: 3, is: '7' }])).toEqual([]);
    expect(left('$s = 60t$', '$t = 2$, $s = 120$; $t = 3$, $s = 180$', [{ expr: '60*x', x: 2, is: '120' }, { expr: '60*x', x: 3, is: '180' }])).toEqual([]);
    expect(left('$h = \\dfrac{2S}{a}$', '$S = \\dfrac{ah}{2}$', [{ given: 'S = \\dfrac{ah}{2}', solve: 'h' }])).toEqual([]);
    expect(left('$x^2 - 9 = (x-3)(x+3)$', '$x^2 - 9$', [{ same: 'x^2 - 9', as: '(x-3)(x+3)' }])).toEqual([]);
    expect(left('$\\{1; 2\\}$', '', [], 'перечень')).toEqual([]);
    expect(left('$(4; 1)$', '$x + y = 5$, $x - y = 3$', [{ expr: '(5+3)/2', is: '4' }, { expr: '5-4', is: '1' }])).toEqual([]);
    expect(left('$x = 4$, $y = 1$', '$x + y = 5$, $x - y = 3$', [{ expr: '(5+3)/2', is: '4' }, { expr: '5-4', is: '1' }])).toEqual([]);
    expect(left('$x_1 = 2$, $x_2 = 3$', '$x^2 - 5x + 6 = 0$', [{ expr: '(5-1)/2', is: '2' }, { expr: '(5+1)/2', is: '3' }])).toEqual([]);
    expect(left('$x \\in (0; 3)$', '$x > 0$, $2x < 6$', [{ expr: '6/2', is: '3' }, { expr: '2*0', is: '0' }])).toEqual([]);
    expect(left('$-5$', '$3x + 1$, $x = -2$', [{ expr: '3*x+1', x: -2, is: '-5' }])).toEqual([]);
    expect(left('$y = 3x$', '$A(2; 6)$', [{ expr: '3*x', x: 2, is: '6' }])).toEqual([]);
    expect(left('$a_n = 3n + 2$', '$a_1 = 5$, $a_2 = 8$', [{ expr: '3*x+2', x: 1, is: '5' }, { expr: '3*x+2', x: 2, is: '8' }])).toEqual([]);
    expect(left('$a = \\sqrt{c^2 - b^2}$', '$c^2 = a^2 + b^2$', [{ given: 'c^2 = a^2 + b^2', solve: 'a' }])).toEqual([]);
    expect(left('$d = \\dfrac{a_n - a_1}{n - 1}$', '$a_n = a_1 + (n-1)d$', [{ given: 'a_n = a_1 + (n-1)d', solve: 'd' }])).toEqual([]);
  });

  it('неверный или непроверенный ответ виден', () => {
    const signs = [[-2, '0'], [3, '0'], [0, '<0'], [-3, '>0'], [4, '>0']].map(([x, is]) => ({ expr: 'x^2-x-6', x, is }));
    expect(left('$x \\in (-3; 4)$', '$x^2 - x - 6 < 0$', signs)).toEqual(['x: край -3', 'x: край 4', '-3', '4']);
    expect(left('$x = 5$', '$2x + 3 = 11$', [{ expr: '2*x+3', x: 5, is: '13' }])).toEqual(['x = 5', '5']);
    expect(left('$x = 7$', '$2x + 3 = 11$', [{ expr: '(11+3)/2', is: '7' }])).toEqual(['x = 7']);
    expect(left('$x = 5$', '$2x + 3 = 11$', [{ expr: 'x', x: 5, is: '5' }])).toContain('x = 5');
    expect(left('$(4; 1)$', '$y = 5 - x$, $y = x - 1$', [{ expr: '5-x', x: 4, is: '1' }])).toContain('(4; 1)');
    expect(left('$x = 4$, $y = 1$', '$x + y = 5$, $x - y = 1$', [{ expr: '8/2', is: '4' }, { expr: '5-4', is: '1' }])).toEqual(['x = 4', 'y = 1']);
    expect(left('$7$', '$3x + 1$, $x = -2$', [{ expr: '3*x+1', x: 2, is: '7' }])).toEqual(['7']);
    expect(left('$d = \\dfrac{100(a_n - a_1)}{n}$', '$a_n = a_1 + (n-1)d$', [{ given: 'a_n = a_1 + (n-1)d', solve: 'd' }])).toHaveLength(1);
    expect(left('$2(x+3) = 2x + 3$', '$2(x+3) = 2x + 3$', [])).toHaveLength(2);
    expect(identical('a_1 + a_2', '2a')).toBe(false);
    expect(left('$x = -1{,}5$', '$2x + 3 = 11$', [{ expr: '2*x+3', x: -1.5, is: '0' }])).toEqual(['x = -1.5', '-1.5']);
    expect(left('$3x$', '$5x - 3x$', [])).toEqual(['3x']);
    expect(left('$y = 2x + 2$', '$A(0; 1)$, $B(3; 7)$', [{ expr: '2*x+2', x: 0, is: '2' }, { expr: '2*x+2', x: 3, is: '8' }])).toEqual(['2x + 2']);
    expect(left('$h = \\dfrac{S}{a}$', '$S = \\dfrac{ah}{2}$', [{ given: 'S = \\dfrac{ah}{2}', solve: 'h' }])).toHaveLength(1);
    expect(left('$h = \\dfrac{3S}{a}$', '$S = \\dfrac{ah}{2}$', [{ given: 'S = \\dfrac{ah}{2}', solve: 'h' }])).toHaveLength(1);
    expect(left('$x \\approx 2{,}4$', '', [{ expr: '16/7', is: '2.28571429' }])).toEqual(['2.4']);
    expect(left('$5x^6$', '$(x^3)^2$', [{ expr: '6*2^5', is: '192' }])).toEqual(['5x^6']);
    expect(left('$12$', '', [], 'перечень')).toEqual(['12']);
    expect(left('$1234568$', '', [{ expr: '1234560+7', is: '1234567' }])).toEqual(['1234568']);
    expect(isWholeSide('(x+1)^2', '$2(x+1)^2$')).toBe(false);
    expect(identical('(2x^2y)^3', '8x^6y^3')).toBe(true);
    expect(identical('(2x^2y)^3', '6x^6y^3')).toBe(false);
    expect(identical('\\dfrac{x^2-9}{x-3}', 'x+3')).toBe(true);
    expect(identical('\\sqrt{x^2}', 'x')).toBe(false);
    expect(identical('\\sqrt{x^2}', 'x', true)).toBe(true);
    expect(() => answerParts('$x \\foo 3$')).toThrow(/не разобрать/);
    expect(() => answerParts('$x = 2 3$')).toThrow(/не разобрать/);
  });
});

describe('теория: рисунки', () => {
  const figures = notes.flatMap(note => note.examples.filter(ex => ex.figure).map(ex => [note.code, ex.figure, ex, note]));

  it('у графиков и неравенств рисунок есть', () => {
    expect(figures.map(([code]) => code)).toEqual(expect.arrayContaining(['9.5.2', '9.5.3']));
  });

  const drawings = figures.filter(([, figure]) => figure.file);

  it('у каждого чертежа свой файл, лишних файлов нет', () => {
    const files = readdirSync(dir).filter(name => !name.endsWith('.json'));
    expect(drawings.map(([, figure]) => figure.file).sort()).toEqual(files.sort());
    expect(figures.every(([, figure]) => Boolean(figure.file) !== Boolean(figure.abc))).toBe(true);
    for (const [code, { file, alt }, example, note] of drawings) {
      expect(file, code).toBe(`${note.id}${note.examples.indexOf(example) ? '-2' : ''}.svg`);
      const svg = readFileSync(new URL(file, dir), 'utf8');
      expect(svg, file).toMatch(/^<svg [^>]*viewBox='0 0 400 260'/);
      expect(svg, file).not.toMatch(/<script|<foreignObject|<image|href|\son\w+=|NaN/i);
      expect(drawingIssues(svg), file).toBe(null);
      expect(alt.lv, file).toBeTruthy();
      expect(alt.ru, file).toMatch(/[а-яё]/i);
    }
  });

  it.each(figures.filter(([, figure]) => figure.abc))('%s: точки лежат на параболе, подпись — на двух языках', (_, figure, example) => {
    const [a, b, c] = figure.abc;
    for (const [x, y, label] of figure.points) {
      expect(a * x * x + b * x + c).toBeCloseTo(y, 9);
      expect(x).toBeGreaterThan(figure.from);
      expect(x).toBeLessThan(figure.to);
      // Подпись — координаты точки или одно число на оси.
      const numbers = (label.replace(/−/g, '-').replace(/(\d),(\d)/g, '$1.$2').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
      expect(numbers, label).toEqual(numbers.length === 2 ? [x, y] : [y === 0 ? x : y]);
    }
    if (figure.mark) {
      const signs = { '<0': /<0/, '>0': />0/, '<=0': /\\leq?(slant)?0/, '>=0': /\\geq?(slant)?0/ };
      expect(example.task.lv.replace(/\s/g, '')).toMatch(signs[figure.mark]);
      // Границы закраски берутся из точек на оси: без корня закрасилось бы лишнее.
      const d = b * b - 4 * a * c;
      const roots = d < 0 ? [] : [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)];
      for (const root of roots) expect(figure.points.some(([x, y]) => y === 0 && Math.abs(x - root) < 1e-9), `корень ${root}`).toBe(true);
    }
    expect(figure.alt.lv).toBeTruthy();
    expect(figure.alt.ru).toMatch(/[а-яё]/i);
    expect(numberMismatch(figure.alt.ru, figure.alt.lv)).toBe(null);
  });
});

describe('теория: блок на странице', () => {
  const app = read('../public/app.js');
  const code = app.slice(app.indexOf('let theoryIds = new Set()'), app.indexOf('function resetUcChapterHead()'));

  it('текст из файла выводится через renderMath, а не разметкой', () => {
    expect(code).toContain('window.MathTasks.renderMath(block, line)');
    // Единственный innerHTML — каркас блока с подписью из словаря.
    expect(code.match(/innerHTML/g)).toHaveLength(1);
    expect(code).toContain("block.className = 'math'");
  });

  it('список конспектов не пришёл или сломан — теории нет, страница работает', async () => {
    const load = fetchMock => new Function('fetch', `${code}\nreturn fetchTheoryIds();`)(fetchMock);
    expect([...await load(async () => new Response('[259, 260]'))]).toEqual([259, 260]);
    // Отсутствующий файл сайт отдаёт HTML-оболочкой с кодом 200.
    expect((await load(async () => new Response('<!doctype html>'))).size).toBe(0);
    expect((await load(async () => new Response('', { status: 503 }))).size).toBe(0);
    expect((await load(async () => { throw new Error('нет сети'); })).size).toBe(0);
    expect((await load(async () => new Response('{"a":1}'))).size).toBe(0);
  });
});
