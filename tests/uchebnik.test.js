import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/* Оформление «Учебник» переносится на сайт по этапам (docs/design/uchebnik/PLAN.md).
   Пока не принято владельцем, оно включается только флагом в браузере, а без флага
   сайт обязан остаться прежним. Эти проверки стерегут именно это. */

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = read('../uchebnik.css');
const nachala = read('../nachala.css');
const html = read('../index.html');
const flag = read('../public/uc-flag.js');

/* Селекторы всех правил файла (кроме @-правил): комментарии вырезаны,
   вложенность @media раскрыта. */
function selectors(source) {
  const out = [];
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{};]+)\{/g;
  let m;
  while ((m = re.exec(text))) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith('@')) continue;
    out.push(...splitTop(sel));
  }
  return out;
}

// Запятые внутри :not(…), :is(…) список селекторов не делят.
function splitTop(sel) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of sel) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.map(s => s.trim()).filter(Boolean);
}

function runFlag({ search = '', stored = null, dark = false } = {}) {
  const store = new Map(stored ? [['math-tasks:design', stored]] : []);
  const classes = new Set(dark ? ['dark'] : []);
  const meta = { content: '#14213D' };
  const replaced = [];
  const href = `https://mathtasks.lv/topic/x${search}#t`;
  const context = {
    URL,
    location: { href },
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    history: { state: null, replaceState: (_s, _t, url) => replaced.push(url) },
    document: {
      documentElement: { classList: { add: c => classes.add(c), contains: c => classes.has(c) } },
      querySelector: () => meta,
    },
  };
  vm.runInNewContext(flag, context);
  return { on: classes.has('uc'), stored: store.get('math-tasks:design') ?? null, replaced, meta: meta.content };
}

describe('«Учебник»: без флага сайт прежний', () => {
  it('каждое правило uchebnik.css начинается с html.uc', () => {
    const list = selectors(css);
    expect(list.length).toBeGreaterThan(20);
    const stray = list.filter(s => !/^html\.uc(?![\w-])/.test(s));
    expect(stray).toEqual([]);
  });

  it('слой uchebnik — последний, файл подключён в nachala.css', () => {
    expect(nachala).toMatch(/@layer nb-force, legacy, nachala, uchebnik;/);
    expect(nachala).toContain("@import url('./uchebnik.css') layer(uchebnik);");
    // @import обязан стоять до первого правила, иначе браузер его выбросит.
    const firstRule = nachala.replace(/\/\*[\s\S]*?\*\//g, '').search(/\{/);
    expect(nachala.replace(/\/\*[\s\S]*?\*\//g, '').indexOf("@import url('./uchebnik.css')")).toBeLessThan(firstRule);
  });

  it('знак-книжка спрятан без флага', () => {
    expect(nachala).toMatch(/\.nb-logo \.uc-mark \{ display: none; \}/);
    expect((html.match(/class="uc-mark"/g) || []).length).toBe(3);
    // id обрезки у каждого знака свои.
    const ids = [...html.matchAll(/<clipPath id="(uc-mark-[a-z]+)"/g)].map(m => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('флаг подключён на главной сразу после theme-init.js, до отрисовки', () => {
    expect(html).toMatch(/<script src="\/theme-init\.js[^"]*"><\/script>\s*<script src="\/uc-flag\.js\?v=\d{8}-\d+"><\/script>/);
    expect(html).not.toMatch(/uc-flag\.js[^>]*\b(defer|async)\b/);
  });

  it('отдельные страницы и админка флаг не подключают', () => {
    for (const page of ['trainer', 'exams', 'mock-exams', 'duel', 'plotter', 'admin']) {
      expect(read(`../${page}.html`), page).not.toContain('uc-flag.js');
    }
  });

  it('неприкосновенные строки главной на месте', () => {
    expect(html).toMatch(/<html lang="lv" data-url-lang>/);
    expect(html).toContain('<div id="view-home">');
  });
});

describe('«Учебник»: флаг в браузере', () => {
  it('по умолчанию выключен', () => {
    expect(runFlag()).toMatchObject({ on: false, stored: null, replaced: [] });
  });

  it('?design=uchebnik включает и запоминает, адрес очищается', () => {
    const r = runFlag({ search: '?design=uchebnik' });
    expect(r.on).toBe(true);
    expect(r.stored).toBe('uchebnik');
    expect(r.replaced).toEqual(['/topic/x#t']);
    expect(r.meta).toBe('#FFFFFF');
  });

  it('запомненный выбор действует без параметра; другие параметры адреса остаются', () => {
    expect(runFlag({ stored: 'uchebnik' }).on).toBe(true);
    const r = runFlag({ search: '?s=1&design=uchebnik', dark: true });
    expect(r.replaced).toEqual(['/topic/x?s=1#t']);
    expect(r.meta).toBe('#1E1E1E');
  });

  it('?design=nachala выключает', () => {
    const r = runFlag({ search: '?design=nachala', stored: 'uchebnik' });
    expect(r).toMatchObject({ on: false, stored: null, meta: '#14213D' });
  });
});
