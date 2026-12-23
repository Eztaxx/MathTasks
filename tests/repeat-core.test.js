import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answerKey, buildIndex, conditionKey, findRepeats, formulaKey, paperIndex, paperRepeat } from '../scripts/lib/repeat-core.mjs';

/* Повторы заданий контрольных в каталоге (scripts/lib/repeat-core.mjs). Примеры выдуманы:
   настоящих условий и ответов контрольных в репозитории быть не должно. */
const row = (id, c, a, is_published = true) => ({ id, is_published, condition_latex: '', condition_latex_lv: c, answer_latex: a });
const level = (task, base) => findRepeats(task, buildIndex([base]))[0]?.level ?? null;

describe('повторы заданий', () => {
  it('дословный повтор — ошибка, даже если совпал черновик', () => {
    const c = 'Atrisiniet vienādojumu $7x + 1 = 50$.';
    expect(level({ c, a: '$x = 7$' }, row(1, 'Atrisiniet vienādojumu: $7x+1=50$.', '$x = 7$', false))).toBe('error');
    expect(conditionKey(c)).toBe(conditionKey('Atrisiniet  vienādojumu:  $7x+1=50$.'));
  });

  it('единицы внутри формулы различают условия', () => {
    const c = u => `Izsakiet $370\\text{ ${u}}$ metros.`;
    expect(conditionKey(c('cm'))).not.toBe(conditionKey(c('mm')));
    expect(level({ c: c('cm'), a: '$3{,}7$' }, row(1, c('mm'), '$0{,}37$'))).toBe(null);
  });

  it('те же формулы и слова в другом порядке — ошибка, у черновика — только предупреждение', () => {
    const task = { c: 'Aprēķiniet funkcijas $f(x) = x^2 - 11$ vērtību punktā $x_0 = 6$.', a: '$\\text{Vērtība} = 25$' };
    const c = 'Aprēķiniet vērtību funkcijas $f(x) = x^2 - 11$ punktā $x_0 = 6$.';
    expect(level(task, row(1, c, '$\\text{Значение} = 25$'))).toBe('error');
    expect(level(task, row(1, c, '$\\text{Значение} = 25$', false))).toBe('warn');
  });

  it('другая формулировка с той же длинной формулой — предупреждение', () => {
    expect(level({ c: 'Izpētiet funkciju $y = x^2 - 14x + 3$ un norādiet simetrijas asi.', a: '$x = 7$' },
      row(1, 'Kur atrodas parabolas $y = x^2 - 14x + 3$ virsotne? Pierakstiet abscisu.', '$x = 7$'))).toBe('warn');
  });

  it('другой знак, другой ответ или другие корни — не повтор', () => {
    const task = { c: 'Atrisiniet vienādojumu $x^2 - 13x = 0$.', a: '$x_1 = 0; \\; x_2 = 13$' };
    expect(level(task, row(1, 'Atrisiniet vienādojumu $x^2 + 13x = 0$.', '$x_1 = -13; \\; x_2 = 0$'))).toBe(null);
    expect(level(task, row(1, 'Atrisiniet vienādojumu $x^2 - 13x = 0$ un norādiet lielāko sakni.', '$x = 13$'))).toBe(null);
  });

  it('совпали только числа — предупреждение, а не ошибка', () => {
    expect(level({ c: 'Taisnstūra malas ir $17$ un $4$. Atrodiet taisnstūra malu starpību.', a: '$\\text{Starpība} = 13$' },
      row(1, 'Taisnstūra malas ir $a = 17$ un $b = 4$. Atrodiet taisnstūra malu starpību.', '$13$'))).toBe('warn');
    expect(level({ c: 'Aprēķiniet $-17 + 4$ un rezultātu pierakstiet.', a: '$-13$' }, row(1, 'Aprēķiniet $17 - 4$ un rezultātu pierakstiet.', '$13$'))).toBe(null);
  });

  it('имена точек различают задания', () => {
    const c = p => `Kuba šķautne ir $14$. Atrodiet šķēluma ar plakni $${p}$ laukumu.`;
    expect(level({ c: c('BDM'), a: '$S = 9$' }, row(1, c('ACK'), '$S = 9$'))).not.toBe('error');
  });

  it('ответ: подпись, единицы, запись дроби и корней не важны', () => {
    expect(answerKey('$\\text{Laukums} = 0{,}5\\text{ cm}^2$')).toBe(answerKey('$S = \\dfrac{1}{2}$'));
    expect(answerKey('$S = 4\\frac{1}{4}$')).toBe(answerKey('$S = \\dfrac{17}{4}$'));
    expect(answerKey('$-2\\frac{1}{2}$')).toBe(answerKey('$-2{,}5$'));
    expect(answerKey('$x_1 = 0,\\; x_2 = 5$')).toBe(answerKey('$x_1 = 0; \\; x_2 = 5$'));
    expect(answerKey('$x = 2$, $y = 3$')).toBe(answerKey('$x = 2; \\; y = 3$'));
    expect(answerKey('$\\text{Punkts} = (3; 2)$')).not.toBe(answerKey('$\\text{Punkts} = (2; 3)$'));
    expect(answerKey('$x_1 = -2; \\; x_2 = 7$')).not.toBe(answerKey('$x_1 = -2; \\; x_2 = 3$'));
  });

  it('набор формул: порядок и знаки в конце строк системы не важны, само задание исключается', () => {
    expect(formulaKey('$$\\begin{cases} x + 2y = 9, \\\\ x - y = 3. \\end{cases}$$')).toBe(formulaKey('$$\\begin{cases} x + 2y = 9 \\\\ x - y = 3 \\end{cases}$$'));
    const c = 'Atrisiniet vienādojumu $9x = 81$.';
    expect(findRepeats({ c, a: '$x = 9$' }, buildIndex([row(5, c, '$x = 9$')]), { exclude: [5] })).toEqual([]);
  });
});

describe('новая задача каталога и задания контрольных', () => {
  const c = 'Aprēķiniet funkcijas $f(x) = x^2 - 11$ vērtību punktā $x_0 = 6$.', a = '$\\text{Vērtība} = 25$';
  const kit = (over = {}) => paperIndex({
    archive: 'arhivs', papers: [{ id: 1, slug: 'kd-a', is_published: true }, { id: 2, slug: 'kd-veca', is_published: false }, { id: 3, slug: 'arhivs', is_published: false }],
    items: [{ paper_id: 1, task_id: 7 }], tasks: [row(7, c, a, false)], ...over
  });

  it('дословный повтор и повтор другими словами не проходят, в замечании — работа и id, но не условие', () => {
    const same = paperRepeat({ c, a }, kit());
    expect(same).toContain('kd-a (#7)');
    expect(same).not.toContain('f(x)');
    expect(paperRepeat({ c: 'Aprēķiniet vērtību funkcijas $f(x) = x^2 - 11$ punktā $x_0 = 6$.', a }, kit())).toContain('те же формулы');
  });

  it('совпали только числа и ответ — тоже замечание: у новой задачи числа сменить легко', () => {
    const twin = row(7, 'Taisnstūra malas ir $a = 17$ un $b = 4$. Atrodiet taisnstūra malu starpību.', '$13$', false);
    expect(paperRepeat({ c: 'Taisnstūra malas ir $17$ un $4$. Atrodiet taisnstūra malu starpību.', a: '$13$' }, kit({ tasks: [twin] }))).toContain('те же числа');
  });

  it('другие числа — проходит', () => {
    expect(paperRepeat({ c: c.replace('6$', '8$'), a: '$\\text{Vērtība} = 53$' }, kit())).toBe(null);
  });

  it('заменённое задание не сверяется, даже если осталось в старой снятой работе; вернули в живую — сверяется', () => {
    const inPapers = (...ids) => paperRepeat({ c, a }, kit({ items: ids.map(paper_id => ({ paper_id, task_id: 7 })) }));
    expect(inPapers(3)).toBe(null);
    expect(inPapers(2, 3)).toBe(null);
    expect(inPapers(1, 3)).toContain('kd-a');
    expect(inPapers(2)).toContain('kd-veca'); // работа ещё не вышла
    expect(inPapers(1, 2)).toContain('kd-a');
  });

  it('id строками — то же самое', () => {
    expect(paperRepeat({ c, a }, kit({ items: [{ paper_id: '1', task_id: '7' }] }))).toContain('kd-a (#7)');
  });

  it('сверка подключена и к проверке пачки, и к публикации', () => {
    const src = f => readFileSync(new URL(`../.claude/skills/add-tasks/scripts/${f}.mjs`, import.meta.url), 'utf8');
    expect(src('check')).toMatch(/const twin = paperRepeat\([^\n]+\n\s*if \(twin\) bad\(i, twin\)/);
    expect(src('publish')).toMatch(/const twin = paperRepeat\([^\n]+\n\s*if \(twin\) why\.push\(twin\)/);
    expect(src('common')).toContain('archive: ARCHIVE_SLUG');
  });

  it('черновик каталога и опубликованная задача в работе не сверяются', () => {
    expect(paperRepeat({ c, a }, kit({ items: [] }))).toBe(null);
    expect(paperRepeat({ c, a }, kit({ tasks: [row(7, c, a, true)] }))).toBe(null);
  });
});
