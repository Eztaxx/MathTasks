const { db, escapeHtml, loadViewer, renderMath, imageUrl, GRADES, fillGradeSelect, t = (k => k), getLang = () => 'lv', setLang = () => {}, applyTranslations = () => {} } = window.MathTasks;

const sidebarNav = document.querySelector('#sidebar-nav');
const viewHome = document.querySelector('#view-home');
const viewList = document.querySelector('#view-list');
const viewAbout = document.querySelector('#view-about');
const viewPrivacy = document.querySelector('#view-privacy');
const viewControlWork = document.querySelector('#view-control-work');
const viewControlWorks = document.querySelector('#view-control-works');
const viewProgress = document.querySelector('#view-progress');
const topicsElement = document.querySelector('#topics');
const tasksElement = document.querySelector('#tasks');
const searchInput = document.querySelector('#search-input');
const listTopics = document.querySelector('#list-topics');
const listGroups = document.querySelector('#list-groups');
const listTasks = document.querySelector('#list-tasks');
const listAnchors = document.querySelector('#list-anchors');
const listSubtopics = document.querySelector('#list-subtopics');
const listActions = document.querySelector('#list-actions');
const topicsHeading = document.querySelector('#topics-heading');
const tasksHeading = document.querySelector('#tasks-heading');
const accountButton = document.querySelector('#account-button');
const accountDialog = document.querySelector('#account-dialog');
const accountEmail = document.querySelector('#account-email');
const accountStatus = document.querySelector('#account-status');
const adminPanelSlot = document.querySelector('#admin-panel-slot');

let currentUser = null;
let isCurrentUserAdmin = false;
let subjects = [];
let allTopics = [];
let taskCounts = new Map();
let topicTasksMap = new Map();
/* Третий уровень каталога: раздел -> тема -> подтема -> задача.
   Подтема необязательна, задача может лежать прямо в теме. */
let allSubtopics = [];
let subtopicsByTopic = new Map();
let subtopicCounts = new Map();

function getTopicProgress(topicId) {
  const taskIds = topicTasksMap.get(topicId) || [];
  const solved = getSolvedTasks();
  return (window.MathTasksLib && window.MathTasksLib.calcTopicProgress)
    ? window.MathTasksLib.calcTopicProgress(taskIds, solved)
    : { total: taskIds.length, solved: 0, percent: 0, isComplete: false };
}

/* Класс — глобальный контекст: он выбирается один раз и определяет,
   что показывают меню, главная, страницы разделов и поиск. */
let selectedGrade = null;
try {
  const raw = localStorage.getItem('math-tasks:grade');
  if (raw === 'visparigais') selectedGrade = 'visparigais';
  else if (raw === 'matematika-1' || raw === '10' || raw === '11') selectedGrade = 'matematika-1';
  else if (raw === 'matematika-2' || raw === '12') selectedGrade = 'matematika-2';
  else if (raw) {
    const num = Number(raw);
    if ([1, 2, 3, 4, 5, 6, 7, 8, 9].includes(num)) selectedGrade = num;
  }
} catch {}

/* Мультиязычные колонки добавляет миграция 007, а кросс-теги — миграция 010.
   Если код выкатили раньше миграций, PostgREST отвечает 400 на весь запрос.
   Поэтому набор полей выбирается адаптивно: пробуем с тегами, при ошибке
   откатываемся на полный без тегов, а при отсутствии колонок языка — на базовый. */
const TASK_SELECT_WITH_TAGS = '*, task_tags(tags(id, slug, title, title_lv, description, description_lv)), topics(title, title_lv, slug, description, description_lv, subjects(title, title_lv, icon))';
const TASK_SELECT_FULL = '*, topics(title, title_lv, slug, description, description_lv, subjects(title, title_lv, icon))';
const TASK_SELECT_BASE = '*, topics(title, slug, description, subjects(title, icon))';
let TASK_SELECT = TASK_SELECT_FULL;
const MIN_CONTROL_WORK_TASKS = 1;
let multilingualColumns = true;
let hasTagsSupport = false;
let allTags = (window.MathTasksLib && window.MathTasksLib.CROSS_TAGS) ? window.MathTasksLib.CROSS_TAGS : [];

async function detectMultilingualColumns() {
  if (!db) return;
  try {
    const { error } = await db.from('topics').select('title_lv').limit(1);
    if (error) {
      multilingualColumns = false;
      TASK_SELECT = TASK_SELECT_BASE;
      console.warn('Мультиязычные колонки не найдены — примените supabase/migrations/007_multilingual_tasks.sql. Сайт работает на базовом языке.');
      return;
    }
  } catch {
    multilingualColumns = false;
    TASK_SELECT = TASK_SELECT_BASE;
    return;
  }

  // Проверяем наличие таблицы tags и task_tags (миграция 010)
  try {
    const { data, error } = await db.from('tags').select('id, slug, title, title_lv, description, description_lv').order('position');
    if (!error && data && data.length > 0) {
      hasTagsSupport = true;
      allTags = data;
      TASK_SELECT = TASK_SELECT_WITH_TAGS;
    } else {
      hasTagsSupport = false;
      allTags = (window.MathTasksLib && window.MathTasksLib.CROSS_TAGS) ? window.MathTasksLib.CROSS_TAGS : [];
      TASK_SELECT = TASK_SELECT_FULL;
    }
  } catch {
    hasTagsSupport = false;
    allTags = (window.MathTasksLib && window.MathTasksLib.CROSS_TAGS) ? window.MathTasksLib.CROSS_TAGS : [];
    TASK_SELECT = TASK_SELECT_FULL;
  }
}

const loc = (item, field) => {
  const lang = window.MathTasks?.getLang ? window.MathTasks.getLang() : 'ru';
  return (window.MathTasksLib && window.MathTasksLib.getLocalizedText)
    ? window.MathTasksLib.getLocalizedText(item, field, lang)
    : (item?.[field] || '');
};

/* Язык — часть адреса: /ru/… русский, без префикса латышский (lib.js).
   Маршруты разбираются по пути без префикса, а ссылки и переходы получают
   префикс текущего языка. */
const langLib = window.MathTasksLib || {};
const stripLangPath = path => (langLib.stripLangPath ? langLib.stripLangPath(path) : (path || '/'));
const appPath = () => stripLangPath(location.pathname);
const langPath = (path, lang = getLang()) => (langLib.localizeHref ? langLib.localizeHref(path, lang) : path);
/* Адрес приложения — или отдельная страница (тренажёр, экзамены, PDF,
   админка), которую роутер не трогает. Без lib.js — по расширению. */
const isLocalizablePath = path => (langLib.isLocalizablePath ? langLib.isLocalizablePath(path) : !/\.[a-z0-9]+$/i.test(path));

// Заголовки и описания страниц — из словаря i18n.js; те же ключи отдаёт воркер (worker/seo.js).
const metaText = (key, params) => (window.MathTasks.t || (k => k))(key, params);

const topicTitleOf = (topic) => {
  const lang = window.MathTasks?.getLang ? window.MathTasks.getLang() : 'ru';
  return (window.MathTasksLib && window.MathTasksLib.formatTopicTitle)
    ? window.MathTasksLib.formatTopicTitle(topic, lang)
    : loc(topic, 'title');
};

const subjectOf = task => task.topics?.subjects;
const tagClass = subject => {
  const title = (subject?.title || '').toLowerCase();
  if (title.includes('геометр')) return 'geometry';
  if (title.includes('статистик') || title.includes('вероятност')) return 'statistics';
  return 'algebra';
};
const subjectById = id => subjects.find(item => item.id === id);
/* Иконка раздела. В базе она заполнена не везде и местами содержит
   невидимые символы, поэтому подчищаем и подставляем общий знак. */
const subjectIcon = subject => {
  const raw = String(subject?.icon || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  return raw || '📘';
};

const topicClass = index => ['lavender', 'green', 'orange', 'blue', 'pink', 'aqua', 'violet'][index % 7];

/* Короткое имя ступени для плашек: полное «Matemātika II (Augstākais)»
   в плашку сайдбара не помещается и переносится в три строки. */
const gradeLabelShort = grade => {
  const tr = window.MathTasks.t || (k => k);
  const key = (grade === 10 || grade === 'visparigais') ? 'grade_short_visp'
    : (grade === 11 || grade === 'matematika-1') ? 'grade_short_opt'
    : (grade === 12 || grade === 'matematika-2') ? 'grade_short_augst'
    : null;
  if (!key) return gradeLabel(grade);
  const translated = tr(key);
  return translated && translated !== key ? translated : gradeLabel(grade);
};

// Адрес класса: уровни средней школы — словами, /grade/10 ведёт на 301.
const gradeHref = grade => `/grade/${encodeURIComponent(window.MathTasksLib?.gradeSlug ? window.MathTasksLib.gradeSlug(grade) : grade)}`;

const gradeLabel = grade => {
  const tr = window.MathTasks.t || (k => k);
  const isLv = (window.MathTasksI18n?.getLang?.() === 'lv');
  if (!grade) return tr('all_grades') !== 'all_grades' ? tr('all_grades') : (isLv ? 'Visas klases' : 'Все классы');
  if (grade === 'visparigais' || grade === 'vispārīgais') return tr('grade_visparigais') !== 'grade_visparigais' ? tr('grade_visparigais') : 'Vispārīgais līmenis';
  if (grade === 'matematika-1') return tr('grade_matematika_1') !== 'grade_matematika_1' ? tr('grade_matematika_1') : 'Matemātika I (Optimālais)';
  if (grade === 'matematika-2') return tr('grade_matematika_2') !== 'grade_matematika_2' ? tr('grade_matematika_2') : 'Matemātika II (Augstākais)';
  const key = `grade_${grade}`;
  const translated = tr(key);
  if (translated && translated !== key) return translated;
  const nForm = tr('grade_N', { n: grade });
  if (nForm && nForm !== 'grade_N') return nForm;
  return isLv ? `${grade}. klase` : `${grade} класс`;
};

function isTopicInGrade(topic, grade) {
  if (!grade) return true;
  if (grade === 'visparigais') {
    if (topic.slug && (topic.slug.startsWith('opt-') || topic.slug.startsWith('augst-'))) return false;
    return topic.grade === 10 || topic.grade === 'visparigais' || (topic.slug && topic.slug.startsWith('visp-')) || (topic.description && topic.description.toLowerCase().includes('vispār'));
  }
  if (grade === 'matematika-1') {
    if (topic.slug && (topic.slug.startsWith('visp-') || topic.slug.startsWith('augst-'))) return false;
    return topic.grade === 11 || topic.grade === 'matematika-1' || (topic.slug && topic.slug.startsWith('opt-'));
  }
  if (grade === 'matematika-2') {
    if (topic.slug && (topic.slug.startsWith('visp-') || topic.slug.startsWith('opt-'))) return false;
    return topic.grade === 12 || topic.grade === 'matematika-2' || (topic.slug && topic.slug.startsWith('augst-'));
  }
  return topic.grade === Number(grade);
}

// В контексте класса показываем только его темы; тема без класса живёт лишь в режиме «Все классы».
const topicsForGrade = list => (selectedGrade ? list.filter(topic => isTopicInGrade(topic, selectedGrade)) : list);
// То же для запроса задач: у уровня в колонке grade число, а не слово из selectedGrade.
const scopeToGrade = query => (selectedGrade ? query.eq('grade', window.MathTasksLib.gradeNumber(selectedGrade)) : query);
const taskCount = topicId => taskCounts.get(topicId) || 0;

/* ── Контекст класса ──────────────────────────────────────────────── */

/* Коротко: цифра класса или сокращение уровня. Нужна там, где полная
   подпись не помещается, — в свёрнутом меню и в шапке на телефоне. */
const GRADE_SHORT_LEVELS = { visparigais: 'Visp.', 'matematika-1': 'Opt.', 'matematika-2': 'Aug.' };

function gradeShortLabel() {
  const tr = window.MathTasks.t || (k => k);
  return selectedGrade ? (GRADE_SHORT_LEVELS[selectedGrade] || String(selectedGrade)) : tr('all_grades_short');
}

function renderGradeControls() {
  const select = document.querySelector('#topbar-grade-select');
  if (!select) return;
  const tr = window.MathTasks.t || (k => k);
  fillGradeSelect(select, tr('all_grades'));
  select.value = selectedGrade ? String(selectedGrade) : '';
  const value = document.querySelector('#topbar-grade-value');
  if (value) value.textContent = selectedGrade ? gradeLabel(selectedGrade) : tr('all_grades');
  /* Класс выбран — плашка подсвечена: иначе на странице класса непонятно,
     почему тем меньше, чем на главной. */
  const short = document.querySelector('#topbar-grade-short');
  if (short) short.textContent = gradeShortLabel();
  select.closest('.topbar-grade')?.classList.toggle('is-set', Boolean(selectedGrade));
  // Клетки класса на первом экране главной: выбранная — жёлтая. Закладки «Учебника» — так же.
  document.querySelectorAll('.nb-grade [data-grade-value], #uc-grade-tabs [data-grade-value]').forEach(button => {
    const on = button.dataset.gradeValue === select.value;
    button.classList.toggle('is-current', on);
    button.setAttribute('aria-pressed', String(on));
  });
}
/* Свой список классов вместо системного: тот не оформляется, а длинные
   названия курсов в кнопке приходилось резать многоточием. Родной select
   остаётся в разметке — он хранит выбор, и по нему идёт то же событие
   change, так что вся логика смены класса остаётся одна. */
function renderGradeMenu() {
  const select = document.querySelector('#topbar-grade-select');
  const menu = document.querySelector('#topbar-grade-menu');
  if (!select || !menu) return;
  const current = select.value || '';
  const optionHtml = option => `<button type="button" role="option" class="topbar-grade-option${option.value === current ? ' is-current' : ''}" aria-selected="${option.value === current}" data-grade-value="${escapeHtml(option.value)}">${escapeHtml(option.textContent)}</button>`;
  menu.innerHTML = [...select.children].map(node => (node.tagName === 'OPTGROUP'
    ? `<div class="topbar-grade-group">${escapeHtml(node.label)}</div>` + [...node.children].map(optionHtml).join('')
    : optionHtml(node))).join('');
}

function openGradeMenu(open) {
  const wrap = document.querySelector('#topbar-grade');
  const button = document.querySelector('#topbar-grade-btn');
  const menu = document.querySelector('#topbar-grade-menu');
  if (!wrap || !button || !menu) return;
  const show = open === undefined ? menu.hidden : Boolean(open);
  if (show) renderGradeMenu();
  menu.hidden = !show;
  wrap.classList.toggle('is-open', show);
  button.setAttribute('aria-expanded', String(show));
  // Кнопка узкая, список широкий: на телефоне он иначе упирается в край экрана.
  if (show) {
    menu.style.marginLeft = '0px';
    // Ширина без полосы прокрутки: innerWidth её учитывает и даёт сдвиг меньше нужного.
    const viewport = document.documentElement.clientWidth || window.innerWidth;
    const overflow = menu.getBoundingClientRect().right - (viewport - 12);
    if (overflow > 0) menu.style.marginLeft = `-${Math.round(overflow)}px`;
  }
  if (show) (menu.querySelector('.is-current') || menu.querySelector('[data-grade-value]'))?.focus();
}

document.addEventListener('click', event => {
  if (event.target.closest?.('#topbar-grade-btn')) { openGradeMenu(); return; }
  const option = event.target.closest?.('[data-grade-value]');
  if (option) {
    const select = document.querySelector('#topbar-grade-select');
    if (select) {
      select.value = option.dataset.gradeValue;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    openGradeMenu(false);
    // Фокус возвращаем кнопке списка, только если выбор был в самом списке.
    if (option.closest('#topbar-grade-menu')) document.querySelector('#topbar-grade-btn')?.focus();
    return;
  }
  if (!event.target.closest?.('#topbar-grade')) openGradeMenu(false);
});

// Стрелками — по списку, Esc — закрыть и вернуть фокус кнопке.
document.addEventListener('keydown', event => {
  const menu = document.querySelector('#topbar-grade-menu');
  if (!menu || menu.hidden) return;
  if (event.key === 'Escape') {
    openGradeMenu(false);
    document.querySelector('#topbar-grade-btn')?.focus();
    return;
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const items = [...menu.querySelectorAll('[data-grade-value]')];
  if (!items.length) return;
  event.preventDefault();
  const index = items.indexOf(document.activeElement);
  const next = event.key === 'Home' ? 0
    : event.key === 'End' ? items.length - 1
      : event.key === 'ArrowDown' ? Math.min(items.length - 1, index + 1)
        : Math.max(0, index - 1);
  items[next]?.focus();
});

function parseGradeValue(val) {
  if (!val) return null;
  if (val === 'visparigais' || val === 'vispārīgais') return 'visparigais';
  if (val === 'matematika-1') return 'matematika-1';
  if (val === 'matematika-2') return 'matematika-2';
  if (val === '10' || val === 10) return 'visparigais';
  if (val === '11' || val === 11) return 'matematika-1';
  if (val === '12' || val === 12) return 'matematika-2';
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function applyGrade(grade) {
  selectedGrade = parseGradeValue(grade);
  try {
    if (selectedGrade) localStorage.setItem('math-tasks:grade', String(selectedGrade));
    else localStorage.removeItem('math-tasks:grade');
  } catch {}
  renderGradeControls();
  renderSidebar();
  renderHeadings();
}


/* ── Боковое меню: Два режима (Хаб экзаменов / Фокус на теме) ───── */

let currentActiveTopic = null;
/* Открытая подтема: на её странице контрольная работа темы не нужна —
   она собирается по всей теме, а не по одной подтеме. */
let currentSubtopic = null;

function renderTopicSidebar(topic) {
  const grade = topic.grade ?? selectedGrade;
  const topicTitle = topicTitleOf(topic);

  // Контекстная плашка открытой темы
  const banner = `<div class="sidebar-topic-banner">
    <div class="topic-banner-top">
      ${grade ? `<span class="topic-banner-pill">${escapeHtml(gradeLabelShort(grade))}</span>` : ''}
    </div>
    <div class="topic-banner-title">${escapeHtml(topicTitle)}</div>
  </div>`;

  // Темы текущего класса по разделам
  const gradeTopics = topicsForGrade(allTopics);
  const heading = `<div class="sidebar-focus-heading">
    <span>${(window.MathTasks.t || (k => k))('topics_heading')} (${gradeLabel(grade)})</span>
    <span class="focus-count">${gradeTopics.length}</span>
  </div>`;

  const groups = subjects.map((subj, index) => {
    const sTopics = gradeTopics.filter(t => t.subject_id === subj.id);
    if (!sTopics.length) return '';
    const links = sTopics.map(t => {
      const isCurrent = t.id === topic.id;
      return `<a class="${isCurrent ? 'active' : ''}" href="/topic/${encodeURIComponent(t.slug)}">${escapeHtml(topicTitleOf(t))}</a>`;
    }).join('');
    const sTitle = loc(subj, 'title');
    return `<section class="nav-group open" data-subject="${subj.id}">
      <button class="group-title" title="${escapeHtml(sTitle)}"><span class="nav-icon tc-subj subj-${subjectColor(subj)}">${escapeHtml(subjectIcon(subj))}</span><span class="label">${escapeHtml(sTitle)}</span><span class="chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></span></button>
      <div class="subnav"><a class="subnav-all" href="/subject/${encodeURIComponent(subj.slug)}">${escapeHtml((window.MathTasks.t || (k => k))('subject_all_topics'))}</a>${links}</div>
    </section>`;
  }).filter(Boolean).join('');

  sidebarNav.innerHTML = banner + heading + (groups || `<p class="subnav-empty">${(window.MathTasks.t || (k => k))('course_no_topics_yet')}</p>`);
  markActiveNav(topic.slug);
}

function renderClassSidebar(grade) {
  const label = gradeLabel(grade);
  const labelShort = gradeLabelShort(grade);

  const banner = `<div class="sidebar-topic-banner">
    <div class="topic-banner-top">
      <span class="topic-banner-pill">${escapeHtml(labelShort)}</span>
      <span class="topic-banner-subject">${escapeHtml((window.MathTasks.t || (k => k))('catalog_of_tasks'))}</span>
    </div>
    <div class="topic-banner-title">${escapeHtml((window.MathTasks.t || (k => k))('course_all_tasks'))}</div>
  </div>`;

  const gradeTopics = topicsForGrade(allTopics);
  const heading = `<div class="sidebar-focus-heading">
    <span>${(window.MathTasks.t || (k => k))('topics_heading')} (${label})</span>
    <span class="focus-count">${gradeTopics.length}</span>
  </div>`;

  const groups = subjects.map((subj, index) => {
    const sTopics = gradeTopics.filter(t => t.subject_id === subj.id);
    if (!sTopics.length) return '';
    const links = sTopics.map(t => `<a href="/topic/${encodeURIComponent(t.slug)}">${escapeHtml(topicTitleOf(t))}</a>`).join('');
    return `<section class="nav-group open" data-subject="${subj.id}">
      <button class="group-title" title="${escapeHtml(subj.title)}"><span class="nav-icon tc-subj subj-${subjectColor(subj)}">${escapeHtml(subjectIcon(subj))}</span><span class="label">${escapeHtml(subj.title)}</span><span class="chevron" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg></span></button>
      <div class="subnav"><a class="subnav-all" href="/subject/${encodeURIComponent(subj.slug)}">${escapeHtml((window.MathTasks.t || (k => k))('subject_all_topics'))}</a>${links}</div>
    </section>`;
  }).filter(Boolean).join('');

  sidebarNav.innerHTML = banner + heading + (groups || `<p class="subnav-empty">${(window.MathTasks.t || (k => k))('course_no_topics_yet')}</p>`);
  markActiveNav();
}

function renderHubSidebar() {
  const tr = window.MathTasks.t || (k => k);
  const home = '';

  // 0. Treniņi un sagatavošanās eksāmeniem
  const prepTrack = `
    <div class="sidebar-track-header">
      <span class="track-header-icon">⚡</span>
      <span class="track-header-title">${escapeHtml(tr('track_heading_trainers'))}</span>
    </div>
    <div class="sidebar-track-subgroup">
      <a class="sidebar-track-card${appPath() === '/trainer' ? ' active' : ''}" href="/trainer" title="${escapeHtml(tr('nav_trainer'))}">
        <div class="track-card-badge gold">⚡</div>
        <div class="track-card-body">
          <strong>${escapeHtml(tr('nav_trainer'))}</strong>
          <span>${escapeHtml(tr('nav_trainer_desc'))}</span>
        </div>
      </a>
      <a class="sidebar-track-card" href="/trainer?section=equations" title="${escapeHtml(tr('nav_trainer_eq'))}">
        <div class="track-card-badge orange">⚖️</div>
        <div class="track-card-body">
          <strong>${escapeHtml(tr('nav_trainer_eq'))}</strong>
          <span>${escapeHtml(tr('nav_trainer_eq_desc'))}</span>
        </div>
      </a>
      <a class="sidebar-track-card" href="/trainer?section=expressions" title="${escapeHtml(tr('nav_trainer_expr'))}">
        <div class="track-card-badge green">🔣</div>
        <div class="track-card-body">
          <strong>${escapeHtml(tr('nav_trainer_expr'))}</strong>
          <span>${escapeHtml(tr('nav_trainer_expr_desc'))}</span>
        </div>
      </a>
    </div>

    <div class="sidebar-track-header">
      <span class="track-header-icon">⚔️</span>
      <span class="track-header-title">${escapeHtml(tr('track_heading_duels'))}</span>
    </div>
    <div class="sidebar-track-subgroup">
      <a class="sidebar-track-card${appPath() === '/duel' ? ' active' : ''}" href="/duel" title="${escapeHtml(tr('nav_duel'))}">
        <div class="track-card-badge purple">⚔️</div>
        <div class="track-card-body">
          <strong>${escapeHtml(tr('nav_duel'))}</strong>
          <span>${escapeHtml(tr('nav_duel_desc'))}</span>
        </div>
      </a>
    </div>

    <div class="sidebar-track-header">
      <span class="track-header-icon">🎓</span>
      <span class="track-header-title">${escapeHtml(tr('track_heading_exams'))}</span>
    </div>
    <div class="sidebar-track-subgroup">
      <a class="sidebar-track-card${appPath() === '/exams' ? ' active' : ''}" href="/exams" title="${escapeHtml(tr('nav_exams'))}">
        <div class="track-card-badge blue">🎯</div>
        <div class="track-card-body">
          <strong>${escapeHtml(tr('nav_exams'))}</strong>
          <span>${escapeHtml(tr('nav_exams_desc'))}</span>
        </div>
      </a>
      <a class="sidebar-track-card${appPath() === '/mock-exams' ? ' active' : ''}" href="/mock-exams" title="${escapeHtml(tr('nav_mock_exams'))}">
        <div class="track-card-badge purple">📋</div>
        <div class="track-card-body">
          <strong>${escapeHtml(tr('nav_mock_exams'))}</strong>
          <span>${escapeHtml(tr('nav_mock_exams_desc'))}</span>
        </div>
      </a>
      <a class="sidebar-track-card${appPath().startsWith('/control-work') ? ' active' : ''}" href="/control-works" title="${escapeHtml(tr('nav_control_works'))}">
        <div class="track-card-badge teal">📝</div>
        <div class="track-card-body">
          <strong>${escapeHtml(tr('nav_control_works'))}</strong>
          <span>${escapeHtml(tr('nav_control_works_desc'))}</span>
        </div>
      </a>
    </div>
  `;

  // Классы и уровни выбираются на главной — в меню их больше нет.

  // Инструменты и практика
  const favCount = getFavorites().length;
  const toolsSection = `
    <div class="sidebar-track-header">
      <span class="track-header-icon">🛠</span>
      <span class="track-header-title">${escapeHtml(tr('tools_heading'))}</span>
    </div>
    <div class="sidebar-track-subgroup">
      <button class="sidebar-action-card" id="open-formulas-btn" type="button" title="${escapeHtml(tr('tool_formulas'))}">
        <div class="action-card-icon formula-icon">📐</div>
        <div class="action-card-body">
          <strong>${escapeHtml(tr('tool_formulas'))}</strong>
          <span>${escapeHtml(tr('tool_formulas_desc'))}</span>
        </div>
      </button>

      <button class="sidebar-action-card" id="open-plotter-btn" type="button" title="${escapeHtml(tr('tool_plotter'))}">
        <div class="action-card-icon plotter-icon">📈</div>
        <div class="action-card-body">
          <strong>${escapeHtml(tr('tool_plotter'))}</strong>
          <span>${escapeHtml(tr('tool_plotter_desc'))}</span>
        </div>
      </button>

      <a class="sidebar-action-card${appPath() === '/plotter' ? ' active' : ''}" href="/plotter" title="${escapeHtml(tr('tool_plotter_page'))}">
        <div class="action-card-icon plotter-icon">⛶</div>
        <div class="action-card-body">
          <strong>${escapeHtml(tr('tool_plotter_page'))}</strong>
          <span>${escapeHtml(tr('tool_plotter_page_desc'))}</span>
        </div>
      </a>

      <button class="sidebar-action-card" id="random-task-btn" type="button" title="${escapeHtml(tr('tool_random'))}">
        <div class="action-card-icon dice-icon">🎲</div>
        <div class="action-card-body">
          <strong>${escapeHtml(tr('tool_random'))}</strong>
          <span>${escapeHtml(tr('tool_random_desc'))}</span>
        </div>
      </button>

      <a class="sidebar-action-card${appPath() === '/progress' ? ' active' : ''}" href="/progress" title="${escapeHtml(tr('nav_progress'))}">
        <div class="action-card-icon progress-icon">📊</div>
        <div class="action-card-body">
          <strong>${escapeHtml(tr('nav_progress'))}</strong>
          <span id="progress-count-text">${escapeHtml(progressCounterText())}</span>
        </div>
      </a>

      <a class="sidebar-action-card${appPath() === '/favorites' ? ' active' : ''}" href="/favorites" title="${escapeHtml(tr('nav_favorites'))}">
        <div class="action-card-icon star-icon">★</div>
        <div class="action-card-body">
          <strong>${escapeHtml(tr('nav_favorites'))}</strong>
          <span id="fav-count-text">${favCount ? `${favCount} ${escapeHtml(tr('favorite_active'))}` : '0'}</span>
        </div>
      </a>

      <a class="sidebar-action-card${appPath() === '/tags' ? ' active' : ''}" href="/tags" title="${escapeHtml(tr('tags_label') || (getLang() === 'lv' ? 'Krustbirkas' : 'Кросс-теги'))}">
        <div class="action-card-icon tag-icon">🏷️</div>
        <div class="action-card-body">
          <strong>${escapeHtml(tr('tags_label') || (getLang() === 'lv' ? 'Krustbirkas' : 'Кросс-теги'))}</strong>
          <span>${getLang() === 'lv' ? '23 krostagi prasmēm' : '23 тега по навыкам'}</span>
        </div>
      </a>
    </div>
  `;

  sidebarNav.innerHTML = home + prepTrack + toolsSection;
  markActiveNav();
}

function renderSidebar() {
  renderSidebarGrade();
  if (currentActiveTopic) {
    renderTopicSidebar(currentActiveTopic);
  } else if (appPath() === '/tasks' && selectedGrade) {
    renderClassSidebar(selectedGrade);
  } else {
    renderHubSidebar();
  }
}

function markActiveNav(activeTopicSlug = null) {
  // Ссылки меню к этому моменту могут быть ещё без префикса языка — сравниваем пути без него.
  const current = appPath();
  const homeBtn = document.querySelector('#sidebar-home-btn');
  if (homeBtn) {
    homeBtn.classList.toggle('active', current === '/' && !selectedGrade && !activeTopicSlug);
  }
  sidebarNav.querySelectorAll('a').forEach(link => {
    const href = stripLangPath(link.getAttribute('href') || '');
    const isDirectMatch = href === current;
    const isTopicMatch = Boolean(activeTopicSlug && href === `/topic/${encodeURIComponent(activeTopicSlug)}`);
    link.classList.toggle('active', isDirectMatch || isTopicMatch);
  });
}

/* ── Справочник формул Skola2030 ──────────────────────────────────── */
const FORMULAS_DATA = {
  algebra: [
    { title: 'Квадратное уравнение', title_lv: 'Kvadrātvienādojums', math: 'ax^2 + bx + c = 0 \\implies D = b^2 - 4ac, \\; x_{1,2} = \\frac{-b \\pm \\sqrt{D}}{2a}' },
    { title: 'Теорема Виета', title_lv: 'Vjeta teorēma', math: 'x_1 + x_2 = -\\frac{b}{a}, \\quad x_1 \\cdot x_2 = \\frac{c}{a}' },
    { title: 'Формулы сокращенного умножения', title_lv: 'Saīsinātās reizināšanas formulas', math: '(a \\pm b)^2 = a^2 \\pm 2ab + b^2, \\quad a^2 - b^2 = (a-b)(a+b)' },
    { title: 'Разность и сумма кубов', title_lv: 'Kubu starpība un summa', math: 'a^3 \\pm b^3 = (a \\pm b)(a^2 \\mp ab + b^2)' },
    { title: 'Арифметическая прогрессия', title_lv: 'Aritmētiskā progresija', math: 'a_n = a_1 + (n-1)d, \\quad S_n = \\frac{a_1 + a_n}{2} \\cdot n' },
    { title: 'Геометрическая прогрессия', title_lv: 'Ģeometriskā progresija', math: 'b_n = b_1 \\cdot q^{n-1}, \\quad S_n = \\frac{b_1(q^n - 1)}{q - 1} \\; (q \\ne 1)' },
    { title: 'Свойства логарифмов', title_lv: 'Logaritmu īpašības', math: '\\log_a(xy) = \\log_a x + \\log_a y, \\quad \\log_a\\left(\\frac{x}{y}\\right) = \\log_a x - \\log_a y, \\quad \\log_a(x^k) = k\\log_a x' }
  ],
  geometry: [
    { title: 'Теорема Пифагора', title_lv: 'Pitagora teorēma', math: 'a^2 + b^2 = c^2 \\quad (\\text{для прямого угла})', math_lv: 'a^2 + b^2 = c^2 \\quad (\\text{taisnleņķa trijstūrī})' },
    { title: 'Площадь треугольника', title_lv: 'Trijstūra laukums', math: 'S = \\frac{1}{2}ah = \\frac{1}{2}ab \\sin \\gamma = \\sqrt{p(p-a)(p-b)(p-c)}' },
    { title: 'Теорема косинусов', title_lv: 'Kosinusu teorēma', math: 'c^2 = a^2 + b^2 - 2ab \\cos \\gamma' },
    { title: 'Теорема синусов', title_lv: 'Sinusu teorēma', math: '\\frac{a}{\\sin \\alpha} = \\frac{b}{\\sin \\beta} = \\frac{c}{\\sin \\gamma} = 2R' },
    { title: 'Площадь параллелограмма и ромба', title_lv: 'Paralelograma un romba laukums', math: 'S = ah = ab \\sin \\alpha, \\quad S_{\\text{ромба}} = \\frac{1}{2}d_1 d_2', math_lv: 'S = ah = ab \\sin \\alpha, \\quad S_{\\text{romba}} = \\frac{1}{2}d_1 d_2' },
    { title: 'Площадь трапеции', title_lv: 'Trapeces laukums', math: 'S = \\frac{a + b}{2} \\cdot h' },
    { title: 'Окружность и круг', title_lv: 'Riņķa līnija un riņķis', math: 'C = 2\\pi r, \\quad S = \\pi r^2, \\quad l_{\\text{дуги}} = \\frac{\\pi r \\alpha}{180^\\circ}', math_lv: 'C = 2\\pi r, \\quad S = \\pi r^2, \\quad l_{\\text{loka}} = \\frac{\\pi r \\alpha}{180^\\circ}' }
  ],
  trig: [
    { title: 'Основное тригонометрическое тождество', title_lv: 'Trigonometriskā pamatidentitāte', math: '\\sin^2 \\alpha + \\cos^2 \\alpha = 1, \\quad \\tan \\alpha = \\frac{\\sin \\alpha}{\\cos \\alpha}' },
    { title: 'Связь тангенса и косинуса', title_lv: 'Tangensa un kosinusa sakarība', math: '1 + \\tan^2 \\alpha = \\frac{1}{\\cos^2 \\alpha}, \\quad 1 + \\cot^2 \\alpha = \\frac{1}{\\sin^2 \\alpha}' },
    { title: 'Формулы двойного угла', title_lv: 'Divkāršā leņķa formulas', math: '\\sin 2\\alpha = 2\\sin\\alpha\\cos\\alpha, \\quad \\cos 2\\alpha = \\cos^2\\alpha - \\sin^2\\alpha' },
    { title: 'Формулы сложения', title_lv: 'Saskaitīšanas formulas', math: '\\sin(\\alpha \\pm \\beta) = \\sin\\alpha\\cos\\beta \\pm \\cos\\alpha\\sin\\beta' },
    { title: 'Значения (30°, 45°, 60°)', title_lv: 'Vērtības (30°, 45°, 60°)', math: '\\sin 30^\\circ = \\frac{1}{2}, \\; \\cos 30^\\circ = \\frac{\\sqrt{3}}{2}, \\; \\tan 45^\\circ = 1' }
  ],
  analysis: [
    { title: 'Таблица производных', title_lv: 'Atvasinājumu tabula', math: '(x^n)\' = n x^{n-1}, \\quad (\\sin x)\' = \\cos x, \\quad (\\cos x)\' = -\\sin x, \\quad (e^x)\' = e^x' },
    { title: 'Правила дифференцирования', title_lv: 'Diferencēšanas likumi', math: '(u \\pm v)\' = u\' \\pm v\', \\quad (uv)\' = u\'v + uv\', \\quad \\left(\\frac{u}{v}\\right)\' = \\frac{u\'v - uv\'}{v^2}' },
    { title: 'Геометрический смысл производной', title_lv: 'Atvasinājuma ģeometriskā jēga', math: 'k = f\'(x_0) = \\tan \\alpha, \\quad y = f(x_0) + f\'(x_0)(x - x_0)' },
    { title: 'Первообразные и интегралы', title_lv: 'Primitīvās funkcijas un integrāļi', math: '\\int x^n dx = \\frac{x^{n+1}}{n+1} + C, \\quad \\int_a^b f(x)dx = F(b) - F(a)' },
    { title: 'Схема Бернулли (вероятность)', title_lv: 'Bernulli shēma (varbūtība)', math: 'P_n(k) = C_n^k p^k (1-p)^{n-k}, \\quad C_n^k = \\frac{n!}{k!(n-k)!}' }
  ]
};

/* Дорисовать формулы в уже собранной разметке. renderMath(element, text)
   сначала кладёт в элемент текст, то есть затирает содержимое; здесь нужен
   прямой проход KaTeX по готовым карточкам. */
function typesetMath(root) {
  if (!root || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(root, {
      delimiters: window.MathTasksLib.KATEX_DELIMITERS,
      throwOnError: false,
      errorColor: '#dc3151'
    });
  } catch {}
}

function renderFormulasTab(category = 'algebra') {
  const container = document.querySelector('#formulas-content');
  if (!container) return;
  const items = FORMULAS_DATA[category] || [];
  const isLv = (window.MathTasksI18n?.getLang?.() === 'lv');
  container.innerHTML = items.map(item => `
    <div class="formula-card">
      <div class="formula-card-title">${escapeHtml(isLv && item.title_lv ? item.title_lv : item.title)}</div>
      <div class="formula-card-math">$${isLv && item.math_lv ? item.math_lv : item.math}$</div>
    </div>
  `).join('');
  typesetMath(container);
}

function switchFormulasMainTab(tab) {
  const sheetsView = document.querySelector('#formula-sheets-view');
  const quickView = document.querySelector('#formulas-quick-view');
  document.querySelectorAll('.formulas-main-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mainTab === tab);
  });
  if (tab === 'sheets') {
    if (sheetsView) sheetsView.hidden = false;
    if (quickView) quickView.hidden = true;
  } else {
    if (sheetsView) sheetsView.hidden = true;
    if (quickView) quickView.hidden = false;
    renderFormulasTab('algebra');
    document.querySelectorAll('.formulas-tab').forEach(t => t.classList.toggle('active', t.dataset.cat === 'algebra'));
  }
}

function openFormulasDialog(defaultTab = 'sheets') {
  const dialog = document.querySelector('#formulas-dialog');
  if (!dialog) return;
  switchFormulasMainTab(defaultTab);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

/* ── Выдвижная шпаргалка формул ────────────────────────────────────
   Панель справа, которую можно держать открытой прямо во время решения:
   на настоящем экзамене формульный лист тоже разрешён, и уходить за ним
   со страницы (то есть получать блокировку) ученик не должен. Панель не
   модальная — страница остаётся рабочей; формулы рисуются при первом
   открытии, а не на каждой загрузке. Во время блокировки её накрывает
   тот же экран, что и задания. */
const FORMULAS_DRAWER_KEY = 'math-tasks:formulas-drawer';
let formulasDrawerReady = false;

function formulasDrawerState() {
  try { return JSON.parse(localStorage.getItem(FORMULAS_DRAWER_KEY) || '{}'); } catch { return {}; }
}

function saveFormulasDrawerState(patch) {
  try { localStorage.setItem(FORMULAS_DRAWER_KEY, JSON.stringify({ ...formulasDrawerState(), ...patch })); } catch {}
}

function renderFormulasDrawerList() {
  const box = document.querySelector('#formulas-drawer-list');
  if (!box) return;
  const tr = window.MathTasks.t || (k => k);
  const isLv = window.MathTasksI18n?.getLang?.() === 'lv';
  const state = formulasDrawerState();
  const category = FORMULAS_DATA[state.cat] ? state.cat : 'algebra';
  const query = (document.querySelector('#formulas-drawer-search')?.value || '').trim().toLowerCase();

  // Поиск идёт по всем разделам сразу, без поиска — только выбранный.
  const found = [];
  for (const [key, items] of Object.entries(FORMULAS_DATA)) {
    if (!query && key !== category) continue;
    for (const item of items) {
      if (query && !`${item.title} ${item.title_lv || ''}`.toLowerCase().includes(query)) continue;
      found.push({ key, title: isLv && item.title_lv ? item.title_lv : item.title, math: isLv && item.math_lv ? item.math_lv : item.math });
    }
  }

  box.innerHTML = found.length
    ? found.map(item => `<div class="formula-card">
        <div class="formula-card-title">${escapeHtml(item.title)}${query ? ` <span class="formula-card-cat">${escapeHtml(tr(`cat_${item.key}`))}</span>` : ''}</div>
        <div class="formula-card-math">$${item.math}$</div>
      </div>`).join('')
    : `<p class="empty-state">${escapeHtml(tr('formulas_drawer_empty'))}</p>`;
  typesetMath(box);

  document.querySelectorAll('.formulas-drawer-cat').forEach(btn => {
    btn.classList.toggle('active', !query && btn.dataset.cat === category);
  });
}

function toggleFormulasDrawer(open) {
  const drawer = document.querySelector('#formulas-drawer');
  const tab = document.querySelector('#formulas-drawer-tab');
  if (!drawer || !tab) return;
  const show = open === undefined ? !document.body.classList.contains('formulas-drawer-open') : Boolean(open);
  document.body.classList.toggle('formulas-drawer-open', show);
  tab.setAttribute('aria-expanded', String(show));
  saveFormulasDrawerState({ open: show });
  if (!show) return;
  formulasDrawerReady = true;
  renderFormulasDrawerList();
}

document.addEventListener('click', event => {
  if (event.target.closest('#formulas-drawer-tab')) { toggleFormulasDrawer(); return; }
  if (event.target.closest('#formulas-drawer-close')) { toggleFormulasDrawer(false); return; }
  const catBtn = event.target.closest('.formulas-drawer-cat');
  if (catBtn) {
    const search = document.querySelector('#formulas-drawer-search');
    if (search) search.value = '';
    saveFormulasDrawerState({ cat: catBtn.dataset.cat });
    renderFormulasDrawerList();
    return;
  }
  // Официальные буклеты VISC — в прежнем окне, там PDF.
  if (event.target.closest('#formulas-drawer-sheets')) openFormulasDialog('sheets');
});

document.addEventListener('input', event => {
  if (event.target.id === 'formulas-drawer-search') renderFormulasDrawerList();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.classList.contains('formulas-drawer-open')) toggleFormulasDrawer(false);
});

// Сменили язык — меняются и подписи формул.
window.addEventListener('languagechange', () => {
  if (formulasDrawerReady) renderFormulasDrawerList();
});

// Была открыта в прошлый раз — открываем снова.
if (formulasDrawerState().open) toggleFormulasDrawer(true);

/* ── Закладки (Избранное) ─────────────────────────────────────────── */
function getFavorites() {
  try {
    const raw = localStorage.getItem('math-tasks:favorites');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function isFavorite(taskId) {
  return getFavorites().includes(Number(taskId));
}

function toggleFavorite(taskId) {
  const id = Number(taskId);
  let favs = getFavorites();
  if (favs.includes(id)) {
    favs = favs.filter(item => item !== id);
  } else {
    favs.push(id);
  }
  try {
    localStorage.setItem('math-tasks:favorites', JSON.stringify(favs));
  } catch {}

  document.querySelectorAll(`[data-fav-id="${id}"]`).forEach(btn => {
    const tr = window.MathTasks.t || (k => k);
    const active = favs.includes(id);
    btn.classList.toggle('active', active);
    // Значок-закладка в карточке: текст не трогаем, меняем подпись и состояние.
    const label = btn.querySelector('.visually-hidden');
    if (label) {
      label.textContent = tr(active ? 'favorite_active' : 'favorite');
      btn.title = label.textContent;
      btn.setAttribute('aria-pressed', String(active));
    } else {
      btn.textContent = active ? tr('fav_added') : tr('fav_add');
      btn.title = tr(active ? 'favorite_active' : 'favorite');
    }
  });

  const counter = document.querySelector('#fav-count-text');
  if (counter) {
    counter.textContent = favs.length ? (window.MathTasks.t || (k => k))('fav_counter', { count: favs.length }) : (window.MathTasks.t || (k => k))('fav_empty_short');
  }
}

/* ── Случайная задача ─────────────────────────────────────────────── */
async function openRandomTask() {
  /* Сначала число задач, потом одна строка по случайному смещению. Список
     целиком обрезался бы на тысяче, и часть задач не выпадала бы никогда. */
  const { count, error: countError } = await scopeToGrade(
    db.from('tasks').select('id', { count: 'exact', head: true }).eq('is_published', true));
  if (countError || !count) {
    const tr = window.MathTasks.t || (k => k);
    alert(selectedGrade ? tr('empty_tasks_grade', { grade: gradeLabel(selectedGrade) }) : tr('empty_tasks'));
    return;
  }
  const offset = Math.floor(Math.random() * count);
  const { data } = await scopeToGrade(db.from('tasks').select('id, title, title_lv, topic_id, grade').eq('is_published', true))
    .order('id').range(offset, offset);
  if (data && data[0]) navigate(taskPath(data[0]));
}

/* ── Подсветка ключевых слов в поиске ────────────────────────────── */
function highlightText(text, query) {
  if (!query || !text) return escapeHtml(text);
  const safeQuery = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!safeQuery) return escapeHtml(text);
  const escaped = escapeHtml(text);
  const regex = new RegExp(`(${safeQuery})`, 'gi');
  return escaped.replace(regex, '<mark class="search-highlight">$1</mark>');
}

/* ── Карточка задачи с раскрывающимся решением ────────────────────── */

function taskFigure(path, title, kind) {
  /* Раньше геометрическим задачам без чертежа подставлялся демонстрационный
     файл. Ученик видел рисунок, не имеющий отношения к условию, и это хуже,
     чем отсутствие рисунка: по нему можно решать и получить не тот ответ. */
  const url = imageUrl(path);
  if (!url) return '';
  // Без alt чертёж для незрячего читателя означает потерянное условие.
  const alt = (window.MathTasks.t || (k => k))('figure_alt').replace('{kind}', kind).replace('{title}', title);
  return `<img class="task-figure" src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" title="${escapeHtml((window.MathTasks.t || (k => k))('figure_zoom_title'))}" loading="lazy" />`;
}

/* Раскрываемая ступень: кнопка и панель идут парой, обработчик один на документ.
   Панель обязана иметь [hidden]{display:none} в стилях — авторское display
   в этом проекте уже дважды перебивало атрибут. */
function createRevealItem(kind, body, { hidden = false, icon = '' } = {}) {
  const tr = window.MathTasks.t || (k => k);
  const KEYS = {
    answer: ['reveal_answer', 'hide_answer'],
    hint: ['reveal_hint', 'hide_hint'],
    solution: ['reveal_solution', 'hide_solution']
  };
  const ICONS = {
    answer: '🔑',
    hint: '💡',
    solution: '📘'
  };
  const [showKey, hideKey] = KEYS[kind] || KEYS.solution;
  const showText = tr(`step_${kind}`);
  const hideText = tr(hideKey);
  // Подпись открытой панели — тем же словом, что на кнопке: «Подсказка», не «подсказку».
  const labelText = showText;
  const btnIcon = icon || ICONS[kind] || '';

  /* Закрытая подсказка видна сразу — с замком, неактивная: ученик знает,
     что она есть. Ответ и решение до открытия не показываем. */
  const locked = hidden && kind === 'hint';
  const button = `<button class="solution-toggle${kind === 'hint' ? ' solution-toggle-hint' : ''}${locked ? ' is-locked' : ''}" type="button" data-reveal="${kind}" data-kind="${kind}" aria-expanded="false"${hidden && !locked ? ' hidden' : ''}${locked ? ' disabled' : ''} data-icon="${btnIcon}" data-show-label="${escapeHtml(showText)}" data-hide-label="${escapeHtml(hideText)}"><span class="toggle-icon">${locked ? '🔒' : btnIcon}</span> <span class="toggle-text">${escapeHtml(showText)}</span></button>`;

  const panel = `<div class="reveal ${kind}" hidden><span class="reveal-label">${escapeHtml(labelText)}</span>${body}</div>`;

  return { button, panel };
}

function revealBlock(kind, label, body) {
  const item = createRevealItem(kind, body);
  return item.button + item.panel;
}

/* ── Интерактивная самопроверка для ученика (3.1) ─────────────────── */
const currentTasksMap = new Map();

function getSolvedTasks() {
  try {
    const raw = localStorage.getItem('math-tasks:solved');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function isTaskSolved(taskId) {
  return getSolvedTasks().includes(Number(taskId));
}

function setTaskSolved(taskId, solved) {
  try {
    const id = Number(taskId);
    let list = getSolvedTasks();
    if (solved) {
      if (!list.includes(id)) {
        list.push(id);
        recordActivity();
        const solvedTask = currentTasksMap.get(id);
        if (solvedTask?.topic_id) rememberPlace(solvedTask.topic_id, taskNumber(solvedTask));
      }
    } else {
      list = list.filter(item => item !== id);
    }
    localStorage.setItem('math-tasks:solved', JSON.stringify(list));
  } catch {}
  updateProgressCounter();
  if (currentView === 'home') refreshHomeProgress();
  if (solved) checkAchievements();
}

/* ── Значки (Н5) ────────────────────────────────────────────────────
   Полученные значки: math-tasks:achievements = { id: когда получен }
   (переезжает с профилем). Новый значок — всплывающее уведомление и
   отметка «Новое» на странице прогресса до первого её просмотра
   (math-tasks:achievements-seen, только это устройство). Самая первая
   проверка тихая: у старого ученика заработанное раньше не «звенит». */
const ACHIEVEMENTS_KEY = 'math-tasks:achievements';
const ACHIEVEMENTS_SEEN_KEY = 'math-tasks:achievements-seen';

function getDuelStats() {
  try { return JSON.parse(localStorage.getItem('math-tasks:duel-stats') || '{}') || {}; } catch { return {}; }
}
function getEarnedAchievements() {
  try {
    const raw = JSON.parse(localStorage.getItem(ACHIEVEMENTS_KEY));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  } catch {
    return null;
  }
}

function progressSummary() {
  return window.MathTasksLib.buildProgressSummary({
    solvedIds: getSolvedTasks(),
    topics: allTopics,
    topicTaskIds: topicTasksMap,
    wrongAttempts: getWrongAttemptCounts(),
    activity: getActivity(),
    controlWorks: getControlWorkStorage(),
    journal: getJournal(),
    duels: getDuelStats(),
    subjects
  });
}

// Записать заработанные значки; новые — вернуть (и показать, если toast).
function recordAchievements(summary, { toast = true } = {}) {
  const lib = window.MathTasksLib;
  if (!lib?.newlyEarned || !summary) return [];
  const known = getEarnedAchievements();
  const fresh = lib.newlyEarned(summary.achievements, known || {});
  if (!fresh.length) return [];
  // Первая запись — «давно полученные» (время 0): без уведомлений и без «Новое».
  const next = lib.markEarned(known || {}, fresh, known ? Date.now() : 0);
  try { localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(next)); } catch {}
  if (!known || !toast) return [];
  const tr = window.MathTasks.t || (k => k);
  fresh.forEach((id, i) => setTimeout(() => showToast(tr('ach_toast', { name: tr(`ach_${id}`) }), '🏅'), i * 2600));
  return fresh;
}

function checkAchievements() {
  try { recordAchievements(progressSummary()); } catch {}
}

/* Сколько задач решено в какой день: из этого — серия дней подряд и
   календарь на странице «Мой прогресс». Храним чуть больше года. */
const ACTIVITY_KEY = 'math-tasks:activity';

function getActivity() {
  try {
    const raw = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function recordActivity() {
  const lib = window.MathTasksLib;
  const key = lib?.localDateKey ? lib.localDateKey() : new Date().toISOString().slice(0, 10);
  const activity = getActivity();
  activity[key] = (Number(activity[key]) || 0) + 1;
  const keys = Object.keys(activity).sort();
  while (keys.length > 400) delete activity[keys.shift()];
  try {
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(activity));
  } catch {}
}

/* ── Журнал решений ───────────────────────────────────────────────
   Что решено, когда, с какого раза и сколько это заняло. Отсюда на
   странице «Мой прогресс» берутся точность с трендом, время, пометка
   «с подсказкой» в слабых местах и список последних решений. В
   'math-tasks:solved' лежат одни id — ни дат, ни исхода, ни времени,
   поэтому журнал ведём отдельно. Храним последние 300 записей. */
const JOURNAL_KEY = 'math-tasks:journal';
const JOURNAL_LIMIT = 300;
/* Больше получаса на задачу — это забытая вкладка, а не решение. */
const MAX_TASK_MS = 30 * 60 * 1000;

function getJournal() {
  try {
    const raw = JSON.parse(localStorage.getItem(JOURNAL_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

/* Секундомер на задачу: пускается с первого касания поля ответа и живёт
   до проверки. Пока ученик читает условия и листает страницу, время не
   идёт — иначе в «среднее на задачу» попадёт всё чтение подряд. */
const taskStartedAt = new Map();
const taskHintOpened = new Set();

function markTaskStarted(taskId) {
  const id = Number(taskId);
  if (id && !taskStartedAt.has(id)) taskStartedAt.set(id, Date.now());
}

function markTaskHintOpened(taskId) {
  const id = Number(taskId);
  if (id) taskHintOpened.add(id);
}

function takeTaskSpentMs(taskId) {
  const id = Number(taskId);
  const startedAt = taskStartedAt.get(id);
  taskStartedAt.delete(id);
  if (!startedAt) return 0;
  const spent = Date.now() - startedAt;
  return spent > 0 && spent <= MAX_TASK_MS ? spent : 0;
}

/* correct — решил сам, hint — верно, но подсказку или разбор открывал,
   wrong — ответ не сошёлся. */
function recordSolveEntry(taskId, correct) {
  const id = Number(taskId);
  if (!id) return;
  const entry = {
    id,
    at: Date.now(),
    outcome: correct ? (taskHintOpened.has(id) ? 'hint' : 'correct') : 'wrong',
    ms: takeTaskSpentMs(id)
  };
  try {
    const list = getJournal();
    list.push(entry);
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(list.slice(-JOURNAL_LIMIT)));
  } catch {}
  if (correct) taskHintOpened.delete(id);
}

/* Секундомер стартует с первого касания поля ответа — и в обычной
   карточке, и в компактном режиме «Примеры». */
document.addEventListener('focusin', event => {
  const input = event.target.closest?.('.self-check-input, .compact-drill-input, .frac-part');
  if (!input) return;
  markTaskStarted(input.dataset.drillId || input.closest('.self-check-form')?.dataset.checkId);
});

/* Где ученик остановился: тема и номер задачи. Пишется при открытии темы
   и задачи и при решении; по нему — «Продолжить» на главной и в меню. */
const LAST_PLACE_KEY = 'math-tasks:last-place';

function getLastPlace() {
  try {
    const raw = JSON.parse(localStorage.getItem(LAST_PLACE_KEY) || 'null');
    return raw && typeof raw === 'object' && raw.topicId ? raw : null;
  } catch {
    return null;
  }
}

function rememberPlace(topicId, number = null) {
  if (!topicId) return;
  const prev = getLastPlace();
  const kept = prev && prev.topicId === topicId ? prev.number : null;
  try {
    localStorage.setItem(LAST_PLACE_KEY, JSON.stringify({ topicId, number: number ?? kept, at: Date.now() }));
  } catch {}
}

/* «Ваш класс» внизу меню: текущий класс и список для смены. Список —
   прозрачный select поверх карточки: открывается системным меню и
   работает с клавиатуры. У 9 класса и уровней старшей школы — «Экзамен»,
   у 3 и 6 — «Диагностика»: для них на сайте есть итоговые работы. */
function renderSidebarGrade() {
  const select = document.querySelector('#sidebar-grade-select');
  if (!select) return;
  const tr = window.MathTasks.t || (k => k);
  fillGradeSelect(select, tr('all_grades'));
  select.value = selectedGrade ? String(selectedGrade) : '';
  const isExam = selectedGrade === 9 || ['visparigais', 'matematika-1', 'matematika-2'].includes(selectedGrade);
  const isDiag = selectedGrade === 3 || selectedGrade === 6;
  const note = isExam ? tr('stage_exam_badge') : isDiag ? tr('track_diag_short') : '';
  /* Пометка — в верхней мелкой строке: «Augstākais līmenis · Экзамен»
     одной строкой в узкое меню не помещается. */
  const label = document.querySelector('#sidebar-grade-label');
  if (label) label.textContent = [tr('sidebar_grade_label'), note].filter(Boolean).join(' · ');
  const value = document.querySelector('#sidebar-grade-value');
  if (value) value.textContent = selectedGrade ? gradeLabel(selectedGrade) : tr('all_grades');
  const short = document.querySelector('#sidebar-grade-short');
  if (short) short.textContent = gradeShortLabel();
}

/* Класс меняется из двух мест: плашка в топбаре и карточка внизу меню.
   Обработчик один — селекты различаются только местом на экране, а
   applyGrade перерисовывает оба, так что они не разъезжаются. */
async function onGradeSelectChange(event) {
  const raw = event.target.value || null;
  const parsed = parseGradeValue(raw);
  const target = parsed ? gradeHref(parsed) : '/';
  if (currentView !== 'home') {
    navigate(target);
    return;
  }
  // На главной остаёмся на месте и перестраиваем её, без ухода в список.
  if (location.pathname !== langPath(target)) {
    history.pushState(null, '', langPath(target));
    lastRoute = location.pathname + location.search;
  }
  applyGrade(raw);
  const label = gradeLabel(selectedGrade);
  setMeta(
    selectedGrade ? metaText('meta_grade_title', { grade: label }) : '',
    selectedGrade ? metaText('meta_grade_desc', { grade: label }) : metaText('meta_home_desc')
  );
  await loadHome();
}

document.querySelector('#sidebar-grade-select')?.addEventListener('change', onGradeSelectChange);
document.querySelector('#topbar-grade-select')?.addEventListener('change', onGradeSelectChange);

function progressCounterText() {
  const tr = window.MathTasks.t || (k => k);
  const count = getSolvedTasks().length;
  return count ? tr('progress_counter', { count }) : tr('progress_counter_empty');
}

function updateProgressCounter() {
  const counter = document.querySelector('#progress-count-text');
  if (counter) counter.textContent = progressCounterText();
}

/* Сколько раз ученик ошибся в задаче. Счётчик, а не факт: раньше
   хранился список id, и он читался как «по одной ошибке». */
const WRONG_ATTEMPTS_KEY = 'math-tasks:wrong-attempts';
/* Одна честная попытка — и открыто всё: подсказка, ответ и решение.
   Второй ошибки ждать не нужно: ученик, который не решил, должен
   сразу увидеть, как это делается. */
const ATTEMPTS_TO_REVEAL = 1;

function getWrongAttemptCounts() {
  try {
    const raw = JSON.parse(localStorage.getItem(WRONG_ATTEMPTS_KEY) || '{}');
    if (Array.isArray(raw)) return Object.fromEntries(raw.map(id => [Number(id), 1]));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function getTaskWrongAttempts(taskId) {
  return Number(getWrongAttemptCounts()[Number(taskId)]) || 0;
}

function addTaskWrongAttempt(taskId) {
  const counts = getWrongAttemptCounts();
  const id = Number(taskId);
  counts[id] = (Number(counts[id]) || 0) + 1;
  try {
    localStorage.setItem(WRONG_ATTEMPTS_KEY, JSON.stringify(counts));
  } catch {}
  return counts[id];
}

const normalizeMathAnswer = window.MathTasks?.normalizeMathAnswer || (val => String(val || '').trim());
const compareAnswers = window.MathTasks?.compareAnswers || ((u, c) => u === c);
const isAnswerAutoCheckable = window.MathTasks?.isAnswerAutoCheckable || (answer => Boolean(answer));
/* Варианты для проверки (answer_check, миграция 024): ответ со словами
   («120 книг») сверяется с ними («120»). До миграции поля нет — сверка по ответу. */
const taskAutoCheckable = (answer, variants) => (window.MathTasksLib?.isTaskAutoCheckable
  ? window.MathTasksLib.isTaskAutoCheckable(answer, variants)
  : isAnswerAutoCheckable(answer));
const checkTaskAnswer = (userAns, answer, variants) => (window.MathTasksLib?.checkTaskAnswer
  ? window.MathTasksLib.checkTaskAnswer(userAns, answer, variants)
  : compareAnswers(userAns, answer));

/* Что уже открыто в карточке задачи. Три случая:
   - ответ сверяется (сам или по вариантам) — поле ответа; подсказка,
     ответ и решение — после первой ошибки;
   - ответ есть, но не сверить («Доказано», «Да, подобны» без вариантов) —
     самопроверка: подсказка сразу, ответ по кнопке «Сверить с ответом»,
     решение — после «Не сошлось» или «Сошлось»;
   - ответа нет вовсе — открыто всё.
   В решённой задаче открыто всё. */
function taskRevealState(task) {
  const answer = loc(task, 'answer_latex');
  const checkable = Boolean(answer) && taskAutoCheckable(answer, loc(task, 'answer_check'));
  const selfAssess = Boolean(answer) && !checkable;
  const attempts = getTaskWrongAttempts(task.id);
  const open = !answer || isTaskSolved(task.id);
  const revealed = open || attempts >= ATTEMPTS_TO_REVEAL;
  return {
    checkable,
    selfAssess,
    attempts,
    hint: revealed || selfAssess,
    answer: revealed,
    solution: revealed
  };
}

// Бейдж «Решено» в шапке карточки — один раз.
function markCardSolved(card) {
  if (!card || card.querySelector('.task-solved-badge')) return;
  const meta = card.querySelector('.task-meta');
  if (!meta) return;
  const badge = document.createElement('span');
  badge.className = 'task-solved-badge';
  badge.textContent = (window.MathTasks.t || (k => k))('solved_badge');
  // Перед значками справа, а не за ними.
  meta.insertBefore(badge, meta.querySelector('.task-actions'));
  if (document.querySelector('#nb-set-strip')) renderSetStrip();
}

/* «Начала», страница задачи: условие с ответом — на доске слева, подсказка,
   ответ и решение — в колонке «Помощь» справа, каждая панель под своей
   кнопкой. Части переносятся внутрь той же article, поэтому обработчики,
   которые ищут closest('.task'), работают как раньше. */
function nbSplitTaskCard(card) {
  if (!card || card.querySelector(':scope > .nb-board')) return;
  const tr = window.MathTasks.t || (k => k);
  const bar = card.querySelector(':scope > .task-actions-bar');
  const wrap = card.querySelector(':scope > .task-reveals-wrap');
  const board = document.createElement('div');
  board.className = 'nb-board';
  [...card.children].forEach(child => { if (child !== bar && child !== wrap) board.append(child); });
  card.append(board);
  if (!bar && !wrap) return;
  const help = document.createElement('aside');
  help.className = 'nb-help';
  help.setAttribute('aria-label', tr('nb_help'));
  help.innerHTML = `<h2 class="nb-help-title">${escapeHtml(tr('nb_help'))}</h2>`;
  [...(bar?.children || [])].forEach(toggle => {
    help.append(toggle);
    const panel = wrap?.querySelector(`:scope > .reveal.${toggle.dataset.reveal}`);
    if (panel) help.append(panel);
  });
  [...(wrap?.children || [])].forEach(rest => help.append(rest));
  bar?.remove();
  wrap?.remove();
  card.append(help);
}

/* «Начала», страница задачи: над доской — тема задачи и прогресс по ней. */
function nbTopicBar(topic) {
  const tr = window.MathTasks.t || (k => k);
  const prog = getTopicProgress(topic.id);
  const total = prog.total || taskCount(topic.id);
  const progress = total ? tr('topic_progress', { solved: prog.solved, total, percent: prog.percent }) : '';
  return `<div class="nb-tbar">
    <span class="nb-eyebrow">${escapeHtml(tr('nb_topic'))}</span>
    <a class="nb-tbar-title" href="/topic/${encodeURIComponent(topic.slug)}">${escapeHtml(topicTitleOf(topic))}</a>
    ${progress ? `<span class="nb-tbar-progress">${escapeHtml(progress)}</span>` : ''}
  </div>`;
}

/* «Начала», список темы: первая нерешённая задача — «текущая», она на доске. */
/* Остальные задачи на странице темы свёрнуты в строки (CSS); у нерешённых
   кнопка «Решать» ставит задачу на доску прямо здесь. Решённая остаётся на
   доске с «Отлично!» и кнопкой «Следующая задача» — та ставит на доску
   следующую нерешённую (after — только что решённая). */
function nbMarkCurrentTask(container, after) {
  if (!container) return;
  const cards = [...container.querySelectorAll(':scope > article.task')];
  if (!cards.length) return;
  const unsolved = card => !card.querySelector('.task-solved-badge');
  let current = cards.find(card => card.classList.contains('nb-current') && unsolved(card));
  if (!current) {
    const start = after ? cards.indexOf(after) + 1 : 0;
    current = cards.slice(start).find(unsolved) || cards.find(unsolved);
  }
  const label = (window.MathTasks.t || (k => k))('nb_solve');
  const nextLabel = (window.MathTasks.t || (k => k))('nb_next_task');
  cards.forEach(card => {
    card.classList.toggle('nb-current', card === current);
    if (!card.querySelector(':scope > .nb-solve-btn')) {
      card.insertAdjacentHTML('beforeend', `<button type="button" class="nb-solve-btn" data-nb-solve>${escapeHtml(label)} →</button>`
        + `<button type="button" class="nb-next-btn" data-nb-next>${escapeHtml(nextLabel)} →</button>`);
    }
  });
}

document.addEventListener('click', event => {
  const next = event.target.closest?.('[data-nb-next]');
  if (next) {
    const card = next.closest('article.task');
    const container = card?.parentElement;
    if (!card || !container) return;
    card.classList.remove('nb-current');
    nbMarkCurrentTask(container, card);
    const current = container.querySelector(':scope > article.task.nb-current');
    current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    current?.querySelector('input.self-check-input:not([disabled])')?.focus({ preventScroll: true });
    return;
  }
  const button = event.target.closest?.('[data-nb-solve]');
  if (!button) return;
  const card = button.closest('article.task');
  const container = card?.parentElement;
  if (!card || !container) return;
  container.querySelectorAll(':scope > article.task.nb-current').forEach(other => other.classList.remove('nb-current'));
  card.classList.add('nb-current');
  card.scrollIntoView({ block: 'start', behavior: 'smooth' });
  card.querySelector('input.self-check-input:not([disabled])')?.focus({ preventScroll: true });
});

/* Строка под полем ответа: что и когда откроется. Пустая — всё открыто. */
function revealLockText(task, attempts) {
  const tr = window.MathTasks.t || (k => k);
  if (attempts >= ATTEMPTS_TO_REVEAL) return '';
  return tr(loc(task, 'hint_latex') ? 'reveal_lock_first' : 'reveal_lock_first_nohint');
}

function unlockTaskReveals(card, kinds) {
  for (const kind of kinds) {
    const button = card.querySelector(`.solution-toggle[data-kind="${kind}"]`);
    if (!button || !(button.hidden || button.disabled)) continue;
    button.hidden = false;
    if (button.disabled) {
      button.disabled = false;
      button.classList.remove('is-locked');
      button.querySelector('.toggle-icon').textContent = button.dataset.icon || '';
      button.querySelector('.toggle-text').textContent = button.dataset.showLabel;
    }
    button.classList.remove('hint-unlocked-pulse');
    void button.offsetWidth;
    button.classList.add('hint-unlocked-pulse');
  }
}

function updateRevealLock(card, text) {
  const note = card.querySelector('.self-check-lock');
  if (!note) return;
  note.textContent = text;
  note.hidden = !text;
}

/* Когда показывать «Ответ всё же совпал». Засчитать задачу самому можно
   только тогда, когда есть с чем сверить: открыта панель ответа или
   решения. Сразу после ошибки кнопка была бы приглашением нажать её
   вслепую — верного ответа ученик ещё не видел. Закрыл панель — кнопка
   ушла. В журнале такая задача и так идёт «с подсказкой»: это помечает
   само открытие панели. */
function syncAcceptVisibility(card) {
  const box = card?.querySelector('.self-check-override');
  if (!box) return;
  const taskId = card.dataset.taskId;
  const panelOpen = ['answer', 'solution'].some(kind => {
    const panel = card.querySelector(`.reveal.${kind}`);
    return panel && !panel.hidden;
  });
  box.hidden = !(panelOpen && !isTaskSolved(taskId) && getTaskWrongAttempts(taskId) > 0);
}
const insertIntoInput = window.MathTasks?.insertIntoInput || ((input, text) => { if (input) input.value += text; });

/* Слаг — всегда из латышского названия, на обоих языках страницы (как и
   адреса тем). Маршрут разбирает только номер. */
function taskPath(task) {
  const title = task.title_lv || task.title;
  const slug = (window.MathTasks?.makeSlug && title) ? window.MathTasks.makeSlug(title) : String(task.id);
  return `/task/${task.id}-${slug}`;
}

/* Ссылка «поделиться» — всегда латышский адрес без префикса: так её
   просил владелец сайта. Получатель всё равно увидит свой язык — его
   выбор, иначе латышский (initLang в i18n.js). */
function shareTaskUrl(task, taskId) {
  if (!task) return `${location.origin}/task/${taskId}`;
  const title = task.title_lv || task.title;
  const slug = (window.MathTasks?.makeSlug && title) ? window.MathTasks.makeSlug(title) : String(task.id);
  return `${location.origin}/task/${task.id}-${slug}`;
}

async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  ta.style.top = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {}
  ta.remove();
  return ok;
}

function showToast(msg, icon = '✓') {
  let toast = document.querySelector('#toast-notice');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast-notice';
    toast.className = 'toast-notice';
    document.body.appendChild(toast);
  }
  toast.removeAttribute('hidden');
  // data-icon — для значка-SVG в «Учебнике»: сам символ там скрыт (смайлики вырезает nachala-clean.js).
  const kind = icon === '✓' ? 'ok' : icon === '🏅' ? 'award' : 'warn';
  toast.innerHTML = `<span class="toast-icon" data-icon="${kind}" aria-hidden="true">${icon}</span><span class="toast-msg">${escapeHtml(msg)}</span>`;
  toast.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2400);
}

function difficultyBadge(diff) {
  if (!diff) return '';
  const tr = window.MathTasks.t || (k => k);
  const d = String(diff).trim().toLowerCase();
  let cls = 'medium';
  let dot = '●';
  let label = diff;
  if (d.includes('лёгк') || d.includes('легк') || d.includes('баз') || d.includes('easy') || d.includes('pamat')) {
    cls = 'easy';
    label = tr('diff_easy');
  } else if (d.includes('сложн') || d.includes('hard') || d.includes('проф') || d.includes('augst') || d.includes('padziļ')) {
    cls = 'hard';
    label = tr('diff_hard');
  } else if (d.includes('олимп') || d.includes('olimp')) {
    cls = 'hard olympiad';
    label = tr('diff_olympiad');
  } else {
    label = tr('diff_medium');
  }
  return `<span class="task-diff ${cls}" title="${escapeHtml(label)}"><span class="diff-dot" aria-hidden="true">${dot}</span>${escapeHtml(label)}</span>`;
}

/* Номер задачи — её место внутри своей темы, как в школьном задачнике:
   «задача 7» означает одно и то же на странице темы, в поиске и в закладках.
   Если позиция почему-то не задана, показываем порядок в списке. */
function taskNumber(task, index) {
  const pos = Number(task.position);
  return Number.isFinite(pos) && pos > 0 ? pos : index + 1;
}

/* Название задачи для ссылок и подписей. Заглушку «Задача №N» не
   показываем: номер в ней давно разошёлся с местом в теме, и рядом с
   заголовком «Задача №152» ссылка «Задача №124» путала. Вместо неё —
   тот же номер по порядку, что и в заголовке страницы. */
function taskTitleText(task, index = 0) {
  const title = String(loc(task, 'title') || '').trim();
  if (title && !window.MathTasksLib?.isGenericTaskTitle?.(title)) return title;
  const tr = window.MathTasks.t || (k => k);
  return `${tr('task_prefix') || 'Задача'} №${taskNumber(task, index)}`;
}

/* ── Сообщить об ошибке ───────────────────────────────────────────────
   Задачи во многом составлены нейросетью, и ошибки в них раньше всех
   находят ученики. Сообщение ложится в task_reports (миграция 023), читает
   его только администратор. Окно создаётся один раз — по первому нажатию,
   поэтому разметку страниц трогать не нужно. */
const REPORT_KINDS = ['condition', 'answer', 'solution', 'figure', 'translation', 'other'];
let reportDialog = null;

function openReportDialog(taskId) {
  const tr = window.MathTasks.t || (k => k);
  if (!reportDialog) {
    reportDialog = document.createElement('dialog');
    reportDialog.className = 'report-dialog';
    document.body.appendChild(reportDialog);
    reportDialog.addEventListener('submit', submitReport);
    // Клик по затемнению вокруг окна и «Отмена» закрывают его.
    reportDialog.addEventListener('click', event => {
      if (event.target === reportDialog || event.target.closest('[data-report-close]')) reportDialog.close();
    });
  }
  reportDialog.dataset.taskId = String(taskId);
  reportDialog.innerHTML = `<form class="report-form" method="dialog">
    <h3>${escapeHtml(tr('report_title'))}</h3>
    <p class="report-lead">${escapeHtml(tr('report_lead'))}</p>
    <fieldset class="report-kinds">
      <legend>${escapeHtml(tr('report_kind_label'))}</legend>
      ${REPORT_KINDS.map((kind, i) => `<label><input type="radio" name="kind" value="${kind}"${i === 0 ? ' checked' : ''} /> ${escapeHtml(tr('report_kind_' + kind))}</label>`).join('')}
    </fieldset>
    <label class="report-message">${escapeHtml(tr('report_message_label'))}
      <textarea name="message" rows="4" maxlength="1000" placeholder="${escapeHtml(tr('report_message_placeholder'))}"></textarea>
    </label>
    <p class="report-status" hidden></p>
    <div class="report-actions">
      <button type="submit" class="primary-button">${escapeHtml(tr('report_send'))}</button>
      <button type="button" class="text-button" data-report-close>${escapeHtml(tr('report_cancel'))}</button>
    </div>
  </form>`;
  reportDialog.showModal();
}

// «[в поле ответа: 12; 5 · неверных попыток: 2]» — для администратора, по-русски.
function reportAnswerNote(taskId) {
  const card = document.querySelector(`.task[data-task-id="${taskId}"]`);
  const values = [...(card?.querySelectorAll('.self-check-form input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not(.frac-part)') || [])]
    .map(input => input.value.trim().slice(0, 100))
    .filter(Boolean);
  const wrong = getTaskWrongAttempts(taskId);
  const parts = [];
  if (values.length) parts.push(`в поле ответа: ${values.join('; ')}`);
  if (wrong) parts.push(`неверных попыток: ${wrong}`);
  return parts.length ? `[${parts.join(' · ')}]` : '';
}

async function submitReport(event) {
  event.preventDefault();
  const tr = window.MathTasks.t || (k => k);
  const form = event.target;
  const status = form.querySelector('.report-status');
  const button = form.querySelector('[type="submit"]');
  const data = new FormData(form);
  const kind = String(data.get('kind') || 'other');
  const message = String(data.get('message') || '').trim();
  // «Другое» без слов ничего не сообщает — просим хотя бы пару слов.
  if (kind === 'other' && !message) {
    status.hidden = false;
    status.textContent = tr('report_need_text');
    return;
  }
  button.disabled = true;
  /* К сообщению — что ученик набрал в поле ответа и сколько раз ошибся:
     жалоба «ответ не принимается» без самого ответа не проверяется. Всё
     вместе укладываем в 1000 знаков — таков предел колонки. */
  const taskId = Number(reportDialog.dataset.taskId);
  const note = reportAnswerNote(taskId);
  const room = 1000 - (note ? note.length + 1 : 0);
  const fullMessage = [message.slice(0, Math.max(0, room)), note].filter(Boolean).join('\n');
  /* Без .select(): посетитель читать task_reports не может, и запрос
     с возвратом строки упал бы на правах, хотя запись прошла. */
  const { error } = await db.from('task_reports').insert({
    task_id: taskId,
    kind,
    message: fullMessage,
    lang: getLang() === 'lv' ? 'lv' : 'ru'
  });
  if (error) {
    console.warn('Сообщение об ошибке не отправлено:', error.message);
    status.hidden = false;
    status.textContent = tr('report_failed');
    button.disabled = false;
    return;
  }
  reportDialog.close();
  showToast(tr('report_thanks'));
}

/* Клавиатура формул строится при первом фокусе на поле ответа, а не в
   каждой карточке заранее: на странице темы это было 341 кнопка, почти все
   — у задач, которые ученик в этот раз и не открывал. */
const QUICK_MATH_KEYS = [['√(', '√x', '√x'], ['²', 'x²', 'x²'], ['^', 'xⁿ', 'xⁿ'], ['/', '/', '/'], ['π', 'π', 'π'], ['±', '±', '±'],
  ['|', '|x|', '|x|'], ['(', '( )', '( )'], ['x', 'x', 'x'], ['·', '·', '·'], ['≤', '≤', '≤'], ['≥', '≥', '≥'], ['∞', '∞', '∞']];

function ensureQuickMathBar(bar) {
  if (!bar || bar.childElementCount) return;
  const tr = window.MathTasks.t || (k => k);
  bar.innerHTML = `<span class="quick-math-bar-label" title="Quick Math">${escapeHtml(tr('quick_math_label'))}</span>`
    + QUICK_MATH_KEYS.map(([insert, title, label]) => `<button type="button" class="quick-math-btn" data-insert="${escapeHtml(insert)}" title="${escapeHtml(title)}">${escapeHtml(label)}</button>`).join('');
}

document.addEventListener('focusin', event => {
  const input = event.target.closest?.('.self-check-input');
  if (!input || input.disabled) return;
  const bar = input.closest('.task-self-check')?.querySelector('.quick-math-bar');
  if (!bar) return;
  ensureQuickMathBar(bar);
  bar.hidden = false;
});

/* Кнопки администратора на карточке: «Изменить» (редактор админки в новой
   вкладке) и «Снять с сайта». Разметку создаём только после того, как роль
   подтверждена базой (refreshSession), — скрытой в странице её нет. Это лишь
   удобство: менять задачи база разрешает только админу (политика RLS). */
const adminIcon = paths => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
function adminToolsHtml(taskId) {
  if (!isCurrentUserAdmin) return '';
  const id = Number(taskId);
  if (!Number.isInteger(id) || id <= 0) return '';
  const tr = window.MathTasks.t || (k => k);
  const editLabel = tr('admin_task_edit');
  const unpublishLabel = tr('admin_task_unpublish');
  return `<span class="task-admin-tools" data-admin-tools>`
    + `<a class="task-action-btn task-icon-btn task-admin-btn" href="/admin.html#task-${id}" target="_blank" rel="noopener" title="${escapeHtml(editLabel)} · #${id}">${adminIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>')}<span class="visually-hidden">${escapeHtml(editLabel)}</span></a>`
    + `<button class="task-action-btn task-icon-btn task-admin-btn" type="button" data-admin-unpublish="${id}" title="${escapeHtml(unpublishLabel)}">${adminIcon('<path d="M3 3l18 18"/><path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.6 3.5"/><path d="M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.5 9.5 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>')}<span class="visually-hidden">${escapeHtml(unpublishLabel)}</span></button>`
    + `</span>`;
}

/* Роль выясняется после первой отрисовки, а выход — без перерисовки списка:
   кнопки на уже показанных карточках добавляем и убираем на месте, чтобы не
   стереть то, что ученик вписал в поля. Карточки с data-no-admin-tools
   (задача дня) пропускаем. */
function syncAdminTools(root = document) {
  root.querySelectorAll('article.task[data-task-id]:not([data-no-admin-tools]) .task-actions').forEach(actions => {
    const existing = actions.querySelector('[data-admin-tools]');
    if (!isCurrentUserAdmin) { existing?.remove(); return; }
    if (!existing) actions.insertAdjacentHTML('beforeend', adminToolsHtml(actions.closest('article.task').dataset.taskId));
  });
}

/* Номер в теме — только у опубликованных задач, подряд 1..N. После снятия
   закрываем пропуск: тему читаем из базы целиком (на странице может быть
   одна подтема), пересчёт — lib.planTaskNumbers, как в админке. */
async function closeTopicNumberGap(topicId) {
  if (!topicId) return true; // задача без темы — номера у неё нет, пересчитывать нечего
  const planFn = window.MathTasksLib?.planTaskNumbers;
  if (!db || !planFn) return false;
  const { data, error } = await db.from('tasks').select('id,position,subtopic_id,created_at')
    .eq('topic_id', topicId).eq('is_published', true).order('id').limit(2000);
  if (error || !Array.isArray(data)) return false;
  let ok = true;
  const moved = new Map();
  // По 8 запросов разом: снятие из начала большой темы иначе шло бы минуту.
  const changes = planFn(data, allSubtopics).filter(item => item.changed);
  for (let i = 0; i < changes.length; i += 8) {
    const results = await Promise.all(changes.slice(i, i + 8).map(item =>
      db.from('tasks').update({ position: item.newPosition }).eq('id', item.id).select('id')
        .then(({ data: rows, error: writeError }) => ({ item, ok: !writeError && Array.isArray(rows) && rows.length === 1 }))
        .catch(() => ({ item, ok: false }))));
    for (const { item, ok: written } of results) {
      if (written) moved.set(Number(item.id), item.newPosition);
      else ok = false;
    }
  }
  // Номера на экране — из тех же объектов задач, что и списки.
  for (const task of [...currentTopicTasks, ...(shuffledTopicTasks || []), ...currentTasksMap.values()]) {
    if (moved.has(Number(task.id))) task.position = moved.get(Number(task.id));
  }
  return ok;
}

// Одно снятие за раз: перерисовка после первого оторвала бы карточку второго.
let adminUnpublishBusy = false;
async function unpublishTaskFromSite(taskId, button) {
  const tr = window.MathTasks.t || (k => k);
  if (!db || !isCurrentUserAdmin || adminUnpublishBusy) return;
  if (!window.confirm(tr('admin_task_unpublish_confirm', { id: taskId }))) return;
  adminUnpublishBusy = true;
  button.disabled = true;
  try {
    /* .select('id'): если сессия истекла или прав нет, RLS не даёт ошибки, а
       просто ничего не меняет — проверяем, что изменилась ровно одна строка. */
    const { data, error, status } = await db.from('tasks').update({ is_published: false, position: 0 }).eq('id', taskId).select('id');
    const deniedError = error && (['42501', 'PGRST301', 'PGRST302'].includes(error.code) || [401, 403].includes(status));
    if (error && !deniedError) {
      // Сбой сети или базы — права тут ни при чём, кнопки не убираем.
      button.disabled = false;
      showToast(tr('admin_task_error'), '!');
      return;
    }
    if (deniedError || !Array.isArray(data) || data.length !== 1) {
      button.disabled = false;
      showToast(tr('admin_task_failed'), '!');
      await refreshSession();
      return;
    }
    const task = currentTasksMap.get(taskId);
    const numbersOk = await closeTopicNumberGap(task?.topic_id);
    const drop = list => (Array.isArray(list) ? list.filter(item => Number(item.id) !== taskId) : list);
    currentTopicTasks = drop(currentTopicTasks);
    shuffledTopicTasks = drop(shuffledTopicTasks);
    publishedTaskRows = drop(publishedTaskRows);
    if (task?.topic_id && topicTasksMap.has(task.topic_id)) {
      topicTasksMap.set(task.topic_id, topicTasksMap.get(task.topic_id).filter(id => Number(id) !== taskId));
    }
    if (task?.topic_id && taskCounts.has(task.topic_id)) taskCounts.set(task.topic_id, Math.max(0, taskCounts.get(task.topic_id) - 1));
    if (task?.subtopic_id && subtopicCounts.has(task.subtopic_id)) subtopicCounts.set(task.subtopic_id, Math.max(0, subtopicCounts.get(task.subtopic_id) - 1));
    renderSidebar();
    /* Перерисовываем то, что на экране, — как при смене языка: тему на месте
       (сортировка и фильтр сохраняются), страницу задачи — без карточки,
       остальные списки (поиск, тег, закладки, сет дня) — маршрутом заново. */
    const onTopicPage = currentView === 'list' && currentActiveTopic && /^\/(topic|subtopic)\//.test(appPath());
    const restoreScroll = rememberScrollAnchor();
    if (onTopicPage) {
      if (!currentSubtopic) renderTopicHeaderMeta(currentActiveTopic, currentTopicTasks);
      keepVisiblePageOnce = true;
      renderCurrentTopicTasks();
      keepVisiblePageOnce = false;
    } else if (currentView === 'list' && !/^\/task\//.test(appPath())) {
      await route({ force: true });
    } else {
      button.closest('article.task')?.remove();
    }
    restoreScroll();
    showToast(tr(numbersOk ? 'admin_task_unpublished' : 'admin_task_renumber_failed', { id: taskId }), numbersOk ? '✓' : '!');
  } finally {
    adminUnpublishBusy = false;
  }
}

/* inlineFigure: false — чертёж в карточку не вставляется и не грузится;
   так в задаче дня, где он открывается только по кнопке.
   adminTools: false — без кнопок администратора (задача дня). */
function taskCard(task, { showTopicLink, showGrade, linkTitle, highlightQuery, number, inlineFigure = true, adminTools = true } = {}) {
  const tr = window.MathTasks.t || (k => k);
  currentTasksMap.set(task.id, task);
  const subject = subjectOf(task);
  const grade = showGrade ? (task.grade ?? task.topics?.grade) : null;
  const topicLink = showTopicLink && task.topics?.slug
    ? `<a class="task-topic" href="/topic/${encodeURIComponent(task.topics.slug)}">${escapeHtml(topicTitleOf(task.topics))}</a>`
    : '';
  const isFav = isFavorite(task.id);
  /* Действия — значками, как в образце: ссылка, закладка, ошибка в задаче.
     Подпись — в title и в скрытом тексте для экранного диктора. */
  const iconBtn = (attrs, label, paths, extra = '') => `<button class="task-action-btn task-icon-btn${extra}" type="button" ${attrs} title="${escapeHtml(label)}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg><span class="visually-hidden">${escapeHtml(label)}</span></button>`;
  const shareBtn = iconBtn(`data-copy-link="${task.id}"`, tr('copy_link'),
    '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>');
  const favBtn = iconBtn(`data-fav-id="${task.id}" aria-pressed="${isFav}"`, tr(isFav ? 'favorite_active' : 'favorite'),
    '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>', isFav ? ' active' : '');
  const reportBtn = iconBtn(`data-report-task="${task.id}"`, tr('report_title'),
    '<circle cx="12" cy="12" r="9.5"/><path d="M12 16.5v-5"/><path d="M12 8h.01"/>', ' report-btn');
  const solved = isTaskSolved(task.id);
  const solvedBadge = solved ? `<span class="task-solved-badge">${escapeHtml(tr('solved_badge'))}</span>` : '';

  /* Шапка карточки по образцу: номер, подтема с кодом, сложность, справа
     значки. Раздел и ссылку на тему показываем только вне темы; класс —
     если он не совпадает с классом открытой темы. */
  const numBadge = number
    ? (linkTitle ? `<a class="task-number" href="${taskPath(task)}">${number}</a>` : `<span class="task-number">${number}</span>`)
    : '';
  const sub = task.subtopic_id ? allSubtopics.find(item => item.id === task.subtopic_id) : null;
  const subCode = sub ? subtopicCode(sub, allTopics.find(item => item.id === sub.topic_id)) : '';
  const where = sub && !topicLink
    ? `<span class="task-where">${subCode ? `<b>${escapeHtml(subCode)}</b> ` : ''}${escapeHtml(loc(sub, 'title'))}</span>`
    : '';
  const gradeShown = grade && !(currentActiveTopic && String(currentActiveTopic.grade) === String(grade));
  const meta = [
    numBadge,
    showTopicLink ? `<span class="tag ${tagClass(subject)}">${escapeHtml(loc(subject, 'title') || tr('subject_fallback'))}</span>` : '',
    gradeShown ? `<span class="grade-badge">${gradeLabel(grade)}</span>` : '',
    where,
    topicLink,
    difficultyBadge(task.difficulty),
    solvedBadge,
    `<div class="task-actions">${shareBtn}${favBtn}${reportBtn}${adminTools ? adminToolsHtml(task.id) : ''}</div>`
  ].filter(Boolean).join('');
  const unit = answerUnit(task);
  /* Заготовка ответа: «AC =» перед полем и единица после него. Ученику
     остаётся вписать значение, а не переписывать ответ целиком. */
  const answerLabel = answerLabelOf(task);
  const answerParts = answerFieldsOf(task);

  const reveal = taskRevealState(task);
  const selfCheck = reveal.checkable ? `
    <div class="task-self-check" data-self-check="${task.id}">
      <ul class="self-check-tips"${solved ? ' hidden' : ''}>
        <li class="self-check-tip tip-keyboard">${escapeHtml(tr('self_check_tip_keyboard'))}</li>
        ${answerParts.length > 1 && answerParts.every(field => !field.label)
          ? `<li class="self-check-tip tip-order">${escapeHtml(tr(answerParts.some(field => field.ordered) ? 'answer_fields_order' : 'answer_fields_ask_order'))}</li>`
          : `<li class="self-check-tip tip-full">${escapeHtml(tr('self_check_tip_full'))}</li>`}
      </ul>
      <div class="quick-math-bar" hidden aria-label="Quick Math Bar"></div>
      <form class="self-check-form${answerParts.length ? ' has-fields' : ''}" data-check-id="${task.id}">
        ${answerParts.length
          ? answerParts.map((field, i) => `
            <span class="answer-field">
              <span class="answer-label math" data-answer-label="${task.id}:${i}"></span>
              <input type="text" class="self-check-input" data-field-index="${i}"${solved ? '' : fracAttr(field.value)} placeholder="${escapeHtml(tr('self_check_placeholder'))}" aria-label="${escapeHtml(stripLatex(field.label))} ${escapeHtml(tr('self_check_placeholder'))}" autocomplete="off" ${solved ? 'disabled' : ''} />
              ${field.unit ? `<span class="answer-unit">${escapeHtml(field.unit)}</span>` : ''}
            </span>`).join('')
          : `
        ${answerLabel ? `<span class="answer-label math" data-answer-label="${task.id}:0"></span>` : ''}
        <input type="text" class="self-check-input"${solved ? '' : fracAttr(answerValueOf(task, 0))} placeholder="${escapeHtml(tr('self_check_placeholder'))}" aria-label="${escapeHtml(tr('self_check_placeholder'))}" autocomplete="off" ${solved ? `disabled value="${escapeHtml(tr('solved_badge'))}"` : ''} />
        ${unit ? `<span class="answer-unit">${escapeHtml(unit)}</span>` : ''}`}
        <button type="submit" class="self-check-btn" ${solved ? 'hidden' : ''}>${escapeHtml(tr('self_check_btn'))}</button>
      </form>
      <div class="self-check-result${solved ? ' success' : ''}" ${solved ? '' : 'hidden'}>
        ${solved ? `${escapeHtml(tr('self_check_success'))} <button type="button" class="self-check-reset" data-reset-id="${task.id}">${escapeHtml(tr('self_check_reset'))}</button>` : ''}
      </div>
      <div class="self-check-override" hidden>
        <span>${escapeHtml(tr('self_check_accept_lead'))}</span>
        <button type="button" class="self-check-accept" data-accept-id="${task.id}" title="${escapeHtml(tr('self_check_accept_title'))}">${escapeHtml(tr('self_check_accept'))}</button>
      </div>
      <p class="self-check-lock" ${reveal.answer ? 'hidden' : ''}>${reveal.answer ? '' : escapeHtml(revealLockText(task, reveal.attempts))}</p>
    </div>` : '';

  /* Самопроверка: ответ не сверить автоматически, поэтому ученик решает сам,
     открывает ответ и честно отмечает, сошлось ли. «Сошлось» засчитывает
     задачу в «Мой прогресс», «Не сошлось» открывает решение. */
  const selfAssess = reveal.selfAssess ? `
    <div class="task-self-assess" data-self-assess="${task.id}">
      <p class="self-assess-lead">${escapeHtml(tr('self_assess_lead'))}</p>
      <div class="self-assess-actions">
        <button type="button" class="self-check-btn" data-self-assess-reveal ${solved ? 'hidden' : ''}>${escapeHtml(tr('self_assess_reveal'))}</button>
        <span class="self-assess-verdict" hidden>
          <span>${escapeHtml(tr('self_assess_question'))}</span>
          <button type="button" class="self-assess-yes" data-self-assess-yes>${escapeHtml(tr('self_assess_yes'))}</button>
          <button type="button" class="self-assess-no" data-self-assess-no>${escapeHtml(tr('self_assess_no'))}</button>
        </span>
      </div>
      <div class="self-check-result${solved ? ' success' : ''}" ${solved ? '' : 'hidden'}>${solved ? `${escapeHtml(tr('self_assess_done'))} <button type="button" class="self-assess-reset" data-self-assess-reset>${escapeHtml(tr('self_check_reset'))}</button>` : ''}</div>
    </div>` : '';

  const hasAnswer = Boolean(loc(task, 'answer_latex'));
  const taskHint = loc(task, 'hint_latex');
  const taskSolution = loc(task, 'solution_latex');
  const taskTitle = taskTitleText(task);

  /* Ступени открываются попытками: первая ошибка — подсказка, вторая —
     ответ и решение. Без поля ответа и в решённой задаче открыто всё. */
  const toggleButtons = [];
  const revealPanels = [];

  if (taskHint) {
    const hintItem = createRevealItem('hint', '<div class="math multiline" data-hint></div>', {
      hidden: !reveal.hint,
      icon: '💡'
    });
    toggleButtons.push(hintItem.button);
    revealPanels.push(hintItem.panel);
  }

  if (hasAnswer) {
    const ansItem = createRevealItem('answer', '<div class="math" data-answer></div>', {
      hidden: !reveal.answer,
      icon: '🔑'
    });
    toggleButtons.push(ansItem.button);
    revealPanels.push(ansItem.panel);
  }

  if (taskSolution || task.solution_image) {
    const solutionBody = `<div class="math multiline" data-solution></div>${taskFigure(task.solution_image, taskTitle, 'Attēls pie atrisinājuma')}`;
    const solItem = createRevealItem('solution', solutionBody, {
      hidden: !reveal.solution,
      icon: '📘'
    });
    toggleButtons.push(solItem.button);
    revealPanels.push(solItem.panel);
  } else {
    revealPanels.push(`<p class="solution-missing">${escapeHtml(tr('solution_missing'))}</p>`);
  }

  const actionsBar = toggleButtons.length > 0 ? `<div class="task-actions-bar">${toggleButtons.join('')}</div>` : '';
  const revealsWrap = revealPanels.length > 0 ? `<div class="task-reveals-wrap">${revealPanels.join('')}</div>` : '';

  // Кросс-теги задачи
  const rawTaskTags = Array.isArray(task.task_tags)
    ? task.task_tags.map(tt => tt.tags).filter(Boolean)
    : (Array.isArray(task.tags) ? task.tags : []);

  const tagsRowHtml = rawTaskTags.length > 0 ? `
    <div class="task-tags-row" aria-label="${escapeHtml((window.MathTasks.t || (k => k))('tags_label'))}">
      ${rawTaskTags.map(tg => {
        const tgTitle = loc(tg, 'title') || tg.title || tg.slug;
        const tgDesc = loc(tg, 'description') || '';
        return `<a class="task-tag-chip" href="/tag/${encodeURIComponent(tg.slug)}"${tgDesc ? ` title="${escapeHtml(tgDesc)}"` : ''}>#${escapeHtml(tgTitle)}</a>`;
      }).join('')}
    </div>` : '';

  return `<article class="task" id="task-${task.id}" data-task="${task.id}" data-task-id="${task.id}"${adminTools ? '' : ' data-no-admin-tools'}>
    <div class="task-meta">${meta}</div>
    <div class="task-condition-wrap">
      <div class="math task-condition multiline" data-condition></div>
    </div>
    ${inlineFigure ? taskFigure(task.condition_image, taskTitle, 'Zīmējums') : ''}
    ${tagsRowHtml}
    ${selfCheck}
    ${selfAssess}
    ${actionsBar}
    ${revealsWrap}
  </article>`;
}

/* Подсказку, ответ и решение рисуем не сразу, а когда панель открывают.
   Замер на боевом: формулы в закрытых панелях — 60 % узлов страницы
   (тема — 4 852 из 8 215, главная — 3 261 из 5 453), хотя ученик видит их
   только после попыток. Пока панель закрыта, её латех ждёт в pendingMath;
   открыли — дорисовываем. Следим за атрибутом hidden, а не за кнопкой:
   панель открывают и кнопка, и самопроверка, и «Не сошлось». */
const pendingMath = new WeakMap();

function deferMath(element, latex) {
  const panel = element.closest('.reveal');
  if (!panel || !panel.hidden) renderMath(element, latex);
  else pendingMath.set(element, latex);
}

function renderPendingMath(root) {
  root.querySelectorAll('[data-answer], [data-hint], [data-solution]').forEach(element => {
    if (!pendingMath.has(element)) return;
    renderMath(element, pendingMath.get(element));
    pendingMath.delete(element);
  });
}

new MutationObserver(records => {
  for (const { target } of records) {
    if (target.classList?.contains('reveal') && !target.hidden) renderPendingMath(target);
  }
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });

// Печать с решениями открывает панели стилями, без атрибута — дорисовываем всё.
window.addEventListener('beforeprint', () => renderPendingMath(document));

/* Формулы рендерим по спискам тех задач, у которых соответствующее поле есть:
   у панелей нет собственной привязки к задаче, а порядок узлов совпадает. */
function fillTaskMath(container, tasks) {
  container.querySelectorAll('[data-condition]').forEach((element, index) => {
    renderMath(element, loc(tasks[index], 'condition_latex'));
  });
  container.querySelectorAll('[data-answer-label]').forEach(element => {
    const [id, index] = String(element.dataset.answerLabel || '').split(':');
    const task = tasks.find(item => String(item.id) === id);
    if (!task) return;
    const fields = answerFieldsOf(task);
    renderMath(element, bigFractions(fields.length ? (fields[Number(index)]?.label || '') : answerLabelOf(task)));
  });
  const answerSource = tasks.filter(task => loc(task, 'answer_latex'));
  container.querySelectorAll('[data-answer]').forEach((element, index) => {
    deferMath(element, loc(answerSource[index], 'answer_latex'));
  });
  const hintSource = tasks.filter(task => loc(task, 'hint_latex'));
  container.querySelectorAll('[data-hint]').forEach((element, index) => {
    deferMath(element, loc(hintSource[index], 'hint_latex'));
  });
  const solutionSource = tasks.filter(task => loc(task, 'solution_latex'));
  container.querySelectorAll('[data-solution]').forEach((element, index) => {
    deferMath(element, loc(solutionSource[index], 'solution_latex'));
  });
}

let taskViewMode = 'list'; // 'list' | 'single' | 'compact'
try {
  const saved = localStorage.getItem('math-tasks:view-mode');
  if (saved === 'single' || saved === 'list' || saved === 'compact') taskViewMode = saved;
  // «Учебник» (PLAN.md, решение 10): на телефоне по умолчанию — «По одной».
  else if (document.documentElement.classList.contains('uc') && window.matchMedia('(max-width: 720px)').matches) taskViewMode = 'single';
} catch {}

let singleTaskIndex = 0;
let lastRenderedContainer = null;
let lastRenderedTasks = [];

/* Сколько задач показывать сразу.
 *
 * Замер на теме из 51 задачи: 19 725 узлов DOM, 875 КБ разметки, 431
 * формула — то есть по 387 узлов на задачу. При полутора сотнях задач в
 * теме это под шестьдесят тысяч узлов и почти три мегабайта разметки;
 * телефон на такой странице начинает заикаться при прокрутке.
 *
 * Показываем частями. Прогрессивно, а не страницами: ученик листает тему
 * сверху вниз, и разбиение на «страницу 3 из 6» ломало бы и это чтение,
 * и переход по номеру задачи. */
const TASKS_CHUNK = 25;

/* Показываем окно из TASKS_CHUNK задач, а не наращиваем список.
 *
 * Накопительный вариант («показать ещё») выглядел естественнее, но у него
 * два изъяна, и оба всплыли на проверке. Кнопка «показать все» заново
 * собирала ту самую страницу на шестьдесят тысяч узлов, от которой мы и
 * уходим. А переход к задаче из полосы номеров промахивался: страница
 * высотой в девяносто тысяч пикселей продолжает расти, пока KaTeX
 * досчитывает полтысячи формул, и прокрутка гонится за убегающей целью.
 *
 * С окном страница всегда одного размера, и оба изъяна исчезают. */
let pageStart = 0;

/* Набор задач сменился — показываем снова с начала. Сравниваем по первому
   и последнему номеру: пересоздание того же списка (смена языка, отметка
   решённой) не должно сбрасывать то, что человек уже раскрыл. */
let visibleKey = '';
/* Админ снял задачу с сайта — список стал короче, но это тот же список:
   остаёмся на той же странице (на последней, если эта опустела). */
let keepVisiblePageOnce = false;
function resetVisibleFor(tasks) {
  const key = `${tasks.length}:${tasks[0]?.id ?? ''}:${tasks[tasks.length - 1]?.id ?? ''}`;
  const keep = keepVisiblePageOnce;
  keepVisiblePageOnce = false;
  if (key !== visibleKey) { visibleKey = key; if (!keep) pageStart = 0; }
  if (pageStart >= tasks.length) {
    pageStart = keep && tasks.length ? Math.floor((tasks.length - 1) / TASKS_CHUNK) * TASKS_CHUNK : 0;
  }
}

/* Перевести окно на страницу с этой задачей. Возвращает true, если
   пришлось перерисовывать. */
function ensureVisible(index) {
  const start = Math.floor(index / TASKS_CHUNK) * TASKS_CHUNK;
  if (start === pageStart) return false;
  pageStart = start;
  return true;
}
let lastRenderedEmptyText = '';
let lastRenderedOptions = {};

/* Метку класса показываем только там, где она что-то добавляет: внутри
   выбранного класса она одинакова у всех карточек и превращается в шум. */
/* Кнопка снизу: сколько показано, сколько всего, и два способа добрать. */
/* Перерисовать текущий список, не меняя ни подборку, ни режим. */
function rerenderCurrentList() {
  if (!lastRenderedContainer) return;
  renderTaskList(lastRenderedContainer, lastRenderedTasks, lastRenderedEmptyText, lastRenderedOptions);
}

function moreButton(total) {
  if (taskViewMode === 'single' || total <= TASKS_CHUNK) return '';
  const tr = window.MathTasks.t || (k => k);
  const pages = Math.ceil(total / TASKS_CHUNK);
  const current = Math.floor(pageStart / TASKS_CHUNK);
  const from = pageStart + 1;
  const upto = Math.min(pageStart + TASKS_CHUNK, total);

  /* Номера страниц показываем не все: при сорока страницах полоса из
     сорока кнопок бесполезна. Края, соседи текущей и многоточия. */
  const wanted = new Set([0, pages - 1, current - 1, current, current + 1]);
  const nums = [...wanted].filter(n => n >= 0 && n < pages).sort((a, b) => a - b);
  let numsHtml = '';
  let prev = -1;
  for (const n of nums) {
    if (prev >= 0 && n - prev > 1) numsHtml += '<span class="tasks-page-gap">…</span>';
    numsHtml += `<button type="button" class="tasks-page-num${n === current ? ' active' : ''}" data-task-page="${n}">${n + 1}</button>`;
    prev = n;
  }

  return `
    <nav class="tasks-more" aria-label="${escapeHtml(tr('tasks_pages'))}">
      <button type="button" class="text-button" data-task-page="${current - 1}" ${current === 0 ? 'disabled' : ''}>${escapeHtml(tr('prev_page'))}</button>
      <span class="tasks-page-nums">${numsHtml}</span>
      <button type="button" class="text-button" data-task-page="${current + 1}" ${current === pages - 1 ? 'disabled' : ''}>${escapeHtml(tr('next_page'))}</button>
      <span class="tasks-more-count">${tr('tasks_range', { from, upto, total })}</span>
    </nav>`;
}

/* ── Вид «по одной» ─────────────────────────────────────────────────
   По образцу: «Задача 3 из 54» с полосой и подтемой; карточка — крупное
   условие, ответ с единицей, подсказка и решение слева, «Назад / Дальше»
   справа; ниже — карта темы: решено, с ошибкой, не решали, текущая.
   Кнопки те же по атрибутам (data-pager-dir, data-pager-idx) — клики и
   стрелки клавиатуры обрабатываются как раньше. */
function singleTaskView(tasks, index, cardOptions) {
  const tr = window.MathTasks.t || (k => k);
  const task = tasks[index];
  const total = tasks.length;
  const topic = allTopics.find(item => item.id === task.topic_id);
  const sub = task.subtopic_id ? allSubtopics.find(item => item.id === task.subtopic_id) : null;
  const nav = `<div class="sv-nav">
      <button type="button" class="sv-nav-btn" data-pager-dir="prev" ${index === 0 ? 'disabled' : ''}>← ${escapeHtml(tr('single_prev'))}</button>
      <button type="button" class="sv-nav-btn is-next" data-pager-dir="next" ${index === total - 1 ? 'disabled' : ''}>${escapeHtml(tr('single_next'))} →</button>
    </div>`;
  /* Задачи всей главы (сотни) идут из нескольких параграфов: карта из
     сотен клеток владельцу не нужна — показываем только параграф текущей
     задачи. «Дальше» по-прежнему ведёт по всей главе, карта сменяется. */
  const mixed = tasks.some(item => (item.subtopic_id || null) !== (task.subtopic_id || null));
  const inMap = mixed ? (item => (item.subtopic_id || null) === (task.subtopic_id || null)) : () => true;
  const mapCount = mixed ? tasks.filter(inMap).length : total;
  const mapCode = mixed && sub && topic ? subtopicCode(sub, topic) : '';
  const mapLabel = mixed
    ? `${tr('single_map_par')}${mapCode ? ` § ${mapCode}` : ''} · ${countLabel('topic_tasks', mapCount)}`
    : `${tr('single_map_title')} · ${countLabel('topic_tasks', total)}`;
  const cells = tasks.map((item, i) => {
    if (!inMap(item)) return '';
    const state = i === index ? ' is-current' : isTaskSolved(item.id) ? ' is-solved' : getTaskWrongAttempts(item.id) > 0 ? ' is-wrong' : '';
    const num = taskNumber(item, i);
    return `<button type="button" class="sv-cell${state}" data-pager-idx="${i}" aria-label="${escapeHtml(tr('single_goto', { n: num }))}"${i === index ? ' aria-current="step"' : ''}>${num}</button>`;
  }).join('');
  return `<div class="single-view">
    <div class="sv-top">
      <span class="sv-count">${escapeHtml(tr('single_counter', { cur: taskNumber(task, index), total }))}</span>
      <span class="sv-track" aria-hidden="true"><i style="width:${Math.round(((index + 1) / total) * 100)}%"></i></span>
      ${sub && topic ? `<span class="sv-sub">${escapeHtml(subtopicTitle(sub, topic))}</span>` : ''}
    </div>
    <div class="sv-card">${taskCard(task, cardOptions)}${nav}</div>
    <div class="sv-map">
      <span class="sv-map-label">${escapeHtml(mapLabel)}</span>
      <div class="sv-map-grid">${cells}</div>
      <div class="sv-legend"><span class="is-solved">${escapeHtml(tr('single_legend_solved'))}</span><span class="is-wrong">${escapeHtml(tr('single_legend_wrong'))}</span><span>${escapeHtml(tr('single_legend_new'))}</span></div>
    </div>
  </div>`;
}

/* Единица ответа («см», «м²», «кг») — подпись у поля, как в образце. Берём
   из хвоста ответа (\text{ см}); значение ответа этим не раскрывается. */
/* Подпись ответа задачи («$AC =$») — пусто, если ответ без имени величины
   или состоит из нескольких частей. */
/* Поля ответа по величинам: «AD = [ ] см», «BC = [ ] см». Пустой список —
   значит поле остаётся одно, со строкой ответа целиком. */
/* Ячейки тренажёра: сколько значений в ответе, столько и клеток. Одно
   значение — одна клетка с подписью, как было. */
function drillFields(task) {
  const fields = answerFieldsOf(task);
  if (fields.length) return fields;
  return [{ label: answerLabelOf(task), unit: answerUnit(task), value: '' }];
}

/* Что остаётся в заблокированной ячейке решённой задачи: само значение в
   обычной записи («1 1/2», «9»), без подписи и единицы — они стоят рядом — и
   без сырого LaTeX из базы (раньше там лежало «1\frac{1}{2}»). */
function drillSolvedValue(task, slot) {
  const lib = window.MathTasksLib;
  if (!lib?.latexToPlainText) return '';
  // Ответ из нескольких частей без полей по величинам — показываем его целиком.
  let raw = answerValueOf(task, slot) || (slot === 0 ? String(loc(task, 'answer_latex') || '').replace(/^\$+|\$+$/g, '') : '');
  /* Смешанное число: «1\frac{1}{2}» читается как «1 1/2», а не «11/2». */
  raw = raw.replace(/(\d)\s*\\[dt]?frac\{(\d+)\}\{(\d+)\}/g, '$1 $2/$3');
  return lib.latexToPlainText(raw, 40);
}

/* Подпись ответа («3/8 · 4 =») стоит в строке и набиралась мелко: числитель
   и знаменатель выходили вдвое меньше цифр вокруг. \dfrac держит их в размер. */
function bigFractions(label) {
  return String(label || '').replace(/\\frac(?![a-zA-Z])/g, '\\dfrac');
}

/* Значение, которое ждёт поле номер slot, в записи LaTeX: без подписи
   («AC =») и без единицы (она стоит рядом с полем). */
function answerValueOf(task, slot = 0) {
  const lib = window.MathTasksLib;
  const field = drillFields(task)[slot];
  let raw = field?.value;
  if (!raw && slot === 0) {
    const parts = lib?.parseAnswerParts ? lib.parseAnswerParts(loc(task, 'answer_latex')) : [];
    raw = parts.length === 1 && parts[0].values.length === 1 ? parts[0].values[0] : '';
  }
  raw = String(raw || '').replace(/^\$+|\$+$/g, '').trim();
  if (field?.unit) raw = raw.replace(/\s*\\(?:text|mathrm)\{[^{}]*\}(?:\^\{?[23]\}?)?\s*$/, '');
  return raw;
}

/* Поле-дробь: если верный ответ — дробь или смешанное число, ставим на поле
   пометку, и math-keyboard.js рисует бланк «целое, числитель, знаменатель». */
function fracAttr(value) {
  const kind = window.MathTasksLib?.fractionAnswerKind?.(value) || '';
  return kind ? ` data-frac="${kind}"` : '';
}

function answerFieldsOf(task) {
  const fields = window.MathTasksLib?.answerFields;
  return fields ? fields(loc(task, 'answer_latex'), loc(task, 'answer_check')) : [];
}

// Подпись для aria-label: экранному диктору формула в долларах не нужна.
function stripLatex(text) {
  return String(text || '').replace(/[$\\]/g, '').replace(/[{}]/g, '').trim();
}

function answerLabelOf(task) {
  const lib = window.MathTasksLib;
  const fromAnswer = lib?.answerLabelMarkup ? lib.answerLabelMarkup(loc(task, 'answer_latex')) : '';
  if (fromAnswer) return fromAnswer;
  /* Имени величины в ответе нет — берём выражение из условия: у задач
     «вычислите» и «упростите» спрашивают именно его значение. */
  return lib?.conditionPrompt ? lib.conditionPrompt(loc(task, 'condition_latex')) : '';
}

function answerUnit(task) {
  const match = String(loc(task, 'answer_latex') || '').match(/\\(?:text|mathrm)\{\s*([^{}]{1,8}?)\s*\}(\^\{?[23]\}?)?\s*\$*\s*$/);
  if (!match || !/\p{L}/u.test(match[1])) return '';
  const power = match[2] ? (match[2].includes('2') ? '²' : '³') : '';
  return match[1] + power;
}

/* «Назад / Дальше» — в одну строку с «Подсказкой» и «Решением»: кнопки
   ступеней живут внутри карточки, поэтому строку переносим к ним. */
function finishSingleView(container) {
  const nav = container.querySelector('.sv-nav');
  const bar = container.querySelector('.sv-card .task-actions-bar');
  if (nav && bar) bar.appendChild(nav);
}

function renderTaskList(container, tasks, emptyText, options = {}) {
  listCursor = -1;
  /* Полосу номеров перерисовывает не эта функция, поэтому при смене режима
     она оставалась на экране. В режиме «по одной» у пагинатора своя такая
     же полоса, и две подряд сбивали с толку. */
  if (listAnchors && listAnchors.innerHTML) {
    listAnchors.hidden = taskViewMode !== 'list';
  }
  const { showTopicLink = true, showGrade = !selectedGrade, linkTitle = true, highlightQuery = '' } = options;
  lastRenderedContainer = container;
  lastRenderedTasks = tasks || [];
  lastRenderedEmptyText = emptyText;
  lastRenderedOptions = { showTopicLink, showGrade, linkTitle, highlightQuery };

  if (!tasks || !tasks.length) {
    container.innerHTML = `<p class="empty-state">${escapeHtml(emptyText)}</p>`;
    return;
  }
  tasks.forEach(task => currentTasksMap.set(task.id, task));
  resetVisibleFor(tasks);

  /* В режиме «по одной» на экране и так одна задача — резать нечего. */
  const paged = taskViewMode !== 'single' && tasks.length > TASKS_CHUNK;
  const shown = paged ? tasks.slice(pageStart, pageStart + TASKS_CHUNK) : tasks;

  if (taskViewMode === 'single' && tasks.length > 1) {
    if (singleTaskIndex < 0) singleTaskIndex = 0;
    if (singleTaskIndex >= tasks.length) singleTaskIndex = 0;
    const task = tasks[singleTaskIndex];
    container.innerHTML = singleTaskView(tasks, singleTaskIndex, { showTopicLink, showGrade, linkTitle, highlightQuery });
    fillTaskMath(container, [task]);
    finishSingleView(container);
  } else if (taskViewMode === 'compact') {
    const tr = window.MathTasks.t || (k => k);
    const cleanFn = (window.MathTasksLib && window.MathTasksLib.cleanMathExample) || (s => s);
    const solvedTotal = tasks.filter(t => isTaskSolved(t.id)).length;

    const itemsHtml = shown.map((task, i) => {
      const index = pageStart + i;
      const solved = isTaskSolved(task.id);
      const taskTitle = taskTitleText(task);
      const answerText = loc(task, 'answer_latex');
      // Ответ, который не сверить автоматически, в экспресс-режиме не вводится.
      const hasAnswer = Boolean(answerText) && taskAutoCheckable(answerText, loc(task, 'answer_check'));
      /* Кнопка чертежа появляется только у задач, к которым чертёж
         действительно загружен: подставного показывать нельзя. */
      const figureUrl = task.condition_image ? imageUrl(task.condition_image) : '';

      return `
        <div class="compact-drill-item${solved ? ' is-solved' : ''}" data-task-id="${task.id}" id="drill-task-${task.id}">
          <span class="compact-drill-num" title="${escapeHtml(taskTitle)}">${taskNumber(task, index)}.</span>
          <div class="compact-drill-body">
            <div class="compact-drill-expr math multiline" data-drill-condition="${task.id}"></div>
            <div class="compact-drill-answer-wrap">
              ${hasAnswer ? `
                ${drillFields(task).map((field, slot) => `
                  ${field.label ? `<span class="answer-label math" data-drill-label="${task.id}:${slot}"></span>` : ''}
                  <input type="text"
                         class="compact-drill-input${solved ? ' success' : ''}"${fracAttr(answerValueOf(task, slot))}
                         data-drill-id="${task.id}"
                         data-drill-index="${index}"
                         data-drill-slot="${slot}"
                         placeholder="${escapeHtml(tr('drill_placeholder'))}"
                         aria-label="${escapeHtml(tr('drill_placeholder'))} ${slot + 1}"
                         autocomplete="off"
                         ${solved ? `disabled value="${escapeHtml(drillSolvedValue(task, slot) || '✓')}"` : ''} />
                  ${field.unit ? `<span class="answer-unit">${escapeHtml(field.unit)}</span>` : ''}
                `).join('')}
                <span class="compact-drill-status${solved ? ' success' : ''}">${solved ? '✓' : ''}</span>
              ` : `
                <span class="compact-drill-no-ans">—</span>
              `}
            </div>
            <p class="compact-drill-note" hidden></p>
          </div>
          <div class="compact-drill-actions">
            ${figureUrl ? `<button type="button" class="compact-drill-figure-btn" data-drill-figure="${escapeHtml(figureUrl)}" data-figure-alt="${escapeHtml(taskTitle)}" title="${escapeHtml(tr('drill_figure_btn'))}" aria-label="${escapeHtml(tr('drill_figure_btn'))}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="9" cy="9" r="1.4"/></svg></button>` : ''}
            <button type="button" class="compact-drill-hint-btn" data-drill-hint="${task.id}" title="${escapeHtml(tr('drill_hint_btn'))}" aria-label="${escapeHtml(tr('drill_hint_btn'))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg></button>
            <a href="${taskPath(task)}" class="compact-drill-link-btn" title="${escapeHtml(taskTitle)}" target="_blank" aria-label="${escapeHtml((window.MathTasks.t || (k => k))('open_task'))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></a>
          </div>
        </div>
      `;
    }).join('');

    const bannerHtml = `
      <div class="compact-drill-banner">
        <span>⚡ ${escapeHtml(tr('view_mode_compact'))}: ${escapeHtml(tr('drill_next_hint'))}</span>
        <div class="compact-drill-stats" id="compact-drill-stats">
          ${solvedTotal} / ${tasks.length}
        </div>
      </div>
    `;

    /* Если хотя бы у одной задачи значения идут набором, порядок называем
       один раз сверху: подписывать каждую строку — шум. */
    const unnamed = shown.filter(task => {
      const fields = answerFieldsOf(task);
      return fields.length > 1 && fields.every(field => !field.label);
    });
    const orderNote = unnamed.length
      ? `<p class="compact-drill-order">${escapeHtml(tr(unnamed.some(task => answerFieldsOf(task).some(field => field.ordered)) ? 'answer_fields_order' : 'answer_fields_ask_order'))}</p>`
      : '';
    /* Клавиатура сама открывается только на сенсорном экране, а кнопки в
       самих ячейках нет — они узкие и заняты отметкой ✓/✕. Поэтому одна
       кнопка на весь список. */
    const keyboardBtn = `<button type="button" class="list-tool-btn math-kb-btn" data-math-kb-open data-math-kb-standalone aria-pressed="false" title="${escapeHtml(tr('mkb_open'))}"><span aria-hidden="true">⌨</span>${escapeHtml(tr('mkb_button'))}</button>`;
    container.innerHTML = `<div class="task-compact-container" data-math-kb-scope>${bannerHtml}${orderNote}<div class="compact-drill-tools">${keyboardBtn}</div><div class="task-compact-grid">${itemsHtml}</div>${moreButton(tasks.length)}</div>`;

    container.querySelectorAll('[data-drill-label]').forEach(el => {
      const [id, slot] = String(el.dataset.drillLabel || '').split(':');
      const task = currentTasksMap.get(Number(id));
      if (task) renderMath(el, bigFractions(drillFields(task)[Number(slot)]?.label || ''));
    });

    // Рендерим формулы в примерах через KaTeX
    container.querySelectorAll('[data-drill-condition]').forEach(el => {
      const taskId = Number(el.dataset.drillCondition);
      const task = currentTasksMap.get(taskId);
      if (task) {
        const cleanedExpr = cleanFn(loc(task, 'condition_latex'));
        renderMath(el, cleanedExpr);
      }
    });
  } else {
    container.innerHTML = shown.map((task, i) => taskCard(task, { showTopicLink, showGrade, linkTitle, highlightQuery, number: taskNumber(task, pageStart + i) })).join('')
      + moreButton(tasks.length);
    fillTaskMath(container, shown);
    nbMarkCurrentTask(container);
  }
  /* Режим «Список»: каждая задача на своей доске (nachala.css, .nb-boards).
     В «Задачах дня» доска одна — её переставляет полоса номеров. */
  container.classList.toggle('nb-boards', taskViewMode === 'list' && document.querySelector('#view-list')?.dataset.nbSet !== '1');
}

/* Позиция прокрутки запоминается до открытия и возвращается после закрытия:
   модальное окно уводило страницу наверх, и после просмотра чертежа ученик
   терял место в длинном списке. */
let scrollBeforeLightbox = 0;

function openLightbox(src, alt) {
  const dialog = document.querySelector('#lightbox-dialog');
  const img = document.querySelector('#lightbox-img');
  const caption = document.querySelector('#lightbox-caption');
  const content = document.querySelector('.lightbox-content');
  if (!dialog || !img) return;
  scrollBeforeLightbox = window.scrollY;

  /* Элемент картинки один на все чертежи, и браузер продолжает рисовать
     прежний кадр, пока не загрузится новый. Секунду виден чертёж чужой
     задачи — по нему можно начать рассуждать. Поэтому сначала снимаем
     старый кадр и показываем картинку только после загрузки. */
  img.hidden = true;
  img.removeAttribute('src');
  img.alt = alt || '';
  if (caption) caption.textContent = alt || '';
  content?.classList.add('is-loading');

  img.onload = () => {
    img.hidden = false;
    content?.classList.remove('is-loading');
  };
  img.onerror = () => {
    content?.classList.remove('is-loading');
    if (caption) caption.textContent = (window.MathTasks.t || (k => k))('figure_load_error');
  };
  img.src = src;

  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  requestAnimationFrame(() => window.scrollTo({ top: scrollBeforeLightbox }));
}

document.querySelector('#lightbox-dialog')?.addEventListener('close', () => {
  const img = document.querySelector('#lightbox-img');
  if (img) { img.hidden = true; img.removeAttribute('src'); }
  window.scrollTo({ top: scrollBeforeLightbox });
});

// Одно делегирование на документ — карточки перерисовываются при каждом переходе.
document.addEventListener('click', event => {
  const toggle = event.target.closest('[data-reveal]');
  if (!toggle) return;
  const kind = toggle.dataset.reveal || toggle.dataset.kind;
  const card = toggle.closest('.task');
  const panel = (kind && card)
    ? card.querySelector(`.reveal.${kind}`)
    : toggle.nextElementSibling;
  if (!panel) return;
  const shown = !panel.hidden;
  panel.hidden = shown;
  toggle.setAttribute('aria-expanded', String(!shown));
  toggle.classList.toggle('active', !shown);
  /* Открытая подсказка или разбор помечает задачу: в журнале она пойдёт
     «с подсказкой», даже если ответ потом сошёлся с первого раза. */
  if (!shown && card) markTaskHintOpened(card.dataset.taskId);

  const textEl = toggle.querySelector('.toggle-text');
  const newLabel = shown ? toggle.dataset.showLabel : toggle.dataset.hideLabel;
  if (textEl) {
    textEl.textContent = newLabel;
  } else {
    toggle.textContent = newLabel;
  }
  if (card) syncAcceptVisibility(card);
});

/* ── Карточки тем ─────────────────────────────────────────────────── */

/* Цвет раздела: им подсвечены номер темы, прогресс и фон карточки, значок
   раздела в меню и заголовок группы тем. Смайлики — только у разделов. */
const SUBJECT_COLORS = {
  algebra: 'blue',
  geometrija: 'violet',
  geometry: 'violet',
  planimetrija: 'violet',
  stereometrija: 'bordeaux',
  funkcijas: 'cyan',
  trigonometrija: 'pink',
  'matematiskais-analizs': 'indigo',
  'kombinatorika-un-varbutibas': 'amber',
  statistika: 'amber',
  statistics: 'amber'
};
const subjectColor = subject => SUBJECT_COLORS[subject?.slug] || 'blue';

/* «1 задача», «3 задачи», «5 задач» — форма по Intl.PluralRules языка страницы. */
function countLabel(base, count) {
  const tr = window.MathTasks.t || (k => k);
  let form = 'other';
  try {
    form = new Intl.PluralRules(progressLocale()).select(count);
  } catch {}
  const key = `${base}_${form}`;
  const word = tr(key);
  return `${count} ${word && word !== key ? word : tr(`${base}_other`)}`;
}

/* Карточка темы: полный номер в цвете раздела, раздел, состояние (процент,
   «не начата», «пройдена»), полоса прогресса, задачи и подтемы. */
function topicCard(topic, index, showGrade) {
  const tr = window.MathTasks.t || (k => k);
  const subject = subjectById(topic.subject_id);
  const count = taskCount(topic.id);
  const progress = getTopicProgress(topic.id);
  const fullTitle = topicTitleOf(topic);
  const numbered = fullTitle.match(/^(\d+(?:\.\d+)*)\.?\s+(.+)$/);
  const num = numbered ? numbered[1] : '';
  const title = numbered ? numbered[2] : fullTitle;
  const subCount = (subtopicsByTopic.get(topic.id) || []).length;

  let state = `${progress.percent}%`;
  let stateCls = '';
  if (!count) {
    state = tr('topic_no_tasks');
    stateCls = ' is-new';
  } else if (progress.isComplete) {
    state = tr('topic_state_done');
    stateCls = ' is-done';
  } else if (!progress.solved) {
    state = tr('topic_state_new');
    stateCls = ' is-new';
  }
  const foot = [showGrade && topic.grade ? gradeLabel(topic.grade) : '', count ? countLabel('topic_tasks', count) : '']
    .filter(Boolean).join(' · ');
  const progressTitle = count ? tr('topic_progress', { solved: progress.solved, total: progress.total, percent: progress.percent }) : '';

  return `<a class="topic-card tc subj-${subjectColor(subject)}" href="/topic/${encodeURIComponent(topic.slug)}" title="${escapeHtml(fullTitle)}">
    <span class="tc-head">
      ${num ? `<span class="tc-num">${escapeHtml(num)}</span>` : ''}
      <span class="tc-subject">${escapeHtml(loc(subject, 'title') || '')}</span>
      <span class="tc-state${stateCls}">${escapeHtml(state)}</span>
    </span>
    <h3 class="tc-title">${escapeHtml(title)}</h3>
    <span class="tc-bar${progress.isComplete ? ' is-done' : ''}"${progressTitle ? ` title="${escapeHtml(progressTitle)}"` : ''}><i style="width:${count ? progress.percent : 0}%"></i></span>
    <span class="tc-foot"><span>${escapeHtml(foot)}</span><span>${subCount ? escapeHtml(countLabel('topic_subtopics', subCount)) : ''}</span></span>
  </a>`;
}

function renderTopicCards(container, topics, showGrade = !selectedGrade) {
  container.hidden = !topics.length;
  container.innerHTML = topics.length ? topics.map((topic, index) => topicCard(topic, index, showGrade)).join('') : '';
}

function renderTopicGroups(container, groups) {
  container.hidden = !groups.length;
  container.innerHTML = groups.map(({ subject, topics }) => `<section class="topic-group">
    <div class="topic-group-head">
      <h2><span class="topic-group-icon tc-subj subj-${subjectColor(subject)}">${escapeHtml(subjectIcon(subject))}</span>${escapeHtml(loc(subject, 'title'))}</h2>
      <a href="/subject/${encodeURIComponent(subject.slug)}">${escapeHtml((window.MathTasks.t || (k => k))('subject_all_topics_arrow'))}</a>
    </div>
    ${topics.length
      ? `<div class="topic-grid">${topics.map((topic, index) => topicCard(topic, index, false)).join('')}</div>`
      : `<p class="empty-state">${escapeHtml(selectedGrade
        ? (window.MathTasks.t || (k => k))('empty_topics_grade', { grade: gradeLabel(selectedGrade) })
        : (window.MathTasks.t || (k => k))('empty_topics'))}</p>`}
  </section>`).join('');
}

/* ── Главная ──────────────────────────────────────────────────────── */

/* Заголовки разделов главной считает этот код, а не data-i18n: к названию
   добавляется выбранный класс. Атрибуты у них сняты — иначе автоперевод
   на DOMContentLoaded затирал «Темы — 9 класс» обратно на «Популярные
   темы», и класс из заголовка пропадал. */
function renderHeadings() {
  const tr = window.MathTasks.t || (k => k);
  if (isUc()) {
    // В «Учебнике» класс назван в большом заголовке над оглавлением.
    topicsHeading.textContent = selectedGrade ? tr('uc_toc') : tr('popular_topics');
    renderUcHero();
    return;
  }
  const suffix = selectedGrade ? ` — ${gradeLabel(selectedGrade)}` : '';
  topicsHeading.textContent = (selectedGrade ? (tr('topics_heading') || 'Tēmas') : tr('popular_topics')) + suffix;
}

/* Полоса «решать весь класс»: без неё до задач класса можно было добраться
   только через тему, а прогнать всю параллель подряд — никак. */
/* Кнопки класса в шапке главной появлялись только после загрузки каталога и
   сдвигали вниз картинку и всё под шапкой (28.11.2026). Поэтому числа последнего
   показа запоминаем и при следующем заходе рисуем кнопки сразу, до каталога. */
const GRADE_ACTIONS_KEY = 'math-tasks:grade-actions';

function fillGradeActions(box, total, topicsCount) {
  const tr = window.MathTasks.t || (k => k);
  box.innerHTML = `<a class="grade-action" href="${gradeHref(selectedGrade)}/tasks"
      title="${escapeHtml(tr('grade_solve_all_hint', { count: total, topics: topicsCount }))}">
      ${escapeHtml(tr('grade_solve_all_short', { count: total }))} →
    </a>
    <a class="grade-action nb-set-link" href="/set">${escapeHtml(tr('nb_set_link'))} →</a>`;
  box.hidden = false;
}

function renderGradeActions() {
  const box = document.querySelector('#grade-actions');
  if (!box) return;
  const topics = topicsForGrade(allTopics);
  const total = selectedGrade ? topics.reduce((sum, t) => sum + (taskCounts.get(t.id) || 0), 0) : 0;
  if (selectedGrade) {
    try { localStorage.setItem(GRADE_ACTIONS_KEY, JSON.stringify({ grade: selectedGrade, total, topics: topics.length })); } catch {}
  }
  /* Пустому классу предлагать «решать всё» незачем — вести некуда. */
  if (!total) { box.hidden = true; box.innerHTML = ''; return; }
  fillGradeActions(box, total, topics.length);
}

function renderGradeActionsEarly() {
  const box = document.querySelector('#grade-actions');
  if (!box || !selectedGrade) return;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(GRADE_ACTIONS_KEY) || 'null'); } catch {}
  if (saved?.grade === selectedGrade && saved.total > 0) fillGradeActions(box, saved.total, saved.topics);
}

/* «Популярные темы» без выбранного класса — самые наполненные темы, а не
   весь каталог подряд: туда попадали и пустые темы с плашкой «Пока пусто». */
const POPULAR_TOPICS_LIMIT = 8;
function popularTopics(topics) {
  return topics
    .filter(t => (taskCounts.get(t.id) || 0) > 0)
    .sort((a, b) => (taskCounts.get(b.id) || 0) - (taskCounts.get(a.id) || 0))
    .slice(0, POPULAR_TOPICS_LIMIT);
}

/* ── Главная: задача дня, «Продолжить», серия ────────────────────── */

/* Задача дня — одна на весь день: номер выбирается от даты, а не
   случайно, чтобы утром и вечером ученик видел ту же задачу. «Другая»
   сдвигает выбор на одну вперёд. В контексте класса — из его задач. */
let dailyShift = 0;
let dailyRequest = 0;

function dailySeed(key) {
  let hash = 0;
  for (const char of String(key)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/* Задачи дня — только из выбранного класса. У пустого класса их нет:
   раньше подставлялась задача из любого класса, и первокласснику
   доставалась сложная задача 6 класса на дроби. */
function dailyCandidates() {
  const topicIds = new Set(topicsForGrade(allTopics).map(topic => topic.id));
  return publishedTaskRows.filter(row => topicIds.has(row.topic_id));
}

// Класс выбран, а задач в нём ещё нет — вместо задачи дня честная заглушка.
function dailyEmptyCard() {
  const tr = window.MathTasks.t || (k => k);
  return `<div class="home-daily-head">
      <span class="home-daily-badge">${escapeHtml(tr('home_daily_badge'))}</span>
    </div>
    <p class="home-daily-empty">${escapeHtml(tr('home_daily_empty', { grade: gradeLabel(selectedGrade) }))}</p>
    <a class="home-daily-empty-go" href="/trainer">${escapeHtml(tr('home_daily_empty_go'))}</a>`;
}

function difficultyText(diff) {
  if (!diff) return '';
  const tr = window.MathTasks.t || (k => k);
  const d = String(diff).trim().toLowerCase();
  if (/лёгк|легк|баз|easy|pamat/.test(d)) return tr('diff_easy');
  if (/сложн|hard|проф|augst|padziļ/.test(d)) return tr('diff_hard');
  return tr('diff_medium');
}

function dailyCard(task) {
  const tr = window.MathTasks.t || (k => k);
  const topic = allTopics.find(item => item.id === task.topic_id);
  const sub = task.subtopic_id ? allSubtopics.find(item => item.id === task.subtopic_id) : null;
  const grade = task.grade ?? topic?.grade;
  const meta = [
    sub && topic ? subtopicTitle(sub, topic) : '',
    grade ? gradeLabel(grade) : '',
    difficultyText(task.difficulty)
  ].filter(Boolean).join(' · ');
  const enterHint = taskRevealState(task).checkable && !isTaskSolved(task.id)
    ? `<span>${escapeHtml(tr('home_daily_enter_hint'))}</span>`
    : '';
  const topicLink = topic
    ? `<span>${escapeHtml(tr('home_daily_topic'))} <a href="/topic/${encodeURIComponent(topic.slug)}">${escapeHtml(topicTitleOf(topic))}</a></span>`
    : '';
  /* Чертёж на главной сам не грузится: только по кнопке, поверх страницы. */
  const figureUrl = task.condition_image ? imageUrl(task.condition_image) : '';
  const figureBtn = figureUrl
    ? `<button type="button" class="home-daily-other home-daily-figure" data-daily-figure="${escapeHtml(figureUrl)}" data-figure-alt="${escapeHtml(taskTitleText(task))}">📐 ${escapeHtml(tr('home_daily_figure'))}</button>`
    : '';
  const card = taskCard(task, { linkTitle: false, inlineFigure: false, adminTools: false });
  if (isUc()) {
    // «Учебник»: условие на доске, под ней — где задача и «Другая задача».
    const where = [sub && topic ? subtopicTitle(sub, topic) : '', difficultyText(task.difficulty)].filter(Boolean);
    const ucFigure = figureUrl
      ? `<button type="button" class="uc-daily-figure" data-daily-figure="${escapeHtml(figureUrl)}" data-figure-alt="${escapeHtml(taskTitleText(task))}">${escapeHtml(tr('home_daily_figure'))}</button>`
      : '';
    return `<h2 class="uc-daily-title">${escapeHtml(tr('home_daily_badge'))}</h2>
    <div class="uc-board">${card}</div>
    <p class="uc-daily-meta">${where.map(text => `<span>${escapeHtml(text)}</span>`).join('')}${ucFigure}<button type="button" class="uc-daily-other" data-daily-other>${escapeHtml(tr('uc_daily_other'))}</button></p>`;
  }
  return `<div class="home-daily-head">
      <span class="home-daily-badge">${escapeHtml(tr('home_daily_badge'))}</span>
      <span class="home-daily-meta">${escapeHtml(meta)}</span>
      ${figureBtn}
      <button type="button" class="home-daily-other" data-daily-other>↻ ${escapeHtml(tr('home_daily_other'))}</button>
    </div>
    ${card}
    <div class="home-daily-foot">${enterHint}${topicLink}</div>`;
}

function continuePlace() {
  const place = getLastPlace();
  const topic = place ? allTopics.find(item => item.id === place.topicId) : null;
  return topic ? { topic, number: place.number, progress: getTopicProgress(topic.id) } : null;
}

function homeContinueCard() {
  const tr = window.MathTasks.t || (k => k);
  const label = `<span class="home-card-label">${escapeHtml(tr('progress_continue_title'))}</span>`;
  const place = continuePlace();
  if (!place) return `<div class="home-card home-continue is-empty">${label}<p>${escapeHtml(tr('home_continue_empty'))}</p></div>`;
  const { topic, number, progress } = place;
  const href = `/topic/${encodeURIComponent(topic.slug)}`;
  const where = [
    loc(subjectById(topic.subject_id), 'title'),
    number ? tr('home_continue_stopped', { n: number }) : tr('home_continue_start')
  ].filter(Boolean).join(' · ');
  /* «Продолжить →» — ссылкой в строке с меткой, а не отдельной кнопкой внизу:
     столбец справа не выше задачи дня, и ряд не растягивается пустотой. */
  return `<div class="home-card home-continue">
    <div class="home-card-head">${label}<a class="home-continue-go" href="${href}">${escapeHtml(tr('home_continue_btn'))}</a></div>
    <a class="home-continue-title" href="${href}">${escapeHtml(topicTitleOf(topic))}</a>
    <span class="home-continue-where">${escapeHtml(where)}</span>
    ${progressBar(progress.percent)}
    <span class="home-continue-count"><span>${escapeHtml(tr('home_continue_solved', { solved: progress.solved, total: progress.total }))}</span><b>${progress.percent}%</b></span>
  </div>`;
}

/* Серия: число дней подряд и текущая неделя с понедельника. Считают те же
   функции, что и страница «Мой прогресс», — цифры там и здесь совпадают. */
function homeStreakCard() {
  const lib = window.MathTasksLib;
  if (!lib?.computeStreak || !lib?.buildActivityWeeks) return '';
  const tr = window.MathTasks.t || (k => k);
  const today = lib.localDateKey();
  const activity = getActivity();
  const streak = lib.computeStreak(activity, today);
  const [week] = lib.buildActivityWeeks(activity, today, 1);
  const weekSolved = week.reduce((sum, day) => sum + day.count, 0);

  /* В клетке стоит само число решённых за день: точка вместо нуля читается
     как пропуск, а цифра сразу говорит, насколько плотным был день. */
  const days = week.map(day => {
    const [y, m, d] = day.key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const cls = ['home-streak-day', day.count > 0 ? 'is-done' : '', day.key === today ? 'is-today' : '', day.future ? 'is-future' : '']
      .filter(Boolean).join(' ');
    const title = `${date.toLocaleDateString(progressLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}: ${tr('progress_day_count', { count: day.count })}`;
    const mark = day.future ? '' : String(day.count || '·');
    return `<span class="${cls}" title="${escapeHtml(title)}"><i>${escapeHtml(mark)}</i><small>${escapeHtml(shortWeekday(date))}</small></span>`;
  }).join('');

  const sub = [
    tr('home_streak_week', { count: weekSolved }),
    streak.best ? tr('progress_stat_streak_record', { best: streak.best }) : ''
  ].filter(Boolean).join(' · ');

  /* Нулевая серия — не «0 дней подряд», а что сделать, чтобы она началась:
     новому посетителю ноль ничего не говорит. */
  const head = streak.current === 0
    ? `<span class="home-streak-empty">${escapeHtml(tr('home_streak_empty'))}</span>`
    : `<span class="home-streak-value"><strong>${streak.current}</strong> <b>${escapeHtml(streakUnit(streak.current))}</b></span>
      <span class="home-card-label">${escapeHtml(tr('home_streak_title'))}</span>`;

  return `<section class="home-card home-streak">
    <div class="home-streak-count">
      <span class="home-streak-head">${head}</span>
      <small>${escapeHtml(sub)}</small>
    </div>
    <div class="home-streak-week">${days}</div>
    <a class="home-streak-link" href="/progress">${escapeHtml(tr('home_streak_all'))}</a>
  </section>`;
}

/* «1 день», «3 дня», «5 дней» — форму выбирает Intl.PluralRules языка
   страницы. Нет ключа для формы — общая подпись «дней подряд». */
function streakUnit(count) {
  const tr = window.MathTasks.t || (k => k);
  let form = 'other';
  try {
    form = new Intl.PluralRules(progressLocale()).select(count);
  } catch {}
  const key = `home_streak_unit_${form}`;
  const text = tr(key);
  return text && text !== key ? text : tr('home_streak_unit_other');
}

function refreshHomeSide() {
  const side = document.querySelector('#home-today .home-side');
  if (side) side.innerHTML = homeContinueCard();
  const streakRow = document.querySelector('#home-streak-row');
  if (streakRow) streakRow.innerHTML = homeStreakCard();
}

/* Решена задача или пришёл прогресс с другого устройства. В «Учебнике»
   «Продолжить» и «3 из 12» стоят на первом экране и в оглавлении — их тоже. */
function refreshHomeProgress() {
  refreshHomeSide();
  if (isUc() && allTopics.length) { renderUcHero(); renderUcToc(); }
}

/* Задача дня показывается сразу: загруженная задача лежит в браузере до
   конца дня (ключ — дата, класс и сдвиг «Другой»), а следующая по
   «Другой» подгружается заранее. Сеть нужна только при первом заходе за день. */
const DAILY_CACHE_KEY = 'math-tasks:daily';

function dailyKey(shift) {
  const lib = window.MathTasksLib;
  const today = lib?.localDateKey ? lib.localDateKey() : new Date().toISOString().slice(0, 10);
  return `${today}|${selectedGrade ?? 'all'}|${shift}`;
}

function readDailyCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(DAILY_CACHE_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function writeDailyCache(key, task) {
  const today = key.split('|')[0];
  // Вчерашние записи выбрасываем: хранится только сегодняшний день.
  const cache = Object.fromEntries(Object.entries(readDailyCache()).filter(([k]) => k.startsWith(`${today}|`)));
  cache[key] = task;
  try {
    localStorage.setItem(DAILY_CACHE_KEY, JSON.stringify(cache));
  } catch {}
}

/* Запомненную задачу могли снять с публикации в тот же день — такую не
   показываем. Список опубликованных приходит заново при каждом входе. */
function isStillPublished(task) {
  return publishedTaskRows.some(row => row.id === task.id);
}

async function fetchDailyTask(shift) {
  const key = dailyKey(shift);
  const cached = readDailyCache()[key];
  if (cached && isStillPublished(cached)) return cached;
  const rows = dailyCandidates();
  if (!rows.length) return null;
  const pick = rows[(dailySeed(key.split('|')[0]) + shift) % rows.length];
  const { data } = await db.from('tasks').select(TASK_SELECT).eq('is_published', true).eq('id', pick.id).limit(1);
  const task = data?.[0] || null;
  if (task) writeDailyCache(key, task);
  return task;
}

async function renderHomeToday() {
  const box = document.querySelector('#home-today');
  if (!box) return;
  const request = ++dailyRequest;
  const hasCandidates = dailyCandidates().length > 0;
  const emptyGrade = !hasCandidates && Boolean(selectedGrade);
  box.innerHTML = `${hasCandidates || emptyGrade ? '<div class="home-daily" id="home-daily"></div>' : ''}<div class="home-side"></div><div class="home-streak-row" id="home-streak-row"></div>`;
  box.classList.toggle('no-daily', !hasCandidates && !emptyGrade);
  refreshHomeSide();
  box.hidden = false;
  if (emptyGrade) box.querySelector('#home-daily').innerHTML = dailyEmptyCard();
  if (!hasCandidates) return;
  const slot = box.querySelector('#home-daily');
  const show = task => {
    slot.innerHTML = dailyCard(task);
    fillTaskMath(slot, [task]);
  };
  const stored = readDailyCache()[dailyKey(dailyShift)];
  const cached = stored && isStillPublished(stored) ? stored : null;
  if (cached) show(cached);
  else slot.innerHTML = '<div class="home-daily-skeleton" aria-hidden="true"></div>';
  const task = cached || await fetchDailyTask(dailyShift);
  if (request !== dailyRequest) return;
  if (!task) {
    slot.remove();
    box.classList.add('no-daily');
    return;
  }
  if (!cached) show(task);
  // «Другая» потом откроется без ожидания.
  fetchDailyTask(dailyShift + 1).catch(() => {});
}

document.addEventListener('click', event => {
  const figureBtn = event.target.closest('[data-daily-figure]');
  if (figureBtn) {
    event.preventDefault();
    openLightbox(figureBtn.dataset.dailyFigure, figureBtn.dataset.figureAlt || '');
    return;
  }
  if (!event.target.closest('[data-daily-other]')) return;
  event.preventDefault();
  dailyShift++;
  renderHomeToday();
});

/* Темы класса — одним списком по номеру темы (9.1, 9.2 … 9.10), как в
   программе, а не кучками по разделам: раздел виден в самой карточке.
   Тема без номера — в конце, в порядке каталога. */
function topicNumberKey(topic) {
  // «9.10. Тема» или «3 Тема», но не «3D фигуры»: после номера — точка или пробел.
  const match = topicTitleOf(topic).match(/^(\d+(?:\.\d+)*)\.?\s/);
  return match ? match[1].split('.').map(Number) : null;
}
function sortTopicsByNumber(topics) {
  const keyed = topics.map((topic, index) => ({ topic, index, key: topicNumberKey(topic) }));
  keyed.sort((a, b) => {
    if (!a.key || !b.key) return (a.key ? -1 : b.key ? 1 : 0) || a.index - b.index;
    for (let i = 0; i < Math.max(a.key.length, b.key.length); i++) {
      const diff = (a.key[i] ?? -1) - (b.key[i] ?? -1);
      if (diff) return diff;
    }
    return a.index - b.index;
  });
  return keyed.map(item => item.topic);
}

/* ── «Учебник» (флаг html.uc, docs/design/uchebnik/PLAN.md) ─────────── */

/* Класс uc стоит в <html> всегда (с этапа 8.1). Ветки «без класса» — старый вид «Начала»,
   их убирает этап 8.2a (docs/design/uchebnik/PLAN-8.md). */
function isUc() { return document.documentElement.classList.contains('uc'); }

/* Раздел программы — цвет переплёта: алгебра, геометрия, статистика.
   Разделы базы (функции, планиметрия…) сведены к трём. */
const UC_SECTIONS = {
  algebra: 'alg', funkcijas: 'alg', trigonometrija: 'alg', 'matematiskais-analizs': 'alg',
  geometrija: 'geo', geometry: 'geo', planimetrija: 'geo', stereometrija: 'geo',
  statistika: 'stat', statistics: 'stat', 'kombinatorika-un-varbutibas': 'stat'
};
const ucSection = topic => UC_SECTIONS[subjectById(topic.subject_id)?.slug] || 'alg';

/* Номер, короткое название главы и вопрос программы. Короткие названия 1–9
   классов — в public/topic-names.js; без записи там название — сам вопрос. */
function ucTopicNames(topic) {
  const full = topicTitleOf(topic);
  const numbered = full.match(/^(\d+(?:\.\d+)*)\.?\s+(.+)$/);
  const num = numbered ? numbered[1] : '';
  const program = numbered ? numbered[2] : full;
  const short = window.MathTasksTopicNames?.[topic.slug]?.[getLang() === 'ru' ? 'ru' : 'lv'] || '';
  // «Cik kopā, cik palika?» — короткое название совпадает с вопросом: второй строкой его не повторяем.
  const same = short && short.toLowerCase() === program.replace(/[?？]\s*$/, '').toLowerCase();
  return { num, title: short || program, program: short && !same ? program : '' };
}

function ucTocRow(topic, showGrade) {
  const tr = window.MathTasks.t || (k => k);
  const { num, title, program } = ucTopicNames(topic);
  const count = taskCount(topic.id);
  const progress = getTopicProgress(topic.id);
  let status = countLabel('topic_tasks', count);
  let cls = '';
  if (!count) status = tr('topic_no_tasks');
  else if (progress.isComplete) { status = tr('topic_state_done'); cls = ' is-ok'; }
  else if (progress.solved) { status = tr('uc_solved_of', { solved: progress.solved, total: progress.total }); cls = ' is-ok'; }
  const second = [showGrade && topic.grade ? gradeLabel(topic.grade) : '', program].filter(Boolean).join(' · ');
  return `<li><a class="uc-toc-row" href="/topic/${encodeURIComponent(topic.slug)}">
    <span class="uc-toc-num">${escapeHtml(num)}</span>
    <span class="uc-toc-body">
      <span class="uc-toc-text"><span class="uc-toc-title">${escapeHtml(title)}</span>${second ? `<span class="uc-toc-program">${escapeHtml(second)}</span>` : ''}</span>
      <span class="uc-toc-dots" aria-hidden="true"></span>
      <span class="uc-toc-status${cls}">${escapeHtml(status)}</span>
    </span>
  </a></li>`;
}

/* Оглавление: главы по разделам, разделы — в порядке первой своей главы
   (у 9 класса сначала геометрия: 9.1 — подобные треугольники). */
function ucTocHtml(topics, showGrade = false) {
  const tr = window.MathTasks.t || (k => k);
  const groups = new Map();
  for (const topic of sortTopicsByNumber(topics)) {
    const section = ucSection(topic);
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section).push(topic);
  }
  return [...groups].map(([section, list]) => `<section class="uc-toc-group sec-${section}">
    <h3 class="uc-toc-head"><span aria-hidden="true"></span>${escapeHtml(tr(`uc_sec_${section}`))}</h3>
    <ol class="uc-toc-list">${list.map(topic => ucTocRow(topic, showGrade)).join('')}</ol>
  </section>`).join('');
}

/* Что показать под заголовком: строка «N глав, M задач» и глава для
   «Продолжить»/«Начать». Считается по каталогу; запоминается, чтобы при
   следующем заходе нарисовать первый экран до каталога, как renderGradeActionsEarly. */
function ucHeroModel(grade) {
  const tr = window.MathTasks.t || (k => k);
  const topics = topicsForGrade(allTopics);
  const total = topics.reduce((sum, topic) => sum + taskCount(topic.id), 0);
  if (!total) return { empty: true, lead: grade ? tr('uc_hero_lead_empty') : '', go: null };
  const place = continuePlace();
  const own = place && (!grade || isTopicInGrade(place.topic, grade)) ? place : null;
  const next = own ? null : sortTopicsByNumber(topics).find(topic => taskCount(topic.id) && !getTopicProgress(topic.id).isComplete);
  const topic = own?.topic || next;
  let go = null;
  /* Класс не выбран и продолжать нечего: «Начать» с главы 1 первого курса в
     списке уводила бы первоклассника и выпускника в одно место — ведём к выбору класса. */
  if (!grade && !own) {
    go = { pick: true, section: 'alg', title: tr('uc_pick_grade'), sub: tr('uc_pick_grade_sub') };
  } else if (topic) {
    const { num, title: name } = ucTopicNames(topic);
    const progress = own?.progress || getTopicProgress(topic.id);
    const sub = own
      ? (num ? tr('uc_chapter_sub', { num, solved: progress.solved, total: progress.total }) : tr('uc_solved_of', { solved: progress.solved, total: progress.total }))
      : (num ? tr('uc_chapter_sub_new', { num, tasks: countLabel('topic_tasks', taskCount(topic.id)) }) : countLabel('topic_tasks', taskCount(topic.id)));
    go = { slug: topic.slug, section: ucSection(topic), title: tr(own ? 'uc_continue' : 'uc_start', { title: name }), sub };
  }
  return { empty: false, lead: tr('uc_hero_lead', { chapters: countLabel('uc_chapters', topics.length), tasks: countLabel('topic_tasks', total) }), go };
}

/* Первый экран: большая цифра класса, заголовок, сколько глав и задач,
   «Продолжить» (или «Начать» с первой незаконченной главы), сет дня и
   «решать все подряд». До загрузки каталога строку и кнопки берём из
   прошлого показа того же класса на том же языке, иначе первый экран
   прыгал бы, когда кнопки переносятся (телефон, длинное название главы). */
function renderUcHero() {
  // Функция объявлена выше места, где её зовут на старте (renderHeadings), — константы держим внутри.
  const UC_DIGITS = { visparigais: 'V', 'matematika-1': 'I', 'matematika-2': 'II' };
  const UC_HERO_KEY = 'math-tasks:uc-hero';
  if (!isUc()) return;
  const digit = document.querySelector('#uc-hero-digit');
  const title = document.querySelector('#uc-hero-title');
  const lead = document.querySelector('#uc-hero-lead');
  const actions = document.querySelector('#uc-hero-actions');
  if (!digit || !title || !lead || !actions) return;
  const tr = window.MathTasks.t || (k => k);
  const grade = selectedGrade;
  // На телефоне закладки — лентой с прокруткой: текущий класс должен быть виден.
  const strip = document.querySelector('#uc-grade-tabs .uc-tabs-inner');
  // Текущая закладка — по aria-pressed: класс is-current снимают стрелки на странице главы (goToCard).
  const current = strip?.querySelector('[aria-pressed="true"]');
  if (strip && current && strip.scrollWidth > strip.clientWidth) {
    strip.scrollLeft = Math.max(0, current.offsetLeft - strip.offsetLeft - 16);
  }
  digit.textContent = grade ? (UC_DIGITS[grade] || String(grade)) : '1–12';
  digit.classList.toggle('is-wide', !grade);
  // Ступень школы красит блок цифры: 1–4, 5–9, старшая школа (Vispārīgais, Matemātika I/II).
  if (!grade) delete digit.dataset.level;
  else digit.dataset.level = typeof grade !== 'number' ? 'secondary' : grade <= 4 ? 'primary' : 'basic';
  title.textContent = !grade ? tr('uc_hero_title_all')
    : typeof grade === 'number' ? tr('uc_hero_title', { grade: gradeLabel(grade) })
      : gradeLabel(grade);

  let model = null;
  if (allTopics.length) {
    model = ucHeroModel(grade);
    try { localStorage.setItem(UC_HERO_KEY, JSON.stringify({ ...model, grade: grade ?? null, lang: getLang() })); } catch {}
  } else {
    try {
      const saved = JSON.parse(localStorage.getItem(UC_HERO_KEY) || 'null');
      if (saved && saved.grade === (grade ?? null) && saved.lang === getLang()) model = saved;
    } catch {}
  }
  if (!model) { lead.textContent = ''; actions.innerHTML = ''; return; }
  lead.textContent = model.lead || '';
  if (model.empty) {
    actions.innerHTML = grade ? `<a class="uc-btn" href="/trainer">${escapeHtml(tr('home_daily_empty_go'))}</a>` : '';
    return;
  }
  const goInner = model.go
    ? `<span class="uc-continue-title">${escapeHtml(model.go.title)}</span>
      <span class="uc-continue-sub">${escapeHtml(model.go.sub)}</span>`
    : '';
  const go = !model.go ? ''
    : model.go.pick
      ? `<button type="button" class="uc-continue sec-${escapeHtml(model.go.section)}" data-uc-pick-grade>${goInner}</button>`
      : `<a class="uc-continue sec-${escapeHtml(model.go.section)}" href="/topic/${encodeURIComponent(model.go.slug)}">${goInner}</a>`;
  actions.innerHTML = go + (grade
    ? `<a class="uc-btn" href="/set">${escapeHtml(tr('nb_set_link'))}</a>
      <a class="uc-solve-all" href="${gradeHref(grade)}/tasks">${escapeHtml(tr('uc_solve_all'))}</a>`
    : '');
  // «Выбери свой класс»: к закладкам классов, фокус — на первую, закладки на миг подсвечены.
  actions.querySelector('[data-uc-pick-grade]')?.addEventListener('click', () => {
    const tabs = document.querySelector('#uc-grade-tabs');
    if (!tabs) return;
    const first = tabs.querySelector('[data-grade-value]');
    // Прокрутка — только если первой закладки не видно (на компьютере закладки рядом с кнопкой).
    first?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    first?.focus({ preventScroll: true });
    tabs.classList.add('is-hint');
    setTimeout(() => tabs.classList.remove('is-hint'), 1600);
  });
}

/* ── «Учебник»: страница главы ─────────────────────────────────────────
   Плашка главы цветом раздела (номер, короткое название, вопрос программы,
   сколько решено, контрольная), параграфы слева, над задачами — «Упражнения»
   и режимы, закладки глав класса за правым обрезом листа. Узлы те же, что у
   «Начал» (#list-title, #list-meta, #list-subtopics, #list-actions); новое —
   номер, обёртка #uc-ex-head и nav#uc-chapter-tabs. resetUcChapterHead
   возвращает всё на место для других видов #view-list. */
function ucChapterMetaHtml(topic, { cw = true } = {}) {
  const tr = window.MathTasks.t || (k => k);
  const prog = getTopicProgress(topic.id);
  const total = prog.total || taskCount(topic.id);
  if (!total) return '';
  return `<div class="uc-ch-progress">
    <p class="uc-ch-solved"><span>${escapeHtml(tr('uc_solved_line', { solved: prog.solved, total }))}</span><span>${prog.percent}%</span></p>
    <span class="uc-ch-bar" aria-hidden="true"><span style="width:${prog.percent}%"></span></span>
    ${cw && total >= MIN_CONTROL_WORK_TASKS ? `<a class="uc-ch-cw" href="/control-work/${encodeURIComponent(topic.slug)}">
      <span class="uc-ch-cw-title">${escapeHtml(tr('cw_badge_short'))}</span>
      <span class="uc-ch-cw-sub">${escapeHtml(tr('uc_cw_sub'))}</span>
    </a>` : ''}
  </div>`;
}

// Большой номер главы в плашке (только для глаз: номер есть и в заголовке, и в пути).
function setUcChapterNum(header, num) {
  let numEl = header.querySelector('.uc-ch-num');
  if (!numEl) {
    numEl = document.createElement('span');
    numEl.className = 'uc-ch-num';
    numEl.setAttribute('aria-hidden', 'true');
    header.prepend(numEl);
  }
  numEl.textContent = num;
  numEl.hidden = !num;
}

function renderUcChapterHead(topic, sub) {
  const tr = window.MathTasks.t || (k => k);
  const viewList = document.querySelector('#view-list');
  const header = viewList?.querySelector('.list-header');
  if (!header) return;
  const section = ucSection(topic);
  viewList.dataset.ucPage = 'topic';
  viewList.classList.remove('sec-alg', 'sec-geo', 'sec-stat');
  viewList.classList.add(`sec-${section}`);

  const { num, title, program } = ucTopicNames(topic);
  setUcChapterNum(header, num);
  // В плашке — глава и на странице параграфа: параграф назван над задачами.
  document.querySelector('#list-title').textContent = title;
  const desc = document.querySelector('#list-description');
  const about = program || (isTopicInGrade(topic, 'visparigais') ? loc(topic, 'description') : '');
  desc.textContent = [about, tr(`uc_sec_${section}`), countLabel('topic_tasks', taskCount(topic.id))].filter(Boolean).join(' · ');
  desc.hidden = false;
  // Прогресс и контрольная — сразу по каталогу, не дожидаясь задач: плашка не меняет высоту.
  document.querySelector('#list-meta').innerHTML = ucChapterMetaHtml(topic);

  let exHead = document.querySelector('#uc-ex-head');
  if (!exHead) {
    exHead = document.createElement('div');
    exHead.id = 'uc-ex-head';
    exHead.className = 'uc-ex-head';
    exHead.innerHTML = '<h2 class="uc-ex-title"></h2>';
    listTasks.before(exHead);
  }
  exHead.append(listActions);
  exHead.querySelector('.uc-ex-title').textContent = sub
    ? `${tr('uc_exercises')} · § ${[subtopicCode(sub, topic), loc(sub, 'title')].filter(Boolean).join(' ')}`
    : tr('uc_exercises');
  /* Параграфы и строка режимов — тоже сразу, по указателю задач из каталога:
     иначе они появлялись после загрузки задач и сдвигали лист (на телефоне
     путь и закладки глав уезжали вниз, CLS 0,79). Задачи потом перерисуют
     строку режимов тем же кодом. */
  renderSubtopicNav(topic, sub?.id);
  /* Пока задачи не пришли, строка режимов только держит место: её кнопки
     работали бы с задачами прошлой страницы (печать, фильтр, сортировка).
     inert снимает renderPrintActions с настоящими задачами. При смене языка
     задачи этой страницы уже загружены — строку не трогаем. */
  const loaded = currentTopicTasks.length > 0
    && currentTopicTasks.every(task => (sub ? task.subtopic_id === sub.id : task.topic_id === topic.id));
  const ids = sub
    ? publishedTaskRows.filter(row => row.subtopic_id === sub.id).map(row => row.id)
    : (topicTasksMap.get(topic.id) || []);
  if (!loaded && ids.length) {
    renderPrintActions(ids.map(id => ({ id })));
    listActions.inert = true;
  }
  renderUcChapterTabs(topic);
}

function resetUcChapterHead() {
  const viewList = document.querySelector('#view-list');
  if (!viewList) return;
  delete viewList.dataset.ucPage;
  viewList.classList.remove('sec-alg', 'sec-geo', 'sec-stat');
  listActions.inert = false;
  viewList.querySelector('.list-header .uc-ch-num')?.remove();
  const exHead = document.querySelector('#uc-ex-head');
  if (exHead) {
    viewList.querySelector('.list-header')?.append(listActions);
    exHead.remove();
  }
  const tabs = document.querySelector('#uc-chapter-tabs');
  if (tabs) { tabs.innerHTML = ''; tabs.hidden = true; }
}

/* ── «Учебник»: страница задачи ────────────────────────────────────────
   Тот же лист, что у главы: плашка цветом раздела — номер главы, ссылки на
   главу и параграф, «Задача №N», сколько решено в главе; под ней доска и
   колонка «Помощь», закладки глав — за правым обрезом. Первый раз плашка
   ставится по каталогу до запроса задачи (заголовок — «Задача» без номера),
   второй — с номером: высота не меняется, лист не прыгает. */
function renderUcTaskHead(topic, subId, title) {
  const viewList = document.querySelector('#view-list');
  const header = viewList?.querySelector('.list-header');
  if (!header) return;
  viewList.dataset.ucPage = 'task';
  document.querySelector('#list-title').textContent = title;
  if (!topic) {
    // Задачи нет в каталоге: плашка без главы — без остатков прошлой страницы.
    viewList.classList.remove('sec-alg', 'sec-geo', 'sec-stat');
    header.querySelector('.uc-ch-num')?.remove();
    document.querySelector('#list-description').hidden = true;
    document.querySelector('#list-meta').innerHTML = '';
    return;
  }
  viewList.classList.remove('sec-alg', 'sec-geo', 'sec-stat');
  viewList.classList.add(`sec-${ucSection(topic)}`);
  const { num, title: chapterTitle } = ucTopicNames(topic);
  setUcChapterNum(header, num);
  const sub = subId ? allSubtopics.find(s => s.id === subId) : null;
  const subLabel = sub ? ['§', subtopicCode(sub, topic), loc(sub, 'title')].filter(Boolean).join(' ') : '';
  const desc = document.querySelector('#list-description');
  desc.innerHTML = `<span class="uc-task-where"><a href="/topic/${encodeURIComponent(topic.slug)}">${escapeHtml([num, chapterTitle].filter(Boolean).join(' '))}</a>${sub
    ? ` · <a href="/subtopic/${encodeURIComponent(sub.slug)}">${escapeHtml(subLabel)}</a>` : ''}</span>`;
  desc.hidden = false;
  document.querySelector('#list-meta').innerHTML = ucChapterMetaHtml(topic, { cw: false });
  renderUcChapterTabs(topic);
}

/* Параграфы главы: номер, название, сколько решено из скольких. */
function ucParagraphsHtml(topic, list, activeId) {
  const tr = window.MathTasks.t || (k => k);
  const solved = new Set(getSolvedTasks());
  const solvedBySub = new Map();
  publishedTaskRows.forEach(({ id, subtopic_id: subId }) => {
    if (subId && solved.has(Number(id))) solvedBySub.set(subId, (solvedBySub.get(subId) || 0) + 1);
  });
  const all = `<li><a class="uc-par uc-par-all" href="/topic/${encodeURIComponent(topic.slug)}"${activeId ? '' : ' aria-current="page"'}>
    <span class="uc-par-text">${escapeHtml(tr('uc_pars_all'))}</span><span class="uc-par-count">${taskCount(topic.id)}</span>
  </a></li>`;
  const rows = list.map(s => {
    const count = subtopicCounts.get(s.id) || 0;
    const code = subtopicCode(s, topic);
    return `<li><a class="uc-par${count ? '' : ' is-empty'}" href="/subtopic/${encodeURIComponent(s.slug)}"${s.id === activeId ? ' aria-current="page"' : ''}>
      <span class="uc-par-num">${code ? `§ ${escapeHtml(code)}` : ''}</span>
      <span class="uc-par-text">${escapeHtml(loc(s, 'title'))}</span>
      <span class="uc-par-count">${count ? `${solvedBySub.get(s.id) || 0}/${count}` : '0'}</span>
    </a></li>`;
  }).join('');
  return `<h2 class="uc-pars-title">${escapeHtml(tr('uc_pars'))}</h2><ol class="uc-pars">${all}${rows}</ol>`;
}

/* Закладки глав класса за правым обрезом листа, цветом раздела. */
function renderUcChapterTabs(topic) {
  const nav = document.querySelector('#uc-chapter-tabs');
  if (!nav) return;
  const tr = window.MathTasks.t || (k => k);
  const chapters = topic.grade ? sortTopicsByNumber(allTopics.filter(t => isTopicInGrade(t, topic.grade))) : [];
  if (chapters.length < 2) { nav.innerHTML = ''; nav.hidden = true; return; }
  nav.setAttribute('aria-label', `${tr('uc_chapter_label')}: ${gradeLabel(topic.grade)}`);
  nav.innerHTML = `<div class="uc-tabs-inner"><span class="uc-tabs-label">${escapeHtml(tr('uc_chapter_label'))}</span>${chapters.map(t => {
    const { num, title } = ucTopicNames(t);
    const label = escapeHtml([num, title].filter(Boolean).join(' ')).replace(/"/g, '&quot;');
    return `<a class="uc-ch-tab sec-${ucSection(t)}" href="/topic/${encodeURIComponent(t.slug)}" title="${label}"${t.id === topic.id ? ' aria-current="page"' : ''}>${escapeHtml(num || title)}</a>`;
  }).join('')}</div>`;
  nav.hidden = false;
  // На телефоне закладки — лентой: текущая глава должна быть видна.
  const strip = nav.firstElementChild;
  const current = strip.querySelector('[aria-current="page"]');
  if (current && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = Math.max(0, current.offsetLeft - strip.offsetLeft - 16);
  // У Mat. I 22 главы: столбец закладок прокручивается, текущая не должна прятаться внизу.
  if (current && strip.scrollHeight > strip.clientHeight) strip.scrollTop = Math.max(0, current.offsetTop - strip.offsetTop - strip.clientHeight / 2);
}

function renderUcToc() {
  const tr = window.MathTasks.t || (k => k);
  const topics = topicsForGrade(allTopics);
  topicsElement.innerHTML = topics.length
    ? ucTocHtml(selectedGrade ? topics : popularTopics(topics), !selectedGrade)
    : `<p class="empty-state">${escapeHtml(selectedGrade ? tr('empty_topics_grade', { grade: gradeLabel(selectedGrade) }) : tr('empty_topics'))}</p>`;
  // «Все классы» нужна только тогда, когда класс выбран.
  document.querySelector('#view-home .uc-all-grades')?.toggleAttribute('hidden', !selectedGrade);
}

async function loadHome() {
  renderGradeActions();
  renderHomeToday();
  const topics = topicsForGrade(allTopics);
  if (isUc()) {
    renderUcHero();
    renderUcToc();
    renderHomeInsights();
    return;
  }
  topicsElement.innerHTML = topics.length
    ? (selectedGrade
      ? sortTopicsByNumber(topics).map((topic, index) => topicCard(topic, index, false)).join('')
      : popularTopics(topics).map((topic, index) => topicCard(topic, index, true)).join(''))
    : `<p class="empty-state">${escapeHtml(selectedGrade
      ? (window.MathTasks.t || (k => k))('empty_topics_grade', { grade: gradeLabel(selectedGrade) })
      : (window.MathTasks.t || (k => k))('empty_topics'))}</p>`;

  // «Новые задачи» убраны: их место заняли задача дня и карточки ниже.
  renderHomeInsights();
}

/* ── Главная: слабые места, контрольные, экзамен ─────────────────── */

/* Слабое место — тема, где у ученика больше всего неверных попыток.
   Считаем по счётчику ошибок в браузере: верная попытка — по одной на
   решённую задачу. Разобрать предлагаем то, что с ошибкой и ещё не решено. */
function weakSpot() {
  const wrong = getWrongAttemptCounts();
  const solved = new Set(getSolvedTasks());
  const topicOfTask = new Map(publishedTaskRows.map(row => [row.id, row.topic_id]));
  const byTopic = new Map();
  for (const [id, count] of Object.entries(wrong)) {
    const misses = Number(count) || 0;
    const topicId = topicOfTask.get(Number(id));
    if (!misses || !topicId) continue;
    const row = byTopic.get(topicId) || { wrong: 0, tasks: [] };
    row.wrong += misses;
    row.tasks.push(Number(id));
    byTopic.set(topicId, row);
  }
  let worst = null;
  for (const [topicId, row] of byTopic) {
    if (!worst || row.wrong > worst.wrong) worst = { topicId, ...row };
  }
  const topic = worst ? allTopics.find(item => item.id === worst.topicId) : null;
  if (!topic) return null;
  const solvedCount = worst.tasks.filter(id => solved.has(id)).length;
  return {
    topic,
    wrong: worst.wrong,
    attempts: worst.wrong + solvedCount,
    toReview: worst.tasks.length - solvedCount
  };
}

/* Экзамен по контексту класса. Цифры — со страницы пробных экзаменов:
   основная школа — 105 + 75 минут; Vispārīgais и Optimālais — 135 + 105;
   Augstākais — 135 + 120 (части, баллы и время — в EXAM_KINDS). */
function homeExamKind() {
  if (selectedGrade === 'matematika-1' || selectedGrade === 10 || selectedGrade === 11) return 'opt';
  if (selectedGrade === 'matematika-2' || selectedGrade === 12) return 'augst';
  if (selectedGrade === 'visparigais') return 'visp';
  return 'pamat';
}

function renderHomeInsights() {
  const box = document.querySelector('#home-insights');
  if (!box) return;
  const tr = window.MathTasks.t || (k => k);
  const card = (kind, label, body, href, go) => `<article class="home-insight is-${kind}">
      <span class="home-insight-label">${escapeHtml(label)}</span>
      <p>${body}</p>
      <a class="home-insight-go" href="${href}">${escapeHtml(go)}</a>
    </article>`;

  const weak = weakSpot();
  const weakCard = weak
    ? card('weak', tr('home_weak_title'),
      `${escapeHtml(tr('home_weak_before'))} <b>${escapeHtml(topicTitleOf(weak.topic))}</b>: ${escapeHtml(tr('home_weak_after', { wrong: weak.wrong, attempts: weak.attempts }))}`,
      `/topic/${encodeURIComponent(weak.topic.slug)}`,
      weak.toReview ? tr('home_weak_go', { count: weak.toReview }) : tr('home_weak_repeat'))
    : card('weak', tr('home_weak_title'), escapeHtml(tr('home_weak_empty')), '/tasks', tr('home_weak_empty_go'));

  const cwTopics = topicsForGrade(allTopics).filter(topic => (taskCounts.get(topic.id) || 0) >= MIN_CONTROL_WORK_TASKS).length;
  // «Готово тем: 0» ничего не даёт — у класса без контрольных карточки нет.
  const cwCard = cwTopics || !selectedGrade
    ? card('cw', tr('home_cw_title'), escapeHtml(tr('home_cw_text', { count: cwTopics })), '/control-works', tr('home_cw_go'))
    : '';

  /* Экзамен основной школы — забота 7–9 классов и старше. Младшим вместо
     него тренажёр устного счёта: он работает и там, где задач ещё нет. */
  const young = typeof selectedGrade === 'number' && selectedGrade < 7;
  const exam = homeExamKind();
  const examCard = young
    ? card('trainer', tr('home_trainer_title'), escapeHtml(tr('home_trainer_text')), '/trainer', tr('home_trainer_go'))
    : card('exam', tr(`home_exam_title_${exam}`), escapeHtml(tr(`home_exam_text_${exam}`)), `/exam/${exam}`, tr('home_exam_go'));

  box.innerHTML = weakCard + cwCard + examCard;
  box.classList.toggle('is-two', !cwCard);
  box.hidden = false;
}

/* ── Виды и заголовок списка ──────────────────────────────────────── */

let currentView = null;
function showView(name) {
  document.documentElement.classList.remove('boot-sub');
  viewHome.hidden = name !== 'home';
  viewList.hidden = name !== 'list';
  viewAbout.hidden = name !== 'about';
  if (viewPrivacy) viewPrivacy.hidden = name !== 'privacy';
  if (viewControlWork) viewControlWork.hidden = name !== 'control-work';
  if (viewControlWorks) viewControlWorks.hidden = name !== 'control-works';
  if (viewProgress) viewProgress.hidden = name !== 'progress';
  // Прокручиваем только при смене вида: иначе поиск дёргал бы страницу на каждой букве.
  if (currentView !== name) window.scrollTo(0, 0);
  currentView = name;
}

function fillListHeader({ crumbs, title, description = '', meta = '' }) {
  document.querySelector('#list-breadcrumb').innerHTML = crumbs
    .map(([label, href]) => (href ? `<a href="${href}">${escapeHtml(label)}</a>` : `<span>${escapeHtml(label)}</span>`))
    .join('<span class="crumb-sep">/</span>');
  document.querySelector('#list-title').textContent = title;
  const descriptionElement = document.querySelector('#list-description');
  descriptionElement.textContent = description;
  descriptionElement.hidden = !description;
  document.querySelector('#list-meta').innerHTML = meta;
  /* «Учебник»: поиск, сет дня, закладки, теги, все задачи, раздел и «не
     найдено» — на листе, как глава (uchebnik.css, раздел 17). Глава и
     задача сразу после этого ставят свой вид — topic и task. Метка «Начал»
     topic даёт задачам те же доски, что в главе (мел, рамка, кнопки). */
  const viewList = document.querySelector('#view-list');
  if (isUc() && viewList && !viewList.dataset.ucPage) {
    viewList.dataset.ucPage = 'list';
    viewList.dataset.nbPage ||= 'topic';
  }
}

/* Шапка страницы темы или подтемы. Вынесена из showTopic/showSubtopic:
   при смене языка её надо собрать заново, не перезагружая задачи. */
function fillTopicHeader(topic, sub = null) {
  const tr = window.MathTasks.t || (k => k);
  const subject = subjectById(topic.subject_id);
  const topicTitle = topicTitleOf(topic);
  const title = sub ? subtopicTitle(sub, topic) : topicTitle;

  const crumbs = [[tr('nav_home'), '/']];
  if (topic.grade) crumbs.push([gradeLabel(topic.grade), gradeHref(topic.grade)]);
  if (subject) crumbs.push([loc(subject, 'title'), `/subject/${encodeURIComponent(subject.slug)}`]);
  if (sub) {
    crumbs.push([topicTitle, `/topic/${encodeURIComponent(topic.slug)}`]);
    crumbs.push([loc(sub, 'title'), null]);
  } else {
    crumbs.push([topicTitle, null]);
  }

  fillListHeader({
    crumbs,
    title,
    // У тем общего уровня официальные названия прикладные («Skaitliskie aprēķini dzīves darbībā»),
    // поэтому под заголовком показываем математическое содержание темы. У остальных курсов — скрыто (be2cda5).
    description: !sub && isTopicInGrade(topic, 'visparigais') ? (loc(topic, 'description') || '') : '',
    meta: topic.grade ? `<span class="grade-badge">${gradeLabel(topic.grade)}</span>` : ''
  });
  const description = sub
    ? metaText('meta_subtopic_desc', { subtopic: loc(sub, 'title') })
    : (loc(topic, 'description') || metaText('meta_topic_desc', { topic: topicTitle }));
  setMeta(topic.grade ? `${title}, ${gradeLabel(topic.grade)}` : title, description);
  if (isUc()) renderUcChapterHead(topic, sub);
}

// Каждый список сам решает, что ему нужно; остальные контейнеры гасим.
function resetListBlocks() {
  // Вид страницы для оформления «Начала»: task — доска с одной задачей, topic — страница темы.
  const viewList = document.querySelector('#view-list');
  if (viewList) { delete viewList.dataset.nbPage; delete viewList.dataset.nbSet; }
  resetUcChapterHead();
  document.querySelector('#nb-set-strip')?.remove();
  document.querySelector('#nb-set-done')?.remove();
  document.querySelector('#similar-tasks')?.remove();
  renderTopicCards(listTopics, []);
  renderTopicGroups(listGroups, []);
  listTasks.innerHTML = '';
  listAnchors.hidden = true;
  listAnchors.innerHTML = '';
  if (listSubtopics) { listSubtopics.hidden = true; listSubtopics.innerHTML = ''; }
  listActions.hidden = true;
  listActions.innerHTML = '';
  const cwSlot = document.querySelector('#topic-control-work-slot');
  if (cwSlot) {
    cwSlot.hidden = true;
    cwSlot.innerHTML = '';
  }
  document.querySelector('#task-nav')?.remove();
}

const gradeCrumb = () => (selectedGrade ? [gradeLabel(selectedGrade), gradeHref(selectedGrade)] : [(window.MathTasks?.t ? window.MathTasks.t('all_grades') : 'Все классы'), '/']);

/* ── Страница класса ──────────────────────────────────────────────── */

async function showGradePage(rawGrade) {
  const grade = parseGradeValue(rawGrade);
  if (!grade) {
    applyGrade(null);
    showView('home');
    setMeta('', metaText('meta_home_desc'));
    await loadHome();
    return;
  }
  if (selectedGrade !== grade) {
    applyGrade(grade);
  }
  showView('home');
  const label = gradeLabel(grade);
  setMeta(metaText('meta_grade_title', { grade: label }), metaText('meta_grade_desc', { grade: label }));
  await loadHome();
}

/* ── Страница раздела ─────────────────────────────────────────────── */

function getTopicGradeBucket(t) {
  if (t.slug && t.slug.startsWith('visp-')) return 10;
  if (t.slug && t.slug.startsWith('opt-')) return 11;
  if (t.slug && t.slug.startsWith('augst-')) return 12;
  const num = Number(t.grade);
  if ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(num)) return num;
  if (t.grade === 'visparigais') return 10;
  if (t.grade === 'matematika-1') return 11;
  if (t.grade === 'matematika-2') return 12;
  return 1;
}

function getGradeBucketHeader(bucket) {
  const tr = window.MathTasks.t || (k => k);
  if (bucket >= 1 && bucket <= 8) {
    return {
      title: tr(`grade_${bucket}`) || tr('grade_N', { n: bucket }) || `${bucket}. klase`,
      bullet: '•',
      badge: null,
      badgeClass: ''
    };
  }
  if (bucket === 9) {
    return {
      title: tr('grade_9') || '9. klase',
      bullet: '•',
      badge: tr('track_9_desc') || '9. klases valsts eksāmens',
      badgeClass: 'gold'
    };
  }
  if (bucket === 10) {
    return {
      title: tr('grade_visparigais') || 'Vispārīgais līmenis (10. klase)',
      bullet: '•',
      badge: tr('track_visp_desc') || 'Pamatkurss',
      badgeClass: 'teal'
    };
  }
  if (bucket === 11) {
    return {
      title: tr('grade_matematika_1') || 'Optimālais līmenis — Matemātika I',
      bullet: '•',
      badge: tr('track_opt_desc') || '10.–11. klase • Centralizētais eksāmens',
      badgeClass: 'blue'
    };
  }
  if (bucket === 12) {
    return {
      title: tr('grade_matematika_2') || 'Augstākais līmenis — Matemātika II',
      bullet: '•',
      badge: tr('track_augst_desc') || '12. klase • Padziļinātais kurss',
      badgeClass: 'purple'
    };
  }
  return { title: `${bucket}. klase`, bullet: '•', badge: null, badgeClass: '' };
}

function showSubject(slug) {
  showView('list');
  resetListBlocks();
  const subject = subjects.find(item => item.slug === slug);
  const tr = window.MathTasks.t || (k => k);
  if (!subject) {
    fillListHeader({ crumbs: [[tr('nav_home'), '/']], title: tr('meta_not_found_subject'), description: tr('not_found_subject_desc') });
    setMeta(metaText('meta_not_found_subject'));
    return;
  }
  const allSubjectTopics = allTopics.filter(topic => topic.subject_id === subject.id);
  const title = loc(subject, 'title');

  fillListHeader({
    crumbs: [[tr('nav_home'), '/'], [title, null]],
    title: `${subjectIcon(subject)} ${title}`,
    description: tr('topics_per_grade_subtitle') || 'Все темы раздела по классам и курсам',
    meta: `<span class="search-count">${allSubjectTopics.length} ${tr('topics_heading').toLowerCase()}</span>`
  });
  setMeta(title, metaText('meta_subject_desc', { subject: title }));

  // Всегда отображаем все классы раздела:
  // "Раздел"
  // • 1 класс -> темы
  // • 2 класс -> темы
  // ...
  const BUCKETS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const groupedBuckets = [];

  for (const b of BUCKETS) {
    const bTopics = allSubjectTopics.filter(t => getTopicGradeBucket(t) === b);
    if (bTopics.length > 0) {
      bTopics.sort((a, b) => (a.position || 0) - (b.position || 0));
      groupedBuckets.push({
        bucket: b,
        header: getGradeBucketHeader(b),
        topics: bTopics
      });
    }
  }

  if (!groupedBuckets.length) {
    listTasks.innerHTML = `<p class="empty-state">${tr('course_no_topics_yet')}</p>`;
    return;
  }

  // Навигация быстрого перехода по классам раздела (якоря)
  if (groupedBuckets.length > 1) {
    listAnchors.hidden = false;
    listAnchors.innerHTML = `
      <span class="topic-anchors-label">${tr('grade_label')}:</span>
      <div class="grade-jump-bar">
        ${groupedBuckets.map(({ bucket, header, topics }) => `
          <a class="grade-jump-chip" href="#grade-sec-${bucket}">
            <span>${header.title.split('(')[0].trim()}</span>
            <span class="jump-chip-count">${topics.length}</span>
          </a>
        `).join('')}
      </div>
    `;
  }

  // Группы по классам
  listGroups.hidden = false;
  listGroups.innerHTML = groupedBuckets.map(({ bucket, header, topics: gTopics }) => `
    <section class="subject-grade-section" id="grade-sec-${bucket}">
      <div class="subject-grade-header">
        <div class="grade-header-left">
          <span class="grade-bullet">•</span>
          <h2 class="grade-header-title">${escapeHtml(header.title)}</h2>
          ${header.badge ? `<span class="grade-header-badge badge-${header.badgeClass}">${escapeHtml(header.badge)}</span>` : ''}
        </div>
        <span class="grade-topics-count">${gTopics.length} ${tr('topics_heading').toLowerCase()}</span>
      </div>
      <div class="topic-grid">
        ${gTopics.map((t, idx) => topicCard(t, idx, false)).join('')}
      </div>
    </section>
  `).join('');
}

/* ── Якоря и печать внутри темы ───────────────────────────────────── */

/* Разбор темы читают подряд и возвращаются к нужному номеру, поэтому список
   номеров сверху экономит прокрутку. При двух задачах он бесполезен. */
/* ── Подтемы ──────────────────────────────────────────────────────── */

const subtopicsOf = topicId => subtopicsByTopic.get(topicId) || [];
const subtopicBySlug = slug => allSubtopics.find(s => s.slug === slug);
/* В базе код подтемы всегда полный («10.5.1»), а показываем его так же,
   как номер темы: в старшей школе без служебной десятки. */
const subtopicCode = (sub, topic) => {
  const grade = topic?.grade ?? allTopics.find(t => t.id === sub?.topic_id)?.grade;
  return window.MathTasksLib?.formatSubtopicCode
    ? window.MathTasksLib.formatSubtopicCode(sub?.code, grade)
    : (sub?.code || '');
};
const subtopicTitle = (s, topic) => {
  const code = subtopicCode(s, topic);
  return `${code ? code + '. ' : ''}${loc(s, 'title')}`;
};

const formatSubtopicSummary = (subCount, taskCount, lang = 'ru') => {
  return window.MathTasksLib?.formatSubtopicSummary
    ? window.MathTasksLib.formatSubtopicSummary(subCount, taskCount, lang)
    : `${subCount} • ${taskCount}`;
};

/* От скольки подтем панель рисуется сеткой, а не чипами в одну-две строки */
const SUBTOPIC_GRID_MIN = 7;

/* Компактная, элегантная и выразительная панель подтем (Skola2030) */
function renderSubtopicNav(topic, activeSubtopicId = null) {
  if (!listSubtopics) return;
  const list = subtopicsOf(topic.id);
  if (!list.length) { listSubtopics.hidden = true; listSubtopics.innerHTML = ''; return; }
  if (isUc()) {
    // Лента параграфов (до 1099 px) после перерисовки остаётся на месте; в первый раз — к текущему.
    const prevScroll = listSubtopics.querySelector('.uc-pars')?.scrollLeft;
    listSubtopics.innerHTML = ucParagraphsHtml(topic, list, activeSubtopicId);
    listSubtopics.hidden = false;
    const strip = listSubtopics.querySelector('.uc-pars');
    const current = strip?.querySelector('[aria-current="page"]');
    if (strip && strip.scrollWidth > strip.clientWidth) {
      strip.scrollLeft = prevScroll ?? Math.max(0, (current?.offsetLeft || 0) - strip.offsetLeft - 16);
    }
    return;
  }
  const tr = window.MathTasks.t || (k => k);
  const total = taskCounts.get(topic.id) || 0;

  const isAllActive = !activeSubtopicId;

  const allPill = `<a class="subtopic-pill subtopic-pill-all${isAllActive ? ' active' : ''}" href="/topic/${encodeURIComponent(topic.slug)}"${isAllActive ? ' aria-current="page"' : ''}>
    <span class="subtopic-pill-title">${escapeHtml(tr('subtopic_all'))}</span>
    <span class="subtopic-pill-count">${total}</span>
  </a>`;

  const pills = list.map(s => {
    const count = subtopicCounts.get(s.id) || 0;
    const isActive = s.id === activeSubtopicId;
    const code = subtopicCode(s, topic);
    return `<a class="subtopic-pill${isActive ? ' active' : ''}${count ? '' : ' empty'}" href="/subtopic/${encodeURIComponent(s.slug)}" title="${escapeHtml(subtopicTitle(s, topic))}"${isActive ? ' aria-current="page"' : ''}>
      <span class="subtopic-pill-code">${escapeHtml(code)}</span>
      <span class="subtopic-pill-title">${escapeHtml(loc(s, 'title'))}</span>
      <span class="subtopic-pill-count">${count}</span>
    </a>`;
  }).join('');

  if (list.length < SUBTOPIC_GRID_MIN) {
    listSubtopics.innerHTML = `<div class="subtopic-pills">${allPill}${pills}</div>`;
    listSubtopics.hidden = false;
    return;
  }

  // Подтем много (Vispārīgais: 11–13): чипы в 4 ряда выглядят кучей, поэтому — сетка
  // из ровных карточек. На странице подтемы она свёрнута до строки с текущей подтемой,
  // чтобы задачи не уезжали вниз; на узком экране свёрнута и на странице темы.
  const active = list.find(s => s.id === activeSubtopicId);
  const narrow = window.innerWidth > 0 && window.innerWidth <= 720;
  const open = isAllActive && !narrow;
  const current = active
    ? `<span class="subtopic-menu-current"><span class="subtopic-pill-code">${escapeHtml(subtopicCode(active, topic))}</span><span class="subtopic-menu-current-title">${escapeHtml(loc(active, 'title'))}</span></span>`
    : '';
  listSubtopics.innerHTML = `<details class="subtopic-menu"${open ? ' open' : ''}>
    <summary class="subtopic-menu-summary">
      <span class="subtopic-menu-label">${escapeHtml(tr('subtopics_nav'))}</span>
      <span class="subtopic-menu-total">${list.length}</span>${current}
    </summary>
    <div class="subtopic-pills subtopic-pills-grid">${allPill}${pills}</div>
  </details>`;
  listSubtopics.hidden = false;
}

/* Страница одной подтемы: тот же список задач, что и у темы, но суженный
   до одной подтемы. Всё управление списком (сортировка, режимы, печать)
   работает как есть — меняется только набор задач. */
async function showSubtopic(slug) {
  showView('list');
  resetListBlocks();
  const tr = window.MathTasks.t || (k => k);
  const sub = subtopicBySlug(slug);
  const topic = sub ? allTopics.find(t => t.id === sub.topic_id) : null;
  if (!sub || !topic) {
    currentActiveTopic = null;
    fillListHeader({ crumbs: [[tr('nav_home'), '/']], title: tr('subtopic_not_found'), description: '' });
    setMeta(tr('subtopic_not_found'));
    renderSidebar();
    return;
  }
  currentActiveTopic = topic;
  currentSubtopic = sub;
  if (topic.grade && selectedGrade !== topic.grade) applyGrade(topic.grade);
  else renderSidebar();

  fillTopicHeader(topic, sub);
  /* Подтема оформлена как тема: задачи на досках (nachala.css, #view-list[data-nb-page="topic"]).
     Метку ставит renderTopicHeaderMeta, а на подтеме она не вызывается — без неё задачи шли
     голым списком (30.11.2026). */
  document.querySelector('#view-list').dataset.nbPage = 'topic';

  renderSubtopicNav(topic, sub.id);
  listTasks.innerHTML = `<p class="empty-state">${tr('state_loading_tasks')}</p>`;
  const { data, error } = await db.from('tasks').select(TASK_SELECT)
    .eq('is_published', true).eq('subtopic_id', sub.id)
    .order('position').order('created_at', { ascending: true });
  if (error) { listTasks.innerHTML = `<p class="empty-state">${tr('err_load_tasks')}</p>`; return; }

  const tasks = data || [];
  subtopicCounts.set(sub.id, tasks.length);
  currentTopicTasks = tasks;
  filterOnlyUnsolved = false;
  currentTasksSort = 'default';
  shuffledTopicTasks = null;
  currentListEmptyText = tr('subtopic_empty');
  renderCurrentTopicTasks();
}

/* Полосу номеров над списком убрали (по образцу): в списке номер стоит на
   каждой карточке, в виде «по одной» есть карта темы, в тренажёре номера
   на плитках. */
function renderTopicAnchors() {
  listAnchors.hidden = true;
  listAnchors.innerHTML = '';
}

/* ── Лист для печати ──────────────────────────────────────────────
   Раньше печаталось ровно то, что на экране. Учителю этого мало: нужна
   выборка из темы, разные варианты для соседей по парте, место для
   решения и ключ с ответами отдельно от листа ученика. Поэтому лист
   собирается в отдельный контейнер #print-sheet, а на бумагу уходит
   только он. */
const PRINT_COUNTS = [0, 5, 10, 20, 30];
const PRINT_CONTENTS = ['blank', 'key', 'full'];
const PRINT_SPACES = ['none', 'lines', 'half'];
const PRINT_VARIANTS = [1, 2, 4];
const PRINT_ORDERS = ['topic', 'shuffle', 'diff_asc', 'subtopic'];
let printOptions = { count: 0, content: 'blank', space: 'none', variants: 1, order: 'topic', from: null, to: null, fields: true };
let printableTasks = [];
/* Готовый набор (Н11): контрольная, экзамен, собранная работа. Задачи в
   нём заданы — диапазона, количества и порядка в диалоге нет, остаются
   «что на листе», место для решения, варианты и поля для имени. */
let printContext = { title: '', subtitle: '', fixed: false };

// Задачи с учётом диапазона «с какой по какую» — на них и считается лист.
function printRangeTasks() {
  const { from, to } = printOptions;
  if (!from && !to) return printableTasks;
  /* Границы — те самые номера, что напечатаны на карточках. Раньше резалось
     по месту в списке, и «с 31 по 40» в теме с номерами 1, 2, 31, 32 … брало
     совсем другие задачи. */
  const start = from ?? -Infinity;
  const end = to ?? Infinity;
  const low = Math.min(start, end);
  const high = Math.max(start, end);
  const picked = printableTasks.filter((task, index) => {
    const number = taskNumber(task, index);
    return number >= low && number <= high;
  });
  /* Номеров в этом промежутке может не оказаться вовсе (после «Вперемешку»
     или фильтра): тогда честнее отдать пустой список, чем чужие задачи. */
  return picked;
}

function chipHtml(name, value, active, label) {
  return `<button type="button" class="print-chip${active ? ' is-active' : ''}" data-print-${name}="${value}" aria-pressed="${active}">${escapeHtml(label)}</button>`;
}

function renderPrintDialog() {
  const tr = window.MathTasks.t || (k => k);
  const total = printRangeTasks().length;

  const from = document.querySelector('#print-from');
  const to = document.querySelector('#print-to');
  // В подсказке полей — границы всей темы, чтобы не гадать, сколько задач.
  if (from) {
    from.max = String(printableTasks.length);
    from.placeholder = '1';
    if (from.value !== (printOptions.from ?? '')) from.value = printOptions.from ?? '';
  }
  if (to) {
    to.max = String(printableTasks.length);
    to.placeholder = String(printableTasks.length);
    if (to.value !== (printOptions.to ?? '')) to.value = printOptions.to ?? '';
  }

  const counts = document.querySelector('#print-count-chips');
  if (counts) {
    // Показываем только те размеры, которые в теме наберутся.
    counts.innerHTML = PRINT_COUNTS
      .filter(n => n === 0 || n < total)
      .map(n => chipHtml('count', n, printOptions.count === n, n === 0 ? `${tr('print_count_all')} (${total})` : String(n)))
      .join('');
  }
  const contents = document.querySelector('#print-content-chips');
  if (contents) {
    contents.innerHTML = PRINT_CONTENTS
      .map(mode => chipHtml('content', mode, printOptions.content === mode, tr(`print_content_${mode}`)))
      .join('');
  }
  const orders = document.querySelector('#print-order-chips');
  if (orders) {
    orders.innerHTML = PRINT_ORDERS
      .map(mode => chipHtml('order', mode, printOptions.order === mode, tr(`print_order_${mode}`)))
      .join('');
  }
  const spaces = document.querySelector('#print-space-chips');
  if (spaces) {
    spaces.innerHTML = PRINT_SPACES
      .map(mode => chipHtml('space', mode, printOptions.space === mode, tr(`print_space_${mode}`)))
      .join('');
  }
  // С решениями на листе место для решения не нужно — поле прячем.
  const spaceField = document.querySelector('#print-space-field');
  if (spaceField) spaceField.hidden = printOptions.content === 'full';

  const variants = document.querySelector('#print-variant-chips');
  if (variants) {
    variants.innerHTML = PRINT_VARIANTS
      .map(n => chipHtml('variants', n, printOptions.variants === n, String(n)))
      .join('');
  }
  const fields = document.querySelector('#print-fields');
  if (fields) fields.checked = printOptions.fields;
}

function openPrintDialog(tasks, context = {}) {
  printableTasks = Array.isArray(tasks) ? tasks : [];
  printContext = { title: context.title || '', subtitle: context.subtitle || '', fixed: Boolean(context.fixed) };
  // Диапазон от прошлой темы к новой не относится.
  printOptions.from = null;
  printOptions.to = null;
  if (printContext.fixed) {
    printOptions.count = 0;
    printOptions.order = 'topic';
  }
  if (printOptions.count >= printableTasks.length) printOptions.count = 0;
  for (const id of ['#print-range-field', '#print-count-field', '#print-order-field']) {
    const field = document.querySelector(id);
    if (field) field.hidden = printContext.fixed;
  }
  renderPrintDialog();
  document.querySelector('#print-dialog')?.showModal();
}

function printSheetTitle() {
  const tr = window.MathTasks.t || (k => k);
  if (printContext.title) return printContext.title;
  if (currentSubtopic) return `${topicTitleOf(currentActiveTopic)} · ${loc(currentSubtopic, 'title')}`;
  if (currentActiveTopic) return topicTitleOf(currentActiveTopic);
  return tr('meta_all_tasks_title') || 'MathTasks';
}

function printTaskHtml(task, index, options) {
  const taskTitle = taskTitleText(task);
  const figure = task.condition_image
    ? `<img class="print-figure" src="${imageUrl(task.condition_image)}" alt="${escapeHtml(taskTitle)}" />`
    : '';
  const solution = options.content === 'full' ? loc(task, 'solution_latex') : '';
  const solutionBlock = solution
    ? `<div class="print-solution math multiline" data-print-latex="${escapeHtml(solution)}"></div>`
    : '';
  const fields = answerFieldsOf(task);
  // Несколько величин — несколько строк ответа, как и полей на сайте.
  const lines = fields.length
    ? fields.map(field => ({ label: field.label, unit: field.unit }))
    : [{ label: answerLabelOf(task), unit: answerUnit(task) }];
  /* Заготовка ответа на бумаге: подпись, черта и единица. Ученик дописывает
     только значение — как и в поле ввода на сайте. */
  const answerLine = options.content !== 'full'
    ? lines
      .filter(line => line.label || line.unit)
      .map(line => `<div class="print-answer-line">${line.label ? `<span class="math" data-print-latex="${escapeHtml(line.label)}"></span>` : ''}<span class="print-blank"></span>${line.unit ? `<span class="print-unit">${escapeHtml(line.unit)}</span>` : ''}</div>`)
      .join('')
    : '';
  const spaceBlock = (options.content !== 'full' && options.space !== 'none')
    ? `<div class="print-space print-space-${options.space}"></div>`
    : '';
  return `
    <li class="print-task">
      <span class="print-task-num">${index + 1}.</span>
      <div class="print-task-body">
        <div class="print-condition math multiline" data-print-latex="${escapeHtml(loc(task, 'condition_latex'))}"></div>
        ${figure}
        ${solutionBlock}
        ${spaceBlock}
        ${answerLine}
      </div>
    </li>`;
}

function printVariantHtml(tasks, index, total, options) {
  const tr = window.MathTasks.t || (k => k);
  const variantLabel = total > 1
    ? `<span class="print-variant-label">${escapeHtml(tr('print_variant_label', { n: index + 1 }))}</span>`
    : '';
  const nameLine = options.fields ? `
    <div class="print-fields">
      <span>${escapeHtml(tr('print_name_field'))} <i></i></span>
      <span>${escapeHtml(tr('print_class_field'))} <i class="short"></i></span>
      <span>${escapeHtml(tr('print_date_field'))} <i class="short"></i></span>
    </div>` : '';

  /* Ключ с ответами — на своей странице: лист ученика от него отрезается
     или просто не печатается второй страницей. */
  const answers = tasks
    .map((task, i) => [i + 1, loc(task, 'answer_latex')])
    .filter(([, answer]) => answer);
  const key = (options.content === 'key' && answers.length) ? `
    <section class="print-key">
      <h3>${escapeHtml(tr('print_answer_key'))}${total > 1 ? ` · ${escapeHtml(tr('print_variant_label', { n: index + 1 }))}` : ''}</h3>
      <ol class="print-key-list">
        ${answers.map(([num, answer]) => `<li><b>${num}.</b> <span class="math" data-print-latex="${escapeHtml(answer)}"></span></li>`).join('')}
      </ol>
    </section>` : '';

  const groups = window.MathTasksLib?.groupByPaperPart ? window.MathTasksLib.groupByPaperPart(tasks) : [{ part: null, tasks }];
  const withParts = groups.length > 1;
  let offset = 0;
  const lists = groups.map(group => {
    const start = offset;
    offset += group.tasks.length;
    const head = withParts && group.part ? `<h3 class="print-part">${escapeHtml(tr('print_part', { n: group.part }))}</h3>` : '';
    return `${head}<ol class="print-tasks">${group.tasks.map((task, i) => printTaskHtml(task, start + i, options)).join('')}</ol>`;
  }).join('');
  const subtitle = printContext.subtitle ? `<p class="print-subtitle">${escapeHtml(printContext.subtitle)}</p>` : '';

  return `
    <section class="print-variant">
      <header class="print-head">
        <h2>${escapeHtml(printSheetTitle())}</h2>
        ${variantLabel}
      </header>
      ${subtitle}
      ${nameLine}
      ${lists}
      ${key}
    </section>`;
}

function buildPrintSheet(options) {
  const sheet = document.querySelector('#print-sheet');
  if (!sheet) return false;
  const build = window.MathTasksLib?.buildPrintVariants;
  const pool = printRangeTasks();
  const fixedBuild = window.MathTasksLib?.buildFixedPrintVariants;
  const variants = printContext.fixed && fixedBuild
    ? fixedBuild(pool, { variants: options.variants })
    : build
    ? build(pool, {
      count: options.count,
      variants: options.variants,
      order: options.order,
      subtopics: allSubtopics
    })
    : [pool];
  if (!variants.some(list => list.length)) return false;

  sheet.innerHTML = variants.map((list, i) => printVariantHtml(list, i, variants.length, options)).join('');
  sheet.hidden = false;
  // Формулы: renderMath сам кладёт текст в элемент и набирает его KaTeX.
  sheet.querySelectorAll('[data-print-latex]').forEach(el => {
    renderMath(el, el.dataset.printLatex || '');
  });
  return true;
}

function printSheet(options) {
  /* Во время контрольной или экзамена окно печати увело бы фокус со
     страницы — а это блокировка на минуту. Печатают до или после работы. */
  if (cwGuardActive) return;
  if (!buildPrintSheet(options)) return;
  document.body.classList.add('printing-sheet');
  window.print();
}

// Кнопка «Распечатать» готового набора. icon — узкая, для строки со ссылкой.
function printSetButton(spec, icon = false) {
  const tr = window.MathTasks.t || (k => k);
  return icon
    ? `<button type="button" class="print-set-icon" data-print-set="${escapeHtml(spec)}" title="${escapeHtml(tr('print_set_aria'))}" aria-label="${escapeHtml(tr('print_set_aria'))}">🖨</button>`
    : `<button type="button" class="secondary-button print-set-btn" data-print-set="${escapeHtml(spec)}">${escapeHtml(tr('print_set'))}</button>`;
}

const printSetSubtitle = (minutes, count) => {
  const tr = window.MathTasks.t || (k => k);
  return minutes ? tr('print_set_sub', { minutes, count }) : countLabel('topic_tasks', count);
};

/* spec: topic:<id> — контрольная темы (собранная или автоматическая),
   paper:<slug> — собранная работа или вариант экзамена, exam:<уровень> —
   случайный вариант экзамена (свежий: на экране будет другой), current —
   работа, которая сейчас на экране (после сдачи). */
async function printSet(spec) {
  const tr = window.MathTasks.t || (k => k);
  const lib = window.MathTasksLib;
  const [kind, ...rest] = String(spec).split(':');
  const value = rest.join(':');
  let tasks = [];
  let title = '';
  let minutes = 0;
  if (kind === 'current') {
    tasks = currentCwTasks.slice();
    title = document.querySelector('#cw-title')?.textContent?.trim() || '';
  } else if (kind === 'topic') {
    const topic = allTopics.find(item => String(item.id) === value);
    if (!topic || !db) return;
    const paper = await fetchPaper(query => query.eq('kind', 'cw').eq('topic_id', topic.id));
    const paperTasks = paper ? await fetchPaperTasks(paper) : [];
    if (paperTasks.length) {
      tasks = paperTasks;
      title = paperTitle(paper);
      minutes = lib.paperMinutes(paper);
    } else {
      const { data } = await db.from('tasks').select(TASK_SELECT)
        .eq('is_published', true).eq('topic_id', topic.id)
        .order('position').order('created_at', { ascending: true });
      tasks = lib.selectControlWorkTasks ? lib.selectControlWorkTasks(data || []) : (data || []).slice(0, 5);
      title = tr('cw_mode_title', { topic: topicTitleOf(topic) });
      minutes = 40;
    }
  } else if (kind === 'paper') {
    const paper = await fetchPaper(query => query.eq('slug', value));
    if (!paper) return;
    tasks = await fetchPaperTasks(paper);
    title = paperTitle(paper);
    minutes = lib.paperMinutes(paper);
  } else if (kind === 'exam') {
    const config = lib.EXAM_KINDS[value];
    if (!config || !db) return;
    // Печатный вариант — тот же формат VISC: 1-я часть, затем 2-я.
    const { data: pool } = await fetchExamPool(config);
    const ids = lib.buildExamVariant(pool || [], config).flatMap(part => part.tasks.map(task => task.id));
    const { data: full } = ids.length ? await db.from('tasks').select(TASK_SELECT).in('id', ids) : { data: [] };
    const byId = new Map((full || []).map(task => [task.id, task]));
    tasks = ids.map(id => byId.get(id)).filter(Boolean);
    title = tr(`home_exam_title_${value}`);
    minutes = config.minutes;
  }
  if (!tasks.length) {
    showToast(tr('err_load_tasks'), '⚠️');
    return;
  }
  openPrintDialog(tasks, { title, subtitle: printSetSubtitle(minutes, tasks.length), fixed: true });
}

// Списки перерисовываются — поэтому делегирование на документ.
document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-print-set]');
  if (!button) return;
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  printSet(button.dataset.printSet).finally(() => { button.disabled = false; });
});

function cleanupPrintSheet() {
  document.body.classList.remove('printing-sheet');
  const sheet = document.querySelector('#print-sheet');
  if (sheet) {
    sheet.hidden = true;
    sheet.innerHTML = '';
  }
}

document.addEventListener('click', event => {
  const chip = event.target.closest?.('.print-chip');
  if (chip) {
    const { printCount, printContent, printSpace, printVariants, printOrder } = chip.dataset;
    if (printCount !== undefined) printOptions.count = Number(printCount);
    if (printContent !== undefined) printOptions.content = printContent;
    if (printSpace !== undefined) printOptions.space = printSpace;
    if (printVariants !== undefined) printOptions.variants = Number(printVariants);
    if (printOrder !== undefined) printOptions.order = printOrder;
    renderPrintDialog();
    return;
  }
  if (event.target.closest?.('#print-range-reset')) {
    printOptions.from = null;
    printOptions.to = null;
    renderPrintDialog();
    return;
  }
  if (event.target.closest?.('#print-cancel, #print-dialog-close')) {
    document.querySelector('#print-dialog')?.close();
  }
});

/* Границы диапазона — числа в полях. Пустое поле значит «с начала» или
   «до конца», поэтому пустота хранится как null, а не как ноль. */
document.addEventListener('input', event => {
  const field = event.target.closest?.('#print-from, #print-to');
  if (!field) return;
  const value = field.value.trim() ? Math.max(1, Math.floor(Number(field.value))) : null;
  printOptions[field.id === 'print-from' ? 'from' : 'to'] = Number.isFinite(value) ? value : null;
  const error = document.querySelector('#print-error');
  if (error) error.hidden = true;
  // Размеры подборки считаются от диапазона: «30» на десяти задачах не нужно.
  if (printOptions.count >= printRangeTasks().length) printOptions.count = 0;
  renderPrintDialog();
});

document.querySelector('#print-form')?.addEventListener('submit', event => {
  const tr = window.MathTasks.t || (k => k);
  const error = document.querySelector('#print-error');
  if (!printRangeTasks().length) {
    // Диалог не закрываем: иначе «Печать» просто ничего не делает.
    event.preventDefault();
    if (error) {
      error.textContent = tr('print_range_empty');
      error.hidden = false;
    }
    return;
  }
  if (error) error.hidden = true;
  printOptions.fields = Boolean(document.querySelector('#print-fields')?.checked);
  const options = { ...printOptions };
  // Диалог закрывается сам (method="dialog"); печать — следующим кадром,
  // иначе окно печати снимет с него снимок вместе с диалогом.
  setTimeout(() => printSheet(options), 50);
});

window.addEventListener('afterprint', cleanupPrintSheet);

if (window.matchMedia) {
  try {
    const printMedia = window.matchMedia('print');
    printMedia.addEventListener('change', mql => {
      if (!mql.matches) cleanupPrintSheet();
    });
  } catch {}
}

// Отмена печати в некоторых браузерах не шлёт afterprint — ловим возврат в окно.
window.addEventListener('focus', () => {
  if (document.body.classList.contains('printing-sheet')) {
    setTimeout(cleanupPrintSheet, 300);
  }
});

let currentTopicTasks = [];
// Список как он на экране: с ним же работает лист для печати.
let currentVisibleTasks = [];
let filterOnlyUnsolved = false;
let currentTasksSort = 'default';
let shuffledTopicTasks = null;
// Пусто — текст по умолчанию из словаря: язык к моменту показа мог смениться.
let currentListEmptyText = '';

function renderCurrentTopicTasks() {
  const tr = window.MathTasks.t || (k => k);

  let baseList = (currentTasksSort === 'shuffle' && shuffledTopicTasks)
    ? [...shuffledTopicTasks]
    : [...currentTopicTasks];

  let tasksToRender = filterOnlyUnsolved
    ? baseList.filter(t => !isTaskSolved(t.id))
    : baseList;

  if (currentTasksSort !== 'shuffle') {
    const sortFn = window.MathTasksLib?.sortTasks || ((list) => [...list]);
    tasksToRender = sortFn(tasksToRender, currentTasksSort, {
      isSolved: id => isTaskSolved(id),
      subtopics: allSubtopics
    });
  }

  const emptyText = filterOnlyUnsolved
    ? tr('all_tasks_solved')
    : currentListEmptyText || tr('topic_tasks_empty');

  const showTopicLink = !currentActiveTopic;
  currentVisibleTasks = tasksToRender;
  renderTaskList(listTasks, tasksToRender, emptyText, { showTopicLink, showGrade: true });
  if (currentActiveTopic) {
    renderTopicAnchors(tasksToRender);
    if (!currentSubtopic) renderTopicControlWorkCard(currentActiveTopic, currentTopicTasks);
  } else {
    listAnchors.hidden = true;
    const cwSlot = document.querySelector('#topic-control-work-slot');
    if (cwSlot) {
      cwSlot.hidden = true;
      cwSlot.innerHTML = '';
    }
  }
  renderPrintActions(currentTopicTasks);
}

function renderPrintActions(tasks) {
  listActions.inert = false;
  const enough = tasks.length > 0;
  listActions.hidden = !enough;
  if (!enough) { listActions.innerHTML = ''; return; }
  const tr = window.MathTasks.t || (k => k);

  // Вид — одним переключателем из трёх частей, как в образце.
  const modes = [['list', '≡', 'view_mode_list'], ['compact', '⚡', 'view_mode_compact'], ['single', '▤', 'view_mode_single']];
  const viewToggle = tasks.length > 1 ? `
    <div class="view-mode-toggle" role="group" aria-label="${escapeHtml(tr('view_mode'))}">
      ${modes.map(([mode, icon, key]) => `<button class="view-mode-btn${taskViewMode === mode ? ' active' : ''}" type="button" data-view-mode="${mode}" aria-pressed="${taskViewMode === mode}"><span class="view-mode-icon" aria-hidden="true">${icon}</span>${escapeHtml(tr(key))}</button>`).join('')}
    </div>
  ` : '';

  const sortControl = tasks.length > 1 ? `
    <div class="tasks-sort-wrap" title="${escapeHtml(tr('sort_label'))}">
      <span class="sort-icon" aria-hidden="true">⇅</span>
      <select id="tasks-sort-select" class="tasks-sort-select" data-tasks-sort aria-label="${escapeHtml(tr('sort_label'))}">
        <option value="default"${currentTasksSort === 'default' ? ' selected' : ''}>${escapeHtml(tr('sort_default'))}</option>
        <option value="num_desc"${currentTasksSort === 'num_desc' ? ' selected' : ''}>${escapeHtml(tr('sort_num_desc'))}</option>
        <option value="subtopic"${currentTasksSort === 'subtopic' ? ' selected' : ''}>${escapeHtml(tr('sort_subtopic'))}</option>
        <option value="diff_asc"${currentTasksSort === 'diff_asc' ? ' selected' : ''}>${escapeHtml(tr('sort_diff_asc'))}</option>
        <option value="diff_desc"${currentTasksSort === 'diff_desc' ? ' selected' : ''}>${escapeHtml(tr('sort_diff_desc'))}</option>
        <option value="unsolved"${currentTasksSort === 'unsolved' ? ' selected' : ''}>${escapeHtml(tr('sort_unsolved'))}</option>
        <option value="solved"${currentTasksSort === 'solved' ? ' selected' : ''}>${escapeHtml(tr('sort_solved'))}</option>
        <option value="shuffle"${currentTasksSort === 'shuffle' ? ' selected' : ''}>${escapeHtml(tr('sort_shuffle'))}</option>
      </select>
      ${currentTasksSort === 'shuffle' ? `
        <button type="button" class="tasks-reshuffle-btn" data-reshuffle="true" title="${escapeHtml(tr('sort_reshuffle'))}" aria-label="${escapeHtml(tr('sort_reshuffle'))}">🔀</button>
      ` : ''}
    </div>
  ` : '';

  const solvedCount = tasks.filter(t => isTaskSolved(t.id)).length;
  const unsolvedFilterBtn = (tasks.length > 1 && solvedCount > 0) ? `
    <button class="list-tool-btn${filterOnlyUnsolved ? ' active' : ''}" type="button" data-toggle-unsolved="true" aria-pressed="${filterOnlyUnsolved}" title="${escapeHtml(tr('filter_unsolved_title'))}">
      <span aria-hidden="true">🎯</span>${escapeHtml(tr('filter_unsolved_short'))}${filterOnlyUnsolved ? ` · ${tasks.length - solvedCount}` : ''}
    </button>
  ` : '';

  listActions.innerHTML = `
    ${viewToggle}
    ${sortControl}
    ${unsolvedFilterBtn}
    <button class="list-tool-btn print-toggle-btn" type="button" id="print-toggle-btn">
      <span aria-hidden="true">🖨</span>${escapeHtml(tr('print') || 'Печать')}
    </button>
  `;
}

listActions.addEventListener('change', event => {
  const sortSelect = event.target.closest('[data-tasks-sort]');
  if (sortSelect) {
    currentTasksSort = sortSelect.value;
    if (currentTasksSort === 'shuffle') {
      const shuffleFn = window.MathTasksLib?.shuffleArray || ((arr) => [...arr].reverse());
      shuffledTopicTasks = shuffleFn(currentTopicTasks);
    } else {
      shuffledTopicTasks = null;
    }
    singleTaskIndex = 0;
    renderCurrentTopicTasks();
  }
});

listActions.addEventListener('click', async event => {

  // Печатается то, что сейчас в списке: фильтр и сортировка уже применены.
  if (event.target.closest('#print-toggle-btn')) {
    openPrintDialog(currentVisibleTasks);
    return;
  }

  const filterBtn = event.target.closest('[data-toggle-unsolved]');
  if (filterBtn) {
    filterOnlyUnsolved = !filterOnlyUnsolved;
    singleTaskIndex = 0;
    renderCurrentTopicTasks();
    return;
  }

  const reshuffleBtn = event.target.closest('[data-reshuffle]');
  if (reshuffleBtn) {
    const shuffleFn = window.MathTasksLib?.shuffleArray || ((arr) => [...arr].reverse());
    shuffledTopicTasks = shuffleFn(currentTopicTasks);
    singleTaskIndex = 0;
    renderCurrentTopicTasks();
    return;
  }
});

/* ── Страница темы ────────────────────────────────────────────────── */

async function showTopic(slug) {
  showView('list');
  resetListBlocks();
  const topic = allTopics.find(item => item.slug === slug);
  if (!topic) {
    currentActiveTopic = null;
    fillListHeader({ crumbs: [[(window.MathTasks.t || (k => k))('nav_home'), '/']], title: metaText('meta_not_found_topic'), description: metaText('not_found_topic_desc') });
    setMeta(metaText('meta_not_found_topic'));
    renderSidebar();
    return;
  }
  // Переключаем контекст класса и переводим сайдбар в фокус-режим темы
  currentActiveTopic = topic;
  currentSubtopic = null;
  if (topic.grade && selectedGrade !== topic.grade) {
    applyGrade(topic.grade);
  } else {
    renderSidebar();
  }
  rememberPlace(topic.id);
  fillTopicHeader(topic);
  listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('state_loading_tasks')}</p>`;
  // Внутри темы порядок задаёт админ полем «порядок»; при равных значениях — по дате.
  const { data, error } = await db.from('tasks').select(TASK_SELECT)
    .eq('is_published', true).eq('topic_id', topic.id)
    .order('position').order('created_at', { ascending: true });
  if (error) { listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('err_load_tasks')}</p>`; return; }
  // Название темы в карточке здесь лишнее — мы уже внутри неё.
  // Внутри одной темы задачи могут быть для разных параллелей — класс показываем всегда.
  const tasks = data || [];
  topicTasksMap.set(topic.id, tasks.map(t => t.id));
  taskCounts.set(topic.id, tasks.length);
  currentTopicTasks = tasks;
  filterOnlyUnsolved = false;
  currentTasksSort = 'default';
  shuffledTopicTasks = null;
  currentListEmptyText = (window.MathTasks.t || (k => k))('topic_tasks_empty');

  renderTopicHeaderMeta(topic, tasks);

  renderSubtopicNav(topic);
  renderCurrentTopicTasks();
}

function renderTopicHeaderMeta(topic, tasks) {
  const metaEl = document.querySelector('#list-meta');
  if (!metaEl || !topic) return;
  const tr = window.MathTasks.t || (k => k);
  const prog = getTopicProgress(topic.id);
  const taskList = tasks || currentTopicTasks || [];
  const total = prog.total || taskList.length;
  // По образцу: полоса, «22% темы решено · 54 задачи», значок Skola2030.
  const progHtml = total > 0 ? `
    <div class="topic-header-progress${prog.isComplete ? ' done' : ''}" id="topic-header-progress" title="${escapeHtml(tr('topic_progress', { solved: prog.solved, total, percent: prog.percent }))}">
      <span class="nb-topic-percent" aria-hidden="true">${prog.percent}<small>%</small></span>
      <span class="topic-header-progress-bar" aria-hidden="true"><span class="topic-header-progress-fill" style="width:${prog.percent}%"></span></span>
      <span class="topic-header-progress-text">${escapeHtml(prog.isComplete ? tr('topic_mastered') : tr('topic_solved_share', { percent: prog.percent }))} · ${escapeHtml(countLabel('topic_tasks', total))}</span>
    </div>` : '';
  const skolaChip = subtopicsOf(topic.id).length ? '<span class="skola-chip">Skola2030</span>' : '';

  const isCwEligible = taskList.length >= MIN_CONTROL_WORK_TASKS;
  const isCwReady = prog.percent >= 80;
  const cwBtnHtml = isCwEligible ? `
    <a class="topic-header-cw-btn${isCwReady ? ' highlighted' : ''}" id="topic-header-cw-btn" href="/control-work/${encodeURIComponent(topic.slug)}" title="${escapeHtml(isCwReady ? tr('cw_ready_hint') : tr('btn_start_cw'))}">
      <span class="cw-btn-icon">📝</span>
      <span class="cw-btn-text">${escapeHtml(tr('cw_badge_short'))}</span>
      ${isCwReady ? `<span class="cw-ready-pill">${escapeHtml(tr('cw_ready_pill'))}</span>` : ''}
    </a>
  ` : '';

  metaEl.innerHTML = isUc() ? ucChapterMetaHtml(topic) : `<div class="topic-header-meta-row">${progHtml}${skolaChip}${cwBtnHtml}</div>`;
  // «Учебник»: у параграфов стоит «решено/всего» — после ответа обновляем и их.
  if (isUc() && listSubtopics && !listSubtopics.hidden && topic === currentActiveTopic) renderSubtopicNav(topic, currentSubtopic?.id);
  const viewList = document.querySelector('#view-list');
  if (viewList) viewList.dataset.nbPage = 'topic';
}

/* ── Все задачи ───────────────────────────────────────────────────── */

/* «Учебник»: строка режимов над задачами — сразу, до загрузки задач, как в
   главе: иначе она появлялась потом и сдвигала лист вниз. Пока задачи не
   пришли, её кнопки не работают (inert снимает renderPrintActions). */
function holdUcListActions(count) {
  if (!isUc() || count < 1) return;
  renderPrintActions(Array.from({ length: count }, () => ({ id: 0 })));
  listActions.inert = true;
}

async function showAllTasks() {
  showView('list');
  resetListBlocks();
  fillListHeader({
    crumbs: [[(window.MathTasks.t || (k => k))('nav_home'), '/'], gradeCrumb(), [metaText('meta_all_tasks_title'), null]],
    title: selectedGrade ? metaText('all_tasks_grade_title', { grade: gradeLabel(selectedGrade) }) : metaText('meta_all_tasks_title')
  });
  setMeta(selectedGrade ? metaText('meta_all_tasks_grade_title', { grade: gradeLabel(selectedGrade) }) : metaText('meta_all_tasks_title'),
    metaText('meta_all_tasks_desc'));
  renderSidebar();

  listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('state_loading_tasks')}</p>`;
  filterOnlyUnsolved = false;
  currentTasksSort = 'default';
  holdUcListActions(selectedGrade
    ? topicsForGrade(allTopics).reduce((sum, topic) => sum + (topicTasksMap.get(topic.id) || []).length, 0)
    : publishedTaskRows.length);
  /* Постранично, а не одним запросом с limit(500): класс рано или поздно
     перевалит за 500 задач, и хвост молча пропал бы из списка. */
  const { data, error } = await window.MathTasksLib.fetchAllRows(
    () => scopeToGrade(db.from('tasks').select(TASK_SELECT).eq('is_published', true)).order('id'));
  if (error) {
    listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('err_load_tasks')}</p>`;
    renderPrintActions([]);
    return;
  }
  currentActiveTopic = null;
  currentSubtopic = null;
  /* Порядок по дате годится для ленты «новые задачи», но не для прохода
     всего класса: там ждут порядок программы — тема за темой. */
  const topicPos = new Map(allTopics.map(t => [t.id, t.position ?? 0]));
  currentTopicTasks = (data || []).sort((a, b) =>
    (topicPos.get(a.topic_id) ?? 999) - (topicPos.get(b.topic_id) ?? 999)
    || (a.position ?? 0) - (b.position ?? 0)
    || a.id - b.id);
  filterOnlyUnsolved = false;
  currentTasksSort = 'default';
  shuffledTopicTasks = null;
  currentListEmptyText = selectedGrade
    ? (window.MathTasks.t || (k => k))('empty_tasks_grade', { grade: gradeLabel(selectedGrade) })
    : (window.MathTasks.t || (k => k))('empty_tasks');
  renderCurrentTopicTasks();
}

/* ── «Сет дня»: пять задач по прогрессу ученика ──────────────────────
   Одна на повторение (была ошибка), одна из текущей темы, две из ещё не
   начатых тем и одна «на вырост» (сложная из начатой темы). Чего нет —
   добираем нерешёнными задачами класса. Сет один на день: ключ — дата,
   класс и сдвиг «Собрать другой»; состав запоминается в браузере. */
const SET_CACHE_KEY = 'math-tasks:set';
const SET_SIZE = 5;
let setShift = 0;

function setKey(shift) {
  const lib = window.MathTasksLib;
  const today = lib?.localDateKey ? lib.localDateKey() : new Date().toISOString().slice(0, 10);
  return `${today}|${selectedGrade ?? 'all'}|${shift}`;
}

function readSetCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(SET_CACHE_KEY) || 'null');
    return raw && typeof raw === 'object' ? raw : null;
  } catch {
    return null;
  }
}

const isHardDifficulty = diff => /сложн|hard|проф|augst|padziļ|олимп|olimp/i.test(String(diff || ''));
const isEasyDifficulty = diff => /лёгк|легк|баз|easy|pamat/i.test(String(diff || ''));

/* Детерминированный «случайный» выбор: тот же день — тот же сет. */
function seededPick(list, seed) {
  if (!list.length) return null;
  return list[seed % list.length];
}

async function buildDailySet(shift) {
  const topics = topicsForGrade(allTopics);
  const topicIds = topics.map(topic => topic.id);
  if (!topicIds.length) return [];
  const { data, error } = await db.from('tasks').select('id, topic_id, difficulty, position')
    .eq('is_published', true).in('topic_id', topicIds);
  if (error || !data?.length) return [];

  const solved = new Set(getSolvedTasks());
  const wrong = getWrongAttemptCounts();
  const seed = dailySeed(setKey(shift)) >>> 0;
  const order = new Map(topics.map((topic, index) => [topic.id, index]));
  const rows = data.slice().sort((a, b) => (order.get(a.topic_id) - order.get(b.topic_id)) || ((a.position ?? 0) - (b.position ?? 0)) || (a.id - b.id));
  const unsolved = rows.filter(row => !solved.has(row.id));
  const startedTopics = new Set(rows.filter(row => solved.has(row.id)).map(row => row.topic_id));
  const picked = [];
  const used = new Set();
  const take = (row, role) => {
    if (!row || used.has(row.id)) return false;
    used.add(row.id);
    picked.push({ id: row.id, role });
    return true;
  };

  // 1. Повторение: задача с ошибкой, ещё не решённая.
  const review = unsolved.filter(row => Number(wrong[row.id]) > 0);
  take(seededPick(review, seed), 'review');

  // 2. Текущая тема: где ученик остановился, следующая нерешённая.
  const place = getLastPlace();
  const currentTopicId = place && order.has(place.topicId) ? place.topicId
    : [...startedTopics].find(id => unsolved.some(row => row.topic_id === id));
  if (currentTopicId) take(unsolved.find(row => row.topic_id === currentTopicId && !used.has(row.id)), 'current');

  // 3–4. Новые темы: первые задачи двух ещё не начатых тем, лёгкие — вперёд.
  const freshTopics = topics.filter(topic => !startedTopics.has(topic.id) && topic.id !== currentTopicId
    && unsolved.some(row => row.topic_id === topic.id));
  const freshStart = freshTopics.length ? seed % freshTopics.length : 0;
  const rotated = freshTopics.map((_, i) => freshTopics[(freshStart + i) % freshTopics.length]);
  // Сначала — темы из разных разделов, потом уже любые.
  const newSubjects = new Set();
  for (const pass of [true, false]) {
    for (const topic of rotated) {
      if (picked.filter(p => p.role === 'new').length >= 2) break;
      if (pass && newSubjects.has(topic.subject_id)) continue;
      const inTopic = unsolved.filter(row => row.topic_id === topic.id && !used.has(row.id));
      if (take(inTopic.find(row => isEasyDifficulty(row.difficulty)) || inTopic[0], 'new')) newSubjects.add(topic.subject_id);
    }
  }

  // 5. На вырост: сложная задача из уже начатой темы (или любой).
  const hard = unsolved.filter(row => isHardDifficulty(row.difficulty) && !used.has(row.id));
  const hardStarted = hard.filter(row => startedTopics.has(row.topic_id) || row.topic_id === currentTopicId);
  take(seededPick(hardStarted.length ? hardStarted : hard, seed + 7), 'stretch');

  // Добираем до пяти нерешёнными задачами класса.
  const rest = unsolved.filter(row => !used.has(row.id));
  for (let i = 0; picked.length < SET_SIZE && rest.length && i < rest.length; i++) {
    take(rest[(seed + i * 13) % rest.length], 'extra');
  }
  return picked.slice(0, SET_SIZE);
}

async function loadDailySet(shift) {
  const key = setKey(shift);
  const cached = readSetCache();
  if (cached?.key === key && Array.isArray(cached.items) && cached.items.length) return cached.items;
  const items = await buildDailySet(shift);
  try { localStorage.setItem(SET_CACHE_KEY, JSON.stringify({ key, items })); } catch {}
  return items;
}

const SET_ROLE_KEYS = { review: 'nb_set_role_review', current: 'nb_set_role_current', new: 'nb_set_role_new', stretch: 'nb_set_role_stretch', extra: 'nb_set_role_extra' };

/* Полоса из пяти клеток над задачами: номер, роль, раздел. Решённая —
   тёмно-синяя, текущая (на доске) — жёлтая. Нажатие ставит задачу на доску. */
function renderSetStrip() {
  const strip = document.querySelector('#nb-set-strip');
  if (!strip) return;
  const tr = window.MathTasks.t || (k => k);
  const cards = [...listTasks.querySelectorAll(':scope > article.task')];
  strip.innerHTML = cards.map((card, index) => {
    const task = currentTasksMap.get(Number(card.dataset.taskId));
    const topic = task ? allTopics.find(item => item.id === task.topic_id) : null;
    const subject = topic ? loc(subjectById(topic.subject_id), 'title') : '';
    const solved = Boolean(card.querySelector('.task-solved-badge'));
    const current = card.classList.contains('nb-current');
    const cls = ['nb-set-cell', solved ? 'is-solved' : '', current ? 'is-current' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-nb-set-idx="${index}" aria-pressed="${current}">
      <span class="nb-set-num">${index + 1}</span>
      <span class="nb-set-role">${escapeHtml(tr(SET_ROLE_KEYS[card.dataset.setRole] || 'nb_set_role_extra'))}</span>
      <span class="nb-set-subject">${escapeHtml(subject || '')}</span>
    </button>`;
  }).join('');
  const done = cards.length && cards.every(card => card.querySelector('.task-solved-badge'));
  const note = document.querySelector('#nb-set-done');
  if (note) note.hidden = !done;
}

async function showDailySet() {
  showView('list');
  resetListBlocks();
  const tr = window.MathTasks.t || (k => k);
  const viewList = document.querySelector('#view-list');
  setMeta(metaText('nb_set_title'), metaText('nb_set_desc'));
  fillListHeader({
    crumbs: [[tr('nav_home'), '/'], [tr('nb_set_title'), null]],
    title: tr('nb_set_title'),
    description: selectedGrade ? tr('nb_set_desc') : ''
  });
  if (!selectedGrade) {
    listTasks.innerHTML = `<p class="empty-state">${escapeHtml(tr('nb_set_no_grade'))} <a href="/">${escapeHtml(tr('nav_home'))} →</a></p>`;
    return;
  }
  document.querySelector('#list-meta').innerHTML = `<div class="nb-set-head">
      <span class="nb-eyebrow">${escapeHtml(tr('nb_set_eyebrow', { grade: gradeLabel(selectedGrade) }))}</span>
      <div class="nb-set-actions">
        <button type="button" class="nb-btn nb-btn-blue" data-nb-set-first>${escapeHtml(tr('nb_set_first'))} →</button>
        <button type="button" class="nb-btn" data-nb-set-other>↻ ${escapeHtml(tr('nb_set_other'))}</button>
      </div>
    </div>`;
  listTasks.innerHTML = `<p class="empty-state">${escapeHtml(tr('state_loading_tasks'))}</p>`;
  const items = await loadDailySet(setShift);
  if (!items.length) {
    listTasks.innerHTML = `<p class="empty-state">${escapeHtml(tr('nb_set_empty'))}</p>`;
    return;
  }
  const { data, error } = await db.from('tasks').select(TASK_SELECT).eq('is_published', true).in('id', items.map(item => item.id));
  if (error || !data?.length) {
    listTasks.innerHTML = `<p class="empty-state">${escapeHtml(tr('err_load_tasks'))}</p>`;
    return;
  }
  const byId = new Map(data.map(task => [task.id, task]));
  const tasks = items.map(item => byId.get(item.id)).filter(Boolean);
  currentActiveTopic = null;
  currentTopicTasks = tasks;
  renderTaskList(listTasks, tasks, '', { showTopicLink: true, showGrade: false });
  [...listTasks.querySelectorAll(':scope > article.task')].forEach((card, index) => {
    const item = items.find(entry => entry.id === Number(card.dataset.taskId)) || items[index];
    card.dataset.setRole = item?.role || 'extra';
  });
  viewList.dataset.nbPage = 'topic';
  viewList.dataset.nbSet = '1';
  listTasks.classList.remove('nb-boards');
  if (!document.querySelector('#nb-set-strip')) {
    listTasks.insertAdjacentHTML('beforebegin', `<div class="nb-set-strip" id="nb-set-strip" role="group" aria-label="${escapeHtml(tr('nb_set_title'))}"></div><p class="nb-set-done" id="nb-set-done" hidden><span>${escapeHtml(tr('nb_set_done'))}</span> <a href="/duel?play=daily">${escapeHtml(tr('nb_set_duel'))}</a></p>`);
  }
  renderSetStrip();
}

document.addEventListener('click', async event => {
  const cell = event.target.closest?.('[data-nb-set-idx]');
  if (cell) {
    const card = listTasks.querySelectorAll(':scope > article.task')[Number(cell.dataset.nbSetIdx)];
    card?.querySelector('[data-nb-solve]')?.click();
    if (card?.querySelector('.task-solved-badge')) {
      listTasks.querySelectorAll(':scope > article.task.nb-current').forEach(other => other.classList.remove('nb-current'));
      card.classList.add('nb-current');
      card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    renderSetStrip();
    return;
  }
  if (event.target.closest?.('[data-nb-set-first]')) {
    const current = listTasks.querySelector(':scope > article.task.nb-current') || listTasks.querySelector(':scope > article.task');
    current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    current?.querySelector('input.self-check-input:not([disabled])')?.focus({ preventScroll: true });
    return;
  }
  if (event.target.closest?.('[data-nb-set-other]')) {
    setShift += 1;
    await showDailySet();
    return;
  }
  // После «Решать» и «Следующая задача» в сете перерисовываем полосу.
  if (event.target.closest?.('[data-nb-solve], [data-nb-next]') && document.querySelector('#nb-set-strip')) {
    setTimeout(renderSetStrip, 0);
  }
});

async function showFavorites() {
  showView('list');
  resetListBlocks();
  const favIds = getFavorites();
  fillListHeader({
    crumbs: [[(window.MathTasks.t || (k => k))('nav_home'), '/'], [metaText('meta_favorites_title'), null]],
    title: metaText('meta_favorites_title'),
    description: metaText('favorites_desc'),
    meta: `<span class="search-count">${escapeHtml(metaText('favorites_saved', { count: favIds.length }))}</span>`
  });
  setMeta(metaText('meta_favorites_title'), metaText('meta_favorites_desc'));

  if (!favIds.length) {
    listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('fav_empty_hint')}</p>`;
    return;
  }

  listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('state_loading_favorites')}</p>`;
  const { data, error } = await db.from('tasks').select(TASK_SELECT)
    .eq('is_published', true).in('id', favIds).order('id', { ascending: false });

  if (error || !data || !data.length) {
    listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('err_load_favorites')}</p>`;
    return;
  }

  currentActiveTopic = null;
  currentTopicTasks = data || [];
  filterOnlyUnsolved = false;
  currentTasksSort = 'default';
  shuffledTopicTasks = null;
  currentListEmptyText = (window.MathTasks.t || (k => k))('fav_empty_hint') || 'Закладок нет.';
  renderCurrentTopicTasks();
}

/* ── Мой прогресс ─────────────────────────────────────────────────── */

function progressLocale() {
  return getLang() === 'lv' ? 'lv-LV' : 'ru-RU';
}

/* Короткий день недели для ячеек серии: латышское «short» от Intl —
   «Ceturtd.», шире ячейки; берём школьные двухбуквенные Pr…Sv. */
const LV_WEEKDAYS = ['Sv', 'Pr', 'Ot', 'Tr', 'Ce', 'Pk', 'Se'];
function shortWeekday(date) {
  return getLang() === 'lv' ? LV_WEEKDAYS[date.getDay()] : date.toLocaleDateString(progressLocale(), { weekday: 'short' });
}

function progressBar(percent) {
  const width = Math.max(0, Math.min(100, Number(percent) || 0));
  return `<span class="progress-bar" aria-hidden="true"><i style="width:${width}%"></i></span>`;
}

function progressTopicRow(row, { withGrade = true } = {}) {
  const gradeNote = withGrade && row.topic.grade ? ` <small>${escapeHtml(gradeLabel(row.topic.grade))}</small>` : '';
  // sec-* — цвет раздела в «Учебнике» (uchebnik.css, раздел 21); без флага правил для него нет.
  return `<a class="progress-topic sec-${ucSection(row.topic)}" href="/topic/${encodeURIComponent(row.topic.slug)}">
    <span class="progress-topic-title">${escapeHtml(topicTitleOf(row.topic))}${gradeNote}</span>
    ${progressBar(row.percent)}
    <span class="progress-topic-count">${row.solved}/${row.total}</span>
  </a>`;
}

/* Страница собирается из того, что уже есть: каталог загружен при старте,
   остальное лежит в браузере. Запросов к базе она не делает. */
/* ── Блоки страницы «Мой прогресс» ────────────────────────────────── */

/* Лента активности — одна строка по неделям, а не сетка на год: за пять
   недель видно текущий ритм, а не общий стаж. */
const PROGRESS_ACTIVITY_WEEKS = 5;
/* Раздел взят меньше чем на треть — полосу красим как отстающую. */
const SUBJECT_WARN_PERCENT = 35;
/* Какой класс показан в «Освоении по разделам»: null — все классы,
   undefined — ученик ещё не выбирал, и берём его собственный класс. */
let progressSubjectScope;

/* «14 ч», пока часы целые, и «25 мин», пока часа не набралось. */
function formatProgressSpan(ms) {
  const tr = window.MathTasks.t || (k => k);
  const minutes = ms / 60000;
  if (minutes < 60) return tr('progress_unit_minutes', { value: Math.max(1, Math.round(minutes)) });
  const hours = ms / 3600000;
  const value = hours < 10 ? Math.round(hours * 10) / 10 : Math.round(hours);
  return tr('progress_unit_hours', { value: value.toLocaleString(progressLocale()) });
}

function progressDateLabel(at) {
  const tr = window.MathTasks.t || (k => k);
  const lib = window.MathTasksLib;
  const keyOf = date => (lib?.localDateKey ? lib.localDateKey(date) : new Date(date).toISOString().slice(0, 10));
  const key = keyOf(new Date(at));
  if (key === keyOf(new Date())) return tr('progress_date_today');
  if (key === keyOf(new Date(Date.now() - 86400000))) return tr('progress_date_yesterday');
  return new Date(at).toLocaleDateString(progressLocale(), { day: 'numeric', month: 'short' });
}

/* Четыре плитки сверху: сколько решено, серия, точность, время. */
function renderProgressStats(summary) {
  const tr = window.MathTasks.t || (k => k);
  const solvedSub = selectedGrade
    ? tr('progress_stat_solved_grade', {
        // У уровня в topic.grade число (10–12), а в selectedGrade — слово.
        solved: (summary.grades.find(group => String(group.grade ?? '') === String(window.MathTasksLib.gradeNumber(selectedGrade)))?.solved) || 0,
        grade: gradeLabel(selectedGrade)
      })
    : (summary.total ? tr('progress_stat_solved_sub', { total: summary.total }) : '');

  const delta = summary.accuracy.deltaPoints;
  const accuracySub = delta === null
    ? (summary.solved ? tr('progress_accuracy_sub', { count: summary.firstTry }) : tr('progress_accuracy_empty'))
    : tr('progress_accuracy_delta', { sign: delta > 0 ? '+' : delta < 0 ? '−' : '±', points: Math.abs(delta) });

  const time = summary.time;
  const tiles = [
    {
      label: tr('progress_label_solved'),
      value: String(summary.solved),
      sub: solvedSub
    },
    {
      label: tr('progress_label_streak'),
      value: tr('progress_streak_value', { count: summary.streak.current }),
      sub: tr('progress_stat_streak_record', { best: summary.streak.best }),
      cls: summary.streak.today ? ' is-hot' : ''
    },
    {
      label: tr('progress_label_accuracy'),
      value: `${summary.accuracy.percent}%`,
      sub: accuracySub,
      subCls: delta === null ? '' : delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : ''
    },
    {
      label: tr('progress_label_time'),
      value: time.totalMs ? formatProgressSpan(time.totalMs) : '—',
      sub: time.avgMs
        ? tr('progress_time_per_task', { value: formatProgressSpan(time.avgMs) })
        : tr('progress_time_empty')
    }
  ];

  return `<div class="progress-stats">${tiles.map(tile => `
    <div class="progress-stat${tile.cls || ''}">
      <span class="progress-stat-label">${escapeHtml(tile.label)}</span>
      <strong>${escapeHtml(tile.value)}</strong>
      ${tile.sub ? `<small class="progress-stat-sub${tile.subCls || ''}">${escapeHtml(tile.sub)}</small>` : ''}
    </div>`).join('')}</div>`;
}

/* Лента активности: строка клеток, разбитая промежутками по неделям. */
function renderProgressActivity(summary, activity) {
  const tr = window.MathTasks.t || (k => k);
  const lib = window.MathTasksLib;
  const level = count => (count <= 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4);
  const dayTitle = day => {
    const [y, m, d] = day.key.split('-').map(Number);
    const date = new Date(y, m - 1, d).toLocaleDateString(progressLocale(), { day: 'numeric', month: 'long' });
    return `${date}: ${tr('progress_day_count', { count: day.count })}`;
  };
  const weeks = lib.buildActivityWeeks(activity, lib.localDateKey(), PROGRESS_ACTIVITY_WEEKS);
  const strip = weeks.map(week => `<span class="progress-strip-week">${week.map(day => (day.future
    ? '<span class="progress-day is-future"></span>'
    : `<span class="progress-day l${level(day.count)}" title="${escapeHtml(dayTitle(day))}"></span>`)).join('')}</span>`).join('');
  const legend = [0, 1, 2, 3, 4].map(l => `<span class="progress-day l${l}"></span>`).join('');

  return `<section class="progress-block progress-card progress-activity">
    <div class="progress-block-head">
      <h2>${escapeHtml(tr('progress_activity_weeks', { weeks: PROGRESS_ACTIVITY_WEEKS }))}</h2>
      ${summary.streak.current ? `<span class="progress-streak-badge">${escapeHtml(tr('progress_streak_badge', { count: summary.streak.current }))}</span>` : ''}
    </div>
    <div class="progress-strip" role="img" aria-label="${escapeHtml(tr('progress_activity_aria', { days: summary.streak.activeDays }))}">${strip}</div>
    <p class="progress-legend">${escapeHtml(tr('progress_activity_less'))} ${legend} ${escapeHtml(tr('progress_activity_more'))}</p>
  </section>`;
}

/* Освоение по разделам. Переключатель «класс / все классы» показываем
   только когда класс выбран: иначе выбирать не из чего. */
function renderProgressSubjects(summary) {
  const tr = window.MathTasks.t || (k => k);
  const lib = window.MathTasksLib;
  const rows = lib.buildSubjectBreakdown(summary.rows, {
    // У уровня в topic.grade число (10–12), а в progressSubjectScope — слово.
    grade: lib.gradeNumber(progressSubjectScope),
    subjects: summary.subjects
  });
  const totals = rows.reduce((acc, row) => ({ solved: acc.solved + row.solved, total: acc.total + row.total }), { solved: 0, total: 0 });
  const scopeLabel = progressSubjectScope ? gradeLabel(progressSubjectScope) : '';
  const sub = totals.total
    ? (scopeLabel
        ? tr('progress_subjects_sub', { solved: totals.solved, total: totals.total, grade: scopeLabel })
        : tr('progress_subjects_sub_all', { solved: totals.solved, total: totals.total }))
    : tr('progress_subjects_empty');

  const scope = selectedGrade
    ? `<div class="progress-scope">
        <button type="button" class="progress-scope-btn${progressSubjectScope ? ' is-active' : ''}" data-subject-scope="grade">${escapeHtml(gradeLabel(selectedGrade))}</button>
        <button type="button" class="progress-scope-btn${progressSubjectScope ? '' : ' is-active'}" data-subject-scope="all">${escapeHtml(tr('progress_scope_all'))}</button>
      </div>`
    : '';

  const bars = rows.map(row => {
    const title = row.subject ? loc(row.subject, 'title') : tr('progress_no_subject');
    const sec = row.subject ? ` sec-${UC_SECTIONS[row.subject.slug] || 'alg'}` : '';
    return `<div class="progress-subject${sec}">
      <div class="progress-subject-head">
        <span class="progress-subject-name">${escapeHtml(title)}</span>
        <span class="progress-subject-count">${escapeHtml(tr('topic_progress_short', { solved: row.solved, total: row.total }))}</span>
      </div>
      <span class="progress-subject-bar${row.percent < SUBJECT_WARN_PERCENT ? ' is-warn' : ''}"><i style="width:${row.percent}%"></i></span>
    </div>`;
  }).join('');

  return `<section class="progress-block progress-card">
    <div class="progress-block-head">
      <h2>${escapeHtml(tr('progress_subjects_title'))}</h2>
      ${scope}
    </div>
    <p class="progress-block-sub">${escapeHtml(sub)}</p>
    <div class="progress-subjects">${bars}</div>
  </section>`;
}

/* Слабые места: темы, где ученик уже спотыкался. */
function renderProgressWeakSpots(summary) {
  const tr = window.MathTasks.t || (k => k);
  const rows = summary.weakSpots.map(row => `
    <div class="progress-weak sec-${ucSection(row.topic)}">
      <div class="progress-weak-body">
        <strong>${escapeHtml(topicTitleOf(row.topic))}</strong>
        <small>${escapeHtml(tr('progress_weak_score', { correct: row.correct, attempted: row.attempted }))}${row.hinted ? ` · ${escapeHtml(tr('progress_weak_hint', { hinted: row.hinted, attempted: row.attempted }))}` : ''}</small>
      </div>
      <a class="progress-weak-link" href="/topic/${encodeURIComponent(row.topic.slug)}">${escapeHtml(tr('progress_weak_repeat'))}</a>
    </div>`).join('');

  return `<section class="progress-block progress-card">
    <div class="progress-block-head"><h2>${escapeHtml(tr('progress_weak_title'))}</h2></div>
    ${rows ? `<div class="progress-weaks">${rows}</div>` : `<p class="progress-block-sub">${escapeHtml(tr('progress_weak_empty'))}</p>`}
  </section>`;
}

/* Последние решения. Условия задач лежат в базе, а в журнале — только id,
   поэтому список дозаполняется после загрузки: так язык строк всегда
   текущий, а не тот, на котором задачу решали. */
async function fillProgressRecent(entries) {
  const host = document.querySelector('#progress-recent');
  if (!host) return;
  const tr = window.MathTasks.t || (k => k);
  const ids = entries.map(entry => entry.id);
  let tasks = [];
  if (ids.length && db) {
    const { data } = await db.from('tasks').select(TASK_SELECT).in('id', ids);
    tasks = data || [];
  }
  const byId = new Map(tasks.map(task => [Number(task.id), task]));
  const rows = entries.filter(entry => byId.has(entry.id));
  if (!rows.length) {
    host.innerHTML = `<p class="progress-block-sub">${escapeHtml(tr('progress_recent_empty'))}</p>`;
    return;
  }
  host.innerHTML = `<div class="progress-recents">${rows.map(entry => `
    <a class="progress-recent" href="/task/${entry.id}">
      <time datetime="${new Date(entry.at).toISOString()}">${escapeHtml(progressDateLabel(entry.at))}</time>
      <span class="math progress-recent-text" data-recent-id="${entry.id}"></span>
      <span class="progress-outcome is-${entry.outcome}">${escapeHtml(tr(`progress_outcome_${entry.outcome}`))}</span>
    </a>`).join('')}</div>`;
  host.querySelectorAll('[data-recent-id]').forEach(element => {
    const task = byId.get(Number(element.dataset.recentId));
    if (task) renderMath(element, loc(task, 'condition_latex'));
  });
  localizeLinks(host);
}

/* Переключатель «класс / все классы» в «Освоении по разделам». */
document.addEventListener('click', event => {
  const button = event.target.closest('[data-subject-scope]');
  if (!button) return;
  progressSubjectScope = button.dataset.subjectScope === 'all' ? null : selectedGrade;
  showProgress();
});

/* ── «Спираль прогресса»: неделя как спираль Феодора ─────────────────
   Каждая решённая за неделю задача достраивает прямоугольный треугольник
   с внешним катетом 1: от центра до n-й вершины ровно √(n + 1). Шестнадцать
   треугольников ложатся без наложения — это виток; семнадцатый начинает
   новый, а собранный уходит в «Собранные витки». Цвет треугольника — день
   недели; выбранный день подсвечивается жёлтым. Данные — счётчик решений
   по дням (math-tasks:activity), неделя с понедельника. */
// Воскресенье — цвет текста темы: тёмно-синий на светлой, светлый на тёмной (иначе не видно).
const SPIRAL_DAY_COLORS = ['#2F5BEA', '#00A3A3', '#22A55B', '#F08C00', '#D6342B', '#8E4EC6', 'var(--ink-1)'];
const SPIRAL_LIGHT_DAYS = new Set([1, 2, 3]);
let spiralDay = -1;

function spiralWeek() {
  const lib = window.MathTasksLib;
  const keyOf = date => (lib?.localDateKey ? lib.localDateKey(date) : date.toISOString().slice(0, 10));
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const activity = getActivity();
  const todayKey = keyOf(now);
  return Array.from({ length: 7 }, (_, d) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + d);
    const key = keyOf(date);
    return { date, key, count: Number(activity[key]) || 0, isToday: key === todayKey, isFuture: key > todayKey };
  });
}

function spiralVertices() {
  const V = [[1, 0]];
  for (let k = 1; k <= 16; k++) {
    const p = V[k - 1];
    const r = Math.sqrt(k);
    V.push([p[0] - p[1] / r, p[1] + p[0] / r]);
  }
  return V;
}

function renderSpiralBlock() {
  const tr = window.MathTasks.t || (k => k);
  const week = spiralWeek();
  const total = week.reduce((sum, day) => sum + day.count, 0);
  const ends = [];
  week.reduce((acc, day, d) => { ends[d] = acc + day.count; return ends[d]; }, 0);
  const dayOf = k => { for (let d = 0; d < 7; d++) if (k <= ends[d]) return d; return 6; };
  const full = total > 0 ? Math.floor((total - 1) / 16) : 0;
  const n = total - full * 16;
  const offset = full * 16;
  const V = spiralVertices();
  const pt = p => `${p[0].toFixed(3)} ${(-p[1]).toFixed(3)}`;
  const tri = k => `M0 0L${pt(V[k - 1])}L${pt(V[k])}Z`;
  const X = x => (((x + 3.1) / 7.6) * 100).toFixed(2);
  const Y = y => (((-y + 2.3) / 6.2) * 100).toFixed(2);

  const paths = Array(7).fill('');
  let yellow = '';
  let ghost = '';
  const labels = [];
  for (let k = 1; k <= 16; k++) {
    if (k > n) { ghost += tri(k); continue; }
    const g = offset + k;
    const d = dayOf(g);
    if (d === spiralDay) yellow += tri(k); else paths[d] += tri(k);
    const u = V[k - 1];
    const w = V[k];
    const cls = d === spiralDay ? 'is-y' : (SPIRAL_LIGHT_DAYS.has(d) ? 'is-l' : '');
    labels.push(`<span class="nb-spiral-lb ${cls}" style="left:${X((u[0] + w[0]) * 0.37)}%;top:${Y((u[1] + w[1]) * 0.37)}%">${g}</span>`);
  }
  if (n > 0) {
    const e0 = V[n - 1];
    const e1 = V[n];
    const mx = (e0[0] + e1[0]) / 2;
    const my = (e0[1] + e1[1]) / 2;
    const ml = Math.hypot(mx, my);
    labels.push(`<span class="nb-spiral-lb is-out" style="left:${X(mx + 0.26 * mx / ml)}%;top:${Y(my + 0.26 * my / ml)}%">1</span>`);
    const cs = Math.cos(0.122);
    const sn = Math.sin(0.122);
    const hx = e1[0] * 0.62;
    const hy = e1[1] * 0.62;
    labels.push(`<span class="nb-spiral-lb is-out" style="left:${X(hx * cs - hy * sn)}%;top:${Y(hx * sn + hy * cs)}%">√${n + 1}</span>`);
  }
  const svgPaths = (list, highlight, stroke) => list.map((d, i) => (d ? `<path d="${d}" style="fill:${SPIRAL_DAY_COLORS[i]}" stroke="#FFFFFF" stroke-width="${stroke}" stroke-linejoin="round"/>` : '')).join('')
    + (highlight ? `<path d="${highlight}" fill="var(--yellow)" stroke="#FFFFFF" stroke-width="${stroke}" stroke-linejoin="round"/>` : '');

  const q = Math.round(Math.sqrt(n + 1));
  const hyp = n === 0 ? '—' : (q * q === n + 1 ? `√${n + 1} = ${q}` : `√${n + 1} ≈ ${Math.sqrt(n + 1).toFixed(2).replace('.', ',')}`);
  const word = count => countLabel('topic_tasks', count).replace(/^\d+\s*/, '');

  const minis = [];
  for (let sp = 0; sp < full; sp++) {
    const m = Array(7).fill('');
    let my = '';
    for (let k = 1; k <= 16; k++) {
      const d = dayOf(sp * 16 + k);
      if (d === spiralDay) my += tri(k); else m[d] += tri(k);
    }
    minis.push(`<figure class="nb-spiral-mini">
      <svg viewBox="-3.1 -2.3 7.6 6.2" role="img" aria-label="${escapeHtml(tr('nb_spiral_coil', { n: sp + 1 }))}">${svgPaths(m, my, 0.05)}</svg>
      <figcaption><b>${escapeHtml(tr('nb_spiral_coil', { n: sp + 1 }))}</b><span>${escapeHtml(tr('nb_spiral_range', { from: sp * 16 + 1, to: sp * 16 + 16 }))}</span></figcaption>
    </figure>`);
  }

  const dayNames = week.map(day => shortWeekday(day.date));
  const dayLong = week.map(day => day.date.toLocaleDateString(progressLocale(), { weekday: 'long' }));
  const days = week.map((day, d) => {
    const cls = ['nb-spiral-day', !day.count ? 'is-empty' : '', d === spiralDay ? 'is-on' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-nb-spiral-day="${d}" aria-pressed="${d === spiralDay}" aria-label="${escapeHtml(`${dayLong[d]}: ${countLabel('topic_tasks', day.count)}`)}"${day.isFuture ? ' disabled' : ''}>
      <span class="dn">${day.count}</span><span class="dl">${escapeHtml(dayNames[d])}</span><i style="background:${SPIRAL_DAY_COLORS[d]}"></i>
    </button>`;
  }).join('');
  const selText = spiralDay >= 0
    ? tr('nb_spiral_day_sel', { day: dayLong[spiralDay], count: countLabel('topic_tasks', week[spiralDay].count) })
    : tr('nb_spiral_day_hint');

  const milestones = [[3, 4, 2], [8, 9, 3], [15, 16, 4]].map(([need, sq, root]) => {
    const on = total >= need;
    return `<div class="nb-spiral-ms${on ? ' is-on' : ''}"><span class="nb-serif">√${sq} = ${root}</span><span class="mt">${escapeHtml(countLabel('topic_tasks', need))}</span>${on ? '<span class="ck" aria-hidden="true">✓</span>' : ''}</div>`;
  }).join('');

  const left = 16 - n;
  return `<section class="progress-block progress-card nb-spiral" aria-labelledby="nb-spiral-title">
    <div class="nb-spiral-main">
      <div class="nb-spiral-copy">
        <span class="nb-eyebrow">${escapeHtml(tr('nb_spiral_eyebrow'))}</span>
        <h2 id="nb-spiral-title"><span class="nb-spiral-n">${total}</span> <span>${escapeHtml(tr('nb_spiral_week', { word: word(total) }))}</span></h2>
        <p class="nb-spiral-coil">${escapeHtml(tr('nb_spiral_current', { n: full + 1, k: n }))}</p>
        <p class="nb-spiral-hyp"><span class="nb-serif">${escapeHtml(hyp)}</span> <span>${escapeHtml(tr('nb_spiral_hyp'))}</span></p>
        <p class="nb-spiral-explain">${escapeHtml(tr('nb_spiral_explain'))}</p>
        <p class="nb-spiral-left">${escapeHtml(n >= 16 ? tr('nb_spiral_full') : tr('nb_spiral_left', { count: countLabel('topic_tasks', left) }))}</p>
        <a class="nb-btn nb-btn-blue" href="${selectedGrade ? '/set' : '/'}">${escapeHtml(tr('nb_spiral_more'))} →</a>
      </div>
      <div class="nb-spiral-fig">
        <svg viewBox="-3.1 -2.3 7.6 6.2" role="img" aria-label="${escapeHtml(tr('nb_spiral_fig', { count: total }))}">
          <path d="${ghost}" fill="none" stroke="var(--rule-2)" stroke-width="0.022" stroke-dasharray="0.09 0.08"/>
          ${svgPaths(paths, yellow, 0.036)}
          <circle cx="0" cy="0" r="0.07" fill="var(--ink-1)"/>
        </svg>
        ${labels.join('')}
      </div>
    </div>
    ${minis.length ? `<div class="nb-spiral-section"><h3>${escapeHtml(tr('nb_spiral_minis'))}</h3><p>${escapeHtml(tr('nb_spiral_minis_text', { n: full }))}</p><div class="nb-spiral-minis">${minis.join('')}</div></div>` : ''}
    <div class="nb-spiral-section"><h3>${escapeHtml(tr('nb_spiral_days'))}</h3><p>${escapeHtml(selText)}</p><div class="nb-spiral-days">${days}</div></div>
    <div class="nb-spiral-section"><h3>${escapeHtml(tr('nb_spiral_int'))}</h3><p>${escapeHtml(tr('nb_spiral_int_text'))}</p><div class="nb-spiral-mss">${milestones}</div></div>
  </section>`;
}

document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-nb-spiral-day]');
  if (!button) return;
  const d = Number(button.dataset.nbSpiralDay);
  spiralDay = spiralDay === d ? -1 : d;
  const block = document.querySelector('.nb-spiral');
  if (block) block.outerHTML = renderSpiralBlock();
  document.querySelector(`[data-nb-spiral-day="${d}"]`)?.focus();
});

function showProgress() {
  showView('progress');
  window.MathTasksProfile?.renderCard();
  const tr = window.MathTasks.t || (k => k);
  setMeta(tr('progress_title'), tr('progress_meta'));
  const root = document.querySelector('#progress-root');
  const lib = window.MathTasksLib;
  if (!root || !lib?.buildProgressSummary) return;
  if (progressSubjectScope === undefined) progressSubjectScope = selectedGrade;

  const s = progressSummary();
  // Значки, заработанные вне страницы (с другого устройства, до обновления), — записать тихо.
  recordAchievements(s, { toast: false });
  const earnedAt = getEarnedAchievements() || {};
  let seenAt = 0;
  try { seenAt = Number(localStorage.getItem(ACHIEVEMENTS_SEEN_KEY)) || 0; } catch {}
  const section = (title, body, extra = '') => `<section class="progress-block"><h2>${escapeHtml(title)}${extra}</h2>${body}</section>`;


  const startHref = selectedGrade ? gradeHref(selectedGrade) : '/';
  const empty = s.solved || s.controlWorks.count
    ? ''
    : `<p class="progress-empty">${escapeHtml(tr('progress_empty'))} <a href="${startHref}">${escapeHtml(tr('progress_empty_link'))}</a></p>`;


  const continueBlock = s.inProgress.length
    ? section(tr('progress_continue_title'), `<div class="progress-list">${s.inProgress.slice(0, 6).map(row => progressTopicRow(row)).join('')}</div>`)
    : '';

  const earnedCount = s.achievements.filter(a => a.earned).length;
  const badges = s.achievements.map(a => {
    const isNew = a.earned && Number(earnedAt[a.id]) > seenAt;
    return `
    <li class="progress-badge${a.earned ? ' is-earned' : ''}${isNew ? ' is-new' : ''}">
      ${isNew ? `<span class="progress-badge-new">${escapeHtml(tr('progress_badge_new'))}</span>` : ''}
      <span class="progress-badge-icon" aria-hidden="true">${a.icon}</span>
      <strong>${escapeHtml(tr(`ach_${a.id}`))}</strong>
      <small>${escapeHtml(tr(`ach_${a.id}_desc`))}</small>
      ${!a.earned && a.counted ? `<span class="progress-badge-count">${a.value}/${a.goal}</span>` : ''}
    </li>`;
  }).join('');
  // Страницу увидели — «Новое» снимется при следующем показе.
  try { localStorage.setItem(ACHIEVEMENTS_SEEN_KEY, String(Date.now())); } catch {}
  const achievements = section(tr('progress_achievements_title'), `<ul class="progress-badges">${badges}</ul>`,
    ` <small>${escapeHtml(tr('progress_achievements_count', { earned: earnedCount, total: s.achievements.length }))}</small>`);

  const cwRows = s.controlWorks.list.map(result => {
    const topic = allTopics.find(item => item.id === result.topicId);
    if (!topic) return '';
    const slug = encodeURIComponent(topic.slug);
    const percent = result.percent ?? (result.total ? Math.round((result.score / result.total) * 100) : 0);
    const date = result.date ? new Date(result.date).toLocaleDateString(progressLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    return `<div class="progress-cw sec-${ucSection(topic)}">
      <a class="progress-cw-topic" href="/topic/${slug}">${escapeHtml(topicTitleOf(topic))}</a>
      ${date ? `<time datetime="${escapeHtml(result.date)}">${escapeHtml(date)}</time>` : '<span></span>'}
      <span class="progress-cw-grade${Number(result.grade) < 4 ? ' is-low' : ''}" title="${percent}%">${escapeHtml(tr('progress_cw_grade', { grade: result.grade }))}</span>
      <a class="progress-cw-retry" href="/control-work/${slug}">${escapeHtml(tr('progress_cw_retry'))}</a>
    </div>`;
  }).join('');
  const cwBlock = cwRows ? section(tr('progress_cw_title'), `<div class="progress-list">${cwRows}</div>`) : '';

  root.innerHTML = [
    renderProgressStats(s),
    empty,
    renderSpiralBlock(),
    renderProgressActivity(s, getActivity()),
    `<div class="progress-columns">${renderProgressSubjects(s)}${renderProgressWeakSpots(s)}</div>`,
    `<section class="progress-block progress-card"><div class="progress-block-head"><h2>${escapeHtml(tr('progress_recent_title'))}</h2></div><div id="progress-recent"></div></section>`,
    continueBlock,
    achievements,
    cwBlock,
    `<p class="progress-note">${escapeHtml(tr('progress_storage_note'))}</p>`
  ].join('');
  fillProgressRecent(s.recent);
}

/* ── Контрольные работы (Pārbaudes darbi) ─────────────────────────── */

function getControlWorkStorage() {
  try {
    const raw = localStorage.getItem('math-tasks:control-works');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function getControlWorkResult(topicId) {
  const store = getControlWorkStorage();
  return store[topicId] || null;
}

function saveControlWorkResult(topicId, result) {
  try {
    const store = getControlWorkStorage();
    store[topicId] = {
      ...result,
      date: new Date().toISOString()
    };
    localStorage.setItem('math-tasks:control-works', JSON.stringify(store));
  } catch (err) {
    console.warn('Could not save control work result', err);
  }
  checkAchievements();
}

/* Составленные работы, куда входит тема, — ссылками под карточкой
   контрольной: работа по нескольким темам иначе нашлась бы только в
   разделе «Контрольные работы». */
async function appendTopicPapers(topicId, slot) {
  /* Работа по одной теме и так стоит на её странице вместо автоматической —
     ссылка на неё была бы ссылкой на саму себя. */
  const papers = (await listTopicPapers(topicId)).filter(paper => Number(paper.topic_id) !== Number(topicId));
  if (!papers.length || !slot || slot.hidden) return;
  const tr = window.MathTasks.t || (k => k);
  slot.insertAdjacentHTML('beforeend', `
    <div class="cw-paper-links">
      <span class="cw-paper-links-label">${escapeHtml(tr('cw_papers_title'))}</span>
      ${window.MathTasksLib.groupPaperVariants(papers, paperTitle).map(group => paperWorkCard(group, { compact: true })).join('')}
    </div>`);
}

/* Одна составленная контрольная со всеми вариантами: название, сколько
   заданий и минут, кнопки вариантов «A», «B», «C» (у каждого — печать).
   Работа без вариантов — одной кнопкой «Начать». */
function paperWorkCard(group, { compact = false } = {}) {
  const tr = window.MathTasks.t || (k => k);
  const first = group.variants[0]?.paper;
  if (!first) return '';
  const count = (first.exam_paper_items || []).length;
  const minutes = window.MathTasksLib.paperMinutes ? window.MathTasksLib.paperMinutes(first) : first.minutes;
  const facts = [count ? countLabel('topic_tasks', count) : '', minutes ? `${minutes} ${tr('cw_minutes_short')}` : ''].filter(Boolean).join(' · ');
  const buttons = group.variants.map(({ paper, variant }) => `<span class="print-set-pair cw-variant-pair">`
    + `<a class="cw-variant-btn" href="/control-work/${encodeURIComponent(paper.slug)}"${variant ? ` aria-label="${escapeHtml(tr('cw_variant_aria', { title: group.title, v: variant })).replace(/"/g, '&quot;')}"` : ''}>${escapeHtml(variant ? (compact ? tr('cw_variant_short', { v: variant }) : variant) : tr('cw_start_short'))}</a>`
    + `${printSetButton(`paper:${paper.slug}`, true)}</span>`).join('');
  if (compact) {
    return `<span class="cw-work-inline"><span class="cw-work-inline-title">${escapeHtml(group.title)}${facts ? ` · ${escapeHtml(facts)}` : ''}</span>${buttons}</span>`;
  }
  return `
    <div class="cw-work-card">
      <h3 class="cw-cat-title"><a href="/control-work/${encodeURIComponent(first.slug)}">${escapeHtml(group.title)}</a></h3>
      ${facts ? `<p class="cw-work-facts">${escapeHtml(facts)}</p>` : ''}
      <div class="cw-variant-row">
        ${group.variants.some(item => item.variant) ? `<span class="cw-variant-label">${escapeHtml(tr('cw_variants_label'))}</span>` : ''}
        ${buttons}
      </div>
    </div>`;
}

/* Ступень каталога, к которой относится работа: по первой теме работы,
   которую знает сайт. Неизвестная — null (такие идут в общий блок сверху). */
function paperStageBucket(paper) {
  const ids = [paper.topic_id, ...(paper.exam_paper_topics || []).map(item => item.topic_id)].filter(Boolean).map(Number);
  for (const id of ids) {
    const topic = allTopics.find(item => Number(item.id) === id);
    if (topic) return getTopicGradeBucket(topic);
  }
  return null;
}

// Составленные контрольные в начале раздела «Контрольные работы».
async function renderCatalogPapers() {
  const block = document.querySelector('#cw-papers-block');
  try {
    if (block) await fillCatalogPapers(block);
  } finally {
    delete document.querySelector('#cw-catalog-list')?.dataset.papersPending;
  }
}

/* Пока составленные работы не пришли, «Учебник» держит карточки тем
   невидимыми (uchebnik.css, раздел 19): работы встают над ними, и без этого
   вся сетка прыгала вниз — сдвиг вёрстки ~0,5. Запрос медленный — через
   1,5 с карточки показываются в любом случае. */
let cwPapersPendingTimer = 0;
function holdCatalogForPapers() {
  const list = document.querySelector('#cw-catalog-list');
  if (!list) return;
  list.dataset.papersPending = '1';
  clearTimeout(cwPapersPendingTimer);
  cwPapersPendingTimer = setTimeout(() => { delete list.dataset.papersPending; }, 1500);
}

async function fillCatalogPapers(block) {
  const papers = await listCwPapers();
  const tr = window.MathTasks.t || (k => k);
  const groups = window.MathTasksLib.groupPaperVariants(papers, paperTitle);
  /* Работа — в ступени своего класса (места под неё рисует
     showControlWorksCatalog); если ступени на странице нет — в общий блок. */
  const slots = new Map([...document.querySelectorAll('[data-stage-papers]')].map(el => [el.dataset.stagePapers, el]));
  const byStage = new Map();
  const loose = [];
  groups.forEach(group => {
    const bucket = paperStageBucket(group.variants[0].paper);
    const stage = bucket === null ? null : CW_STAGES.find(item => item.match(bucket));
    if (stage && slots.has(stage.id)) {
      if (!byStage.has(stage.id)) byStage.set(stage.id, []);
      byStage.get(stage.id).push(group);
    } else {
      loose.push(group);
    }
  });
  slots.forEach((slot, id) => {
    const list = byStage.get(id) || [];
    slot.hidden = !list.length;
    slot.innerHTML = list.length ? `
      <h3 class="cw-stage-sub">${escapeHtml(tr('cw_papers_catalog_title'))}</h3>
      <div class="cw-catalog-grid cw-works-grid">${list.map(group => paperWorkCard(group)).join('')}</div>
      <h3 class="cw-stage-sub">${escapeHtml(tr('cw_auto_title'))}</h3>` : '';
  });
  if (!loose.length) {
    block.hidden = true;
    block.innerHTML = '';
    return;
  }
  block.hidden = false;
  block.innerHTML = `
    <h2 class="cw-papers-title">${escapeHtml(tr('cw_papers_catalog_title'))}</h2>
    <div class="cw-catalog-grid cw-works-grid">${loose.map(group => paperWorkCard(group)).join('')}</div>`;
}

function renderTopicControlWorkCard(topic, tasks) {
  const slot = document.querySelector('#topic-control-work-slot');
  if (!slot) return;
  const tr = window.MathTasks.t || (k => k);
  if (!tasks || tasks.length < MIN_CONTROL_WORK_TASKS) {
    slot.hidden = true;
    slot.innerHTML = '';
    return;
  }

  const prevResult = getControlWorkResult(topic.id);
  const cwTasks = window.MathTasksLib?.selectControlWorkTasks ? window.MathTasksLib.selectControlWorkTasks(tasks) : tasks.slice(0, 5);
  const cwCount = cwTasks.length;

  let statusBadge = '';
  if (prevResult) {
    statusBadge = `
      <div class="cw-card-status done">
        <span class="cw-status-icon">🏆</span>
        <span class="cw-status-text">${escapeHtml(tr('cw_status_done', { percent: prevResult.percent, grade: prevResult.grade }))}</span>
      </div>
    `;
  }

  slot.hidden = false;
  void appendTopicPapers(topic.id, slot);
  slot.innerHTML = `
    <div class="topic-control-work-card" id="topic-control-work">
      <div class="cw-card-top">
        <span class="cw-badge">${escapeHtml(tr('cw_badge'))}</span>
        ${statusBadge}
      </div>
      <div class="cw-card-main">
        <h3 class="cw-card-title">${escapeHtml(tr('cw_topic_card_title'))}</h3>
        <p class="cw-card-desc">${escapeHtml(tr('cw_topic_card_desc'))}</p>
        <ul class="cw-card-features">
          <li>⏱️ ${escapeHtml(tr('cw_feature_time'))}</li>
          <li>📝 ${escapeHtml(tr('cw_feature_tasks'))}</li>
          <li>📊 ${escapeHtml(tr('cw_feature_eval'))}</li>
        </ul>
      </div>
      <div class="cw-card-actions">
        <a href="/control-work/${encodeURIComponent(topic.slug)}" class="primary-button cw-start-btn">
          ${escapeHtml(prevResult ? tr('cw_retry_btn') : tr('btn_start_cw'))} · ${escapeHtml(tr('cw_tasks_count', { count: cwCount }))} →
        </a>
        ${printSetButton(`topic:${topic.id}`)}
      </div>
    </div>
  `;
}

let currentCwTopic = null;
let currentCwTasks = [];
let currentCwUserAnswers = {};
let currentCwTimer = null;
let currentCwSubmitted = false;
let currentCwMode = 'cw'; // 'cw' — контрольная темы, 'exam' — пробный экзамен
/* Верный по сути ответ автопроверка может не принять из-за записи. Такие
   задачи ученик отмечает сам после сдачи, и работа пересобирается целиком:
   оценка и сохранённый результат должны сойтись с новым числом верных. */
let currentCwAccepted = new Set();
let currentCwElapsedSec = 0;
let currentCwViolations = 0;
let currentExamKind = null;
let currentExamSession = null;
let currentExamPaper = null;
/* Экзамен по частям (формат VISC): все задачи варианта, части с баллами
   (они живут и после сдачи — для итога) и баллы задач текущего экрана. */
let currentExamAllTasks = [];
let currentExamParts = null;
let currentExamPointsById = new Map();
let currentCwPaperSlug = null;
/* Результат для учителя (worker/cw.js): какая работа и номер попытки.
   Номер создаётся при сдаче; пересчёт после «Ответ всё же совпал» шлёт тот же
   номер, и строка у учителя обновляется, а не дублируется. */
let currentCwPaper = null;
let currentCwAttempt = null;
let currentCwNick = '';
const CW_NICK_KEY = 'math-tasks:cw-nick';

/* ── Честный режим контрольной и экзамена ──────────────────────────
   Пока идёт работа, уход со страницы — другая вкладка, другое приложение,
   окно поверх браузера — и клавиша PrintScreen блокируют решение на
   минуту; время работы при этом идёт. Снимок экрана на телефоне браузер
   не видит вообще: ловится только уход в другое приложение, например
   чтобы снимком поделиться. Конец блокировки хранится в localStorage —
   перезагрузка страницы его не снимает. */
const CW_LOCK_KEY = 'math-tasks:cw-lock';
const CW_LOCK_MS = 60 * 1000;
let cwGuardObj = null;
let cwGuardActive = false;
let cwBlurTimer = null;
let cwLockTicker = null;

const cwGuard = () => (cwGuardObj ||= window.MathTasksLib.createFocusGuard({ lockMs: CW_LOCK_MS }));

function storedCwLock() {
  try {
    return Number(JSON.parse(localStorage.getItem(CW_LOCK_KEY) || '{}').lockedUntil) || 0;
  } catch {
    return 0;
  }
}

function beginCwGuard({ lockedUntil = 0, violations = 0 } = {}) {
  cwGuard().restore({ lockedUntil: Math.max(lockedUntil, storedCwLock()), violations });
  cwGuardActive = true;
  renderCwLock();
}

function endCwGuard() {
  cwGuardActive = false;
  clearTimeout(cwBlurTimer);
  renderCwLock();
}

const isCwLocked = () => cwGuardActive && cwGuard().remaining() > 0;

function onCwViolation() {
  const guard = cwGuard();
  try { localStorage.setItem(CW_LOCK_KEY, JSON.stringify({ lockedUntil: guard.lockedUntil })); } catch {}
  if (currentCwMode === 'exam' && currentExamSession) {
    currentExamSession.violations = guard.violations;
    currentExamSession.lockedUntil = guard.lockedUntil;
    saveExamSession();
  }
  renderCwLock();
}

/* Блокировка — экран поверх работы с обратным отсчётом; задания, поля
   ответа и «Сдать» на это время недоступны (inert). */
function renderCwLock() {
  const overlay = document.querySelector('#cw-lock');
  if (!overlay) return;
  const locked = isCwLocked();
  overlay.hidden = !locked;
  for (const selector of ['#cw-task-list', '#cw-sticky-bar', '#cw-actions-bar']) {
    const element = document.querySelector(selector);
    if (element) element.inert = locked;
  }
  clearInterval(cwLockTicker);
  if (!locked) return;
  const tick = () => {
    const rest = cwGuard().remaining();
    const time = document.querySelector('#cw-lock-time');
    if (time) time.textContent = window.MathTasksLib.formatTimerDisplay(Math.ceil(rest / 1000));
    if (rest <= 0) renderCwLock();
  };
  tick();
  cwLockTicker = setInterval(tick, 250);
}

document.addEventListener('visibilitychange', () => {
  if (!cwGuardActive) return;
  if (document.hidden) cwGuard().leave();
  else if (cwGuard().back()) onCwViolation();
});
window.addEventListener('blur', () => {
  if (!cwGuardActive) return;
  clearTimeout(cwBlurTimer);
  // Мгновенная потеря фокуса — клик по адресной строке, системное окно — не уход.
  cwBlurTimer = setTimeout(() => {
    if (cwGuardActive && !document.hasFocus()) cwGuard().leave();
  }, 1500);
});
window.addEventListener('focus', () => {
  clearTimeout(cwBlurTimer);
  if (cwGuardActive && cwGuard().back()) onCwViolation();
});
document.addEventListener('keyup', event => {
  if (cwGuardActive && event.key === 'PrintScreen') {
    cwGuard().strike();
    onCwViolation();
  }
});
// Закрыл вкладку посреди экзамена и открыл снова — это тоже уход.
window.addEventListener('pagehide', () => {
  if (cwGuardActive && currentCwMode === 'exam' && currentExamSession && !currentCwSubmitted) {
    currentExamSession.away = true;
    saveExamSession();
  }
});

/* Ушли с работы по ссылке внутри сайта: таймер и честный режим встают.
   Незаконченный экзамен запоминает уход — вернувшись, ученик получит ту
   же минуту блокировки, что и за другую вкладку. */
function leaveCwWork() {
  if (!cwGuardActive) return;
  if (currentCwMode === 'exam' && currentExamSession && !currentCwSubmitted) {
    currentExamSession.away = true;
    saveExamSession();
  }
  endCwGuard();
  if (currentCwTimer) currentCwTimer.stop();
}

/* Время работы: большие цифры в шапке и строка «время · отвечено · Сдать»,
   прилипающая к верху экрана. Последние 10 минут — жёлтым, последняя — красным. */
function showCwTime(seconds) {
  const text = window.MathTasksLib.formatTimerDisplay(seconds);
  for (const element of document.querySelectorAll('#cw-timer-display, #cw-sticky-time')) {
    element.textContent = text;
    element.classList.toggle('is-low', seconds <= 600 && seconds > 60);
    element.classList.toggle('warning', seconds <= 60 && seconds > 0);
  }
}

function startCwTimer(seconds) {
  if (currentCwTimer) currentCwTimer.stop();
  showCwTime(seconds);
  currentCwTimer = window.MathTasksLib.createExamTimer({ initialSeconds: seconds });
  currentCwTimer.on((event, state) => {
    if (event === 'tick') showCwTime(state.seconds);
    else if (event === 'finish' && !currentCwSubmitted) submitControlWork(true);
  });
  currentCwTimer.start();
}

/* Кнопки «Сдать»: в 1-й части экзамена они завершают часть. Подпись — через
   data-i18n, чтобы смена языка её не сбивала. */
function setCwSubmitLabels(finishPart) {
  const tr = window.MathTasks.t || (k => k);
  [['#cw-submit-btn', 'cw_submit_btn'], ['[data-cw-submit]', 'cw_submit_short']].forEach(([selector, key]) => {
    document.querySelectorAll(selector).forEach(button => {
      const wanted = finishPart ? 'exam_finish_part1' : key;
      /* Без раннего выхода и со снятым таймером «нажмите ещё раз»: иначе он
         через 4 с вернул бы старую подпись «Завершить 1-ю часть» во 2-ю часть. */
      clearTimeout(button.confirmTimer);
      button.dataset.i18n = wanted;
      button.dataset.confirm = '';
      button.textContent = tr(wanted);
    });
  });
}

function showCwWorkBars(on) {
  const bar = document.querySelector('#cw-sticky-bar');
  if (bar) bar.hidden = !on;
  const submitBtn = document.querySelector('#cw-submit-btn');
  if (submitBtn) submitBtn.hidden = !on;
  updateCwProgress();
}

function updateCwProgress() {
  const element = document.querySelector('#cw-sticky-progress');
  if (!element) return;
  const answered = currentCwTasks.filter(task => String(currentCwUserAnswers[task.id] || '').trim()).length;
  element.textContent = (window.MathTasks.t || (k => k))('cw_answered', { done: answered, total: currentCwTasks.length });
}

function rememberCwAnswer(taskId, value) {
  currentCwUserAnswers[taskId] = value;
  if (currentCwMode === 'exam' && currentExamSession) {
    currentExamSession.answers[taskId] = value;
    saveExamSession();
  }
  updateCwProgress();
}

/* «Сдать» при пустых ответах — только вторым нажатием: случайное касание
   на телефоне не должно сдать экзамен за час до конца. Без confirm():
   он уводит фокус со страницы и засчитался бы как уход. */
function requestCwSubmit(button) {
  if (currentCwSubmitted || isCwLocked()) return;
  document.querySelectorAll('.cw-answer-input').forEach(input => {
    const taskId = Number(input.dataset.taskId);
    if (taskId) currentCwUserAnswers[taskId] = input.value.trim();
  });
  const empty = currentCwTasks.filter(task => !String(currentCwUserAnswers[task.id] || '').trim()).length;
  if (empty && button.dataset.confirm !== '1') {
    const tr = window.MathTasks.t || (k => k);
    button.dataset.label = button.textContent;
    button.dataset.confirm = '1';
    button.textContent = tr('cw_submit_confirm', { count: empty });
    clearTimeout(button.confirmTimer);
    button.confirmTimer = setTimeout(() => {
      button.dataset.confirm = '';
      button.textContent = button.dataset.label;
    }, 4000);
    return;
  }
  submitControlWork();
}

/* Один экран на контрольную и экзамен: режим меняет плашку и описание
   в шапке и сбрасывает прошлую работу. */
function setCwMode(mode, kind = null) {
  renderCwVariantSwitch(null);
  endCwGuard();
  if (currentCwTimer) currentCwTimer.stop();
  currentCwMode = mode;
  currentExamKind = kind;
  currentCwPaperSlug = null;
  currentCwPaper = null;
  currentCwAttempt = null;
  if (mode !== 'exam') currentExamSession = null;
  currentExamAllTasks = [];
  currentExamParts = null;
  currentExamPointsById = new Map();
  setCwSubmitLabels(false);
  currentCwTopic = null;
  currentCwTasks = [];
  currentCwUserAnswers = {};
  currentCwSubmitted = false;
  currentCwAccepted = new Set();
  showCwWorkBars(false);
  const nickWrap = document.querySelector('#cw-nick-wrap');
  if (nickWrap) nickWrap.hidden = mode !== 'cw';
  if (mode === 'cw') fillCwNick();
  const tr = window.MathTasks.t || (k => k);
  const badge = document.querySelector('.cw-badge');
  const badgeKey = mode === 'exam' ? 'exam_badge' : 'cw_badge';
  if (badge) {
    badge.dataset.i18n = badgeKey;
    badge.textContent = tr(badgeKey);
  }
  const desc = document.querySelector('#cw-desc');
  if (desc) {
    desc.dataset.i18n = 'cw_topic_card_desc';
    desc.textContent = tr('cw_topic_card_desc');
  }
  const resCard = document.querySelector('#cw-result-card');
  if (resCard) {
    resCard.hidden = true;
    resCard.innerHTML = '';
  }
}

/* ── Пробный экзамен ──────────────────────────────────────────────
   Тот же экран, что у контрольной: задания из всех тем уровня, таймер на
   всё время экзамена, автопроверка и оценка по 10-балльной шкале VISC.
   Сессия хранится в браузере: перезагрузка не сбрасывает ни вариант, ни
   ответы, ни время, ни блокировку. */
const EXAM_SESSION_KEY = 'math-tasks:exam-session';
const EXAM_RESULTS_KEY = 'math-tasks:exam-results';

function loadExamSession(kind) {
  try {
    const session = JSON.parse(localStorage.getItem(EXAM_SESSION_KEY) || 'null');
    return session && session.kind === kind && Array.isArray(session.ids) ? session : null;
  } catch {
    return null;
  }
}

function saveExamSession() {
  try {
    if (currentExamSession) localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(currentExamSession));
    else localStorage.removeItem(EXAM_SESSION_KEY);
  } catch {}
}

function saveExamResult(kind, result, replaceLast = false) {
  try {
    const list = JSON.parse(localStorage.getItem(EXAM_RESULTS_KEY) || '[]');
    // Пересчёт после «Ответ всё же совпал» — та же сдача, а не вторая попытка.
    if (replaceLast && list[0]?.kind === kind) list[0] = { ...list[0], ...result };
    else list.unshift({ kind, ...result, at: Date.now() });
    localStorage.setItem(EXAM_RESULTS_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {}
}

/* ── Собранный вариант ────────────────────────────────────────────
   Вариант, составленный в админке: задачи, их порядок, время и части
   заданы вручную. Берём только опубликованный. Если таблиц ещё нет или
   доступ закрыт, запрос молча возвращает пусто и работа идёт по-старому,
   случайным вариантом: страница экзамена не должна падать из-за этого. */
const PAPER_SELECT = 'id,slug,title,title_lv,kind,level,topic_id,minutes,parts,exam_paper_items(task_id,position,part)';

async function fetchPaper(apply) {
  if (!db) return null;
  try {
    const { data, error } = await apply(db.from('exam_papers').select(PAPER_SELECT).eq('is_published', true)).limit(1);
    if (error || !Array.isArray(data) || !data.length) return null;
    return data[0];
  } catch {
    return null;
  }
}

const paperTitle = paper => {
  const isLv = window.MathTasksI18n?.getLang?.() === 'lv';
  return (isLv && paper?.title_lv) || paper?.title || '';
};

/* Задачи варианта в заданном порядке. Публикацию здесь не спрашиваем:
   задание, составленное для работы, остаётся черновиком и видно только
   внутри неё — это разрешает правило доступа в миграции 026. Удалённая
   задача просто выпадет из списка. */
async function fetchPaperTasks(paper) {
  const items = paper?.exam_paper_items || [];
  if (!items.length || !db) return [];
  const { data, error } = await db.from('tasks').select(TASK_SELECT).in('id', items.map(item => item.task_id));
  if (error) return [];
  return window.MathTasksLib.orderPaperTasks(items, data || []);
}

// Собранные варианты уровня — ссылками под правилами, рядом со случайным.
async function listLevelPapers(level) {
  if (!db) return [];
  try {
    const { data, error } = await db.from('exam_papers')
      .select('slug,title,title_lv')
      .eq('is_published', true).eq('kind', 'exam').eq('level', level)
      .order('id');
    return error ? [] : (data || []);
  } catch {
    return [];
  }
}

/* Работы, в которые входит эта тема. Контрольная может охватывать
   несколько тем сразу, поэтому связь лежит отдельной таблицей. */
async function listTopicPapers(topicId) {
  if (!db) return [];
  try {
    const { data, error } = await db.from('exam_papers')
      .select('slug,title,title_lv,minutes,topic_id,exam_paper_items(task_id),exam_paper_topics!inner(topic_id)')
      .eq('is_published', true).eq('kind', 'cw').eq('exam_paper_topics.topic_id', topicId)
      .order('id');
    return error ? [] : (data || []);
  } catch {
    return [];
  }
}

// Все составленные контрольные — для раздела «Контрольные работы».
async function listCwPapers() {
  if (!db) return [];
  try {
    const { data, error } = await db.from('exam_papers')
      .select('slug,title,title_lv,minutes,parts,topic_id,exam_paper_items(task_id),exam_paper_topics(topic_id)')
      .eq('is_published', true).eq('kind', 'cw')
      .order('id');
    return error ? [] : (data || []);
  } catch {
    return [];
  }
}

// Части: у уровня это объекты { minutes, points, … }, у собранного варианта — объекты или числа.
const partsMinutesOf = parts => (Array.isArray(parts) ? parts : [])
  .map(part => (typeof part === 'number' ? part : Number(part?.minutes) || 0))
  .filter(minutes => minutes > 0);

async function startExam(kindOrSlug, { fresh = false } = {}) {
  showView('control-work');
  resetListBlocks();
  setCwMode('exam', kindOrSlug);
  const tr = window.MathTasks.t || (k => k);
  const lib = window.MathTasksLib;
  const list = document.querySelector('#cw-task-list');
  const config = lib.EXAM_KINDS[kindOrSlug] || null;
  const paper = config ? null : await fetchPaper(query => query.eq('kind', 'exam').eq('slug', kindOrSlug));
  currentExamPaper = paper;

  const title = paper ? paperTitle(paper) : (config ? tr(`home_exam_title_${kindOrSlug}`) : tr('exam_not_found'));
  const crumbs = document.querySelector('#cw-breadcrumb');
  if (crumbs) {
    crumbs.innerHTML = `<a href="/">${escapeHtml(tr('nav_home'))}</a><span class="crumb-sep">/</span>`
      + `<a href="/exams">${escapeHtml(tr('nav_exams'))}</a><span class="crumb-sep">/</span><span>${escapeHtml(title)}</span>`;
  }
  const titleEl = document.querySelector('#cw-title');
  if (titleEl) titleEl.textContent = title;
  const desc = document.querySelector('#cw-desc');
  if (!config && !paper) {
    if (desc) desc.textContent = '';
    if (list) list.innerHTML = `<p class="empty-state">${escapeHtml(tr('exam_not_found'))}</p>`;
    return;
  }

  const minutes = paper ? lib.paperMinutes(paper) : config.minutes;
  const count = paper ? (paper.exam_paper_items || []).length : config.tasks;
  const parts = partsMinutesOf(paper ? paper.parts : config.parts);
  // Уровень в формате VISC: части со своим временем, баллами и калькулятором.
  const visc = !paper && config.parts.every(part => typeof part === 'object');
  const totalPoints = visc ? config.parts.reduce((sum, part) => sum + part.points, 0) : 0;
  const descText = visc
    ? tr('exam_desc_visc', { parts: config.parts.length, points: totalPoints, minutes })
    : tr('exam_desc', { count, minutes });
  if (desc) {
    delete desc.dataset.i18n;
    desc.textContent = descText;
  }
  setMeta(title, descText);
  showCwTime(minutes * 60);

  const session = fresh ? null : loadExamSession(kindOrSlug);
  if (session) {
    await runExam(session);
    return;
  }
  // У случайного варианта уровня под правилами — список собранных вариантов.
  const papers = config ? await listLevelPapers(kindOrSlug) : [];
  const papersHtml = papers.length ? `
    <div class="exam-papers">
      <span class="exam-papers-label">${escapeHtml(tr('exam_papers_title'))}</span>
      ${papers.map(item => `<span class="print-set-pair"><a class="exam-paper-link" href="/exam/${encodeURIComponent(item.slug)}">${escapeHtml(paperTitle(item))}</a>${printSetButton(`paper:${item.slug}`, true)}</span>`).join('')}
    </div>` : '';
  if (list) {
    list.innerHTML = `
      <section class="exam-intro">
        <ul class="exam-rules">
          ${visc ? `
          ${config.parts.map((part, i) => `<li>${escapeHtml(tr('exam_rule_part', {
            n: i + 1, tasks: part.tasks, points: part.points, minutes: part.minutes,
            calc: tr(part.calc ? 'exam_calc_yes' : 'exam_calc_no')
          }))}</li>`).join('')}
          <li>${escapeHtml(tr('exam_rule_break'))}</li>
          <li>${escapeHtml(tr('exam_rule_pass', { percent: config.passPercent }))}</li>
          <li>${escapeHtml(tr('exam_rule_formulas'))}</li>` : `
          <li>${escapeHtml(tr('exam_rule_time', { minutes }))}</li>
          ${parts.length > 1 ? `<li>${escapeHtml(tr('exam_rule_parts', { parts: parts.join(' + ') }))}</li>` : ''}
          <li>${escapeHtml(tr('exam_rule_tasks', { count }))}</li>`}
          <li>${escapeHtml(tr('exam_rule_guard'))}</li>
          <li>${escapeHtml(tr('exam_rule_save'))}</li>
        </ul>
        <div class="exam-intro-actions">
          <button type="button" class="primary-button exam-start-btn" data-exam-start="${escapeHtml(kindOrSlug)}">${escapeHtml(tr('exam_start_btn'))}</button>
          ${printSetButton(config ? `exam:${kindOrSlug}` : `paper:${kindOrSlug}`)}
        </div>
        ${config ? `<p class="print-set-note">${escapeHtml(tr('print_exam_random_note'))}</p>` : ''}
      </section>
      ${papersHtml}`;
  }
}

/* Пул задач уровня для варианта: только поля, нужные выбору (тема,
   сложность, автопроверка), — у «9 класса» это тысячи задач трёх классов,
   полные строки с решениями на двух языках качать незачем. Тем у уровня
   десятки: .in() по ним — адрес приемлемой длины, а fetchAllRows пройдёт по
   страницам, если задач больше тысячи. */
const EXAM_POOL_SELECT = 'id, topic_id, difficulty, answer_latex, answer_check';
async function fetchExamPool(config) {
  const lib = window.MathTasksLib;
  const grades = config.grades || [config.grade];
  const topicGrade = new Map(allTopics.map(topic => [topic.id, Number(topic.grade)]));
  const topicIds = allTopics.filter(topic => grades.includes(Number(topic.grade))).map(topic => topic.id);
  if (!topicIds.length || !db) return { data: [], error: null };
  const { data, error } = await lib.fetchAllRows(() => db.from('tasks').select(EXAM_POOL_SELECT).eq('is_published', true).in('topic_id', topicIds).order('id'));
  if (error) return { data: null, error };
  return { data: (data || []).map(task => ({ ...task, topic_grade: topicGrade.get(task.topic_id) })), error: null };
}

// «Начать экзамен»: собрать вариант и запустить время.
async function beginExam(kindOrSlug) {
  const tr = window.MathTasks.t || (k => k);
  const lib = window.MathTasksLib;
  const list = document.querySelector('#cw-task-list');
  if (!list) return;
  const config = lib.EXAM_KINDS[kindOrSlug] || null;
  const paper = config ? null : (currentExamPaper || await fetchPaper(query => query.eq('kind', 'exam').eq('slug', kindOrSlug)));
  if (!config && !paper) return;
  list.innerHTML = `<p class="empty-state">${escapeHtml(tr('state_loading_tasks'))}</p>`;

  let tasks;
  let variant = null;
  if (paper) {
    tasks = await fetchPaperTasks(paper);
  } else {
    const { data: pool, error } = await fetchExamPool(config);
    if (error) {
      list.innerHTML = `<p class="empty-state">${escapeHtml(tr('err_load_tasks'))}</p>`;
      return;
    }
    variant = lib.buildExamVariant(pool, config);
    tasks = variant.flatMap(part => part.tasks);
  }
  if (tasks.length < 3) {
    list.innerHTML = `<p class="empty-state">${escapeHtml(tr('exam_too_few'))}</p>`;
    return;
  }
  const now = Date.now();
  currentExamSession = {
    kind: kindOrSlug,
    ids: tasks.map(task => task.id),
    startedAt: now,
    durationSec: (paper ? lib.paperMinutes(paper) : config.minutes) * 60,
    answers: {},
    violations: 0,
    lockedUntil: 0
  };
  /* Формат VISC: части по очереди, у каждой своё время; между ними перерыв
     по кнопке. Пустая часть (задач не нашлось) выпадает. */
  if (variant) {
    Object.assign(currentExamSession, {
      v: 2,
      parts: variant.filter(part => part.tasks.length).map(part => ({
        ids: part.tasks.map(task => task.id), points: part.points, minutes: part.minutes, calc: part.calc
      })),
      part: 0,
      partStartedAt: now,
      partSpent: [],
      onBreak: false,
      passPercent: config.passPercent || 20
    });
  }
  saveExamSession();
  // Вариант уровня собран по лёгкой выборке — полные задачи runExam дочитает по id.
  await runExam(currentExamSession, variant ? null : tasks);
}

async function runExam(session, tasks = null) {
  const tr = window.MathTasks.t || (k => k);
  const list = document.querySelector('#cw-task-list');
  currentExamSession = session;
  if (!tasks) {
    const { data, error } = await db.from('tasks').select(TASK_SELECT).in('id', session.ids);
    if (error) {
      if (list) list.innerHTML = `<p class="empty-state">${escapeHtml(tr('err_load_tasks'))}</p>`;
      /* Вариант только что собран и ни одного ответа нет — сессию не держим:
         иначе время 1-й части шло бы, пока ученик смотрит на ошибку. */
      if (!Object.values(session.answers || {}).some(value => String(value || '').trim())
        && Date.now() - session.startedAt < 60000) {
        currentExamSession = null;
        saveExamSession();
      }
      return;
    }
    const byId = new Map((data || []).map(task => [task.id, task]));
    tasks = session.ids.map(id => byId.get(id)).filter(Boolean);
  }
  // Задачи варианта сняли с публикации — начинаем заново, а не с пустым листом.
  if (!tasks.length) {
    currentExamSession = null;
    saveExamSession();
    await startExam(session.kind, { fresh: true });
    return;
  }
  currentCwUserAnswers = { ...(session.answers || {}) };
  if (Array.isArray(session.parts) && session.parts.length) {
    runExamPart(session, tasks);
    return;
  }
  currentCwTasks = tasks;
  renderControlWorkCards();
  showCwWorkBars(true);
  beginCwGuard({ lockedUntil: session.lockedUntil || 0, violations: session.violations || 0 });
  if (session.away) {
    session.away = false;
    cwGuard().strike();
    onCwViolation();
  }
  const remaining = session.durationSec - Math.floor((Date.now() - session.startedAt) / 1000);
  if (remaining <= 0) {
    submitControlWork(true);
    return;
  }
  startCwTimer(remaining);
}

// Секунды, оставшиеся у текущей части.
const examPartRemaining = session => {
  const part = session.parts[session.part];
  return part.minutes * 60 - Math.floor((Date.now() - (session.partStartedAt || session.startedAt)) / 1000);
};

/* Экзамен по частям: на экране только задачи текущей части, её время и
   баллы; после сдачи 1-й части — перерыв до кнопки «Начать 2-ю часть». */
function runExamPart(session, tasks) {
  const tr = window.MathTasks.t || (k => k);
  const byId = new Map(tasks.map(task => [task.id, task]));
  currentExamAllTasks = session.ids.map(id => byId.get(id)).filter(Boolean);
  // Порог сдачи едет вместе с частями: итог считается уже после сброса сессии.
  currentExamParts = Object.assign([...session.parts], { passPercent: session.passPercent || 20 });
  if (session.onBreak) {
    renderExamBreak(session);
    return;
  }
  const index = Math.min(session.part || 0, session.parts.length - 1);
  const part = session.parts[index];
  currentExamPointsById = new Map(part.ids.map((id, i) => [id, part.points[i]]));
  currentCwTasks = part.ids.map(id => byId.get(id)).filter(Boolean);
  // Задачи этой части сняли с публикации — не тупик, а новый вариант.
  if (!currentCwTasks.length) {
    currentExamSession = null;
    saveExamSession();
    startExam(session.kind, { fresh: true });
    return;
  }
  renderControlWorkCards();
  const maxPoints = part.points.reduce((sum, value) => sum + value, 0);
  document.querySelector('#cw-task-list')?.insertAdjacentHTML('afterbegin', `
    <div class="exam-part-head">
      <strong>${escapeHtml(tr('exam_part_head', { n: index + 1, points: maxPoints, minutes: part.minutes }))}</strong>
      <span class="exam-part-calc${part.calc ? '' : ' is-off'}">${escapeHtml(tr(part.calc ? 'exam_calc_yes' : 'exam_calc_no'))}</span>
    </div>`);
  setCwSubmitLabels(index < session.parts.length - 1);
  showCwWorkBars(true);
  beginCwGuard({ lockedUntil: session.lockedUntil || 0, violations: session.violations || 0 });
  if (session.away) {
    session.away = false;
    cwGuard().strike();
    onCwViolation();
  }
  const remaining = examPartRemaining(session);
  if (remaining <= 0) {
    submitControlWork(true);
    return;
  }
  startCwTimer(remaining);
}

function renderExamBreak(session) {
  const tr = window.MathTasks.t || (k => k);
  const list = document.querySelector('#cw-task-list');
  showCwWorkBars(false);
  setCwSubmitLabels(false);
  const next = session.parts[session.part];
  showCwTime(next.minutes * 60);
  if (!list) return;
  list.innerHTML = `
    <section class="exam-break">
      <h2>${escapeHtml(tr('exam_break_title', { n: session.part }))}</h2>
      <p>${escapeHtml(tr('exam_break_text', { n: session.part, next: session.part + 1, minutes: next.minutes }))}</p>
      <p class="exam-part-calc${next.calc ? '' : ' is-off'}">${escapeHtml(tr(next.calc ? 'exam_calc_yes' : 'exam_calc_no'))}</p>
      <button type="button" class="primary-button" data-exam-next-part>${escapeHtml(tr('exam_break_start', { n: session.part + 1 }))}</button>
    </section>`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* Сдача не последней части: ответы остаются в сессии, время части
   записывается, честный режим и таймер стоят до кнопки «Начать». */
function finishExamPart(isTimeout = false) {
  const session = currentExamSession;
  document.querySelectorAll('.cw-answer-input').forEach(input => {
    const taskId = Number(input.dataset.taskId);
    if (taskId) session.answers[taskId] = input.value.trim();
  });
  if (currentCwTimer) currentCwTimer.stop();
  const part = session.parts[session.part];
  const spent = isTimeout ? part.minutes * 60
    : Math.min(part.minutes * 60, Math.round((Date.now() - (session.partStartedAt || session.startedAt)) / 1000));
  session.partSpent = [...(session.partSpent || []), spent];
  const guard = cwGuard();
  session.violations = guard.violations;
  session.lockedUntil = 0;
  endCwGuard();
  session.part += 1;
  session.onBreak = true;
  saveExamSession();
  renderExamBreak(session);
}

function startNextExamPart() {
  const session = currentExamSession;
  if (!session?.onBreak) return;
  session.onBreak = false;
  session.partStartedAt = Date.now();
  saveExamSession();
  runExamPart(session, currentExamAllTasks);
}

async function startControlWork(slug) {
  showView('control-work');
  resetListBlocks();
  const tr = window.MathTasks.t || (k => k);
  setCwMode('cw');
  let topic = allTopics.find(item => item.slug === slug);
  if (!topic && db) {
    const { data } = await db.from('topics').select('*').eq('slug', slug).maybeSingle();
    if (data) topic = data;
  }
  if (!topic) {
    /* Адрес не темы — значит, это составленная работа по нескольким темам:
       у неё свой адрес и свой состав. */
    const slugPaper = await fetchPaper(query => query.eq('kind', 'cw').eq('slug', slug));
    if (slugPaper) {
      await runCwPaper(slugPaper);
      return;
    }
    const list = document.querySelector('#cw-task-list');
    if (list) list.innerHTML = `<p class="empty-state">${escapeHtml(tr('err_load_tasks'))}</p>`;
    return;
  }

  currentActiveTopic = topic;
  if (topic.grade && selectedGrade !== topic.grade) {
    applyGrade(topic.grade);
  } else {
    renderSidebar();
  }

  const subject = subjectById(topic.subject_id);
  const topicTitle = topicTitleOf(topic);
  const subjectTitle = loc(subject, 'title');

  const crumbs = [[tr('nav_home') || 'Главная', '/']];
  if (topic.grade) crumbs.push([gradeLabel(topic.grade), gradeHref(topic.grade)]);
  if (subject) crumbs.push([subjectTitle, `/subject/${encodeURIComponent(subject.slug)}`]);
  crumbs.push([topicTitle, `/topic/${encodeURIComponent(topic.slug)}`]);
  crumbs.push([tr('nav_control_works') || 'Контрольная работа', null]);

  const breadcrumbEl = document.querySelector('#cw-breadcrumb');
  if (breadcrumbEl) {
    breadcrumbEl.innerHTML = crumbs
      .map(([label, href]) => (href ? `<a href="${href}">${escapeHtml(label)}</a>` : `<span>${escapeHtml(label)}</span>`))
      .join('<span class="crumb-sep">/</span>');
  }

  const titleEl = document.querySelector('#cw-title');
  if (titleEl) {
    titleEl.textContent = tr('cw_mode_title', { topic: topicTitle });
  }
  setMeta(tr('cw_mode_title', { topic: topicTitle }), metaText('meta_cw_desc', { topic: topicTitle }));

  const cwList = document.querySelector('#cw-task-list');
  if (cwList) {
    cwList.innerHTML = `<p class="empty-state">${escapeHtml(tr('state_loading_tasks'))}</p>`;
  }

  const resCard = document.querySelector('#cw-result-card');
  if (resCard) {
    resCard.hidden = true;
    resCard.innerHTML = '';
  }
  const submitBtn = document.querySelector('#cw-submit-btn');
  if (submitBtn) submitBtn.hidden = false;

  const { data, error } = await db.from('tasks').select(TASK_SELECT)
    .eq('is_published', true).eq('topic_id', topic.id)
    .order('position').order('created_at', { ascending: true });

  if (error || !data || !data.length) {
    if (cwList) cwList.innerHTML = `<p class="empty-state">${escapeHtml(tr('err_load_tasks'))}</p>`;
    return;
  }
  /* Прямой заход по адресу минует и карточку темы, и каталог, поэтому
     порог проверяем ещё раз здесь. */
  if (data.length < MIN_CONTROL_WORK_TASKS) {
    if (submitBtn) submitBtn.hidden = true;
    if (cwList) cwList.innerHTML = `<p class="empty-state">${escapeHtml(tr('cw_too_few', { count: MIN_CONTROL_WORK_TASKS }))}</p>`;
    return;
  }

  /* Собранная контрольная темы, если она есть: задачи, их порядок и время
     берём из неё. Нет такой — как раньше: автоматический набор и 40 минут. */
  const paper = await fetchPaper(query => query.eq('kind', 'cw').eq('topic_id', topic.id));
  const paperTasks = paper ? await fetchPaperTasks(paper) : [];
  const cwTasks = paperTasks.length
    ? paperTasks
    : (window.MathTasksLib?.selectControlWorkTasks ? window.MathTasksLib.selectControlWorkTasks(data) : data.slice(0, 5));
  const cwMinutes = paperTasks.length ? window.MathTasksLib.paperMinutes(paper) : 40;
  if (paperTasks.length && titleEl) titleEl.textContent = paperTitle(paper);
  currentCwPaper = paperTasks.length ? paper : null;
  currentCwTopic = topic;
  currentCwTasks = cwTasks;
  currentCwUserAnswers = {};
  currentCwSubmitted = false;
  currentCwAccepted = new Set();

  // Таймер и честный режим — с первой секунды работы.
  renderControlWorkCards();
  showCwWorkBars(true);
  startCwTimer(cwMinutes * 60);
  beginCwGuard();
}

/* Под названием составленной работы — другие варианты той же работы.
   Переход начинает новую попытку, и ответы текущей пропадают: если ученик
   уже что-то вписал и не сдал, сначала спрашиваем (обработчик ниже).
   null — спрятать (работа по теме, работа без вариантов, экзамен). */
function renderCwVariantSwitch(state) {
  let box = document.querySelector('#cw-variant-switch');
  if (!box) {
    const desc = document.querySelector('#cw-desc');
    if (!desc || !state) return;
    desc.insertAdjacentHTML('afterend', '<nav class="cw-variant-switch" id="cw-variant-switch" hidden></nav>');
    box = document.querySelector('#cw-variant-switch');
  }
  if (!state) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  const tr = window.MathTasks.t || (k => k);
  box.setAttribute('aria-label', tr('cw_variants_label'));
  box.innerHTML = `<span class="cw-variant-label">${escapeHtml(tr('cw_variants_label'))}</span>`
    + state.group.variants.map(({ paper, variant }) => (paper.slug === state.current
      ? `<span class="cw-variant-btn is-current" aria-current="page">${escapeHtml(tr('cw_variant_short', { v: variant || '—' }))}</span>`
      : `<a class="cw-variant-btn" href="/control-work/${encodeURIComponent(paper.slug)}">${escapeHtml(tr('cw_variant_short', { v: variant || '—' }))}</a>`)).join('');
  box.hidden = false;
}

document.addEventListener('click', event => {
  const link = event.target.closest?.('#cw-variant-switch a[href]');
  if (!link) return;
  const started = !currentCwSubmitted && Object.values(currentCwUserAnswers || {}).some(value => String(value ?? '').trim());
  if (!started) return;
  const tr = window.MathTasks.t || (k => k);
  if (!window.confirm(tr('cw_variant_leave_confirm'))) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

/* Контрольная по нескольким темам: задачи берём из работы, тема как
   контекст не годится — прогресс темы такой работой не меряется. */
async function runCwPaper(paper) {
  const tr = window.MathTasks.t || (k => k);
  const lib = window.MathTasksLib;
  const list = document.querySelector('#cw-task-list');
  currentCwTopic = null;
  currentCwPaperSlug = paper.slug;
  currentCwPaper = paper;
  const title = paperTitle(paper);
  const crumbs = document.querySelector('#cw-breadcrumb');
  if (crumbs) {
    crumbs.innerHTML = `<a href="/">${escapeHtml(tr('nav_home'))}</a><span class="crumb-sep">/</span>`
      + `<a href="/control-works">${escapeHtml(tr('nav_control_works'))}</a><span class="crumb-sep">/</span><span>${escapeHtml(title)}</span>`;
  }
  const titleEl = document.querySelector('#cw-title');
  if (titleEl) titleEl.textContent = title;
  const minutes = lib.paperMinutes(paper);
  const descText = tr('cw_paper_desc', { count: (paper.exam_paper_items || []).length, minutes });
  const desc = document.querySelector('#cw-desc');
  if (desc) {
    delete desc.dataset.i18n;
    desc.textContent = descText;
  }
  setMeta(title, descText);
  const submitBtn = document.querySelector('#cw-submit-btn');
  if (submitBtn) submitBtn.hidden = false;
  if (list) list.innerHTML = `<p class="empty-state">${escapeHtml(tr('state_loading_tasks'))}</p>`;
  void listCwPapers().then(papers => {
    if (currentCwPaperSlug !== paper.slug) return;
    const group = window.MathTasksLib.groupPaperVariants(papers, paperTitle)
      .find(item => item.variants.some(entry => entry.paper.slug === paper.slug));
    renderCwVariantSwitch(group && group.variants.length > 1 ? { group, current: paper.slug } : null);
  });

  const tasks = await fetchPaperTasks(paper);
  if (!tasks.length) {
    if (list) list.innerHTML = `<p class="empty-state">${escapeHtml(tr('err_load_tasks'))}</p>`;
    return;
  }
  currentCwTasks = tasks;
  currentCwUserAnswers = {};
  currentCwSubmitted = false;
  currentCwAccepted = new Set();
  renderControlWorkCards();
  showCwWorkBars(true);
  startCwTimer(minutes * 60);
  beginCwGuard();
}

function renderControlWorkCards() {
  const cwList = document.querySelector('#cw-task-list');
  if (!cwList) return;
  const tr = window.MathTasks.t || (k => k);

  cwList.innerHTML = currentCwTasks.map((task, idx) => {
    const taskTitle = taskTitleText(task);
    const diff = task.difficulty;
    const val = currentCwUserAnswers[task.id] || '';
    const figure = task.condition_image ? `<img class="task-figure" src="${imageUrl(task.condition_image)}" alt="${escapeHtml(taskTitle)}" />` : '';

    return `
      <article class="cw-task-card" data-task-id="${task.id}" id="cw-task-${task.id}">
        <div class="cw-task-header">
          <span class="cw-task-num">№ ${idx + 1}</span>
          ${difficultyBadge(diff)}
          ${currentExamPointsById.has(task.id) ? `<span class="cw-task-points">${escapeHtml(tr('exam_points_short', { n: currentExamPointsById.get(task.id) }))}</span>` : ''}
        </div>
        <div class="cw-task-body">
          <div class="math cw-task-condition multiline" data-cw-condition="${task.id}"></div>
          ${figure}
        </div>
        <div class="cw-task-answer-area">
          <ul class="self-check-tips cw-tips">
            <li class="self-check-tip tip-keyboard">${escapeHtml(tr('self_check_tip_keyboard'))}</li>
            <li class="self-check-tip tip-full">${escapeHtml(tr('self_check_tip_full'))}</li>
          </ul>
          <div class="quick-math-bar" aria-label="Quick Math">
            <span class="quick-math-bar-label" title="Quick Math">${escapeHtml(tr('quick_math_label'))}</span>
            <button type="button" class="quick-math-btn" data-cw-insert="√(" title="√x">√x</button>
            <button type="button" class="quick-math-btn" data-cw-insert="²" title="x²">x²</button>
            <button type="button" class="quick-math-btn" data-cw-insert="^" title="xⁿ">xⁿ</button>
            <button type="button" class="quick-math-btn" data-cw-insert="/" title="/">/</button>
            <button type="button" class="quick-math-btn" data-cw-insert="π" title="π">π</button>
            <button type="button" class="quick-math-btn" data-cw-insert="±" title="±">±</button>
            <button type="button" class="quick-math-btn" data-cw-insert="|" title="|x|">|x|</button>
            <button type="button" class="quick-math-btn" data-cw-insert="(" title="( )">( )</button>
            <button type="button" class="quick-math-btn" data-cw-insert="x" title="x">x</button>
            <button type="button" class="quick-math-btn" data-cw-insert="·" title="·">·</button>
            <button type="button" class="quick-math-btn" data-cw-insert="≤" title="≤">≤</button>
            <button type="button" class="quick-math-btn" data-cw-insert="≥" title="≥">≥</button>
          </div>
          <div class="cw-answer-input-wrap">
            <label for="cw-input-${task.id}" class="cw-input-label">${escapeHtml(tr('atbilde') || 'Ответ')}:</label>
            <input type="text" id="cw-input-${task.id}" class="cw-answer-input"${fracAttr(answerValueOf(task, 0))} data-task-id="${task.id}" placeholder="${escapeHtml(tr('self_check_placeholder'))}" value="${escapeHtml(val)}" autocomplete="off" />
          </div>
        </div>
        <div class="cw-task-review" data-cw-review="${task.id}" hidden></div>
      </article>
    `;
  }).join('');

  cwList.querySelectorAll('[data-cw-condition]').forEach(el => {
    const taskId = Number(el.dataset.cwCondition);
    const task = currentCwTasks.find(t => t.id === taskId);
    if (task) {
      renderMath(el, loc(task, 'condition_latex'));
    }
  });
}

function submitControlWork(isTimeout = false) {
  if (currentCwSubmitted || !currentCwTasks.length) return;
  const partSession = currentCwMode === 'exam' && Array.isArray(currentExamSession?.parts) ? currentExamSession : null;
  if (partSession && partSession.part < partSession.parts.length - 1) {
    finishExamPart(isTimeout);
    return;
  }
  currentCwSubmitted = true;

  let elapsedSec = 40 * 60;
  if (currentCwTimer) {
    elapsedSec = currentCwTimer.getElapsed();
    currentCwTimer.stop();
  }
  // Экзамен мог продолжиться после перезагрузки: время — от начала сессии.
  if (partSession) {
    // По частям: сумма времени частей, перерыв не считается.
    const limit = partSession.parts[partSession.part].minutes * 60;
    const last = isTimeout ? limit : Math.max(0, Math.min(limit, limit - examPartRemaining(partSession)));
    elapsedSec = (partSession.partSpent || []).reduce((sum, value) => sum + value, 0) + last;
  } else if (currentCwMode === 'exam' && currentExamSession) {
    elapsedSec = Math.min(currentExamSession.durationSec, Math.round((Date.now() - currentExamSession.startedAt) / 1000));
  }
  currentCwViolations = cwGuard().violations;
  currentCwElapsedSec = elapsedSec;
  if (currentCwMode === 'cw') {
    currentCwAttempt = newAttemptId();
    currentCwNick = readCwNick();
    const nickInput = document.querySelector('#cw-nick');
    if (nickInput) nickInput.disabled = true;
  }
  endCwGuard();
  showCwWorkBars(false);

  document.querySelectorAll('.cw-answer-input').forEach(input => {
    const taskId = Number(input.dataset.taskId);
    if (taskId) currentCwUserAnswers[taskId] = input.value.trim();
  });

  /* Итог по частям — на всех задачах варианта: ответы прошлых частей лежат
     в сессии, карточки рисуем заново все подряд. */
  if (partSession) {
    currentCwUserAnswers = { ...(partSession.answers || {}), ...currentCwUserAnswers };
    currentCwTasks = currentExamAllTasks.length ? currentExamAllTasks : currentCwTasks;
    currentExamPointsById = new Map(partSession.parts.flatMap(part => part.ids.map((id, i) => [id, part.points[i]])));
    setCwSubmitLabels(false);
    renderControlWorkCards();
  }

  if (currentCwMode === 'exam' && currentExamKind) {
    currentExamSession = null;
    saveExamSession();
  }

  const submitBtn = document.querySelector('#cw-submit-btn');
  if (submitBtn) submitBtn.hidden = true;

  renderCwOutcome(true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ── Результат контрольной — учителю ──
   Ник ученик вписывает в шапке работы (поле #cw-nick); пустой ник —
   ничего не отправляем. Сбой сети работу не ломает: результат на экране
   остаётся, а строка под итогом честно говорит, ушёл ли он учителю. */
const newAttemptId = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const b = window.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
function readCwNick() {
  const input = document.querySelector('#cw-nick');
  const nick = String(input?.value || '').trim().slice(0, 24);
  try {
    // Стёртое поле стирает и запомненный ник: следующая работа не уйдёт сама.
    if (nick) localStorage.setItem(CW_NICK_KEY, nick);
    else localStorage.removeItem(CW_NICK_KEY);
  } catch { /* приватный режим — ник просто не запомнится */ }
  return nick;
}
function fillCwNick() {
  const input = document.querySelector('#cw-nick');
  if (!input) return;
  input.disabled = false;
  /* Только ник, вписанный в это поле раньше. Ник дуэли или профиля сюда не
     подставляем: результат уходит учителю, только если ученик сам решил. */
  let saved = '';
  try {
    saved = localStorage.getItem(CW_NICK_KEY) || '';
  } catch { saved = ''; }
  if (!input.value) input.value = saved.slice(0, 24);
}
function showCwSentNote(key, attempt) {
  // Надпись — только про работу, которая сейчас на экране.
  if (attempt && attempt !== currentCwAttempt) return;
  const note = document.querySelector('#cw-sent-note');
  if (!note) return;
  const tr = window.MathTasks.t || (k => k);
  note.hidden = !key;
  if (key) note.dataset.i18n = key;
  else delete note.dataset.i18n;
  note.textContent = key ? tr(key) : '';
  const retry = document.querySelector('#cw-sent-retry');
  if (retry) retry.hidden = key !== 'cw_sent_fail';
}

/* Отправка учителю. Неотправленный результат лежит в «почтовом ящике»
   localStorage: закрытая вкладка дошлёт его при следующем заходе на сайт.
   Запрос всегда один: следующий уходит после ответа на предыдущий, поэтому
   поздний «Ответ всё же совпал» не перезапишется ранним. Первая отправка —
   со случайной паузой до 8 с, чтобы класс, сдавший по звонку, не упёрся
   разом в счётчик частоты по школьному адресу. */
const CW_OUTBOX_KEY = 'math-tasks:cw-outbox';
const CW_OUTBOX_TTL = 24 * 3600 * 1000;
let cwOutboxMemory = {};
let cwSending = false;
let cwFlushTimer = null;
let cwRetryCount = 0;
function readCwOutbox() {
  let box = cwOutboxMemory;
  try {
    const raw = localStorage.getItem(CW_OUTBOX_KEY);
    if (raw !== null) box = JSON.parse(raw) || {};
  } catch { box = cwOutboxMemory; }
  const now = Date.now();
  const fresh = {};
  Object.entries(box && typeof box === 'object' ? box : {})
    .filter(([, item]) => item && item.body && now - Number(item.at || 0) < CW_OUTBOX_TTL)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, 5)
    .forEach(([key, item]) => { fresh[key] = item; });
  return fresh;
}
function writeCwOutbox(box) {
  cwOutboxMemory = box;
  try {
    if (Object.keys(box).length) localStorage.setItem(CW_OUTBOX_KEY, JSON.stringify(box));
    else localStorage.removeItem(CW_OUTBOX_KEY);
  } catch {
    // Нет места или приватный режим — ящик живёт во вкладке; старую копию
    // убираем, чтобы чтение не взяло её вместо свежей.
    try { localStorage.removeItem(CW_OUTBOX_KEY); } catch { /* ничего */ }
  }
}
function scheduleCwFlush(delayMs) {
  clearTimeout(cwFlushTimer);
  cwFlushTimer = setTimeout(flushCwOutbox, Math.max(0, delayMs));
}
async function flushCwOutbox() {
  if (cwSending) return;
  const box = readCwOutbox();
  const entry = Object.entries(box).sort((a, b) => a[1].at - b[1].at)[0];
  if (!entry) return;
  const [attempt, item] = entry;
  cwSending = true;
  let outcome = 'retry';
  try {
    const response = await fetch('/api/cw/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item.body)
    });
    if (response.ok) {
      const data = await response.json().catch(() => null);
      outcome = data?.ok === true ? 'ok' : 'rejected';
    } else if (response.status !== 429 && response.status < 500) {
      outcome = 'rejected';
    }
  } catch {
    outcome = 'retry';
  }
  cwSending = false;
  if (outcome !== 'retry') {
    // Пока шёл запрос, ученик мог отметить ещё задачу — тогда в ящике уже
    // новая версия, и её надо отправить, а не выбросить.
    const now = readCwOutbox();
    if (now[attempt]?.version === item.version) {
      delete now[attempt];
      writeCwOutbox(now);
      showCwSentNote(outcome === 'ok' ? 'cw_sent_ok' : 'cw_sent_rejected', attempt);
    }
    cwRetryCount = 0;
    if (Object.keys(readCwOutbox()).length) scheduleCwFlush(1000);
    return;
  }
  cwRetryCount += 1;
  if (cwRetryCount > 6) {
    // Сдаёмся до следующего захода или кнопки «Отправить ещё раз»; ящик цел.
    cwRetryCount = 0;
    showCwSentNote('cw_sent_fail', attempt);
    return;
  }
  showCwSentNote('cw_sent_waiting', attempt);
  const pause = Math.min(300000, 15000 * 2 ** (cwRetryCount - 1));
  scheduleCwFlush(pause + Math.random() * pause * 0.5);
}
function retryCwSend() {
  cwRetryCount = 0;
  showCwSentNote('cw_sent_sending');
  scheduleCwFlush(0);
}
function sendCwResult(gradedResults, gradeInfo, elapsedSec, violations, firstRun) {
  if (!currentCwAttempt || Array.from(currentCwNick).length < 2) {
    showCwSentNote(currentCwAttempt && firstRun ? 'cw_sent_no_nick' : '');
    return;
  }
  const paper = currentCwPaper;
  const body = {
    attempt: currentCwAttempt,
    nick: currentCwNick,
    kind: paper ? 'paper' : 'topic',
    paperId: paper ? paper.id : null,
    topicId: currentCwTopic ? currentCwTopic.id : (paper?.topic_id ?? null),
    slug: paper ? paper.slug : (currentCwTopic?.slug || ''),
    title: paper ? paperTitle(paper) : (currentCwTopic ? topicTitleOf(currentCwTopic) : ''),
    score: gradeInfo.score,
    total: gradeInfo.total,
    grade: Number.isInteger(gradeInfo.grade) ? gradeInfo.grade : null,
    timeSec: Math.max(0, Math.round(elapsedSec || 0)),
    violations: violations || 0,
    lang: window.MathTasksI18n?.getLang?.() === 'ru' ? 'ru' : 'lv',
    answers: gradedResults.map(item => ({
      taskId: item.task.id, ok: Boolean(item.isCorrect), accepted: Boolean(item.accepted),
      answer: Array.from(String(item.userAns || '')).slice(0, 80).join('')
    }))
  };
  const box = readCwOutbox();
  const previous = box[currentCwAttempt];
  box[currentCwAttempt] = { body, at: previous?.at || Date.now(), version: (previous?.version || 0) + 1 };
  writeCwOutbox(box);
  showCwSentNote('cw_sent_sending');
  cwRetryCount = 0;
  // Несколько «совпал» подряд склеиваются в одну отправку.
  if (!cwSending) scheduleCwFlush(firstRun ? Math.random() * 8000 : 3000);
}
// Результат, не ушедший в прошлый раз (закрыли вкладку, не было сети), — дослать;
// просроченное (старше суток) — стереть, как обещает политика.
setTimeout(() => {
  const box = readCwOutbox();
  writeCwOutbox(box);
  if (Object.keys(box).length) flushCwOutbox();
}, 4000 + Math.random() * 6000);
// Закрывают вкладку до первой отправки (она ждёт до 8 с) — отправляем сразу.
window.addEventListener('pagehide', () => {
  if (cwSending) return;
  const entry = Object.entries(readCwOutbox()).find(([attempt]) => attempt === currentCwAttempt);
  if (!entry) return;
  try {
    fetch('/api/cw/submit', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry[1].body)
    }).catch(() => {});
  } catch { /* ящик дошлёт при следующем заходе */ }
});
document.addEventListener('click', event => {
  if (!event.target.closest('#cw-sent-retry')) return;
  event.preventDefault();
  retryCwSend();
});

/* Итог работы: сколько верных, оценка, разбор каждой задачи. Считаем заново
   и после сдачи — ученик мог отметить «Ответ всё же совпал», и тогда всё,
   что зависит от числа верных, должно пересобраться. */
function renderCwOutcome(firstRun) {
  const tr = window.MathTasks.t || (k => k);
  const elapsedSec = currentCwElapsedSec;
  const violations = currentCwViolations;

  let correctCount = 0;
  const gradedResults = currentCwTasks.map(task => {
    const userAns = currentCwUserAnswers[task.id] || '';
    const correctAns = loc(task, 'answer_latex') || '';
    const accepted = currentCwAccepted.has(task.id);
    const isCorrect = accepted || checkTaskAnswer(userAns, correctAns, loc(task, 'answer_check'));
    if (isCorrect) correctCount++;
    return { task, userAns, correctAns, isCorrect, accepted };
  });

  /* Функция отдаёт подпись на двух языках отдельными полями; какая нужна,
     знает только интерфейс. Пустая строка лучше слова «undefined». */
  const gradeLevelLabel = info => {
    const lang = window.MathTasks?.getLang ? window.MathTasks.getLang() : 'ru';
    return (lang === 'lv' ? info?.levelLv : info?.levelRu) || info?.level || '';
  };

  const gradeInfo = window.MathTasksLib?.calculateControlWorkGrade ? window.MathTasksLib.calculateControlWorkGrade(correctCount, currentCwTasks.length) : {
    score: correctCount,
    total: currentCwTasks.length,
    percent: Math.round((correctCount / currentCwTasks.length) * 100),
    grade: Math.round((correctCount / currentCwTasks.length) * 10),
    level: ''
  };

  if (currentCwTopic) {
    saveControlWorkResult(currentCwTopic.id, {
      score: gradeInfo.score,
      total: gradeInfo.total,
      grade: gradeInfo.grade,
      percent: gradeInfo.percent,
      timeSpentSec: elapsedSec
    });
  }
  /* Экзамен по частям: официальный результат — баллы и проценты, порог 20 %.
     Старые поля записи (score/total/grade/percent) остаются — их читают
     прогресс и синхронизация; процент — уже по баллам. */
  const examScore = currentCwMode === 'exam' && currentExamParts && window.MathTasksLib?.scoreExam
    ? window.MathTasksLib.scoreExam(currentExamParts,
      new Set(gradedResults.filter(item => item.isCorrect).map(item => item.task.id)),
      currentExamParts.passPercent || 20)
    : null;
  if (currentCwMode === 'exam' && currentExamKind) {
    saveExamResult(currentExamKind, {
      score: gradeInfo.score,
      total: gradeInfo.total,
      grade: gradeInfo.grade,
      percent: examScore ? examScore.percent : gradeInfo.percent,
      ...(examScore ? {
        points: examScore.points,
        maxPoints: examScore.max,
        passed: examScore.passed,
        partPoints: examScore.parts.map(part => part.points)
      } : {}),
      timeSpentSec: elapsedSec,
      violations
    }, !firstRun);
  }

  const resCard = document.querySelector('#cw-result-card');
  if (resCard) {
    resCard.hidden = false;
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    const timeFormatted = (window.MathTasks.t || (k => k))('cw_time_spent', { min: mins, sec: String(secs).padStart(2, '0') });

    const passPercent = currentExamParts?.passPercent || 20;
    const scoreBlock = examScore ? `
            <div class="cw-result-stat">
              <strong>${escapeHtml(tr('exam_points_line', { points: examScore.points, max: examScore.max, percent: examScore.percent }))}</strong>
            </div>
            ${examScore.parts.map((part, i) => `<div class="cw-result-stat"><span>${escapeHtml(tr('exam_part_line', { n: i + 1, points: part.points, max: part.max, percent: part.percent }))}</span></div>`).join('')}
            <div class="cw-result-stat exam-pass ${examScore.passed ? 'is-pass' : 'is-fail'}">
              <strong>${escapeHtml(tr(examScore.passed ? 'exam_pass_line' : 'exam_fail_line', { percent: passPercent }))}</strong>
            </div>` : `
            <div class="cw-result-stat">
              <strong>${escapeHtml(tr('cw_score_line', { correct: gradeInfo.score, total: gradeInfo.total, percent: gradeInfo.percent }))}</strong>
            </div>
            <div class="cw-result-stat">
              <strong>${escapeHtml(tr('cw_grade_line', { grade: gradeInfo.grade, level: gradeLevelLabel(gradeInfo) }))}</strong>
            </div>`;
    const badge = examScore
      ? `<div class="cw-result-grade-badge exam-points-badge ${examScore.passed ? 'is-pass' : 'is-fail'}">
          <span class="cw-grade-val">${examScore.points}</span>
          <span class="cw-grade-scale">/ ${examScore.max}</span>
        </div>`
      : `<div class="cw-result-grade-badge grade-${gradeInfo.grade}">
          <span class="cw-grade-val">${gradeInfo.grade}</span>
          <span class="cw-grade-scale">/ 10</span>
        </div>`;

    resCard.innerHTML = `
      <div class="cw-result-inner">
        ${badge}
        <div class="cw-result-info">
          <h2 class="cw-result-title">${escapeHtml(tr(currentCwMode === 'exam' ? 'exam_result_heading' : 'cw_result_heading'))}</h2>
          <div class="cw-result-stats">
            ${scoreBlock}
            <div class="cw-result-stat">
              <span>${escapeHtml(tr('cw_time_spent_line', { time: timeFormatted }))}</span>
            </div>
            ${violations ? `<div class="cw-result-stat cw-result-violations"><span>${escapeHtml(tr('cw_violations_line', { count: violations }))}</span></div>` : ''}
          </div>
          <p class="cw-result-notice">💡 ${escapeHtml(tr('cw_solutions_unlocked'))}</p>
          ${currentCwMode === 'cw' ? `<p class="cw-result-notice cw-sent-note" id="cw-sent-note" hidden></p><button type="button" class="secondary-button cw-sent-retry" id="cw-sent-retry" hidden>${escapeHtml(tr('cw_sent_retry'))}</button>` : ''}
          ${examScore ? `<p class="cw-result-notice exam-answer-note">${escapeHtml(tr('exam_answer_only_note'))}</p>` : ''}
        </div>
      </div>
      <div class="cw-result-footer">
        <button type="button" class="primary-button" id="btn-cw-retry">${escapeHtml(tr('cw_retry_btn'))}</button>
        ${printSetButton('current')}
        ${currentCwMode === 'exam'
          ? `<a href="/exams" class="secondary-button" id="btn-cw-back">${escapeHtml(tr('exam_back'))}</a>`
          : currentCwTopic
            ? `<a href="/topic/${encodeURIComponent(currentCwTopic.slug)}" class="secondary-button" id="btn-cw-back">${escapeHtml(tr('cw_back_to_topic'))}</a>`
            : `<a href="/control-works" class="secondary-button" id="btn-cw-back">${escapeHtml(tr('nav_control_works'))}</a>`}
      </div>
    `;
  }

  // Учителю — после того как итог на экране: строка о доставке живёт в карточке итога.
  if (currentCwMode === 'cw') sendCwResult(gradedResults, gradeInfo, elapsedSec, violations, firstRun);

  gradedResults.forEach(({ task, userAns, correctAns, isCorrect, accepted }) => {
    const card = document.querySelector(`#cw-task-${task.id}`);
    if (!card) return;

    card.classList.toggle('cw-is-correct', isCorrect);
    card.classList.toggle('cw-is-wrong', !isCorrect);
    const input = card.querySelector('.cw-answer-input');
    if (input) input.disabled = true;

    const quickBar = card.querySelector('.quick-math-bar');
    if (quickBar) quickBar.hidden = true;
    const tips = card.querySelector('.self-check-tips');
    if (tips) tips.hidden = true;

    const reviewEl = card.querySelector(`[data-cw-review="${task.id}"]`);
    if (reviewEl) {
      reviewEl.hidden = false;
      const statusBadge = isCorrect
        ? `<span class="cw-eval-badge success">${accepted ? '🙋' : '✅'} ${escapeHtml(tr(accepted ? 'self_check_accepted' : 'self_check_success'))}</span>`
        : `<span class="cw-eval-badge wrong">❌ ${escapeHtml(tr('self_check_error'))}</span>`;
      /* Записал иначе, чем ждёт автопроверка, — ученик отмечает совпадение
         сам, и работа пересчитывается вместе с оценкой. */
      const acceptBtn = isCorrect ? '' :
        `<button type="button" class="self-check-accept cw-accept" data-cw-accept="${task.id}" title="${escapeHtml(tr('self_check_accept_title'))}">${escapeHtml(tr('self_check_accept'))}</button>`;

      const solutionLatex = loc(task, 'solution_latex');
      const solImg = task.solution_image ? `<img class="task-figure" src="${imageUrl(task.solution_image)}" alt="Solution figure" />` : '';

      reviewEl.innerHTML = `
        <div class="cw-eval-row">
          ${statusBadge}
          <div class="cw-review-answers">
            ${!isCorrect ? `<div class="cw-user-ans"><span>${escapeHtml(tr('your_answer') || 'Ваш ответ')}:</span> <code>${escapeHtml(userAns || '—')}</code></div>` : ''}
            <div class="cw-correct-ans">
              <span>${escapeHtml(tr('atbilde') || 'Правильный ответ')}:</span>
              <div class="math cw-correct-math" data-cw-ans="${task.id}"></div>
            </div>
          </div>
          ${acceptBtn}
        </div>
        <details class="cw-solution-dropdown" open>
          <summary class="cw-solution-summary">${escapeHtml(tr('atrisinajums') || 'Разбор решения')}</summary>
          <div class="cw-solution-content">
            <div class="math cw-solution-math multiline" data-cw-sol="${task.id}"></div>
            ${solImg}
          </div>
        </details>
      `;

      const ansEl = reviewEl.querySelector(`[data-cw-ans="${task.id}"]`);
      if (ansEl) renderMath(ansEl, correctAns);

      const solEl = reviewEl.querySelector(`[data-cw-sol="${task.id}"]`);
      if (solEl && solutionLatex) renderMath(solEl, solutionLatex);
    }
  });
}

async function showControlWorksCatalog() {
  showView('control-works');
  holdCatalogForPapers();
  const tr = window.MathTasks.t || (k => k);
  setMeta(tr('cw_catalog_title'), tr('cw_catalog_desc'));
  renderSidebar();

  const container = document.querySelector('#cw-catalog-list');
  if (!container) {
    void renderCatalogPapers();
    return;
  }

  const topicsWithTasks = allTopics.filter(topic => (taskCounts.get(topic.id) || 0) >= MIN_CONTROL_WORK_TASKS);

  if (!topicsWithTasks.length) {
    container.innerHTML = `<p class="empty-state">${escapeHtml(tr('state_loading_tasks'))}</p>`;
    void renderCatalogPapers();
    return;
  }

  /* Ступень выбранного класса — первой и с пометкой «Ваш класс»: ученику
     не нужно листать мимо чужих классов. Остальные — ниже, как были. */
  const myBucket = selectedGrade ? getTopicGradeBucket({ grade: selectedGrade }) : null;
  const stages = CW_STAGES.map(stage => ({
    ...stage,
    title: tr(stage.titleKey) || stage.fallback,
    filter: t => stage.match(getTopicGradeBucket(t)),
    mine: myBucket !== null && stage.match(myBucket)
  })).sort((a, b) => Number(b.mine) - Number(a.mine));

  const html = stages.map(stage => {
    const stageTopics = topicsWithTasks.filter(stage.filter);
    if (!stageTopics.length) return '';

    const cardsHtml = stageTopics.map(topic => {
      const subject = subjectById(topic.subject_id);
      const title = topicTitleOf(topic);
      const count = taskCounts.get(topic.id) || 0;
      const prevResult = getControlWorkResult(topic.id);
      const grade = topic.grade ? gradeLabel(topic.grade) : '';

      let statusHtml = `<span class="cw-cat-pill">⏱️ ${escapeHtml(tr('cw_minutes'))}</span>`;
      if (prevResult) {
        statusHtml = `<span class="cw-cat-pill done">🏆 ${prevResult.percent}% (${prevResult.grade}/10)</span>`;
      }

      return `
        <div class="cw-catalog-card${prevResult ? ' is-passed' : ''}">
          <div class="cw-cat-top">
            <span class="tag ${tagClass(subject)}">${escapeHtml(loc(subject, 'title') || tr('subject_fallback'))}</span>
            ${grade ? `<span class="grade-badge">${grade}</span>` : ''}
            ${statusHtml}
          </div>
          <h3 class="cw-cat-title"><a href="/control-work/${encodeURIComponent(topic.slug)}">${escapeHtml(title)}</a></h3>
          <p class="cw-cat-desc">${escapeHtml(loc(topic, 'description') || '')}</p>
          <div class="cw-cat-footer">
            <span class="cw-cat-count">${count} ${tr('tasks_word') || 'заданий в теме'}</span>
            <span class="cw-cat-actions">
              ${printSetButton(`topic:${topic.id}`, true)}
              <a href="/control-work/${encodeURIComponent(topic.slug)}" class="secondary-button cw-cat-btn">
                ${prevResult ? escapeHtml(tr('cw_retry_btn')) : escapeHtml(tr('btn_start_cw_short'))} →
              </a>
            </span>
          </div>
        </div>
      `;
    }).join('');

    return `
      <section class="cw-catalog-stage${stage.mine ? ' is-mine' : ''}" id="cw-stage-${stage.id}">
        <h2 class="cw-stage-heading">${escapeHtml(stage.title)}${stage.mine ? ` <span class="cw-stage-mine">${escapeHtml(tr('cw_your_grade'))}</span>` : ''}</h2>
        <div class="cw-stage-papers" data-stage-papers="${stage.id}" hidden></div>
        <div class="cw-catalog-grid">
          ${cardsHtml}
        </div>
      </section>
    `;
  }).filter(Boolean).join('');

  container.innerHTML = html || `<p class="empty-state">${escapeHtml(tr('empty_topics'))}</p>`;
  void renderCatalogPapers();
}

/* Ступени раздела «Контрольные работы». Три уровня старшей школы разведены:
   нумерация тем в каждом своя, с единицы, и в общем списке «1. Иррациональные
   уравнения» стояло рядом с «1. Числовые расчёты» из другого курса. */
const CW_STAGES = [
  { id: 'sakumskola', titleKey: 'stage_sakumskola', fallback: '1–4 классы (Начальная школа)', match: g => g >= 1 && g <= 4 },
  { id: 'pamatskola1', titleKey: 'stage_pamatskola1', fallback: '5–6 классы', match: g => g >= 5 && g <= 6 },
  { id: 'pamatskola2', titleKey: 'stage_pamatskola2', fallback: '7–9 классы (Основная школа)', match: g => g >= 7 && g <= 9 },
  { id: 'visparigais', titleKey: 'grade_visparigais', fallback: 'Vispārīgais līmenis', match: g => g === 10 },
  { id: 'optimalais', titleKey: 'grade_matematika_1', fallback: 'Matemātika I (Optimālais)', match: g => g === 11 },
  { id: 'augstakais', titleKey: 'grade_matematika_2', fallback: 'Matemātika II (Augstākais)', match: g => g === 12 }
];

/* ── Поиск ────────────────────────────────────────────────────────── */

const sanitize = window.MathTasksLib.sanitizeSearch;

let searchAcrossGrades = false;

async function showSearch(rawQuery, acrossGrades, fallbackFrom = null) {
  const query = rawQuery.trim();
  searchAcrossGrades = acrossGrades;
  showView('list');
  resetListBlocks();
  if (searchInput.value !== query) searchInput.value = query;

  const scoped = selectedGrade && !acrossGrades;
  const crumbs = [[(window.MathTasks.t || (k => k))('nav_home'), '/'], [metaText('meta_search_page_title'), null]];

  if (query.length < 2) {
    fillListHeader({ crumbs, title: metaText('meta_search_page_title'), description: metaText('search_min_chars') });
    return;
  }

  const needle = query.toLowerCase();
  /* Ищем по основам слов и по каждому слову отдельно: «пропорция» находит
     и «пропорции», а «квадратное уравнение» — «уравнения квадратные».
     На обоих языках: латышский посетитель набирает латышские слова. */
  const stems = window.MathTasksLib.searchStems ? window.MathTasksLib.searchStems(query) : [];
  const hasAllWords = (...texts) => {
    const hay = texts.map(text => String(text || '')).join(' ').toLowerCase();
    return stems.length ? stems.every(stem => hay.includes(stem)) : hay.includes(needle);
  };
  const matchesText = topic => hasAllWords(topic.title, topic.title_lv, topic.description, topic.description_lv);
  // Подтема — самое точное название навыка: «Масштаб», «Обратная пропорциональность».
  const foundSubtopics = allSubtopics.filter(sub => hasAllWords(sub.title, sub.title_lv));
  const subtopicTopicIds = new Set(foundSubtopics.map(sub => sub.topic_id));
  const foundTopics = allTopics.filter(topic => (matchesText(topic) || subtopicTopicIds.has(topic.id))
    && (!scoped || isTopicInGrade(topic, selectedGrade)));

  fillListHeader({ crumbs, title: metaText('search_title_query', { query }) });
  setMeta(metaText('meta_search_title', { query }), metaText('meta_search_desc', { query }));
  /* «Учебник»: строка «Найдено…» — сразу, с многоточием вместо чисел: на
     телефоне она стоит над темами и, появляясь после запроса, сдвигала их. */
  if (isUc()) {
    const tr = window.MathTasks.t || (k => k);
    const where = scoped
      ? tr('search_scope_grade', { grade: gradeLabel(selectedGrade) })
      : (fallbackFrom ? tr('search_scope_fallback', { grade: gradeLabel(fallbackFrom) }) : tr('search_scope_all'));
    document.querySelector('#list-meta').innerHTML = `<span class="search-count">${tr('search_found', { where, counts: '…' })}</span>${scoped
      ? `<a class="search-escape" href="/search?q=${encodeURIComponent(query)}&all=1">${escapeHtml(tr('search_all_grades'))}</a>`
      : ''}`;
  }
  // Ищем во всех классах — значит, у каждого результата видно, к какому классу он относится.
  renderTopicCards(listTopics, foundTopics, !scoped);
  listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('state_searching')}</p>`;

  // Поиск по кросс-тегам
  const matchedTags = allTags.filter(t => {
    const tSlug = (t.slug || '').toLowerCase();
    const tTitle = (t.title || '').toLowerCase();
    const tTitleLv = (t.title_lv || '').toLowerCase();
    return tSlug.includes(needle) || tTitle.includes(needle) || tTitleLv.includes(needle);
  });

  let taggedTaskIds = [];
  if (hasTagsSupport && matchedTags.length > 0) {
    const matchedTagIds = matchedTags.map(t => t.id).filter(Boolean);
    if (matchedTagIds.length > 0) {
      try {
        const { data: tagLinks } = await db.from('task_tags').select('task_id').in('tag_id', matchedTagIds);
        if (tagLinks && tagLinks.length > 0) {
          taggedTaskIds = [...new Set(tagLinks.map(l => l.task_id))];
        }
      } catch (e) {
        console.warn('Ошибка поиска по тегам:', e);
      }
    }
  }

  const safe = sanitize(query);
  let request = db.from('tasks').select(TASK_SELECT).eq('is_published', true);
  if (scoped) request = scopeToGrade(request);

  /* Каждое слово ищется во всех полях, а слова — все сразу:
     and(or(поля ~ слово1), or(поля ~ слово2)). Короткие слова и числа
     основы не дают — тогда ищем всю фразу целиком, как раньше. */
  const SEARCH_COLUMNS = ['title', 'title_lv', 'condition_latex', 'condition_latex_lv', 'answer_latex', 'answer_latex_lv', 'solution_latex', 'solution_latex_lv'];
  const anyColumn = term => SEARCH_COLUMNS.map(col => `${col}.ilike.*${term}*`).join(',');
  const terms = stems.length ? stems : (safe ? [safe] : []);
  const orClauses = [];
  if (terms.length === 1) orClauses.push(anyColumn(terms[0]));
  else if (terms.length > 1) orClauses.push(`and(${terms.map(term => `or(${anyColumn(term)})`).join(',')})`);
  if (taggedTaskIds.length > 0) {
    orClauses.push(`id.in.(${taggedTaskIds.slice(0, 100).join(',')})`);
  }
  const subtopicIds = foundSubtopics.map(sub => sub.id).filter(Boolean).slice(0, 100);
  if (subtopicIds.length > 0) {
    orClauses.push(`subtopic_id.in.(${subtopicIds.join(',')})`);
  }
  if (orClauses.length > 0) {
    request = request.or(orClauses.join(','));
  }

  const { data, error } = await request.order('created_at', { ascending: false }).limit(100);
  if (error) {
    console.warn('Поиск не удался.', error);
    listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('err_search')}</p>`;
    return;
  }

  const tasks = data || [];
  /* В выбранном классе пусто — сразу показываем все классы и говорим об
     этом: иначе ученик 5 класса решил бы, что пропорций на сайте нет. */
  if (scoped && !tasks.length && !foundTopics.length && !matchedTags.length) {
    return showSearch(rawQuery, true, selectedGrade);
  }
  const counts = [
    matchedTags.length ? metaText('search_count_tags', { count: matchedTags.length }) : '',
    foundTopics.length ? metaText('search_count_topics', { count: foundTopics.length }) : '',
    metaText('search_count_tasks', { count: tasks.length })
  ].filter(Boolean).join(', ');
  const tr = window.MathTasks.t || (k => k);
  const where = scoped
    ? tr('search_scope_grade', { grade: gradeLabel(selectedGrade) })
    : (fallbackFrom ? tr('search_scope_fallback', { grade: gradeLabel(fallbackFrom) }) : tr('search_scope_all'));
  // Из класса всегда есть выход: иначе человек решит, что задачи просто нет.
  const escape = scoped
    ? `<a class="search-escape" href="/search?q=${encodeURIComponent(query)}&all=1">${escapeHtml((window.MathTasks.t || (k => k))('search_all_grades'))}</a>`
    : '';

  const matchedTagsHtml = matchedTags.length > 0 ? `
    <div class="search-matched-tags">
      <span class="search-matched-tags-label">${loc({ title: 'Кросс-теги', title_lv: 'Krustbirkas' }, 'title')}:</span>
      ${matchedTags.map(t => `<a class="task-tag-chip" href="/tag/${encodeURIComponent(t.slug)}" title="${escapeHtml(loc(t, 'description') || '')}">#${escapeHtml(loc(t, 'title'))}</a>`).join('')}
    </div>
  ` : '';

  document.querySelector('#list-meta').innerHTML = `
    <span class="search-count">${(window.MathTasks.t || (k => k))('search_found', { where, counts })}</span>${escape}
    ${matchedTagsHtml}
  `;

  renderTaskList(listTasks, tasks, (foundTopics.length || matchedTags.length)
    ? metaText('search_empty_but_topics')
    : metaText('search_empty'), { showGrade: !scoped, highlightQuery: query });
}

/* Историю не засоряем: во время набора адрес заменяем, а не добавляем запись,
   поэтому маршрут вызываем вручную — hashchange при replaceState не срабатывает. */
const goSearch = () => {
  const query = searchInput.value.trim();
  if (query.length < 2) {
    if (appPath() === '/search') navigate('/', { replace: true });
    return;
  }
  navigate(`/search?q=${encodeURIComponent(query)}${searchAcrossGrades ? '&all=1' : ''}`, { replace: true });
};

let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(goSearch, 350);
});
searchInput.addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  clearTimeout(searchTimer);
  goSearch();
});

/* ── Заголовок и описание страницы ────────────────────────────────── */

/* Google исполняет JS и увидит эти значения. Превью ссылок в мессенджерах —
   нет: они читают только исходную разметку, поэтому для них понадобится
   подстановка метатегов на стороне сервера. */
const SITE_NAME = 'MathTasks';
const descriptionTag = document.querySelector('meta[name="description"]');
const ogTitleTag = document.querySelector('meta[property="og:title"]');
const ogDescriptionTag = document.querySelector('meta[property="og:description"]');

function setMeta(title, description) {
  const full = title ? `${title} — ${SITE_NAME}` : metaText('meta_site_title');
  document.title = full;
  if (descriptionTag && description) descriptionTag.setAttribute('content', description);
  if (ogTitleTag) ogTitleTag.setAttribute('content', full);
  if (ogDescriptionTag && description) ogDescriptionTag.setAttribute('content', description);
}

/* ── Страница отдельной задачи ────────────────────────────────────── */

// Адрес вида /task/12-kvadratnoe-uravnenie: разбираем только число,
// слаг нужен человеку и поисковику, отдельной колонки под него не заводим.
async function showTask(rawId) {
  showView('list');
  resetListBlocks();
  const id = Number.parseInt(rawId, 10);
  const notFound = () => fillListHeader({
    crumbs: [[(window.MathTasks.t || (k => k))('nav_home'), '/']],
    title: metaText('meta_not_found_task'),
    description: metaText('not_found_task_desc')
  });
  if (!Number.isFinite(id)) { notFound(); setMeta(metaText('meta_not_found_task')); return; }

  listTasks.innerHTML = `<p class="empty-state">${(window.MathTasks.t || (k => k))('state_loading_task')}</p>`;
  if (isUc()) {
    const row = publishedTaskRows.find(item => Number(item.id) === id);
    renderUcTaskHead(row ? allTopics.find(item => item.id === row.topic_id) : null, row?.subtopic_id, (window.MathTasks.t || (k => k))('task_prefix'));
  }
  const routePath = location.pathname;
  const { data, error } = await db.from('tasks').select(TASK_SELECT)
    .eq('is_published', true).eq('id', id).limit(1);
  // Пока шёл запрос, ученик ушёл (ссылка на главу в плашке видна сразу) — чужой лист не трогаем.
  if (location.pathname !== routePath) return;
  const task = data?.[0];
  if (error || !task) {
    if (isUc()) resetUcChapterHead();
    notFound(); listTasks.innerHTML = ''; setMeta(metaText('meta_not_found_task')); return;
  }

  const topic = allTopics.find(item => item.id === task.topic_id);
  const subject = topic ? subjectById(topic.subject_id) : null;
  const grade = task.grade ?? topic?.grade;
  currentActiveTopic = topic || null;
  if (grade && selectedGrade !== grade) {
    applyGrade(grade);
  } else {
    renderSidebar();
  }
  const taskNum = taskNumber(task);
  if (topic) {
    rememberPlace(topic.id, taskNum);
  }
  const tr = window.MathTasks.t || (k => k);
  const crumbsTaskTitle = `${tr('task_prefix') || 'Задача'} №${taskNum}`;
  const topicTitle = topic ? topicTitleOf(topic) : '';
  const subjectTitle = loc(subject, 'title');

  const crumbs = [[tr('nav_home'), '/']];
  if (grade) crumbs.push([gradeLabel(grade), gradeHref(grade)]);
  if (subject) crumbs.push([subjectTitle, `/subject/${encodeURIComponent(subject.slug)}`]);
  if (topic) crumbs.push([topicTitle, `/topic/${encodeURIComponent(topic.slug)}`]);
  crumbs.push([crumbsTaskTitle, null]);

  fillListHeader({
    crumbs,
    title: crumbsTaskTitle,
    description: '',
    meta: topic ? nbTopicBar(topic) : (grade ? `<span class="grade-badge">${gradeLabel(grade)}</span>` : '')
  });
  if (isUc()) renderUcTaskHead(topic, task.subtopic_id, crumbsTaskTitle);
  /* Описание — из условия задачи, тем же текстом, что отдаёт воркер
     (worker/seo.js): у сотен задач оно иначе было одинаковым. */
  const taskDesc = window.MathTasksLib?.taskDescription
    ? window.MathTasksLib.taskDescription({
      condition: loc(task, 'condition_latex'),
      number: Number(task.position) > 0 ? Number(task.position) : null,
      topicTitle,
      lang: getLang()
    })
    : `${crumbsTaskTitle}: условие, ответ и подробное решение.${topic ? ` Тема «${topicTitle}».` : ''}`;
  setMeta(
    topic ? `${crumbsTaskTitle} — ${topicTitle}${grade ? `, ${gradeLabel(grade)}` : ''}` : crumbsTaskTitle,
    taskDesc
  );
  renderTaskList(listTasks, [task], '', { showTopicLink: false, showGrade: false, linkTitle: false });
  document.querySelector('#view-list').dataset.nbPage = 'task';
  nbSplitTaskCard(listTasks.querySelector('article.task'));
  // «Задача на весах»: для подходящих линейных уравнений — предложение под доской.
  window.MathTasksScale?.mount(listTasks.querySelector('article.task'), task);
  await renderTaskNeighbours(task);
  if (location.pathname !== routePath) return;
  await renderSimilarTasks(task);
}

/* Ученик, решивший одну задачу, обычно готов решить вторую — поэтому под
   разбором показываем несколько задач той же темы. Сначала того же уровня
   сложности, потом остальные: подборка «ещё такие же» полезнее случайной. */
async function renderSimilarTasks(task) {
  document.querySelector('#similar-tasks')?.remove();
  if (!task.topic_id || !db) return;
  const tr = window.MathTasks.t || (k => k);

  const cols = multilingualColumns ? 'id, title, title_lv, difficulty, position' : 'id, title, difficulty, position';
  const { data, error } = await db.from('tasks').select(cols)
    .eq('is_published', true).eq('topic_id', task.topic_id).neq('id', task.id)
    .order('position').order('created_at', { ascending: true });
  // Ушли со страницы задачи, пока шёл запрос, — блок не нужен.
  if (document.querySelector('#view-list')?.dataset.nbPage !== 'task') return;
  if (error || !data || !data.length) return;

  const sameLevel = data.filter(t => t.difficulty === task.difficulty);
  const rest = data.filter(t => t.difficulty !== task.difficulty);
  const picked = sameLevel.concat(rest).slice(0, 4);
  if (!picked.length) return;

  const box = document.createElement('section');
  box.id = 'similar-tasks';
  box.className = 'similar-tasks';
  box.innerHTML = `<h2 class="similar-title">${escapeHtml(tr('similar_tasks'))}</h2>
    <ul class="similar-list">${picked.map(t => `<li>
      <a href="${taskPath(t)}">
        <span class="similar-name">${escapeHtml(taskTitleText(t))}</span>
        ${t.difficulty ? `<span class="similar-diff">${escapeHtml(difficultyText(t.difficulty))}</span>` : ''}
      </a></li>`).join('')}</ul>`;
  (document.querySelector('#task-nav') || listTasks).after(box);
}

// Разбор темы читают подряд, поэтому переход к соседней задаче важнее поиска.
async function renderTaskNeighbours(task) {
  document.querySelector('#task-nav')?.remove();
  if (!task.topic_id) return;
  const { data } = await db.from('tasks').select(multilingualColumns ? 'id, title, title_lv, position' : 'id, title, position')
    .eq('is_published', true).eq('topic_id', task.topic_id)
    .order('position').order('created_at', { ascending: true });
  // Ушли со страницы задачи, пока шёл запрос, — блок не нужен.
  if (document.querySelector('#view-list')?.dataset.nbPage !== 'task') return;
  const siblings = data || [];
  const index = siblings.findIndex(item => item.id === task.id);
  if (index === -1 || siblings.length < 2) return;
  const link = (item, label, css) => (item
    ? `<a class="task-nav-link ${css}" href="${taskPath(item)}"><span>${label}</span><strong>${escapeHtml(taskTitleText(item))}</strong></a>`
    : '');
  const nav = document.createElement('nav');
  nav.id = 'task-nav';
  nav.className = 'task-nav';
  nav.setAttribute('aria-label', (window.MathTasks.t || (k => k))('task_nav_aria'));
  nav.innerHTML = link(siblings[index - 1], (window.MathTasks.t || (k => k))('nav_prev_task'), 'prev') + link(siblings[index + 1], (window.MathTasks.t || (k => k))('nav_next_task'), 'next');
  if (nav.innerHTML) listTasks.after(nav);
}

/* ── Кросс-теги (VISC / Skola2030) ────────────────────────────────── */

async function showTagsList() {
  showView('list');
  resetListBlocks();
  const tr = window.MathTasks.t || (k => k);
  const currentLang = window.MathTasks?.getLang ? window.MathTasks.getLang() : 'ru';
  const listTitle = tr('tags_label') || (currentLang === 'lv' ? 'Krustbirkas' : 'Кросс-теги');
  const crumbs = [
    [tr('nav_home'), '/'],
    [listTitle, null]
  ];
  const listDesc = currentLang === 'lv'
    ? '23 tēmu krosstagi saskaņā ar VISC un Skola2030 standartu ļauj atrast uzdevumus pēc metodēm un prasmēm starp dažādām tēmām un klasēm.'
    : '23 кросс-тега стандарта VISC / Skola2030 позволяют находить задачи по общим методам и математическим навыкам на стыке тем и классов.';

  fillListHeader({
    crumbs,
    title: listTitle,
    description: listDesc
  });
  setMeta(listTitle, listDesc);
  renderSidebar();

  const list = allTags.length ? allTags : (window.MathTasksLib?.CROSS_TAGS || []);
  const metaEl = document.querySelector('#list-meta');
  if (metaEl) {
    // «23 тега», «25 тегов», «21 birka» — форма по числу, как у задач и подтем.
    metaEl.innerHTML = `<span class="search-count">${escapeHtml(countLabel('tags_count', list.length))}</span>`;
  }

  listTasks.innerHTML = `
    <div class="tags-catalog-grid">
      ${list.map(tag => {
        const title = loc(tag, 'title') || tag.title || tag.slug;
        const titleOther = currentLang === 'lv' ? tag.title : tag.title_lv;
        const desc = loc(tag, 'description') || '';
        return `
          <a class="tag-catalog-card" href="/tag/${encodeURIComponent(tag.slug)}">
            <div class="tag-catalog-header">
              <span class="tag-catalog-chip">#${escapeHtml(title)}</span>
              ${titleOther && titleOther !== title ? `<span class="tag-catalog-alt">${escapeHtml(titleOther)}</span>` : ''}
            </div>
            ${desc ? `<p class="tag-catalog-desc">${escapeHtml(desc)}</p>` : ''}
          </a>
        `;
      }).join('')}
    </div>
  `;
}

async function showTag(slug) {
  showView('list');
  resetListBlocks();
  const tr = window.MathTasks.t || (k => k);
  const currentLang = window.MathTasks?.getLang ? window.MathTasks.getLang() : 'ru';
  const tagsListLabel = tr('tags_label') || (currentLang === 'lv' ? 'Krustbirkas' : 'Кросс-теги');

  let tag = allTags.find(t => t.slug === slug);
  if (!tag && window.MathTasksLib?.getCrossTag) {
    tag = window.MathTasksLib.getCrossTag(slug);
  }

  if (!tag) {
    fillListHeader({
      crumbs: [[tr('nav_home'), '/'], [tagsListLabel, '/tags'], [tr('meta_not_found_tag'), null]],
      title: tr('meta_not_found_tag'),
      description: tr('not_found_tag_desc')
    });
    setMeta(metaText('meta_not_found_tag'));
    renderSidebar();
    return;
  }

  const tagTitle = loc(tag, 'title') || tag.title || tag.slug;
  /* Описание на языке посетителя. Латышский текст берём из базы,
     а если колонки description_lv там ещё нет — из словаря в lib.js,
     чтобы перевод работал и до применения миграции 015. */
  const tagDict = window.MathTasksLib?.getCrossTag ? window.MathTasksLib.getCrossTag(tag.slug) : null;
  /* Порядок важен: loc() вернул бы русское описание как запасное, и до
     словаря дело бы не дошло. Поэтому латышское поле проверяем явно. */
  const wantLv = (window.MathTasks?.getLang ? window.MathTasks.getLang() : 'ru') === 'lv';
  const tagDesc = (wantLv && (tag.description_lv || tagDict?.description_lv))
    || tag.description || tagDict?.description || '';
  const crumbs = [
    [tr('nav_home'), '/'],
    [tagsListLabel, '/tags'],
    [`#${tagTitle}`, null]
  ];

  fillListHeader({
    crumbs,
    title: `#${tagTitle}`,
    description: tagDesc
  });
  setMeta(`#${tagTitle}`, tagDesc || metaText('meta_tag_desc', { tag: tagTitle }));
  renderSidebar();

  listTasks.innerHTML = `<p class="empty-state">${tr('state_loading_tasks')}</p>`;
  /* «Учебник»: строка числа задач и строка режимов держат место до загрузки —
     иначе на телефоне задачи съезжали вниз, когда они появлялись. */
  if (isUc()) {
    document.querySelector('#list-meta').innerHTML = `<span class="search-count">${currentLang === 'lv' ? 'Uzdevumi' : 'Задач'}: …</span> <a class="search-escape" href="/tags">${currentLang === 'lv' ? '← Visas birkas' : '← Все теги'}</a>`;
    filterOnlyUnsolved = false;
    currentTasksSort = 'default';
    holdUcListActions(2);
  }

  /* Класс — глобальный контекст сайта, поэтому тег по умолчанию показывает
     задачи выбранного класса. Ссылка «во всех классах» снимает сужение —
     так же, как это уже сделано в поиске. */
  const showAllGrades = new URLSearchParams(location.search).get('all') === '1';
  const inSelectedGrade = task => !selectedGrade || task.grade === window.MathTasksLib.gradeNumber(selectedGrade);

  let tasks = [];
  let tagTaskTotal = 0;
  if (db) {
    try {
      let tagId = tag.id;
      if (!tagId) {
        const { data: tagRow } = await db.from('tags').select('id').eq('slug', slug).maybeSingle();
        if (tagRow) tagId = tagRow.id;
      }

      if (tagId) {
        /* У ходового тега задач может быть больше тысячи: связи читаем
           страницами, задачи — пачками id (тысяча id в адрес запроса не
           влезет), порядок наводим сами. */
        const lib = window.MathTasksLib;
        const { data: links, error: linkErr } = await lib.fetchAllRows(
          () => db.from('task_tags').select('task_id').eq('tag_id', tagId).order('task_id'));
        if (!linkErr && links && links.length > 0) {
          const taskIds = links.map(l => l.task_id);
          const { data: unsorted, error } = await lib.fetchByIdChunks(taskIds,
            chunk => db.from('tasks').select(TASK_SELECT).eq('is_published', true).in('id', chunk));
          const byCatalogOrder = (a, b) => (a.grade ?? 0) - (b.grade ?? 0)
            || (a.position ?? 0) - (b.position ?? 0)
            || String(a.created_at || '').localeCompare(String(b.created_at || ''));
          const data = unsorted ? unsorted.sort(byCatalogOrder) : unsorted;
          if (!error && data) {
            tagTaskTotal = data.length;
            tasks = showAllGrades ? data : data.filter(inSelectedGrade);
          }
        }
      }
    } catch (e) {
      console.warn('Ошибка загрузки задач по тегу:', e);
    }
  }

  const metaEl = document.querySelector('#list-meta');
  if (metaEl) {
    const tasksCountLabel = currentLang === 'lv' ? `Uzdevumi: ${tasks.length}` : `Задач: ${tasks.length}`;
    const allTagsLabel = currentLang === 'lv' ? '← Visas birkas' : '← Все теги';
    /* Когда фильтр класса что-то прячет, об этом надо сказать прямо: иначе
       тег с задачами выглядит пустым, и посетитель решает, что их нет. */
    const hidden = Math.max(0, tagTaskTotal - tasks.length);
    const showAllLabel = currentLang === 'lv'
      ? `Rādīt visās klasēs (vēl ${hidden}) →`
      : `Показать во всех классах (ещё ${hidden}) →`;
    const showAllLink = hidden > 0
      ? ` <a class="search-escape" href="/tag/${encodeURIComponent(slug)}?all=1">${escapeHtml(showAllLabel)}</a>`
      : '';
    metaEl.innerHTML = `<span class="search-count">${tasksCountLabel}</span>${showAllLink} <a class="search-escape" href="/tags">${allTagsLabel}</a>`;
  }

  currentActiveTopic = null;
  currentTopicTasks = tasks || [];
  filterOnlyUnsolved = false;
  currentTasksSort = 'default';
  shuffledTopicTasks = null;
  currentListEmptyText = tr('tag_empty') || (currentLang === 'lv' ? 'Šai birkai pagaidām nav pievienots neviens uzdevums.' : 'Задач с этим тегом пока нет.');
  renderCurrentTopicTasks();
}

/* ── Маршруты ─────────────────────────────────────────────────────── */

/* Смена якоря (#task-12) тоже поднимает popstate. Без этой защиты клик по
   номеру задачи перерисовывал список целиком, цель прокрутки исчезала —
   и страница оставалась на месте. Перерисовываем только смену адреса. */
let lastRoute = null;

/* Старые адреса тем и подтем. Слаги тем 1–9 классов были русской транслитерацией,
   теперь они латышские (public/data/slug-redirects.json). Сервер отвечает на
   старый адрес 301; здесь запасной путь — оболочка из кеша service worker
   открывается без похода на сервер. Возвращает новый путь или null.
   Так же переезжают разделы: geometry → geometrija, statistics → statistika. */
let slugRedirects = null;
async function legacyPathOf(path) {
  const m = path.match(/^\/(topic|control-work|subtopic|subject)\/([^/]+)\/?$/);
  if (!m) return null;
  const table = m[1] === 'subtopic' ? 'subtopic' : m[1] === 'subject' ? 'subject' : 'topic';
  let slug;
  try { slug = decodeURIComponent(m[2]); } catch { return null; }
  const pool = table === 'subtopic' ? allSubtopics : table === 'subject' ? subjects : allTopics;
  const known = pool.some(item => item.slug === slug);
  if (known) return null;
  if (!slugRedirects) {
    try { slugRedirects = await (await fetch('/data/slug-redirects.json')).json(); } catch { slugRedirects = {}; }
  }
  const to = slugRedirects[table]?.[slug];
  return to ? `/${m[1]}/${encodeURIComponent(to)}` : null;
}

async function route({ force = false } = {}) {
  markActiveNav();
  const key = location.pathname + location.search;
  if (!force && key === lastRoute) return;
  lastRoute = key;

  const path = appPath();
  const params = new URLSearchParams(location.search);

  const moved = await legacyPathOf(path);
  if (moved) {
    history.replaceState(history.state, '', location.pathname.replace(/\/(?:topic|control-work|subtopic|subject)\/[^/]+\/?$/, moved) + location.search + location.hash);
    return route({ force: true });
  }

  if (!path.startsWith('/control-work/') && !path.startsWith('/exam/')) leaveCwWork();

  // Сброс контекста темы в сайдбаре при уходе со страницы темы или задачи
  if (!path.startsWith('/topic/') && !path.startsWith('/subtopic/') && !path.startsWith('/task/') && !path.startsWith('/control-work/') && !path.startsWith('/exam/')) {
    if (currentActiveTopic !== null) {
      currentActiveTopic = null;
      renderSidebar();
    }
  }

  if (path === '/search') {
    await showSearch(params.get('q') || '', params.get('all') === '1');
    return;
  }
  // Поле поиска чистим при уходе с выдачи, чтобы шапка не врала о текущем виде.
  if (searchInput.value) searchInput.value = '';
  searchAcrossGrades = false;

  const examMatch = path.match(/^\/exam\/([a-z0-9-]+)$/);
  if (examMatch) { await startExam(examMatch[1]); return; }
  const cwMatch = path.match(/^\/control-work\/(.+)$/);
  if (cwMatch) { await startControlWork(decodeURIComponent(cwMatch[1])); return; }
  if (path === '/control-works') { await showControlWorksCatalog(); return; }

  /* Разбираем раньше страницы класса: иначе «7/tasks» уедет в неё как в
     название класса и вместо списка задач откроется главная. */
  const gradeTasksMatch = path.match(/^\/grade\/([^\/]+)\/tasks$/);
  if (gradeTasksMatch) {
    const grade = parseGradeValue(decodeURIComponent(gradeTasksMatch[1]));
    if (grade && selectedGrade !== grade) applyGrade(grade);
    await showAllTasks();
    return;
  }

  const gradeMatch = path.match(/^\/grade\/(.+)$/);
  if (gradeMatch) { await showGradePage(decodeURIComponent(gradeMatch[1])); return; }

  const subjectMatch = path.match(/^\/subject\/(.+)$/);
  if (subjectMatch) { showSubject(decodeURIComponent(subjectMatch[1])); return; }

  const subtopicMatch = path.match(/^\/subtopic\/(.+)$/);
  if (subtopicMatch) { await showSubtopic(decodeURIComponent(subtopicMatch[1])); return; }

  const topicMatch = path.match(/^\/topic\/(.+)$/);
  if (topicMatch) { await showTopic(decodeURIComponent(topicMatch[1])); return; }

  const taskMatch = path.match(/^\/task\/(\d+)/);
  if (taskMatch) { await showTask(taskMatch[1]); return; }

  const tagMatch = path.match(/^\/tag\/([^\/]+)/);
  if (tagMatch) { await showTag(decodeURIComponent(tagMatch[1])); return; }

  if (path === '/tags') { await showTagsList(); return; }

  if (path === '/tasks') { await showAllTasks(); return; }
  if (path === '/favorites') { await showFavorites(); return; }
  if (path === '/set') { await showDailySet(); return; }
  if (path === '/progress') { showProgress(); return; }
  if (path === '/about') { showView('about'); setMeta(metaText('meta_about_title'), metaText('meta_about_desc')); return; }
  if (path === '/privacy') {
    showView('privacy');
    setMeta(metaText('meta_privacy_title'), metaText('meta_privacy_desc'));
    // Прямая ссылка /privacy#contact: showView прокрутил наверх — возвращаем к форме.
    if (location.hash) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
    return;
  }

  /* Чужой адрес сервер отдаёт с кодом 404, а приложение рисовало под ним
     главную: посетитель не понимал, что ссылка битая. */
  if (path !== '/' && path !== '/index.html') {
    const tr = window.MathTasks.t || (k => k);
    showView('list');
    resetListBlocks();
    fillListHeader({ crumbs: [[tr('nav_home'), '/']], title: tr('meta_not_found_page'), description: tr('meta_not_found_desc') });
    listActions.innerHTML = `<a class="list-tool-btn" href="/">← ${escapeHtml(tr('nav_home'))}</a>`;
    listActions.hidden = false;
    setMeta(metaText('meta_not_found_page'));
    return;
  }

  showView('home');
  setMeta('', metaText('meta_home_desc'));
  await loadHome();
}
/* «Назад» может вернуть и другой язык: /ru/… ↔ без префикса. Это не
   выбор посетителя, поэтому язык не запоминается. */
window.addEventListener('popstate', () => {
  const urlLang = langLib.langOfPath ? langLib.langOfPath(location.pathname) : getLang();
  if (urlLang !== getLang() && window.MathTasksI18n) {
    window.MathTasksI18n.setLang(urlLang, { remember: false });
    route({ force: true });
    return;
  }
  route();
});

/* Переходы идут через History API: адрес /topic/<slug> должен быть настоящим,
   иначе поисковик видит один и тот же документ на все темы сразу. Путь
   получает префикс текущего языка: navigate('/topic/x') в русской версии
   ведёт на /ru/topic/x. */
function navigate(path, { replace = false } = {}) {
  const target = langPath(path);
  if (location.pathname + location.search === target) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', target);
  route();
}

/* Один перехватчик на документ вместо обработчика у каждой ссылки: списки
   перерисовываются целиком. Модификаторы, средняя кнопка, внешние адреса и
   отдельные страницы (admin.html) обязаны работать как обычные ссылки —
   ломается это первым и незаметно. */
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href]');
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
  if (link.origin !== location.origin) return;
  // Якорь внутри текущей страницы — работа браузера, а не роутера.
  if (link.hash && link.pathname === location.pathname) return;
  /* Отдельные страницы (/trainer, /exams, /plotter, PDF, админка) — обычные
     переходы браузера. Раньше их узнавали по «.html»; с адресами без
     расширения роутер перехватывал клик, менял адрес и оставлял главную. */
  if (!isLocalizablePath(link.pathname)) return;
  event.preventDefault();
  navigate(link.pathname + link.search);
});

/* ── Интерактивный графопостроитель (3.4) ─────────────────────────── */
/* Рисует общий движок public/plotter.js — тот же, что на полноэкранной
   странице /plotter. Диалог берёт оттуда перетаскивание, колесо и щипок:
   раньше масштаб менялся только кнопками, а центр каждый раз возвращался
   в середину холста, и разглядеть график вблизи было нельзя. */
let dialogPlotter = null;

function plotterExprValue() {
  const input = document.querySelector('#plotter-expr');
  return input ? input.value : 'x^2';
}

/* Ссылка «на весь экран» несёт формулу и текущее окно просмотра,
   чтобы большая страница открылась ровно на том же месте. */
function syncPlotterFullLink() {
  const link = document.querySelector('#plotter-fullscreen');
  if (!link) return;
  const params = new URLSearchParams({ f: plotterExprValue().trim() });
  if (dialogPlotter) {
    const view = dialogPlotter.getView();
    params.set('cx', String(Math.round(view.cx * 1000) / 1000));
    params.set('cy', String(Math.round(view.cy * 1000) / 1000));
    params.set('s', String(Math.round(view.scale * 1000) / 1000));
  }
  link.href = '/plotter?' + params.toString();
}

function ensureDialogPlotter() {
  if (dialogPlotter) return dialogPlotter;
  const canvas = document.querySelector('#plotter-canvas');
  const engine = window.MathPlotter;
  if (!canvas || !engine) return null;
  const tr = () => window.MathTasks.t || (k => k);
  dialogPlotter = engine.createPlotter(canvas, {
    fillParent: true,
    minHeight: 180,
    onCoords: point => {
      const coords = document.querySelector('#plotter-coords');
      if (!coords) return;
      coords.textContent = point ? `x: ${point.x.toFixed(2)}, y: ${point.y.toFixed(2)}` : '';
    },
    onRoots: roots => {
      const info = document.querySelector('#plotter-roots');
      if (!info) return;
      const t = tr();
      if (roots.length) {
        const rootStrs = roots.slice(0, 4).map(r => r.toFixed(2)).join(', ');
        info.innerHTML = `${escapeHtml(t('plot_roots'))}<strong>x ≈ ${escapeHtml(rootStrs)}</strong>`;
      } else {
        info.textContent = t('plot_no_roots');
      }
    },
    onViewChange: syncPlotterFullLink
  });
  /* Жесты теперь наши: прокрутка страницы пальцем по холсту мешала бы
     двигать график. */
  canvas.style.touchAction = 'none';
  return dialogPlotter;
}

function drawFunctionPlot() {
  const plot = ensureDialogPlotter();
  if (!plot) return;
  const items = plot.setExpressions(plotterExprValue());
  const info = document.querySelector('#plotter-roots');
  if (info && (!items.length || items.some(item => !item.ok))) {
    info.textContent = (window.MathTasks.t || (k => k))('plot_formula_error');
  }
  syncPlotterFullLink();
}

function openPlotterDialog() {
  const dialog = document.querySelector('#plotter-dialog');
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  setTimeout(drawFunctionPlot, 50);
}

/* ── Обработчики интерактивных инструментов ── */

function updateTopicHeaderProgress() {
  if (!currentActiveTopic) return;
  /* Страница задачи: обновляем только полосу «Тема» над доской. Шапка темы
     ставит data-nb-page="topic" — после верного ответа страница задачи
     превращалась в страницу темы, а «Помощь» уезжала внутрь доски. */
  const viewList = document.querySelector('#view-list');
  if (viewList?.dataset.nbPage === 'task') {
    const meta = document.querySelector('#list-meta');
    if (meta) meta.innerHTML = isUc() ? ucChapterMetaHtml(currentActiveTopic, { cw: false }) : nbTopicBar(currentActiveTopic);
    return;
  }
  renderTopicHeaderMeta(currentActiveTopic, currentTopicTasks);
}

/* Задача засчитана по полю ответа: и когда автопроверка сошлась, и когда
   ученик сам отметил «Ответ всё же совпал». Разбор открываем целиком —
   решил сам, значит есть с чем сверить ход решения. */
function markSelfCheckSolved(form, taskId, messageKey) {
  const tr = window.MathTasks.t || (k => k);
  const block = form.closest('.task-self-check');
  const resultDiv = block?.querySelector('.self-check-result');
  const inputs = form.querySelectorAll('.self-check-input');
  setTaskSolved(taskId, true);
  if (resultDiv) {
    resultDiv.className = 'self-check-result success';
    resultDiv.innerHTML = `${escapeHtml(tr(messageKey))} <button type="button" class="self-check-reset" data-reset-id="${taskId}">${escapeHtml(tr('self_check_reset'))}</button>`;
    resultDiv.hidden = false;
  }
  inputs.forEach(field => { field.disabled = true; field.classList.remove('is-wrong'); });
  const submitBtn = form.querySelector('.self-check-btn');
  if (submitBtn) submitBtn.hidden = true;
  const tips = block?.querySelector('.self-check-tips');
  if (tips) tips.hidden = true;
  const quickBar = block?.querySelector('.quick-math-bar');
  if (quickBar) quickBar.hidden = true;
  const card = form.closest('.task');
  markCardSolved(card);
  if (card) {
    unlockTaskReveals(card, ['hint', 'answer', 'solution']);
    updateRevealLock(card, '');
    syncAcceptVisibility(card);
  }
  updateTopicHeaderProgress();
}

// Интерактивная самопроверка: отправка ответа
document.addEventListener('submit', event => {
  const form = event.target.closest('.self-check-form');
  if (!form) return;
  event.preventDefault();
  const tr = window.MathTasks.t || (k => k);
  const taskId = form.dataset.checkId;
  const task = currentTasksMap.get(Number(taskId));
  if (!task) return;
  const inputs = [...form.querySelectorAll('.self-check-input')];
  const values = inputs.map(field => field.value.trim());
  if (!values.some(Boolean)) return;
  const resultDiv = form.nextElementSibling;
  const multi = inputs.length > 1;
  /* При нескольких полях считаем каждое отдельно — ученику видно, где
     ошибка, а не просто «неверно». */
  const fieldCheck = multi
    ? window.MathTasksLib.checkAnswerFields(values, loc(task, 'answer_latex'), loc(task, 'answer_check'))
    : null;
  inputs.forEach((field, i) => {
    field.classList.toggle('is-wrong', Boolean(multi && values[i] && !fieldCheck.correct[i]));
    field.classList.toggle('is-right', Boolean(multi && fieldCheck.correct[i]));
  });
  const userAns = values.join('; ');
  const isCorrect = multi
    ? fieldCheck.allCorrect
    : checkTaskAnswer(values[0], loc(task, 'answer_latex'), loc(task, 'answer_check'));
  recordSolveEntry(taskId, isCorrect);
  if (isCorrect) {
    markSelfCheckSolved(form, taskId, 'self_check_success');
  } else {
    const attempts = addTaskWrongAttempt(taskId);
    const baseKey = loc(task, 'hint_latex') ? 'self_check_error_open' : 'self_check_error_open_nohint';
    // На странице задачи «Помощь» стоит справа от доски, а не под ней.
    const messageKey = form.closest('.nb-board') ? `${baseKey}_side` : baseKey;
    resultDiv.className = 'self-check-result error';
    /* Записал иначе, чем ждёт автопроверка («3; -0,5» вместо «x=3»), —
       ученик отмечает совпадение сам, как в задачах без автопроверки.
       Но не отсюда: кнопка появляется, когда открыт ответ или решение
       (syncAcceptVisibility), — до этого сверять не с чем. */
    const done = multi ? fieldCheck.correct.filter(Boolean).length : 0;
    resultDiv.textContent = multi && done
      ? `${tr('self_check_fields_partial', { done, total: inputs.length })} ${tr(messageKey)}`
      : tr(messageKey);
    resultDiv.hidden = false;
    const card = form.closest('.task');
    if (card) {
      unlockTaskReveals(card, ['hint', 'answer', 'solution']);
      updateRevealLock(card, revealLockText(task, attempts));
      syncAcceptVisibility(card);
    }
  }
});

/* Самопроверка у задач, ответ которых не сверить автоматически. */
document.addEventListener('click', event => {
  const block = event.target.closest('.task-self-assess');
  if (!block) return;
  const card = block.closest('.task');
  const taskId = Number(block.dataset.selfAssess);
  const tr = window.MathTasks.t || (k => k);
  const result = block.querySelector('.self-check-result');
  const verdict = block.querySelector('.self-assess-verdict');
  const revealBtn = block.querySelector('[data-self-assess-reveal]');
  const openPanel = kind => {
    const toggle = card?.querySelector(`.solution-toggle[data-kind="${kind}"]`);
    if (toggle && toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
  };

  if (event.target.closest('[data-self-assess-reveal]')) {
    if (card) unlockTaskReveals(card, ['answer']);
    openPanel('answer');
    revealBtn.hidden = true;
    verdict.hidden = false;
    return;
  }
  if (event.target.closest('[data-self-assess-yes]')) {
    recordSolveEntry(taskId, true);
    setTaskSolved(taskId, true);
    verdict.hidden = true;
    result.className = 'self-check-result success';
    result.innerHTML = `${escapeHtml(tr('self_assess_done'))} <button type="button" class="self-assess-reset" data-self-assess-reset>${escapeHtml(tr('self_check_reset'))}</button>`;
    result.hidden = false;
    if (card) {
      unlockTaskReveals(card, ['hint', 'answer', 'solution']);
      markCardSolved(card);
    }
    updateTopicHeaderProgress();
    return;
  }
  if (event.target.closest('[data-self-assess-no]')) {
    recordSolveEntry(taskId, false);
    addTaskWrongAttempt(taskId);
    verdict.hidden = true;
    result.className = 'self-check-result error';
    result.textContent = tr('self_assess_fail');
    result.hidden = false;
    if (card) unlockTaskReveals(card, ['hint', 'answer', 'solution']);
    openPanel('solution');
    revealBtn.hidden = false;
    return;
  }
  if (event.target.closest('[data-self-assess-reset]')) {
    setTaskSolved(taskId, false);
    result.hidden = true;
    revealBtn.hidden = false;
    card?.querySelector('.task-solved-badge')?.remove();
    updateTopicHeaderProgress();
  }
});

/* ── Экспресс-тренажёр (режим «Примеры») ─────────────────────── */

function openDrillHintDialog(task) {
  const dialog = document.querySelector('#drill-hint-dialog');
  if (!dialog) return;
  const titleEl = dialog.querySelector('#drill-hint-title');
  const condEl = dialog.querySelector('#drill-hint-condition');
  const ansEl = dialog.querySelector('#drill-hint-answer');
  const solEl = dialog.querySelector('#drill-hint-solution');
  const ansSec = dialog.querySelector('#drill-hint-ans-section');
  const solSec = dialog.querySelector('#drill-hint-sol-section');
  const hintEl = dialog.querySelector('#drill-hint-hint');
  const hintSec = dialog.querySelector('#drill-hint-hint-section');
  const lockEl = dialog.querySelector('#drill-hint-lock');

  if (titleEl) titleEl.textContent = taskTitleText(task);
  if (condEl) {
    condEl.innerHTML = '';
    renderMath(condEl, loc(task, 'condition_latex'));
  }
  /* Тот же порядок, что в карточке: подсказка после первой ошибки,
     ответ и решение — после второй. */
  /* В экспресс-режиме у задачи без автопроверки поля ответа нет — окно 💡
     для неё единственный путь к ответу, поэтому там открыто всё. */
  const state = taskRevealState(task);
  const reveal = state.selfAssess ? { ...state, hint: true, answer: true, solution: true } : state;
  const showSection = (section, target, text, allowed) => {
    if (!section || !target) return;
    section.hidden = !(allowed && text);
    target.innerHTML = '';
    if (!section.hidden) renderMath(target, text);
  };
  showSection(hintSec, hintEl, loc(task, 'hint_latex'), reveal.hint);
  showSection(ansSec, ansEl, loc(task, 'answer_latex'), reveal.answer);
  showSection(solSec, solEl, loc(task, 'solution_latex'), reveal.solution);
  if (lockEl) {
    const lockText = reveal.answer ? '' : revealLockText(task, reveal.attempts);
    lockEl.textContent = lockText;
    lockEl.hidden = !lockText;
  }

  if (typeof dialog.showModal === 'function') dialog.showModal();
}

/* Пример экспресс-режима засчитан: верным ответом или кнопкой
   «Ответ всё же совпал» рядом с показанным верным ответом. */
function markDrillItemSolved(input, taskId) {
  const item = input.closest('.compact-drill-item');
  const statusEl = item?.querySelector('.compact-drill-status');
  setTaskSolved(taskId, true);
  /* Задача решена целиком, поэтому зеленеют все её ячейки. Раньше
     закрывалась только та, где нажали Enter, и у решённой строки
     оставались красные поля, открытые для ввода. */
  const cells = item ? [...item.querySelectorAll('.compact-drill-input')] : [input];
  for (const cell of cells) {
    cell.classList.remove('error');
    cell.classList.add('success');
    cell.disabled = true;
  }
  if (statusEl) {
    statusEl.className = 'compact-drill-status success';
    statusEl.textContent = '✓';
  }
  if (item) item.classList.add('is-solved');
  const okNote = item?.querySelector('.compact-drill-note');
  if (okNote) { okNote.textContent = ''; okNote.hidden = true; }

  updateTopicHeaderProgress();
  const statsEl = document.querySelector('#compact-drill-stats');
  if (statsEl && lastRenderedTasks.length) {
    const solvedCount = lastRenderedTasks.filter(t => isTaskSolved(t.id)).length;
    statsEl.textContent = `${solvedCount} / ${lastRenderedTasks.length}`;
  }

  // Автоматический переход к следующему нерешённому примеру
  const allInputs = Array.from(document.querySelectorAll('.compact-drill-input:not([disabled])'))
    .filter(cell => cell.dataset.drillId !== input.dataset.drillId || cell === input);
  if (allInputs.length > 0) {
    const curIdx = Number(input.dataset.drillIndex);
    const nextInput = allInputs.find(inp => Number(inp.dataset.drillIndex) > curIdx) || allInputs[0];
    if (nextInput) {
      nextInput.focus();
      nextInput.select();
    }
  }
}

// Обработка ввода и проверки ответов в компактном тренажёре
document.addEventListener('keydown', event => {
  // closest() нет у document: событие могло прийти не с элемента.
  const input = event.target.closest?.('.compact-drill-input');
  if (!input) return;
  const tr = window.MathTasks.t || (k => k);

  if (event.key === 'Enter') {
    event.preventDefault();
    const taskId = Number(input.dataset.drillId);
    const task = currentTasksMap.get(taskId);
    if (!task) return;

    const item = input.closest('.compact-drill-item');
    const cells = [...(item?.querySelectorAll('.compact-drill-input') || [input])];
    const values = cells.map(cell => cell.value.trim());
    if (!values.some(Boolean)) return;
    /* Значения — части одного ответа, по отдельности их сверять нечем:
       пока не заполнены все ячейки, Enter просто переводит в пустую. */
    if (cells.length > 1 && !values.every(Boolean)) {
      cells.find(cell => !cell.value.trim())?.focus();
      return;
    }

    const fieldCheck = cells.length > 1
      ? window.MathTasksLib.checkAnswerFields(values, loc(task, 'answer_latex'), loc(task, 'answer_check'))
      : null;
    const isCorrect = fieldCheck
      ? fieldCheck.allCorrect
      : checkTaskAnswer(values[0], loc(task, 'answer_latex'), loc(task, 'answer_check'));
    recordSolveEntry(taskId, isCorrect);
    if (fieldCheck) {
      cells.forEach((cell, i) => {
        cell.classList.toggle('error', !fieldCheck.correct[i]);
      });
    }
    const statusEl = item?.querySelector('.compact-drill-status');

    if (isCorrect) {
      markDrillItemSolved(input, taskId);
    } else {
      /* Неверно — сразу верный ответ, как и в карточке: второй попытки
         вслепую не ждём. Общий счётчик ошибок открывает подсказку и разбор в 💡. */
      addTaskWrongAttempt(taskId);
      input.classList.remove('success');
      input.classList.add('error');
      if (statusEl) {
        statusEl.className = 'compact-drill-status error';
        statusEl.textContent = '✗';
      }
      const noteEl = item?.querySelector('.compact-drill-note');
      if (noteEl) {
        noteEl.className = 'compact-drill-note wrong';
        // Верный ответ на экране — есть с чем сверить, значит, можно и засчитать самому.
        noteEl.innerHTML = `<span></span> <span class="math" data-note-answer></span> <button type="button" class="self-check-accept" data-drill-accept="${taskId}" title="${escapeHtml(tr('self_check_accept_title'))}">${escapeHtml(tr('self_check_accept'))}</button>`;
        noteEl.firstElementChild.textContent = tr('drill_wrong_answer');
        renderMath(noteEl.querySelector('[data-note-answer]'), loc(task, 'answer_latex') || '');
        noteEl.hidden = false;
      }
      input.select();
    }
  }
});

document.addEventListener('input', event => {
  // closest() нет у document: событие могло прийти не с элемента.
  const input = event.target.closest?.('.compact-drill-input');
  if (!input) return;
  if (input.classList.contains('error')) {
    input.classList.remove('error');
    const item = input.closest('.compact-drill-item');
    const statusEl = item?.querySelector('.compact-drill-status');
    if (statusEl) statusEl.textContent = '';
    const noteEl = item?.querySelector('.compact-drill-note');
    if (noteEl) { noteEl.textContent = ''; noteEl.hidden = true; }
  }
});

document.addEventListener('click', event => {
  // Подсказка / решение в режиме экспресс-тренажёра
  const drillHintBtn = event.target.closest('[data-drill-hint]');
  if (drillHintBtn) {
    event.preventDefault();
    const taskId = Number(drillHintBtn.dataset.drillHint);
    const task = currentTasksMap.get(taskId);
    if (task) openDrillHintDialog(task);
    return;
  }

  // Закрытие диалога подсказки тренажёра
  if (event.target.closest('#drill-hint-close') || event.target.matches('#drill-hint-dialog')) {
    event.preventDefault();
    document.querySelector('#drill-hint-dialog')?.close();
    return;
  }

  // Быстрая виртуальная математическая клавиатура (Quick Math Bar)
  const mathBtn = event.target.closest('.quick-math-btn');
  if (mathBtn) {
    event.preventDefault();
    if (mathBtn.dataset.plotterInsert) {
      const pInput = document.querySelector('#plotter-expr');
      if (pInput) insertIntoInput(pInput, mathBtn.dataset.plotterInsert);
      return;
    }
    if (mathBtn.dataset.cwInsert) {
      const card = mathBtn.closest('.cw-task-card');
      const input = card?.querySelector('.cw-answer-input');
      if (input && !input.disabled) {
        insertIntoInput(input, mathBtn.dataset.cwInsert);
        const taskId = Number(input.dataset.taskId);
        if (taskId) rememberCwAnswer(taskId, input.value);
      }
      return;
    }
    if (mathBtn.dataset.insert) {
      const checkBlock = mathBtn.closest('.task-self-check');
      const input = checkBlock?.querySelector('.self-check-input');
      if (input && !input.disabled) {
        insertIntoInput(input, mathBtn.dataset.insert);
      }
    }
    return;
  }

  // Кнопки сдачи и повтора контрольной работы и экзамена
  const submitCwBtn = event.target.closest('#cw-submit-btn, [data-cw-submit]');
  if (submitCwBtn) {
    event.preventDefault();
    requestCwSubmit(submitCwBtn);
    return;
  }

  if (event.target.closest('[data-exam-next-part]')) {
    event.preventDefault();
    startNextExamPart();
    return;
  }

  const examStartBtn = event.target.closest('[data-exam-start]');
  if (examStartBtn) {
    event.preventDefault();
    examStartBtn.disabled = true;
    beginExam(examStartBtn.dataset.examStart);
    return;
  }

  const retryCwBtn = event.target.closest('#btn-cw-retry');
  if (retryCwBtn) {
    event.preventDefault();
    if (currentCwMode === 'exam' && currentExamKind) {
      startExam(currentExamKind, { fresh: true });
    } else if (currentCwTopic) {
      startControlWork(currentCwTopic.slug);
    } else if (currentCwPaperSlug) {
      startControlWork(currentCwPaperSlug);
    }
    return;
  }

  /* То же в контрольной и экзамене: отмечаем задачу и пересобираем итог —
     оценка и сохранённый результат считаются заново. */
  const cwAcceptBtn = event.target.closest('[data-cw-accept]');
  if (cwAcceptBtn) {
    event.preventDefault();
    const taskId = Number(cwAcceptBtn.dataset.cwAccept);
    if (taskId && !currentCwAccepted.has(taskId)) {
      currentCwAccepted.add(taskId);
      renderCwOutcome(false);
      document.querySelector(`#cw-task-${taskId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return;
  }

  /* «Ответ всё же совпал»: автопроверка не приняла запись, но ученик видит,
     что решил верно. Засчитываем как решённую и открываем разбор. */
  const drillAcceptBtn = event.target.closest('[data-drill-accept]');
  if (drillAcceptBtn) {
    event.preventDefault();
    const taskId = Number(drillAcceptBtn.dataset.drillAccept);
    const input = drillAcceptBtn.closest('.compact-drill-item')?.querySelector('.compact-drill-input');
    if (input) {
      recordSolveEntry(taskId, true);
      markDrillItemSolved(input, taskId);
    }
    return;
  }

  const acceptBtn = event.target.closest('.self-check-accept');
  if (acceptBtn) {
    event.preventDefault();
    const taskId = acceptBtn.dataset.acceptId;
    const form = acceptBtn.closest('.task-self-check')?.querySelector('.self-check-form');
    if (form) {
      recordSolveEntry(taskId, true);
      markSelfCheckSolved(form, taskId, 'self_check_accepted');
    }
    return;
  }

  // Сброс решённой задачи
  const resetBtn = event.target.closest('.self-check-reset');
  if (resetBtn) {
    event.preventDefault();
    const taskId = resetBtn.dataset.resetId;
    setTaskSolved(taskId, false);
    const checkBlock = resetBtn.closest('.task-self-check');
    if (checkBlock) {
      const inputs = [...checkBlock.querySelectorAll('.self-check-input')];
      const form = checkBlock.querySelector('.self-check-form');
      const resultDiv = checkBlock.querySelector('.self-check-result');
      inputs.forEach(field => {
        field.disabled = false;
        field.value = '';
        field.classList.remove('is-wrong', 'is-right');
      });
      inputs[0]?.focus();
      if (form) form.querySelector('.self-check-btn').hidden = false;
      if (resultDiv) resultDiv.hidden = true;
      const tips = checkBlock.querySelector('.self-check-tips');
      if (tips) tips.hidden = false;
      const quickBar = checkBlock.querySelector('.quick-math-bar');
      if (quickBar) {
        ensureQuickMathBar(quickBar);
        quickBar.hidden = false;
      }
    }
    const card = resetBtn.closest('.task');
    card?.querySelector('.task-solved-badge')?.remove();
    if (card) syncAcceptVisibility(card);
    updateTopicHeaderProgress();
    return;
  }

  // 3.6: Скопировать ссылку на задачу
  const copyLinkBtn = event.target.closest('[data-copy-link]');
  if (copyLinkBtn) {
    event.preventDefault();
    const taskId = Number(copyLinkBtn.dataset.copyLink);
    const task = currentTasksMap.get(taskId);
    const url = shareTaskUrl(task, taskId);
    copyToClipboard(url).then(ok => {
      if (ok) {
        showToast((window.MathTasks.t || (k => k))('toast_link_copied'));
        const label = copyLinkBtn.querySelector('span');
        const origText = label ? label.textContent : '';
        copyLinkBtn.classList.add('copied');
        if (label) label.textContent = (window.MathTasks.t || (k => k))('copied');
        setTimeout(() => {
          copyLinkBtn.classList.remove('copied');
          if (label) label.textContent = origText;
        }, 1800);
      } else {
        /* prompt доступен не везде: встроенные просмотрщики и часть браузеров
           его блокируют, и тогда обещание падало необработанной ошибкой.
           Показываем адрес хотя бы уведомлением. */
        try {
          window.prompt((window.MathTasks.t || (k => k))('copy_link_manual'), url);
        } catch {
          showToast(url);
        }
      }
    });
    return;
  }

  // 3.6: Скопировать текст условия задачи
  const copyTextBtn = event.target.closest('[data-copy-text]');
  if (copyTextBtn) {
    event.preventDefault();
    const taskId = Number(copyTextBtn.dataset.copyText);
    const task = currentTasksMap.get(taskId);
    let conditionText = '';
    let titleText = '';
    if (task) {
      titleText = taskTitleText(task);
      conditionText = loc(task, 'condition_latex');
    } else {
      const card = copyTextBtn.closest('.task');
      titleText = card?.querySelector('.task-title')?.textContent || '';
      conditionText = card?.querySelector('.task-condition')?.textContent || '';
    }
    const url = shareTaskUrl(task, taskId);
    const tr = window.MathTasks.t || (k => k);
    const formatted = `${titleText}\n\n${tr('label_condition')}\n${conditionText}\n\n${tr('label_link')} ${url}\n— MathTasks`;
    copyToClipboard(formatted).then(ok => {
      if (ok) {
        showToast(tr('toast_text_copied'));
        const label = copyTextBtn.querySelector('span');
        const origText = label ? label.textContent : '';
        copyTextBtn.classList.add('copied');
        if (label) label.textContent = tr('copied');
        setTimeout(() => {
          copyTextBtn.classList.remove('copied');
          if (label) label.textContent = origText;
        }, 1800);
      }
    });
    return;
  }

  // Администратор: снять задачу с сайта
  const unpublishBtn = event.target.closest('[data-admin-unpublish]');
  if (unpublishBtn) {
    event.preventDefault();
    unpublishTaskFromSite(Number(unpublishBtn.dataset.adminUnpublish), unpublishBtn);
    return;
  }

  // Сообщить об ошибке в задаче
  const reportTaskBtn = event.target.closest('[data-report-task]');
  if (reportTaskBtn) {
    event.preventDefault();
    openReportDialog(Number(reportTaskBtn.dataset.reportTask));
    return;
  }

  // Закладки (Избранное)
  const favBtn = event.target.closest('[data-fav-id]');
  if (favBtn) {
    event.preventDefault();
    toggleFavorite(favBtn.dataset.favId);
    return;
  }

  // Справочник формул
  const formulasBtn = event.target.closest('#open-formulas-btn, [data-nb-tool="formulas"]');
  if (formulasBtn) {
    event.preventDefault();
    openFormulasDialog();
    return;
  }

  // Переключение режима вывода задач: списком, компактно или по одной
  const viewModeBtn = event.target.closest('[data-view-mode]');
  if (viewModeBtn) {
    event.preventDefault();
    const mode = viewModeBtn.dataset.viewMode;
    if (mode === 'list' || mode === 'single' || mode === 'compact') {
      taskViewMode = mode;
      try { localStorage.setItem('math-tasks:view-mode', mode); } catch {}
      document.querySelectorAll('[data-view-mode]').forEach(b => {
        b.classList.toggle('active', b.dataset.viewMode === mode);
        b.setAttribute('aria-pressed', String(b.dataset.viewMode === mode));
      });
      if (lastRenderedContainer && lastRenderedTasks.length) {
        renderTaskList(lastRenderedContainer, lastRenderedTasks, lastRenderedEmptyText, lastRenderedOptions);
      }
    }
    return;
  }

  // Перелистывание задач в режиме "По одной" (1)
  const pagerDirBtn = event.target.closest('[data-pager-dir]');
  if (pagerDirBtn) {
    event.preventDefault();
    const dir = pagerDirBtn.dataset.pagerDir;
    if (dir === 'prev' && singleTaskIndex > 0) {
      singleTaskIndex--;
      renderTaskList(lastRenderedContainer, lastRenderedTasks, lastRenderedEmptyText, lastRenderedOptions);
      lastRenderedContainer?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (dir === 'next' && singleTaskIndex < lastRenderedTasks.length - 1) {
      singleTaskIndex++;
      renderTaskList(lastRenderedContainer, lastRenderedTasks, lastRenderedEmptyText, lastRenderedOptions);
      lastRenderedContainer?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }

  // Клик по номеру задачи в пагинаторе
  const pagerIdxBtn = event.target.closest('[data-pager-idx]');
  if (pagerIdxBtn) {
    event.preventDefault();
    const idx = Number(pagerIdxBtn.dataset.pagerIdx);
    if (Number.isFinite(idx) && idx >= 0 && idx < lastRenderedTasks.length) {
      singleTaskIndex = idx;
      renderTaskList(lastRenderedContainer, lastRenderedTasks, lastRenderedEmptyText, lastRenderedOptions);
      lastRenderedContainer?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }

  // Главные вкладки справочника формул (Официальные листы / Быстрый справочник) (3)
  const mainTabBtn = event.target.closest('.formulas-main-tab');
  if (mainTabBtn) {
    event.preventDefault();
    switchFormulasMainTab(mainTabBtn.dataset.mainTab);
    return;
  }

  // Вкладки быстрого справочника формул
  const tabBtn = event.target.closest('.formulas-tab');
  if (tabBtn) {
    event.preventDefault();
    document.querySelectorAll('.formulas-tab').forEach(t => t.classList.remove('active'));
    tabBtn.classList.add('active');
    renderFormulasTab(tabBtn.dataset.cat);
    return;
  }

  // Закрытие формул
  if (event.target.closest('#formulas-close')) {
    event.preventDefault();
    document.querySelector('#formulas-dialog')?.close();
    return;
  }

  // Построитель графиков (3.4)
  const plotterBtn = event.target.closest('#open-plotter-btn');
  if (plotterBtn) {
    event.preventDefault();
    openPlotterDialog();
    return;
  }

  if (event.target.closest('#plotter-close')) {
    event.preventDefault();
    document.querySelector('#plotter-dialog')?.close();
    return;
  }

  if (event.target.closest('#plotter-draw-btn')) {
    event.preventDefault();
    drawFunctionPlot();
    return;
  }

  const presetChip = event.target.closest('.plotter-chip');
  if (presetChip) {
    event.preventDefault();
    const input = document.querySelector('#plotter-expr');
    if (input) {
      input.value = presetChip.dataset.fn;
      drawFunctionPlot();
    }
    return;
  }

  if (event.target.closest('#plotter-zoom-in')) {
    event.preventDefault();
    ensureDialogPlotter()?.zoomBy(1.4);
    return;
  }
  if (event.target.closest('#plotter-zoom-out')) {
    event.preventDefault();
    ensureDialogPlotter()?.zoomBy(1 / 1.4);
    return;
  }
  if (event.target.closest('#plotter-zoom-reset')) {
    event.preventDefault();
    ensureDialogPlotter()?.reset();
    return;
  }

  // Случайная задача
  const randomBtn = event.target.closest('#random-task-btn, [data-nb-tool="random"]');
  if (randomBtn) {
    event.preventDefault();
    openRandomTask();
    return;
  }

  /* «Показать ещё»: добавляем порцию и перерисовываем список на месте.
     Прокрутку не трогаем — человек остаётся там, где читал. */
  const pageBtn = event.target.closest('[data-task-page]');
  if (pageBtn && !pageBtn.disabled) {
    event.preventDefault();
    const page = Number(pageBtn.dataset.taskPage);
    const pages = Math.ceil(lastRenderedTasks.length / TASKS_CHUNK);
    if (page < 0 || page >= pages) return;
    pageStart = page * TASKS_CHUNK;
    rerenderCurrentList();
    /* Новая страница начинается сверху: оставлять человека на середине
       предыдущей — значит показать ему середину незнакомого списка. */
    lastRenderedContainer?.scrollIntoView({ behavior: 'instant', block: 'start' });
    return;
  }

  /* Переход по полосе номеров. Идентификатор карточки зависит от режима,
     поэтому ищем по data-task-id, а не по адресу с решёткой: так полоса
     работает и в списке, и в тренажёре, и не засоряет историю браузера. */
  const anchorLink = event.target.closest('[data-anchor-task]');
  if (anchorLink) {
    event.preventDefault();
    const id = anchorLink.dataset.anchorTask;
    /* Задача может быть за пределами показанного: полоса номеров
       перечисляет всю тему, а на экране пока первые двадцать пять.
       Тогда сначала допоказываем, потом прокручиваем. */
    const idx = lastRenderedTasks.findIndex(t => String(t.id) === String(id));
    const flipped = idx >= 0 && ensureVisible(idx);
    const jump = () => goToCard(document.querySelector(`[data-task-id="${id}"], #task-${id}`));

    if (flipped) {
      rerenderCurrentList();
      /* Прыгать сразу нельзя: страница ещё имеет размеры прежней, и
         прокрутка уезжает за её конец. Сначала возвращаемся к началу
         списка — так промах невозможен в принципе, — а к самой задаче
         переходим, когда KaTeX досчитает формулы. */
      lastRenderedContainer?.scrollIntoView({ behavior: 'instant', block: 'start' });
      setTimeout(jump, 200);
    } else {
      jump();
    }
    return;
  }

  // Чертёж поверх карточки тренажёра: там самой картинки нет, только кнопка.
  const drillFigure = event.target.closest('[data-drill-figure]');
  if (drillFigure) {
    openLightbox(drillFigure.dataset.drillFigure, drillFigure.dataset.figureAlt);
    return;
  }

  // Зум чертежей (LightBox 2.3)
  const figure = event.target.closest('.task-figure');
  if (figure) {
    openLightbox(figure.src, figure.alt);
    return;
  }

  // Закрытие LightBox
  if (event.target.closest('#lightbox-close')) {
    event.preventDefault();
    document.querySelector('#lightbox-dialog')?.close();
    return;
  }
});

document.querySelector('#plotter-expr')?.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    event.preventDefault();
    drawFunctionPlot();
  }
});

// Закрытие диалогов по клику на фон
document.querySelector('#lightbox-dialog')?.addEventListener('click', event => {
  if (event.target === event.currentTarget) event.currentTarget.close();
});
document.querySelector('#formulas-dialog')?.addEventListener('click', event => {
  if (event.target === event.currentTarget) event.currentTarget.close();
});
document.querySelector('#plotter-dialog')?.addEventListener('click', event => {
  if (event.target === event.currentTarget) event.currentTarget.close();
});

// Навигация стрелками на клавиатуре для режима вывода задач "По одной" (1)
/* Переход к карточке.

   Плавная прокрутка на большое расстояние обрывается на полпути: прыжок
   к пятидесятой задаче — это больше двадцати тысяч пикселей, и браузер
   не доводит анимацию до конца. Поэтому дальние переходы делаем мгновенно,
   а плавность оставляем шагам стрелками, где расстояние в один экран.

   Подсветка снимается сама: постоянная рамка на карточке остаётся висеть
   и мешает читать следующую задачу. */
let highlightTimer = 0;

function goToCard(card, { smooth = false } = {}) {
  if (!card) return false;
  const distance = Math.abs(card.getBoundingClientRect().top - window.innerHeight / 2);
  /* 'auto' значит «взять поведение из CSS», а там стоит scroll-behavior: smooth —
     поэтому дальний переход оставался плавным и не доводился до конца.
     Мгновенную прокрутку даёт только 'instant'. */
  const behavior = smooth && distance < window.innerHeight * 2 ? 'smooth' : 'instant';
  card.scrollIntoView({ behavior, block: 'center' });

  document.querySelectorAll('.is-current').forEach(el => el.classList.remove('is-current'));
  card.classList.add('is-current');
  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => card.classList.remove('is-current'), 1500);

  const field = card.querySelector('.compact-drill-input:not([disabled]), .self-check-input:not([disabled])');
  if (field) { field.focus({ preventScroll: true }); field.select?.(); }
  return true;
}

/* Навигация стрелками между задачами.

   Раньше обработчик отступал, как только фокус был в поле ввода. В тренажёре
   поле есть у каждой задачи, поэтому стрелки не работали там вообще. Теперь
   внутри поля работают ↑ и ↓ — они переводят на соседнюю задачу и сразу
   ставят курсор в её поле ответа; ← и → остаются полю, чтобы можно было
   двигать курсор по набранному тексту. Вне поля работают все четыре. */
let listCursor = -1;

/* Поля ответов в порядке их появления на странице: в тренажёре одно,
   в списке — форма самопроверки внутри карточки. */
function answerInputs() {
  return [...document.querySelectorAll('.compact-drill-input, .self-check-input')]
    .filter(el => !el.disabled);
}

function focusTaskAt(index) {
  /* Стрелка вниз на последней показанной задаче должна открывать
     следующую, а не упираться в невидимую границу. */
  /* Стрелка за край страницы перелистывает её, а не упирается. */
  if (index >= 0 && index < lastRenderedTasks.length && ensureVisible(index)) {
    rerenderCurrentList();
  }
  const cards = [...(lastRenderedContainer?.querySelectorAll('.task, .compact-drill-item') || [])];
  if (!cards.length) return false;
  const i = Math.min(cards.length - 1, Math.max(0, index));
  listCursor = i;
  return goToCard(cards[i], { smooth: true });
}

function currentTaskIndex() {
  const cards = [...(lastRenderedContainer?.querySelectorAll('.task, .compact-drill-item') || [])];
  const active = document.activeElement?.closest?.('.task, .compact-drill-item');
  if (active) return cards.indexOf(active);
  return listCursor;
}

window.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'ArrowLeft' && key !== 'ArrowRight') return;

  const target = event.target;
  const tagName = target?.tagName ? target.tagName.toLowerCase() : '';
  const inField = tagName === 'input' || tagName === 'textarea' || tagName === 'select' || target?.isContentEditable;
  const inAnswerField = Boolean(target?.closest?.('.compact-drill-input, .self-check-input'));

  // В обычном поле (поиск, форма) стрелки не трогаем вовсе.
  if (inField && !inAnswerField) return;
  // В поле ответа горизонтальные стрелки нужны самому полю.
  if (inAnswerField && (key === 'ArrowLeft' || key === 'ArrowRight')) return;

  const forward = key === 'ArrowDown' || key === 'ArrowRight';

  if (taskViewMode === 'single') {
    if (!lastRenderedTasks || lastRenderedTasks.length <= 1) return;
    const next = singleTaskIndex + (forward ? 1 : -1);
    if (next < 0 || next > lastRenderedTasks.length - 1) return;
    event.preventDefault();
    singleTaskIndex = next;
    renderTaskList(lastRenderedContainer, lastRenderedTasks, lastRenderedEmptyText, lastRenderedOptions);
    lastRenderedContainer?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    /* После перерисовки узлы новые, поэтому фокус ставим следующим кадром. */
    requestAnimationFrame(() => {
      const field = answerInputs()[0];
      if (field) { field.focus({ preventScroll: true }); field.select?.(); }
    });
    return;
  }

  const cards = [...(lastRenderedContainer?.querySelectorAll('.task, .compact-drill-item') || [])];
  if (cards.length < 2) return;
  const cur = currentTaskIndex();
  const next = cur < 0 ? (forward ? 0 : cards.length - 1) : cur + (forward ? 1 : -1);
  if (next < 0 || next > cards.length - 1) return;
  event.preventDefault();
  focusTaskAt(next);
});

/* ── Загрузка справочников и сессия ───────────────────────────────── */

/* Указатель опубликованных задач: тема и подтема каждой. По нему считаются
   задачи тем и подтем и прогресс. Раньше это были два запроса на всю
   таблицу, и после тысячи задач оба молча обрезались — счётчики врали. */
let publishedTaskRows = [];
/* Указатель опубликованных задач { id, topic_id, subtopic_id } по порядку id.
   Быстрый путь — функция catalog_index() (миграция 034): один запрос вместо
   страниц по 1000 строк. GET обязателен — только его кэширует sw.js, иначе
   без сети каталог остался бы без счётчиков. Функции ещё нет, ответ кривой
   или старый lib.js из кэша без expandTaskIndex — идём старым путём. Признак
   «функции нет» не запоминаем: после применения миграции быстрый путь
   включится сам. */
async function fetchTaskIndexRows() {
  const { fetchAllRows, expandTaskIndex } = window.MathTasksLib;
  if (expandTaskIndex) {
    try {
      const { data, error } = await db.rpc('catalog_index', {}, { get: true });
      const rows = error ? null : expandTaskIndex(data);
      if (rows) return { data: rows, error: null };
    } catch {}
  }
  const pages = cols => fetchAllRows(() => db.from('tasks').select(cols).eq('is_published', true).order('id'));
  const withSubtopics = await pages('id, topic_id, subtopic_id');
  // Колонка subtopic_id появляется миграцией 020 — без неё счёт по темам всё равно нужен.
  return withSubtopics.error ? pages('id, topic_id') : withSubtopics;
}

async function loadCatalog() {
  /* Без config.js клиент Supabase не создаётся. Раньше каталог просто оставался
     пустым без объяснений — на выкладке это выглядит как «сайт сломался».
     Частая причина: config.js в .gitignore, и сборка на хостинге его не получила. */
  if (!db) {
    const message = 'Сайт не подключён к базе данных: не найден public/config.js с ключами Supabase.';
    console.error(message);
    if (topicsElement) topicsElement.innerHTML = `<p class="empty-state">${escapeHtml(message)}</p>`;
    if (tasksElement) tasksElement.innerHTML = '';
    return;
  }
  /* Все запросы каталога — одной волной. Проверка колонок нужна только
     маршрутам (TASK_SELECT), поэтому её ждём в конце, а не в начале. */
  const columnsReady = detectMultilingualColumns();
  const [subjectResult, topicResult, countResult, subtopicResult] = await Promise.all([
    db.from('subjects').select('*').order('position').order('title'),
    db.from('topics').select('*').order('position').order('title'),
    fetchTaskIndexRows(),
    fetchSubtopics()
  ]);
  if (subjectResult.error || topicResult.error) {
    console.warn('Схема ещё не готова: примените миграции из supabase/migrations.', subjectResult.error || topicResult.error);
    await columnsReady;
    return;
  }
  subjects = subjectResult.data || [];
  allTopics = topicResult.data || [];
  // Счётчик задач и привязка по темам для трекинга прогресса
  taskCounts = new Map();
  topicTasksMap = new Map();
  publishedTaskRows = countResult.data || [];
  publishedTaskRows.forEach(({ id, topic_id: topicId }) => {
    if (topicId) {
      taskCounts.set(topicId, (taskCounts.get(topicId) || 0) + 1);
      if (!topicTasksMap.has(topicId)) topicTasksMap.set(topicId, []);
      topicTasksMap.get(topicId).push(id);
    }
  });
  applySubtopics(subtopicResult);
  await columnsReady;
  renderSidebar();
}

/* Подтемы добавляет миграция 020. Пока её не применили, PostgREST отвечает
   404 на таблицу и 400 на колонку — сайт должен продолжать работать без
   третьего уровня, а не падать целиком. Запрос уходит вместе с остальными
   запросами каталога, разбор — после указателя задач. */
async function fetchSubtopics() {
  try {
    return await db.from('subtopics').select('*').order('position');
  } catch (error) {
    return { data: null, error };
  }
}

function applySubtopics({ data, error } = {}) {
  allSubtopics = [];
  subtopicsByTopic = new Map();
  subtopicCounts = new Map();
  try {
    if (error || !data) return;
    allSubtopics = data;
    for (const s of allSubtopics) {
      if (!subtopicsByTopic.has(s.topic_id)) subtopicsByTopic.set(s.topic_id, []);
      subtopicsByTopic.get(s.topic_id).push(s);
    }
    /* Подтемы задач приходят вместе с указателем в loadCatalog — второй
       проход по всей таблице задач не нужен. */
    publishedTaskRows.forEach(({ subtopic_id: id }) => {
      if (id) subtopicCounts.set(id, (subtopicCounts.get(id) || 0) + 1);
    });
  } catch (err) {
    console.warn('Подтемы недоступны: примените миграцию 020_subtopics.sql', err);
  }
}

async function refreshSession() {
  const viewer = await loadViewer();
  /* Профиль ученика — анонимный вход без почты. Для шапки это не
     «аккаунт»: кнопка остаётся «Войти», а текста про права
     администратора ученик не видит. */
  const user = viewer.user?.is_anonymous ? null : viewer.user;
  const isAdmin = Boolean(user && viewer.isAdmin);
  currentUser = user;
  isCurrentUserAdmin = Boolean(isAdmin);
  /* Регистрации для учеников нет, и делать им в аккаунте пока нечего,
     поэтому «Личный кабинет» из интерфейса убран. Вошедший без прав всё же
     видит диалог — иначе ему нечем было бы выйти. */
  /* Кнопка в шапке открывает диалог аккаунта, а не админку, — и называться
     должна аккаунтом. Раньше у вошедшего администратора она подписывалась
     «Админ-панель», хотя вела в диалог, где лежала вторая кнопка с тем же
     названием. Имя «Админ-панель» теперь ровно одно и ровно там, где оно
     действительно открывает панель. */
  accountButton.textContent = (window.MathTasks.t || (k => k))(user ? 'account_plain' : 'account_signin');
  accountEmail.textContent = user?.email || '';
  accountStatus.textContent = !user ? ''
    : (window.MathTasks.t || (k => k))(isAdmin ? 'account_status_admin' : 'account_status_no_admin');
  /* Ссылку на админку не держим в разметке скрытой: убрать hidden в
     инструментах разработчика может кто угодно. Создаём её только после
     того, как роль подтверждена запросом к profiles.
     Права всё равно проверяются в базе политиками RLS, так что адрес сам
     по себе ничего не открывает, — это защита от лишнего любопытства,
     а не единственный барьер. */
  if (adminPanelSlot) {
    adminPanelSlot.textContent = '';
    if (isAdmin) {
      const link = document.createElement('a');
      link.className = 'primary-button';
      link.href = '/admin.html';
      link.textContent = (window.MathTasks.t || (k => k))('open_admin_panel');
      adminPanelSlot.append(link);
    }
  }

  syncAdminTools();

  if (currentActiveTopic && currentTopicTasks.length > 0) {
    renderPrintActions(currentTopicTasks);
  }
}
window.addEventListener('math-tasks:authenticated', refreshSession);
window.addEventListener('math-tasks:progress-synced', () => {
  updateProgressCounter();
  if (currentView === 'home') refreshHomeProgress();
  if (currentView === 'progress') showProgress();
  else checkAchievements();
});
window.MathTasks.openAccount = () => {
  if (!currentUser) { window.MathTasks.openLogin(); return; }
  accountDialog.showModal();
};
document.querySelector('#account-dialog-close').addEventListener('click', () => accountDialog.close());
document.querySelectorAll('[data-sign-out]').forEach(button => button.addEventListener('click', async () => {
  if (db) await db.auth.signOut();
  accountDialog.close();
  await refreshSession();
}));

/* Ссылки вида #/topic/<slug> уже могли разойтись, поэтому переводим их
   на настоящий адрес до первого разбора маршрута. */
if (location.hash.startsWith('#/')) {
  history.replaceState(null, '', location.hash.slice(1));
}

/* Язык выбран до загрузки (initLang в i18n.js): выбор посетителя, иначе
   /ru/ в адресе, иначе латышский. Если он не совпал с адресом —
   русский читатель на латышском адресе или наоборот, — переводим на тот
   же адрес нужной версии до первого разбора маршрута. */
{
  const current = location.pathname + location.search;
  const wanted = langPath(current);
  if (wanted !== current) history.replaceState(null, '', wanted + location.hash);
}

/* Внутренние ссылки получают префикс языка: шаблоны пишут /topic/…, а в
   русской версии ссылка должна вести на /ru/topic/… — и для человека,
   и для поисковика, который идёт по ссылкам. Один наблюдатель вместо правки
   десятков шаблонов; файлы, /api и админку он не трогает (localizeHref). */
function localizeLinks(root = document) {
  const lang = getLang();
  const fix = link => {
    const href = link.getAttribute('href');
    const wanted = langPath(href, lang);
    if (wanted !== href) link.setAttribute('href', wanted);
  };
  if (root.nodeType === 1 && root.matches('a[href^="/"]')) fix(root);
  root.querySelectorAll?.('a[href^="/"]').forEach(fix);
}
new MutationObserver(records => {
  for (const record of records) {
    if (record.type === 'attributes') localizeLinks(record.target);
    else record.addedNodes.forEach(node => { if (node.nodeType === 1) localizeLinks(node); });
  }
}).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['href'] });
localizeLinks(document);

/* Переключение языка (LV / RU). Язык — часть адреса, поэтому сначала адрес
   (записью в историю: «назад» вернёт прежний язык), потом язык —
   обработчик languagechange перерисует страницу уже по новому адресу. */
document.querySelector('#lang-switcher')?.addEventListener('click', event => {
  const btn = event.target.closest('.lang-btn');
  if (!btn) return;
  const lang = btn.dataset.lang;
  if (!lang || !window.MathTasksI18n || lang === getLang()) return;
  history.pushState(null, '', langPath(location.pathname + location.search, lang) + location.hash);
  lastRoute = location.pathname + location.search;
  window.MathTasksI18n.setLang(lang);
  localizeLinks(document);
});

// Ввод ответов в контрольных работах
document.addEventListener('input', event => {
  if (event.target.matches('.cw-answer-input')) {
    const taskId = Number(event.target.dataset.taskId);
    if (taskId) rememberCwAnswer(taskId, event.target.value.trim());
  }
});

// Инициализация экзаменационного таймера в шапке
window.ExamTimer = window.MathTasksLib?.initExamTimerUi ? window.MathTasksLib.initExamTimerUi(document) : null;

/* Держим на месте первую видимую задачу, а не число пикселей: на другом
   языке заголовок и панели выше списка другой высоты, и та же прокрутка
   показала бы уже другое место. 'instant' — чтобы CSS-шный
   scroll-behavior: smooth не прокатывал страницу у человека на глазах. */
function rememberScrollAnchor() {
  const y = window.scrollY;
  const anchor = [...listTasks.querySelectorAll('[id^="task-"]')]
    .find(el => el.getBoundingClientRect().bottom > 0);
  const offset = anchor?.getBoundingClientRect().top;
  return () => {
    const same = anchor && document.getElementById(anchor.id);
    if (same) window.scrollBy({ top: same.getBoundingClientRect().top - offset, behavior: 'instant' });
    else window.scrollTo({ top: y, behavior: 'instant' });
  };
}

window.addEventListener('languagechange', async () => {
  window.MathTasksI18n?.applyTranslations(document);
  renderGradeControls();
  renderSidebar();
  renderHeadings();
  const tr = window.MathTasks.t || (k => k);
  if (window.ExamTimer && window.ExamTimer.toggleBtn) {
    window.ExamTimer.toggleBtn.textContent = window.ExamTimer.isRunning ? tr('timer_pause') : tr('timer_start');
  }
  const onTopicPage = currentView === 'list' && currentActiveTopic
    && /^\/(topic|subtopic)\//.test(appPath());
  if (currentView === 'home') {
    await loadHome();
  } else if (currentView === 'progress') {
    // Страница прогресса собрана строками на старом языке — собираем заново.
    showProgress();
  } else if (onTopicPage) {
    /* Тему пересобираем на месте, а не через route(): тот заново грузит
       задачи и сбрасывает сортировку и фильтр «нерешённые». Шапку, панель
       вида/сортировки/печати и карточку контрольной рисует
       renderCurrentTopicTasks — окно страниц и режим вида он сохраняет. */
    const restoreScroll = rememberScrollAnchor();
    fillTopicHeader(currentActiveTopic, currentSubtopic);
    if (!currentSubtopic) renderTopicHeaderMeta(currentActiveTopic, currentTopicTasks);
    if (listSubtopics && !listSubtopics.hidden) {
      renderSubtopicNav(currentActiveTopic, currentSubtopic?.id);
    }
    renderCurrentTopicTasks();
    restoreScroll();
  } else if (currentView === 'list') {
    /* Задача, поиск, тег, раздел: шапку, соседей и похожие задачи каждая
       страница собирает по-своему, проще пройти маршрут заново. */
    const restoreScroll = rememberScrollAnchor();
    await route({ force: true });
    restoreScroll();
  } else if (lastRenderedContainer && lastRenderedTasks.length) {
    renderTaskList(lastRenderedContainer, lastRenderedTasks, lastRenderedEmptyText, lastRenderedOptions);
  }
});

// Адаптация открытых графиков при смене темы
window.addEventListener('themechange', () => {
  const dialog = document.querySelector('#plotter-dialog');
  if (dialog && dialog.open && typeof drawFunctionPlot === 'function') {
    drawFunctionPlot();
  }
});

// Текстовая версия страницы из воркера (worker/seo.js) нужна только без скриптов:
// дальше ту же страницу рисует приложение.
document.querySelector('#ssr-content')?.remove();

// Инициализация переводов при старте
window.MathTasksI18n?.applyTranslations(document);
window.MathTasksI18n?.updateSwitcherUI();

/* «Начала», первый заход: на главной, пока класс не выбран и экран не
   закрывали, спрашиваем класс. Тех, кто пришёл по ссылке на тему или
   задачу (из поиска, от учителя), не прерываем. */
const START_SEEN_KEY = 'math-tasks:start-seen';
function initStartPicker() {
  const box = document.querySelector('#nb-start');
  if (!box) return;
  const onHome = ['/', '/ru', '/ru/'].includes(location.pathname) && !location.search;
  let seen = false;
  try { seen = localStorage.getItem(START_SEEN_KEY) === '1'; } catch {}
  if (!onHome || seen || selectedGrade) return;

  const tr = window.MathTasks.t || (k => k);
  const go = box.querySelector('#nb-start-go');
  const hint = box.querySelector('#nb-start-hint');
  let picked = '';

  const close = () => {
    try { localStorage.setItem(START_SEEN_KEY, '1'); } catch {}
    box.hidden = true;
    document.body.classList.remove('nb-start-open');
    document.removeEventListener('keydown', onKey);
    document.querySelector('#nb-hero-title')?.focus?.();
  };
  const renderGo = () => {
    go.hidden = !picked;
    hint.hidden = Boolean(picked);
    if (!picked) return;
    /* Уровень средней школы называем так же, как на его карточке («Matemātika I»),
       а не «Optimālais līmenis» — иначе кажется, что открывается что-то другое. */
    const card = box.querySelector(`[data-start-grade="${picked}"] b`);
    const name = /^\d$/.test(picked) || !card ? gradeLabel(parseGradeValue(picked)) : card.textContent.trim();
    go.textContent = `${tr('nb_start_go', { grade: name })} →`;
  };
  const onKey = event => { if (event.key === 'Escape') close(); };

  box.querySelectorAll('[data-start-grade]').forEach(button => {
    const value = button.dataset.startGrade;
    if (/^\d$/.test(value)) button.setAttribute('aria-label', gradeLabel(Number(value)));
    button.addEventListener('click', () => {
      picked = value;
      box.querySelectorAll('[data-start-grade]').forEach(b => {
        const on = b.dataset.startGrade === picked;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      renderGo();
    });
    button.addEventListener('dblclick', () => go.click());
  });
  go.addEventListener('click', () => {
    if (!picked) return;
    const select = document.querySelector('#topbar-grade-select');
    close();
    if (select) {
      select.value = picked;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  box.querySelector('#nb-start-all')?.addEventListener('click', close);
  // Язык — через тот же переключатель, что в шапке: там вся логика адресов /ru/.
  box.querySelectorAll('[data-start-lang]').forEach(button => {
    button.addEventListener('click', () => document.querySelector(`#lang-switcher [data-lang="${button.dataset.startLang}"]`)?.click());
  });
  window.addEventListener('languagechange', renderGo);

  box.hidden = false;
  document.body.classList.add('nb-start-open');
  document.addEventListener('keydown', onKey);
  renderGo();
  box.querySelector('[data-start-grade]')?.focus();
}

renderGradeControls();
renderHeadings();
renderGradeActionsEarly();
initStartPicker();
(async () => {
  try {
    await loadCatalog();
    await route();
  } finally {
    // Если каталог не загрузился и вид так и не выбран — не оставлять пустую страницу.
    document.documentElement.classList.remove('boot-sub');
  }
  await refreshSession();
})();
