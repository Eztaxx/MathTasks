import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Skola2030 Topics Catalog (JSON & Database integrity)', () => {
  const jsonPath = path.resolve(__dirname, '../public/data/skola2030_topics.json');

  /* Каталог пересобирается из базы (scripts/sync-catalog-from-db.mjs), и
     число тем растёт вместе с ней — привязываться к нему нельзя. Держим
     то, на что опираются скилл add-tasks и образец темы в админке: все двенадцать классов на месте,
     слаги уникальны, у каждой темы есть подтемы с номерами. */
  it('каталог skola2030_topics.json покрывает все классы с 1 по 12', () => {
    expect(fs.existsSync(jsonPath)).toBe(true);
    const content = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    expect(Array.isArray(content)).toBe(true);
    expect(content.length).toBeGreaterThanOrEqual(96);
    const grades = new Set(content.map(t => t.grade));
    for (let g = 1; g <= 12; g++) expect(grades.has(g)).toBe(true);
  });

  it('каждая тема имеет корректный класс, уникальный слаг, раздел, оба перевода и подтемы', () => {
    const content = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const validSubjects = ['algebra', 'geometrija', 'statistika', 'funkcijas', 'trigonometrija',
      'planimetrija', 'stereometrija', 'matematiskais-analizs'];
    const slugs = new Set();

    content.forEach(topic => {
      expect(topic.grade).toBeGreaterThanOrEqual(1);
      expect(topic.grade).toBeLessThanOrEqual(12);
      expect(typeof topic.slug).toBe('string');
      expect(topic.slug.length).toBeGreaterThan(3);
      expect(slugs.has(topic.slug)).toBe(false);
      slugs.add(topic.slug);
      expect(validSubjects).toContain(topic.subject_slug);
      expect(topic.title_ru.length).toBeGreaterThan(3);
      expect(topic.title_lv.length).toBeGreaterThan(3);
      /* Номер темы стоит в начале обоих названий: по нему их различают
         и в интерфейсе, и в промптах задач. */
      expect(topic.title_ru).toMatch(new RegExp(`^${topic.grade}\\.${topic.position}\\. `));
      /* Числа подтем не требуем: только что заведённая тема программы
         живёт без них, пока методист их не напишет — это нормальное
         состояние, а не поломка. Проверяем форму тех, что есть. */
      expect(Array.isArray(topic.subtopics)).toBe(true);
      topic.subtopics.forEach(sub => {
        expect(sub.num).toMatch(new RegExp(`^${topic.grade}\\.${topic.position}\\.\\d+$`));
        expect(sub.ru.length).toBeGreaterThan(2);
        expect(sub.lv.length).toBeGreaterThan(2);
      });
    });
  });

  /* Отдельная пары тем без подтем — норма, а вот если подтемы пропали
     оптом, значит пересборка каталога сломалась и это надо поймать. */
  it('подтемы есть у подавляющего большинства тем каталога', () => {
    const content = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const сПодтемами = content.filter(t => t.subtopics.length > 0).length;
    expect(сПодтемами / content.length).toBeGreaterThan(0.9);
  });
});
