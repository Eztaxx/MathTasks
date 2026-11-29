// Ядро проверки чертежей scripts/lib/fig-core.mjs: верный чертёж доказан, каждая ошибка ловится.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkFig, conditionPoints } from '../scripts/lib/fig-core.mjs';
import { polar } from '../scripts/figs/figlib.mjs';

new Function(readFileSync('public/lib.js', 'utf8'))();
const lib = globalThis.MathTasksLib;

const O = [0, 0];
const on = a => polar(O, 5, a);
const COND = 'Точки $A$, $B$ и $C$ лежат на окружности с центром $O$, центральный угол $AOB$ равен $110^\\circ$. Точка $C$ лежит на большей дуге $AB$. Найдите вписанный угол $ACB$.';
const ANSWER = '$\\angle ACB = 55^\\circ$';

const base = (over = {}) => ({
  pts: { O, A: on(215), B: on(325), C: on(90) },
  draw: [['circ', 'O', 'A'], ['seg', 'OA'], ['seg', 'OB'], ['seg', 'CA'], ['seg', 'CB'], ['arc', 'AOB']],
  given: [['onCirc', 'ABC', 'O'], ['ang', 'AOB', 110], ['major', 'C', 'AB', 'O']],
  ask: [['ang', 'ACB']],
  ...over,
});
const run = (spec, opts = {}) => checkFig(spec, { condition: COND, answer: ANSWER, lib, ...opts });
const has = (list, re) => list.some(s => re.test(s));

describe('fig-core: checkFig', () => {
  it('верный чертёж доказан', () => {
    const r = run(base());
    expect(r.errors).toEqual([]);
    expect(r.review).toEqual([]);
    expect(r.verdict).toBe('proved');
    expect(r.svg).toMatch(/^<svg/);
  });

  it('1. ang AOB 110 при угле 100 на чертеже — error', () => {
    const r = run(base({ pts: { O, A: on(220), B: on(320), C: on(90) } }));
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /ang.*AOB.*не выполнен/)).toBe(true);
  });

  it('2. ask ACB при ответе 60° — error', () => {
    const r = run(base(), { answer: '$\\angle ACB = 60^\\circ$' });
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /ask ang ACB/)).toBe(true);
  });

  it('3. C на меньшей дуге при факте major — error', () => {
    const r = run(base({ pts: { O, A: on(215), B: on(325), C: on(270) } }));
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /major.*не выполнен/)).toBe(true);
  });

  it('4. подпись лишней D, которой нет в условии — error', () => {
    const spec = base();
    spec.pts.D = on(150);
    spec.draw.push(['seg', 'DA']);
    const r = run(spec);
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /подпись D не названа в условии/)).toBe(true);
  });

  it('5. hide: [O], хотя O названа в условии — error', () => {
    const r = run(base({ hide: ['O'] }));
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /точка O названа в условии, а подпись спрятана/)).toBe(true);
  });

  it('6. знак right ACB при угле не 90° — error', () => {
    const spec = base();
    spec.draw.push(['right', 'ACB']);
    const r = run(spec);
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /знак прямого угла ACB/)).toBe(true);
  });

  it('7. tick с одинаковым n на неравных отрезках — error', () => {
    const spec = base();
    spec.draw.push(['tick', 'OA', 1], ['tick', 'AB', 1]);
    const r = run(spec);
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /одинаковые отметки \(tick\)/)).toBe(true);
  });

  it('8. окружность радиуса 3, точки на радиусе 5, факт onCirc — error', () => {
    const spec = base();
    spec.draw[0] = ['circ', 'O', 3];
    const r = run(spec);
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /onCirc.*не выполнен/)).toBe(true);
  });

  it('9. «хорда AB равна 14 см» без факта len — review про длину 14', () => {
    const r = run(base(), { condition: COND + ' Хорда $AB$ равна $14$ см.' });
    expect(has(r.review, /длина 14/)).toBe(true);
    expect(r.verdict).not.toBe('proved');
  });

  it('10. «биссектриса» без факта bis — review', () => {
    const r = run(base(), { condition: COND + ' Луч $CO$ — биссектриса угла.' });
    expect(has(r.review, /биссектриса/)).toBe(true);
    expect(r.verdict).not.toBe('proved');
  });

  it('11. bis с лучом не из вершины — error', () => {
    const spec = base();
    spec.pts.D = on(150);
    spec.draw.push(['seg', 'DC']);
    spec.given.push(['bis', 'DC', 'ACB']);
    const r = run(spec, { condition: COND + ' Точка $D$ на окружности.' });
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /луч начинается не в вершине угла/)).toBe(true);
  });

  it('12. ответ с двумя числами при одном ask — review', () => {
    const r = run(base(), { answer: '$55^\\circ$ или $60^\\circ$' });
    expect(has(r.review, /из ответа по чертежу не сверено/)).toBe(true);
    expect(r.verdict).toBe('review');
  });

  it('13. факт с нехваткой букв — error, без исключения', () => {
    const spec = base();
    spec.given.push(['ang', 'AB', 90]);
    let r;
    expect(() => { r = run(spec); }).not.toThrow();
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /"ang","AB",90/)).toBe(true);
  });

  it('14. ряд A_1, A_2, \\ldots, A_{5} даёт A1…A5', () => {
    const s = conditionPoints('Точки $A_1, A_2, \\ldots, A_{5}$ лежат на прямой.');
    expect([...s].sort()).toEqual(['A1', 'A2', 'A3', 'A4', 'A5']);
  });

  it('15. подписанная точка вне элементов получает точку в SVG', () => {
    const spec = base();
    spec.pts.E = on(150);
    const withE = run(spec, { condition: COND + ' Точка $E$ на окружности.' });
    const without = run(base());
    const dots = s => (s.match(/<circle[^>]* r='2\.8'/g) || []).length;
    expect(dots(withE.svg)).toBe(dots(without.svg) + 1);
  });
});
