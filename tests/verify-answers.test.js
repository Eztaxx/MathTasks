import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  latexToJs, compile, findRelation, extractRoots, extractIntervals, inSet,
  checkEquation, checkInequality
} from '../scripts/verify-answers.mjs';

/* В основной папке файлы в LF, и там ошибка незаметна: она всплывает
   только в свежей копии на Windows, где git ставит CRLF. */
describe('модуль подключается в любой копии репозитория', () => {
  it('без строки #! — с CRLF vitest не разбирает такой модуль', () => {
    const source = readFileSync(new URL('../scripts/verify-answers.mjs', import.meta.url), 'utf8');
    expect(source.startsWith('#!')).toBe(false);
  });
});

describe('LaTeX → вычислимое выражение', () => {
  const val = (tex, x) => compile(tex).fn(x);

  it('дроби, корни и степени', () => {
    expect(val('\\frac{x^2 - 4}{x - 2}', 5)).toBeCloseTo(7);
    expect(val('\\sqrt{x}', 9)).toBeCloseTo(3);
    expect(val('2x^2 - 7x + 3', 3)).toBeCloseTo(0);
  });

  it('подразумеваемое умножение', () => {
    expect(val('3(2x - 5) + 4', 4)).toBeCloseTo(13);
    expect(val('(x + 1)(x - 1)', 3)).toBeCloseTo(8);
  });

  it('десятичная запятая в обеих записях', () => {
    expect(val('x + 0{,}5', 1)).toBeCloseTo(1.5);
    expect(val('x + 0,5', 1)).toBeCloseTo(1.5);
  });

  it('логарифм с числовым и с буквенным основанием', () => {
    expect(val('\\log_2(x)', 8)).toBeCloseTo(3);
    expect(val('\\log_x(3x - 2)', 2)).toBeCloseTo(2);
  });

  it('модуль', () => {
    expect(val('|3x - 6|', 0)).toBeCloseTo(6);
  });

  /* Отказ должен быть явным: молчаливый неверный разбор опаснее, чем
     честное «не умею». */
  it('от незнакомых конструкций отказывается вслух', () => {
    expect(() => latexToJs('\\int_0^1 x\\,dx')).toThrow();
    expect(() => latexToJs('\\begin{cases} x = 1 \\end{cases}')).toThrow();
  });
});

describe('разбор ответа', () => {
  it('корни', () => {
    expect(extractRoots('$x = 4$')).toEqual([4]);
    expect(extractRoots('$x_1 = 3$, $x_2 = 0{,}5$')).toEqual([3, 0.5]);
    expect(extractRoots('$14$')).toEqual([14]);
  });

  it('множество корнями не считается', () => {
    expect(extractRoots('$x \\in [2; +\\infty)$')).toBeNull();
  });

  it('промежутки, включая бесконечные', () => {
    const ivs = extractIntervals('$x \\in (-\\infty; -2) \\cup [1; 3]$');
    expect(ivs).toHaveLength(2);
    expect(inSet(-5, ivs)).toBe(true);
    expect(inSet(-2, ivs)).toBe(false);
    expect(inSet(1, ivs)).toBe(true);
    expect(inSet(4, ivs)).toBe(false);
  });
});

describe('отбор: что вообще берём в проверку', () => {
  it('берёт то, что просят решить', () => {
    expect(findRelation('Решите уравнение $$3(2x - 5) + 4 = 5x - 7$$', '$x = 4$')).toBeTruthy();
  });

  /* Ровно та ловушка, на которой первый вариант выдал двенадцать
     ложных тревог: «$p = 0{,}8$» — это данное, а не уравнение. */
  it('не принимает данное за уравнение', () => {
    const t = 'Вероятность попадания равна $p = 0{,}8$. Найдите вероятность трёх попаданий.';
    expect(findRelation(t, '$0{,}4096$')).toBeNull();
  });

  it('молчит там, где решать не просят', () => {
    expect(findRelation('Дана функция $y = x^2 - 6x + 8$. Найдите вершину.', '$-1$')).toBeNull();
  });
});

describe('задача 162: неверный ответ должен быть пойман', () => {
  const condition = 'Решите неравенство: $\\log_x(3x - 2) \\le 2$.';
  const rel = findRelation(condition, '$x \\in [2; +\\infty)$');

  it('условие разбирается', () => {
    expect(rel).toBeTruthy();
    expect(rel.op).not.toBe('=');
  });

  it('исправленный ответ проходит', () => {
    const r = checkInequality(rel, extractIntervals('$x \\in [2; +\\infty)$'));
    expect(r.ok).toBe(true);
    expect(r.tested).toBeGreaterThan(10);
  });

  /* Тот самый ответ, что пролежал в базе: лишний промежуток (2/3; 1).
     Если проверка его пропустит — она бесполезна. */
  it('прежний ответ с лишним промежутком — не проходит', () => {
    const bad = extractIntervals('$x \\in \\left(\\frac{2}{3}; 1\\right) \\cup [2; +\\infty)$')
      || extractIntervals('$x \\in (0.6667; 1) \\cup [2; +\\infty)$');
    const r = checkInequality(rel, bad);
    expect(r.ok).toBe(false);
    expect(r.detail.length).toBeGreaterThan(0);
  });
});

/* Ложные тревоги 9898 и 12501: ответы в базе верные, а проверка читала
   «0{,}(3)» как оператор-запятую JS (0,(3)·x = 3x), а «1\dfrac{1}{2}» —
   как 1 · ½. Исправление не должно ослабить проверку: неверный ответ
   на тех же условиях обязан ловиться. */
describe('периодические дроби', () => {
  const val = (tex, x) => compile(tex).fn(x);

  it('считаются точно в обеих записях запятой', () => {
    expect(val('0{,}(3)', 0)).toBeCloseTo(1 / 3, 12);
    expect(val('2,(6)', 0)).toBeCloseTo(8 / 3, 12);
    expect(val('0{,}1(6)', 0)).toBeCloseTo(1 / 6, 12);
    expect(val('1{,}(142857)', 0)).toBeCloseTo(8 / 7, 12);
    expect(val('1.(142857)', 0)).toBeCloseTo(8 / 7, 12);
    expect(val('0{,}0(9)', 0)).toBeCloseTo(0.1, 12);
    expect(val('0{,}(09)', 0)).toBeCloseTo(1 / 11, 12);
    expect(val('-0{,}(3)x', 3)).toBeCloseTo(-1, 12);
  });

  it('скобка с выражением после десятичной дроби — по-прежнему умножение', () => {
    expect(val('0{,}5(x - 3)', 5)).toBeCloseTo(1);
  });

  it('оставшаяся запятая — отказ, а не оператор JS', () => {
    expect(() => latexToJs('x,(3)')).toThrow(/запятая/);
    expect(() => latexToJs('x^3 - 7x + 6 = 0,')).toThrow(/запятая/);
    /* Тонкий пробел \, — не запятая. */
    expect(val('x + 10\\,000', 0)).toBe(10000);
  });

  const condition = 'Решите уравнение $0{,}(3) \\cdot x = 2{,}(6)$.';
  it('задача 9898: верный ответ проходит', () => {
    const rel = findRelation(condition, '$x = 8$');
    expect(checkEquation(rel, extractRoots('$x = 8$')).ok).toBe(true);
  });
  it('задача 9898: неверный ответ ловится', () => {
    const rel = findRelation(condition, '$x = 9$');
    expect(checkEquation(rel, extractRoots('$x = 9$')).ok).toBe(false);
    /* x = 2 — корень при прежнем, ошибочном чтении (3x = 6). */
    expect(checkEquation(rel, extractRoots('$x = 2$')).ok).toBe(false);
  });

  it('в ответе — число, а не обрывок до запятой', () => {
    expect(extractRoots('$x = 0,(3)$')[0]).toBeCloseTo(1 / 3, 12);
    expect(extractRoots('$x = 0{,}1(6)$')[0]).toBeCloseTo(1 / 6, 12);
    const ivs = extractIntervals('$x \\in (0; 0{,}(3)]$');
    expect(ivs).toHaveLength(1);
    expect(ivs[0].hi).toBeCloseTo(1 / 3, 12);
  });
});

describe('смешанные числа', () => {
  const val = (tex, x) => compile(tex).fn(x);

  it('целая часть складывается, а не умножается', () => {
    expect(val('1\\dfrac{1}{2}', 0)).toBeCloseTo(1.5);
    expect(val('2\\frac{3}{4}', 0)).toBeCloseTo(2.75);
    expect(val('-1\\tfrac{1}{2}x', 2)).toBeCloseTo(-3);
    expect(val('\\frac{3\\frac{1}{2}}{7}', 0)).toBeCloseTo(0.5);
  });

  it('произведение остаётся произведением', () => {
    expect(val('2\\frac{x}{3}', 3)).toBeCloseTo(2);
    expect(val('x^2\\frac{1}{2}', 4)).toBeCloseTo(8);
    expect(val('0{,}5\\frac{1}{2}', 0)).toBeCloseTo(0.25);
  });

  const condition = 'Решите уравнение $\\dfrac{x + 3}{x} = 1\\dfrac{1}{2}$.';
  it('задача 12501: верный ответ проходит', () => {
    const rel = findRelation(condition, '$x = 6$');
    expect(checkEquation(rel, extractRoots('$x = 6$')).ok).toBe(true);
  });
  it('задача 12501: неверный ответ ловится', () => {
    const rel = findRelation(condition, '$x = 2$');
    /* x = −6 — корень при прежнем, ошибочном чтении ½. */
    expect(checkEquation(rel, extractRoots('$x = -6$')).ok).toBe(false);
    expect(checkEquation(rel, extractRoots('$x = 2$')).ok).toBe(false);
  });

  it('в ответе', () => {
    expect(extractRoots('$x = 1\\frac{1}{3}$')[0]).toBeCloseTo(4 / 3, 12);
    expect(extractRoots('$x = -2\\dfrac{3}{4}$')).toEqual([-2.75]);
  });
});

describe('ответ без имён корней', () => {
  /* Список через запятую с пробелом — два числа, а не десятичная дробь. */
  it('«2, 3» не читается как 2,3', () => {
    expect(extractRoots('$2$, $3$')).toBeNull();
    expect(extractRoots('$2,\\;3$')).toBeNull();
  });
});

describe('подстановка корней', () => {
  it('верный корень принимается', () => {
    const rel = findRelation('Решите уравнение $$2x^2 - 7x + 3 = 0$$', '$x_1 = 3$, $x_2 = 0{,}5$');
    expect(checkEquation(rel, [3, 0.5]).ok).toBe(true);
  });

  it('подменённый корень отвергается', () => {
    const rel = findRelation('Решите уравнение $$2x^2 - 7x + 3 = 0$$', '$x_1 = 3$, $x_2 = 0{,}5$');
    const r = checkEquation(rel, [3, 0.6]);
    expect(r.ok).toBe(false);
    expect(r.detail[0]).toMatch(/0\.6/);
  });
});
