// Доработки fig-core для 7 класса: новые факты (opp, order, ext, perim, sym, ratioAng), луч и прямая,
// ask perim, слова условия и правило «отметка на чертеже — только то, что дано».
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkFig } from '../scripts/lib/fig-core.mjs';

new Function(readFileSync('public/lib.js', 'utf8'))();
const lib = globalThis.MathTasksLib;
const has = (list, re) => list.some(s => re.test(s));

// Прямая MN пересекает две прямые (через K и L), точки на MN в порядке M, A, B, N
const COND_X = 'Прямая $MN$ пересекает две прямые в точках $A$ и $B$, точки на ней идут в порядке $M$, $A$, $B$, $N$. Точки $K$ и $L$ лежат по разные стороны от прямой $MN$. Известно, что $\\angle MAK = 56^\\circ$. Найдите угол $KAB$.';
const rad = d => d * Math.PI / 180;
const cross = (over = {}) => ({
  pts: { M: [0, 6], A: [0, 4], B: [0, 0], N: [0, -2], K: [4 * Math.sin(rad(56)), 4 + 4 * Math.cos(rad(56))], L: [-4 * Math.sin(rad(56)), -4 * Math.cos(rad(56))] },
  draw: [['line', 'MN'], ['ray', 'AK'], ['ray', 'BL']],
  given: [['order', 'MABN'], ['opp', 'K', 'L', 'MN'], ['ang', 'MAK', 56]],
  ask: [['ang', 'KAB']],
  ...over,
});
const runX = (spec, answer = '$\\angle KAB = 124^\\circ$') => checkFig(spec, { condition: COND_X, answer, lib });

describe('fig-core: факты 7 класса', () => {
  it('прямые, порядок и «по разные стороны» — доказан', () => {
    const r = runX(cross());
    expect(r.errors).toEqual([]);
    expect(r.review).toEqual([]);
    expect(r.verdict).toBe('proved');
  });
  it('order: точки не в том порядке — ошибка', () => {
    expect(has(runX(cross({ given: [['order', 'MBAN'], ['opp', 'K', 'L', 'MN'], ['ang', 'MAK', 56]] })).errors, /order/)).toBe(true);
  });
  it('opp: точки по одну сторону — ошибка', () => {
    const p = cross().pts;
    const r = runX(cross({ pts: { ...p, L: [-p.L[0], p.L[1]] } }));
    expect(has(r.errors, /opp/)).toBe(true);
  });
  it('side: точка на самой прямой — ошибка', () => {
    const r = runX(cross({ given: [['order', 'MABN'], ['opp', 'K', 'L', 'MN'], ['side', 'K', 'B', 'MN'], ['ang', 'MAK', 56]] }));
    expect(has(r.errors, /side/)).toBe(true);
  });
  it('нет факта порядка при «в порядке» в условии — на просмотр', () => {
    const r = runX(cross({ given: [['opp', 'K', 'L', 'MN'], ['ang', 'MAK', 56]] }));
    expect(r.verdict).toBe('review');
    expect(has(r.review, /порядок точек/)).toBe(true);
  });

  const COND_E = 'На продолжении стороны $AB$ треугольника $ABC$ за точку $B$ отмечена точка $D$. Найдите угол $CBD$, если $\\angle ABC = 70^\\circ$.';
  const ext = (D = [7, 0]) => ({ pts: { A: [0, 0], B: [4, 0], C: [4 + 3 * Math.cos(rad(110)), 3 * Math.sin(rad(110))], D },
    draw: [['poly', 'ABC'], ['seg', 'BD']], given: [['ext', 'D', 'AB'], ['ang', 'ABC', 70]], ask: [['ang', 'CBD']] });
  it('ext: точка за B — доказан', () => {
    const r = checkFig(ext(), { condition: COND_E, answer: '$\\angle CBD = 110^\\circ$', lib });
    expect(r.errors).toEqual([]);
    expect(r.verdict).toBe('proved');
  });
  it('ext: точка между A и B — ошибка', () => {
    const r = checkFig(ext([2, 0]), { condition: COND_E, answer: '$\\angle CBD = 110^\\circ$', lib });
    expect(has(r.errors, /ext/)).toBe(true);
  });

  const COND_P = 'Периметр равнобедренного треугольника $ABC$ с основанием $AC$ равен $32$ см, боковая сторона $AB = 10$ см. Найдите основание $AC$.';
  const tri = (over = {}) => ({ pts: { A: [0, 0], C: [12, 0], B: [6, 8] }, draw: [['poly', 'ABC'], ['tick', 'AB'], ['tick', 'BC']],
    given: [['perim', 'ABC', 32], ['len', 'AB', 10], ['eq', 'AB', 'BC']], ask: [['len', 'AC']], ...over });
  it('perim и равнобедренный — доказан', () => {
    const r = checkFig(tri(), { condition: COND_P, answer: '$AC = 12$ см', lib });
    expect(r.errors).toEqual([]);
    expect(r.review).toEqual([]);
    expect(r.verdict).toBe('proved');
  });
  it('perim: периметр на чертеже другой — ошибка', () => {
    const r = checkFig(tri({ given: [['perim', 'ABC', 30], ['len', 'AB', 10], ['eq', 'AB', 'BC']] }), { condition: COND_P, answer: '$AC = 12$ см', lib });
    // масштаб берётся из первого факта длины, поэтому расхождение может показать и len AB
    expect(r.verdict).toBe('error');
    expect(has(r.errors, /perim|len/)).toBe(true);
  });
  it('ask perim сверяется с ответом', () => {
    const cond = 'Стороны треугольника $ABC$: $AB = 10$ см, $BC = 10$ см, $AC = 12$ см. Найдите периметр треугольника.';
    const spec = { pts: { A: [0, 0], C: [12, 0], B: [6, 8] }, draw: [['poly', 'ABC']],
      given: [['len', 'AB', 10], ['len', 'BC', 10], ['len', 'AC', 12]], ask: [['perim', 'ABC']] };
    expect(checkFig(spec, { condition: cond, answer: '$P = 32$ см', lib }).verdict).toBe('proved');   // «найдите периметр» закрыт ask
    expect(checkFig(spec, { condition: cond, answer: '$P = 30$ см', lib }).verdict).toBe('error');
  });
  it('равнобедренный без факта eq — на просмотр', () => {
    const r = checkFig(tri({ draw: [['poly', 'ABC']], given: [['perim', 'ABC', 32], ['len', 'AB', 10]] }), { condition: COND_P, answer: '$AC = 12$ см', lib });
    expect(has(r.review, /равные стороны/)).toBe(true);
  });

  it('sym: точки симметричны относительно прямой — верно; нет — ошибка', () => {
    const cond = 'Точки $A$ и $B$ симметричны относительно прямой $MN$.';
    const spec = P => ({ pts: { M: [0, -3], N: [0, 3], A: [-2, 1], B: P }, draw: [['line', 'MN'], ['seg', 'AB', 'dash']], given: [['sym', 'A', 'B', 'MN']] });
    expect(checkFig(spec([2, 1]), { condition: cond, answer: '', lib }).errors).toEqual([]);
    expect(has(checkFig(spec([2, 1.5]), { condition: cond, answer: '', lib }).errors, /sym/)).toBe(true);
  });
  it('ratioAng: угол B вдвое больше угла A', () => {
    const cond = 'В прямоугольном треугольнике $ABC$ с прямым углом $C$ угол $B$ в $2$ раза больше угла $A$.';
    const spec = r => ({ pts: { C: [0, 0], A: [Math.sqrt(3) * 4, 0], B: [0, 4] }, draw: [['poly', 'ABC'], ['right', 'ACB']],
      given: [['ang', 'ACB', 90], ['ratioAng', 'ABC', 'BAC', r]] });
    expect(checkFig(spec(2), { condition: cond, answer: '', lib }).errors).toEqual([]);
    expect(has(checkFig(spec(3), { condition: cond, answer: '', lib }).errors, /ratioAng/)).toBe(true);
  });
  it('вырожденные факты — ошибка, а не тихое «верно»', () => {
    const cond = 'Точки $A$, $B$, $C$ и $D$, $M$, $N$.';
    const run = given => checkFig({ pts: { A: [0, 0], B: [1, 0], C: [2, 1], D: [0, 0], M: [3, 3], N: [3, 3] }, draw: [['seg', 'AB'], ['seg', 'BC'], ['seg', 'MC']], given }, { condition: cond, answer: '', lib });
    expect(run([['order', 'ABD']]).verdict).toBe('error');          // крайние точки совпадают
    expect(run([['ext', 'C', 'AD']]).verdict).toBe('error');        // отрезок нулевой
    expect(run([['sym', 'A', 'C', 'MN']]).verdict).toBe('error');   // прямая из одной точки
    expect(run([['ratioAng', 'ABC', 'ABD', 1]]).verdict).toBe('error');   // нулевой угол
    expect(run([['perim', 'AB', 2]]).verdict).toBe('error');        // периметр двух точек
  });
  it('ray и line с совпадающими точками — ошибка построения', () => {
    const r = runX(cross({ draw: [['line', 'MM']] }));
    expect(r.verdict).toBe('error');
  });
});

describe('fig-core: отметки только из условия', () => {
  const COND = 'В треугольнике $ABC$ стороны $AB$ и $BC$ равны, $\\angle B = 40^\\circ$. Найдите угол $A$.';
  const T = (draw, given) => checkFig({ pts: { A: [0, 0], C: [6, 0], B: [3, 3 / Math.tan(rad(20))] }, draw, given, ask: [['ang', 'BAC']] },
    { condition: COND, answer: '$\\angle A = 70^\\circ$', lib });
  it('чёрточки на данных равных сторонах — можно', () => {
    expect(T([['poly', 'ABC'], ['tick', 'AB'], ['tick', 'BC']], [['eq', 'AB', 'BC'], ['ang', 'ABC', 40]]).review).toEqual([]);
  });
  it('равные дуги на углах при основании (это и спрашивают) — на просмотр', () => {
    const r = T([['poly', 'ABC'], ['tick', 'AB'], ['tick', 'BC'], ['arc', 'BAC'], ['arc', 'BCA']], [['eq', 'AB', 'BC'], ['ang', 'ABC', 40]]);
    expect(has(r.review, /отметка равенства/)).toBe(true);
  });
  it('знак прямого угла без факта — на просмотр', () => {
    const cond = 'Стороны треугольника $ABC$: $AB = 5$ см, $BC = 12$ см, $AC = 13$ см. Определите вид треугольника.';
    const r = checkFig({ pts: { B: [0, 0], A: [0, 5], C: [12, 0] }, draw: [['poly', 'ABC'], ['right', 'ABC']],
      given: [['len', 'AB', 5], ['len', 'BC', 12], ['len', 'AC', 13]] }, { condition: cond, answer: '', lib });
    expect(has(r.review, /прямого угла ABC не из условия/)).toBe(true);
  });
  it('одиночная чёрточка — на просмотр; дуга на данном угле — можно', () => {
    expect(has(T([['poly', 'ABC'], ['tick', 'AB']], [['eq', 'AB', 'BC'], ['ang', 'ABC', 40]]).review, /одиночная отметка отрезка/)).toBe(true);
    expect(T([['poly', 'ABC'], ['arc', 'ABC'], ['tick', 'AB'], ['tick', 'BC']], [['eq', 'AB', 'BC'], ['ang', 'ABC', 40]]).review).toEqual([]);
  });
  it('знак прямого угла при касании — на просмотр (ключевой шаг решения), на спрошенном угле — тоже', () => {
    const cond = 'Прямая $PT$ касается окружности с центром $O$ в точке $T$, $\\angle TPO = 30^\\circ$. Найдите угол $TOP$.';
    const spec = (ask, mark) => ({ pts: { O: [0, 0], T: [0, 3], P: [3 * Math.sqrt(3), 3] }, draw: [['circ', 'O', 'T'], ['seg', 'PT'], ['seg', 'OP'], ['seg', 'OT'], ['right', mark]],
      given: [['tan', 'PT', 'O'], ['ang', 'TPO', 30]], ask });
    const r = checkFig(spec([['ang', 'TOP']], 'PTO'), { condition: cond, answer: '$\\angle TOP = 60^\\circ$', lib });
    expect(has(r.review, /прямого угла PTO не из условия/)).toBe(true);
    const r2 = checkFig(spec([['ang', 'OTP']], 'OTP'), { condition: cond, answer: '$\\angle OTP = 90^\\circ$', lib });
    expect(has(r2.review, /на спрошенном угле/)).toBe(true);
  });
  it('знак прямого угла у основания высоты: perp AH BC и H на BC — можно', () => {
    const cond = 'В треугольнике $ABC$ проведена высота $AH$, точка $H$ лежит на стороне $BC$, $\\angle B = 50^\\circ$. Найдите угол $BAH$.';
    const B = [0, 0], C = [7, 0], A = [4 * Math.cos(rad(50)), 4 * Math.sin(rad(50))], H = [A[0], 0];
    const r = checkFig({ pts: { A, B, C, H }, draw: [['poly', 'ABC'], ['seg', 'AH'], ['right', 'AHC']],
      given: [['ang', 'ABC', 50], ['perp', 'AH', 'BC'], ['on', 'H', 'BC']], ask: [['ang', 'BAH']] }, { condition: cond, answer: '$\\angle BAH = 40^\\circ$', lib });
    expect(r.review).toEqual([]);
    expect(r.verdict).toBe('proved');
  });
  it('радиусы одной окружности равны без отдельного факта', () => {
    const cond = 'Точки $A$ и $B$ лежат на окружности с центром $O$, хорда $AB$ равна радиусу. Найдите угол $AOB$.';
    const r = checkFig({ pts: { O: [0, 0], A: [5, 0], B: [2.5, 2.5 * Math.sqrt(3)] },
      draw: [['circ', 'O', 'A'], ['poly', 'OAB'], ['tick', 'OA'], ['tick', 'OB'], ['tick', 'AB']],
      given: [['onCirc', 'AB', 'O'], ['eq', 'AB', 'OA']], ask: [['ang', 'AOB']] }, { condition: cond, answer: '$\\angle AOB = 60^\\circ$', lib });
    expect(r.review).toEqual([]);
  });
});
