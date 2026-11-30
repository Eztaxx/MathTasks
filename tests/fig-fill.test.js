// Дорисовка чертежей: отбор и разбор решений (.claude/skills/add-tasks/scripts/fig-fill-core.mjs) — без базы.
import { describe, it, expect } from 'vitest';
import { CONFIG, inScope, slotsLeft, scoreTask, decisionProblem, isDecided, countFailure, autoAttachable } from '../.claude/skills/add-tasks/scripts/fig-fill-core.mjs';

describe('fig-fill: подтемы и доля', () => {
  it('геометрия 7–9 в работе, тела и прочее — нет', () => {
    expect(inScope('7.2.7')).toBe(true);
    expect(inScope('9.8.5')).toBe(true);
    expect(inScope('8.4.4')).toBe(false);   // призма
    expect(inScope('8.4.5')).toBe(false);   // цилиндр
    expect(inScope('7.3.1')).toBe(false);   // функции
    expect(inScope('7.2.10')).toBe(true);   // префикс, а не первые символы кода
    expect(inScope('7.20.1')).toBe(false);
  });
  it('7 класс — не больше половины подтемы, считая привязанные и ждущие', () => {
    expect(CONFIG.share[7]).toBe(0.5);
    expect(slotsLeft({ grade: 7, published: 45, attached: 0, queued: 0 })).toBe(22);
    expect(slotsLeft({ grade: 7, published: 45, attached: 15, queued: 7 })).toBe(0);
    expect(slotsLeft({ grade: 7, published: 45, attached: 30, queued: 0 })).toBe(0);
    expect(slotsLeft({ grade: 10, published: 45, attached: 0, queued: 0 })).toBe(0);
  });
});

describe('fig-fill: оценка кандидата', () => {
  const s = c => scoreTask(c);
  it('много точек и «пересекаются» — высоко', () => {
    const r = s('Прямые $AB$ и $CD$ пересекаются в точке $O$, $\\angle AOC = 70^\\circ$. Луч $OM$ — биссектриса угла $AOC$.');
    expect(r.pts).toBe(6);
    expect(r.plus).toContain('пересечение');
    expect(r.score).toBeGreaterThan(6);
  });
  it('построение, «верно ли», вид фигуры, координаты — ниже нуля', () => {
    expect(s('Постройте треугольник $ABC$ по трём сторонам $AB$, $BC$, $AC$.').score).toBeLessThanOrEqual(0);
    expect(s('Верно ли, что в любом треугольнике $ABC$ с точкой $M$ на $BC$ угол $AMB$ больше угла $C$?').score).toBeLessThanOrEqual(0);
    expect(s('Стороны треугольника $ABC$ равны 5, 12, 13. Является ли он прямоугольным?').score).toBeLessThanOrEqual(0);
    expect(s('Точки $A(1; 2)$, $B(4; 6)$, $C(0; 3)$, $D(2; 2)$. Найдите длину $AB$.').score).toBeLessThanOrEqual(0);
    expect(s('Прямые $a$ и $b$ параллельны, $\\angle 1 = 40^\\circ$, $C$, $D$, $E$. Найдите $\\angle 2$.').minus).toContain('углы номерами или прямые строчными');
  });
  it('одна фигура с тремя точками — без плюса', () => {
    expect(s('В треугольнике $ABC$ угол $A$ равен $50^\\circ$, угол $B$ равен $60^\\circ$. Найдите угол $C$.').score).toBeLessThanOrEqual(1);
  });
});

describe('fig-fill: привязка без просмотра', () => {
  it('доказанный и с ответом-рассуждением — на сайт', () => {
    expect(autoAttachable('proved', [])).toBe(true);
    expect(autoAttachable('review', ['нет ask: ответ по чертежу не сверен'], 'Треугольники $ABL$ и $A_1B_1L_1$ равны, поэтому $AL = A_1L_1$.')).toBe(true);
  });
  it('без ask и с числом в ответе — отложить: чертёж ни с чем не сверен', () => {
    expect(autoAttachable('review', ['нет ask: ответ по чертежу не сверен'], '$\angle AOB = 40^\circ$')).toBe(false);
    expect(autoAttachable('review', ['нет ask: ответ по чертежу не сверен'], '$\angle KOM = 180^\circ$, лучи на одной прямой')).toBe(false);
  });
  it('любое другое замечание или ошибка — отложить', () => {
    expect(autoAttachable('review', ['нет ask: ответ по чертежу не сверен', 'отметка прямого угла ACB не из условия'])).toBe(false);
    expect(autoAttachable('review', ['180° из условия не проверено фактом'])).toBe(false);
    expect(autoAttachable('review', [])).toBe(false);
    expect(autoAttachable('error', [])).toBe(false);
  });
});

describe('fig-fill: неудачи и окончательные решения', () => {
  it('первая неудача — задача возвращается в отбор, вторая — пропуск навсегда', () => {
    const d = {};
    countFailure(d, [1, 2], 'не сошлось', 'b1', 't');
    expect(isDecided(d[1])).toBe(false);
    expect(d[1].attempts).toBe(1);
    countFailure(d, [1], 'опять', 'b2', 't');
    expect(isDecided(d[1])).toBe(true);
    expect(d[1]).toMatchObject({ status: 'skip', skip: 'failed' });
    expect(isDecided(d[2])).toBe(false);
  });
  it('окончательное решение неудача не трогает', () => {
    const d = { 5: { status: 'queued', cls: 'need' } };
    countFailure(d, [5], 'x', 'b', 't');
    expect(d[5]).toEqual({ status: 'queued', cls: 'need' });
    expect(isDecided(undefined)).toBe(false);
  });
});

describe('fig-fill: решение модели', () => {
  it('чертёж и пропуск — верные формы', () => {
    expect(decisionProblem({ cls: 'need', fig: () => ({}) })).toBeNull();
    expect(decisionProblem({ cls: 'may', fig: { pts: {} } })).toBeNull();
    expect(decisionProblem({ skip: 'plain', why: 'ученик нарисует сам' })).toBeNull();
  });
  it('ошибки формы ловятся', () => {
    expect(decisionProblem(undefined)).toMatch(/нет решения/);
    expect(decisionProblem({ skip: 'lazy', why: 'x' })).toMatch(/допустимо/);
    expect(decisionProblem({ skip: 'plain' })).toMatch(/без why/);
    expect(decisionProblem({ skip: 'plain', why: 'x', fig: () => ({}) })).toMatch(/выбери одно/);
    expect(decisionProblem({ cls: 'maybe', fig: () => ({}) })).toMatch(/cls/);
    expect(decisionProblem({ cls: 'need' })).toMatch(/fig/);
  });
});
