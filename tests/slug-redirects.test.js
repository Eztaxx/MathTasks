import { describe, expect, it } from 'vitest';
import redirects from '../public/data/slug-redirects.json';

/* Файл соответствий старых слагов новым читают воркер (301) и приложение (запасной путь).
   Ошибка в нём — битые ссылки, поэтому целостность проверяется отдельно. */
describe('public/data/slug-redirects.json', () => {
  const tables = ['topic', 'subtopic', 'subject', 'paper'];

  it('все таблицы есть и не пустые', () => {
    for (const name of tables) expect(Object.keys(redirects[name] || {}).length).toBeGreaterThan(0);
  });

  it('новые слаги: латиница, цифры и дефисы, без русской транслитерации и меток времени', () => {
    for (const name of tables) {
      for (const [from, to] of Object.entries(redirects[name])) {
        expect(to, `${from} -> ${to}`).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(to, `${from} -> ${to}`).not.toMatch(/-\d{10,}/);
        expect(to, `${from} -> ${to}`).not.toBe(from);
      }
    }
  });

  it('новые слаги уникальны и не совпадают со старыми (цепочек редиректов нет)', () => {
    for (const name of tables) {
      const olds = new Set(Object.keys(redirects[name]));
      const news = Object.values(redirects[name]);
      /* Темы и подтемы только переименовывали — один к одному. Разделы ещё и
         сливали: снятый kombinatorika-un-varbutibas ведёт в тот же statistika,
         что и старый statistics. */
      if (name !== 'subject') expect(new Set(news).size).toBe(news.length);
      for (const to of news) expect(olds.has(to), to).toBe(false);
    }
  });

  it('у тем 1–9 классов слаг начинается с skola2030-g<класс>-<номер>-, у Vispārīgais — с visp-', () => {
    for (const [from, to] of Object.entries(redirects.topic)) {
      expect(to).toMatch(from.startsWith('visp-') ? /^visp-[a-z0-9-]+$/ : /^skola2030-g[1-9]-\d+-/);
    }
  });

  it('контрольные Vispārīgais (21.12.2026): старая работа ведёт на работу новой темы того же варианта', () => {
    for (const [from, to] of Object.entries(redirects.paper)) {
      expect(to).toMatch(/^kd-10-\d+-[a-z0-9-]+-[abc]$/);
      expect(to.slice(-2), `${from} -> ${to}`).toBe(from.slice(-2));
    }
  });
});
