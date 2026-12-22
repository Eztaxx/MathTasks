import { describe, expect, it } from 'vitest';
import {
  TOPICS, SUB_ID, OLD_PAPERS, checkPlan, subtopicTargets, slugWithCode, planPapers, paperMinutes, retitle, paperSlug
} from '../scripts/lib/regroup-plan.mjs';

/* Таблица перегруппировки Vispārīgais (scripts/lib/regroup-plan.mjs): ошибка в ней —
   потерянная подтема или битый адрес в рабочей базе, поэтому проверяется без базы. */
describe('перегруппировка Vispārīgais: 7 тем → 14', () => {
  it('таблица цела: 86 подтем по одному разу, 14 тем, 7 старых id', () => {
    expect(checkPlan()).toEqual([]);
    expect(TOPICS).toHaveLength(14);
    expect(Object.keys(SUB_ID)).toHaveLength(86);
  });

  it('коды подряд внутри каждой темы', () => {
    const targets = subtopicTargets();
    expect(targets).toHaveLength(86);
    for (let t = 0; t < TOPICS.length; t++) {
      const own = targets.filter(x => x.topicIndex === t);
      expect(own.map(x => x.position)).toEqual(own.map((_, i) => i + 1));
      expect(own.every(x => x.code === `10.${t + 1}.${x.position}`)).toBe(true);
    }
  });

  it('слаг подтемы: меняется только хвост-код, повторный расчёт ничего не меняет', () => {
    expect(slugWithCode('logaritms-10-3-7', '10.3.7', '10.6.3')).toBe('logaritms-10-6-3');
    expect(slugWithCode('logaritms-10-6-3', '10.3.7', '10.6.3')).toBe('logaritms-10-6-3');
    expect(() => slugWithCode('bez-koda', '10.3.7', '10.6.3')).toThrow();
    expect(slugWithCode('pilna-parlase-skaita--10-1-11', '10.1.11', '10.2.2')).toBe('pilna-parlase-skaita-10-2-2');
  });

  it('контрольные: преемница у каждой старой работы, задания не теряются', () => {
    const items = n => Array.from({ length: n }, (_, i) => ({ task: 0, position: i + 1 }));
    let id = 1;
    const papers = OLD_PAPERS.map(rule => {
      const base = rule.split === 'sub'
        ? TOPICS.flatMap(t => t.subs).filter(code => code.startsWith(`10.${rule.slug.split('-')[2]}.`)).map((sub, i) => ({ task: 0, position: i + 1, sub }))
        : items(22);
      return { slug: rule.slug, items: base.map(item => ({ ...item, task: id++ })) };
    });
    const { papers: out, redirects, problems, taskTopic } = planPapers(papers);
    expect(problems).toEqual([]);
    expect(taskTopic.size).toBe(id - 1);
    expect(out.reduce((n, p) => n + p.items.length, 0)).toBe(id - 1);
    expect(Object.keys(redirects)).toHaveLength(OLD_PAPERS.length);
    for (const to of Object.values(redirects)) expect(out.some(p => p.slug === to)).toBe(true);
    expect(redirects['kd-10-5-funkcijas-ka-realu-situaciju-a']).toBe(paperSlug(8, 'A'));
  });

  it('время и названия заданий', () => {
    expect([5, 7, 12, 15, 22].map(paperMinutes)).toEqual([15, 15, 25, 35, 45]);
    expect(retitle('KV A: apakškopu skaits', 'KD 10.1 A:')).toBe('KD 10.1 A: apakškopu skaits');
    expect(retitle('KD 10.3 A: logaritms', 'KD 10.6 A:')).toBe('KD 10.6 A: logaritms');
  });
});
