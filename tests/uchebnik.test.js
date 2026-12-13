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
  it('скобки uchebnik.css закрыты, каждый раздел начинается вне блока', () => {
    // Иначе сборка CSS падает («Unclosed block»), а проверки по тексту проходят.
    let depth = 0;
    const open = [];
    for (let i = 0; i < css.length; i++) {
      if (css.startsWith('/*', i)) {
        if (css.startsWith('/* ── ', i) && depth !== 0) open.push(css.slice(i, i + 40));
        const end = css.indexOf('*/', i + 2);
        expect(end, `незакрытый комментарий у символа ${i}`).toBeGreaterThan(i);
        if (end < 0) break;
        i = end + 1;
        continue;
      }
      if (css[i] === '{') depth++;
      if (css[i] === '}') { depth--; expect(depth, `лишняя } у символа ${i}`).toBeGreaterThanOrEqual(0); }
    }
    expect(open).toEqual([]);
    expect(depth).toBe(0);
  });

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
    expect(css).toContain('html.uc #view-list[data-uc-page]:not([data-uc-page="list"]) > :is(#list-anchors, #list-groups, #list-topics),');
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

describe('«Учебник», этап 6.4: контрольные и экзамен', () => {
  const app = read('../public/app.js');

  it('каталог, прохождение и карточка в главе — не в мосте 0,8', () => {
    expect(css).toMatch(/html\.uc main#home > :not\(\.nb-header, \.nb-footer, #view-home, #view-list\[data-uc-page\], #view-control-work, #view-control-works, #view-progress[,)]/);
    expect(css).not.toMatch(/:is\(#topic-control-work-slot, #list-anchors/);
    expect(css).toMatch(/html\.uc main#home > :is\(#view-control-work, #view-control-works\):not\(\[hidden\]\) \{/);
    expect(css).toContain('html.uc #view-list[data-uc-page] > #topic-control-work-slot:not([hidden]) { margin: 34px 0 0; }');
  });

  it('полоса «время · Сдать» липнет под шапкой, а не под ней', () => {
    expect(css).toMatch(/html\.uc #view-control-work > \.cw-sticky-bar:not\(\[hidden\]\) \{\s*position: sticky; top: 64px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*html\.uc #view-control-work > \.cw-sticky-bar:not\(\[hidden\]\) \{ top: 56px;/);
  });

  it('разбор решения после сдачи — светлым по тёмному, читается', () => {
    expect(css).toMatch(/html\.uc #view-control-work \.cw-solution-dropdown \{[^}]*background: rgba\(0, 0, 0, \.18\); color: var\(--uc-chalk\);/);
  });

  it('каталог не прыгает: карточки тем ждут составленные работы, но не дольше 1,5 с', () => {
    const papers = app.slice(app.indexOf('async function renderCatalogPapers('), app.indexOf('async function fillCatalogPapers('));
    expect(papers).toMatch(/finally \{\s*delete document\.querySelector\('#cw-catalog-list'\)\?\.dataset\.papersPending;/);
    expect(papers).toMatch(/list\.dataset\.papersPending = '1';[\s\S]*setTimeout\(\(\) => \{ delete list\.dataset\.papersPending; \}, 1500\);/);
    const show = app.slice(app.indexOf('async function showControlWorksCatalog('), app.indexOf('async function showControlWorksCatalog(') + 300);
    expect(show).toContain('holdCatalogForPapers();');
    // Скрывает только пометка «ждём»: без неё (старый скрипт из кэша, ошибка) карточки видны.
    expect(css).toContain('html.uc #view-control-works > #cw-catalog-list[data-papers-pending] .cw-catalog-grid { visibility: hidden; }');
    expect(css).not.toContain('data-papers-ready');
  });
});

describe('«Учебник», этап 6.5: «Мой прогресс» на листе', () => {
  const app = read('../public/app.js');

  it('вид прогресса — не в мосте 0,8, а своим листом', () => {
    expect(css).toMatch(/html\.uc main#home > :not\([^)]*#view-progress[^)]*\)/);
    expect(css).toMatch(/html\.uc main#home > #view-progress:not\(\[hidden\]\) \{\s*position: relative; box-sizing: border-box; display: grid;/);
  });

  it('карточка профиля не сдвигает страницу: справа своей колонкой, на узком — в конце', () => {
    expect(css).toContain('grid-template-areas: "head head" "root side";');
    expect(css).toMatch(/html\.uc #view-progress > #profile-card:not\(\[hidden\]\) \{\s*grid-area: side;/);
    expect(css).toContain('html.uc #view-progress > #profile-card:not([hidden]) { order: 2; margin-top: 20px; }');
    // Последние решения дозаполняются из базы — место под строку держим заранее.
    expect(css).toContain('html.uc #view-progress #progress-recent:empty { min-height: 22.5px; }');
  });

  it('спрятанные части карточки (profile.js) остаются спрятанными', () => {
    expect(css).toContain('html.uc #profile-card :is(.profile-join, .profile-rename, .profile-remind, .profile-error, .profile-code-box, .profile-avatar-grid)[hidden],');
    // Правила с display — только для видимых.
    expect(css).not.toMatch(/html\.uc #profile-card \.profile-(join|remind|rename) \{[^}]*display:/);
  });

  it('строки прогресса помечены цветом раздела', () => {
    const body = app.slice(app.indexOf('function progressTopicRow('), app.indexOf('/* ── Контрольные работы (Pārbaudes darbi)'));
    expect(body).toContain('class="progress-topic sec-${ucSection(row.topic)}"');
    expect(body).toContain("const sec = row.subject ? ` sec-${UC_SECTIONS[row.subject.slug] || 'alg'}` : '';");
    expect(body).toContain('class="progress-weak sec-${ucSection(row.topic)}"');
    expect(body).toContain('class="progress-cw sec-${ucSection(topic)}"');
    // Без флага у sec-* правил нет: старый вид не меняется.
    expect(nachala).not.toMatch(/\.sec-(alg|geo|stat)\b/);
  });
});

describe('«Учебник», этап 7.2: тренажёр главы и страница /trainer', () => {
  const bridgeBlock = css.match(/\/\* ── 02 Мост масштаба[\s\S]*?\{\s*zoom: \.8;/)[0];

  it('оба места вышли из моста 0,8', () => {
    expect(bridgeBlock).not.toContain('.task-compact-container');
    expect(bridgeBlock).toMatch(/html\.uc body > :not\([^{]*\bmain\.trainer-container\) \{/);
    // Дуэль (тот же main.trainer-container) была в мосте отдельной строкой до этапа 7.4.
    expect(read('../duel.html')).toContain('<main class="trainer-container duel">');
    expect(read('../trainer.html')).toContain('<main class="trainer-container">');
  });

  it('правила страницы /trainer не задевают дуэль, правила дуэли — /trainer (во всём файле)', () => {
    // Кроме моста: там main.trainer-container — в списке исключений body > :not(…).
    const all = selectors(css).filter(s => /main\.trainer-container/.test(s) && !s.startsWith('html.uc body > :not('));
    expect(all.filter(s => s.includes(':not(.duel)')).length).toBeGreaterThan(40);
    for (const s of all) expect(s, s).toMatch(/main\.trainer-container(:not\(\.duel\)|\.duel\b)/);
  });

  it('правила сетки главы не задевают сетку /trainer', () => {
    const own = selectors(css.slice(css.indexOf('/* ── 20 Тренажёр'), css.indexOf('/* ── 21 ')));
    for (const s of own.filter(x => x.includes('.task-compact-grid') && !x.includes('trainer-container'))) {
      expect(s, s).toMatch(/\.task-compact-grid:not\(\.trainer-sheet-grid\)/);
    }
  });
});

describe('«Учебник», этап 7.2: панель тренажёра попроще', () => {
  const page = read('../public/trainer-page.js');
  const body = page.slice(page.indexOf('function setupUcPanel('));

  it('только с флагом: без него панель прежняя', () => {
    expect(page).toContain('setupUcPanel();');
    expect(body).toMatch(/^function setupUcPanel\(\) \{\s*if \(!document\.documentElement\.classList\.contains\('uc'\)\) return;/);
  });

  it('школа, сложность и число примеров — под «Настройками», переносятся с обработчиками', () => {
    for (const sel of ["'#trainer-school-group'", "'#trainer-diff-row'", "'.sheet-count-group'"]) expect(body).toContain(`document.querySelector(${sel})`);
    expect(body).toContain("btn.setAttribute('aria-controls', 'trainer-more');");
    // Строки настроек — классом на «-row», на нём держится их сетка.
    expect(body).toContain('row.className = `${cls} trainer-more-row`;');
    expect(css).toContain('html.uc main.trainer-container:not(.duel):has(#trainer-sheet-container[hidden]) .trainer-more-count { display: none; }');
  });

  it('до запуска скрипта панель уже в итоговом виде — не прыгает', () => {
    expect(css).toContain('html.uc main.trainer-container:not(.duel) .trainer-panel > .trainer-categories-row { order: -1; }');
    expect(css).toMatch(/html\.uc main\.trainer-container:not\(\.duel\) > #trainer-school-group,\s*html\.uc main\.trainer-container:not\(\.duel\) \.trainer-panel > #trainer-diff-row,\s*html\.uc main\.trainer-container:not\(\.duel\) \.sheet-controls-bar > \.sheet-count-group \{ display: none; \}/);
    expect(css).toContain('.trainer-panel:not(.is-uc-simple)::after { content: ""; display: block; height: 51px; }');
    // Стили простой панели не ждут класса от скрипта.
    expect(css).not.toMatch(/\.trainer-panel\.is-uc-simple/);
  });

  it('новые подписи — на двух языках, скрипт и словарь с новой версией', () => {
    for (const key of ['trainer_more', 'trainer_what_label', 'trainer_view_sheet_short', 'trainer_view_card_short', 'school_label']) {
      for (const lang of ['lv', 'ru']) expect(i18n.TRANSLATIONS[lang][key], `${lang}.${key}`).toBeTruthy();
    }
    expect(read('../trainer.html')).toContain('/trainer-page.js?v=20261213-1');
    for (const p of ['index', 'trainer', 'exams', 'mock-exams', 'duel', 'plotter']) expect(read(`../${p}.html`), p).toContain('/i18n.js?v=20261213-1');
  });
});

describe('«Учебник», этап 7.3: /exams и /mock-exams на листе', () => {
  const bridgeBlock = css.match(/\/\* ── 02 Мост масштаба[\s\S]*?\{\s*zoom: \.8;/)[0];
  const from22 = css.slice(css.indexOf('/* ── 22 Экзамены и пробные экзамены'));
  const next22 = from22.slice(1).search(/\n\/\* ── \d/) + 1;
  const own = next22 < 1 ? from22 : from22.slice(0, next22);

  it('main страниц экзаменов и их подвал вышли из моста 0,8', () => {
    expect(bridgeBlock).toMatch(/html\.uc body > :not\([^{]*\bmain\.exams-main, \.admin-footer, main\.trainer-container\) \{/);
    for (const page of ['exams', 'mock-exams']) {
      const src = read(`../${page}.html`);
      expect(src, page).toContain('<main class="exams-main">');
      expect(src, page).toContain('<footer class="admin-footer"');
    }
    // Подвал .admin-footer есть только у этих двух страниц — правило моста не задевает другие.
    for (const page of ['index', 'trainer', 'duel', 'plotter']) expect(read(`../${page}.html`), page).not.toContain('admin-footer');
  });

  it('правила раздела — только под html.uc и только для страниц экзаменов', () => {
    const sels = selectors(own);
    expect(sels.length).toBeGreaterThan(60);
    for (const s of sels) {
      expect(s, s).toMatch(/^html\.uc[ .:]/);
      expect(s, s).toMatch(/main\.exams-main|body\.exams-page > \.admin-footer|\.admin-topbar \.timer-/);
    }
  });

  it('лист как у /trainer, жёлтых акцентов «Начал» нет', () => {
    expect(own).toMatch(/html\.uc main\.exams-main \{[^}]*background: var\(--uc-sheet\);[^}]*box-shadow: var\(--uc-shadow\);/);
    expect(own).not.toMatch(/var\(--yellow\)|var\(--on-yellow\)|var\(--bar\)/);
    expect(css).not.toContain('html.uc .admin-topbar .timer-dropdown { --nb-blue: var(--yellow)');
    // Якоря (#levels, #mock-variants) не уходят под липкую шапку 64 px.
    expect(own).toContain('html.uc main.exams-main > section:not(.exams-hero) { margin: 40px 0 0; padding: 0; scroll-margin-top: 80px; }');
  });

  it('таймер — переключатель отрезков, панель не шире экрана', () => {
    expect(own).toMatch(/html\.uc \.admin-topbar \.timer-presets \{[^}]*background: var\(--uc-desk\);/);
    expect(own).toMatch(/html\.uc \.admin-topbar \.timer-preset-btn\.active \{[^}]*background: var\(--uc-sheet\);/);
    expect(own).toContain('width: min(340px, calc(100vw - 2 * var(--uc-pad)));');
    // Логика таймера — в lib.js, страница только подключает её.
    expect(read('../public/mock-exams-page.js')).toContain('window.MathTasksLib?.initExamTimerUi();');
  });
});

describe('«Учебник», этап 6.6: «О сайте», конфиденциальность, весы, подвал, печать', () => {
  const bridgeBlock = css.match(/\/\* ── 02 Мост масштаба[\s\S]*?\{\s*zoom: \.8;/)[0];
  const from24 = css.slice(css.indexOf('/* ── 24 О сайте, подвал, печать'));
  const next24 = from24.slice(1).search(/\n\/\* ── \d/) + 1;
  const own = next24 < 1 ? from24 : from24.slice(0, next24);
  const print = own.slice(own.indexOf('@media print {'));

  it('«О сайте», конфиденциальность и весы вышли из моста 0,8; лист печати остался в нём', () => {
    expect(bridgeBlock).toContain('html.uc main#home > :not(.nb-header, .nb-footer, #view-home, #view-list[data-uc-page], #view-control-work, #view-control-works, #view-progress, #view-about, #view-privacy),');
    expect(bridgeBlock).not.toContain('nb-scale');
    const body = bridgeBlock.match(/html\.uc body > :not\(([^)]*)\) \{\s*zoom: \.8;/)[1];
    expect(body.split(',').map(x => x.trim())).not.toContain('#print-sheet');
  });

  it('оба вида — листом, а форма обращения — только вид (скрипт и разметка прежние)', () => {
    expect(own).toMatch(/html\.uc main#home > :is\(#view-about, #view-privacy\):not\(\[hidden\]\) \{/);
    expect(html).toContain('<form class="contact-form" data-contact-form method="post" action="/api/contact" novalidate>');
    expect(html).toContain('<script src="/privacy-contact.js?v=20261121-21"></script>');
    // Кнопка неактивна, пока сообщение отправляется: у неё свой вид, а не скрытие.
    expect(own).toMatch(/\.contact-actions \.primary-button:disabled \{[^}]*cursor: not-allowed;/);
    expect(own).not.toMatch(/\.primary-button:disabled \{[^}]*display: none/);
  });

  it('весы: крестик «Закрыть» — значком SVG, точка после «разобрать на весах» не отрывается', () => {
    expect(read('../public/nb-scale.js')).toContain('data-scale-close');
    expect(own).toMatch(/\.nb-scale-head \.nb-icon-btn::before \{[^}]*mask:/);
    expect(own).toMatch(/#list-tasks > \.nb-scale-offer \{\s*position: relative; display: block;/);
  });

  it('подвал — сеткой: ссылки и кнопки одной высоты', () => {
    expect(own).toMatch(/html\.uc \.nb-footer-nav \{\s*display: grid; grid-template-columns: repeat\(3, max-content\);/);
    expect(own).toMatch(/html\.uc \.nb-footer-nav :is\(a, button\) \{[^}]*min-height: 32px;/);
  });

  it('печать: без шапки, подвала и стола; мел — тёмным; лист печати не тронут', () => {
    expect(print).toMatch(/html\.uc :is\(\.nb-header, \.nb-footer, \.uc-skip, \.uc-chapter-tabs,/);
    expect(print).toContain('--uc-board: #FFFFFF; --uc-chalk: #000000;');
    expect(print).toMatch(/:is\(article\.task, \.cw-task-card\) :is\(\*, \.katex\) \{ color: #000000 !important; \}/);
    // Виды на бумаге — без min-height 100vh «Начал», иначе лишние пустые страницы.
    expect(print).toMatch(/display: block; min-height: 0; margin: 0;/);
    expect(print).not.toContain('print-sheet');
  });
});

describe('«Учебник», этап 7.4: дуэль', () => {
  const bridgeBlock = css.match(/\/\* ── 02 Мост масштаба[\s\S]*?\{\s*zoom: \.8;/)[0];
  const start = css.indexOf('/* ── 23 Дуэль');
  const next = css.indexOf('\n/* ── ', start + 1);
  const own = css.slice(start, next < 0 ? undefined : next);
  const page = read('../public/duel-page.js');

  it('дуэль вышла из моста 0,8: строки моста для неё нет, main.trainer-container исключён целиком', () => {
    expect(css).toContain('/* ── 23 Дуэль (этап 7.4)');
    expect(bridgeBlock).not.toContain('.duel');
    expect(bridgeBlock).toMatch(/html\.uc body > :not\([^{]*\bmain\.trainer-container\) \{/);
  });

  it('правила раздела — только для дуэли и только под html.uc: /trainer они не задевают', () => {
    const sels = selectors(own);
    expect(sels.length).toBeGreaterThan(100);
    for (const s of sels) expect(s, s).toMatch(/^html\.uc(\.dark)? main\.trainer-container\.duel\b/);
  });

  it('место под таблицу лидеров держится сразу; без таблицы колонка уходит (.is-off из duel-page.js)', () => {
    expect(own).toMatch(/\.duel-setup:not\(\[hidden\]\) \{\s*display: grid; grid-template-columns: minmax\(0, 1fr\) clamp\(/);
    expect(own).toContain('.duel-aside:has(> .duel-board[hidden]) {');
    expect(own).toContain('.duel-aside.is-off { display: none; }');
    expect(page).toMatch(/if \(!box \|\| !config\?\.ranked\) \{\s*\/\/[^\n]*\n\s*box\?\.closest\('\.duel-aside'\)\?\.classList\.add\('is-off'\);\s*return;/);
    // Строка «сегодня сыграли» приходит по сети — внизу карточки на заранее оставленном месте.
    expect(own).toMatch(/\.duel-daily-status:not\(\[hidden\]\) \{\s*position: absolute;/);
  });

  it('категории без смайлика сразу, скрипт с новой версией', () => {
    expect(page).toContain('aria-pressed="${cat === state.cat}">${escapeHtml(catName(cat))}</button>');
    expect(read('../duel.html')).toContain('/duel-page.js?v=20261213-1');
  });

  it('значки — SVG: смайлики кнопки «другой ник» и режимов скрыты', () => {
    expect(own).toMatch(/\.duel-nick-new \{[^}]*font-size: 0;/);
    expect(own).toContain('.duel-mode-icon { display: none; }');
    for (const id of ['duel-random', 'duel-friend', 'duel-daily-start', 'duel-solo-start']) expect(own, id).toMatch(new RegExp(`#${id} \\{\\s*--m: `));
  });
});

describe('«Учебник», этап 7.5: /plotter', () => {
  const bridgeBlock = css.match(/\/\* ── 02 Мост масштаба[\s\S]*?\{\s*zoom: \.8;/)[0];
  const from25 = css.slice(css.indexOf('/* ── 25 Построитель графиков /plotter'));
  const next25 = from25.slice(1).search(/\n\/\* ── \d/) + 1;
  const own = next25 < 1 ? from25 : from25.slice(0, next25);
  const page = read('../plotter.html');
  const engine = read('../public/plotter.js');

  it('main.plot-main вышел из моста 0,8', () => {
    expect(page).toContain('<main class="plot-main">');
    const body = bridgeBlock.match(/html\.uc body > :not\(([^)]*)\) \{\s*zoom: \.8;/)[1];
    expect(body.split(',').map(x => x.trim())).toContain('main.plot-main');
    expect(bridgeBlock).toContain('Этап 7.5 — /plotter');
  });

  it('раздел 25 есть, все его правила — под html.uc и только для страницы графика', () => {
    expect(css).toContain('/* ── 25 Построитель графиков /plotter (этап 7.5)');
    const sels = selectors(own);
    expect(sels.length).toBeGreaterThan(30);
    for (const s of sels) {
      expect(s, s).toMatch(/^html\.uc[ .:]/);
      expect(s, s).toMatch(/main\.plot-main|#plot-copy-link/);
    }
    // Окно графика на главной (.plotter-dialog) раздел не задевает.
    expect(own).not.toContain('plotter-dialog');
  });

  it('лист на столе, холст в рамке 8 px, «во весь экран» — без полей и тени', () => {
    expect(own).toMatch(/html\.uc main\.plot-main \{[^}]*background: var\(--uc-sheet\);[^}]*box-shadow: var\(--uc-shadow\);/);
    expect(own).toMatch(/html\.uc main\.plot-main \.plot-stage \{[^}]*border: 1px solid var\(--uc-rule-2\); border-radius: 8px;/);
    expect(own).toMatch(/html\.uc main\.plot-main:is\(:fullscreen, \.is-fullscreen\) \{[^}]*margin: 0;[^}]*box-shadow: none;/);
    // Высоту холсту даёт растяжение листа: min-height холста раздел не задаёт (иначе «во весь экран» вылезет).
    expect(own).not.toMatch(/\.plot-stage \{[^}]*min-height/);
    expect(own).not.toMatch(/var\(--yellow\)|var\(--on-yellow\)/);
  });

  it('попадание мыши: движок переводит экран в вёрстку через отношение размеров, без zoom-констант', () => {
    expect(engine).toContain('const screenScale = rect => (canvas.offsetWidth && rect.width ? canvas.offsetWidth / rect.width : 1);');
    expect(engine).not.toMatch(/\b0\.8\b/);
  });
});
