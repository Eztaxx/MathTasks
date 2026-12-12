import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import i18n from '../public/i18n.js';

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

describe('«Учебник»: без класса uc сайт прежний (выход ?design=nachala)', () => {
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

  it('админка флаг не подключает', () => {
    expect(read('../admin.html')).not.toContain('uc-flag.js');
  });

  it('этап 7.1: отдельные страницы подключают флаг сразу после theme-init.js', () => {
    const flag = html.match(/\/uc-flag\.js\?v=[\d-]+/)[0];
    for (const page of ['trainer', 'exams', 'mock-exams', 'duel', 'plotter']) {
      const src = read(`../${page}.html`);
      expect(src, page).toMatch(/<script src="\/theme-init\.js[^"]*"><\/script>\s*<script src="\/uc-flag\.js\?v=[\d-]+"><\/script>/);
      // Та же версия, что на главной: иначе браузер держит две копии.
      expect(src, page).toContain(flag);
    }
  });

  it('неприкосновенные строки главной на месте', () => {
    expect(html).toMatch(/<html lang="lv" data-url-lang>/);
    expect(html).toContain('<div id="view-home">');
  });
});

describe('«Учебник»: флаг в браузере', () => {
  it('по умолчанию включён (с 10.12.2026 — для всех)', () => {
    const r = runFlag();
    expect(r).toMatchObject({ on: true, stored: null, replaced: [] });
    expect(r.meta).toBe('#FFFFFF');
  });

  it('?design=nachala выключает и запоминает, адрес очищается', () => {
    const r = runFlag({ search: '?design=nachala' });
    expect(r).toMatchObject({ on: false, stored: 'nachala', meta: '#14213D' });
    expect(r.replaced).toEqual(['/topic/x#t']);
  });

  it('запомненный выход действует без параметра; другие параметры адреса остаются', () => {
    expect(runFlag({ stored: 'nachala' }).on).toBe(false);
    const r = runFlag({ search: '?s=1&design=nachala' });
    expect(r.replaced).toEqual(['/topic/x?s=1#t']);
  });

  it('?design=uchebnik возвращает «Учебник»; старая отметка uchebnik тоже включает', () => {
    const r = runFlag({ search: '?design=uchebnik', stored: 'nachala', dark: true });
    expect(r).toMatchObject({ on: true, stored: null, meta: '#1E1E1E' });
    expect(runFlag({ stored: 'uchebnik' }).on).toBe(true);
  });
});

describe('«Учебник»: главная', () => {
  const app = read('../public/app.js');
  const names = (() => {
    const context = { window: {} };
    vm.runInNewContext(read('../public/topic-names.js'), context);
    return context.window.MathTasksTopicNames;
  })();

  it('короткие названия глав 1–9 классов: оба языка, без пустых', () => {
    const entries = Object.entries(names);
    // 73 главы на 08.12.2026; новые записи дописываются, поэтому «не меньше».
    expect(entries.length).toBeGreaterThanOrEqual(73);
    for (const [slug, name] of entries) {
      expect(slug, slug).toMatch(/^skola2030-g[1-9]-\d+-/);
      expect(name.lv?.trim(), slug).toBeTruthy();
      expect(name.ru?.trim(), slug).toBeTruthy();
    }
  });

  it('словарь подключён до app.js', () => {
    expect(html).toMatch(/<script src="\/topic-names\.js\?v=\d{8}-\d+"><\/script>\s*<script src="\/app\.js"><\/script>/);
  });

  it('новые подписи есть на обоих языках', () => {
    // Любая строка 'uc_…' в app.js — ключ перевода (в том числе в tr(own ? 'uc_continue' : 'uc_start')).
    // uc_chapters — основа форм числа (countLabel), сам ключ не нужен: формы проверены ниже.
    const keys = [...new Set([...app.matchAll(/'(uc_[a-z_]+)'/g)].map(m => m[1]))].filter(k => k !== 'uc_chapters');
    expect(keys).toContain('uc_start');
    keys.push('uc_sec_alg', 'uc_sec_geo', 'uc_sec_stat', 'uc_chapters_one', 'uc_chapters_other');
    expect(keys.length).toBeGreaterThan(10);
    for (const lang of ['lv', 'ru']) {
      for (const key of keys) expect(i18n.TRANSLATIONS[lang][key], `${lang}.${key}`).toBeTruthy();
    }
  });

  // renderHeadings зовёт isUc на старте, выше по файлу: стрелочная функция в const упала бы (TDZ).
  it('isUc — объявление функции, а не const', () => {
    expect(app).toMatch(/function isUc\(\) \{/);
    expect(app).not.toMatch(/const isUc/);
  });

  it('текущая закладка держится на aria-pressed, а не на is-current', () => {
    expect(css).toMatch(/\.uc-grade-tabs button\[aria-pressed="true"\]/);
    expect(css).not.toMatch(/\.uc-grade-tabs button\.is-current/);
  });

  it('на доске свой --blue-tint: плашка «Ответ» читается мелом', () => {
    expect(css).toMatch(/\.uc-board > article\.task \{[^}]*--blue-tint:/);
  });

  it('части главной «Учебника» без флага скрыты', () => {
    expect(nachala).toMatch(/\.uc-grade-tabs, \.uc-hero, \.uc-all-grades, \.uc-chapter-tabs \{ display: none; \}/);
  });
});

describe('«Учебник»: глава', () => {
  const app = read('../public/app.js');

  it('плашка главы собирается только под флагом, а другие виды #view-list её снимают', () => {
    expect(app).toMatch(/if \(isUc\(\)\) renderUcChapterHead\(topic, sub\);/);
    expect(app).toMatch(/function resetListBlocks\(\) \{[\s\S]{0,400}resetUcChapterHead\(\);/);
  });

  it('шрифт условия STIX Two Text подключён в общем запросе шрифтов главной', () => {
    expect(html).toMatch(/fonts\.googleapis\.com\/css2\?[^"]*family=STIX\+Two\+Text/);
  });

  it('тренажёр главы остаётся в мосте масштаба (он общий по виду с /trainer)', () => {
    expect(css).toContain('html.uc #view-list[data-uc-page] #list-tasks > .task-compact-container,');
  });
});

describe('«Учебник»: страница задачи', () => {
  const app = read('../public/app.js');
  const showTask = app.slice(app.indexOf('async function showTask('), app.indexOf('async function renderSimilarTasks('));

  it('плашка задачи ставится под флагом дважды: по каталогу до запроса и после него', () => {
    const early = showTask.indexOf('renderUcTaskHead(row ?');
    const fetch = showTask.indexOf(".from('tasks')");
    const late = showTask.indexOf('renderUcTaskHead(topic, task.subtopic_id, crumbsTaskTitle)');
    expect(early).toBeGreaterThan(-1);
    expect(early).toBeLessThan(fetch);
    expect(late).toBeGreaterThan(fetch);
    expect(showTask).toMatch(/if \(isUc\(\)\) renderUcTaskHead\(topic, task\.subtopic_id, crumbsTaskTitle\);/);
  });

  it('прогресс после ответа на странице задачи не превращает её в страницу темы', () => {
    expect(app).toMatch(/nbPage === 'task'\) \{[\s\S]{0,200}isUc\(\) \? ucChapterMetaHtml\(currentActiveTopic, \{ cw: false \}\) : nbTopicBar/);
  });

  it('доски главы не задевают страницу задачи: там доска — .nb-board, а не вся карточка', () => {
    expect(css).not.toContain('html.uc #view-list[data-uc-page] #list-tasks :is(article.task.nb-current');
    expect(css).toContain('#view-list[data-uc-page="task"] #list-tasks .nb-board)');
  });

  it('сетка главы без параграфов не перебивает сетку страницы задачи', () => {
    expect(css).not.toContain('#view-list[data-uc-page]:has(> #list-subtopics[hidden]):not([hidden])');
    expect(css).toMatch(/#view-list\[data-uc-page="task"\]:not\(\[hidden\]\) \{\s*grid-template-columns: minmax\(0, 1fr\); grid-template-areas: "head" "tasks" "nav" "similar";/);
  });
});

describe('«Учебник»: правки приёмки', () => {
  it('чертёж на доске держит место до загрузки — без сдвига вёрстки', () => {
    expect(css).toMatch(/> \.task-figure \{\s*width: min\(100%, 360px\); max-width: 100%; aspect-ratio: 231 \/ 150; object-fit: contain;/);
  });

  it('шрифты доски запрашиваются заранее, только под флагом', () => {
    const on = flag.indexOf("root.classList.add('uc')");
    const warm = flag.indexOf('document.fonts.load');
    expect(on).toBeGreaterThan(-1);
    expect(warm).toBeGreaterThan(on);
    expect(flag).toContain('"STIX Two Text"');
    expect(flag).toContain('KaTeX_Main');
  });

  it('ссылка «к содержанию» — первая в body, без флага скрыта, текст на двух языках', () => {
    expect(html).toMatch(/<body>\s*<a class="uc-skip" href="#uc-content" data-i18n="uc_skip">/);
    expect(html).toContain('<span id="uc-content"></span>');
    expect(nachala).toContain('.uc-skip { display: none; }');
    expect(css).toMatch(/html\.uc \.uc-skip \{\s*display: block;/);
    for (const lang of ['lv', 'ru']) expect(i18n.TRANSLATIONS[lang].uc_skip, lang).toBeTruthy();
  });

  it('замок у подсказки — значком, без эмодзи', () => {
    expect(css).toMatch(/html\.uc \.self-check-lock::before \{\s*content: "";/);
  });
});

describe('«Учебник», этап 6.1: клавиатура, шпаргалка, уведомление, чертёж', () => {
  it('выходят из моста масштаба 0,8', () => {
    const bridge = css.match(/html\.uc body > :not\(([^)]*)\) \{\s*zoom: \.8;/);
    expect(bridge, 'правило моста для body').toBeTruthy();
    for (const part of ['.uc-skip', '.math-kb', '#formulas-drawer-tab', '#formulas-drawer', '#toast-notice', '#lightbox-dialog']) {
      expect(bridge[1].split(',').map(s => s.trim()), part).toContain(part);
    }
  });

  it('отступ под клавиатурой — её настоящая высота, без поправки на 0,8', () => {
    expect(css).not.toMatch(/math-kb-open \{ padding-bottom: calc\(var\(--math-kb-h, 260px\) \* \.8\)/);
  });

  it('у каждой части свой вид в «Учебнике»', () => {
    for (const sel of ['.math-kb-key', '.formulas-drawer-tab', '.formulas-drawer', '.toast-notice', '.lightbox-dialog']) {
      expect(css, sel).toContain(`html.uc ${sel} {`);
    }
  });
});

describe('«Учебник», этап 6.2: окна и первый заход', () => {
  it('окна и экран выбора класса выходят из моста, лист печати остаётся в 0,8', () => {
    const bridge = css.match(/html\.uc body > :not\(([^)]*)\) \{\s*zoom: \.8;/);
    const parts = bridge[1].split(',').map(s => s.trim());
    expect(parts).toContain('#nb-start');
    expect(parts).toContain('dialog');
    expect(parts).not.toContain('#print-sheet');
  });

  it('классы на экране выбора — тех же цветов, что закладки на главной', () => {
    for (const g of ['1', '5', '9', 'visparigais', 'matematika-1', 'matematika-2']) {
      expect(css, g).toContain(`html.uc :is(.uc-grade-tabs [data-grade-value="${g}"], .nb-start [data-start-grade="${g}"]) {`);
    }
    expect(css).toMatch(/html\.uc :is\(\.nb-start-grade, \.nb-start-level\)\.is-on \{ background: var\(--g\);/);
  });

  it('подписи групп в окне печати — обычным регистром', () => {
    expect(css).toMatch(/html\.uc \.print-field > :first-child, html\.uc \.print-field legend \{\s*font-size: 14px; font-weight: 700; letter-spacing: 0; text-transform: none;/);
  });
});

describe('«Учебник», этап 6.3: списки на листе', () => {
  const app = read('../public/app.js');

  it('списки помечаются видом list и получают доски главы', () => {
    const fill = app.slice(app.indexOf('function fillListHeader('), app.indexOf('function fillTopicHeader('));
    expect(fill).toContain("viewList.dataset.ucPage = 'list';");
    expect(fill).toContain("viewList.dataset.nbPage ||= 'topic';");
    // Доски главы — и в списках: ни одного правила досок только для главы.
    expect(css).not.toMatch(/#view-list\[data-uc-page="topic"\] #list-tasks/);
    expect(css).toContain('#view-list:is([data-uc-page="topic"], [data-uc-page="list"]) #list-tasks');
  });

  it('темы, переход по классам и группы раздела в списках — не в мосте 0,8', () => {
    expect(css).toContain('html.uc #view-list[data-uc-page]:not([data-uc-page="list"]) > :is(#topic-control-work-slot, #list-anchors, #list-groups, #list-topics),');
    expect(css).toMatch(/html\.uc main#home > #view-list\[data-uc-page="list"\]:not\(\[hidden\]\) \{\s*display: block;/);
  });

  it('строка режимов во «Всех задачах» и у тега держит место до загрузки', () => {
    const all = app.slice(app.indexOf('async function showAllTasks('), app.indexOf('const SET_CACHE_KEY'));
    expect(all.indexOf('holdUcListActions(')).toBeGreaterThan(-1);
    expect(all.indexOf('holdUcListActions(')).toBeLessThan(all.indexOf('fetchAllRows'));
    // Ошибка загрузки — заглушка строки убирается.
    expect(all).toContain("('err_load_tasks')}</p>`;\n    renderPrintActions([]);\n    return;");
    const tag = app.slice(app.indexOf('async function showTag('), app.indexOf('/* ── Маршруты'));
    expect(tag.indexOf('holdUcListActions(2)')).toBeLessThan(tag.indexOf('fetchAllRows'));
  });
});

describe('«Учебник», этап 7.1: шапка отдельных страниц', () => {
  const pages = { trainer: '/trainer', duel: '/trainer', exams: '/exams', 'mock-exams': '/exams', plotter: '/plotter' };
  const uc = read('../uchebnik.css');

  it('четыре вкладки как на главной, текущий раздел отмечен', () => {
    for (const [page, current] of Object.entries(pages)) {
      const src = read(`../${page}.html`);
      const nav = src.match(/<nav class="nb-tabs uc-page-tabs"[\s\S]*?<\/nav>/);
      expect(nav, page).not.toBeNull();
      const tabs = [...nav[0].matchAll(/<a class="nb-tab" href="([^"]+)"( aria-current="(?:page|true)")? data-i18n="(nb_tab_[a-z]+)">/g)];
      // "page" — только если вкладка ведёт на эту же страницу.
      for (const tab of tabs.filter(x => x[2])) expect(tab[2].includes('"page"'), page).toBe(tab[1] === `/${page}`);
      expect(tabs.map(t => t[1]), page).toEqual(['/', '/trainer', '/exams', '/plotter']);
      expect(tabs.filter(t => t[2]).map(t => t[1]), page).toEqual([current]);
      expect(nav[0], page).toContain('data-i18n-aria="nb_sections"');
    }
  });

  it('меню со всеми разделами, подписи из словаря на двух языках', () => {
    const i18n = read('../public/i18n.js');
    for (const page of Object.keys(pages)) {
      const menu = read(`../${page}.html`).match(/<details class="topbar-menu uc-page-menu">[\s\S]*?<\/details>/);
      expect(menu, page).not.toBeNull();
      const keys = [...menu[0].matchAll(/data-i18n="([a-z_]+)"/g)].map(m => m[1]);
      expect(keys.length, page).toBe(7);
      for (const key of keys) expect((i18n.match(new RegExp(`\\b${key}:`, 'g')) || []).length, key).toBe(2);
      expect((menu[0].match(/aria-current="page"/g) || []).length, page).toBe(1);
      expect(menu[0], page).toContain('data-i18n-aria="menu_label"');
    }
  });

  it('без флага вкладки и меню скрыты, мост масштаба не трогает шапку', () => {
    expect(nachala).toMatch(/\.admin-topbar :is\(\.uc-page-tabs, \.uc-page-menu\) \{ display: none; \}/);
    expect(uc).toMatch(/html\.uc body > :not\(main#home, \.admin-topbar,/);
    expect(uc).toMatch(/html\.uc \.admin-topbar \.uc-page-tabs \{ display: flex;/);
    expect(uc).toMatch(/@media \(max-width: 1240px\) \{\s*html\.uc \.admin-topbar :is\(\.uc-page-tabs, a\.nav-btn-link\) \{ display: none; \}/);
  });
});

describe('«Учебник», этап 7.1: меню шапки закрывается', () => {
  it('общий скрипт на всех пяти страницах, тренажёр не вешает своё на первое меню', () => {
    const js = read('../public/topbar-menu.js');
    expect(js).toContain("querySelectorAll('details.topbar-menu')");
    for (const page of ['trainer', 'exams', 'mock-exams', 'duel', 'plotter']) {
      expect(read(`../${page}.html`), page).toMatch(/<script src="\/topbar-menu\.js\?v=\d{8}-\d+" defer><\/script>/);
    }
    expect(read('../public/trainer-page.js')).not.toContain("document.querySelector('.topbar-menu')");
  });
});
