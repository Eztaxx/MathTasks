import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

// Ревью 17.12.2026, первая волна.
describe('ревью 17.12: первая волна', () => {
  it('escapeHtml экранирует кавычки: результат ставится в атрибуты', () => {
    const client = read('../public/client.js');
    const body = client.match(/const HTML_ESCAPES = [^\n]+\n\s*window\.MathTasks\.escapeHtml = ([^\n]+);/);
    expect(body).not.toBeNull();
    const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    const escapeHtml = new Function('HTML_ESCAPES', `return ${body[1]};`)(HTML_ESCAPES);
    expect(escapeHtml(`a"b'c<d>&`)).toBe('a&quot;b&#39;c&lt;d&gt;&amp;');
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml()).toBe('');
    expect(escapeHtml(5)).toBe('5');
  });

  it('на странице дуэли id не повторяются; поле ссылки на итогах — своё', () => {
    const html = read('../duel.html');
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(dupes).toEqual([]);
    expect(html).toContain('<input id="duel-result-link"');
    const page = read('../public/duel-page.js');
    expect(page).toContain("bindCopy('#duel-copy', '#duel-result-link', '#duel-copied');");
    expect(page).toContain("const input = $('#duel-result-link');");
  });

  it('решения раздаются по тем же задачам, у которых есть панель решения (и чертёж без текста)', () => {
    const app = read('../public/app.js');
    expect(app).toContain('if (taskSolution || task.solution_image) {');
    expect(app).toContain("const solutionSource = tasks.filter(task => loc(task, 'solution_latex') || task.solution_image);");
  });

  it('блокировка контрольной — поверх шапки, меню, панели и клавиатуры формул', () => {
    const css = read('../uchebnik.css');
    const z = Number(css.match(/html\.uc #view-control-work \.cw-lock \{ z-index: (\d+);/)?.[1]);
    expect(z).toBeGreaterThan(950);
  });

  it('копия задачи в админке одалживает чертёж исходной, не удаляет его и копирует при сохранении', () => {
    const admin = read('../public/admin.js');
    expect(admin).toContain("const removable = (kind, path) => Boolean(path) && path !== images[kind].saved && path !== images[kind].borrowed;");
    expect(admin).toContain('images[kind] = { saved: null, current: path, borrowed: path };');
    // Все удаления несохранённых файлов редактора — через removable.
    expect(admin).not.toMatch(/previous !== images\[kind\]\.saved\) await removeFile/);
    expect(admin).not.toMatch(/current !== saved\) await removeFile/);
    expect((admin.match(/if \(removable\(kind, (?:previous|current)\)\) await removeFile/g) || []).length).toBe(4);
    const clone = admin.slice(admin.indexOf("const cloneId = event.target.closest('[data-clone-task]')"));
    const branch = clone.slice(0, clone.indexOf('const deleteId'));
    expect(branch).toContain('borrowImages(source);');
    expect(branch).not.toContain('setImages(source)');
    const submit = admin.slice(admin.indexOf("taskForm.addEventListener('submit'"));
    expect(submit.indexOf('await ownBorrowedImages()')).toBeGreaterThan(0);
    expect(submit.indexOf('await ownBorrowedImages()')).toBeLessThan(submit.indexOf('condition_image: images.condition.current'));
  });
});
