import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

new Function(readFileSync(new URL('../public/lib.js', import.meta.url), 'utf8'))();
const { taskIssues } = globalThis.MathTasksLib;

// Правило «в 5–6 классе вне тем про дроби — только целые числа» смотрит и на подтему:
// 6.7.3 и 6.8.2 — подтемы про дроби в темах, в названии которых слова «дробь» нет.
const task = { grade: 6, condition_latex: String.raw`Найдите $-\frac{1}{2}+\frac{1}{3}$.`, answer_latex: String.raw`$-\frac{1}{6}$` };
const young = ctx => taskIssues(task, ctx).filter(x => x.code === 'young');
const topicTitle = 'Что значит прибавить к числу отрицательное число';

describe('правило young: дроби в 6 классе', () => {
  it('тема не про дроби и подтема не указана — замечание', () => {
    expect(young({ grade: 6, topicTitle })).toHaveLength(1);
  });
  it('подтема про дроби — замечания нет', () => {
    expect(young({ grade: 6, topicTitle, subtopicTitle: 'Сложение и вычитание положительных и отрицательных дробей' })).toHaveLength(0);
  });
  it('подтема не про дроби — замечание остаётся', () => {
    expect(young({ grade: 6, topicTitle, subtopicTitle: 'Сложение целых чисел' })).toHaveLength(1);
  });
});
