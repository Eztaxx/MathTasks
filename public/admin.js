(() => {
  const { db, escapeHtml, makeSlug, loadViewer, renderMath, fillGradeSelect, directLogin } = window.MathTasks;
  const byId = id => document.getElementById(id);
  const gate = document.querySelector('#admin-gate');
  const content = document.querySelector('#admin-content');
  const subjectForm = document.querySelector('#subject-form');
  const topicForm = document.querySelector('#topic-form');
  const taskForm = document.querySelector('#task-form');
  const subjectSelect = document.querySelector('#subject-select');
  const topicSelect = document.querySelector('#topic-select');
  const subtopicSelect = document.querySelector('#subtopic-select');
  const subjectList = document.querySelector('#subject-list');
  const topicList = document.querySelector('#topic-list');
  const taskList = document.querySelector('#task-list');
  const subjectSuccess = document.querySelector('#subject-success');
  const topicSuccess = document.querySelector('#topic-success');
  const taskSuccess = document.querySelector('#task-success');

  const taskSearchInput = document.querySelector('#task-search-input');
  const taskFilterGrade = document.querySelector('#task-filter-grade');
  const taskFilterTopic = document.querySelector('#task-filter-topic');
  const taskFilterStatus = document.querySelector('#task-filter-status');
  const taskFilterSort = document.querySelector('#task-filter-sort');
  const taskFilterSubtopic = document.querySelector('#task-filter-subtopic');
  const taskFilterSubtopicField = document.querySelector('#task-filter-subtopic-field');
  const topicSearchInput = document.querySelector('#topic-search-input');
  const topicFilterGrade = document.querySelector('#topic-filter-grade');
  const topicFilterSubject = document.querySelector('#topic-filter-subject');
  const topicFilterSort = document.querySelector('#topic-filter-sort');
  const topicFilterCount = document.querySelector('#topic-filter-count');
  const topicFilterReset = document.querySelector('#topic-filter-reset');
  const taskFilterCount = document.querySelector('#task-filter-count');
  const taskFilterReset = document.querySelector('#task-filter-reset');
  const taskListDefer = document.querySelector('#task-list-defer');
  const btnLoadTasks = document.querySelector('#btn-load-tasks');
  const taskListCloseTop = document.querySelector('#task-list-close');

  const bulkDialog = document.querySelector('#bulk-dialog');
  const bulkDialogTitle = document.querySelector('#bulk-dialog-title');
  const bulkDialogDesc = document.querySelector('#bulk-dialog-desc');
  const bulkDialogTextarea = document.querySelector('#bulk-dialog-textarea');
  const bulkDialogStatus = document.querySelector('#bulk-dialog-status');
  const bulkDialogSubmit = document.querySelector('#bulk-dialog-submit');
  const bulkDialogCopy = document.querySelector('#bulk-dialog-copy');
  const bulkDialogTagList = document.querySelector('#bulk-dialog-taglist');
  const bulkDialogClose = document.querySelector('#bulk-dialog-close');
  /* Эти семь объявлений однажды пропали при правке, а обращения к ним
     остались. Обращение к необъявленной переменной — ReferenceError даже
     через ?., и скрипт падал до initAdminApp: экран «Проверяем доступ…»
     не сменялся формой входа. Тест admin-refs.test.js это ловит. */
  const bulkDialogCancel = document.querySelector('#bulk-dialog-cancel');
  const bulkDialogFileInput = document.querySelector('#bulk-dialog-file-input');
  const btnUploadFileTasks = document.querySelector('#btn-upload-file-tasks');
  const bulkDialogPickFileBtn = document.querySelector('#bulk-dialog-pick-file-btn');
  const bulkDialogTemplateBtn = document.querySelector('#bulk-dialog-template-btn');
  const bulkDialogTsvTemplateBtn = document.querySelector('#bulk-dialog-tsv-template-btn');
  const topicListCloseTop = document.querySelector('#topic-list-close');
  const bulkFileTasksLabel = document.querySelector('#btn-upload-file-tasks-label');
  const bulkFileInput = document.querySelector('#bulk-file-input');
  const btnExportCsv = document.querySelector('#btn-export-csv');
  const btnExportTasks = document.querySelector('#btn-export-tasks');
  const btnImportTasks = document.querySelector('#btn-import-tasks');
  const bulkDialogAiPromptBtn = document.querySelector('#bulk-dialog-ai-prompt-btn');
  const aiGenCount = document.querySelector('#ai-gen-count');
  const btnRenumberTasks = document.querySelector('#btn-renumber-tasks');
  const btnRenumberTopics = document.querySelector('#btn-renumber-topics');
  const btnRenumberSubtopics = document.querySelector('#btn-renumber-subtopics');

  const btnToggleMathGuide = document.querySelector('#btn-toggle-math-guide');
  const btnCloseMathGuide = document.querySelector('#btn-close-math-guide');
  const mathGuideCard = document.querySelector('#math-guide-card');

  const btnToggleSampleJson = document.querySelector('#btn-toggle-sample-json');
  const btnCloseSampleJson = document.querySelector('#btn-close-sample-json');
  const btnCopySampleJson = document.querySelector('#btn-copy-sample-json');
  const btnInsertSampleToDialog = document.querySelector('#btn-insert-sample-to-dialog');
  const jsonSampleCard = document.querySelector('#json-sample-card');
  const jsonSampleCode = document.querySelector('#json-sample-code');

  const btnToggleSampleTsv = document.querySelector('#btn-toggle-sample-tsv');
  const btnCloseSampleTsv = document.querySelector('#btn-close-sample-tsv');
  const btnCopySampleTsv = document.querySelector('#btn-copy-sample-tsv');
  const btnInsertSampleTsvToDialog = document.querySelector('#btn-insert-sample-tsv-to-dialog');
  const tsvSampleCard = document.querySelector('#tsv-sample-card');
  const tsvSampleCode = document.querySelector('#tsv-sample-code');

  const btnShowAiPrompt = document.querySelector('#btn-show-ai-prompt');
  const aiPromptDialog = document.querySelector('#ai-prompt-dialog');
  const aiPromptDialogClose = document.querySelector('#ai-prompt-dialog-close');
  const aiPromptCloseBtn = document.querySelector('#ai-prompt-close-btn');
  const aiPromptCopyBtn = document.querySelector('#ai-prompt-copy-btn');
  const aiPromptTextarea = document.querySelector('#ai-prompt-textarea');
  const admReviewApprove = document.querySelector('#adm-review-approve');
  const admReviewEdit = document.querySelector('#adm-review-edit');
  const admReviewReject = document.querySelector('#adm-review-reject');
  const admReviewSkip = document.querySelector('#adm-review-skip');

  /* Белый список колонок защищает от PGRST204, если миграция 007 ещё не
     выполнена. Латышские колонки добавляются в него на лету: без этого
     миграцию можно было выполнить, а перевод из админки всё равно
     не сохранялся бы — молча, потому что поле просто отбрасывалось. */
  /* Колонки для списка задач: нужны для поиска по условию, фильтрации по чертежам,
     решениям, сортировки по дате и подтемам. */
  /* Ответ в списке нужен отбору «Без подписи ответа»: по нему видно,
     увидит ли ученик подпись перед полем ввода. */
  const TASK_LIST_COLS = 'id,title,topic_id,subtopic_id,grade,difficulty,is_published,position,condition_image,solution_image,condition_latex,condition_latex_lv,solution_latex,answer_latex,created_at';
  /* title_lv нужен выгрузке (иначе столбец topic_title_lv пуст у всех задач)
     и импорту — без него тема по латышскому названию не находилась, и
     вместо совпадения заводился дубль. */
  const TOPIC_LIST_COLS = 'id,title,title_lv,subject_id,grade,position,slug';
  const TASK_INDEX_COLS = 'id,topic_id,subtopic_id,grade,position,is_published';

  /* Указатель — три колонки на задачу (3 КБ на 81 задачу). Его хватает,
     чтобы показать «задач: N» у темы и посчитать номер новой задачи,
     поэтому сам список можно не грузить, пока его не попросят. */
  let taskIndex = [];
  let tasksLoaded = false;
  let aiGenCancelled = false;
  /* Темы всё равно нужны в памяти — из них собираются выпадающие списки
     в формах. Откладываем не загрузку, а отрисовку: на трёх сотнях тем
     построение разметки заметно дороже самого запроса. */
  let topicsShown = false;

  const supportedTopicCols = new Set(['title', 'slug', 'subject_id', 'grade', 'position', 'description']);
  const supportedTaskCols = new Set(['topic_id', 'title', 'condition_latex', 'solution_latex', 'difficulty', 'is_published', 'grade', 'position', 'answer_latex', 'condition_image', 'solution_image']);
  const supportedSubjectCols = new Set(['title', 'slug', 'icon', 'position']);
  let multilingualReady = false;

  /* Колонка подсказки появляется миграцией 016. Пока её нет, поле в форме
     блокируем: иначе введённое молча пропадало бы, а то и роняло сохранение. */
  let hintReady = false;
  async function detectHintColumn() {
    const { error } = await db.from('tasks').select('hint_latex').limit(1);
    if (error) {
      console.warn('Колонка hint_latex не найдена — выполните supabase/migrations/016_task_hint.sql.');
      for (const el of [hintInput, hintInputLv]) {
        if (!el) continue;
        el.disabled = true;
        el.title = 'Недоступно: не выполнена миграция 016_task_hint.sql';
        el.placeholder = 'Недоступно до применения миграции 016';
      }
      return;
    }
    hintReady = true;
    supportedTaskCols.add('hint_latex');
    if (multilingualReady) supportedTaskCols.add('hint_latex_lv');
  }

  /* Варианты ответа для проверки — миграция 024. Пока колонок нет, поля в
     форме заблокированы с пояснением, а в сохранение они не попадают. */
  let answerCheckReady = false;
  async function detectAnswerCheckColumn() {
    const { error } = await db.from('tasks').select('answer_check').limit(1);
    if (error) {
      console.warn('Колонка answer_check не найдена — выполните supabase/migrations/024_answer_check.sql.');
      for (const el of [answerCheckInput, answerCheckInputLv]) {
        if (!el) continue;
        el.disabled = true;
        el.title = 'Недоступно: не выполнена миграция 024_answer_check.sql';
        el.placeholder = 'Недоступно до применения миграции 024';
      }
      return;
    }
    answerCheckReady = true;
    supportedTaskCols.add('answer_check');
    if (multilingualReady) supportedTaskCols.add('answer_check_lv');
  }

  async function detectMultilingualColumns() {
    const { error } = await db.from('topics').select('title_lv').limit(1);
    if (error) {
      console.warn('Латышские колонки не найдены — выполните supabase/migrations/007_multilingual_tasks.sql. Поля LV пока не сохраняются.');
      return;
    }
    multilingualReady = true;
    ['title_lv', 'description_lv'].forEach(c => supportedTopicCols.add(c));
    ['title_lv', 'condition_latex_lv', 'solution_latex_lv', 'answer_latex_lv'].forEach(c => supportedTaskCols.add(c));
    supportedSubjectCols.add('title_lv');
  }

  /* Пока миграции нет, поля LV выглядят рабочими, но введённое молча
     отбрасывается санитайзером. Честнее сказать об этом прямо в форме. */
  function markLatvianFieldsUnavailable() {
    if (multilingualReady) return;
    const ids = ['subject-title-lv', 'topic-title-lv', 'topic-desc-lv', 'title-input-lv', 'condition-input-lv', 'solution-input-lv', 'answer-input-lv'];
    const hint = 'Недоступно: не выполнена миграция 007_multilingual_tasks.sql';
    for (const id of ids) {
      const field = document.querySelector('#' + id);
      if (!field) continue;
      field.disabled = true;
      field.title = hint;
      const label = field.closest('label');
      if (label && !label.querySelector('.admin-warn')) {
        const note = document.createElement('span');
        note.className = 'admin-warn';
        note.textContent = hint;
        label.append(note);
      }
    }
  }

  const sanitizeTopicPayload = payload => {
    const clean = {};
    for (const [k, v] of Object.entries(payload)) {
      if (supportedTopicCols.has(k)) clean[k] = v;
    }
    return clean;
  };

  const sanitizeSubjectPayload = payload => {
    const clean = {};
    for (const [k, v] of Object.entries(payload)) {
      if (supportedSubjectCols.has(k)) clean[k] = v;
    }
    return clean;
  };

  const sanitizeTaskPayload = payload => {
    const clean = {};
    for (const [k, v] of Object.entries(payload)) {
      if (supportedTaskCols.has(k)) clean[k] = v;
    }
    return clean;
  };

  // Одна форма работает и на создание, и на правку: id заполнен — значит правим.
  let editingSubjectId = null;
  let editingTopicId = null;
  let editingTaskId = null;
  let subjects = [];
  let topics = [];
  let subtopics = [];
  let tasks = [];
  /* Задачу открыли кнопкой «Редактировать» на экране проверки — после сохранения
     или отмены возвращаемся туда. Помним id: если админ ушёл и открыл
     другую задачу, возврат не сработает. */
  let editorReturnView = null;

  const deny = (message, showLogin = false) => {
    content.hidden = true;
    gate.hidden = false;
    if (showLogin) {
      // Оформление — nachala.css, раздел «Админка: вход».
      gate.innerHTML = `
        <div class="admin-login-card">
          <h1 class="admin-login-title">Вход для администратора</h1>
          <p class="admin-login-lead">${escapeHtml(message || 'Войдите с учётной записью администратора.')}</p>
          <form id="admin-gate-login-form" class="admin-login-form">
            <label class="admin-login-field">
              <span>Email</span>
              <input type="email" id="admin-gate-email" required autofocus autocomplete="username" />
            </label>
            <label class="admin-login-field">
              <span>Пароль</span>
              <input type="password" id="admin-gate-password" required autocomplete="current-password" />
            </label>
            <div id="admin-gate-login-error" class="admin-login-error" role="alert" hidden></div>
            <button type="submit" class="primary-button admin-login-submit" id="admin-gate-submit-btn">Войти</button>
            <div class="admin-login-links">
              <button type="button" class="text-button" id="admin-gate-signout-btn" title="Очистить сохранённую сессию и кэш">Сбросить сессию</button>
              <a class="text-button" href="/">На главную</a>
            </div>
          </form>
        </div>
      `;
      // autofocus не срабатывает у формы, вставленной после загрузки страницы.
      document.querySelector('#admin-gate-email')?.focus();
      const loginForm = document.querySelector('#admin-gate-login-form');
      loginForm?.addEventListener('submit', async ev => {
        ev.preventDefault();
        const emailInput = document.querySelector('#admin-gate-email');
        const passwordInput = document.querySelector('#admin-gate-password');
        const errEl = document.querySelector('#admin-gate-login-error');
        const submitBtn = document.querySelector('#admin-gate-submit-btn');

        const email = emailInput?.value.trim();
        const password = passwordInput?.value;

        if (!email || !password) {
          if (errEl) { errEl.hidden = false; errEl.textContent = 'Введите email и пароль'; }
          return;
        }

        if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Входим…'; }

        try {
          const loginFn = directLogin || window.MathTasks.directLogin;
          const loginRes = loginFn ? await loginFn(email, password) : await db.auth.signInWithPassword({ email, password });
          if (loginRes.error) {
            if (errEl) {
              errEl.hidden = false;
              let msg = loginRes.error.message || String(loginRes.error);
              if (msg.includes('invalid_credentials') || msg.includes('Invalid login credentials')) {
                msg = 'Неверный email или пароль';
              }
              errEl.textContent = msg;
            }
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Войти'; }
            return;
          }

          const user = loginRes.data?.user;
          const session = loginRes.data?.session;

          /* Права — только по роли в profiles. Адрес администратора в коде
             не держим: этот файл открыт любому посетителю. */
          let isAdmin = false;

          if (!isAdmin && session?.access_token && user?.id) {
            try {
              const config = window.SUPABASE_CONFIG;
              const r = await fetch(`${config.url}/rest/v1/profiles?id=eq.${user.id}&select=role`, {
                headers: {
                  apikey: config.publishableKey,
                  Authorization: `Bearer ${session.access_token}`
                }
              });
              if (r.ok) {
                const rows = await r.json().catch(() => []);
                if (rows?.[0]?.role === 'admin') isAdmin = true;
              }
            } catch {}
          }

          if (!isAdmin) {
            if (errEl) {
              errEl.hidden = false;
              errEl.textContent = `У аккаунта ${user?.email || email} нет прав администратора`;
            }
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Войти'; }
            return;
          }

          // Успешный вход админа: сразу открываем интерфейс без задержек и повторных проверок
          gate.hidden = true;
          gate.innerHTML = '';
          content.hidden = false;
          const adminEmailEl = document.querySelector('#admin-email');
          if (adminEmailEl) adminEmailEl.textContent = user?.email || email;

          await startAdminApp();
        } catch (err) {
          console.error('Ошибка авторизации в форме входа:', err);
          if (errEl) {
            errEl.hidden = false;
            errEl.textContent = 'Ошибка подключения: ' + (err.message || err);
          }
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Войти'; }
        }
      });
      document.querySelector('#admin-gate-signout-btn')?.addEventListener('click', async () => {
        try { if (db) await db.auth.signOut(); } catch {}
        try {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && (k.includes('supabase') || k.includes('auth'))) localStorage.removeItem(k);
          }
        } catch {}
        location.reload();
      });
    } else {
      gate.innerHTML = `
        <div class="admin-login-card">
          <h1 class="admin-login-title">Админка недоступна</h1>
          <p class="admin-login-lead">${escapeHtml(message)}</p>
          <button type="button" class="primary-button admin-login-submit" id="admin-retry-btn">Повторить</button>
          <div class="admin-login-links">
            <button type="button" class="text-button" id="admin-signout-retry-btn">Сбросить сессию</button>
            <a class="text-button" href="/">На главную</a>
          </div>
        </div>
      `;
      document.querySelector('#admin-retry-btn')?.addEventListener('click', () => {
        gate.innerHTML = '<p>Проверяем доступ…</p>';
        initAdminApp();
      });
      document.querySelector('#admin-signout-retry-btn')?.addEventListener('click', async () => {
        try { if (db) await db.auth.signOut(); } catch {}
        try {
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && (k.includes('supabase') || k.includes('auth'))) localStorage.removeItem(k);
          }
        } catch {}
        location.reload();
      });
    }
  };

  const parseFormGrade = val => {
    if (!val) return null;
    if (val === 'visparigais' || val === '10' || val === 10) return 10;
    if (val === 'matematika-1' || val === '11' || val === 11) return 11;
    if (val === 'matematika-2' || val === '12' || val === 12) return 12;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  };
  const toAdminGradeVal = g => {
    if (g === 'visparigais') return '10';
    if (g === 'matematika-1') return '11';
    if (g === 'matematika-2') return '12';
    return g ? String(g) : '';
  };
  const gradeText = grade => {
    if (!grade) return 'без класса';
    if (grade === 10 || grade === 'visparigais') return 'Vispārīgais līmenis';
    if (grade === 11 || grade === 'matematika-1') return 'Optimālais līmenis (Matemātika I)';
    if (grade === 12 || grade === 'matematika-2') return 'Augstākais līmenis (Matemātika II)';
    return `${grade} класс`;
  };
  const gradeRank = value => (value == null || value === '' ? 999 : Number(parseFormGrade(value) ?? 999));
  const subjectTitle = id => subjects.find(item => item.id === id)?.title || 'Без раздела';

  /* ── Сворачивание / разворачивание отделов админ-панели ───────────── */
  const COLLAPSED_STORAGE_KEY = 'math-tasks:admin-collapsed-sections';
  function getCollapsedSections() {
    try {
      return new Set(JSON.parse(localStorage.getItem(COLLAPSED_STORAGE_KEY) || '[]'));
    } catch {
      return new Set();
    }
  }
  function saveCollapsedSections(set) {
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify([...set]));
    } catch {}
  }

  function applySectionCollapsed(section, toggleBtn, collapsed) {
    if (!section) return;
    section.classList.toggle('is-collapsed', collapsed);
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(!collapsed));
      const icon = toggleBtn.querySelector('.toggle-icon');
      const text = toggleBtn.querySelector('.toggle-text');
      if (icon) icon.textContent = collapsed ? '▼' : '▲';
      if (text) text.textContent = collapsed ? 'Развернуть' : 'Свернуть';
      toggleBtn.title = collapsed ? 'Развернуть отдел' : 'Свернуть отдел';
    }
  }

  function ensureSectionExpanded(sectionId) {
    const section = document.querySelector('#' + sectionId);
    // В каркасе «развернуть раздел» значит «открыть его экран».
    showViewOfElement(section);
    if (!section || !section.classList.contains('is-collapsed')) return;
    const toggleBtn = section.querySelector('.admin-section-toggle');
    applySectionCollapsed(section, toggleBtn, false);
    const currentSet = getCollapsedSections();
    currentSet.delete(sectionId);
    saveCollapsedSections(currentSet);
  }

  function initCollapsibleSections() {
    /* На экранах сворачивать нечего: у каждого раздела свой экран. Раздел,
       свёрнутый ещё в старой ленте, иначе так и остался бы пустым. */
    if (document.querySelector('.adm-shell')) {
      document.querySelectorAll('.admin-section.is-collapsed').forEach(section => section.classList.remove('is-collapsed'));
      return;
    }
    const collapsedSet = getCollapsedSections();
    document.querySelectorAll('.admin-section').forEach(section => {
      const sectionId = section.id;
      const toggleBtn = section.querySelector('.admin-section-toggle');
      if (!toggleBtn) return;

      const isCollapsed = collapsedSet.has(sectionId);
      applySectionCollapsed(section, toggleBtn, isCollapsed);

      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextCollapsed = !section.classList.contains('is-collapsed');
        applySectionCollapsed(section, toggleBtn, nextCollapsed);
        const currentSet = getCollapsedSections();
        if (nextCollapsed) currentSet.add(sectionId);
        else currentSet.delete(sectionId);
        saveCollapsedSections(currentSet);
      });

      // При клике на свернутую шапку разворачиваем отдел
      const head = section.querySelector('.admin-feature-head');
      head?.addEventListener('click', (e) => {
        if (section.classList.contains('is-collapsed') && !e.target.closest('button, input, select, a')) {
          applySectionCollapsed(section, toggleBtn, false);
          const currentSet = getCollapsedSections();
          currentSet.delete(sectionId);
          saveCollapsedSections(currentSet);
        }
      });
    });
  }

  /* ── Разделы ──────────────────────────────────────────────────────── */

  function setSubjectMode(subject) {
    catEditorShow('section-subjects', Boolean(subject));
    if (subject) ensureSectionExpanded('section-subjects');
    editingSubjectId = subject?.id ?? null;
    document.querySelector('#subject-form-title').textContent = subject ? `Редактировать раздел: ${subject.title}` : 'Разделы математики';
    document.querySelector('#subject-submit').textContent = subject ? 'Сохранить раздел' : 'Добавить раздел';
    document.querySelector('#subject-cancel').hidden = !subject;
    subjectForm.elements.title.value = subject?.title || '';
    subjectForm.elements.title_lv.value = subject?.title_lv || '';
    subjectForm.elements.icon.value = subject?.icon || '';
    subjectForm.elements.position.value = subject?.position ?? 0;
    if (subject) subjectForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderSubjectList() {
    renderCat3();
    if (!subjects.length) { subjectList.innerHTML = '<p class="admin-empty">Разделов пока нет.</p>'; return; }
    subjectList.innerHTML = subjects.map(subject => {
      const count = topics.filter(topic => topic.subject_id === subject.id).length;
      return `<div class="admin-row">
        <span class="admin-row-icon">${escapeHtml(subject.icon)}</span>
        <span class="admin-row-main"><strong>${escapeHtml(subject.title)}</strong><small>${subject.title_lv ? escapeHtml(subject.title_lv) + ' · ' : ''}тем: ${count} · порядок: ${subject.position}</small>${multilingualReady && !subject.title_lv ? '<span class="admin-warn">нет названия на латышском</span>' : ''}</span>
        <button class="text-button" type="button" data-edit-subject="${subject.id}">Изменить</button>
        <button class="text-button danger" type="button" data-delete-subject="${subject.id}">Удалить</button>
      </div>`;
    }).join('');
  }

  subjectForm.addEventListener('submit', async event => {
    event.preventDefault();
    subjectSuccess.textContent = '';
    const form = new FormData(subjectForm);
    const title = form.get('title').trim();
    const payload = sanitizeSubjectPayload({
      title,
      title_lv: form.get('title_lv')?.trim() || null,
      icon: form.get('icon').trim() || 'x²',
      position: Number(form.get('position')) || 0
    });
    const { error } = editingSubjectId
      ? await db.from('subjects').update(payload).eq('id', editingSubjectId)
      : await db.from('subjects').insert({ ...payload, slug: `${makeSlug(payload.title_lv || title)}-${Date.now()}` });
    if (error) { subjectSuccess.textContent = 'Ошибка: ' + error.message; return; }
    subjectSuccess.textContent = editingSubjectId ? 'Раздел сохранён.' : 'Раздел добавлен.';
    subjectForm.reset();
    setSubjectMode(null);
    await loadCatalog();
  });

  document.querySelector('#subject-cancel').addEventListener('click', () => { subjectForm.reset(); setSubjectMode(null); });

  subjectList.addEventListener('click', async event => {
    const editId = event.target.closest('[data-edit-subject]')?.dataset.editSubject;
    if (editId) { setSubjectMode(subjects.find(item => String(item.id) === editId)); return; }
    const deleteId = event.target.closest('[data-delete-subject]')?.dataset.deleteSubject;
    if (deleteId) await deleteSubjectById(deleteId);
  });

  // Удаление раздела — из прежнего списка и из колонок каталога.
  async function deleteSubjectById(subjectId) {
    const deleteId = String(subjectId);
    const subject = subjects.find(item => String(item.id) === deleteId);
    if (!subject) return false;
    const count = topics.filter(topic => String(topic.subject_id) === deleteId).length;
    const warning = count ? ` Его темы (${count} шт.) останутся, но потеряют раздел.` : '';
    if (!confirm(`Удалить раздел «${subject.title}»?${warning}`)) return false;
    const { error } = await db.from('subjects').delete().eq('id', deleteId);
    if (error) { subjectSuccess.textContent = 'Ошибка: ' + error.message; return false; }
    if (String(editingSubjectId) === deleteId) { subjectForm.reset(); setSubjectMode(null); }
    subjectSuccess.textContent = 'Раздел удалён.';
    await loadCatalog();
    return true;
  }

  /* ── Темы ─────────────────────────────────────────────────────────── */

  function setTopicMode(topic) {
    catEditorShow('section-topics', Boolean(topic));
    if (topic) ensureSectionExpanded('section-topics');
    editingTopicId = topic?.id ?? null;
    document.querySelector('#topic-form-title').textContent = topic ? `Редактировать тему: ${topic.title}` : 'Темы и программа Skola2030';
    document.querySelector('#topic-submit').textContent = topic ? 'Сохранить тему' : 'Добавить тему';
    document.querySelector('#topic-cancel').hidden = !topic;
    topicForm.elements.title.value = topic?.title || '';
    if (topicForm.elements.title_lv) topicForm.elements.title_lv.value = topic?.title_lv || '';
    // Тема без раздела не попадёт в меню сайта, поэтому для новой подставляем первый раздел.
    topicForm.elements.subject_id.value = String(topic?.subject_id ?? subjects[0]?.id ?? '');
    topicForm.elements.grade.value = toAdminGradeVal(topic?.grade);
    topicForm.elements.position.value = Math.max(1, topic?.position ?? 1);
    topicForm.elements.description.value = topic?.description || '';
    if (topicForm.elements.description_lv) topicForm.elements.description_lv.value = topic?.description_lv || '';
    if (topic) topicForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const cleanTitlePrefix = s => String(s || '').replace(/^\s*\d+(\.\d+)*\.?\s*/, '').trim();
  const updateTitlePrefix = (title, grade, newPos) => {
    if (!title) return title;
    if (!/^\s*\d+(\.\d+)*\.?\s+/.test(title)) return title;
    const clean = cleanTitlePrefix(title);
    if (!clean) return title;
    const g = parseFormGrade(grade);
    const prefix = (g != null && g > 0) ? `${g}.${newPos}. ` : `${newPos}. `;
    return `${prefix}${clean}`;
  };

  /* Соседи темы — темы того же класса (в стандарте Skola2030 нумерация 1..N сквозная в пределах класса). */
  const topicSiblingsOf = topicOrGrade => {
    const g = (topicOrGrade && typeof topicOrGrade === 'object') ? topicOrGrade.grade : topicOrGrade;
    const parsedG = parseFormGrade(g);
    return topics
      .filter(t => parseFormGrade(t.grade) === parsedG)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
  };

  /* Синхронизирует префиксы кодов подтем при изменении позиции родительской темы */
  async function syncSubtopicCodesForTopic(topicId, topicPosition, grade) {
    const subs = subtopics
      .filter(s => s.topic_id === topicId)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
    const g = grade != null ? grade : (topics.find(t => t.id === topicId)?.grade ?? '');
    for (let i = 0; i < subs.length; i++) {
      const s = subs[i];
      const subPos = s.position || (i + 1);
      const expectedCode = (g != null && g !== '') ? `${g}.${topicPosition}.${subPos}` : `${topicPosition}.${subPos}`;
      if (s.code && /^\d+(\.\d+)*$/.test(s.code) && s.code !== expectedCode) {
        const { error } = await db.from('subtopics').update({ code: expectedCode }).eq('id', s.id);
        if (!error) {
          s.code = expectedCode;
        }
      }
    }
  }

  /* Ребалансировка тем класса 1..N: автосдвиг при вставке в середину или удалении */
  async function rebalanceTopicPositions(grade, targetTopicId = null, desiredPosition = null) {
    const parsedG = parseFormGrade(grade);
    let siblings = topics
      .filter(t => parseFormGrade(t.grade) === parsedG)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);

    if (targetTopicId != null && desiredPosition != null) {
      const existingIdx = siblings.findIndex(t => String(t.id) === String(targetTopicId));
      let targetItem;
      if (existingIdx >= 0) {
        targetItem = siblings.splice(existingIdx, 1)[0];
      } else {
        const found = topics.find(t => String(t.id) === String(targetTopicId));
        targetItem = found || { id: targetTopicId, grade: parsedG, position: desiredPosition };
      }
      const insertIdx = Math.max(0, Math.min(desiredPosition - 1, siblings.length));
      siblings.splice(insertIdx, 0, targetItem);
    }

    const updates = siblings
      .map((item, index) => {
        const newPos = index + 1;
        const newTitleRu = updateTitlePrefix(item.title, parsedG, newPos);
        const newTitleLv = updateTitlePrefix(item.title_lv, parsedG, newPos);
        return { item, position: newPos, title: newTitleRu, title_lv: newTitleLv };
      })
      .filter(({ item, position, title, title_lv }) => item.position !== position || item.title !== title || item.title_lv !== title_lv);

    for (const { item, position, title, title_lv } of updates) {
      const patch = { position };
      if (title !== item.title) patch.title = title;
      if (title_lv !== item.title_lv) patch.title_lv = title_lv;
      const { error } = await db.from('topics').update(patch).eq('id', item.id);
      if (error) {
        console.warn('Ошибка обновления позиции темы:', item.id, error.message);
      } else {
        item.position = position;
        if (title !== item.title) item.title = title;
        if (title_lv !== item.title_lv) item.title_lv = title_lv;
        const inTopics = topics.find(t => t.id === item.id);
        if (inTopics) {
          inTopics.position = position;
          if (title !== item.title) inTopics.title = title;
          if (title_lv !== item.title_lv) inTopics.title_lv = title_lv;
        }
        await syncSubtopicCodesForTopic(item.id, position, parsedG);
      }
    }
  }

  /* Перестановка тем стрелочками вверх/вниз */
  async function moveTopic(topicId, direction) {
    const topic = topics.find(t => String(t.id) === String(topicId));
    if (!topic) return;
    const siblings = topicSiblingsOf(topic);
    const from = siblings.findIndex(t => t.id === topic.id);
    const to = direction === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= siblings.length) return;
    siblings.splice(to, 0, siblings.splice(from, 1)[0]);

    const grade = parseFormGrade(topic.grade);
    const updates = siblings
      .map((item, index) => {
        const newPos = index + 1;
        const newTitleRu = updateTitlePrefix(item.title, grade, newPos);
        const newTitleLv = updateTitlePrefix(item.title_lv, grade, newPos);
        return { item, position: newPos, title: newTitleRu, title_lv: newTitleLv };
      })
      .filter(({ item, position, title, title_lv }) => item.position !== position || item.title !== title || item.title_lv !== title_lv);

    for (const { item, position, title, title_lv } of updates) {
      const patch = { position };
      if (title !== item.title) patch.title = title;
      if (title_lv !== item.title_lv) patch.title_lv = title_lv;
      const { error } = await db.from('topics').update(patch).eq('id', item.id);
      if (error) { topicSuccess.textContent = 'Ошибка: ' + error.message; return; }
      item.position = position;
      if (title !== item.title) item.title = title;
      if (title_lv !== item.title_lv) item.title_lv = title_lv;
      const inTopics = topics.find(t => t.id === item.id);
      if (inTopics) {
        inTopics.position = position;
        if (title !== item.title) inTopics.title = title;
        if (title_lv !== item.title_lv) inTopics.title_lv = title_lv;
      }
      await syncSubtopicCodesForTopic(item.id, position, grade);
    }
    topicSuccess.textContent = 'Порядок тем изменён.';
    renderTopicList();
  }

  /* Новая тема встаёт в конец своей группы, а не в начало */
  function nextTopicPosition(grade, subjectId, rawValue) {
    const typed = Number(rawValue);
    if (editingTopicId && Number.isFinite(typed) && typed >= 1) return typed;
    if (Number.isFinite(typed) && typed >= 1) return typed;
    const siblings = topicSiblingsOf(grade);
    return siblings.length ? Math.max(...siblings.map(t => t.position ?? 1)) + 1 : 1;
  }

  function topicArrows(topic) {
    const siblings = topicSiblingsOf(topic);
    if (siblings.length < 2) return '';
    const index = siblings.findIndex(t => t.id === topic.id);
    return `<span class="admin-move">
      <button class="move-button" type="button" data-move-topic="${topic.id}" data-dir="up" ${index === 0 ? 'disabled' : ''} aria-label="Выше в разделе">↑</button>
      <button class="move-button" type="button" data-move-topic="${topic.id}" data-dir="down" ${index === siblings.length - 1 ? 'disabled' : ''} aria-label="Ниже в разделе">↓</button>
    </span>`;
  }

  function renderTopicList() {
    renderCat3();
    if (!topicsShown) return;
    if (!topics.length) {
      topicList.innerHTML = '<p class="admin-empty">Тем пока нет.</p>';
      if (topicFilterCount) topicFilterCount.textContent = '0 тем';
      return;
    }

    const filtered = sortTopicsByFilter(getFilteredTopics());
    const isFiltered = Boolean((topicSearchInput?.value || '').trim() || topicFilterGrade?.value || topicFilterSubject?.value);

    if (topicFilterCount) {
      topicFilterCount.textContent = isFiltered
        ? `Найдено: ${filtered.length} из ${topics.length}`
        : `Всего тем: ${topics.length}`;
    }
    if (topicFilterReset) topicFilterReset.hidden = !isFiltered;

    if (!filtered.length) {
      topicList.innerHTML = '<p class="admin-empty">Ничего не найдено по фильтрам. <button class="text-button" type="button" id="topic-empty-reset">Сбросить фильтры</button></p>';
      document.querySelector('#topic-empty-reset')?.addEventListener('click', resetTopicFilters);
      return;
    }

    topicList.innerHTML = filtered.map(topic => {
      const count = taskIndex.filter(task => task.topic_id === topic.id && !isPaperTask(task)).length;
      /* Класс — глобальный контекст сайта: тему без него посетитель увидит
         только в режиме «Все классы», поэтому предупреждаем прямо в списке. */
      const warning = topic.grade ? '' : '<span class="admin-warn">не видна в меню при выбранном классе</span>';
      const hasPrefix = /^\d+(\.\d+)/.test(topic.title || '');
      const rowNum = hasPrefix ? '' : `<span class="admin-row-num">${Math.max(1, topic.position ?? 1)}.</span> `;
      return `<div class="admin-row">
        <span class="admin-row-main"><strong>${rowNum}${escapeHtml(topic.title)}</strong><small>${escapeHtml(subjectTitle(topic.subject_id))} · ${gradeText(topic.grade)} · задач: ${count}</small>${warning}</span>
        ${topicArrows(topic)}
        <button class="text-button" type="button" data-edit-topic="${topic.id}">Изменить</button>
        <button class="text-button danger" type="button" data-delete-topic="${topic.id}">Удалить</button>
      </div>`;
    }).join('');
  }

  document.querySelector('#topic-grade')?.addEventListener('change', () => {
    if (!editingTopicId && topicForm?.elements.position) {
      topicForm.elements.position.value = nextTopicPosition(parseFormGrade(topicForm.elements.grade.value), null, null);
    }
  });

  topicForm.addEventListener('submit', async event => {
    event.preventDefault();
    topicSuccess.textContent = '';
    const form = new FormData(topicForm);
    const title = form.get('title').trim();
    const grade = parseFormGrade(form.get('grade'));
    const subjectId = form.get('subject_id') ? Number(form.get('subject_id')) : null;
    const rawPos = Number(form.get('position'));
    const desiredPos = Number.isFinite(rawPos) && rawPos >= 1 ? rawPos : nextTopicPosition(grade, subjectId, null);

    const payload = sanitizeTopicPayload({
      title,
      title_lv: form.get('title_lv')?.trim() || null,
      subject_id: subjectId,
      grade,
      position: desiredPos,
      description: form.get('description')?.trim() || null,
      description_lv: form.get('description_lv')?.trim() || null,
    });

    let savedTopicId = editingTopicId;
    if (editingTopicId) {
      const { error } = await db.from('topics').update(payload).eq('id', editingTopicId);
      if (error) { topicSuccess.textContent = 'Ошибка: ' + error.message; return; }
    } else {
      /* Адрес темы — латышский: от латышского названия, а не от русского. */
      const newSlug = `${makeSlug(payload.title_lv || title)}-${Date.now()}`;
      const { data: inserted, error } = await db.from('topics').insert({ ...payload, slug: newSlug }).select().single();
      if (error) { topicSuccess.textContent = 'Ошибка: ' + error.message; return; }
      savedTopicId = inserted?.id;
      if (inserted) topics.push(inserted);
    }

    if (savedTopicId) {
      await rebalanceTopicPositions(grade, savedTopicId, desiredPos);
    }

    topicSuccess.textContent = editingTopicId ? 'Тема сохранена.' : 'Тема добавлена.';
    topicForm.reset();
    setTopicMode(null);
    await loadCatalog();
  });

  document.querySelector('#topic-cancel').addEventListener('click', () => { topicForm.reset(); setTopicMode(null); });

  topicList.addEventListener('click', async event => {
    const moveTopicBtn = event.target.closest('[data-move-topic]');
    if (moveTopicBtn) { await moveTopic(moveTopicBtn.dataset.moveTopic, moveTopicBtn.dataset.dir); return; }

    const editId = event.target.closest('[data-edit-topic]')?.dataset.editTopic;
    if (editId) {
      const full = await fetchFullRow('topics', editId);
      if (!full) { topicSuccess.textContent = 'Не удалось загрузить тему для правки.'; return; }
      setTopicMode(full);
      return;
    }
    const deleteId = event.target.closest('[data-delete-topic]')?.dataset.deleteTopic;
    if (deleteId) await deleteTopicById(deleteId);
  });

  // Удаление темы — из прежнего списка и из колонок каталога.
  async function deleteTopicById(topicId) {
    const deleteId = String(topicId);
    const topic = topics.find(item => String(item.id) === deleteId);
    if (!topic) return false;
    // Здесь считаем и задания контрольных: удаление темы касается и их.
    const count = taskIndex.filter(task => String(task.topic_id) === deleteId).length;
    const note = count ? ` Задачи этой темы (${count}, вместе с заданиями контрольных) останутся, но потеряют привязку.` : ' Задач в ней нет.';
    if (!confirm(`Удалить тему «${topic.title}»?${note}`)) return false;
    const { error } = await db.from('topics').delete().eq('id', deleteId);
    if (error) { topicSuccess.textContent = 'Ошибка: ' + error.message; return false; }
    topics = topics.filter(t => String(t.id) !== deleteId);
    if (topic.grade != null) {
      await rebalanceTopicPositions(topic.grade);
    }
    if (String(editingTopicId) === deleteId) { topicForm.reset(); setTopicMode(null); }
    topicSuccess.textContent = 'Тема удалена.';
    await loadCatalog();
    return true;
  }

  /* Автоматическая перенумерация тем (1..N) внутри каждого класса */
  async function handleRenumberTopics() {
    if (!topics || !topics.length) {
      alert('Список тем пуст.');
      return;
    }
    const computeFn = window.MathTasksLib?.computeTopicRenumbering;
    if (!computeFn) return;
    const plan = computeFn(topics);

    const itemsToUpdate = [];
    for (const item of plan) {
      const t = item.topic;
      const parsedG = parseFormGrade(item.grade);
      const newTitleRu = updateTitlePrefix(t.title, parsedG, item.newPosition);
      const newTitleLv = updateTitlePrefix(t.title_lv, parsedG, item.newPosition);
      const titleChanged = (newTitleRu && newTitleRu !== t.title) || (newTitleLv && newTitleLv !== t.title_lv);
      if (item.changed || titleChanged) {
        itemsToUpdate.push({
          ...item,
          newTitleRu: newTitleRu || t.title,
          newTitleLv: newTitleLv || t.title_lv,
          titleChanged
        });
      }
    }

    if (!itemsToUpdate.length) {
      alert('Все темы уже упорядочены (1..N), изменений не требуется.');
      return;
    }

    if (!confirm(`Перенумеровать темы по порядку (1..N внутри каждого класса)? Будут обновлены ${itemsToUpdate.length} тем.`)) {
      return;
    }

    if (btnRenumberTopics) {
      btnRenumberTopics.disabled = true;
      btnRenumberTopics.textContent = '⏳ Перенумерация...';
    }

    try {
      for (const item of itemsToUpdate) {
        const patch = { position: item.newPosition };
        if (item.newTitleRu !== item.topic.title) patch.title = item.newTitleRu;
        if (item.newTitleLv !== item.topic.title_lv) patch.title_lv = item.newTitleLv;
        const { error } = await db.from('topics').update(patch).eq('id', item.id);
        if (error) {
          console.warn('Ошибка обновления темы:', item.id, error.message);
        } else {
          item.topic.position = item.newPosition;
          if (patch.title) item.topic.title = patch.title;
          if (patch.title_lv) item.topic.title_lv = patch.title_lv;
          const inTopics = topics.find(t => t.id === item.id);
          if (inTopics) {
            inTopics.position = item.newPosition;
            if (patch.title) inTopics.title = patch.title;
            if (patch.title_lv) inTopics.title_lv = patch.title_lv;
          }
          await syncSubtopicCodesForTopic(item.id, item.newPosition, item.grade);
        }
      }
      topicSuccess.textContent = `Успешно перенумеровано тем: ${itemsToUpdate.length}.`;
      renderTopicList();
      renderSubtopics();
    } catch (err) {
      topicSuccess.textContent = 'Ошибка перенумерации тем: ' + err.message;
    } finally {
      if (btnRenumberTopics) {
        btnRenumberTopics.disabled = false;
        btnRenumberTopics.textContent = '🔢 Перенумеровать темы';
      }
    }
  }

  btnRenumberTopics?.addEventListener('click', handleRenumberTopics);

  /* ── Подтемы ──────────────────────────────────────────────────────── */

  const subtopicForm = document.querySelector('#subtopic-form');
  const subtopicList = document.querySelector('#subtopic-list');
  const subtopicSuccess = document.querySelector('#subtopic-success');
  const subtopicTopicSelect = document.querySelector('#subtopic-topic-select');
  const subtopicFormGrade = document.querySelector('#subtopic-form-grade');
  const subtopicFilterTopic = document.querySelector('#subtopic-filter-topic');
  const subtopicFilterGrade = document.querySelector('#subtopic-filter-grade');
  const subtopicFilterSort = document.querySelector('#subtopic-filter-sort');
  let editingSubtopicId = null;
  let subtopicsShown = false;

  const topicLabel = topic => `${topic.title}${topic.grade ? ` (${gradeText(topic.grade)})` : ''}`;
  const subtopicLabel = s => `${s.code ? s.code + '. ' : ''}${s.title}`;

  /* Соседи подтемы — подтемы той же темы */
  const subtopicSiblingsOf = topicId => subtopics
    .filter(s => s.topic_id === Number(topicId))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);

  /* Стрелочки вверх/вниз для подтем */
  function subtopicArrows(sub) {
    const siblings = subtopicSiblingsOf(sub.topic_id);
    if (siblings.length < 2) return '';
    const index = siblings.findIndex(s => s.id === sub.id);
    return `<span class="admin-move">
      <button class="move-button" type="button" data-move-subtopic="${sub.id}" data-dir="up" ${index === 0 ? 'disabled' : ''} aria-label="Выше в теме">↑</button>
      <button class="move-button" type="button" data-move-subtopic="${sub.id}" data-dir="down" ${index === siblings.length - 1 ? 'disabled' : ''} aria-label="Ниже в теме">↓</button>
    </span>`;
  }

  /* Перемещение подтемы вверх/вниз со сквозной перенумерацией кодов и позиций */
  async function moveSubtopic(subtopicId, direction) {
    const sub = subtopics.find(s => String(s.id) === String(subtopicId));
    if (!sub) return;
    const siblings = subtopicSiblingsOf(sub.topic_id);
    const from = siblings.findIndex(s => s.id === sub.id);
    const to = direction === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= siblings.length) return;
    siblings.splice(to, 0, siblings.splice(from, 1)[0]);

    const parentTopic = topics.find(t => t.id === sub.topic_id);
    const grade = parentTopic ? parseFormGrade(parentTopic.grade) : null;
    const topicPos = parentTopic ? (parentTopic.position ?? 1) : 1;

    const updates = siblings
      .map((item, index) => {
        const newPos = index + 1;
        const expectedCode = (grade != null && grade !== '')
          ? `${grade}.${topicPos}.${newPos}`
          : `${topicPos}.${newPos}`;
        const shouldUpdateCode = !item.code || /^\d+(\.\d+)*$/.test(item.code);
        const newCode = shouldUpdateCode ? expectedCode : item.code;
        return { item, position: newPos, code: newCode };
      })
      .filter(({ item, position, code }) => item.position !== position || item.code !== code);

    for (const { item, position, code } of updates) {
      const { error } = await db.from('subtopics').update({ position, code }).eq('id', item.id);
      if (error) { subtopicSuccess.textContent = 'Ошибка: ' + error.message; return; }
      item.position = position;
      item.code = code;
      const inSubs = subtopics.find(s => s.id === item.id);
      if (inSubs) {
        inSubs.position = position;
        inSubs.code = code;
      }
    }
    subtopicSuccess.textContent = 'Порядок подтем изменён.';
    renderSubtopics();
  }

  /* Ребалансировка подтем 1..M: автосдвиг при вставке в середину или удалении */
  async function rebalanceSubtopicPositions(topicId, targetSubtopicId = null, desiredPosition = null) {
    const tId = Number(topicId);
    if (!tId) return;
    const parentTopic = topics.find(t => t.id === tId);
    const grade = parentTopic ? parseFormGrade(parentTopic.grade) : null;
    const topicPos = parentTopic ? (parentTopic.position ?? 1) : 1;

    let siblings = subtopicSiblingsOf(tId);

    if (targetSubtopicId != null && desiredPosition != null) {
      const existingIdx = siblings.findIndex(s => String(s.id) === String(targetSubtopicId));
      let targetItem;
      if (existingIdx >= 0) {
        targetItem = siblings.splice(existingIdx, 1)[0];
      } else {
        const found = subtopics.find(s => String(s.id) === String(targetSubtopicId));
        targetItem = found || { id: targetSubtopicId, topic_id: tId, position: desiredPosition };
      }
      const insertIdx = Math.max(0, Math.min(desiredPosition - 1, siblings.length));
      siblings.splice(insertIdx, 0, targetItem);
    }

    const updates = siblings
      .map((item, index) => {
        const newPos = index + 1;
        const expectedCode = (grade != null && grade !== '')
          ? `${grade}.${topicPos}.${newPos}`
          : `${topicPos}.${newPos}`;
        const shouldUpdateCode = !item.code || /^\d+(\.\d+)*$/.test(item.code);
        const newCode = shouldUpdateCode ? expectedCode : item.code;
        return { item, position: newPos, code: newCode };
      })
      .filter(({ item, position, code }) => item.position !== position || item.code !== code);

    for (const { item, position, code } of updates) {
      const { error } = await db.from('subtopics').update({ position, code }).eq('id', item.id);
      if (error) {
        console.warn('Ошибка обновления подтемы:', item.id, error.message);
      } else {
        item.position = position;
        item.code = code;
        const inSubs = subtopics.find(s => s.id === item.id);
        if (inSubs) {
          inSubs.position = position;
          inSubs.code = code;
        }
      }
    }
  }

  function updateSubtopicFormDefaults() {
    if (editingSubtopicId) return;
    const topicId = Number(subtopicTopicSelect?.value);
    if (!topicId) return;
    const parentTopic = topics.find(t => t.id === topicId);
    if (!parentTopic) return;
    const siblings = subtopicSiblingsOf(topicId);
    const nextPos = siblings.length + 1;
    if (subtopicForm?.elements.position) {
      subtopicForm.elements.position.value = nextPos;
    }
    if (subtopicForm?.elements.code) {
      const g = parseFormGrade(parentTopic.grade);
      const tPos = parentTopic.position ?? 1;
      subtopicForm.elements.code.value = (g != null && g !== '')
        ? `${g}.${tPos}.${nextPos}`
        : `${tPos}.${nextPos}`;
    }
  }

  function fillSubtopicFormTopicSelect() {
    if (!subtopicTopicSelect) return;
    const gradeVal = parseFormGrade(subtopicFormGrade?.value);
    const sorted = [...topics]
      .filter(t => gradeVal === null || parseFormGrade(t.grade) === gradeVal)
      .sort((a, b) => (a.grade ?? 99) - (b.grade ?? 99) || (a.position ?? 0) - (b.position ?? 0));
    const options = sorted.map(t => `<option value="${t.id}">${escapeHtml(topicLabel(t))}</option>`).join('');
    const keepForm = subtopicTopicSelect.value;
    subtopicTopicSelect.innerHTML = '<option value="">Выберите тему...</option>' + options;
    if (keepForm && sorted.some(t => String(t.id) === String(keepForm))) {
      subtopicTopicSelect.value = keepForm;
    }
  }

  function fillSubtopicFilterTopicSelect() {
    if (!subtopicFilterTopic) return;
    const gradeVal = parseFormGrade(subtopicFilterGrade?.value);
    const sorted = [...topics]
      .filter(t => gradeVal === null || parseFormGrade(t.grade) === gradeVal)
      .sort((a, b) => (a.grade ?? 99) - (b.grade ?? 99) || (a.position ?? 0) - (b.position ?? 0));
    const options = sorted.map(t => `<option value="${t.id}">${escapeHtml(topicLabel(t))}</option>`).join('');
    const keepFilter = subtopicFilterTopic.value;
    subtopicFilterTopic.innerHTML = '<option value="">Все темы</option>' + options;
    if (keepFilter && sorted.some(t => String(t.id) === String(keepFilter))) {
      subtopicFilterTopic.value = keepFilter;
    } else {
      subtopicFilterTopic.value = '';
    }
  }

  /* Оба выпадающих списка тем живут рядом с подтемами и обновляются вместе
     с каталогом: тему могли только что завести или переименовать. */
  function fillSubtopicTopicSelects() {
    fillSubtopicFormTopicSelect();
    fillSubtopicFilterTopicSelect();
  }

  function setSubtopicMode(sub) {
    catEditorShow('section-subtopics', Boolean(sub));
    if (sub) ensureSectionExpanded('section-subtopics');
    editingSubtopicId = sub?.id ?? null;
    document.querySelector('#subtopic-form-title').textContent = sub ? `Редактировать подтему: ${subtopicLabel(sub)}` : 'Подтемы';
    document.querySelector('#subtopic-submit').textContent = sub ? 'Сохранить подтему' : 'Добавить подтему';
    document.querySelector('#subtopic-cancel').hidden = !sub;
    if (sub?.topic_id) {
      const parentTopic = topics.find(t => t.id === sub.topic_id);
      if (parentTopic && subtopicFormGrade) {
        subtopicFormGrade.value = toAdminGradeVal(parentTopic.grade);
      }
      fillSubtopicFormTopicSelect();
      subtopicTopicSelect.value = String(sub.topic_id);
    } else {
      fillSubtopicFormTopicSelect();
    }
    subtopicForm.elements.code.value = sub?.code || '';
    subtopicForm.elements.position.value = Math.max(1, sub?.position ?? 1);
    subtopicForm.elements.title.value = sub?.title || '';
    if (subtopicForm.elements.title_lv) subtopicForm.elements.title_lv.value = sub?.title_lv || '';
    if (!sub) {
      updateSubtopicFormDefaults();
    }
    if (sub) subtopicForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderSubtopics() {
    renderCat3();
    if (!subtopicList || !subtopicsShown) return;
    const gradeVal = parseFormGrade(subtopicFilterGrade?.value);
    const topicVal = subtopicFilterTopic?.value ? Number(subtopicFilterTopic.value) : null;
    const sortMode = subtopicFilterSort?.value || 'position';
    const taskCount = sub => taskIndex.filter(t => t.subtopic_id === sub.id).length;
    const filtered = subtopics
      .filter(s => {
        const t = topics.find(item => item.id === s.topic_id);
        if (gradeVal !== null && parseFormGrade(t?.grade) !== gradeVal) return false;
        if (topicVal !== null && s.topic_id !== topicVal) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'code') {
          return byText(a.code, b.code) || (a.position ?? 0) - (b.position ?? 0);
        }
        if (sortMode === 'title') {
          return byText(a.title, b.title);
        }
        if (sortMode === 'tasks_desc') {
          return taskCount(b) - taskCount(a) || (a.position ?? 0) - (b.position ?? 0);
        }
        if (sortMode === 'tasks_asc') {
          return taskCount(a) - taskCount(b) || (a.position ?? 0) - (b.position ?? 0);
        }
        const ta = topics.find(t => t.id === a.topic_id), tb = topics.find(t => t.id === b.topic_id);
        return (ta?.grade ?? 99) - (tb?.grade ?? 99)
          || (ta?.position ?? 0) - (tb?.position ?? 0)
          || (a.position ?? 0) - (b.position ?? 0);
      });
    const countEl = document.querySelector('#subtopic-filter-count');
    if (countEl) countEl.textContent = `Подтем: ${filtered.length} из ${subtopics.length}`;
    if (!filtered.length) {
      subtopicList.innerHTML = '<p class="admin-empty">Подтем не найдено по выбранным фильтрам. Заведите первую в форме выше.</p>';
      return;
    }
    subtopicList.innerHTML = filtered.map(s => {
      const topic = topics.find(t => t.id === s.topic_id);
      const count = taskIndex.filter(t => t.subtopic_id === s.id).length;
      return `<div class="admin-row">
        <span class="admin-row-main"><strong>${escapeHtml(subtopicLabel(s))}</strong><small>${escapeHtml(topic ? topicLabel(topic) : 'тема не найдена')} · задач: ${count}</small></span>
        ${subtopicArrows(s)}
        <button class="text-button" type="button" data-edit-subtopic="${s.id}">Изменить</button>
        <button class="text-button danger" type="button" data-delete-subtopic="${s.id}">Удалить</button>
      </div>`;
    }).join('');
  }

  function setSubtopicsShown(shown) {
    subtopicsShown = shown;
    if (subtopicList) subtopicList.hidden = !shown;
    const defer = document.querySelector('#subtopic-list-defer');
    if (defer) defer.hidden = shown;
    const closeTop = document.querySelector('#subtopic-list-close');
    if (closeTop) closeTop.hidden = !shown;
    if (shown) renderSubtopics();
  }

  document.querySelector('#btn-load-subtopics')?.addEventListener('click', () => setSubtopicsShown(true));
  document.querySelector('#btn-hide-subtopics')?.addEventListener('click', () => setSubtopicsShown(false));
  subtopicFilterGrade?.addEventListener('change', () => {
    fillSubtopicFilterTopicSelect();
    renderSubtopics();
  });
  subtopicFilterTopic?.addEventListener('change', renderSubtopics);
  subtopicFilterSort?.addEventListener('change', renderSubtopics);
  subtopicFormGrade?.addEventListener('change', () => {
    fillSubtopicFormTopicSelect();
    updateSubtopicFormDefaults();
  });
  subtopicTopicSelect?.addEventListener('change', updateSubtopicFormDefaults);

  subtopicForm?.addEventListener('submit', async event => {
    event.preventDefault();
    subtopicSuccess.textContent = '';
    const form = new FormData(subtopicForm);
    const topicId = Number(form.get('topic_id'));
    const title = form.get('title').trim();
    if (!topicId) { subtopicSuccess.textContent = 'Выберите тему.'; return; }

    const rawPos = Number(form.get('position'));
    const siblings = subtopicSiblingsOf(topicId);
    const desiredPos = (Number.isFinite(rawPos) && rawPos >= 1)
      ? rawPos
      : (siblings.length + 1);

    const payload = {
      topic_id: topicId,
      title,
      title_lv: form.get('title_lv')?.trim() || null,
      code: form.get('code')?.trim() || null,
      position: desiredPos,
    };

    let savedSubtopicId = editingSubtopicId;
    if (editingSubtopicId) {
      const { error } = await db.from('subtopics').update(payload).eq('id', editingSubtopicId);
      if (error) { subtopicSuccess.textContent = 'Ошибка: ' + error.message; return; }
    } else {
      const newSlug = `${makeSlug(payload.title_lv || title)}-${Date.now()}`;
      const { data: inserted, error } = await db.from('subtopics').insert({ ...payload, slug: newSlug }).select().single();
      if (error) { subtopicSuccess.textContent = 'Ошибка: ' + error.message; return; }
      savedSubtopicId = inserted?.id;
      if (inserted) subtopics.push(inserted);
    }

    if (savedSubtopicId) {
      await rebalanceSubtopicPositions(topicId, savedSubtopicId, desiredPos);
    }

    subtopicSuccess.textContent = editingSubtopicId ? 'Подтема сохранена.' : 'Подтема добавлена.';
    subtopicForm.reset();
    setSubtopicMode(null);
    await loadCatalog();
  });

  document.querySelector('#subtopic-cancel')?.addEventListener('click', () => {
    subtopicForm.reset();
    if (subtopicFormGrade) subtopicFormGrade.value = '';
    setSubtopicMode(null);
  });

  subtopicList?.addEventListener('click', async event => {
    const moveSubBtn = event.target.closest('[data-move-subtopic]');
    if (moveSubBtn) {
      await moveSubtopic(moveSubBtn.dataset.moveSubtopic, moveSubBtn.dataset.dir);
      return;
    }

    const editId = event.target.closest('[data-edit-subtopic]')?.dataset.editSubtopic;
    if (editId) {
      const full = await fetchFullRow('subtopics', editId);
      if (!full) { subtopicSuccess.textContent = 'Не удалось загрузить подтему для правки.'; return; }
      setSubtopicMode(full);
      return;
    }
    const deleteId = event.target.closest('[data-delete-subtopic]')?.dataset.deleteSubtopic;
    if (deleteId) await deleteSubtopicById(deleteId);
  });

  // Удаление подтемы — из прежнего списка и из колонок каталога.
  async function deleteSubtopicById(subtopicId) {
    const deleteId = String(subtopicId);
    const sub = subtopics.find(s => String(s.id) === deleteId);
    if (!sub) return false;
    const count = taskIndex.filter(t => String(t.subtopic_id) === deleteId).length;
    if (!confirm(`Удалить подтему «${subtopicLabel(sub)}»?${count ? ` ${count} задач останутся в теме, но потеряют подтему.` : ''}`)) return false;
    const { error } = await db.from('subtopics').delete().eq('id', deleteId);
    if (error) { subtopicSuccess.textContent = 'Ошибка: ' + error.message; return false; }
    subtopics = subtopics.filter(s => String(s.id) !== deleteId);
    if (sub.topic_id) {
      await rebalanceSubtopicPositions(sub.topic_id);
    }
    if (String(editingSubtopicId) === deleteId) { subtopicForm.reset(); setSubtopicMode(null); }
    subtopicSuccess.textContent = 'Подтема удалена.';
    await loadCatalog();
    return true;
  }

  /* Автоматическая перенумерация подтем (1..M) и кодов Skola2030 */
  async function handleRenumberSubtopics() {
    if (!subtopics || !subtopics.length) {
      alert('Список подтем пуст.');
      return;
    }
    const computeFn = window.MathTasksLib?.computeSubtopicRenumbering;
    if (!computeFn) return;

    const selectedTopicId = Number(subtopicFilterTopic?.value) || null;
    const targetTopicIds = selectedTopicId ? [selectedTopicId] : [...new Set(subtopics.map(s => s.topic_id).filter(Boolean))];

    const itemsToUpdate = [];
    for (const tId of targetTopicIds) {
      const topicSubs = subtopics.filter(s => s.topic_id === tId);
      const parentTopic = topics.find(t => t.id === tId);
      const plan = computeFn(topicSubs, parentTopic);
      for (const item of plan) {
        if (item.changed) itemsToUpdate.push(item);
      }
    }

    if (!itemsToUpdate.length) {
      alert('Все подтемы уже упорядочены (1..M) с корректными кодами Skola2030, изменений не требуется.');
      return;
    }

    const scopeMsg = selectedTopicId
      ? 'подтемы выбранной темы'
      : 'все подтемы во всех темах';
    if (!confirm(`Перенумеровать ${scopeMsg} (1..M) и обновить коды Skola2030? Будут обновлены ${itemsToUpdate.length} подтем.`)) {
      return;
    }

    if (btnRenumberSubtopics) {
      btnRenumberSubtopics.disabled = true;
      btnRenumberSubtopics.textContent = '⏳ Перенумерация...';
    }

    try {
      for (const item of itemsToUpdate) {
        const patch = { position: item.newPosition };
        if (item.newCode) patch.code = item.newCode;
        const { error } = await db.from('subtopics').update(patch).eq('id', item.id);
        if (error) {
          console.warn('Ошибка обновления подтемы:', item.id, error.message);
        } else {
          item.subtopic.position = item.newPosition;
          if (item.newCode) item.subtopic.code = item.newCode;
          const inSubs = subtopics.find(s => s.id === item.id);
          if (inSubs) {
            inSubs.position = item.newPosition;
            if (item.newCode) inSubs.code = item.newCode;
          }
        }
      }
      subtopicSuccess.textContent = `Успешно перенумеровано подтем: ${itemsToUpdate.length}.`;
      renderSubtopics();
    } catch (err) {
      subtopicSuccess.textContent = 'Ошибка перенумерации подтем: ' + err.message;
    } finally {
      if (btnRenumberSubtopics) {
        btnRenumberSubtopics.disabled = false;
        btnRenumberSubtopics.textContent = '🔢 Перенумеровать подтемы';
      }
    }
  }

  btnRenumberSubtopics?.addEventListener('click', handleRenumberSubtopics);

  /* ── Задачи ───────────────────────────────────────────────────────── */

  const titleInput = document.querySelector('#task-title-input');
  const titleInputLv = document.querySelector('#task-title-input-lv');
  const conditionInput = document.querySelector('#condition-input');
  const answerInput = document.querySelector('#answer-input');
  const hintInput = document.querySelector('#hint-input');
  const hintInputLv = document.querySelector('#hint-input-lv');
  const solutionInput = document.querySelector('#solution-input');
  const conditionPreview = document.querySelector('#condition-preview');
  const answerPreview = document.querySelector('#answer-preview');
  const solutionPreview = document.querySelector('#solution-preview');

  const conditionInputLv = document.querySelector('#condition-input-lv');
  const answerInputLv = document.querySelector('#answer-input-lv');
  const solutionInputLv = document.querySelector('#solution-input-lv');
  const answerCheckInput = document.querySelector('#answer-check-input');
  const answerCheckInputLv = document.querySelector('#answer-check-input-lv');
  const conditionPreviewLv = document.querySelector('#condition-preview-lv');
  const solutionPreviewLv = document.querySelector('#solution-preview-lv');

  // Предпросмотр показывает ровно то, что увидит посетитель, — до сохранения.
  const updatePreviews = () => {
    renderTaskInfo();
    renderAnswerPreview();
    if (conditionPreview && conditionInput) renderMath(conditionPreview, conditionInput.value);
    if (answerPreview && answerInput) renderMath(answerPreview, answerInput.value);
    if (solutionPreview && solutionInput) renderMath(solutionPreview, solutionInput.value);
    if (conditionPreviewLv && conditionInputLv) renderMath(conditionPreviewLv, conditionInputLv.value);
    if (solutionPreviewLv && solutionInputLv) renderMath(solutionPreviewLv, solutionInputLv.value);
  };
  [titleInput, titleInputLv, conditionInput, answerInput, answerInputLv, solutionInput, conditionInputLv, solutionInputLv, hintInput, hintInputLv, answerCheckInput, answerCheckInputLv]
    .filter(Boolean)
    .forEach(input => input.addEventListener('input', () => {
      updatePreviews();
      if (typeof updateReadyBar === 'function') updateReadyBar();
    }));

  // Переключение языковых вкладок в форме задания (RU / LV)
  const admEditorLangRu = byId('adm-editor-lang-ru');
  const admEditorLangLv = byId('adm-editor-lang-lv');
  const admEditorLangBoth = byId('adm-editor-lang-both');
  const taskLangTabs = document.querySelectorAll('.task-lang-tab');
  const taskLangGroups = document.querySelectorAll('.task-lang-group');
  /* Режим «RU + LV» — русские поля слева, латышские справа — помнится между
     задачами и визитами; одиночный язык при открытии задачи — русский. */
  const EDITOR_LANG_KEY = 'mt-admin-editor-lang';
  let currentEditorLang = 'ru';
  // Пусто — предпросмотр идёт за языком формы, пока его не переключили руками.
  let previewLang = '';
  try {
    const saved = localStorage.getItem('mt-admin-preview-lang');
    if (['ru', 'lv', 'both'].includes(saved)) previewLang = saved;
  } catch {}
  try { if (localStorage.getItem(EDITOR_LANG_KEY) === 'both') currentEditorLang = 'both'; } catch {}

  function setEditorLanguage(lang) {
    currentEditorLang = ['lv', 'both'].includes(lang) ? lang : 'ru';
    const both = currentEditorLang === 'both';
    [[admEditorLangRu, 'ru'], [admEditorLangLv, 'lv'], [admEditorLangBoth, 'both']].forEach(([btn, value]) => {
      if (!btn) return;
      btn.classList.toggle('active', currentEditorLang === value);
      btn.setAttribute('aria-pressed', String(currentEditorLang === value));
    });
    taskLangTabs.forEach(t => t.classList.toggle('active', t.dataset.taskLang === currentEditorLang));
    // Группы полей (.task-lang-group) тоже помечены data-lang-group — один проход на всё.
    document.querySelectorAll('[data-lang-group]').forEach(el => {
      el.hidden = !both && el.dataset.langGroup !== currentEditorLang;
    });
    taskForm?.classList.toggle('is-lang-both', both);
    updatePreviews();
    if (typeof updateReadyBar === 'function') updateReadyBar();
  }

  // Показать поле нужного языка: в режиме «RU + LV» оба уже на экране.
  function ensureLangVisible(lang) {
    if (currentEditorLang !== 'both' && currentEditorLang !== lang) setEditorLanguage(lang);
  }

  [['ru', admEditorLangRu], ['lv', admEditorLangLv], ['both', admEditorLangBoth]].forEach(([lang, btn]) => {
    btn?.addEventListener('click', () => {
      setEditorLanguage(lang);
      try { localStorage.setItem(EDITOR_LANG_KEY, lang === 'both' ? 'both' : 'single'); } catch {}
    });
  });

  taskLangTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      setEditorLanguage(tab.dataset.taskLang);
    });
  });

  // Встроенный математический глоссарий для надежного перевода терминов
  const MATH_GLOSSARY = {
    lv: [
      [/^Решите уравнение/i, 'Atrisiniet vienādojumu'],
      [/^Решить уравнение/i, 'Atrisināt vienādojumu'],
      [/^Вычислите значение/i, 'Aprēķiniet izteiksmes vērtību'],
      [/^Вычислите/i, 'Aprēķiniet'],
      [/^Вычислить/i, 'Aprēķināt'],
      [/^Упростите выражение/i, 'Vienkāršojiet izteiksmi'],
      [/^Упростить выражение/i, 'Vienkāršot izteiksmi'],
      [/^Упростите/i, 'Vienkāršojiet'],
      [/^Найдите корни уравнения/i, 'Atrodiet vienādojuma saknes'],
      [/^Найдите корень/i, 'Atrodiet sakni'],
      [/^Найдите/i, 'Atrodiet'],
      [/^Найти/i, 'Atrast'],
      [/Раскроем скобки в левой части уравнения/i, 'Atveriet iekavas vienādojuma kreisajā pusē'],
      [/Раскроем скобки/i, 'Atveriet iekavas'],
      [/Перенесём слагаемые/i, 'Pārnesiet saskaitāmos'],
      [/Проверка/i, 'Pārbaude'],
      [/Дискриминант/i, 'Diskriminants'],
      [/значит/i, 'tātad'],
      [/Следовательно/i, 'Tātad'],
      [/Равенство верное/i, 'Vienādība ir patiesa'],
      [/Ответ/i, 'Atbilde'],
      [/Решение/i, 'Atrisinājums']
    ],
    ru: [
      [/^Atrisiniet vienādojumu/i, 'Решите уравнение'],
      [/^Atrisināt vienādojumu/i, 'Решить уравнение'],
      [/^Aprēķiniet izteiksmes vērtību/i, 'Вычислите значение выражения'],
      [/^Aprēķiniet/i, 'Вычислите'],
      [/^Aprēķināt/i, 'Вычислить'],
      [/^Vienkāršojiet izteiksmi/i, 'Упростите выражение'],
      [/^Vienkāršojiet/i, 'Упростите'],
      [/^Atrodiet vienādojuma saknes/i, 'Найдите корни уравнения'],
      [/^Atrodiet sakni/i, 'Найдите корень'],
      [/^Atrodiet/i, 'Найдите'],
      [/^Atrast/i, 'Найти'],
      [/Atveriet iekavas/i, 'Раскроем скобки'],
      [/Pārnesiet saskaitāmos/i, 'Перенесём слагаемые'],
      [/Pārbaude/i, 'Проверка'],
      [/Diskriminants/i, 'Дискриминант'],
      [/Vienādība ir patiesa/i, 'Равенство верное'],
      [/tātad/i, 'значит'],
      [/Atbilde/i, 'Ответ'],
      [/Atrisinājums/i, 'Решение']
    ]
  };

  /* Перевод работает в обе стороны: раньше пара языков была зашита как ru|lv,
     и заполнить русские поля по латышским было нечем. */
  async function translateTextWithLatex(text, targetLang = 'lv') {
    if (!text || !text.trim()) return '';
    const sourceLang = targetLang === 'ru' ? 'lv' : 'ru';
    const { maskedText, tokens } = window.MathTasksLib.maskLatexForTranslation(text);
    if (!maskedText.trim()) return '';

    let translated = '';
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(maskedText)}&langpair=${sourceLang}|${targetLang}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        if (json?.responseData?.translatedText && !json.responseData.translatedText.startsWith('MYMEMORY WARNING')) {
          translated = json.responseData.translatedText;
        }
      }
    } catch (e) {
      console.warn('Translate API fetch failed, using fallback glossary:', e);
    }

    if (!translated) {
      translated = maskedText;
      const rules = MATH_GLOSSARY[targetLang] || [];
      for (const [pattern, replacement] of rules) {
        translated = translated.replace(pattern, replacement);
      }
    }

    return window.MathTasksLib.unmaskLatexAfterTranslation(translated, tokens);
  }

  function translateWithGlossaryFast(text, targetLang = 'lv') {
    if (!text || !String(text).trim()) return null;
    const { maskedText, tokens } = window.MathTasksLib.maskLatexForTranslation(String(text));
    if (!maskedText.trim()) return null;
    let translated = maskedText;
    const rules = MATH_GLOSSARY[targetLang] || [];
    let modified = false;
    for (const [pattern, replacement] of rules) {
      if (pattern.test(translated)) {
        translated = translated.replace(pattern, replacement);
        modified = true;
      }
    }
    return modified ? window.MathTasksLib.unmaskLatexAfterTranslation(translated, tokens) : null;
  }

  function extractCleanJson(raw) {
    if (!raw) return '';
    let str = String(raw).trim();

    const fenceMatch = str.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch && fenceMatch[1]) {
      str = fenceMatch[1].trim();
    }

    const firstBrace = str.indexOf('{');
    const firstBracket = str.indexOf('[');
    let startIdx = -1;
    let endChar = '';

    if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
      startIdx = firstBrace;
      endChar = '}';
    } else if (firstBracket !== -1) {
      startIdx = firstBracket;
      endChar = ']';
    }

    if (startIdx !== -1) {
      const lastEnd = str.lastIndexOf(endChar);
      if (lastEnd > startIdx) {
        str = str.slice(startIdx, lastEnd + 1);
      }
    }

    return str;
  }

  function safeParseJson(raw) {
    if (window.MathTasksLib?.safeParseJson) {
      return window.MathTasksLib.safeParseJson(raw);
    }
    const clean = extractCleanJson(raw);
    try {
      return JSON.parse(clean);
    } catch (initialErr) {
      try {
        let sanitized = clean.replace(/\\([bfrtn])([a-zA-Z]{2,})/g, '\\\\$1$2');
        sanitized = sanitized.replace(/\\(?!["\\/bfnrtu]|u[0-9a-fA-F]{4})/g, '\\\\');
        return JSON.parse(sanitized);
      } catch (secondErr) {
        try {
          let sanitized2 = clean.replace(/\\([^"\\])/g, '\\\\$1');
          return JSON.parse(sanitized2);
        } catch (thirdErr) {
          throw initialErr;
        }
      }
    }
  }

  /* Запрос к Gemini через воркер (/api/gemini, вход администратора) с
     ответом JSON. accept решает, годится ли разобранный ответ; нет —
     пробуем следующую модель. Без входа, прав или ключа на сервере
     (401/403/501) другие модели не помогут — сразу ошибка. */
  const GEMINI_TEXT_MODELS = ['gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];
  async function askGeminiJson(prompt, { temperature = 0.2, accept = parsed => parsed != null } = {}) {
    const generator = window.MathTasks.aiGenerator;
    if (!generator?.geminiRequest) throw new Error('Модуль ai-generator.js не загружен');
    const requestBody = JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature }
    });
    let lastError = null;
    for (const model of GEMINI_TEXT_MODELS) {
      try {
        const r = await generator.geminiRequest(model, requestBody);
        if ([401, 403, 501].includes(r.status)) {
          let reason = '';
          try { reason = (await r.json())?.error || ''; } catch {}
          throw Object.assign(new Error(reason || `Gemini недоступен (${r.status})`), { fatal: true });
        }
        if (!r.ok) { lastError = new Error(`Gemini ответил ${r.status}`); continue; }
        const data = await r.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) continue;
        const parsed = (window.MathTasksLib?.safeParseJson || safeParseJson)(text);
        if (accept(parsed)) return parsed;
        lastError = new Error('Ответ модели не подошёл');
      } catch (e) {
        if (e.fatal) throw e;
        lastError = e;
      }
    }
    throw lastError || new Error('Gemini не ответил');
  }

  async function translateWithGemini(texts, direction) {
    const toLv = direction === 'ru2lv';
    const prompt = `Ты эксперт по латвийской школьной математике и стандартам Skola2030.
Переведи массив текстов задачи ${toLv ? 'с русского на латышский язык' : 'с латышского на русский язык'}.

ПРАВИЛА:
1. Используй официальную латвийскую терминологию Skola2030 (например: vienādojums, atrisināt vienādojumu, aprēķināt, saknes, trijstūris, laukums, perimetrs, taisnleņķa, riņķa līnija).
2. СТРОГО СОХРАНЯЙ все формулы LaTeX / KaTeX внутри $...$ и $$...$$ БЕЗ ИЗМЕНЕНИЙ.
3. Верни ТОЛЬКО валидный JSON-массив строк той же длины [${texts.map(() => '""').join(', ')}], без markdown-блоков и без \`\`\`json.

Тексты:
${JSON.stringify(texts)}`;

    /* Без входа, прав или ключа askGeminiJson сразу бросает ошибку —
       вызывающий переходит к запасному переводчику. */
    return askGeminiJson(prompt, {
      temperature: 0.1,
      accept: parsed => Array.isArray(parsed) && parsed.length === texts.length
    });
  }

  /* «Предложить название» — короткое название на двух языках по условию.
     Промпт и проверка ответа — в lib.js (buildTitlePrompt,
     parseTitleSuggestion): ответ без названия, с номером или заглушкой
     «Задача №N» не подставляется. */
  const btnSuggestTitle = document.querySelector('#btn-suggest-title');
  btnSuggestTitle?.addEventListener('click', async () => {
    const condition = conditionInput?.value.trim() || '';
    const conditionLv = conditionInputLv?.value.trim() || '';
    if (!condition && !conditionLv) {
      taskSuccess.textContent = 'Сначала впишите условие — название подбирается по нему.';
      conditionInput?.focus();
      return;
    }
    const topic = topics.find(item => String(item.id) === topicSelect?.value);
    const gradeValue = parseFormGrade(taskGradeSelect?.value ?? topic?.grade);
    const label = btnSuggestTitle.textContent;
    btnSuggestTitle.disabled = true;
    btnSuggestTitle.textContent = '✨ Gemini подбирает…';
    try {
      const titleLib = window.MathTasksLib;
      const prompt = titleLib.buildTitlePrompt({
        condition, conditionLv, topicTitle: topic?.title || '', gradeLabel: gradeValue ? gradeText(gradeValue) : ''
      });
      const suggestion = titleLib.parseTitleSuggestion(await askGeminiJson(prompt, { accept: parsed => Boolean(titleLib.parseTitleSuggestion(parsed)) }));
      if (!suggestion) throw new Error('модель не дала подходящего названия');
      if (titleInput) titleInput.value = suggestion.title;
      if (titleInputLv) titleInputLv.value = suggestion.title_lv;
      updateReadyBar();
      taskSuccess.textContent = 'Название предложено — проверьте оба языка перед сохранением.';
    } catch (error) {
      taskSuccess.textContent = `Не удалось предложить название: ${String(error.message).replace(/\.+$/, '')}. Впишите его вручную.`;
    } finally {
      btnSuggestTitle.disabled = false;
      btnSuggestTitle.textContent = label;
    }
  });

  /* «Предложить подпись к ответу» (А5): «$48\text{ см}$» → «$\text{Периметр}
     = 48\text{ см}$», и ученик видит над полем «Периметр =». Сначала
     правило по условию (lib.answerLabelPlan — то же, что у
     scripts/suggest-answer-labels.mjs), где оно не справилось — Gemini.
     Ответ модели подставляется, только если прошёл ту же проверку:
     значения те же, прежний ответ засчитывается, робот доволен. */
  const LABEL_SKIP_TEXT = {
    естьПодпись: 'У поля ответа уже есть подпись — или её даёт выражение в условии, или ответ пишется целиком (неравенство, набор точек).',
    несверяемые: 'Ответ не сверяется автоматически — подписи у него не будет. Впишите варианты для проверки.',
    сложныйОтвет: 'Ответ — утверждение или с пояснением в скобках: подпись к нему не нужна.'
  };
  const LABEL_TO_MODEL = new Set(['неНашлиИмя', 'подписьНеПрижилась', 'несколькоПолей']);
  const btnSuggestLabel = document.querySelector('#btn-suggest-label');
  btnSuggestLabel?.addEventListener('click', async () => {
    const labelLib = window.MathTasksLib;
    const task = {
      condition_latex: conditionInput?.value.trim() || '',
      condition_latex_lv: conditionInputLv?.value.trim() || '',
      answer_latex: answerInput?.value.trim() || '',
      answer_latex_lv: answerInputLv?.value.trim() || '',
      answer_check: answerCheckInput?.value.trim() || '',
      answer_check_lv: answerCheckInputLv?.value.trim() || ''
    };
    if (!task.answer_latex) {
      ensureLangVisible('ru');
      answerInput?.focus();
      taskSuccess.textContent = 'Сначала впишите ответ — подпись ставится к нему.';
      return;
    }
    const hasLv = Boolean(task.answer_latex_lv);
    const sides = [['ru', answerInput, task.answer_latex, task.answer_check, task.condition_latex]];
    if (hasLv) sides.push(['lv', answerInputLv, task.answer_latex_lv, task.answer_check_lv || task.answer_check, task.condition_latex_lv]);
    const plans = sides.map(([lang]) => labelLib.answerLabelPlan(task, lang));

    const label = btnSuggestLabel.textContent;
    const done = [];
    try {
      // Правило справилось — подставляем сразу.
      plans.forEach((plan, i) => {
        if (plan.next) { sides[i][1].value = plan.next; done.push(sides[i][0].toUpperCase()); }
      });
      const needModel = plans.some(plan => LABEL_TO_MODEL.has(plan.skip));
      if (needModel) {
        btnSuggestLabel.disabled = true;
        btnSuggestLabel.textContent = '✨ Gemini подбирает подпись…';
        const suggestion = labelLib.parseAnswerLabelSuggestion(await askGeminiJson(labelLib.buildAnswerLabelPrompt(task), {
          accept: parsed => Boolean(labelLib.parseAnswerLabelSuggestion(parsed))
        }));
        plans.forEach((plan, i) => {
          if (!LABEL_TO_MODEL.has(plan.skip)) return;
          const [lang, input, answer, variants, condition] = sides[i];
          const next = lang === 'lv' ? suggestion?.answer_lv : suggestion?.answer;
          if (next && labelLib.answerLabelOk(answer, next, variants, condition)) {
            input.value = next;
            done.push(lang.toUpperCase());
          }
        });
      }
      if (done.length) {
        taskSuccess.textContent = `Подпись к ответу поставлена (${done.join(' и ')}) — проверьте, что имя величины верное.`;
      } else if (needModel) {
        taskSuccess.textContent = 'Модель не подобрала подпись, которая прошла бы проверку. Впишите вручную: $\\text{Имя} = значение$.';
      } else {
        taskSuccess.textContent = LABEL_SKIP_TEXT[plans[0].skip] || 'Подпись не нужна.';
      }
    } catch (error) {
      taskSuccess.textContent = `${done.length ? `Подпись поставлена (${done.join(' и ')}), но для остального не удалось спросить Gemini` : 'Не удалось спросить Gemini'}: ${String(error.message).replace(/\.+$/, '')}. Впишите подпись вручную: $\\text{Имя} = значение$.`;
    } finally {
      btnSuggestLabel.disabled = false;
      btnSuggestLabel.textContent = label;
      updatePreviews();
      updateReadyBar();
    }
  });

  /* Одна процедура на оба направления: раньше перевод был только RU → LV,
     и заполнить русские поля по латышским было нечем. */
  async function runTranslation(button, direction) {
    const toLv = direction === 'ru2lv';
    const fields = (toLv
      ? [[taskForm.elements.title, taskForm.elements.title_lv],
         [conditionInput, conditionInputLv],
         [solutionInput, solutionInputLv],
         [answerInput, answerInputLv],
         [hintInput, hintInputLv]]
      : [[taskForm.elements.title_lv, taskForm.elements.title],
         [conditionInputLv, conditionInput],
         [solutionInputLv, solutionInput],
         [answerInputLv, answerInput],
         [hintInputLv, hintInput]]
    ).filter(([src, dst]) => src || dst);

    const conditionField = toLv ? conditionInput : conditionInputLv;
    const titleField = toLv ? taskForm.elements.title : taskForm.elements.title_lv;
    if (!conditionField?.value.trim() && !titleField?.value.trim()) {
      taskSuccess.textContent = toLv
        ? 'Сначала заполните условие на русском.'
        : 'Сначала заполните условие на латышском.';
      return;
    }

    const label = button.innerHTML;
    button.disabled = true;

    try {
      if (window.MathTasks.aiGenerator?.geminiRequest) {
        button.innerHTML = '<span class="ai-icon">✨</span> Gemini AI переводит…';
        try {
          const sourceTexts = fields.map(([from]) => from?.value?.trim() || '');
          const results = await translateWithGemini(sourceTexts, direction);
          fields.forEach(([, to], i) => { if (to && results[i]) to.value = results[i]; });
          updatePreviews();
          taskSuccess.textContent = toLv
            ? '✨ Качественный перевод через Google Gemini AI готов — проверьте вкладку LV.'
            : '✨ Качественный перевод через Google Gemini AI готов — проверьте вкладку RU.';
          setTimeout(() => { if (taskSuccess.textContent.startsWith('✨')) taskSuccess.textContent = ''; }, 6000);
          return;
        } catch (geminiErr) {
          console.warn('Gemini translation failed, falling back to MyMemory:', geminiErr);
        }
      }

      button.innerHTML = '<span class="ai-icon">⏳</span> Переводим…';
      const target = toLv ? 'lv' : 'ru';
      const results = await Promise.all(fields.map(([from]) => translateTextWithLatex(from?.value.trim() || '', target)));
      fields.forEach(([, to], i) => { if (to) to.value = results[i]; });
      updatePreviews();
      taskSuccess.textContent = toLv
        ? '✨ Перевод на латышский готов — проверьте вкладку LV.'
        : '✨ Перевод на русский готов — проверьте вкладку RU.';
      setTimeout(() => { if (taskSuccess.textContent.startsWith('✨')) taskSuccess.textContent = ''; }, 6000);
    } catch (err) {
      taskSuccess.textContent = 'Ошибка при переводе: ' + err.message;
    } finally {
      button.disabled = false;
      button.innerHTML = label;
    }
  }

  document.querySelector('#btn-ai-translate')
    ?.addEventListener('click', event => runTranslation(event.currentTarget, 'ru2lv'));
  document.querySelector('#btn-ai-translate-back')
    ?.addEventListener('click', event => runTranslation(event.currentTarget, 'lv2ru'));

  /* ── Чертежи ──────────────────────────────────────────────────────
     Файл уходит в хранилище сразу при выборе, чтобы админ увидел его до
     сохранения. Поэтому у каждого поля два состояния: saved — то, что
     записано в задаче, current — то, что показано сейчас. Всё, что
     оказалось лишним, удаляем из бакета: иначе он зарастёт сиротами. */
  const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
  /* SVG нужен для чертежей: нейросеть выдаёт их разметкой, а не картинкой,
     и такой чертёж остаётся чётким при любом увеличении и весит килобайты.
     Скрипты внутри SVG при загрузке через тег img не выполняются, поэтому
     показывать такой файл безопасно — но только через img, не через iframe. */
  const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
  const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
  const storage = () => db.storage.from(window.MathTasks.IMAGE_BUCKET);
  const images = {
    condition: { saved: null, current: null },
    solution: { saved: null, current: null }
  };

  const removeFile = async path => {
    if (!path) return;
    const { error } = await storage().remove([path]);
    if (error) console.warn('Не удалось удалить файл из хранилища:', path, error.message);
  };

  /* Чертёж разметкой — из импорта или от генератора — ложится в хранилище
     тем же путём, что и загруженный файл. Перед загрузкой вычищаем и
     проверяем разбором: SVG с одной неэкранированной «&» в подписи браузер
     не покажет вовсе, и узнать об этом лучше при импорте, чем на сайте. */
  async function uploadSvgMarkup(kind, markup) {
    const clean = window.MathTasksLib.sanitizeSvg(markup);
    if (clean.error) return { error: clean.error };
    const doc = new DOMParser().parseFromString(clean.svg, 'image/svg+xml');
    if (doc.querySelector('parsererror') || doc.documentElement.nodeName.toLowerCase() !== 'svg') {
      return { error: 'в разметке ошибка, браузер её не покажет' };
    }
    const path = `${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.svg`;
    const blob = new Blob([clean.svg], { type: 'image/svg+xml' });
    const { error } = await storage().upload(path, blob, { contentType: 'image/svg+xml' });
    if (error) return { error: 'не удалось загрузить: ' + error.message };
    return { path };
  }

  function paintImage(kind) {
    const thumb = document.querySelector(`#${kind}-image-thumb`);
    const url = window.MathTasks.imageUrl(images[kind].current);
    thumb.hidden = !url;
    if (url) thumb.src = url;
    document.querySelector(`#${kind}-image-clear`).hidden = !url;
    if (typeof updateReadyBar === 'function') updateReadyBar();
  }

  /* ── Код чертежа: правка SVG прямо в форме ──────────────────────────
     Поле с живым предпросмотром — так же, как увидит посетитель (через
     img). При открытии задачи в поле подгружается текущий SVG. Изменённый
     код сохраняется новым файлом при сохранении задачи, а старый файл
     удаляется тем же путём, что и при замене загрузкой. Пустое поле
     чертёж не убирает — для этого есть кнопка «Убрать». */
  const SVG_CODE_HINT = 'Вставьте или измените SVG — предпросмотр обновится сразу.';
  const svgCode = {};
  for (const kind of ['condition', 'solution']) {
    const area = document.querySelector(`#${kind}-svg-code`);
    if (!area) continue;
    svgCode[kind] = {
      area,
      preview: document.querySelector(`#${kind}-svg-preview`),
      status: document.querySelector(`#${kind}-svg-status`),
      loaded: ''
    };
    area.addEventListener('input', () => paintSvgCode(kind));
  }

  function paintSvgCode(kind) {
    const box = svgCode[kind];
    if (!box) return;
    const code = box.area.value.trim();
    const say = text => { if (box.status) box.status.textContent = text; };
    if (!code) {
      box.preview.hidden = true;
      say(box.loaded ? 'Поле пустое — чертёж останется прежним. Убрать его — кнопка «Убрать».' : SVG_CODE_HINT);
      return;
    }
    const clean = window.MathTasksLib.sanitizeSvg(code);
    let problem = clean.error;
    if (!problem && new DOMParser().parseFromString(clean.svg, 'image/svg+xml').querySelector('parsererror')) {
      problem = 'в разметке ошибка — проверьте закрытые теги и кавычки';
    }
    if (problem) {
      box.preview.hidden = true;
      say('Не показать: ' + problem + '.');
      return;
    }
    box.preview.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(clean.svg);
    box.preview.hidden = false;
    say(code === box.loaded ? 'Текущий чертёж.' : 'Изменено — сохранится вместе с задачей.');
  }

  async function loadSvgCode(kind, path) {
    const box = svgCode[kind];
    if (!box) return;
    box.area.value = '';
    box.loaded = '';
    if (path && /\.svg$/i.test(path)) {
      try {
        const res = await fetch(window.MathTasks.imageUrl(path), { cache: 'no-store' });
        const text = res.ok ? (await res.text()).trim() : '';
        // Пока файл грузился, могли открыть другую задачу — чужой код не ставим.
        if (text && images[kind].current === path) {
          box.area.value = text;
          box.loaded = text;
        }
      } catch (err) {
        console.warn('Не удалось загрузить код чертежа:', err.message);
      }
    }
    paintSvgCode(kind);
  }

  /* Перед сохранением: изменённый код — новым файлом, как при загрузке. */
  async function applySvgCodeEdits() {
    for (const kind of ['condition', 'solution']) {
      const box = svgCode[kind];
      const code = box?.area.value.trim();
      if (!box || !code || code === box.loaded) continue;
      const uploaded = await uploadSvgMarkup(kind, code);
      if (!uploaded.path) return `Чертёж ${kind === 'condition' ? 'условия' : 'решения'} не сохранён: ${uploaded.error}.`;
      const previous = images[kind].current;
      images[kind].current = uploaded.path;
      if (previous && previous !== images[kind].saved) await removeFile(previous);
      box.loaded = code;
      paintImage(kind);
    }
    return null;
  }

  function setImages(task) {
    for (const kind of ['condition', 'solution']) {
      const path = task?.[`${kind}_image`] || null;
      images[kind] = { saved: path, current: path };
      document.querySelector(`#${kind}-image-input`).value = '';
      document.querySelector(`#${kind}-image-error`).textContent = '';
      paintImage(kind);
      loadSvgCode(kind, path);
    }
  }

  // Загрузка, не доведённая до сохранения, откатывается — файл в бакете не нужен.
  async function discardPendingImages() {
    for (const kind of ['condition', 'solution']) {
      const { saved, current } = images[kind];
      if (current && current !== saved) await removeFile(current);
      images[kind].current = saved;
    }
  }

  for (const kind of ['condition', 'solution']) {
    const input = document.querySelector(`#${kind}-image-input`);
    const errorElement = document.querySelector(`#${kind}-image-error`);

    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      errorElement.textContent = '';
      if (!file) return;
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        errorElement.textContent = 'Нужен файл png, jpg, webp или svg.';
        input.value = '';
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        errorElement.textContent = `Файл ${(file.size / 1024 / 1024).toFixed(1)} МБ — больше допустимых 2 МБ.`;
        input.value = '';
        return;
      }
      // Имя строим сами: кириллица и пробелы из исходного имени в путь не идут.
      const path = `${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${EXTENSIONS[file.type]}`;
      const { error } = await storage().upload(path, file, { contentType: file.type });
      if (error) {
        errorElement.textContent = 'Не удалось загрузить: ' + error.message;
        input.value = '';
        return;
      }
      const previous = images[kind].current;
      images[kind].current = path;
      if (previous && previous !== images[kind].saved) await removeFile(previous);
      paintImage(kind);
      loadSvgCode(kind, path);
    });

    document.querySelector(`#${kind}-image-clear`).addEventListener('click', async () => {
      const { saved, current } = images[kind];
      if (current && current !== saved) await removeFile(current);
      images[kind].current = null;
      input.value = '';
      errorElement.textContent = '';
      paintImage(kind);
      loadSvgCode(kind, null);
    });
  }

  /* ── Кросс-теги (VISC/Skola2030) ─────────────────────────────────── */
  let tagsReady = false;
  let allTags = [];

  async function detectTagsSupport() {
    if (!db) return;
    try {
      const { data, error } = await db.from('tags').select('id,slug,title,title_lv,description').order('position');
      if (!error && data && data.length > 0) {
        tagsReady = true;
        allTags = data;
      } else {
        tagsReady = false;
        allTags = window.MathTasksLib?.CROSS_TAGS || [];
      }
    } catch {
      tagsReady = false;
      allTags = window.MathTasksLib?.CROSS_TAGS || [];
    }
    renderTagSelector();
  }

  const TAG_CATEGORIES = {
    algebra: ['algebriskie-parveidojumi', 'vienadojumi', 'nevienadibas', 'dalas-procenti', 'dalamiba', 'pakapes-saknes', 'logaritmi'],
    geometry: ['planimetrija', 'stereometrija', 'merijumi', 'vektori', 'koordinatu-metode'],
    functions: ['funkcijas', 'grafiki', 'trigonometrija', 'matematiska-analize', 'virknes'],
    data: ['varbutiba', 'statistika', 'kombinatorika', 'teksta-uzdevumi', 'modelesana', 'pieradijumi']
  };

  function getTagCategory(slug) {
    for (const [cat, slugs] of Object.entries(TAG_CATEGORIES)) {
      if (slugs.includes(slug)) return cat;
    }
    return 'algebra';
  }

  let activeTagCategory = 'all';
  let tagSearchQuery = '';
  let tagFiltersInitialized = false;

  function renderTagSelector() {
    const container = document.querySelector('#task-tags-selector');
    if (!container) return;
    const list = allTags.length ? allTags : (window.MathTasksLib?.CROSS_TAGS || []);

    container.innerHTML = list.map(tag => {
      const cat = getTagCategory(tag.slug);
      return `
        <label class="tag-chip" data-slug="${escapeHtml(tag.slug)}" data-cat="${cat}" title="${escapeHtml(tag.description || tag.title)}">
          <input type="checkbox" name="task_tag" value="${escapeHtml(tag.slug)}" data-tag-id="${tag.id || ''}" class="tag-chip-checkbox" />
          <span class="tag-chip-icon">+</span>
          <span class="tag-chip-title">${escapeHtml(tag.title)}</span>
        </label>
      `;
    }).join('');

    container.querySelectorAll('input[name="task_tag"]').forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = container.querySelectorAll('input[name="task_tag"]:checked');
        if (checked.length > 3) {
          cb.checked = false;
          alert('Можно выбрать не более 3 кросс-тегов для одной задачи.');
        }
        updateSelectedTagsCount();
      });
    });

    if (!tagFiltersInitialized) {
      setupTagFilters();
      tagFiltersInitialized = true;
    }
    applyTagFilters();
    updateSelectedTagsCount();
  }

  function setupTagFilters() {
    const searchInput = document.querySelector('#task-tags-search');
    const catContainer = document.querySelector('#task-tags-categories');

    searchInput?.addEventListener('input', () => {
      tagSearchQuery = (searchInput.value || '').toLowerCase().trim();
      applyTagFilters();
    });

    catContainer?.addEventListener('click', (e) => {
      const btn = e.target.closest('.tag-cat-btn');
      if (!btn) return;
      catContainer.querySelectorAll('.tag-cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeTagCategory = btn.dataset.cat || 'all';
      applyTagFilters();
    });
  }

  function applyTagFilters() {
    const chips = document.querySelectorAll('#task-tags-selector .tag-chip');
    chips.forEach(chip => {
      const slug = chip.dataset.slug || '';
      const cat = chip.dataset.cat || '';
      const text = chip.querySelector('.tag-chip-title')?.textContent?.toLowerCase() || '';
      const matchesCat = activeTagCategory === 'all' || cat === activeTagCategory;
      const matchesSearch = !tagSearchQuery || text.includes(tagSearchQuery) || slug.includes(tagSearchQuery);
      chip.hidden = !(matchesCat && matchesSearch);
    });
  }

  function updateSelectedTagsCount() {
    const countEl = document.querySelector('#task-tags-count');
    const checked = document.querySelectorAll('#task-tags-selector input[name="task_tag"]:checked');
    const totalSelected = checked.length;
    if (countEl) countEl.textContent = `(выбрано: ${totalSelected} / макс. 3)`;

    const allChips = document.querySelectorAll('#task-tags-selector .tag-chip');
    allChips.forEach(chip => {
      const cb = chip.querySelector('input[type="checkbox"]');
      const icon = chip.querySelector('.tag-chip-icon');
      if (cb?.checked) {
        chip.classList.add('active');
        chip.classList.remove('disabled');
        if (icon) icon.textContent = '✓';
      } else {
        chip.classList.remove('active');
        if (icon) icon.textContent = '+';
        if (totalSelected >= 3) {
          chip.classList.add('disabled');
        } else {
          chip.classList.remove('disabled');
        }
      }
    });

    // Панель выбранных тегов с кнопкой удаления
    const selectedBar = document.querySelector('#task-tags-selected-bar');
    const selectedList = document.querySelector('#tags-selected-list');
    if (selectedBar && selectedList) {
      if (totalSelected === 0) {
        selectedBar.hidden = true;
        selectedList.innerHTML = '';
      } else {
        selectedBar.hidden = false;
        selectedList.innerHTML = Array.from(checked).map(cb => {
          const chip = cb.closest('.tag-chip');
          const title = chip?.querySelector('.tag-chip-title')?.textContent || cb.value;
          return `
            <span class="tag-selected-badge" data-slug="${escapeHtml(cb.value)}">
              <span class="badge-text">${escapeHtml(title)}</span>
              <button type="button" class="badge-remove-btn" title="Удалить тег">&times;</button>
            </span>
          `;
        }).join('');

        selectedList.querySelectorAll('.badge-remove-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const badge = btn.closest('.tag-selected-badge');
            const slug = badge?.dataset.slug;
            if (slug) {
              const targetCb = document.querySelector(`#task-tags-selector input[value="${slug}"]`);
              if (targetCb) {
                targetCb.checked = false;
                updateSelectedTagsCount();
              }
            }
          });
        });
      }
    }
    if (typeof updateReadyBar === 'function') updateReadyBar();
  }

  function getSelectedTagSlugs() {
    const checked = document.querySelectorAll('#task-tags-selector input[name="task_tag"]:checked');
    return Array.from(checked).map(cb => cb.value);
  }

  function setSelectedTagSlugs(slugs = []) {
    const set = new Set(slugs);
    document.querySelectorAll('#task-tags-selector input[name="task_tag"]').forEach(cb => {
      cb.checked = set.has(cb.value);
    });
    updateSelectedTagsCount();
  }

  document.querySelector('#btn-suggest-tags')?.addEventListener('click', () => {
    const topic = topics.find(item => String(item.id) === topicSelect.value);
    const titleVal = taskForm.elements.title?.value || '';
    const condVal = conditionInput?.value || '';
    const text = `${topic ? topic.title + ' ' + (topic.description || '') : ''} ${titleVal} ${condVal}`;
    const suggested = window.MathTasksLib?.suggestTagsForTopic(text) || [];
    if (suggested.length) {
      setSelectedTagSlugs(suggested);
    }
  });

  const taskGradeSelect = document.querySelector('#task-grade');

  /* ── Место задачи: класс → тема → подтема ─────────────────────────
     Три обычных списка в цепочке над формой. Они — поля самой формы
     (атрибут form="task-form"), поэтому сохранение, «Клонировать» и
     генератор читают их как раньше. Класс сужает темы, тема — подтемы;
     без класса видны темы всех классов, сгруппированные по классам.
     В скобках — сколько задач уже лежит в этом месте. */
  const PLACE_GRADES = [
    { g: 1, label: '1. klase' }, { g: 2, label: '2. klase' }, { g: 3, label: '3. klase' },
    { g: 4, label: '4. klase' }, { g: 5, label: '5. klase' }, { g: 6, label: '6. klase' },
    { g: 7, label: '7. klase' }, { g: 8, label: '8. klase' }, { g: 9, label: '9. klase' },
    { g: 10, label: '10. klase (Vispārīgais)' }, { g: 11, label: '11. klase (Matemātika I)' },
    { g: 12, label: '12. klase (Matemātika II)' }
  ];
  const PLACE_STAGES = [
    { label: 'Pamatskola (1.–9. klase)', grades: PLACE_GRADES.slice(0, 9) },
    { label: 'Vidusskola (10.–12. klase)', grades: PLACE_GRADES.slice(9) }
  ];
  const naturalCompare = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  const positionOf = item => (item.position == null ? 9999 : Number(item.position));
  const titleCompare = (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ru');

  function cleanTopicTitle(title) {
    return String(title || '').replace(/^(\d+(?:\.\d+)*)\.?\s+/, '').trim();
  }

  /* Номер темы по Skola2030 («7.3»): из названия, иначе из кода первой
     подтемы («7.3.2» → «7.3»), иначе класс и позиция темы. */
  function getTopicCode(topic) {
    if (!topic) return '';
    const own = String(topic.title || '').trim().match(/^(\d+(?:\.\d+)+)\.?\s+/);
    if (own) return own[1];
    const sub = subtopics.find(s => String(s.topic_id) === String(topic.id) && /^\d+\.\d+/.test(s.code || ''));
    if (sub) return sub.code.match(/^\d+\.\d+/)[0];
    const g = parseFormGrade(topic.grade);
    return g && positionOf(topic) < 9999 ? `${g}.${positionOf(topic)}` : '';
  }

  function topicCodeMap() {
    return new Map(topics.map(t => [t.id, getTopicCode(t)]));
  }

  // Класс → номер темы → позиция → название. Темы без номера — в конце класса.
  function sortTopics(list, codes) {
    return [...list].sort((a, b) =>
      gradeRank(a.grade) - gradeRank(b.grade)
      || (codes.get(a.id) ? 0 : 1) - (codes.get(b.id) ? 0 : 1)
      || naturalCompare(codes.get(a.id) || '', codes.get(b.id) || '')
      || positionOf(a) - positionOf(b)
      || titleCompare(a, b));
  }

  const topicOptionText = (topic, codes) => {
    const code = codes.get(topic.id);
    return `${code ? code + '. ' : ''}${cleanTopicTitle(topic.title)}`;
  };

  /* Сколько задач в каждом классе, теме и подтеме — одним проходом по
     указателю задач. Класс задачи — её собственный, иначе класс темы. */
  function countPlaces() {
    const topicGrade = new Map(topics.map(t => [String(t.id), parseFormGrade(t.grade)]));
    const counts = { grade: new Map(), topic: new Map(), sub: new Map() };
    const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
    for (const task of taskIndex) {
      if (isPaperTask(task)) continue;   // задания контрольных — в разделе «Работы»
      const g = parseFormGrade(task.grade) ?? topicGrade.get(String(task.topic_id)) ?? null;
      if (g !== null) bump(counts.grade, g);
      if (task.topic_id) bump(counts.topic, String(task.topic_id));
      if (task.subtopic_id) bump(counts.sub, String(task.subtopic_id));
    }
    return counts;
  }
  function getGradeTaskCount(grade, counts = countPlaces()) {
    return counts.grade.get(parseFormGrade(grade)) || 0;
  }
  function getTopicTaskCount(topicId, counts = countPlaces()) {
    return counts.topic.get(String(topicId)) || 0;
  }
  function getSubtopicTaskCount(subtopicId, counts = countPlaces()) {
    return counts.sub.get(String(subtopicId)) || 0;
  }

  function updateTaskGradeDropdown() {
    if (!taskGradeSelect) return;
    const keep = taskGradeSelect.value;
    const counts = countPlaces();
    taskGradeSelect.innerHTML = '<option value="">Без класса</option>' + PLACE_STAGES.map(stage =>
      `<optgroup label="${stage.label}">${stage.grades.map(({ g, label }) =>
        `<option value="${g}" data-label="${label}" data-count="${getGradeTaskCount(g, counts)}">${label} (${getGradeTaskCount(g, counts)})</option>`).join('')}</optgroup>`
    ).join('');
    taskGradeSelect.value = keep;
    if (taskGradeSelect.selectedIndex < 0) taskGradeSelect.value = '';
  }

  /* preferredTopicId — тема открытой задачи (undefined или '' — «без темы»).
     Без аргумента список просто пересобирается, выбор сохраняется, если
     тема есть в текущем классе. */
  function updateTaskTopicDropdown(preferredTopicId = null) {
    if (!topicSelect) return;
    const wanted = preferredTopicId !== null ? String(preferredTopicId ?? '') : topicSelect.value;
    // Тему задаёт задача, а класс в форме другой — подгоняем класс под тему.
    const wantedTopic = preferredTopicId !== null && wanted ? topics.find(t => String(t.id) === wanted) : null;
    if (wantedTopic?.grade != null && taskGradeSelect && parseFormGrade(taskGradeSelect.value) !== parseFormGrade(wantedTopic.grade)) {
      taskGradeSelect.value = toAdminGradeVal(wantedTopic.grade);
    }
    const grade = parseFormGrade(taskGradeSelect?.value);
    const pool = grade === null ? topics : topics.filter(t => parseFormGrade(t.grade) === grade);
    const codes = topicCodeMap();
    const counts = countPlaces();
    // data-* — для оформленного окна выбора: номер, название и число задач по отдельности.
    const option = t => {
      const n = getTopicTaskCount(t.id, counts);
      return `<option value="${t.id}" data-code="${escapeHtml(codes.get(t.id) || '')}" data-label="${escapeHtml(cleanTopicTitle(t.title))}" data-count="${n}">${escapeHtml(topicOptionText(t, codes))} (${n})</option>`;
    };
    const sorted = sortTopics(pool, codes);
    let html = '<option value="">Без темы</option>';
    if (grade !== null) {
      html += sorted.map(option).join('');
    } else {
      const groups = new Map();
      for (const t of sorted) {
        const g = parseFormGrade(t.grade);
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(t);
      }
      for (const [g, list] of groups) {
        const label = PLACE_GRADES.find(item => item.g === g)?.label || 'Без класса';
        html += `<optgroup label="${escapeHtml(label)}">${list.map(option).join('')}</optgroup>`;
      }
    }
    topicSelect.innerHTML = html;
    topicSelect.value = pool.some(t => String(t.id) === wanted) ? wanted : '';
  }

  /* В списке 135 тем, поэтому при выбранном классе показываем только его
     темы. Чужие классы не теряются: фильтр по классу всё равно отбирает
     задачи по классу задачи (с откатом на класс темы), так что чужая тема
     вместе с классом давала бы пустой список. */
  function updateFilterTopicDropdown() {
    if (!taskFilterTopic) return;
    const grade = parseFormGrade(taskFilterGrade?.value);
    const keep = taskFilterTopic.value;
    const codes = topicCodeMap();
    const option = t => `<option value="${t.id}">${escapeHtml(topicOptionText(t, codes))} (${gradeText(t.grade)})</option>`;
    const sorted = sortTopics(topics, codes);
    const split = window.MathTasksLib?.orderTopicsByGrade
      ? window.MathTasksLib.orderTopicsByGrade(sorted, grade, t => parseFormGrade(t.grade))
      : { current: [], rest: sorted };

    let html = '<option value="">Все темы</option>';
    if (!split.current.length) {
      html += sorted.map(option).join('');
    } else {
      const label = PLACE_GRADES.find(item => item.g === grade)?.label || gradeText(grade);
      html += `<optgroup label="${escapeHtml(label)}">${split.current.map(option).join('')}</optgroup>`;
    }
    taskFilterTopic.innerHTML = html;
    /* Тема чужого класса сбрасывается: иначе после смены класса список
       задач молча оказался бы пустым. */
    const keepable = split.current.length
      ? split.current.some(t => String(t.id) === keep)
      : topics.some(t => String(t.id) === keep);
    taskFilterTopic.value = keepable ? keep : '';
  }

  /* Подтем на сайте под пятьсот, одним списком их не выбрать, поэтому
     фильтр появляется только при выбранной теме и показывает её подтемы.
     «Без подтемы» — чтобы находить задачи, которые ещё не разложены. */
  function updateFilterSubtopicDropdown() {
    if (!taskFilterSubtopic || !taskFilterSubtopicField) return;
    const topicId = taskFilterTopic?.value || '';
    const keep = taskFilterSubtopic.value;
    const mine = topicId ? subtopics.filter(s => String(s.topic_id) === topicId) : [];
    mine.sort((a, b) =>
      (a.code ? 0 : 1) - (b.code ? 0 : 1)
      || naturalCompare(a.code || '', b.code || '')
      || positionOf(a) - positionOf(b)
      || titleCompare(a, b));
    taskFilterSubtopicField.hidden = !mine.length;
    if (!mine.length) {
      taskFilterSubtopic.innerHTML = '<option value="">Все подтемы</option>';
      taskFilterSubtopic.value = '';
      return;
    }
    const counts = countPlaces();
    taskFilterSubtopic.innerHTML = '<option value="">Все подтемы</option>'
      + mine.map(s => `<option value="${s.id}">${escapeHtml(`${s.code ? s.code + ' ' : ''}${s.title}`)} (${getSubtopicTaskCount(s.id, counts)})</option>`).join('')
      + '<option value="none">Без подтемы</option>';
    const keepable = keep === 'none' || mine.some(s => String(s.id) === keep);
    taskFilterSubtopic.value = keepable ? keep : '';
  }

  /* Подтемы принадлежат теме, поэтому список пересобирается при каждой
     смене темы. Пустой список — не ошибка: у темы может не быть подтем. */
  function updateSubtopicDropdown(preferredSubtopicId = null) {
    if (!subtopicSelect) return;
    const topicId = topicSelect?.value || '';
    const wanted = preferredSubtopicId !== null ? String(preferredSubtopicId ?? '') : subtopicSelect.value;
    const mine = topicId ? subtopics.filter(s => String(s.topic_id) === topicId) : [];
    mine.sort((a, b) =>
      (a.code ? 0 : 1) - (b.code ? 0 : 1)
      || naturalCompare(a.code || '', b.code || '')
      || positionOf(a) - positionOf(b)
      || titleCompare(a, b));
    const counts = countPlaces();
    const empty = !topicId ? 'Сначала выберите тему' : 'Без подтемы';
    subtopicSelect.innerHTML = `<option value="">${empty}</option>` + mine.map(s =>
      `<option value="${s.id}" data-code="${escapeHtml(s.code || '')}" data-label="${escapeHtml(s.title)}" data-count="${getSubtopicTaskCount(s.id, counts)}">${escapeHtml(`${s.code ? s.code + ' ' : ''}${s.title}`)} (${getSubtopicTaskCount(s.id, counts)})</option>`
    ).join('');
    subtopicSelect.value = mine.some(s => String(s.id) === wanted) ? wanted : '';
    subtopicSelect.disabled = !mine.length;
  }

  taskGradeSelect?.addEventListener('change', () => {
    updateTaskTopicDropdown();
    updateSubtopicDropdown();
    updateEditorCrumbs();
  });

  topicSelect?.addEventListener('change', () => {
    const topic = topics.find(item => String(item.id) === topicSelect.value);
    // Тему выбрали из списка всех классов — класс берём у темы.
    if (topic?.grade != null && parseFormGrade(taskGradeSelect?.value) !== parseFormGrade(topic.grade)) {
      updateTaskTopicDropdown(topic.id);
    }
    updateSubtopicDropdown();
    if (getSelectedTagSlugs().length === 0 && topic) {
      const text = `${topic.title} ${topic.description || ''}`;
      const suggested = window.MathTasksLib?.suggestTagsForTopic(text) || [];
      if (suggested.length) setSelectedTagSlugs(suggested);
    }
    updateEditorCrumbs();
  });

  subtopicSelect?.addEventListener('change', () => updateEditorCrumbs());

  const admPlaceCount = byId('adm-place-count');

  function declTasks(n) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 14) return 'задач';
    if (mod10 === 1) return 'задача';
    if (mod10 >= 2 && mod10 <= 4) return 'задачи';
    return 'задач';
  }

  // «Только в русском: 6; только в латышском: 4,5» — для метки и вопроса перед сохранением.
  function numberMismatchText(diff) {
    return [
      diff.onlyRu.length ? `только в русском ${diff.onlyRu.join(', ')}` : '',
      diff.onlyLv.length ? `только в латышском ${diff.onlyLv.join(', ')}` : ''
    ].filter(Boolean).join('; ');
  }

  function declItems(n) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 14) return 'пунктов';
    if (mod10 === 1) return 'пункт';
    if (mod10 >= 2 && mod10 <= 4) return 'пункта';
    return 'пунктов';
  }

  // Справа в цепочке: сколько задач уже лежит в выбранном месте.
  function updateEditorCrumbs() {
    if (admPlaceCount) {
      const counts = countPlaces();
      const subId = subtopicSelect?.value;
      const topicId = topicSelect?.value;
      const grade = parseFormGrade(taskGradeSelect?.value);
      let text = '';
      if (subId) {
        const n = getSubtopicTaskCount(subId, counts);
        text = `в подтеме уже ${n} ${declTasks(n)}`;
      } else if (topicId) {
        const n = getTopicTaskCount(topicId, counts);
        text = `в теме уже ${n} ${declTasks(n)}`;
      } else if (grade !== null) {
        const n = getGradeTaskCount(grade, counts);
        text = `в классе уже ${n} ${declTasks(n)}`;
      } else if (taskIndex.length) {
        text = `всего ${taskIndex.length} ${declTasks(taskIndex.length)}`;
      }
      admPlaceCount.textContent = text;
    }
    updateReadyBar();
  }

  // После загрузки каталога или указателя задач — пересобрать списки и числа.
  function refreshPlaceLists() {
    updateTaskGradeDropdown();
    updateTaskTopicDropdown();
    updateSubtopicDropdown();
    updateEditorCrumbs();
    renderCat3();
  }

  // ── Полоса «чего не хватает» и действия сохранения ──────────
  const admEditorReadyBar = byId('adm-editor-ready-bar');
  const admReadyDot = byId('adm-ready-dot');
  const admReadyText = byId('adm-ready-text');
  const admMissingChips = byId('adm-missing-chips');
  const admBtnSaveDraft = byId('adm-btn-save-draft');
  const admBtnPublish = byId('adm-btn-publish');
  const admBtnCancelEdit = byId('adm-btn-cancel-edit');

  function checkFormulaSyntax(text) {
    if (!text) return { ok: true };
    const dollars = (text.match(/\$/g) || []).length;
    if (dollars % 2 !== 0) {
      return { ok: false, error: 'Непарный знак $ (формула не закрыта)' };
    }
    if (window.katex && dollars > 0) {
      const parts = text.split('$');
      for (let i = 1; i < parts.length; i += 2) {
        const expr = parts[i].trim();
        if (expr) {
          try {
            window.katex.renderToString(expr, { throwOnError: true });
          } catch (err) {
            const previewSnippet = expr.length > 20 ? expr.slice(0, 18) + '…' : expr;
            return { ok: false, error: `Ошибка в формуле $${previewSnippet}$: ${err.message}` };
          }
        }
      }
    }
    return { ok: true };
  }

  /* Условия всех задач базы — для метки «такое условие уже есть». Ключ тот
     же, что у поиска дублей при импорте (importDupKey). Грузим один раз, при
     первой проверке; сама редактируемая задача себе не повтор. */
  let dupIndex = null;
  let dupIndexLoading = false;

  function loadDupIndex() {
    const lib = window.MathTasksLib;
    if (dupIndexLoading || !db || !lib?.fetchAllRows || !lib.importDupKey) return;
    dupIndexLoading = true;
    lib.fetchAllRows(() => db.from('tasks').select('id,condition_latex').order('id'))
      .then(({ data, error }) => {
        if (error) return;
        const index = new Map();
        for (const row of data || []) {
          const key = lib.importDupKey(row.condition_latex);
          if (!key) continue;
          if (!index.has(key)) index.set(key, []);
          index.get(key).push(row.id);
        }
        dupIndex = index;
        updateReadyBar();
      })
      .catch(() => {})
      .finally(() => { dupIndexLoading = false; });
  }

  function duplicateTaskIds(condition) {
    const lib = window.MathTasksLib;
    if (!condition || !lib?.importDupKey) return [];
    if (!dupIndex) {
      loadDupIndex();
      return [];
    }
    return (dupIndex.get(lib.importDupKey(condition)) || []).filter(id => id !== editingTaskId);
  }

  function updateReadyBar() {
    // Полосу зовут при каждом изменении формы — заодно обновляем всё, что показывает её состояние.
    syncEditorWidgets();
    if (!admReadyText || !admReadyDot) return;
    const condRu = conditionInput?.value.trim() || '';
    const condLv = conditionInputLv?.value.trim() || '';
    const ansRu = answerInput?.value.trim() || '';
    const ansLv = answerInputLv?.value.trim() || '';
    const solRu = solutionInput?.value.trim() || '';
    const solLv = solutionInputLv?.value.trim() || '';
    const hintRu = hintInput?.value.trim() || '';
    const hintLv = hintInputLv?.value.trim() || '';

    const chips = [];

    // 0. Название: без него задача не сохраняется (А7).
    const titleRu = titleInput?.value.trim() || '';
    const titleLv = titleInputLv?.value.trim() || '';
    if (!titleRu) {
      chips.push({ level: 'bad', text: 'Нет названия', action: 'focus-title', title: 'Впишите короткое название или нажмите «Предложить название»' });
    } else if (window.MathTasksLib?.isGenericTaskTitle?.(titleRu)) {
      chips.push({ level: 'warn', text: 'Название-заглушка «Задача №N»', action: 'focus-title' });
    }
    if (condLv && titleRu && !titleLv) {
      chips.push({ level: 'info', text: 'Нет названия на LV', action: 'focus-title-lv' });
    }

    // 1. Условие (RU)
    if (!condRu) {
      chips.push({ level: 'bad', text: 'Нет условия (RU)', action: 'focus-cond-ru' });
    } else {
      const fCheck = checkFormulaSyntax(condRu);
      if (!fCheck.ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в условии RU', action: 'focus-cond-ru', title: fCheck.error });
      }
      const hasQuestion = /[?]|найдите|вычислите|определите|решите|докажите|упростите|постройте|сколько|какой|назовите/i.test(condRu);
      if (!hasQuestion && condRu.length < 50) {
        chips.push({ level: 'info', text: 'Нет вопроса в условии', action: 'focus-cond-ru', title: 'Рекомендуется добавить чёткий вопрос или требование к задаче' });
      }
    }

    // 2. Перевод условия на латышский (LV)
    if (!condLv) {
      chips.push({ level: 'warn', text: 'Нет перевода на LV', action: 'switch-lv', title: 'Нажмите, чтобы переключить вкладку на латышский язык' });
    } else {
      const fCheckLv = checkFormulaSyntax(condLv);
      if (!fCheckLv.ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в условии LV', action: 'focus-cond-lv', title: fCheckLv.error });
      }
    }

    // 3. Краткий ответ (RU / LV)
    if (!ansRu && !ansLv) {
      chips.push({ level: 'warn', text: 'Нет краткого ответа', action: 'focus-ans', title: 'Краткий ответ нужен для мгновенной самопроверки ученика' });
    } else {
      if (ansRu && !checkFormulaSyntax(ansRu).ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в ответе RU', action: 'focus-ans' });
      }
      if (ansLv && !checkFormulaSyntax(ansLv).ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в ответе LV', action: 'focus-ans-lv' });
      }
      if (condLv && ansRu && !ansLv) {
        chips.push({ level: 'info', text: 'Нет ответа на LV', action: 'focus-ans-lv', title: 'Atbilde на латышском языке' });
      }
    }

    // 4. Пошаговое решение / разбор (RU / LV)
    if (!solRu && !solLv) {
      chips.push({ level: 'warn', text: 'Нет пошагового решения', action: 'focus-sol', title: 'Разбор решения помогает ученику разобраться в ошибках' });
    } else {
      if (solRu && !checkFormulaSyntax(solRu).ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в решении RU', action: 'focus-sol' });
      }
      if (solLv && !checkFormulaSyntax(solLv).ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в решении LV', action: 'focus-sol-lv' });
      }
      if (condLv && solRu && !solLv) {
        chips.push({ level: 'info', text: 'Нет решения на LV', action: 'focus-sol-lv', title: 'Atrisinājums на латышском языке' });
      }
    }

    // 5. Подсказка для ученика (RU / LV). У задачи с полем ответа подсказка
    //    открывается после первой ошибки — без неё ученику нечего открыть до второй.
    const lib = window.MathTasksLib || {};
    const checkRu = answerCheckInput?.value.trim() || '';
    const checkLv = answerCheckInputLv?.value.trim() || '';
    // Под полем — что именно будет принято: лишний вариант («12» при ответе 120) виден сразу.
    const paintVariants = (el, raw, empty) => {
      if (!el) return;
      const list = lib.answerCheckVariants ? lib.answerCheckVariants(raw) : [];
      el.textContent = list.length ? `Будут приняты: ${list.join('  ·  ')}` : empty;
    };
    paintVariants(byId('answer-check-preview'), checkRu, 'Вариантов нет — сверка по самому ответу');
    paintVariants(byId('answer-check-preview-lv'), checkLv, checkRu ? 'Пусто — берутся русские варианты' : 'Вариантов нет — сверка по самому ответу');
    // Проверяема задача, у которой ответ сверяемый или есть варианты для проверки.
    const canCheck = (answer, variants) => (lib.isTaskAutoCheckable ? lib.isTaskAutoCheckable(answer, variants) : true);
    const answerForField = ansRu || ansLv;
    const hasAnswerField = Boolean(answerForField) && canCheck(answerForField, checkRu || checkLv);
    if (!hintRu && !hintLv) {
      chips.push(hasAnswerField
        ? { level: 'warn', text: 'Нет подсказки', action: 'focus-hint', title: 'Подсказка открывается после первой неверной попытки — без неё ученику нечего открыть до второй' }
        : { level: 'info', text: 'Нет подсказки', action: 'focus-hint', title: 'Подсказка даёт направление мысли без готового ответа' });
    } else {
      if (hintRu && !checkFormulaSyntax(hintRu).ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в подсказке RU', action: 'focus-hint' });
      }
      if (hintLv && !checkFormulaSyntax(hintLv).ok) {
        chips.push({ level: 'bad', text: 'Ошибка $ в подсказке LV', action: 'focus-hint-lv' });
      }
      if (condLv && hintRu && !hintLv) {
        chips.push({ level: 'info', text: 'Нет подсказки на LV', action: 'focus-hint-lv', title: 'Norāde на латышском языке' });
      }
    }

    // 5а. Поля между собой: то, что не видно, пока смотришь на каждое поле отдельно.
    if (lib.isTaskAutoCheckable) {
      const notCheckable = [[ansRu, checkRu, 'focus-check', ''], [ansLv, checkLv || checkRu, 'focus-check-lv', ' (LV)']]
        .find(([answer, variants]) => answer && !canCheck(answer, variants));
      if (notCheckable) {
        chips.push({ level: 'warn', text: `Ответ не проверяется автоматически${notCheckable[3]}`, action: notCheckable[2],
          title: 'Вместо поля ответа у ученика будет самопроверка. Чтобы ответ проверялся, запишите его без слов («120», а не «120 книг») или впишите варианты для проверки' });
      }
      // Варианты со словами по-русски латышскому ученику не подойдут («да» ≠ «jā»).
      if (condLv && checkRu && !checkLv && /[а-яё]{2,}/i.test(checkRu)) {
        chips.push({ level: 'info', text: 'Нет вариантов на LV', action: 'focus-check-lv', title: 'В русских вариантах есть слова — для латышской версии нужны свои («jā» вместо «да»)' });
      }
    }
    if (lib.answersDisagree && lib.answersDisagree(ansRu, ansLv)) {
      chips.push({ level: 'bad', text: 'Ответы RU и LV расходятся', action: 'focus-ans-lv', title: 'В русском и латышском ответе разные числа' });
    }
    if (lib.missingAnswerNumbers) {
      for (const [answer, solution, action, suffix] of [[ansRu, solRu, 'focus-sol', 'RU'], [ansLv || ansRu, solLv, 'focus-sol-lv', 'LV']]) {
        const missing = lib.missingAnswerNumbers(answer, solution);
        if (missing.length) {
          chips.push({ level: 'warn', text: `Ответа нет в решении ${suffix}`, action,
            title: `В решении не встречается: ${missing.join('; ')}. Проверьте, что решение приходит к ответу` });
        }
      }
    }
    if (lib.hintRevealsAnswer) {
      const reveals = [[ansRu, hintRu, 'focus-hint', ''], [ansLv || ansRu, hintLv, 'focus-hint-lv', ' (LV)']]
        .find(([answer, hint]) => answer && hint && lib.hintRevealsAnswer(answer, hint));
      if (reveals) {
        chips.push({ level: 'warn', text: `Подсказка выдаёт ответ${reveals[3]}`, action: reveals[2],
          title: 'В подсказке уже записан результат («= …»). Подсказка даёт направление, а ответ открывается позже' });
      }
    }
    const latvianInRu = [[condRu, 'focus-cond-ru'], [ansRu, 'focus-ans'], [solRu, 'focus-sol'], [hintRu, 'focus-hint'], [checkRu, 'focus-check']]
      .find(([text]) => /[āčēģīķļņšūž]/i.test(text));
    if (latvianInRu) {
      chips.push({ level: 'warn', text: 'Латышские буквы в русском тексте', action: latvianInRu[1], title: 'Похоже, в русское поле попал латышский текст' });
    }
    const cyrillicInLv = [[condLv, 'focus-cond-lv'], [ansLv, 'focus-ans-lv'], [solLv, 'focus-sol-lv'], [hintLv, 'focus-hint-lv'], [checkLv, 'focus-check-lv']]
      .find(([text]) => /[а-яё]/i.test(text));
    if (cyrillicInLv) {
      chips.push({ level: 'warn', text: 'Кириллица в латышском тексте', action: cyrillicInLv[1],
        title: 'В латышской версии осталась кириллица — русский текст или единицы («см» вместо «cm»)' });
    }
    /* Числа в условии RU и LV: правку часто делают в одном языке, а во
       втором остаются старые данные (#778, #850, #625, #798). */
    const condDiff = lib.numberMismatch ? lib.numberMismatch(condRu, condLv) : null;
    if (condDiff) {
      chips.push({ level: 'bad', text: 'Числа в условии RU и LV разные', action: 'focus-cond-lv',
        title: numberMismatchText(condDiff) });
    }
    const dupIds = duplicateTaskIds(condRu);
    if (dupIds.length) {
      chips.push({ level: 'warn', text: `Такое условие уже есть (id ${dupIds.slice(0, 3).join(', ')})`, action: 'focus-cond-ru',
        title: 'В базе уже есть задача с тем же условием — возможно, это повтор' });
    }

    // 6. Класс, тема и подтема Skola2030
    const g = parseFormGrade(taskGradeSelect?.value);
    if (!g) {
      chips.push({ level: 'warn', text: 'Не указан класс', action: 'pick-grade', title: 'Выберите класс от 1 до 12' });
    }

    const curTopicId = Number(topicSelect?.value) || null;
    if (!curTopicId) {
      chips.push({ level: 'warn', text: 'Не привязана тема', action: 'pick-topic', title: 'Привяжите задачу к теме каталога' });
    } else {
      const curSubId = Number(subtopicSelect?.value) || null;
      const topicSubs = subtopics.filter(s => s.topic_id === curTopicId);
      if (topicSubs.length > 0 && !curSubId) {
        chips.push({ level: 'warn', text: 'Не выбрана подтема Skola2030', action: 'pick-subtopic', title: 'Выберите подтему/навык стандарта Skola2030' });
      }
    }

    // 7. Кросс-теги
    const tags = getSelectedTagSlugs();
    if (tags.length === 0) {
      chips.push({ level: 'warn', text: 'Нет кросс-тегов (0/3)', action: 'suggest-tags', title: 'Нажмите для автоматического подбора тегов по теме' });
    } else if (tags.length > 3) {
      chips.push({ level: 'warn', text: `Слишком много тегов (${tags.length}/3)`, action: 'scroll-tags' });
    }

    // 8. Чертёж / иллюстрация
    const allText = `${condRu} ${condLv} ${solRu}`;
    const mentionsDrawing = /черт[её]ж|рисун|график|треугольн|окружност|угол|трапеци|пирамид|конус|призм|прямоугольн|квадрат|координат|диаграмм|вектор|эскиз|zīmējum|grafik|trijstūr|leņķ|riņķ|trapec|koordināt|vektor/i.test(allText);
    const hasDrawing = Boolean(images?.condition?.current || images?.solution?.current || svgCode.condition?.area.value.trim() || svgCode.solution?.area.value.trim());
    if (mentionsDrawing && !hasDrawing) {
      chips.push({ level: 'warn', text: 'Вероятно, нужен чертёж', action: 'scroll-drawing', title: 'В тексте упоминается геометрия или график, но чертёж не прикреплён' });
    }

    // Статус в плашке
    const badChips = chips.filter(c => c.level === 'bad');
    const warnChips = chips.filter(c => c.level === 'warn');
    const infoChips = chips.filter(c => c.level === 'info');

    if (badChips.length > 0) {
      admReadyDot.className = 'adm-ready-dot bad';
      admReadyText.textContent = `Ошибки в карточке (${badChips.length}) — исправьте перед сохранением`;
    } else if (warnChips.length > 0) {
      admReadyDot.className = 'adm-ready-dot warn';
      admReadyText.textContent = `Черновик готов. До полной карточки не хватает: ${warnChips.length + infoChips.length} ${declItems(warnChips.length + infoChips.length)}`;
    } else if (infoChips.length > 0) {
      admReadyDot.className = 'adm-ready-dot ok';
      admReadyText.textContent = `Готово к публикации. Рекомендаций: ${infoChips.length}`;
    } else {
      admReadyDot.className = 'adm-ready-dot ok';
      admReadyText.textContent = 'Все параметры задачи заполнены — карточка идеальна!';
    }

    // Отрисовка интерактивных фишек
    if (admMissingChips) {
      if (chips.length > 0) {
        admMissingChips.innerHTML = `<span class="adm-missing-caption">Чего не хватает:</span>` +
          chips.map(c => `<button type="button" class="adm-missing-chip ${c.level}" data-missing-action="${c.action}" title="${escapeHtml(c.title || 'Нажмите, чтобы исправить')}"><span>${escapeHtml(c.text)}</span><span class="adm-missing-chip-arrow">→</span></button>`).join('');
      } else {
        admMissingChips.innerHTML = `<span class="adm-missing-all-ok">✅ Все параметры задачи заполнены — можно публиковать!</span>`;
      }
    }
  }

  /* ── «Как увидит посетитель»: карточка справа от формы, как в макете ──
     Условие с чертежом, подсказка, ответ и решение на выбранном языке,
     место задачи и кросс-теги. Сломанная формула подсвечивается красным:
     renderMath рисует её с throwOnError: false. Элементы ищем при каждом
     вызове — функцию зовут и до того, как дошла очередь до констант ниже. */
  /* Служебная карточка задачи: то, чего нет в форме, но что нужно, чтобы
     понять, с чем имеешь дело, — номер в базе, место, статус, даты. */
  function renderTaskInfo() {
    const grid = byId('adm-taskinfo-grid');
    if (!grid) return;
    const task = editingTaskId ? taskIndex.find(item => item.id === editingTaskId) : null;
    const answer = (answerInput?.value || '').trim();
    const variants = (byId('answer-check-input')?.value || '').trim();
    const lib = window.MathTasksLib;
    const fields = lib?.answerFields ? lib.answerFields(answer, variants) : [];
    const checkable = lib?.isTaskAutoCheckable ? lib.isTaskAutoCheckable(answer, variants) : false;
    const date = value => (value ? new Date(value).toLocaleDateString('ru-RU') : '—');
    const rows = [
      ['id в базе', task ? '#' + task.id : 'появится после сохранения'],
      ['Номер в теме', task && isPaperTask(task) ? 'нет: задание контрольной' : (task && !task.is_published ? 'нет: у черновика номера нет, он появится при публикации' : (Number(taskForm.elements.position?.value) > 0 ? taskForm.elements.position.value : 'в конец своей подтемы'))],
      ['Статус', task ? (task.is_published ? 'опубликована' : (isPaperTask(task) ? 'задание контрольной (в решебнике его нет): ' + ((paperOfTask.get(Number(task.id)) || []).map(p => p.title + (p.is_published ? '' : ' — снята')).join('; ') || 'работа') : 'черновик, на проверке')) : 'новая, ещё не сохранена'],
      ['Ввод ответа', !answer ? 'ответа нет' : (!checkable ? 'самопроверка: автоматом не сверить' : (fields.length ? fields.length + ' поля' : (lib?.answerLabelMarkup?.(answer) ? 'одно поле с подписью' : 'одно поле, ответ строкой')))],
      ['Латышская версия', (conditionInputLv?.value || '').trim() ? 'есть' : 'нет'],
      ['Чертёж', images.condition.current || images.solution.current ? 'есть' : 'нет'],
      ['Создана', date(task?.created_at)],
      ['Ссылка на сайте', task && task.is_published ? '/task/' + task.id : '—']
    ];
    grid.innerHTML = rows.map(([name, value]) =>
      `<div class="adm-taskinfo-row"><dt>${escapeHtml(name)}</dt><dd>${escapeHtml(String(value))}</dd></div>`).join('');
  }

  /* Поля ввода такими, какими их увидит ученик: автор сразу замечает, что
     ответ разбирается не так, как он думал, или что поля нет вовсе. */
  function renderAnswerPreview() {
    const box = byId('adm-answer-fields');
    const note = byId('adm-answer-note');
    if (!box) return;
    const answer = (answerInput?.value || '').trim();
    const variants = (byId('answer-check-input')?.value || '').trim();
    const lib = window.MathTasksLib;
    if (!answer) {
      box.innerHTML = '<span class="adm-answer-empty">Ответа пока нет — поля ввода у задачи не будет.</span>';
      if (note) note.textContent = '';
      return;
    }
    if (!lib?.isTaskAutoCheckable(answer, variants)) {
      box.innerHTML = '<span class="adm-answer-empty">Ответ не сверить автоматически: ученик решает сам и отмечает «сошлось / не сошлось».</span>';
      if (note) note.textContent = 'Чтобы включить проверку, впишите короткий ответ или добавьте записи в «Другие записи ответа».';
      return;
    }
    const fields = lib.answerFields(answer, variants);
    const single = [{ label: lib.answerLabelMarkup(answer), unit: lib.answerUnitOf ? lib.answerUnitOf(answer) : '' }];
    const shown = fields.length ? fields : single;
    box.innerHTML = shown.map(field =>
      `<span class="adm-answer-field"><span class="adm-answer-label math"></span><span class="adm-answer-box"></span><span class="adm-answer-unit">${escapeHtml(field.unit || '')}</span></span>`).join('');
    [...box.querySelectorAll('.adm-answer-label')].forEach((el, i) => renderMath(el, shown[i].label || ''));
    if (note) {
      note.textContent = shown.some(field => field.ordered)
        ? 'Значения без имён: ученику подсказано писать их от меньшего к большему.'
        : (shown.length > 1 ? 'Каждое значение проверяется отдельно.' : '');
    }
  }

  byId('adm-answer-try-btn')?.addEventListener('click', () => {
    const result = byId('adm-answer-try-result');
    const value = (byId('adm-answer-try-input')?.value || '').trim();
    const answer = (answerInput?.value || '').trim();
    const variants = (byId('answer-check-input')?.value || '').trim();
    if (!result) return;
    if (!value || !answer) { result.textContent = ''; return; }
    const ok = window.MathTasksLib.checkTaskAnswer(value, answer, variants);
    result.textContent = ok ? '✓ принимается' : '✗ не принимается';
    result.className = 'adm-answer-try-result ' + (ok ? 'ok' : 'bad');
  });

  function renderVisitorPreview() {
    const cond = byId('adm-preview-cond');
    if (!cond) return;
    /* У предпросмотра свой язык: в режиме «оба» карточка вдвое длиннее, и
       чаще нужно посмотреть одну версию, не переключая язык всей формы. */
    const lang = previewLang || currentEditorLang;
    const both = lang === 'both';
    const lv = lang === 'lv';
    // В режиме «RU + LV» основной текст русский, латышский — под ним.
    const value = (ruInput, lvInput) => ((lv ? lvInput : ruInput)?.value || '').trim();
    const put = (el, text, emptyText) => {
      if (!el) return;
      if (!text) {
        el.innerHTML = emptyText ? `<span class="adm-preview-empty">${emptyText}</span>` : '';
        return;
      }
      renderMath(el, text);
      /* Формулу с непарной скобкой KaTeX не находит вовсе и оставляет сырым
         текстом, без красного, — поэтому ошибку называем явно. */
      const check = checkFormulaSyntax(text);
      if (!check.ok) el.insertAdjacentHTML('beforeend', `<span class="adm-preview-bad">${escapeHtml(check.error)}</span>`);
    };
    const putLv = (el, lvInput) => {
      if (!el || !both) return;
      const box = document.createElement('div');
      box.className = 'adm-preview-lv';
      box.innerHTML = '<span class="adm-preview-lv-tag">LV</span><div class="adm-preview-lv-text"></div>';
      // Латышский блок ведёт себя как русский над ним: переводы строк у решения и условия, а у ответа нет.
      box.lastElementChild.classList.toggle('multiline', el.classList.contains('multiline'));
      el.append(box);
      put(box.lastElementChild, (lvInput?.value || '').trim(), 'Перевода пока нет');
    };
    document.querySelectorAll('[data-preview-lang]').forEach(btn => {
      const active = btn.dataset.previewLang === (previewLang || currentEditorLang);
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const grade = parseFormGrade(taskGradeSelect?.value);
    const topic = topics.find(t => String(t.id) === topicSelect?.value);
    const sub = subtopics.find(s => String(s.id) === subtopicSelect?.value);
    const path = [
      grade ? `${grade}. klase` : '',
      topic ? topicOptionText(topic, new Map([[topic.id, getTopicCode(topic)]])) : '',
      sub?.code || ''
    ].filter(Boolean).join(' · ');
    const pathEl = byId('adm-preview-path');
    if (pathEl) pathEl.textContent = path || 'Место не выбрано';

    put(cond, value(conditionInput, conditionInputLv), lv ? 'Латышского условия пока нет' : 'Условие пока пустое');
    putLv(cond, conditionInputLv);
    const solEl = byId('adm-preview-sol');
    put(solEl, value(solutionInput, solutionInputLv), 'Решения пока нет');
    putLv(solEl, solutionInputLv);
    const hint = value(hintInput, hintInputLv);
    const answer = value(answerInput, answerInputLv);
    const hintWrap = byId('adm-preview-hint-wrap');
    const answerWrap = byId('adm-preview-answer-wrap');
    if (hintWrap) hintWrap.hidden = both && !hint && !(hintInputLv?.value || '').trim();
    if (answerWrap) answerWrap.hidden = both && !answer && !(answerInputLv?.value || '').trim();
    const hintEl = byId('adm-preview-hint');
    const answerEl = byId('adm-preview-answer');
    put(hintEl, hint, 'Подсказки пока нет');
    putLv(hintEl, hintInputLv);
    put(answerEl, answer, 'Ответа пока нет');
    putLv(answerEl, answerInputLv);

    // Чертёж: сначала то, что сейчас в поле SVG-кода, иначе сохранённый файл.
    const figure = (img, kind) => {
      if (!img) return;
      const svgPreview = document.querySelector(`#${kind}-svg-preview`);
      const src = (svgPreview && !svgPreview.hidden && svgPreview.getAttribute('src')) || window.MathTasks.imageUrl(images[kind].current);
      img.hidden = !src;
      if (!src) img.removeAttribute('src');
      else if (img.getAttribute('src') !== src) img.src = src;
    };
    figure(byId('adm-preview-cond-img'), 'condition');
    figure(byId('adm-preview-sol-img'), 'solution');

    const tagsBox = byId('adm-preview-tags');
    if (tagsBox) {
      tagsBox.innerHTML = getSelectedTagSlugs().map(slug => {
        const tag = allTags.find(t => t.slug === slug);
        const name = (lv ? tag?.title_lv : tag?.title) || tag?.title || slug;
        return `<span class="adm-preview-tag">${escapeHtml(name)}</span>`;
      }).join('');
    }
  }
  // Правка SVG-кода перерисовывает его превью — после этого обновляем карточку.
  ['condition', 'solution'].forEach(kind => {
    document.querySelector(`#${kind}-svg-code`)?.addEventListener('input', () => setTimeout(renderVisitorPreview, 0));
  });

  // Всё, что показывает состояние формы: превью, кнопки «Места», сложность, номер по стандарту.
  function syncEditorWidgets() {
    renderVisitorPreview();
    paintCrumbButtons();
    paintDifficulty();
    fillSubtopicCode();
  }

  /* ── «Место»: оформленные списки вместо системных ─────────────────
     Кнопка в цепочке открывает окно: номер темы или подтемы отдельно,
     название целиком, справа — сколько задач уже лежит; классы и темы
     сгруппированы, есть поиск по номеру и названию. Значения по-прежнему
     в скрытых <select> — это поля формы, и сохранение, клон и генератор
     работают с ними как раньше. Выбрали класс — сразу открываются темы,
     выбрали тему — подтемы. */
  const PLACE_KINDS = ['grade', 'topic', 'subtopic'];
  const placeSelect = kind => ({ grade: taskGradeSelect, topic: topicSelect, subtopic: subtopicSelect })[kind];
  const crumbButton = kind => document.querySelector(`[data-crumb="${kind}"]`);
  let popKind = null;

  function paintCrumbButtons() {
    for (const kind of PLACE_KINDS) {
      const btn = crumbButton(kind);
      const select = placeSelect(kind);
      if (!btn || !select) continue;
      const opt = select.options[select.selectedIndex];
      const code = opt?.dataset.code || '';
      const label = opt?.dataset.label || opt?.textContent.trim() || '';
      const val = btn.querySelector('.adm-crumb-val');
      if (val) val.innerHTML = `${code ? `<span class="adm-crumb-code">${escapeHtml(code)}</span>` : ''}${escapeHtml(label)}`;
      btn.title = opt ? opt.textContent.trim() : '';
      btn.disabled = select.disabled;
      btn.classList.toggle('is-empty', !select.value);
    }
  }

  function placeOptions(select) {
    const item = opt => ({ value: opt.value, code: opt.dataset.code || '', label: opt.dataset.label || opt.textContent.trim(), count: opt.dataset.count ?? '' });
    const items = [];
    for (const node of select.children) {
      if (node.tagName === 'OPTGROUP') {
        items.push({ group: node.label });
        for (const opt of node.children) items.push(item(opt));
      } else {
        items.push(item(node));
      }
    }
    return items;
  }

  function renderPlacePop() {
    const list = byId('adm-place-pop-list');
    const select = placeSelect(popKind);
    if (!list || !select) return;
    const query = (byId('adm-place-pop-search')?.value || '').trim().toLowerCase();
    let html = '';
    let group = null;
    for (const it of placeOptions(select)) {
      if (it.group !== undefined) {
        group = it.group;
        continue;
      }
      if (query && !`${it.code} ${it.label}`.toLowerCase().includes(query)) continue;
      // Заголовок группы — только если под ним есть что показать.
      if (group) {
        html += `<div class="adm-pop-group">${escapeHtml(group)}</div>`;
        group = null;
      }
      const on = it.value === select.value;
      html += `<button type="button" class="adm-pop-opt${on ? ' is-selected' : ''}" role="option" aria-selected="${on}" data-value="${escapeHtml(it.value)}">`
        + (it.code ? `<span class="adm-pop-code">${escapeHtml(it.code)}</span>` : '')
        + `<span class="adm-pop-label">${escapeHtml(it.label)}</span>`
        + (it.count !== '' ? `<span class="adm-pop-count">${escapeHtml(String(it.count))}</span>` : '')
        + '</button>';
    }
    list.innerHTML = html || '<p class="adm-pop-empty">Ничего не нашлось</p>';
  }

  function openPlacePop(kind) {
    const pop = byId('adm-place-pop');
    const bar = byId('adm-editor-place');
    const btn = crumbButton(kind);
    const select = placeSelect(kind);
    if (!pop || !bar || !btn || !select || select.disabled) return;
    popKind = kind;
    PLACE_KINDS.forEach(k => crumbButton(k)?.setAttribute('aria-expanded', String(k === kind)));
    const search = byId('adm-place-pop-search');
    if (search) {
      search.value = '';
      search.hidden = kind === 'grade';
      search.placeholder = kind === 'topic' ? 'Номер или название темы…' : 'Номер или название подтемы…';
    }
    pop.setAttribute('aria-label', { grade: 'Выбор класса', topic: 'Выбор темы', subtopic: 'Выбор подтемы' }[kind]);
    pop.hidden = false;
    renderPlacePop();
    // Под кнопкой, но в пределах строки «Место».
    const barBox = bar.getBoundingClientRect();
    const btnBox = btn.getBoundingClientRect();
    const width = Math.min(kind === 'grade' ? 300 : 480, barBox.width - 16);
    const left = Math.max(8, Math.min(btnBox.left - barBox.left, barBox.width - width - 8));
    pop.style.width = `${width}px`;
    pop.style.left = `${left}px`;
    pop.style.top = `${btnBox.bottom - barBox.top + 6}px`;
    const selected = pop.querySelector('.adm-pop-opt.is-selected');
    selected?.scrollIntoView({ block: 'nearest' });
    (search && !search.hidden ? search : (selected || pop.querySelector('.adm-pop-opt')))?.focus();
  }

  function closePlacePop({ focusButton = false } = {}) {
    if (!popKind) return;
    const btn = crumbButton(popKind);
    popKind = null;
    const pop = byId('adm-place-pop');
    if (pop) pop.hidden = true;
    PLACE_KINDS.forEach(k => crumbButton(k)?.setAttribute('aria-expanded', 'false'));
    if (focusButton) btn?.focus();
  }

  function choosePlace(value) {
    const kind = popKind;
    const select = placeSelect(kind);
    if (!select) return;
    closePlacePop();
    if (select.value !== value) {
      select.value = value;
      select.dispatchEvent(new Event('change'));
    }
    // Дальше по цепочке: класс → темы, тема → подтемы, если они у темы есть.
    if (kind === 'grade' && value) openPlacePop('topic');
    else if (kind === 'topic' && value && !subtopicSelect?.disabled) openPlacePop('subtopic');
    else crumbButton(kind)?.focus();
  }

  document.querySelectorAll('[data-crumb]').forEach(btn => btn.addEventListener('click', () => {
    if (popKind === btn.dataset.crumb) closePlacePop();
    else openPlacePop(btn.dataset.crumb);
  }));
  byId('adm-place-pop-list')?.addEventListener('click', event => {
    const opt = event.target.closest('.adm-pop-opt');
    if (opt) choosePlace(opt.dataset.value);
  });
  byId('adm-place-pop-search')?.addEventListener('input', renderPlacePop);
  byId('adm-place-pop')?.addEventListener('keydown', event => {
    const search = byId('adm-place-pop-search');
    const opts = [...(byId('adm-place-pop-list')?.querySelectorAll('.adm-pop-opt') || [])];
    const i = opts.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      closePlacePop({ focusButton: true });
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      opts[Math.min(i + 1, opts.length - 1)]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (i > 0) opts[i - 1].focus();
      else if (search && !search.hidden) search.focus();
    } else if (event.key === 'Enter' && event.target === search) {
      // Enter в поиске — первый найденный вариант.
      event.preventDefault();
      if (search.value.trim() && opts.length) choosePlace(opts[0].dataset.value);
    }
  });
  byId('adm-place-pop')?.addEventListener('focusout', event => {
    if (popKind && event.relatedTarget && !event.relatedTarget.closest('#adm-place-pop, [data-crumb]')) closePlacePop();
  });
  document.addEventListener('mousedown', event => {
    if (popKind && !event.target.closest('#adm-place-pop, [data-crumb]')) closePlacePop();
  });

  /* ── Сложность — три кнопки, как в макете; значение — в скрытом <select> ── */
  const difficultyButtons = [...document.querySelectorAll('[data-difficulty]')];
  function paintDifficulty() {
    const value = taskForm.elements.difficulty?.value;
    difficultyButtons.forEach(btn => {
      const on = btn.dataset.difficulty === value;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', String(on));
      btn.tabIndex = on ? 0 : -1;
    });
  }
  difficultyButtons.forEach(btn => btn.addEventListener('click', () => {
    if (taskForm.elements.difficulty) taskForm.elements.difficulty.value = btn.dataset.difficulty;
    paintDifficulty();
  }));
  byId('task-difficulty-group')?.addEventListener('keydown', event => {
    const i = difficultyButtons.indexOf(document.activeElement);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (i < 0 || !step) return;
    event.preventDefault();
    const next = difficultyButtons[(i + step + difficultyButtons.length) % difficultyButtons.length];
    next.click();
    next.focus();
  });

  /* ── «Номер по стандарту»: 6.1.5 — подтема вместе с её темой и классом,
     6.1 — тема. Выбор в цепочке сам заполняет поле. ── */
  function setCodeHint(text, tone = '') {
    const hint = byId('task-subtopic-code-hint');
    if (!hint) return;
    hint.textContent = text;
    hint.className = `adm-meta-hint${tone ? ` ${tone}` : ''}`;
  }
  function fillSubtopicCode() {
    const input = byId('task-subtopic-code');
    if (!input || document.activeElement === input) return;
    const sub = subtopics.find(s => String(s.id) === subtopicSelect?.value);
    input.value = sub?.code || '';
    setCodeHint('');
  }
  function applySubtopicCode(final = false) {
    const code = (byId('task-subtopic-code')?.value || '').trim().replace(/\.$/, '');
    if (!code) {
      setCodeHint('');
      return;
    }
    const sub = subtopics.find(s => String(s.code || '').trim() === code);
    const topic = sub ? topics.find(t => String(t.id) === String(sub.topic_id)) : topics.find(t => getTopicCode(t) === code);
    if (sub || topic) {
      if (topic?.grade != null && taskGradeSelect) taskGradeSelect.value = toAdminGradeVal(topic.grade);
      updateTaskGradeDropdown();
      updateTaskTopicDropdown(topic ? topic.id : '');
      updateSubtopicDropdown(sub ? sub.id : '');
      updateEditorCrumbs();
      setCodeHint(sub ? sub.title : `тема «${cleanTopicTitle(topic.title)}», подтема не выбрана`, 'ok');
    } else if (final || /^\d+\.\d+\.\d+$/.test(code)) {
      setCodeHint('Подтемы с таким номером нет', 'warn');
    } else {
      setCodeHint('');
    }
  }
  byId('task-subtopic-code')?.addEventListener('input', () => applySubtopicCode(false));
  byId('task-subtopic-code')?.addEventListener('change', () => applySubtopicCode(true));
  byId('task-subtopic-code')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') applySubtopicCode(true);
  });

  /* ── «Как увидит посетитель» выдвигается кнопкой в шапке редактора и
     помнит, открыта ли. По умолчанию закрыта — форма на всю ширину. ── */
  const PREVIEW_KEY = 'mt-admin-preview-open';
  const PREVIEW_LANG_KEY = 'mt-admin-preview-lang';
  document.querySelectorAll('[data-preview-lang]').forEach(btn => {
    btn.addEventListener('click', () => {
      previewLang = btn.dataset.previewLang;
      try { localStorage.setItem(PREVIEW_LANG_KEY, previewLang); } catch {}
      renderVisitorPreview();
    });
  });
  function setPreviewOpen(open, remember = true) {
    const body = document.querySelector('.adm-editor-body');
    if (!body) return;
    body.classList.toggle('preview-open', open);
    byId('adm-preview-col')?.setAttribute('aria-hidden', String(!open));
    const toggle = byId('adm-preview-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.classList.toggle('is-on', open);
    }
    // При загрузке страницы данных ещё нет — превью заполнит первое обновление формы.
    if (open && remember) renderVisitorPreview();
    if (remember) {
      try { localStorage.setItem(PREVIEW_KEY, open ? '1' : '0'); } catch {}
    }
  }
  byId('adm-preview-toggle')?.addEventListener('click', () => {
    setPreviewOpen(!document.querySelector('.adm-editor-body')?.classList.contains('preview-open'));
  });
  byId('adm-preview-close')?.addEventListener('click', () => {
    setPreviewOpen(false);
    byId('adm-preview-toggle')?.focus();
  });
  try {
    if (localStorage.getItem(PREVIEW_KEY) === '1') setPreviewOpen(true, false);
  } catch {}

  admMissingChips?.addEventListener('click', event => {
    const btn = event.target.closest('[data-missing-action]');
    if (!btn) return;
    const action = btn.dataset.missingAction;
    switch (action) {
      case 'focus-title':
        ensureLangVisible('ru');
        titleInput?.focus();
        titleInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-title-lv':
        ensureLangVisible('lv');
        titleInputLv?.focus();
        titleInputLv?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-cond-ru':
        ensureLangVisible('ru');
        conditionInput?.focus();
        conditionInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'switch-lv':
      case 'focus-cond-lv':
        ensureLangVisible('lv');
        conditionInputLv?.focus();
        conditionInputLv?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-ans':
        ensureLangVisible('ru');
        answerInput?.focus();
        answerInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-check':
        ensureLangVisible('ru');
        answerCheckInput?.focus();
        answerCheckInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-check-lv':
        ensureLangVisible('lv');
        answerCheckInputLv?.focus();
        answerCheckInputLv?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-ans-lv':
        ensureLangVisible('lv');
        answerInputLv?.focus();
        answerInputLv?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-sol':
        ensureLangVisible('ru');
        solutionInput?.focus();
        solutionInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-sol-lv':
        ensureLangVisible('lv');
        solutionInputLv?.focus();
        solutionInputLv?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-hint':
        ensureLangVisible('ru');
        hintInput?.focus();
        hintInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'focus-hint-lv':
        ensureLangVisible('lv');
        hintInputLv?.focus();
        hintInputLv?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'pick-grade':
      case 'pick-topic':
      case 'pick-subtopic':
        // «Место» прилипает под шапкой — окно выбора открывается прямо там.
        openPlacePop(action.replace('pick-', ''));
        break;
      case 'suggest-tags':
        document.querySelector('#btn-suggest-tags')?.click();
        document.querySelector('#task-tags-selector')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'scroll-tags':
        document.querySelector('#task-tags-selector')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        break;
      case 'scroll-drawing':
        const imgField = document.querySelector('.image-field');
        imgField?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        document.querySelector('#condition-image-input')?.focus();
        break;
    }
  });

  admBtnSaveDraft?.addEventListener('click', () => {
    if (taskForm.elements.is_published) taskForm.elements.is_published.checked = false;
    if (typeof taskForm.requestSubmit === 'function') taskForm.requestSubmit();
    else taskForm.dispatchEvent(new Event('submit', { cancelable: true }));
  });

  admBtnPublish?.addEventListener('click', () => {
    if (taskForm.elements.is_published) taskForm.elements.is_published.checked = true;
    if (typeof taskForm.requestSubmit === 'function') taskForm.requestSubmit();
    else taskForm.dispatchEvent(new Event('submit', { cancelable: true }));
  });

  admBtnCancelEdit?.addEventListener('click', () => cancelTaskEdit());

  /* В списках лежат укороченные строки, поэтому перед правкой добираем
     полную запись. Одна строка по идентификатору — это быстро. */
  async function fetchFullRow(table, id) {
    const { data, error } = await db.from(table).select('*').eq('id', id).limit(1);
    if (error || !data || !data[0]) return null;
    return data[0];
  }

  function setTaskMode(task) {
    if (task) ensureSectionExpanded('section-task-form');
    editingTaskId = task?.id ?? null;
    document.querySelector('#task-form-title').textContent = task
      ? (isPaperTask(task) ? `Редактировать задание контрольной #${task.id}` : `Редактировать задачу ${taskNo(task)}`)
      : 'Создание и редактирование задачи';
    document.querySelector('#task-submit').textContent = task ? 'Сохранить задачу' : 'Добавить задачу';
    document.querySelector('#task-cancel').hidden = !task;
    if (admBtnCancelEdit) admBtnCancelEdit.hidden = !task;
    if (admBtnPublish) admBtnPublish.textContent = task ? (task.is_published ? 'Сохранить (опубликовано)' : 'Опубликовать') : 'Опубликовать';
    if (admBtnSaveDraft) admBtnSaveDraft.textContent = task ? (task.is_published ? 'Снять с публикации (в черновик)' : 'Сохранить черновик') : 'Сохранить черновик';
    // Задание контрольной живёт только внутри работы: «Опубликовать» выложило бы его в решебник.
    const paperDraft = Boolean(task) && isPaperTask(task);
    if (admBtnPublish) admBtnPublish.hidden = paperDraft;
    if (paperDraft && admBtnSaveDraft) admBtnSaveDraft.textContent = 'Сохранить задание';
    if (taskForm.elements.title) taskForm.elements.title.value = task?.title || '';
    if (taskForm.elements.title_lv) taskForm.elements.title_lv.value = task?.title_lv || '';
    taskForm.elements.grade.value = toAdminGradeVal(task?.grade);
    updateTaskGradeDropdown();
    updateTaskTopicDropdown(task?.topic_id ?? '');
    updateSubtopicDropdown(task?.subtopic_id ?? '');
    taskForm.elements.difficulty.value = task?.difficulty || 'Средний';
    taskForm.elements.position.value = task?.position ?? 0;
    /* С чем задача открылась: номер из поля считается ручным, только если его
       поменяли, — иначе сохранение опечатки переставляло бы задачу. */
    taskForm.elements.position.dataset.loaded = String(task?.position ?? 0);
    taskForm.elements.position.dataset.loadedTopic = String(task?.topic_id ?? '');
    taskForm.elements.position.dataset.loadedSubtopic = String(task?.subtopic_id ?? '');
    taskForm.elements.position.dataset.loadedPublished = task ? String(task.is_published !== false) : '';
    conditionInput.value = task?.condition_latex || '';
    if (conditionInputLv) conditionInputLv.value = task?.condition_latex_lv || '';
    answerInput.value = task?.answer_latex || '';
    if (answerInputLv) answerInputLv.value = task?.answer_latex_lv || '';
    if (answerCheckInput) answerCheckInput.value = task?.answer_check || '';
    if (answerCheckInputLv) answerCheckInputLv.value = task?.answer_check_lv || '';
    if (hintInput) hintInput.value = task?.hint_latex || '';
    if (hintInputLv) hintInputLv.value = task?.hint_latex_lv || '';
    solutionInput.value = task?.solution_latex || '';
    if (solutionInputLv) solutionInputLv.value = task?.solution_latex_lv || '';
    taskForm.elements.is_published.checked = task ? task.is_published : true;
    setImages(task);
    updatePreviews();
    updateEditorCrumbs();
    setEditorLanguage(currentEditorLang === 'both' ? 'both' : 'ru');
    if (task && tagsReady) {
      db.from('task_tags').select('tags(slug)').eq('task_id', task.id)
        .then(({ data: tagLinks }) => {
          const slugs = (tagLinks || []).map(l => l.tags?.slug).filter(Boolean);
          setSelectedTagSlugs(slugs);
          updateReadyBar();
        })
        .catch(() => {
          setSelectedTagSlugs([]);
          updateReadyBar();
        });
    } else {
      setSelectedTagSlugs([]);
      updateReadyBar();
    }
    if (task) taskForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* Порядок задаётся внутри темы: соседи по списку — только задачи той же темы,
     иначе стрелка перекинула бы задачу через границу раздела. */
  /* Задания контрольных — черновики из exam_paper_items — не задачи
     решебника: в списке «Задачи» их нет (кроме отбора «Задания контрольных»
     и поиска по #id), номер в теме у них не показывается, нумерация темы их
     пропускает (их позиции не трогаем). Задача каталога, взятая в работу,
     остаётся обычной задачей, даже снятая с публикации: у неё есть подтема,
     у заданий работ подтемы нет. Пока список работ не загрузился,
     перенумерация темы в админке не запускается (paperTaskIdsReady). */
  const paperTaskIds = new Set();
  let paperTaskIdsReady = false;
  const isPaperTask = task => Boolean(task) && task.is_published === false && !task.subtopic_id && paperTaskIds.has(Number(task.id));
  // Задание → его работы (id, название, на сайте ли): подпись «в контрольной: …» в каталоге и редакторе.
  const paperOfTask = new Map();
  async function loadPaperTaskIds() {
    const { data, error } = await window.MathTasksLib.fetchAllRows(() => db.from('exam_paper_items').select('task_id,paper_id').order('id'));
    // Не загрузился — старому набору не верим: нумерация темы откажется работать, пока список не прочитается.
    if (error) { paperTaskIdsReady = false; return; }
    paperTaskIds.clear();
    (data || []).forEach(item => paperTaskIds.add(Number(item.task_id)));
    paperTaskIdsReady = true;
    const { data: papers } = await db.from('exam_papers').select('id,title,is_published').order('id');
    const byId = new Map((papers || []).map(p => [Number(p.id), p]));
    paperOfTask.clear();
    (data || []).forEach(item => {
      const p = byId.get(Number(item.paper_id));
      if (p) paperOfTask.set(Number(item.task_id), [...(paperOfTask.get(Number(item.task_id)) || []), p]);
    });
  }
  /** «в контрольной: Kontroldarbs: … (A variants)» — ссылкой на раздел работ. */
  const paperRefHtml = taskId => {
    const list = paperOfTask.get(Number(taskId)) || [];
    if (!list.length) return '';
    return `<a class="adm-paper-ref" href="#papers" title="Открыть раздел «Работы»">в контрольной: ${list.map(p => escapeHtml(p.title) + (p.is_published ? '' : ' (снята)')).join('; ')}</a>`;
  };

  const siblingsOf = topicId => taskIndex.filter(task => (task.topic_id ?? null) === (topicId ?? null) && !isPaperTask(task));

  /* Номер в теме — только у опубликованных задач, подряд 1..N; у черновика 0.
     Номер руками набирают только для вставки в середину: 0 — опубликованная
     задача встанет в конец своей подтемы (lib.planTaskNumbers). */
  function nextPosition(topicId, rawValue) {
    const typed = Number(rawValue) || 0;
    return typed > 0 ? Math.floor(typed) : 0;
  }
  const publishedSiblingsOf = topicId => siblingsOf(topicId)
    .filter(task => task.is_published !== false)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
  const taskNo = task => (task && task.is_published !== false && Number(task.position) > 0 ? `№${task.position}` : `#${task?.id ?? ''}`);

  function difficultyBadge(diff) {
    if (!diff) return '';
    const d = String(diff).trim().toLowerCase();
    let cls = 'medium';
    if (d.includes('лёгк') || d.includes('легк') || d.includes('баз') || d.includes('easy')) {
      cls = 'easy';
    } else if (d.includes('сложн') || d.includes('hard') || d.includes('проф') || d.includes('augst')) {
      cls = 'hard';
    }
    return `<span class="task-diff ${cls}"><span class="diff-dot">●</span>${escapeHtml(diff)}</span>`;
  }

  /* Выбранная сортировка переживает перезагрузку: админ обычно работает
     в одном режиме подряд, и сбрасывать его на каждый F5 — мучение. */
  const SORT_KEY = 'math-tasks:admin-sort';
  const loadSort = () => { try { return JSON.parse(localStorage.getItem(SORT_KEY)) || {}; } catch { return {}; } };
  const saveSort = () => {
    try {
      localStorage.setItem(SORT_KEY, JSON.stringify({
        tasks: taskFilterSort?.value || 'recent',
        topics: topicFilterSort?.value || 'grade'
      }));
    } catch {}
  };

  // Класс может быть числом или курсом старшей школы (gradeRank объявлен выше).
  const byText = (a, b) => String(a || '').localeCompare(String(b || ''), 'ru');
  const difficultyRank = value => window.MathTasksLib?.getDifficultyWeight?.(value) ?? 2;

  function sortTasks(list) {
    const mode = taskFilterSort?.value || 'recent';
    const topicOf = task => topics.find(t => t.id === task.topic_id);
    const subOf = task => subtopics.find(s => s.id === task.subtopic_id);
    const copy = [...list];
    switch (mode) {
      case 'title':
        return copy.sort((a, b) => byText(a.title, b.title));
      case 'grade':
        return copy.sort((a, b) =>
          gradeRank(a.grade ?? topicOf(a)?.grade) - gradeRank(b.grade ?? topicOf(b)?.grade)
          || byText(a.title, b.title));
      case 'topic':
        return copy.sort((a, b) =>
          byText(topicOf(a)?.title || 'яяя', topicOf(b)?.title || 'яяя')
          || (a.position ?? 0) - (b.position ?? 0));
      case 'subtopic':
        return copy.sort((a, b) =>
          byText(topicOf(a)?.title || 'яяя', topicOf(b)?.title || 'яяя')
          || (subOf(a)?.position ?? 9999) - (subOf(b)?.position ?? 9999)
          || byText(subOf(a)?.code, subOf(b)?.code)
          || (a.position ?? 0) - (b.position ?? 0)
          || byText(a.title, b.title));
      case 'num_asc':
        return copy.sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || byText(a.title, b.title));
      case 'num_desc':
        return copy.sort((a, b) => (b.position ?? 0) - (a.position ?? 0) || byText(a.title, b.title));
      case 'diff_asc':
      case 'difficulty':
        return copy.sort((a, b) =>
          difficultyRank(a.difficulty) - difficultyRank(b.difficulty)
          || (a.position ?? 0) - (b.position ?? 0)
          || byText(a.title, b.title));
      case 'diff_desc':
        return copy.sort((a, b) =>
          difficultyRank(b.difficulty) - difficultyRank(a.difficulty)
          || (a.position ?? 0) - (b.position ?? 0)
          || byText(a.title, b.title));
      case 'status':
        // Черновики сверху: именно их обычно и ищут, чтобы доделать.
        return copy.sort((a, b) => Number(a.is_published) - Number(b.is_published) || byText(a.title, b.title));
      default:
        return copy.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    }
  }

  /* Имя другое не для красоты: рядом живёт sortTopics(list, codes) для
     выпадающих списков, и одноимённое объявление молча перебивало его —
     списки тем сортировались режимом с экрана «Темы». */
  function sortTopicsByFilter(list) {
    const mode = topicFilterSort?.value || 'grade';
    const taskCount = topic => taskIndex.filter(t => t.topic_id === topic.id && !isPaperTask(t)).length;
    const copy = [...list];
    switch (mode) {
      case 'title':
        return copy.sort((a, b) => byText(a.title, b.title));
      case 'subject':
        return copy.sort((a, b) =>
          byText(subjectTitle(a.subject_id), subjectTitle(b.subject_id))
          || gradeRank(a.grade) - gradeRank(b.grade)
          || (a.position ?? 0) - (b.position ?? 0));
      case 'tasks_desc':
        return copy.sort((a, b) => taskCount(b) - taskCount(a) || byText(a.title, b.title));
      case 'tasks_asc':
        // Пустые темы сверху — так видно, что осталось наполнить.
        return copy.sort((a, b) => taskCount(a) - taskCount(b) || byText(a.title, b.title));
      default:
        return copy.sort((a, b) =>
          gradeRank(a.grade) - gradeRank(b.grade)
          || (a.position ?? 0) - (b.position ?? 0)
          || byText(a.title, b.title));
    }
  }

  function getFilteredTopics() {
    const query = (topicSearchInput?.value || '').trim().toLowerCase();
    const gradeVal = parseFormGrade(topicFilterGrade?.value);
    const subjectVal = topicFilterSubject?.value ? Number(topicFilterSubject.value) : null;
    return topics.filter(topic => {
      if (query) {
        const haystack = `${topic.title || ''} ${topic.title_lv || ''} ${topic.description || ''}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      if (gradeVal !== null && topic.grade !== gradeVal) return false;
      if (subjectVal !== null && topic.subject_id !== subjectVal) return false;
      return true;
    });
  }

  function resetTopicFilters() {
    if (topicSearchInput) topicSearchInput.value = '';
    if (topicFilterGrade) topicFilterGrade.value = '';
    if (topicFilterSubject) topicFilterSubject.value = '';
    renderTopicList();
  }

  const taskSearchCache = new WeakMap();

  function getFilteredTasks() {
    const query = (taskSearchInput?.value || '').trim().toLowerCase();
    const gradeVal = parseFormGrade(taskFilterGrade?.value);
    const topicVal = taskFilterTopic?.value ? Number(taskFilterTopic.value) : null;
    const subtopicVal = taskFilterSubtopic?.value || '';
    const statusVal = taskFilterStatus?.value || '';

    /* Условие хранится в LaTeX: «$480\text{ книг}$» не содержит строки
       «480 книг», и поиск по условию её не находил. Ищем и по исходнику, и
       по обычному тексту; запрос-число («45», «#45») — ещё и по номеру задачи. */
    const lib = window.MathTasksLib;
    const plainQuery = query.replace(/\s+/g, ' ');
    const idQuery = query.replace(/^#/, '');
    // Текст для поиска считается раз на задачу; кеш не трогает сам объект — он уходит в выгрузку и копии.
    const searchText = task => {
      if (!taskSearchCache.has(task)) {
        const plain = value => (lib?.latexToPlainText ? lib.latexToPlainText(value, 100000) : String(value || ''));
        taskSearchCache.set(task, [task.title, task.title_lv, task.condition_latex, task.condition_latex_lv]
          .map(value => `${String(value || '')} ${plain(value)}`)
          .join(' ')
          .toLowerCase()
          .replace(/\s+/g, ' '));
      }
      return taskSearchCache.get(task);
    };

    return tasks.filter(task => {
      const idMatch = Boolean(query) && /^\d+$/.test(idQuery) && String(task.id) === idQuery;
      if (query && !idMatch && !searchText(task).includes(plainQuery)) return false;
      // Задания контрольных живут в разделе «Работы»; в каталоге — только по точному номеру #id.
      if (isPaperTask(task) && !idMatch) return false;
      if (gradeVal !== null) {
        const taskGrade = parseFormGrade(task.grade ?? topics.find(t => t.id === task.topic_id)?.grade);
        if (taskGrade !== gradeVal) return false;
      }
      if (topicVal !== null && task.topic_id !== topicVal) return false;
      if (subtopicVal === 'none' && task.subtopic_id) return false;
      if (subtopicVal && subtopicVal !== 'none' && String(task.subtopic_id) !== subtopicVal) return false;
      if (statusVal === 'published' && !task.is_published) return false;
      if (statusVal === 'draft' && task.is_published) return false;
      const hasSolution = Boolean((task.solution_latex && task.solution_latex.trim()) || (task.solution_image && task.solution_image.trim()));
      if (statusVal === 'no_solution' && hasSolution) return false;
      const hasImage = Boolean((task.condition_image && task.condition_image.trim()) || (task.solution_image && task.solution_image.trim()));
      if (statusVal === 'with_image' && !hasImage) return false;
      if (statusVal === 'without_image' && hasImage) return false;
      if (statusVal === 'no_lv' && (task.condition_latex_lv || '').trim()) return false;
      /* «Без подписи ответа» — ответ есть, сверяется, но это голое значение:
         перед полем ввода ученику нечего показать, и он не знает, что от
         него хотят. Такую задачу автор переписывает: «AB = 7 см». */
      if (statusVal === 'no_label' && !needsAnswerLabel(task)) return false;
      return true;
    });
  }

  /* Ответ без подписи: сверяется автоматически, но имени величины в нём
     нет — ни подписи перед полем, ни отдельных полей не будет. */
  function needsAnswerLabel(task) {
    const lib = window.MathTasksLib;
    const answer = (task.answer_latex || '').trim();
    if (!lib || !answer) return false;
    if (!lib.isTaskAutoCheckable(answer, task.answer_check || '')) return false;
    return !lib.answerFields(answer, task.answer_check || '').length && !lib.answerLabelMarkup(answer);
  }

  function resetTaskFilters() {
    if (taskSearchInput) taskSearchInput.value = '';
    const globalSearch = document.querySelector('#adm-global-search');
    if (globalSearch) globalSearch.value = '';
    if (taskFilterGrade) taskFilterGrade.value = '';
    if (taskFilterTopic) taskFilterTopic.value = '';
    if (taskFilterSubtopic) taskFilterSubtopic.value = '';
    updateFilterSubtopicDropdown();
    if (taskFilterStatus) taskFilterStatus.value = '';
    renderTaskList();
  }

  function difficultyTone(value) {
    const weight = window.MathTasksLib?.getDifficultyWeight?.(value) ?? 2;
    return weight <= 1 ? 'ok' : (weight >= 3 ? 'bad' : 'warn');
  }

  function renderTaskList() {
    // Список ещё не запрошен: на экране блок с кнопкой, рисовать нечего.
    if (!tasksLoaded) return;
    if (!tasks.length) {
      taskList.innerHTML = '<p class="admin-empty">Задач пока нет.</p>';
      if (taskFilterCount) taskFilterCount.textContent = '0 задач';
      paintStatusSegments();
      return;
    }

    const filtered = sortTasks(getFilteredTasks());
    const isFiltered = Boolean((taskSearchInput?.value || '').trim() || taskFilterGrade?.value || taskFilterTopic?.value || taskFilterSubtopic?.value || taskFilterStatus?.value);

    if (taskFilterCount) {
      const catalogue = tasks.filter(task => !isPaperTask(task)).length;
      taskFilterCount.textContent = isFiltered
        ? `Найдено: ${filtered.length} из ${catalogue}`
        : `Всего задач: ${catalogue}`;
    }
    if (taskFilterReset) taskFilterReset.hidden = !isFiltered;

    if (!filtered.length) {
      taskList.innerHTML = '<p class="admin-empty">По этому фильтру ничего нет. <button class="text-button" type="button" data-reset-task-filters>Сбросить фильтры</button></p>';
      paintStatusSegments();
      return;
    }

    /* Каталог — таблица, как в макете: №, задача с началом условия, тема,
       класс, языки и статус. Правка открывается кликом по названию или
       кнопкой «Правка»; остальные действия — значками в конце строки.
       Кнопки несут те же data-атрибуты, что и раньше, — обработчики
       списка не менялись. */
    const codes = topicCodeMap();
    // Стрелки — только у опубликованных: у черновика номера в теме нет.
    const siblingCache = new Map();
    const publishedSiblings = topicId => {
      if (!siblingCache.has(topicId)) siblingCache.set(topicId, publishedSiblingsOf(topicId));
      return siblingCache.get(topicId);
    };
    const rows = filtered.map(task => {
      const topic = topics.find(item => item.id === task.topic_id);
      const grade = parseFormGrade(task.grade ?? topic?.grade);
      const sub = task.subtopic_id ? subtopics.find(s => s.id === task.subtopic_id) : null;
      const siblings = task.is_published === false ? [] : publishedSiblings(task.topic_id);
      const index = siblings.findIndex(item => item.id === task.id);
      const arrows = siblings.length > 1 && index >= 0
        ? `<span class="adm-tmove">
            <button class="adm-rowbtn icon" type="button" data-move="${task.id}" data-dir="up" ${index === 0 ? 'disabled' : ''} title="Выше в теме" aria-label="Выше в теме">↑</button>
            <button class="adm-rowbtn icon" type="button" data-move="${task.id}" data-dir="down" ${index === siblings.length - 1 ? 'disabled' : ''} title="Ниже в теме" aria-label="Ниже в теме">↓</button>
          </span>`
        : '';
      const hasLv = Boolean((task.condition_latex_lv || '').trim());
      const hasSolution = Boolean((task.solution_latex || '').trim() || task.solution_image);
      const image = task.condition_image || task.solution_image;
      const flags = [
        task.difficulty ? `<span class="adm-chip ${difficultyTone(task.difficulty)}">${escapeHtml(task.difficulty)}</span>` : '',
        !task.topic_id ? '<span class="adm-tflag bad">без темы</span>' : '',
        !hasSolution ? '<span class="adm-tflag warn">без решения</span>' : '',
        image ? `<span class="adm-tflag" title="${escapeHtml(image)}">чертёж</span>` : ''
      ].join('');
      const title = task.title || `Задача #${task.id}`;
      const snippet = (task.condition_latex || task.condition_latex_lv || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      const topicText = topic ? topicOptionText(topic, codes) : 'Без темы';
      const subText = sub ? `${sub.code ? sub.code + ' ' : ''}${sub.title}` : '';
      return `<div class="adm-trow${task.is_published ? '' : ' is-draft'}">
        <div class="adm-tnum">${isPaperTask(task) ? '<b title="Задание контрольной: номера в теме нет">К/Р</b>' : (task.is_published === false ? '<b title="Черновик: номера в теме нет, он появится при публикации">—</b>' : `<b>№${task.position ?? 0}</b>`)}<span>#${task.id}</span>${arrows}</div>
        <div class="adm-tmain">
          <button class="adm-ttitle" type="button" data-edit-task="${task.id}" title="Открыть в редакторе">${escapeHtml(title)}</button>
          <div class="adm-tcond" title="${escapeHtml(snippet)}">${escapeHtml(snippet) || '—'}</div>
          ${flags ? `<div class="adm-tflags">${flags}</div>` : ''}
          ${isPaperTask(task) ? `<div class="adm-tflags">${paperRefHtml(task.id)}</div>` : ''}
        </div>
        <div class="adm-ttopic" title="${escapeHtml(subText ? `${topicText} · ${subText}` : topicText)}"><span>${escapeHtml(topicText)}</span>${subText ? `<small>${escapeHtml(subText)}</small>` : ''}</div>
        <div class="adm-tgrade">${grade ? `${grade}. klase` : '—'}</div>
        <div class="adm-tlang ${hasLv ? 'ok' : 'warn'}">${hasLv ? 'RU LV' : 'RU —'}</div>
        <div class="adm-tact">
          <span class="adm-chip ${task.is_published ? 'ok' : (isPaperTask(task) ? '' : 'warn')}">${task.is_published ? 'опубликована' : (isPaperTask(task) ? 'в контрольной' : 'на проверке')}</span>
          <button class="adm-rowbtn edit" type="button" data-edit-task="${task.id}">Правка</button>
          ${isPaperTask(task) ? '' : task.is_published
            ? `<button class="adm-rowbtn icon" type="button" data-unpublish-task="${task.id}" title="Вернуть на проверку — задача пропадёт с сайта" aria-label="Вернуть на проверку">↩</button>`
            : `<button class="adm-rowbtn icon ok" type="button" data-publish-task="${task.id}" title="Опубликовать на сайте" aria-label="Опубликовать">✓</button>`}
          <button class="adm-rowbtn icon" type="button" data-clone-task="${task.id}" title="Клонировать в редактор" aria-label="Клонировать">⧉</button>
          <button class="adm-rowbtn icon bad" type="button" data-delete-task="${task.id}" title="Удалить задачу" aria-label="Удалить">✕</button>
        </div>
      </div>`;
    }).join('');
    taskList.innerHTML = `<div class="adm-ttable">
      <div class="adm-thead"><div>№</div><div>Задача</div><div>Тема</div><div>Класс</div><div>Языки</div><div class="adm-tact">Статус</div></div>
      ${rows}
    </div>`;
    paintStatusSegments();
  }

  /* Сегменты над таблицей — быстрые значения того же фильтра статуса:
     активный сегмент совпадает со значением списка «Отбор», числа
     считаются по загруженному списку задач. */
  function paintStatusSegments() {
    const value = taskFilterStatus?.value || '';
    document.querySelectorAll('[data-seg-status]').forEach(btn => {
      const on = btn.dataset.segStatus === value;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    /* До загрузки списка числа берём из указателя задач — в нём нет
       латышского условия, поэтому «Без LV» показываем только после загрузки. */
    const source = tasksLoaded ? tasks : taskIndex;
    const counts = { all: 0, draft: 0, published: 0, no_lv: tasksLoaded ? 0 : '', no_label: tasksLoaded ? 0 : '' };
    for (const task of source) {
      if (isPaperTask(task)) continue;   // задания контрольных — в разделе «Работы»
      counts.all++;
      if (task.is_published) counts.published++;
      else counts.draft++;
      if (tasksLoaded && !(task.condition_latex_lv || '').trim()) counts.no_lv++;
      // Ответ в указателе задач не лежит — считаем только по загруженному списку.
      if (tasksLoaded && needsAnswerLabel(task)) counts.no_label++;
    }
    document.querySelectorAll('[data-seg-count]').forEach(el => {
      el.textContent = counts[el.dataset.segCount] ?? '';
    });
  }

  /* Пересчёты номеров идут строго по одному: два плана по наполовину
     записанной теме дали бы дубли номеров. */
  let renumberChain = Promise.resolve();
  function queueRenumber(job) {
    const run = renumberChain.then(job, job);
    renumberChain = run.catch(() => {});
    return run;
  }

  /* Тему читаем из базы, а не из указателя в памяти: он не знает задач,
     которые автопоток добавил или опубликовал после загрузки вкладки.
     Список работ перечитываем тем же ходом — задания контрольных в
     нумерацию не входят. null — не прочиталось. */
  async function fetchTopicRows(topicId) {
    await loadPaperTaskIds();
    if (!paperTaskIdsReady) return null;
    const { data, error } = await window.MathTasksLib.fetchAllRows(() => db.from('tasks')
      .select('id,position,subtopic_id,is_published,created_at').eq('topic_id', topicId).order('id'));
    if (error || !Array.isArray(data)) return null;
    return data.filter(row => !isPaperTask(row));
  }

  // Запись номеров по 8 запросов разом: тема в двести задач иначе пересчитывалась бы минуту.
  async function writePositions(changes) {
    let failed = 0;
    for (let i = 0; i < changes.length; i += 8) {
      const results = await Promise.all(changes.slice(i, i + 8).map(item =>
        db.from('tasks').update({ position: item.newPosition }).eq('id', item.id).select('id')
          .then(({ data, error }) => ({ item, ok: !error && Array.isArray(data) && data.length === 1 }))
          .catch(() => ({ item, ok: false }))));
      for (const { item, ok } of results) {
        if (ok) patchIndexRow(item.id, { position: item.newPosition });
        else failed++;
      }
    }
    return failed;
  }

  /* Пересчёт номеров одной темы после правки: опубликованные — подряд 1..N,
     черновики — 0, только что опубликованная — в конец своей подтемы,
     desiredPosition — ручной номер из редактора (lib.planTaskNumbers).
     targetTaskId обязан быть в теме: нет его — пересчёт не верен, false.
     false — номера не пересчитаны или часть не сохранилась. */
  function rebalanceTaskPositions(topicId, targetTaskId = null, desiredPosition = null) {
    if (!topicId) return Promise.resolve(true);
    return queueRenumber(async () => {
      const planFn = window.MathTasksLib?.planTaskNumbers;
      if (!planFn) return false;
      const rows = await fetchTopicRows(topicId);
      if (!rows) return false;
      if (targetTaskId != null && !rows.some(row => String(row.id) === String(targetTaskId))) return false;
      const plan = planFn(rows, subtopics, { targetId: targetTaskId, desiredPosition });
      return (await writePositions(plan.filter(item => item.changed))) === 0;
    });
  }
  const RENUMBER_FAILED_NOTE = ' Номера в теме не пересчитаны — обновите страницу и нажмите «Перенумеровать задачи».';

  // Задача в указателе знает своё новое состояние до пересчёта номеров.
  function patchIndexRow(id, patch) {
    for (const list of [taskIndex, tasks]) {
      const row = list.find(item => String(item.id) === String(id));
      if (row) Object.assign(row, patch);
    }
  }

  /* После перестановки перенумеровываем всю тему подряд: если у соседей
     позиции совпадали (а у старых задач это ноль), простой обмен значениями
     ничего бы не изменил. */
  async function moveTask(taskId, direction) {
    const task = taskIndex.find(item => String(item.id) === String(taskId));
    if (!task || task.is_published === false || !task.topic_id) return;
    const result = await queueRenumber(async () => {
      const rows = await fetchTopicRows(task.topic_id);
      if (!rows) return 'Список задач или работ не загрузился — порядок не меняем. Обновите страницу.';
      // По номерам опубликованных, а не в порядке указателя (он по id).
      const siblings = rows.filter(row => row.is_published !== false)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
      const from = siblings.findIndex(item => String(item.id) === String(task.id));
      const to = direction === 'up' ? from - 1 : from + 1;
      if (from < 0 || to < 0 || to >= siblings.length) return '';
      siblings.splice(to, 0, siblings.splice(from, 1)[0]);
      const changes = siblings
        .map((item, index) => ({ id: item.id, newPosition: index + 1, oldPosition: item.position }))
        .filter(item => item.oldPosition !== item.newPosition);
      const failed = await writePositions(changes);
      return failed ? `Не сохранилось номеров: ${failed}.` + RENUMBER_FAILED_NOTE : 'Порядок изменён.';
    });
    if (result) taskSuccess.textContent = result;
    await refreshTasks();
  }

  taskForm.addEventListener('submit', async event => {
    event.preventDefault();
    taskSuccess.textContent = '';
    const svgProblem = await applySvgCodeEdits();
    if (svgProblem) { taskSuccess.textContent = svgProblem; return; }
    /* Числа на двух языках разные — спрашиваем перед сохранением: в одном
       языке задачу поправили, а во втором остались прежние данные. */
    const numbersLib = window.MathTasksLib;
    if (numbersLib?.numberMismatch) {
      const differ = [
        ['условии', conditionInput.value, conditionInputLv?.value],
        ['ответе', answerInput.value, answerInputLv?.value]
      ].map(([name, ru, lv]) => {
        const diff = numbersLib.numberMismatch(ru, lv);
        return diff ? `в ${name}: ${numberMismatchText(diff)}` : '';
      }).filter(Boolean);
      if (differ.length && !confirm(`Числа в русском и латышском тексте разные.\n\n${differ.join('\n')}\n\nСохранить всё равно?`)) {
        conditionInputLv?.focus();
        return;
      }
    }
    const form = new FormData(taskForm);
    const topicId = form.get('topic_id') ? Number(form.get('topic_id')) : null;
    /* Без названия не сохраняем: раньше подставлялось «Задача №N», и
       так в базе оказались 284 заглушки. */
    const title = form.get('title')?.trim() || '';
    if (!title) {
      ensureLangVisible('ru');
      titleInput?.focus();
      taskSuccess.textContent = 'У задачи нет названия — впишите его или нажмите «✨ Предложить название».';
      return;
    }
    const taskPos = nextPosition(topicId, form.get('position'));
    const willPublish = form.get('is_published') === 'on';
    const prevRow = editingTaskId ? taskIndex.find(t => String(t.id) === String(editingTaskId)) : null;
    // Задание контрольной в нумерацию не входит: его позицию не трогаем.
    const editingPaper = Boolean(prevRow) && isPaperTask(prevRow);
    /* Номер ручной, только если его набрали: у новой задачи — любой больше 0,
       у открытой — отличный от прежнего в той же теме. Опубликованная без
       ручного номера в той же теме остаётся на своём месте; черновик,
       только что опубликованная и задача из другой темы — 0, то есть в
       конец своей подтемы. */
    const posField = taskForm.elements.position;
    const prevTopicId = editingTaskId ? (Number(posField.dataset.loadedTopic) || null) : null;
    const sameTopic = Boolean(editingTaskId) && prevTopicId === topicId;
    const manualPos = taskPos > 0 && (!editingTaskId || (sameTopic && String(taskPos) !== String(posField.dataset.loaded || '0')));
    // Сменили подтему — задача уходит в конец новой подтемы, а не остаётся среди прежних соседей.
    const sameSubtopic = String(form.get('subtopic_id') || '') === String(posField.dataset.loadedSubtopic || '');
    const keepPos = sameTopic && sameSubtopic && posField.dataset.loadedPublished === 'true' && !manualPos;
    const savedPosition = !willPublish ? 0 : (manualPos || keepPos ? taskPos : 0);
    const payload = sanitizeTaskPayload({
      title,
      title_lv: form.get('title_lv')?.trim() || null,
      condition_latex: conditionInput.value.trim(),
      condition_latex_lv: conditionInputLv?.value.trim() || null,
      answer_latex: answerInput.value.trim() || null,
      answer_latex_lv: answerInputLv?.value.trim() || null,
      // Без миграции 024 эти поля отбросит sanitizeTaskPayload.
      answer_check: answerCheckInput?.value.trim() || null,
      answer_check_lv: answerCheckInputLv?.value.trim() || null,
      hint_latex: hintInput?.value.trim() || null,
      hint_latex_lv: hintInputLv?.value.trim() || null,
      solution_latex: solutionInput.value.trim() || null,
      solution_latex_lv: solutionInputLv?.value.trim() || null,
      condition_image: images.condition.current,
      solution_image: images.solution.current,
      difficulty: form.get('difficulty'),
      position: editingPaper ? (prevRow.position ?? 0) : savedPosition,
      grade: parseFormGrade(form.get('grade')),
      topic_id: topicId,
      subtopic_id: form.get('subtopic_id') ? Number(form.get('subtopic_id')) : null,
      is_published: willPublish
    });
    /* Номер, с которым форма открылась, мог устареть (тему за это время
       перенумеровали) — если его не меняли, в базу его не пишем. */
    if (editingPaper || keepPos) delete payload.position;
    let savedTaskId = editingTaskId;
    if (editingTaskId) {
      const { data: updatedRows, error } = await db.from('tasks').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', editingTaskId).select('id');
      if (error) { taskSuccess.textContent = 'Ошибка: ' + error.message; return; }
      if (!updatedRows?.length) { taskSuccess.textContent = 'Не сохранилось: нет прав администратора или сессия истекла — войдите заново.'; return; }
    } else {
      const { data: inserted, error } = await db.from('tasks').insert(payload).select('id').maybeSingle();
      if (error) { taskSuccess.textContent = 'Ошибка: ' + error.message; return; }
      savedTaskId = inserted?.id;
      if (savedTaskId) {
        taskIndex.push({ id: savedTaskId, topic_id: payload.topic_id ?? null, subtopic_id: payload.subtopic_id ?? null, position: payload.position, is_published: payload.is_published });
      }
    }
    if (editingTaskId) {
      patchIndexRow(editingTaskId, {
        topic_id: payload.topic_id ?? null, subtopic_id: payload.subtopic_id ?? null, is_published: payload.is_published,
        ...('position' in payload ? { position: payload.position } : {})
      });
    }

    /* Номера темы: опубликованная встаёт на набранный номер или в конец своей
       подтемы, черновик номер освобождает. Задача ушла в другую тему — в
       прежней закрываем пропуск. Задание контрольной в нумерацию не входит. */
    let rebalanceNote = '';
    if (savedTaskId && !editingPaper) {
      let ok = await rebalanceTaskPositions(topicId, willPublish ? savedTaskId : null, willPublish && manualPos ? taskPos : null);
      if (prevTopicId && prevTopicId !== topicId) ok = (await rebalanceTaskPositions(prevTopicId)) && ok;
      if (!ok) rebalanceNote = RENUMBER_FAILED_NOTE;
    }

    // Синхронизируем кросс-теги в task_tags
    if (savedTaskId && tagsReady) {
      try {
        await db.from('task_tags').delete().eq('task_id', savedTaskId);
        const slugs = getSelectedTagSlugs();
        if (slugs.length) {
          const tagRows = allTags.filter(t => slugs.includes(t.slug));
          const inserts = tagRows.map(t => ({ task_id: savedTaskId, tag_id: t.id }));
          if (inserts.length) {
            await db.from('task_tags').insert(inserts);
          }
        }
      } catch (tagErr) {
        console.warn('Ошибка сохранения тегов:', tagErr.message);
      }
    }
    // Сохранились — прежние файлы больше не нужны.
    for (const kind of ['condition', 'solution']) {
      const { saved, current } = images[kind];
      if (saved && saved !== current) await removeFile(saved);
      images[kind].saved = current;
    }
    const isPub = payload.is_published;
    // По тому, что сохранили: задание контрольной — черновик без подтемы из exam_paper_items.
    const savedPaper = !isPub && !payload.subtopic_id && paperTaskIds.has(Number(savedTaskId));
    taskSuccess.textContent = isPub
      ? (editingTaskId ? 'Задача обновлена и опубликована.' : 'Задача добавлена и опубликована.')
      : savedPaper ? 'Задание контрольной сохранено.'
      : (editingTaskId ? 'Черновик обновлён.' : 'Черновик сохранён в очередь на проверку.');
    taskSuccess.textContent += rebalanceNote;
    const back = takeEditorReturnView(savedTaskId);
    taskForm.reset();
    setTaskMode(null);
    await refreshTasks();
    updateEditorCrumbs();
    updateReadyBar();
    if (back) showView(back);
  });

  function takeEditorReturnView(taskId) {
    const back = editorReturnView && String(editorReturnView.taskId) === String(taskId) ? editorReturnView.view : null;
    editorReturnView = null;
    return back;
  }

  async function cancelTaskEdit() {
    const back = takeEditorReturnView(editingTaskId);
    await discardPendingImages();
    taskForm.reset();
    setTaskMode(null);
    updateEditorCrumbs();
    updateReadyBar();
    if (back) showView(back);
  }
  document.querySelector('#task-cancel').addEventListener('click', cancelTaskEdit);

  /* Кнопка отправки формы спрятана — публикует «Опубликовать» внизу.
     Enter в однострочном поле отправил бы форму молча и с прежней отметкой
     публикации, поэтому гасим его. */
  taskForm.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.matches?.('input:not([type="button"]):not([type="submit"]):not([type="checkbox"])')) {
      event.preventDefault();
    }
  });

  taskList.addEventListener('click', async event => {
    const move = event.target.closest('[data-move]');
    if (move) { await moveTask(move.dataset.move, move.dataset.dir); return; }
    /* Отметить как проверенную (опубликовать) или вернуть на проверку */
    const publishId = event.target.closest('[data-publish-task]')?.dataset.publishTask;
    if (publishId) {
      // position 0 — пересчёт поставит её в конец своей подтемы.
      const { data: published, error } = await db.from('tasks').update({ is_published: true, position: 0 }).eq('id', publishId).select('id,topic_id');
      if (error || !published?.length) { taskSuccess.textContent = 'Не удалось отметить: ' + (error?.message || 'нет прав администратора или сессия истекла'); return; }
      patchIndexRow(publishId, { is_published: true, position: 0 });
      const publishOk = await rebalanceTaskPositions(published[0].topic_id, publishId);
      taskSuccess.textContent = `Задача #${publishId} отмечена как проверенная.` + (publishOk ? '' : RENUMBER_FAILED_NOTE);
      renderTaskList();
      updateReviewChip();
      return;
    }
    const unpublishId = event.target.closest('[data-unpublish-task]')?.dataset.unpublishTask;
    if (unpublishId) {
      const { data: unpublished, error } = await db.from('tasks').update({ is_published: false, position: 0 }).eq('id', unpublishId).select('id,topic_id');
      if (error || !unpublished?.length) { taskSuccess.textContent = 'Не удалось вернуть на проверку: ' + (error?.message || 'нет прав администратора или сессия истекла'); return; }
      patchIndexRow(unpublishId, { is_published: false, position: 0 });
      // Без цели: снятая задача без подтемы из контрольной выпадает из нумерации совсем.
      const unpublishOk = await rebalanceTaskPositions(unpublished[0].topic_id);
      taskSuccess.textContent = `Задача #${unpublishId} возвращена на проверку.` + (unpublishOk ? '' : RENUMBER_FAILED_NOTE);
      renderTaskList();
      updateReviewChip();
      return;
    }
    const editId = event.target.closest('[data-edit-task]')?.dataset.editTask;
    if (editId) {
      const full = await fetchFullRow('tasks', editId);
      if (!full) { taskSuccess.textContent = 'Не удалось загрузить задачу для правки.'; return; }
      setTaskMode(full);
      return;
    }

    // 4.2: Клонирование задачи
    const cloneId = event.target.closest('[data-clone-task]')?.dataset.cloneTask;
    if (cloneId) {
      const source = await fetchFullRow('tasks', cloneId);
      if (!source) { taskSuccess.textContent = 'Не удалось загрузить задачу для копирования.'; return; }
      editingTaskId = null; // Гарантирует создание новой задачи при отправке
      // Копия — новая задача решебника: кнопки как у новой, даже если до этого было открыто задание контрольной.
      if (admBtnPublish) { admBtnPublish.hidden = false; admBtnPublish.textContent = 'Опубликовать'; }
      if (admBtnSaveDraft) admBtnSaveDraft.textContent = 'Сохранить черновик';
      if (taskForm.elements.title) taskForm.elements.title.value = source.title ? `[Копия] ${source.title}` : '';
      if (taskForm.elements.title_lv) taskForm.elements.title_lv.value = source.title_lv ? `[Kopija] ${source.title_lv}` : '';
      taskForm.elements.grade.value = toAdminGradeVal(source.grade);
      updateTaskGradeDropdown();
      updateTaskTopicDropdown(source.topic_id ?? '');
      updateSubtopicDropdown(source.subtopic_id ?? '');
      updateEditorCrumbs();
      taskForm.elements.difficulty.value = source.difficulty || 'Средний';
      taskForm.elements.position.value = nextPosition(source.topic_id, null);
      conditionInput.value = source.condition_latex || '';
      if (conditionInputLv) conditionInputLv.value = source.condition_latex_lv || '';
      answerInput.value = source.answer_latex || '';
      if (answerInputLv) answerInputLv.value = source.answer_latex_lv || '';
      if (answerCheckInput) answerCheckInput.value = source.answer_check || '';
      if (answerCheckInputLv) answerCheckInputLv.value = source.answer_check_lv || '';
      solutionInput.value = source.solution_latex || '';
      if (solutionInputLv) solutionInputLv.value = source.solution_latex_lv || '';
      taskForm.elements.is_published.checked = false; // Копия по умолчанию создаётся черновиком
      setImages(source);
      updatePreviews();
      if (tagsReady) {
        db.from('task_tags').select('tags(slug)').eq('task_id', cloneId)
          .then(({ data: tagLinks }) => {
            const slugs = (tagLinks || []).map(l => l.tags?.slug).filter(Boolean);
            setSelectedTagSlugs(slugs);
          })
          .catch(() => setSelectedTagSlugs([]));
      } else {
        setSelectedTagSlugs([]);
      }
      document.querySelector('#task-form-title').textContent = `Клонирование: задача ${taskNo(source)}`;
      document.querySelector('#task-submit').textContent = 'Добавить задачу (сохранить копию)';
      document.querySelector('#task-cancel').hidden = false;
      taskSuccess.textContent = '✨ Копия открыта в редакторе. Измените её и нажмите «Сохранить черновик» или «Опубликовать».';
      taskForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const deleteId = event.target.closest('[data-delete-task]')?.dataset.deleteTask;
    if (!deleteId) return;
    /* Задачи может не быть в загруженном списке (список устарел) — тогда
       берём её из базы: без неё чертежи остались бы в бакете, а номера
       темы не пересчитались бы. */
    const task = tasks.find(item => String(item.id) === deleteId) || await fetchFullRow('tasks', deleteId);
    const label = task ? (task.title ? `«${task.title}»` : `задачу ${taskNo(task)}`) : 'выбранную задачу';
    if (!confirm(`Удалить ${label}? Это действие необратимо.`)) return;
    const { error } = await db.from('tasks').delete().eq('id', deleteId);
    if (error) { taskSuccess.textContent = 'Ошибка: ' + error.message; return; }
    // Задачи нет — её чертежам в бакете делать нечего.
    await removeFile(task?.condition_image);
    await removeFile(task?.solution_image);
    let deleteNote = '';
    taskIndex = taskIndex.filter(t => String(t.id) !== deleteId);
    if (task?.topic_id && task.is_published !== false && !(await rebalanceTaskPositions(task.topic_id))) deleteNote = RENUMBER_FAILED_NOTE;
    if (String(editingTaskId) === deleteId) { taskForm.reset(); setTaskMode(null); }
    taskSuccess.textContent = 'Задача удалена.' + deleteNote;
    await refreshTasks();
  });

  /* ── Фильтры и сортировка тем ─────────────────────────────────────
     Со Skola2030 тем уже под три десятка, и дальше их будет больше:
     листать плоский список станет невозможно. */
  /* Любой ввод в поиск или фильтр сам раскрывает список: искать вслепую
     в свёрнутом списке бессмысленно. */
  const showTopicsThenRender = () => { if (!topicsShown) setTopicsShown(true); else renderTopicList(); };
  [topicSearchInput, topicFilterGrade, topicFilterSubject, topicFilterSort].forEach(el => {
    el?.addEventListener('input', showTopicsThenRender);
    el?.addEventListener('change', showTopicsThenRender);
  });
  topicFilterReset?.addEventListener('click', resetTopicFilters);
  [taskFilterSort, topicFilterSort].forEach(el => el?.addEventListener('change', saveSort));

  let tasksLoadingPromise = null;
  async function ensureTasksLoaded() {
    if (tasksLoaded) {
      setTasksShown(true);
      renderTaskList();
      return;
    }
    if (tasksLoadingPromise) {
      await tasksLoadingPromise;
      setTasksShown(true);
      renderTaskList();
      return;
    }
    if (btnLoadTasks) {
      btnLoadTasks.disabled = true;
      btnLoadTasks.textContent = 'Загружаю…';
    }
    try {
      await loadTasks();
    } finally {
      if (btnLoadTasks) {
        btnLoadTasks.disabled = false;
        btnLoadTasks.textContent = 'Показать задачи';
      }
    }
  }

  /* ── Фильтры задач (4.1) ─────────────────────────────────────────── */
  /* Список задач грузится только кнопкой «Показать задачи»: так админка и
     каталог открываются сразу. До загрузки фильтры лишь запоминаются и
     применятся, когда список появится. */
  const showTasksThenRender = () => {
    if (!tasksLoaded) {
      paintStatusSegments();
      /* Поиск ищет по загруженному списку — без него он ничего не находил, а
         запускают его из шапки с любого экрана. Запрос сам грузит список. */
      if ((taskSearchInput?.value || '').trim()) ensureTasksLoaded();
      return;
    }
    setTasksShown(true);
    renderTaskList();
  };
  [taskSearchInput, taskFilterSubtopic, taskFilterStatus, taskFilterSort].forEach(el => {
    el?.addEventListener('input', showTasksThenRender);
    el?.addEventListener('change', showTasksThenRender);
  });
  /* Класс отдельно: сначала пересобираем список тем от него, и только
     потом строим список задач — иначе в фильтре осталась бы тема чужого
     класса, а список вышел бы пустым. */
  taskFilterGrade?.addEventListener('change', () => {
    updateFilterTopicDropdown();
    updateFilterSubtopicDropdown();
    showTasksThenRender();
  });
  /* Смена темы меняет набор подтем: старая подтема из другой темы дала бы
     пустой список. */
  taskFilterTopic?.addEventListener('change', () => {
    updateFilterSubtopicDropdown();
    showTasksThenRender();
  });
  taskFilterReset?.addEventListener('click', resetTaskFilters);

  /* ── Массовый импорт и экспорт задач (4.3) ────────────────────────── */
  let bulkMode = 'export'; // 'export' | 'import'

  async function openBulkDialog(mode) {
    if (!bulkDialog) return;
    bulkMode = mode;
    const publishRow = document.querySelector('#bulk-dialog-publish-row');
    if (publishRow) publishRow.hidden = mode !== 'import';
    const publishBox = document.querySelector('#bulk-dialog-publish');
    if (publishBox) publishBox.checked = false;
    if (bulkDialogStatus) {
      bulkDialogStatus.hidden = true;
      bulkDialogStatus.textContent = '';
    }
    if (mode === 'export_csv') {
      if (!tasksLoaded) await loadTasks();
      const filtered = getFilteredTasks();
      const ids = filtered.map(t => t.id);
      let fullById = {};
      if (ids.length) {
        /* Без связи с тегами столбец tags в выгрузке был пуст всегда. */
        /* Пачками id: все id сразу — адрес длиннее допустимого и ответ,
           обрезанный на тысяче строк. */
        const { data, error } = await window.MathTasksLib.fetchByIdChunks(ids,
          chunk => db.from('tasks').select(tagsReady ? '*,task_tags(tags(slug))' : '*').in('id', chunk));
        if (error) {
          bulkDialogTitle.textContent = 'Экспорт в Excel / CSV';
          bulkDialogDesc.textContent = 'Не удалось получить полные тексты задач: ' + error.message;
          bulkDialogTextarea.value = '';
          bulkDialogSubmit.textContent = 'Закрыть';
          bulkDialog?.showModal();
          return;
        }
        fullById = Object.fromEntries((data || []).map(row => [row.id, row]));
      }
      const fullTasks = filtered.map(light => fullById[light.id] || light);
      const csvContent = window.MathTasksLib?.exportTasksToCsv ? window.MathTasksLib.exportTasksToCsv(fullTasks, topics, subtopics) : '';
      bulkDialogTitle.textContent = `Экспорт в Excel / CSV (${fullTasks.length} шт.)`;
      bulkDialogDesc.innerHTML = 'Экспорт текущих отфильтрованных задач в формате CSV (с меткой UTF-8 BOM). Файл можно скачать и сразу открыть в Excel или Google Таблицах.';
      bulkDialogTextarea.value = csvContent;
      bulkDialogSubmit.textContent = 'Скачать tasks-export.csv';
      bulkDialogCopy.hidden = false;
      if (bulkDialogTagList) bulkDialogTagList.hidden = true;
    } else if (mode === 'export') {
      /* Списки в панели укорочены до заголовков, поэтому перед выгрузкой
         добираем полные строки: иначе резервная копия молча вышла бы
         без условий, ответов и решений. */
      if (!tasksLoaded) await loadTasks();
      const filtered = getFilteredTasks();
      const ids = filtered.map(t => t.id);
      let fullById = {};
      if (ids.length) {
        /* Без связи с тегами столбец tags в выгрузке был пуст всегда. */
        /* Пачками id: все id сразу — адрес длиннее допустимого и ответ,
           обрезанный на тысяче строк. */
        const { data, error } = await window.MathTasksLib.fetchByIdChunks(ids,
          chunk => db.from('tasks').select(tagsReady ? '*,task_tags(tags(slug))' : '*').in('id', chunk));
        if (error) {
          bulkDialogTitle.textContent = 'Экспорт задач';
          bulkDialogDesc.textContent = 'Не удалось получить полные тексты задач: ' + error.message;
          bulkDialogTextarea.value = '';
          bulkDialogSubmit.textContent = 'Закрыть';
          bulkDialog?.showModal();
          return;
        }
        fullById = Object.fromEntries((data || []).map(row => [row.id, row]));
      }
      const exportData = filtered.map(light => {
        const task = fullById[light.id] || light;
        const topic = topics.find(t => t.id === task.topic_id);
        const tagSlugs = (task.task_tags || []).map(tt => tt.tags?.slug).filter(Boolean);
        const obj = {
          title: task.title,
          title_lv: task.title_lv || null,
          condition_latex: task.condition_latex,
          condition_latex_lv: task.condition_latex_lv || null,
          answer_latex: task.answer_latex || null,
          answer_latex_lv: task.answer_latex_lv || null,
          answer_check: task.answer_check || null,
          answer_check_lv: task.answer_check_lv || null,
          solution_latex: task.solution_latex || null,
          solution_latex_lv: task.solution_latex_lv || null,
          hint_latex: task.hint_latex || null,
          condition_image: task.condition_image || null,
          solution_image: task.solution_image || null,
          hint_latex_lv: task.hint_latex_lv || null,
          difficulty: task.difficulty || 'Средний',
          grade: task.grade ?? topic?.grade ?? null,
          topic_title: topic?.title || null,
          topic_title_lv: topic?.title_lv || null,
          position: task.position ?? 0,
          is_published: Boolean(task.is_published)
        };
        if (tagSlugs.length) {
          obj.tags = tagSlugs;
        }
        return obj;
      });
      bulkDialogTitle.textContent = `Экспорт задач (${exportData.length} шт.)`;
      bulkDialogDesc.innerHTML = 'Экспорт текущего списка задач в формате JSON. Можно скопировать текст или сохранить файл резервной копии.';
      bulkDialogTextarea.value = JSON.stringify(exportData, null, 2);
      bulkDialogSubmit.textContent = 'Скачать tasks-export.json';
      bulkDialogCopy.hidden = false;
      if (bulkDialogTagList) bulkDialogTagList.hidden = true;
    } else {
      bulkDialogTitle.textContent = 'Массовый импорт задач (JSON / TSV / Таблица)';
      bulkDialogDesc.innerHTML = 'Загрузите файл <code>.json</code> или <code>.tsv</code> либо вставьте скопированную таблицу из Excel / Google Таблиц прямо в поле ниже. Формат определится автоматически. Недостающие темы и подтемы создаются автоматически.';
      bulkDialogTextarea.value = '';
      bulkDialogTextarea.placeholder = 'Вставьте сюда JSON, TSV или скопированные из Google Таблиц / Excel ячейки...';
      const vocab = (allTags.length ? allTags : (window.MathTasksLib?.CROSS_TAGS || []));
      if (bulkDialogTagList) {
        bulkDialogTagList.innerHTML = vocab.length
          ? '<summary>Допустимые кросс-теги (' + vocab.length + ') — не больше трёх на задачу</summary><div class="bulk-tag-vocab">' +
            vocab.map(t => '<code>' + escapeHtml(t.slug) + '</code> <span>' + escapeHtml(t.title_lv || t.title || '') + '</span>').join('') + '</div>'
          : '<summary>Словарь тегов недоступен</summary><div class="bulk-tag-vocab">Выполните миграцию 010_cross_tags.sql.</div>';
        bulkDialogTagList.hidden = false;
      }
      bulkDialogSubmit.textContent = 'Импортировать в базу';
      bulkDialogCopy.hidden = true;
    }
    if (bulkDialog && !bulkDialog.open) {
      bulkDialog.showModal();
    }
  }

  /* ── Умное сопоставление разделов (Subject Resolver) ───────────── */
  function resolveSubject(slugOrTitle, subjectsList) {
    if (window.MathTasksLib?.resolveSubject) {
      return window.MathTasksLib.resolveSubject(slugOrTitle, subjectsList);
    }
    if (!slugOrTitle || !Array.isArray(subjectsList) || !subjectsList.length) return null;
    const raw = String(slugOrTitle).trim().toLowerCase();
    const clean = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9а-яё]/gi, '');
    if (!clean) return null;

    if (clean === 'kombinatorikaunvarbutibas' || clean === 'комбинаторикаивероятности') {
      const target = subjectsList.find(s => s.slug === 'statistika');
      if (target) return target;
    }

    const directSlug = subjectsList.find(s => s.slug?.toLowerCase() === raw);
    if (directSlug) return directSlug;

    const directTitle = subjectsList.find(s => s.title?.toLowerCase() === raw || s.title_lv?.toLowerCase() === raw);
    if (directTitle) return directTitle;

    const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9а-яё]/gi, '');
    const normMatch = subjectsList.find(s => norm(s.slug) === clean || norm(s.title) === clean || norm(s.title_lv) === clean);
    if (normMatch) return normMatch;

    const ALIAS_RULES = [
      { keys: ['algebra', 'skaitli', 'chisla', 'алгебр', 'числа'], slug: 'algebra' },
      { keys: ['geometr', 'geometry', 'figuras', 'геометр', 'фигур'], slug: 'geometrija' },
      { keys: ['planimetr', 'планиметр'], slug: 'planimetrija' },
      { keys: ['stereometr', 'стереометр'], slug: 'stereometrija' },
      { keys: ['trigonometr', 'тригонометр'], slug: 'trigonometrija' },
      { keys: ['funkcij', 'function', 'функци'], slug: 'funkcijas' },
      { keys: ['statist', 'статист'], slug: 'statistika' },
      { keys: ['kombinatorik', 'varbutib', 'комбинаторик', 'вероятност'], slug: 'statistika' },
      { keys: ['analiz', 'calculus', 'анализ'], slug: 'matematiskais-analizs' }
    ];
    for (const rule of ALIAS_RULES) {
      if (rule.keys.some(k => clean.includes(k) || raw.includes(k))) {
        const found = subjectsList.find(s => s.slug === rule.slug);
        if (found) return found;
      }
    }
    return null;
  }

  /* ── Парсер JSON с поддержкой тем, подтем и задач ────────────── */
  function parseMultiTopicJson(raw) {
    let parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      if (Array.isArray(parsed.topics)) {
        parsed = parsed.topics;
      } else if (Array.isArray(parsed.tasks)) {
        parsed = parsed.tasks;
      } else {
        parsed = [parsed];
      }
    }

    const normalizedTopics = [];
    const normalizedSubtopics = [];
    const normalizedTasks = [];

    for (const item of parsed) {
      if (!item) continue;
      // Вариант 1: Объект темы со вложенным списком подтем subtopics: [...]
      if (Array.isArray(item.subtopics)) {
        const topicInfo = {
          title: String(item.topic_title || item.title || item.name || '').trim(),
          title_lv: item.topic_title_lv || item.title_lv ? String(item.topic_title_lv || item.title_lv).trim() : null,
          grade: parseFormGrade(item.grade),
          subject_id: item.subject_id ? Number(item.subject_id) : null,
          subject_slug: item.subject_slug ? String(item.subject_slug).trim() : null,
          subject_title: item.subject_title ? String(item.subject_title).trim() : null,
          description: item.description ? String(item.description).trim() : null,
          description_lv: item.description_lv ? String(item.description_lv).trim() : null
        };
        if (topicInfo.title) {
          normalizedTopics.push(topicInfo);
        }

        for (const sub of item.subtopics) {
          if (!sub) continue;
          const subInfo = {
            topic_title: topicInfo.title,
            topic_title_lv: topicInfo.title_lv,
            title: String(sub.title || sub.name || sub.subtopic_title || '').trim(),
            title_lv: sub.title_lv || sub.subtopic_title_lv ? String(sub.title_lv || sub.subtopic_title_lv).trim() : null,
            code: sub.code || sub.subtopic_code ? String(sub.code || sub.subtopic_code).trim() : null,
            position: Number(sub.position) || null
          };
          if (subInfo.title || subInfo.code) {
            normalizedSubtopics.push(subInfo);
          }
          if (Array.isArray(sub.tasks)) {
            for (const t of sub.tasks) {
              if (!t) continue;
              normalizedTasks.push({
                ...t,
                topic_title: t.topic_title || topicInfo.title,
                topic_title_lv: t.topic_title_lv || topicInfo.title_lv,
                subtopic_title: t.subtopic_title || subInfo.title,
                subtopic_title_lv: t.subtopic_title_lv || subInfo.title_lv,
                subtopic_code: t.subtopic_code || subInfo.code,
                grade: t.grade !== undefined ? parseFormGrade(t.grade) : topicInfo.grade,
                subject_id: t.subject_id ? Number(t.subject_id) : topicInfo.subject_id
              });
            }
          }
        }

        if (Array.isArray(item.tasks)) {
          for (const t of item.tasks) {
            if (!t) continue;
            const subTitle = String(t.subtopic_title || t.subtopic || '').trim();
            const subCode = String(t.subtopic_code || '').trim();
            if (subTitle || subCode) {
              normalizedSubtopics.push({
                topic_title: topicInfo.title,
                topic_title_lv: topicInfo.title_lv,
                title: subTitle,
                title_lv: t.subtopic_title_lv ? String(t.subtopic_title_lv).trim() : null,
                code: subCode || null
              });
            }
            normalizedTasks.push({
              ...t,
              topic_title: t.topic_title || topicInfo.title,
              topic_title_lv: t.topic_title_lv || topicInfo.title_lv,
              grade: t.grade !== undefined ? parseFormGrade(t.grade) : topicInfo.grade,
              subject_id: t.subject_id ? Number(t.subject_id) : topicInfo.subject_id
            });
          }
        }
      } else if (Array.isArray(item.tasks)) {
        // Вариант 2: Объект темы со вложенным списком задач tasks: [...]
        const topicInfo = {
          title: String(item.topic_title || item.title || item.name || '').trim(),
          title_lv: item.topic_title_lv || item.title_lv ? String(item.topic_title_lv || item.title_lv).trim() : null,
          grade: parseFormGrade(item.grade),
          subject_id: item.subject_id ? Number(item.subject_id) : null,
          subject_slug: item.subject_slug ? String(item.subject_slug).trim() : null,
          subject_title: item.subject_title ? String(item.subject_title).trim() : null,
          description: item.description ? String(item.description).trim() : null,
          description_lv: item.description_lv ? String(item.description_lv).trim() : null
        };
        if (topicInfo.title) {
          normalizedTopics.push(topicInfo);
        }
        for (const t of item.tasks) {
          if (!t) continue;
          const subTitle = String(t.subtopic_title || t.subtopic || '').trim();
          const subCode = String(t.subtopic_code || '').trim();
          if (subTitle || subCode) {
            normalizedSubtopics.push({
              topic_title: topicInfo.title,
              topic_title_lv: topicInfo.title_lv,
              title: subTitle,
              title_lv: t.subtopic_title_lv ? String(t.subtopic_title_lv).trim() : null,
              code: subCode || null
            });
          }
          normalizedTasks.push({
            ...t,
            topic_title: t.topic_title || topicInfo.title,
            topic_title_lv: t.topic_title_lv || topicInfo.title_lv,
            grade: t.grade !== undefined ? parseFormGrade(t.grade) : topicInfo.grade,
            subject_id: t.subject_id ? Number(t.subject_id) : topicInfo.subject_id
          });
        }
      } else {
        // Вариант 3: Плоская задача со свойством topic_title или topic
        const t = item;
        const topicTitle = String(t.topic_title || t.topic || '').trim();
        if (topicTitle) {
          normalizedTopics.push({
            title: topicTitle,
            title_lv: t.topic_title_lv ? String(t.topic_title_lv).trim() : null,
            grade: parseFormGrade(t.grade),
            subject_id: t.subject_id ? Number(t.subject_id) : null,
            subject_slug: t.subject_slug ? String(t.subject_slug).trim() : null,
            subject_title: t.subject_title ? String(t.subject_title).trim() : null,
            description: null,
            description_lv: null
          });
        }
        const subTitle = String(t.subtopic_title || t.subtopic || '').trim();
        const subCode = String(t.subtopic_code || '').trim();
        if (subTitle || subCode) {
          normalizedSubtopics.push({
            topic_title: topicTitle,
            topic_title_lv: t.topic_title_lv ? String(t.topic_title_lv).trim() : null,
            title: subTitle,
            title_lv: t.subtopic_title_lv ? String(t.subtopic_title_lv).trim() : null,
            code: subCode || null
          });
        }
        normalizedTasks.push(t);
      }
    }

    // Уникальные темы по названию
    const uniqueTopics = [];
    const seenTopics = new Set();
    for (const top of normalizedTopics) {
      const key = top.title.toLowerCase();
      if (key && !seenTopics.has(key)) {
        seenTopics.add(key);
        uniqueTopics.push(top);
      }
    }

    // Уникальные подтемы по коду или (тема + название)
    const uniqueSubtopics = [];
    const seenSubtopics = new Set();
    for (const sub of normalizedSubtopics) {
      const key = (sub.code ? `code:${sub.code}` : `${sub.topic_title}:::${sub.title}`).toLowerCase();
      if ((sub.title || sub.code) && !seenSubtopics.has(key)) {
        seenSubtopics.add(key);
        uniqueSubtopics.push(sub);
      }
    }

    return { uniqueTopics, uniqueSubtopics, tasks: normalizedTasks };
  }

  btnExportTasks?.addEventListener('click', () => { openBulkDialog('export').catch(e => console.error('экспорт:', e)); });
  btnExportCsv?.addEventListener('click', () => { openBulkDialog('export_csv').catch(e => console.error('экспорт csv:', e)); });
  btnImportTasks?.addEventListener('click', () => { openBulkDialog('import').catch(e => console.error('импорт:', e)); });

  /* Автоматическая перенумерация задач (1..N) без пропусков */
  async function handleRenumberTasks() {
    const computeFn = window.MathTasksLib?.computeTaskRenumbering;
    if (!computeFn) return;
    if (btnRenumberTasks?.disabled) return;

    /* Список задач и список работ читаем заново: пока вкладка открыта,
       автопотоки add-tasks и add-papers могли добавить задачи и контрольные.
       Кнопка заблокирована на время загрузки — второй клик не даст второго плана. */
    if (btnRenumberTasks) {
      btnRenumberTasks.disabled = true;
      btnRenumberTasks.textContent = '⏳ Загрузка задач...';
    }
    let fresh = false;
    try {
      // Указатель сам перечитывает список работ (loadPaperTaskIds) — до того, как каталог перерисуется.
      await loadTaskIndex();
      fresh = await loadTasks();
    } finally {
      if (btnRenumberTasks) {
        btnRenumberTasks.disabled = false;
        btnRenumberTasks.textContent = '🔢 Перенумеровать задачи';
      }
    }

    if (!fresh) {
      alert('Список задач не загрузился — перенумерация отменена. Обновите страницу.');
      return;
    }
    if (!tasks || !tasks.length) {
      alert('Список задач пуст.');
      return;
    }
    /* Без списка работ задания контрольных не отличить от задач решебника:
       они получили бы номера в теме. */
    if (!paperTaskIdsReady) {
      alert('Список контрольных не загрузился — перенумерация отменена. Обновите страницу.');
      return;
    }

    const selectedTopicId = Number(taskFilterTopic?.value) || null;
    const targetTopicIds = selectedTopicId ? [selectedTopicId] : [...new Set(tasks.map(t => t.topic_id).filter(Boolean))];

    const itemsToUpdate = [];
    for (const tId of targetTopicIds) {
      const topicTasks = tasks.filter(t => t.topic_id === tId && !isPaperTask(t));
      const plan = computeFn(topicTasks, subtopics);
      for (const item of plan) {
        if (item.changed) itemsToUpdate.push(item);
      }
    }

    if (!itemsToUpdate.length) {
      alert('Все задачи уже упорядочены подряд (1..N), изменений не требуется.');
      return;
    }

    const topicObj = selectedTopicId ? topics.find(t => t.id === selectedTopicId) : null;
    const scopeMsg = topicObj
      ? `задачи темы «${topicObj.title}»`
      : 'задачи во всех темах';

    if (!confirm(`Перенумеровать ${scopeMsg} подряд (1..N)? Будут обновлены позиции у ${itemsToUpdate.length} задач.`)) {
      return;
    }

    if (btnRenumberTasks) {
      btnRenumberTasks.disabled = true;
      btnRenumberTasks.textContent = '⏳ Перенумерация...';
    }

    try {
      let failed = 0;
      for (const item of itemsToUpdate) {
        /* .select('id'): при истёкшей сессии RLS не даёт ошибки, а просто
           ничего не меняет — считаем сохранённым, только если вернулась строка. */
        const { data: changed, error } = await db.from('tasks').update({ position: item.newPosition }).eq('id', item.id).select('id');
        if (error || !Array.isArray(changed) || changed.length !== 1) {
          failed++;
          console.warn('Ошибка обновления задачи:', item.id, error?.message || 'нет прав или сессия истекла');
        } else {
          item.task.position = item.newPosition;
          const inTasks = tasks.find(t => t.id === item.id);
          if (inTasks) inTasks.position = item.newPosition;
          const inIndex = taskIndex.find(t => t.id === item.id);
          if (inIndex) inIndex.position = item.newPosition;
        }
      }
      taskSuccess.textContent = failed
        ? `Перенумеровано задач: ${itemsToUpdate.length - failed} из ${itemsToUpdate.length}; не сохранилось: ${failed} — повторите перенумерацию.`
        : `Успешно перенумеровано задач: ${itemsToUpdate.length}.`;
      renderTaskList();
    } catch (err) {
      taskSuccess.textContent = 'Ошибка перенумерации задач: ' + err.message;
    } finally {
      if (btnRenumberTasks) {
        btnRenumberTasks.disabled = false;
        btnRenumberTasks.textContent = '🔢 Перенумеровать задачи';
      }
    }
  }

  // Через ту же очередь, что и пересчёты после правок: два плана не пишут одну тему разом.
  btnRenumberTasks?.addEventListener('click', () => queueRenumber(handleRenumberTasks));
  bulkDialogClose?.addEventListener('click', () => bulkDialog?.close());
  bulkDialogCancel?.addEventListener('click', () => bulkDialog?.close());

  // Выбор файла .json или .tsv с диска
  const handleBulkFile = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const content = e.target.result;
      openBulkDialog('import');
      bulkDialogTextarea.value = content;
      try {
        const parseFn = window.MathTasksLib?.parseTasksImport || parseMultiTopicJson;
        const result = parseFn(content);
        const isTable = result.format === 'tsv';
        const { uniqueTopics, uniqueSubtopics, tasks: parsedTasks } = result;
        bulkDialogStatus.className = 'bulk-dialog-status success';
        bulkDialogStatus.innerHTML = `📁 Файл <strong>${escapeHtml(file.name)}</strong> (${isTable ? 'Таблица TSV' : 'JSON'}) загружен!<br>` +
          `Обнаружено: тем: <strong>${uniqueTopics.length}</strong>, подтем: <strong>${uniqueSubtopics.length}</strong>, задач: <strong>${parsedTasks.length}</strong>.<br>` +
          `Нажмите <strong>«Выполнить импорт»</strong>, чтобы сохранить данные в Supabase.`;
        bulkDialogStatus.hidden = false;
      } catch (err) {
        bulkDialogStatus.className = 'bulk-dialog-status error';
        bulkDialogStatus.textContent = 'Ошибка синтаксиса в выбранном файле: ' + err.message;
        bulkDialogStatus.hidden = false;
      }
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  };

  bulkFileInput?.addEventListener('change', handleBulkFile);
  bulkDialogFileInput?.addEventListener('change', handleBulkFile);
  btnUploadFileTasks?.addEventListener('click', () => bulkFileInput?.click());
  bulkDialogPickFileBtn?.addEventListener('click', () => {
    if (bulkDialogFileInput) bulkDialogFileInput.click();
    else if (bulkFileInput) bulkFileInput.click();
  });

  // 📚 Руководство по формулам KaTeX / LaTeX
  btnToggleMathGuide?.addEventListener('click', () => {
    if (!mathGuideCard) return;
    mathGuideCard.hidden = !mathGuideCard.hidden;
    if (!mathGuideCard.hidden && typeof window.renderMathInElement === 'function') {
      window.renderMathInElement(mathGuideCard, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false }
        ],
        throwOnError: false
      });
    }
  });

  btnCloseMathGuide?.addEventListener('click', () => {
    if (mathGuideCard) mathGuideCard.hidden = true;
  });

  // Клик по любому образцу кода в руководстве вставляет его в поле условия
  mathGuideCard?.addEventListener('click', e => {
    const codeEl = e.target.closest('code');
    if (!codeEl) return;
    const snippet = codeEl.textContent.trim();
    if (!snippet) return;
    if (conditionInput) {
      const start = conditionInput.selectionStart ?? conditionInput.value.length;
      const end = conditionInput.selectionEnd ?? conditionInput.value.length;
      const val = conditionInput.value;
      const needSpaceBefore = start > 0 && !val.slice(0, start).endsWith(' ') && !val.slice(0, start).endsWith('\n');
      const needSpaceAfter = end < val.length && !val.slice(end).startsWith(' ') && !val.slice(end).startsWith('\n');
      const insertText = (needSpaceBefore ? ' ' : '') + snippet + (needSpaceAfter ? ' ' : ' ');
      conditionInput.value = val.slice(0, start) + insertText + val.slice(end);
      const newPos = start + insertText.length;
      conditionInput.focus();
      conditionInput.setSelectionRange(newPos, newPos);
      updatePreviews();
    }
  });

  // 📄 Карточка образца иерархического JSON рядом с загрузкой файлов
  btnToggleSampleJson?.addEventListener('click', () => {
    if (!jsonSampleCard) return;
    jsonSampleCard.hidden = !jsonSampleCard.hidden;
  });

  btnCloseSampleJson?.addEventListener('click', () => {
    if (jsonSampleCard) jsonSampleCard.hidden = true;
  });

  btnCopySampleJson?.addEventListener('click', async () => {
    const text = jsonSampleCode?.textContent?.trim() || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    const orig = btnCopySampleJson.textContent;
    btnCopySampleJson.textContent = '✓ Скопировано!';
    setTimeout(() => { btnCopySampleJson.textContent = orig; }, 2000);
  });

  btnInsertSampleToDialog?.addEventListener('click', () => {
    const text = jsonSampleCode?.textContent?.trim() || '';
    openBulkDialog('import');
    bulkDialogTextarea.value = text;
    bulkDialogStatus.className = 'bulk-dialog-status success';
    bulkDialogStatus.innerHTML = '📋 Образец иерархического формата JSON вставлен в окно! Нажмите «Импортировать в базу» для добавления.';
    bulkDialogStatus.hidden = false;
  });

  // Шаблон формата с несколькими темами и подтемами
  bulkDialogTemplateBtn?.addEventListener('click', () => {
    const sampleData = [
      {
        "topic_title": "Квадратные уравнения",
        "topic_title_lv": "Kvadrātvienādojumi",
        "grade": 8,
        "subtopics": [
          {
            "title": "Неполные квадратные уравнения",
            "title_lv": "Nepilni kvadrātvienādojumi",
            "code": "8.1.1",
            "tasks": [
              {
                "condition_latex": "Решите уравнение $x^2 - 9 = 0$.",
                "condition_latex_lv": "Atrisiniet vienādojumu $x^2 - 9 = 0$.",
                "answer_latex": "$x = \\pm 3$",
                "answer_latex_lv": "$x = \\pm 3$",
                "solution_latex": "Разложим на множители разность квадратов:\n$$(x - 3)(x + 3) = 0$$\nОткуда $x_1 = 3,\\; x_2 = -3$.",
                "solution_latex_lv": "Sadalām reizinātājos kvadrātu starpību:\n$$(x - 3)(x + 3) = 0$$\nTātad $x_1 = 3,\\; x_2 = -3$.",
                "tags": ["vienadojumi", "algebriskie-parveidojumi"],
                "difficulty": "Лёгкий",
                "is_published": true
              }
            ]
          },
          {
            "title": "Полные квадратные уравнения",
            "title_lv": "Pilni kvadrātvienādojumi",
            "code": "8.1.2",
            "tasks": [
              {
                "condition_latex": "Решите уравнение $x^2 - 5x + 6 = 0$.",
                "condition_latex_lv": "Atrisiniet vienādojumu $x^2 - 5x + 6 = 0$.",
                "answer_latex": "$x_1 = 2,\\; x_2 = 3$",
                "answer_latex_lv": "$x_1 = 2,\\; x_2 = 3$",
                "solution_latex": "По формуле корней через дискриминант:\n$$D = (-5)^2 - 4 \\cdot 1 \\cdot 6 = 25 - 24 = 1$$\n$$x = \\frac{5 \\pm \\sqrt{1}}{2} \\implies x_1 = 2,\\; x_2 = 3$$",
                "solution_latex_lv": "Pēc sakņu formulas ar diskriminantu:\n$$D = (-5)^2 - 4 \\cdot 1 \\cdot 6 = 25 - 24 = 1$$\n$$x = \\frac{5 \\pm \\sqrt{1}}{2} \\implies x_1 = 2,\\; x_2 = 3$$",
                "tags": ["vienadojumi"],
                "difficulty": "Средний",
                "is_published": true
              }
            ]
          }
        ]
      },
      {
        "topic_title": "Теорема Пифагора",
        "topic_title_lv": "Pitagora teorēma",
        "grade": 8,
        "tasks": [
          {
            "subtopic_title": "Прямоугольный треугольник",
            "subtopic_code": "8.2.1",
            "condition_latex": "В прямоугольном треугольнике катеты равны $a = 3\\text{ см}$ и $b = 4\\text{ см}$. Найдите длину гипотенузы $c$.",
            "condition_latex_lv": "Taisnleņķa trijstūrī katetes ir $a = 3\\text{ cm}$ un $b = 4\\text{ cm}$. Aprēķiniet hipotenūzas $c$ garumu.",
            "answer_latex": "$c = 5\\text{ см}$",
            "answer_latex_lv": "$c = 5\\text{ cm}$",
            "solution_latex": "По теореме Пифагора:\n$$c = \\sqrt{a^2 + b^2} = \\sqrt{3^2 + 4^2} = \\sqrt{9 + 16} = \\sqrt{25} = 5\\text{ см}$$",
            "solution_latex_lv": "Pēc Pitagora teorēmas:\n$$c = \\sqrt{a^2 + b^2} = \\sqrt{3^2 + 4^2} = \\sqrt{9 + 16} = \\sqrt{25} = 5\\text{ cm}$$",
            "tags": ["planimetrija", "merijumi"],
            "difficulty": "Лёгкий",
            "is_published": true
          }
        ]
      }
    ];

    openBulkDialog('import');
    bulkDialogTextarea.value = JSON.stringify(sampleData, null, 2);
    const { uniqueTopics, uniqueSubtopics, tasks: parsedTasks } = parseMultiTopicJson(bulkDialogTextarea.value);
    bulkDialogStatus.className = 'bulk-dialog-status';
    bulkDialogStatus.innerHTML = `📋 Образец формата вставлен (тем: <strong>${uniqueTopics.length}</strong>, подтем: <strong>${uniqueSubtopics.length}</strong>, задач: <strong>${parsedTasks.length}</strong>). Нажмите «Импортировать в базу».`;
    bulkDialogStatus.hidden = false;
  });

  // Подсчёт тем, подтем и задач при вводе в поле (JSON / TSV)
  bulkDialogTextarea?.addEventListener('input', () => {
    if (bulkMode !== 'import') return;
    const val = bulkDialogTextarea.value.trim();
    if (!val) {
      bulkDialogStatus.hidden = true;
      return;
    }
    try {
      const parseFn = window.MathTasksLib?.parseTasksImport || parseMultiTopicJson;
      const result = parseFn(val);
      const { uniqueTopics, uniqueSubtopics, tasks: parsedTasks, format } = result;
      if (parsedTasks.length > 0 || uniqueTopics.length > 0) {
        bulkDialogStatus.className = 'bulk-dialog-status';
        const formatBadge = format === 'tsv' ? 'Таблица TSV' : 'JSON';
        bulkDialogStatus.innerHTML = `📊 Обнаружено (<strong>${formatBadge}</strong>): тем: <strong>${uniqueTopics.length}</strong>, подтем: <strong>${uniqueSubtopics.length}</strong>, задач: <strong>${parsedTasks.length}</strong>. Нажмите «Выполнить импорт».`;
        bulkDialogStatus.hidden = false;
      }
    } catch {
      // Игнорируем промежуточные синтаксические ошибки при ручном наборе
    }
  });

  /* 📊 Образец таблицы TSV / Excel / Google Таблиц */
  btnToggleSampleTsv?.addEventListener('click', () => {
    if (!tsvSampleCard) return;
    tsvSampleCard.hidden = !tsvSampleCard.hidden;
  });

  btnCloseSampleTsv?.addEventListener('click', () => {
    if (tsvSampleCard) tsvSampleCard.hidden = true;
  });

  btnCopySampleTsv?.addEventListener('click', async () => {
    const text = tsvSampleCode?.textContent?.trim() || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    const orig = btnCopySampleTsv.textContent;
    btnCopySampleTsv.textContent = '✓ Скопировано!';
    setTimeout(() => { btnCopySampleTsv.textContent = orig; }, 2000);
  });

  const insertTsvSampleToDialog = () => {
    const text = tsvSampleCode?.textContent?.trim() || '';
    openBulkDialog('import');
    bulkDialogTextarea.value = text;
    bulkDialogStatus.className = 'bulk-dialog-status success';
    bulkDialogStatus.innerHTML = '📊 Образец таблицы TSV вставлен в окно! Нажмите «Выполнить импорт» для добавления.';
    bulkDialogStatus.hidden = false;
  };

  btnInsertSampleTsvToDialog?.addEventListener('click', insertTsvSampleToDialog);
  bulkDialogTsvTemplateBtn?.addEventListener('click', insertTsvSampleToDialog);

  /* 🤖 Промпт для ИИ: собирается под выбранные класс, тему и подтему — с
     точными названиями из базы, настоящими номерами подтем и закрытым
     списком тегов (lib.buildTaskPrompt). С общим промптом модель выдумывала
     номера и теги, и импорт отвечал предупреждениями. */
  const aiPromptGrade = document.querySelector('#ai-prompt-grade');
  const aiPromptTopic = document.querySelector('#ai-prompt-topic');
  const aiPromptSubtopic = document.querySelector('#ai-prompt-subtopic');
  const aiPromptCount = document.querySelector('#ai-prompt-count');
  const byPosition = (a, b) => (a.position ?? 0) - (b.position ?? 0);

  /* Темы — с номерами Skola2030 («6.1. …») и в их порядке, как во всей
     админке. Раньше номер собирался из позиции и клеился к названию, в
     котором свой номер уже был: «9. 6.1. Как совокупность…». */
  function fillAiPromptTopics() {
    if (!aiPromptTopic) return;
    const g = parseFormGrade(aiPromptGrade?.value);
    const codes = topicCodeMap();
    const list = sortTopics(topics.filter(t => !g || parseFormGrade(t.grade) === g), codes);
    const prev = aiPromptTopic.value;
    aiPromptTopic.innerHTML = '<option value="">— тема не выбрана —</option>' + list.map(t =>
      `<option value="${t.id}">${escapeHtml(`${g ? '' : gradeText(t.grade) + ' · '}${topicOptionText(t, codes)}`)}</option>`).join('');
    if (list.some(t => String(t.id) === prev)) aiPromptTopic.value = prev;
  }

  function aiPromptTopicSubtopics() {
    const topicId = Number(aiPromptTopic?.value) || null;
    return topicId ? subtopics.filter(s => s.topic_id === topicId).sort(byPosition) : [];
  }

  function fillAiPromptSubtopics() {
    if (!aiPromptSubtopic) return;
    const list = aiPromptTopicSubtopics();
    const prev = aiPromptSubtopic.value;
    aiPromptSubtopic.innerHTML = '<option value="">Все подтемы темы</option>' + list.map(s =>
      `<option value="${s.id}">${escapeHtml(`${s.code ? s.code + ' ' : ''}${s.title}`)}</option>`).join('');
    aiPromptSubtopic.disabled = !list.length;
    if (list.some(s => String(s.id) === prev)) aiPromptSubtopic.value = prev;
  }

  function renderAiPrompt() {
    if (!aiPromptTextarea) return;
    const topic = topics.find(t => t.id === Number(aiPromptTopic?.value)) || null;
    const topicSubs = aiPromptTopicSubtopics();
    const subtopic = topicSubs.find(s => s.id === Number(aiPromptSubtopic?.value)) || null;
    const grade = topic?.grade ?? parseFormGrade(aiPromptGrade?.value) ?? null;
    aiPromptTextarea.value = window.MathTasksLib.buildTaskPrompt({
      grade,
      gradeLabel: grade ? gradeText(grade) : '',
      topic,
      subtopics: topicSubs,
      subtopic,
      count: Number(aiPromptCount?.value) || 30,
      tags: (allTags || []).map(t => t.slug).filter(Boolean)
    });
    // Без темы в промпте остаются заглушки [КЛАСС] и [НАЗВАНИЕ ТЕМЫ] — предупреждаем.
    const warn = document.querySelector('#ai-prompt-warn');
    if (warn) warn.hidden = Boolean(topic);
  }

  function showAiPromptModal() {
    if (!aiPromptDialog) return;
    if (aiPromptGrade && aiPromptGrade.children.length <= 1) fillGradeSelect(aiPromptGrade, 'Все классы и курсы', { numeric: true });
    /* Тема ещё не выбрана — берём ту, с которой сейчас работали: выбранную
       в «Разделах, темах, подтемах» или в редакторе задачи. */
    const contextTopic = aiPromptTopic?.value ? null : topics.find(t => t.id === (catState.topic || Number(topicSelect?.value) || null));
    if (contextTopic && aiPromptGrade) aiPromptGrade.value = toAdminGradeVal(contextTopic.grade);
    fillAiPromptTopics();
    if (contextTopic) aiPromptTopic.value = String(contextTopic.id);
    fillAiPromptSubtopics();
    renderAiPrompt();
    aiPromptDialog.showModal();
  }

  aiPromptGrade?.addEventListener('change', () => { fillAiPromptTopics(); fillAiPromptSubtopics(); renderAiPrompt(); });
  aiPromptTopic?.addEventListener('change', () => { fillAiPromptSubtopics(); renderAiPrompt(); });
  aiPromptSubtopic?.addEventListener('change', renderAiPrompt);
  aiPromptCount?.addEventListener('input', renderAiPrompt);
  btnShowAiPrompt?.addEventListener('click', showAiPromptModal);
  bulkDialogAiPromptBtn?.addEventListener('click', showAiPromptModal);
  aiPromptDialogClose?.addEventListener('click', () => aiPromptDialog?.close());
  aiPromptCloseBtn?.addEventListener('click', () => aiPromptDialog?.close());
  aiPromptCopyBtn?.addEventListener('click', async () => {
    const text = aiPromptTextarea?.value || '';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    const orig = aiPromptCopyBtn.textContent;
    aiPromptCopyBtn.textContent = '✓ Промпт скопирован!';
    setTimeout(() => { aiPromptCopyBtn.textContent = orig; }, 2000);
  });

  /* Образец лежит отдельным файлом, а не строкой в коде: его удобно
     открыть, скачать и держать рядом как справку по полям. */
  document.querySelector('#bulk-dialog-example')?.addEventListener('click', async () => {
    const btn = document.querySelector('#bulk-dialog-example');
    btn.disabled = true;
    try {
      const res = await fetch('/data/task-import-example.json');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      bulkDialogTextarea.value = JSON.stringify(await res.json(), null, 2);
      bulkDialogStatus.className = 'bulk-dialog-status';
      bulkDialogStatus.textContent = 'Образец вставлен. Замените содержимое своими данными и нажмите «Выполнить импорт».';
    } catch (e) {
      bulkDialogStatus.className = 'bulk-dialog-status error';
      bulkDialogStatus.textContent = 'Не удалось загрузить образец: ' + e.message;
    } finally {
      btn.disabled = false;
    }
  });

  bulkDialogCopy?.addEventListener('click', async () => {
    const isCsv = bulkMode === 'export_csv';
    const label = isCsv ? 'Таблица CSV' : 'Текст';
    try {
      await navigator.clipboard.writeText(bulkDialogTextarea.value);
      bulkDialogStatus.className = 'bulk-dialog-status success';
      bulkDialogStatus.textContent = `✓ ${label} скопирован(а) в буфер обмена!`;
      bulkDialogStatus.hidden = false;
    } catch {
      bulkDialogTextarea.select();
      document.execCommand('copy');
      bulkDialogStatus.className = 'bulk-dialog-status success';
      bulkDialogStatus.textContent = `✓ ${label} скопирован(а) в буфер обмена!`;
      bulkDialogStatus.hidden = false;
    }
  });

  /* Сохранение разобранного импорта: недостающие темы и подтемы, задачи,
     чертежи из SVG и кросс-теги. Общая часть окна импорта и мастера на
     экране «Импорт и экспорт». labelOf подписывает задачу в сообщениях:
     окно — «Задача #N», мастер — номером строки файла. */
  async function importParsedItems({ uniqueTopics = [], uniqueSubtopics = [], items = [], parseWarnings = [], publishNow = false, onProgress = null, labelOf = i => `Задача #${i + 1}` }) {
    let createdTopicsCount = 0;
    let createdSubtopicsCount = 0;
    const errors = [];

    // 1. Создаём недостающие темы в Supabase
    for (const top of uniqueTopics) {
      const titleKey = top.title?.toLowerCase().trim();
      const titleLvKey = top.title_lv?.toLowerCase().trim();
      let existing = topics.find(t =>
        (titleKey && t.title?.toLowerCase().trim() === titleKey) ||
        (titleLvKey && t.title_lv?.toLowerCase().trim() === titleLvKey) ||
        (titleKey && t.title_lv?.toLowerCase().trim() === titleKey) ||
        (titleLvKey && t.title?.toLowerCase().trim() === titleLvKey)
      );
      if (!existing) {
        let targetSubjectId = top.subject_id;
        if (!targetSubjectId && (top.subject_slug || top.subject_title)) {
          const foundSubj = resolveSubject(top.subject_slug || top.subject_title, subjects);
          if (foundSubj) targetSubjectId = foundSubj.id;
        }
        if (!targetSubjectId) targetSubjectId = subjects[0]?.id || null;

        const newTopicPayload = sanitizeTopicPayload({
          title: top.title,
          title_lv: top.title_lv || null,
          subject_id: targetSubjectId,
          grade: top.grade,
          /* В конец своего класса, а не нулём: нулевая позиция выпадала из
             нумерации 1..N, и у темы на сайте не было номера. */
          position: nextTopicPosition(top.grade, targetSubjectId, null),
          slug: `${makeSlug(top.title_lv || top.title)}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          description: top.description || null,
          description_lv: top.description_lv || null
        });
        const { data: createdTopic, error: topErr } = await db.from('topics').insert(newTopicPayload).select().single();
        if (!topErr && createdTopic) {
          topics.push(createdTopic);
          createdTopicsCount++;
        } else if (topErr) {
          errors.push(`Не удалось создать тему «${top.title}»: ${topErr.message}`);
        }
      }
    }

    // 1b. Создаём недостающие подтемы в Supabase
    for (const sub of uniqueSubtopics) {
      const parentTopic = topics.find(t =>
        (sub.topic_title && t.title?.toLowerCase().trim() === sub.topic_title.toLowerCase().trim()) ||
        (sub.topic_title_lv && t.title_lv?.toLowerCase().trim() === sub.topic_title_lv.toLowerCase().trim())
      );
      if (!parentTopic) continue;

      const code = sub.code ? String(sub.code).trim() : '';
      const sNeedle = sub.title ? String(sub.title).trim().toLowerCase() : '';
      const sNeedleLv = sub.title_lv ? String(sub.title_lv).trim().toLowerCase() : '';

      let existingSub = subtopics.find(s =>
        s.topic_id === parentTopic.id && (
          (code && String(s.code || '').trim() === code) ||
          (sNeedle && s.title?.toLowerCase().trim() === sNeedle) ||
          (sNeedleLv && s.title_lv?.toLowerCase().trim() === sNeedleLv)
        )
      );

      if (!existingSub && (sub.title || sub.code)) {
        const titleVal = sub.title || sub.code || 'Подтема';
        const newSubPayload = {
          topic_id: parentTopic.id,
          title: titleVal,
          title_lv: sub.title_lv || null,
          code: sub.code || null,
          position: sub.position || (subtopics.filter(s => s.topic_id === parentTopic.id).length + 1),
          slug: `${makeSlug(sub.title_lv || titleVal)}-${Date.now()}-${Math.floor(Math.random() * 1000)}`
        };
        const { data: createdSub, error: subErr } = await db.from('subtopics').insert(newSubPayload).select().single();
        if (!subErr && createdSub) {
          subtopics.push(createdSub);
          createdSubtopicsCount++;
        }
      }
    }

    // 2. Добавляем задачи
    let successCount = 0;
    const warnings = [];
    let withoutTopic = 0;
    let uploadedFigures = 0;
    /* Импорт — непроверенный текст, чаще всего от нейросети. На сайт он
       уходит только по явному флажку, иначе черновиками — в очередь проверки. */
    /* Предупреждения разбора — например, сдвиг столбцов из-за запятой
       в формуле без кавычек — показываем вместе с остальными. */
    warnings.push(...parseWarnings);
    // Опубликованные сразу задачи приходят с номером 0 — после импорта ставим их в конец своих подтем.
    const importPublishedTopics = new Set();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      onProgress?.(i + 1, items.length);
      if (!item.condition_latex) {
        errors.push(`${labelOf(i)}: отсутствует condition_latex`);
        continue;
      }
      if (!String(item.title || '').trim() || window.MathTasksLib?.isGenericTaskTitle?.(item.title)) {
        errors.push(`${labelOf(i)}: нет названия (столбец title) — задача не добавлена`);
        continue;
      }
      let topicId = item.topic_id || null;
      if (!topicId && (item.topic_title || item.topic_title_lv)) {
        const needle = String(item.topic_title || '').trim().toLowerCase();
        const needleLv = String(item.topic_title_lv || '').trim().toLowerCase();
        const foundTopic = topics.find(t =>
          (needle && t.title?.toLowerCase().trim() === needle) ||
          (needleLv && t.title_lv?.toLowerCase().trim() === needleLv) ||
          (needle && t.title_lv?.toLowerCase().trim() === needle) ||
          (needleLv && t.title?.toLowerCase().trim() === needleLv)
        );
        if (foundTopic) topicId = foundTopic.id;
      }

      /* Подтему ищем по номеру («8.8.3») — он уникален и не зависит от того,
         как модель перевела название. Название берём запасным вариантом. */
      let subtopicId = item.subtopic_id || null;
      if (!subtopicId && (item.subtopic_code || item.subtopic_title || item.subtopic_title_lv)) {
        const code = String(item.subtopic_code || '').trim();
        const sNeedle = String(item.subtopic_title || '').trim().toLowerCase();
        const sNeedleLv = String(item.subtopic_title_lv || '').trim().toLowerCase();
        const pool = topicId ? subtopics.filter(s => s.topic_id === topicId) : subtopics;
        const found = pool.find(s => code && String(s.code || '').trim() === code)
          || pool.find(s =>
            (sNeedle && s.title?.toLowerCase().trim() === sNeedle) ||
            (sNeedleLv && s.title_lv?.toLowerCase().trim() === sNeedleLv));
        if (found) subtopicId = found.id;
        else warnings.push(`${labelOf(i)}: подтема «${code || sNeedle || sNeedleLv}» не найдена, задача легла прямо в тему.`);
      }

      if (!topicId) withoutTopic++;
      const taskPos = nextPosition(topicId, null);
      const titleVal = String(item.title).trim();

      /* Чертёж разметкой (condition_svg / solution_svg) сохраняем файлом в
         хранилище и подставляем путь, как при загрузке через форму. Не
         вышло — задача всё равно сохраняется, без рисунка, и об этом
         говорим. Готовый путь в condition_image важнее разметки. */
      const figurePaths = {};
      for (const kind of ['condition', 'solution']) {
        const markup = item[`${kind}_svg`];
        if (!markup || item[`${kind}_image`]) continue;
        const uploaded = await uploadSvgMarkup(kind, markup);
        if (uploaded.path) figurePaths[kind] = uploaded.path;
        else warnings.push(`${labelOf(i)}: чертёж ${kind === 'condition' ? 'условия' : 'решения'} не сохранён — ${uploaded.error}.`);
      }

      const payload = sanitizeTaskPayload({
        subtopic_id: subtopicId,
        title: titleVal,
        title_lv: item.title_lv ? String(item.title_lv).trim() : null,
        condition_latex: String(item.condition_latex).trim(),
        condition_latex_lv: item.condition_latex_lv ? String(item.condition_latex_lv).trim() : null,
        answer_latex: item.answer_latex ? String(item.answer_latex).trim() : null,
        answer_latex_lv: item.answer_latex_lv ? String(item.answer_latex_lv).trim() : null,
        answer_check: item.answer_check ? String(item.answer_check).trim() : null,
        answer_check_lv: item.answer_check_lv ? String(item.answer_check_lv).trim() : null,
        solution_latex: item.solution_latex ? String(item.solution_latex).trim() : null,
        solution_latex_lv: item.solution_latex_lv ? String(item.solution_latex_lv).trim() : null,
        hint_latex: item.hint_latex ? String(item.hint_latex).trim() : null,
        condition_image: figurePaths.condition || (item.condition_image ? String(item.condition_image).trim() : null),
        solution_image: figurePaths.solution || (item.solution_image ? String(item.solution_image).trim() : null),
        hint_latex_lv: item.hint_latex_lv ? String(item.hint_latex_lv).trim() : null,
        difficulty: item.difficulty || 'Средний',
        grade: parseFormGrade(item.grade),
        topic_id: topicId,
        /* Позицию из файла не берём: в наборах она у каждой задачи была
           единицей, и все задачи темы слипались в один номер. Номер внутри
           темы назначаем сами, по порядку добавления. */
        position: taskPos,
        is_published: publishNow && item.is_published !== false
      });

      const { data: insertedTask, error } = await db.from('tasks').insert(payload).select('id').maybeSingle();
      if (error) {
        errors.push(`${labelOf(i)}: ${error.message}`);
        for (const path of Object.values(figurePaths)) await removeFile(path);
      } else {
        successCount++;
        uploadedFigures += Object.keys(figurePaths).length;
        const newTaskId = insertedTask?.id;
        /* Указатель пополняем сразу: по нему видно, что задача уже есть.
           Номер у неё 0 — опубликованным его раздаёт пересчёт после импорта. */
        taskIndex.push({ id: newTaskId, topic_id: payload.topic_id ?? null, subtopic_id: payload.subtopic_id ?? null, position: payload.position, is_published: payload.is_published });
        if (payload.is_published && payload.topic_id) importPublishedTopics.add(payload.topic_id);
        // Привязываем кросс-теги Skola2030 если они переданы в массиве tags
        if (newTaskId && Array.isArray(item.tags) && item.tags.length) {
          if (!tagsReady) {
            warnings.push(`${labelOf(i)}: теги не сохранены — не выполнена миграция 010_cross_tags.sql.`);
          } else try {
            const rawTags = item.tags.map(t => String(t).trim().toLowerCase()).filter(Boolean);
            const matched = [];
            const unknown = [];
            for (const raw of rawTags) {
              const row = allTags.find(t => t.slug?.toLowerCase() === raw || t.title?.toLowerCase() === raw || t.title_lv?.toLowerCase() === raw);
              row ? matched.push(row) : unknown.push(raw);
            }
            /* Словарь тегов закрытый. Молча выбросить непонятый тег — значит
               потерять разметку без единого следа, поэтому говорим об этом. */
            if (unknown.length) {
              warnings.push(`${labelOf(i)}: неизвестные теги — ${unknown.join(', ')}. Допустимые слаги перечислены под полем ввода.`);
            }
            if (matched.length > 3) {
              warnings.push(`${labelOf(i)}: тегов больше трёх, сохранены первые три (${matched.slice(0, 3).map(t => t.slug).join(', ')}).`);
            }
            const tagInserts = matched.slice(0, 3).map(t => ({ task_id: newTaskId, tag_id: t.id }));
            if (tagInserts.length) {
              const { error: tagErr } = await db.from('task_tags').insert(tagInserts);
              if (tagErr) warnings.push(`${labelOf(i)}: теги не сохранены — ${tagErr.message}`);
            }
          } catch (tErr) {
            warnings.push(`${labelOf(i)}: ошибка сохранения тегов — ${tErr.message}`);
          }
        }
      }
    }

    for (const topicId of importPublishedTopics) {
      if (!(await rebalanceTaskPositions(topicId))) {
        warnings.push(`Номера в теме #${topicId} не пересчитаны — нажмите «Перенумеровать задачи».`);
      }
    }

    /* Без темы задача не видна на страницах тем — только в поиске и общем
       списке. Сохраняем, но говорим прямо, а не молча. */
    if (withoutTopic) {
      warnings.unshift(`Задач без темы: ${withoutTopic}. В файле нет столбца темы или её название не совпало ни с одной темой — на страницах тем их не будет.`);
    }

    return { createdTopicsCount, createdSubtopicsCount, successCount, errors, warnings, uploadedFigures };
  }

  bulkDialogSubmit?.addEventListener('click', async () => {
    if (bulkMode === 'export' || bulkMode === 'export_csv') {
      const isCsv = bulkMode === 'export_csv';
      const type = isCsv ? 'text/csv;charset=utf-8;' : 'application/json';
      const ext = isCsv ? 'csv' : 'json';
      const blob = new Blob([bulkDialogTextarea.value], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `math-tasks-export-${new Date().toISOString().slice(0, 10)}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      bulkDialogStatus.className = 'bulk-dialog-status success';
      bulkDialogStatus.textContent = `✓ Файл tasks-export.${ext} сохранён!`;
      bulkDialogStatus.hidden = false;
      return;
    }

    // Режим импорта (JSON / TSV)
    bulkDialogStatus.hidden = true;
    const raw = bulkDialogTextarea.value.trim();
    if (!raw) {
      bulkDialogStatus.className = 'bulk-dialog-status error';
      bulkDialogStatus.textContent = 'Вставьте JSON, TSV или выберите файл для импорта.';
      bulkDialogStatus.hidden = false;
      return;
    }

    let parsedResult;
    try {
      const parseFn = window.MathTasksLib?.parseTasksImport || parseMultiTopicJson;
      parsedResult = parseFn(raw);
    } catch (e) {
      bulkDialogStatus.className = 'bulk-dialog-status error';
      bulkDialogStatus.textContent = 'Ошибка синтаксиса: ' + e.message;
      bulkDialogStatus.hidden = false;
      return;
    }

    const { uniqueTopics, uniqueSubtopics, tasks: items, format } = parsedResult;
    if (!items.length) {
      bulkDialogStatus.className = 'bulk-dialog-status error';
      bulkDialogStatus.textContent = 'В данных не найдено задач для импорта (проверьте формат JSON или TSV).';
      bulkDialogStatus.hidden = false;
      return;
    }

    bulkDialogSubmit.disabled = true;
    bulkDialogSubmit.textContent = 'Импортируем в Supabase…';

    const publishNow = Boolean(document.querySelector('#bulk-dialog-publish')?.checked);
    const { createdTopicsCount, createdSubtopicsCount, successCount, errors, warnings, uploadedFigures } = await importParsedItems({
      uniqueTopics, uniqueSubtopics, items, publishNow,
      parseWarnings: Array.isArray(parsedResult.warnings) ? parsedResult.warnings : []
    });

    bulkDialogSubmit.disabled = false;
    bulkDialogSubmit.textContent = 'Импортировать в базу';

    const draftNote = successCount && !publishNow
      ? '<br>Задачи сохранены <strong>черновиками</strong> и на сайте не видны. Проверьте и опубликуйте их: кнопка «🟡 На проверке» над списком задач.'
      : '';
    const warnBlock = warnings.length
      ? `<br><br><strong>Предупреждения (${warnings.length}):</strong><br>${warnings.slice(0, 12).map(escapeHtml).join('<br>')}${warnings.length > 12 ? '<br>…' : ''}`
      : '';

    if (errors.length) {
      bulkDialogStatus.className = 'bulk-dialog-status ' + (successCount > 0 ? 'warning' : 'error');
      bulkDialogStatus.innerHTML = `Обработано тем: <strong>${uniqueTopics.length}</strong> (создано новых: ${createdTopicsCount}), ` +
        `подтем: <strong>${uniqueSubtopics.length}</strong>` + (createdSubtopicsCount ? ` (создано новых: ${createdSubtopicsCount})` : '') + `.<br>` +
        `Успешно сохранено задач: <strong>${successCount}</strong> из ${items.length}` +
        (uploadedFigures ? `, чертежей: ${uploadedFigures}` : '') + `.<br>` + warnBlock +
        `Ошибки:<br>${errors.map(escapeHtml).join('<br>')}`;
      bulkDialogStatus.hidden = false;
    } else {
      bulkDialogStatus.className = 'bulk-dialog-status success';
      bulkDialogStatus.innerHTML = `🎉 Успешно импортировано! Тем обработано: <strong>${uniqueTopics.length}</strong> (создано новых: ${createdTopicsCount}), ` +
        `подтем: <strong>${uniqueSubtopics.length}</strong>` + (createdSubtopicsCount ? ` (создано новых: ${createdSubtopicsCount})` : '') + `, ` +
        `задач сохранено: <strong>${successCount}</strong> из ${items.length}` +
        (uploadedFigures ? `, чертежей: <strong>${uploadedFigures}</strong>` : '') + '!' + draftNote + warnBlock;
      bulkDialogStatus.hidden = false;
      setTimeout(() => bulkDialog?.close(), 2200);
    }

    await loadCatalog();
    await refreshTasks();
  });

  /* ── Skola2030 Помощник тем и AI Генератор задач ────────────────── */
  const btnApplySkolaSample = document.querySelector('#btn-apply-skola-sample');
  const skolaPresetStatus = document.querySelector('#skola-preset-status');

  const aiGenGrade = document.querySelector('#ai-gen-grade');
  const aiGenTopic = document.querySelector('#ai-gen-topic');
  const aiGenSubtopic = document.querySelector('#ai-gen-subtopic');
  const aiGenDifficulty = document.querySelector('#ai-gen-difficulty');
  const aiGenType = document.querySelector('#ai-gen-type');
  const aiGenContext = document.querySelector('#ai-gen-context');
  const aiGenPrompt = document.querySelector('#ai-gen-prompt');
  const topicListDefer = document.querySelector('#topic-list-defer');
  function setTopicsShown(shown) {
    topicsShown = shown;
    if (topicListDefer) topicListDefer.hidden = shown;
    if (topicList) topicList.hidden = !shown;
    if (topicListCloseTop) topicListCloseTop.hidden = !shown;
    if (shown) renderTopicList();
  }

  function setTasksShown(shown) {
    if (taskListDefer) taskListDefer.hidden = shown;
    if (taskList) taskList.hidden = !shown;
    if (taskListCloseTop) taskListCloseTop.hidden = !shown;
  }

  document.querySelector('#btn-load-topics')?.addEventListener('click', () => setTopicsShown(true));
  document.querySelector('#btn-hide-topics')?.addEventListener('click', () => setTopicsShown(false));
  document.querySelector('#btn-hide-tasks')?.addEventListener('click', () => setTasksShown(false));

  btnLoadTasks?.addEventListener('click', () => ensureTasksLoaded());

  const btnRunAiGenerator = document.querySelector('#btn-run-ai-generator');
  const btnCancelAiGenerator = document.querySelector('#btn-cancel-ai-generator');
  const aiGenStatus = document.querySelector('#ai-gen-status');
  const btnToggleAiSettings = document.querySelector('#btn-toggle-ai-settings');
  const aiSettingsCard = document.querySelector('#ai-settings-card');
  const aiEngineSelect = document.querySelector('#ai-engine-select');

  function updateAiFieldsVisibility() {
    const isGemini = aiEngineSelect?.value === 'gemini';
    const keyHint = document.querySelector('#ai-key-hint');
    if (keyHint) {
      keyHint.textContent = isGemini
        ? 'Gemini работает через сервер сайта: ключ хранится там, вводить его не нужно — достаточно входа администратора.'
        : 'Встроенный генератор создаёт задачи Skola2030 сам, без сети. Переключитесь на Google Gemini, чтобы генерировать нейросетью.';
    }
    // Show/hide Gemini-only fields (context, custom prompt, subtopic, task type)
    document.querySelectorAll('.ai-custom-card').forEach(card => {
      card.style.display = isGemini ? '' : 'none';
    });
    const subtopicField = document.querySelector('#ai-gen-subtopic');
    if (subtopicField) {
      const subtopicLabel = subtopicField.closest('label') || subtopicField.parentElement;
      if (subtopicLabel) subtopicLabel.style.display = isGemini ? '' : 'none';
    }
    const typeField = document.querySelector('#ai-gen-type');
    if (typeField) {
      const typeLabel = typeField.closest('label') || typeField.parentElement;
      if (typeLabel) typeLabel.style.display = isGemini ? '' : 'none';
    }
  }

  function initAiSettings() {
    /* Ключ Gemini теперь в секретах воркера. Сохранённый раньше в браузере
       больше не нужен и лежал бы там открыто — стираем. Кто им пользовался,
       тот работал с Gemini: этот режим и оставляем выбранным. */
    const hadBrowserKey = Boolean(localStorage.getItem('math_tasks_gemini_api_key'));
    localStorage.removeItem('math_tasks_gemini_api_key');
    const savedEngine = localStorage.getItem('math_tasks_ai_engine') || (hadBrowserKey ? 'gemini' : 'builtin');
    if (aiEngineSelect) {
      aiEngineSelect.value = savedEngine;
      aiEngineSelect.addEventListener('change', () => {
        localStorage.setItem('math_tasks_ai_engine', aiEngineSelect.value);
        updateAiFieldsVisibility();
      });
    }

    btnToggleAiSettings?.addEventListener('click', () => {
      if (!aiSettingsCard) return;
      aiSettingsCard.hidden = !aiSettingsCard.hidden;
    });

    updateAiFieldsVisibility();
  }

  initAiSettings();

  let skola2030Catalog = [];

  async function loadSkola2030Catalog() {
    try {
      const res = await fetch('/data/skola2030_topics.json');
      if (res.ok) {
        skola2030Catalog = await res.json();
      }
    } catch (e) {
      console.warn('Не удалось загрузить skola2030_topics.json:', e);
    }
    setupSkolaPresetControls();
    setupAiGeneratorControls();
  }

  /* ── Кастомный rich-dropdown поверх нативного <select> ─────────── */
  function createRichSelect(nativeSelect, opts = {}) {
    if (!nativeSelect) return null;
    const { searchable = false, placeholder = 'Выберите...', renderItem, onSelect } = opts;
    if (nativeSelect._richSelect) {
      nativeSelect._richSelect.destroy();
    }

    nativeSelect.style.display = 'none';
    const wrap = document.createElement('div');
    wrap.className = 'custom-select-wrap';
    nativeSelect.parentNode.insertBefore(wrap, nativeSelect);
    wrap.appendChild(nativeSelect);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';
    trigger.innerHTML = '<span class="custom-select-text">—</span><span class="custom-select-arrow">▾</span>';
    wrap.insertBefore(trigger, nativeSelect);

    const dropdown = document.createElement('div');
    dropdown.className = 'custom-select-dropdown';
    let searchInput = null;
    if (searchable) {
      const searchWrap = document.createElement('div');
      searchWrap.className = 'custom-select-search-wrap';
      searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'custom-select-search';
      searchInput.placeholder = 'Поиск по списку…';
      searchInput.autocomplete = 'off';
      searchWrap.appendChild(searchInput);
      dropdown.appendChild(searchWrap);
    }
    const list = document.createElement('div');
    list.className = 'custom-select-list';
    dropdown.appendChild(list);
    wrap.appendChild(dropdown);

    let isOpen = false;
    let items = [];

    function setTriggerText(value) {
      const textEl = trigger.querySelector('.custom-select-text');
      const opt = items.find(i => String(i.value) === String(value));
      if (opt) {
        textEl.innerHTML = opt.triggerHtml || escapeHtml(opt.main);
      } else {
        const selOpt = nativeSelect.selectedOptions?.[0];
        textEl.textContent = selOpt ? selOpt.textContent : placeholder;
      }
    }

    function buildItems() {
      items = [];
      for (const option of nativeSelect.options) {
        const raw = option.textContent;
        let main = raw, sub = '';
        if (renderItem) {
          const r = renderItem(option.value, raw);
          main = r.main;
          sub = r.sub || '';
          items.push({ value: option.value, main, sub, text: raw, triggerHtml: r.triggerHtml });
        } else {
          items.push({ value: option.value, main, sub, text: raw });
        }
      }
      renderList('');
      setTriggerText(nativeSelect.value);
    }

    function renderList(query) {
      const q = (query || '').toLowerCase().trim();
      const filtered = q
        ? items.filter(i => (i.text && i.text.toLowerCase().includes(q)) || (i.main && i.main.toLowerCase().includes(q)) || (i.sub && i.sub.toLowerCase().includes(q)))
        : items;
      if (!filtered.length) {
        list.innerHTML = '<div class="custom-select-empty">Ничего не найдено</div>';
        return;
      }
      list.innerHTML = filtered.map(i => {
        const activeClass = String(i.value) === String(nativeSelect.value) ? ' active' : '';
        const subHtml = i.sub ? `<span class="custom-select-item-sub">${escapeHtml(i.sub)}</span>` : '';
        return `
          <div class="custom-select-item${activeClass}" data-value="${escapeHtml(String(i.value))}">
            <div class="custom-select-item-content">
              <span class="custom-select-item-main">${escapeHtml(i.main)}</span>
              ${subHtml}
            </div>
            <span class="custom-select-check">✓</span>
          </div>
        `;
      }).join('');
    }

    function open() {
      if (isOpen) return;
      document.querySelectorAll('.custom-select-trigger.open').forEach(t => t.classList.remove('open'));
      document.querySelectorAll('.custom-select-dropdown.open').forEach(d => d.classList.remove('open'));
      isOpen = true;
      trigger.classList.add('open');
      dropdown.classList.add('open');
      if (searchInput) {
        searchInput.value = '';
        renderList('');
        setTimeout(() => searchInput.focus(), 20);
      }
      const activeEl = list.querySelector('.active');
      if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      trigger.classList.remove('open');
      dropdown.classList.remove('open');
    }

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      isOpen ? close() : open();
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => renderList(searchInput.value));
      searchInput.addEventListener('click', e => e.stopPropagation());
    }

    list.addEventListener('click', (e) => {
      const el = e.target.closest('.custom-select-item');
      if (!el) return;
      const val = el.dataset.value;
      nativeSelect.value = val;
      setTriggerText(val);
      close();
      nativeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      if (onSelect) onSelect(val);
    });

    document.addEventListener('click', (e) => {
      if (isOpen && !wrap.contains(e.target)) close();
    });

    const api = {
      refresh() { buildItems(); },
      setValue(val) {
        nativeSelect.value = val;
        setTriggerText(val);
        renderList(searchInput?.value || '');
      },
      destroy() {
        nativeSelect.style.display = '';
        if (wrap.parentNode) {
          wrap.parentNode.insertBefore(nativeSelect, wrap);
          wrap.remove();
        }
        nativeSelect._richSelect = null;
      }
    };
    nativeSelect._richSelect = api;
    buildItems();
    return api;
  }

  function setupSkolaPresetControls() {
    if (!btnApplySkolaSample) return;

    btnApplySkolaSample.addEventListener('click', () => {
      // Подставляем качественный образец темы Skola2030 для удобства заполнения
      const sample = (skola2030Catalog && skola2030Catalog.length > 0)
        ? skola2030Catalog[0]
        : {
            title_ru: 'Линейные уравнения и неравенства с одной переменной',
            title_lv: 'Lineāri vienādojumi un nevienādības ar vienu mainīgo',
            grade: 7,
            subject_slug: 'algebra',
            position: 1,
            description_ru: 'Решение линейных уравнений, числовые промежутки, линейные неравенства.',
            description_lv: 'Lineāru vienādojumu risināšana, skaitļu intervāli, lineāras nevienādības.'
          };

      topicForm.elements.title.value = sample.title_ru || sample.title || '';
      if (topicForm.elements.title_lv) topicForm.elements.title_lv.value = sample.title_lv || '';
      topicForm.elements.grade.value = String(sample.grade ?? 7);

      const matchingSubj = resolveSubject(sample.subject_slug, subjects) || subjects[0];
      if (matchingSubj) topicForm.elements.subject_id.value = String(matchingSubj.id);

      topicForm.elements.position.value = sample.position || 1;
      topicForm.elements.description.value = sample.description_ru || sample.description || '';
      if (topicForm.elements.description_lv) topicForm.elements.description_lv.value = sample.description_lv || '';

      if (skolaPresetStatus) {
        skolaPresetStatus.className = 'skola-preset-status success';
        skolaPresetStatus.textContent = `✨ Образец темы «${sample.title_ru || sample.title}» подставлен в форму! Нажмите «Добавить тему».`;
        skolaPresetStatus.hidden = false;
        setTimeout(() => { skolaPresetStatus.hidden = true; }, 4000);
      }
      topicForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function setupAiGeneratorControls() {
    if (!aiGenGrade || !aiGenTopic) return;
    fillGradeSelect(aiGenGrade, '7 класс', { numeric: true });
    aiGenGrade.value = '7';

    createRichSelect(aiGenGrade, {
      searchable: false,
      renderItem(val, text) {
        const g = parseFormGrade(val);
        let main = text;
        let sub = '';
        if (g !== null && g <= 9) {
          main = `${g}. klase (${g} класс)`;
          sub = g === 9 ? '🎯 Valsts eksāmens (Госэкзамен)' : (g === 3 || g === 6 ? '📋 Diagnostikas darbs' : 'Pamatskola');
        } else if (g === 10) {
          main = 'Vispārīgais līmenis';
          sub = '10. klase / Общий школьный курс';
        } else if (g === 11) {
          main = 'Matemātika I (Optimālais)';
          sub = '11. klase / Оптимальный уровень экзамена';
        } else if (g === 12) {
          main = 'Matemātika II (Augstākais)';
          sub = '12. klase / Высший уровень экзамена';
        }
        return { main, sub, triggerHtml: escapeHtml(main) };
      }
    });

    createRichSelect(aiGenDifficulty, {
      searchable: false,
      renderItem(value) {
        if (value === 'mix') return { main: 'Сбалансированный микс', sub: '45% лёгкий, 35% средний, 20% сложный' };
        if (value === 'Лёгкий') return { main: 'Лёгкий уровень', sub: 'pamata līmenis (базовые понятия и алгоритмы)' };
        if (value === 'Средний') return { main: 'Средний уровень', sub: 'optimālais līmenis (стандартная программа)' };
        if (value === 'Сложный') return { main: 'Сложный уровень', sub: 'padziļinātais līmenis (олимпиадные и комплексные)' };
        return { main: value, sub: '' };
      }
    });

    createRichSelect(aiGenType, {
      searchable: false,
      renderItem(value) {
        if (value === 'Уравнение или пример') return { main: 'Уравнение или пример', sub: 'Алгебра, формулы, тождества и вычисления' };
        if (value === 'Текстовая прикладная задача') return { main: 'Текстовая прикладная задача', sub: 'Жизненный сюжет, движение, проценты, работа' };
        if (value === 'Геометрическая задача') return { main: 'Геометрическая задача', sub: 'Фигуры, углы, площади, стереометрия' };
        return { main: value, sub: '' };
      }
    });

    function refreshAiTopics() {
      const g = parseFormGrade(aiGenGrade.value);
      const catalogTopics = g !== null ? skola2030Catalog.filter(t => t.grade === g) : skola2030Catalog;
      if (catalogTopics.length) {
        aiGenTopic.innerHTML = `<option value="__ALL__">🌐 Все темы класса (Skola2030, равномерно)</option>` +
          catalogTopics.map(t => `<option value="${t.slug}">${escapeHtml(t.title_ru)} (${escapeHtml(t.title_lv)})</option>`).join('');
      } else {
        const dbTopics = g !== null ? topics.filter(t => t.grade === g) : topics;
        aiGenTopic.innerHTML = dbTopics.length
          ? (dbTopics.length > 1 ? `<option value="__ALL__">🌐 Все темы класса (равномерно)</option>` : '') +
            dbTopics.map(t => `<option value="${t.id}">${escapeHtml(t.title)}</option>`).join('')
          : '<option value="">Нет тем</option>';
      }

      createRichSelect(aiGenTopic, {
        searchable: true,
        renderItem(value, text) {
          if (value === '__ALL__') {
            const countTopics = catalogTopics.length || (g !== null ? topics.filter(t => t.grade === g).length : 0);
            return {
              main: '🌐 Все темы класса (Skola2030)',
              sub: `Равномерно распределить по всем ${countTopics} темам`,
              triggerHtml: '<strong>🌐 Все темы класса (Skola2030)</strong>'
            };
          }
          const t = skola2030Catalog.find(c => c.slug === value);
          if (t) {
            return {
              main: t.title_ru,
              sub: t.title_lv,
              triggerHtml: `${escapeHtml(t.title_ru)} <span class="cs-sub">${escapeHtml(t.title_lv)}</span>`
            };
          }
          const dbT = topics.find(t => String(t.id) === value);
          if (dbT) {
            return { main: dbT.title, sub: dbT.title_lv || '', triggerHtml: escapeHtml(dbT.title) };
          }
          return { main: text, sub: '' };
        }
      });

      refreshAiSubtopics();
    }

    function refreshAiSubtopics() {
      if (!aiGenSubtopic) return;
      const slugOrId = aiGenTopic.value;
      if (slugOrId === '__ALL__') {
        aiGenSubtopic.innerHTML = '<option value="">Все темы и навыки класса</option>';
        createRichSelect(aiGenSubtopic, { searchable: false });
        return;
      }
      const topicItem = skola2030Catalog.find(t => t.slug === slugOrId) || topics.find(t => String(t.id) === slugOrId);
      /* Значением делаем номер «7.5.2», а не название: по номеру задача
         потом ложится в нужную подтему базы, как бы модель ни перевела
         текст. Название остаётся видимым и уходит в промпт. */
      const catalogSubs = topicItem?.subtopics || [];
      if (catalogSubs.length) {
        aiGenSubtopic.innerHTML = '<option value="">Все навыки темы</option>' +
          catalogSubs.map(s => `<option value="${escapeHtml(s.num || s.ru)}">${escapeHtml(`${s.num ? s.num + '. ' : ''}${s.ru}`)}</option>`).join('');
      } else {
        aiGenSubtopic.innerHTML = '<option value="">Все навыки темы</option>';
      }

      createRichSelect(aiGenSubtopic, {
        searchable: catalogSubs.length > 4,
        renderItem(value, text) {
          if (!value) return { main: 'Все навыки темы', sub: 'Случайный выбор из программы Skola2030' };
          const s = catalogSubs.find(st => (st.num || st.ru) === value);
          if (s && s.lv) {
            return {
              main: s.ru || text,
              sub: s.lv,
              triggerHtml: `${escapeHtml(s.ru || text)} <span class="cs-sub">${escapeHtml(s.lv)}</span>`
            };
          }
          return { main: text, sub: '' };
        }
      });
    }

    aiGenGrade.addEventListener('change', refreshAiTopics);
    aiGenTopic.addEventListener('change', refreshAiSubtopics);
    refreshAiTopics();

    // Быстрые сюжеты и требования к формулам
    document.querySelectorAll('.ai-preset-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const targetId = chip.closest('.ai-preset-chips')?.dataset.target;
        const targetInput = targetId ? document.getElementById(targetId) : null;
        if (!targetInput) return;
        const textToInsert = chip.dataset.text || chip.textContent.trim();
        const currentVal = targetInput.value.trim();
        if (!currentVal) {
          targetInput.value = textToInsert;
        } else if (!currentVal.includes(textToInsert)) {
          targetInput.value = currentVal + '; ' + textToInsert;
        }
        targetInput.focus();
        chip.classList.add('applied');
        setTimeout(() => chip.classList.remove('applied'), 600);
      });
    });

    document.querySelectorAll('.ai-field-clear-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.target;
        const targetInput = targetId ? document.getElementById(targetId) : null;
        if (targetInput) {
          targetInput.value = '';
          targetInput.focus();
        }
      });
    });


    function getDifficultyForTask(selectedDifficulty, taskIndex, totalCount) {
      if (selectedDifficulty !== 'mix') {
        return selectedDifficulty;
      }
      if (totalCount <= 1) {
        const r = Math.random();
        if (r < 0.45) return 'Лёгкий';
        if (r < 0.80) return 'Средний';
        return 'Сложный';
      }
      // 45% лёгкий, 35% средний, 20% сложный
      const easyCount = Math.max(1, Math.round(totalCount * 0.45));
      const medCount = Math.max(1, Math.round(totalCount * 0.35));
      if (taskIndex < easyCount) return 'Лёгкий';
      if (taskIndex < easyCount + medCount) return 'Средний';
      return 'Сложный';
    }

    /* Отмену держим снаружи обработчика: кнопка «Остановить» живёт
       в другом обработчике и должна дотянуться до идущего цикла. */
    btnCancelAiGenerator?.addEventListener('click', () => {
      aiGenCancelled = true;
      btnCancelAiGenerator.hidden = true;
      aiGenStatus.className = 'ai-gen-status';
      aiGenStatus.innerHTML = '⏹ Останавливаем после текущей задачи…';
    });

    btnRunAiGenerator?.addEventListener('click', async () => {
      const g = parseFormGrade(aiGenGrade.value) || 7;
      const topicSlugOrId = aiGenTopic.value;
      const isAllTopics = topicSlugOrId === '__ALL__';
      const gradeCatalogTopics = skola2030Catalog.filter(t => t.grade === g);
      const gradeDbTopics = topics.filter(t => t.grade === g);

      const topicItem = !isAllTopics
        ? (skola2030Catalog.find(t => t.slug === topicSlugOrId) || topics.find(t => String(t.id) === topicSlugOrId))
        : null;

      const topicTitle = isAllTopics
        ? `Все темы ${g} класса`
        : (topicItem ? (topicItem.title_ru || topicItem.title) : 'Математика');

      const allTopicTitles = isAllTopics
        ? (gradeCatalogTopics.length ? gradeCatalogTopics.map(t => t.title_ru) : gradeDbTopics.map(t => t.title))
        : [topicTitle];

      /* В списке лежит номер подтемы, а модели нужен текст навыка. Номер
         несём отдельно: по нему готовые задачи лягут в нужную подтему. */
      const subtopicCode = isAllTopics ? '' : (aiGenSubtopic?.value || '');
      const subtopicItem = subtopicCode
        ? (topicItem?.subtopics || []).find(s => (s.num || s.ru) === subtopicCode)
        : null;
      const subtopic = subtopicItem ? subtopicItem.ru : (isAllTopics ? '' : subtopicCode);
      const selectedDifficulty = aiGenDifficulty?.value || 'mix';
      const taskType = aiGenType?.value || 'Уравнение';
      const context = (aiGenContext?.value || '').trim();
      const customPrompt = (aiGenPrompt?.value || '').trim();
      const engine = aiEngineSelect?.value || 'builtin';
      const rawCount = Number(aiGenCount?.value) || 1;
      const count = Math.min(Math.max(1, rawCount), 100);

      btnRunAiGenerator.disabled = true;
      aiGenStatus.className = 'ai-gen-status';
      aiGenStatus.innerHTML = `<span>⏳</span> Генерация ${count === 1 ? 'задачи' : `задач (${count} шт.)`}…`;

      const generatedResults = [];
      const failures = [];
      let easyCount = 0;
      let medCount = 0;
      let hardCount = 0;

      try {
        const generator = window.MathTasks.aiGenerator;
        if (!generator) throw new Error('Модуль ai-generator.js не загружен');

        const usingGemini = engine === 'gemini';
        const PACE_MS = usingGemini ? 1500 : 0;
        const sleep = ms => new Promise(r => setTimeout(r, ms));

        aiGenCancelled = false;
        if (btnCancelAiGenerator) btnCancelAiGenerator.hidden = false;

        /* 30 задач за запрос: в потолок ответа модели (65 536 токенов) их
           помещается около 60, а запросов втрое меньше, чем по 10, — реже
           упираемся в минутный лимит бесплатного тарифа. */
        const BATCH_SIZE = usingGemini ? 30 : 10;
        const totalBatches = Math.ceil(count / BATCH_SIZE);

        for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
          if (aiGenCancelled) break;

          const batchCount = Math.min(BATCH_SIZE, count - generatedResults.length);
          if (batchCount <= 0) break;

          // Подбираем темы для этого пакета (если выбраны «Все темы»)
          let batchTopics = allTopicTitles;
          if (isAllTopics && allTopicTitles.length > 2) {
            const startIdx = (batchIdx * 2) % allTopicTitles.length;
            batchTopics = [
              allTopicTitles[startIdx],
              allTopicTitles[(startIdx + 1) % allTopicTitles.length]
            ];
          }

          aiGenStatus.className = 'ai-gen-status';
          aiGenStatus.innerHTML = `<span>⏳</span> Пакет ${batchIdx + 1} из ${totalBatches}: генерация ${generatedResults.length + 1}–${generatedResults.length + batchCount} из ${count} задач…`;

          try {
            const batchTasks = await generator.generateTasksBatch({
              grade: g,
              topicTitle: batchTopics[0] || topicTitle,
              topicsList: batchTopics,
              count: batchCount,
              subtopic,
              subtopicCode,
              difficulty: selectedDifficulty,
              taskType,
              context,
              customPrompt,
              useGemini: usingGemini,
              onRetry: ({ status, attempt, waitMs }) => {
                aiGenStatus.innerHTML = `<span>⏳</span> Пакет ${batchIdx + 1}: модель занята${status ? ` (${status})` : ''}, ждём ${Math.round(waitMs / 1000)} с — попытка ${attempt + 1}…`;
              }
            });

            for (const task of batchTasks) {
              const diff = task.difficulty || 'Средний';
              generatedResults.push({ result: task, difficulty: diff });
              if (diff === 'Лёгкий') easyCount++;
              else if (diff === 'Средний') medCount++;
              else hardCount++;
            }
            /* Недостача без ошибки — обычное дело: модель решила, что
               хватит. Молчать нельзя, иначе «50 из 50» окажется неправдой. */
            for (let k = batchTasks.length; k < batchCount; k++) {
              failures.push({ index: generatedResults.length + k + 1, message: 'модель вернула меньше задач, чем просили' });
            }
          } catch (batchErr) {
            console.warn(`Ошибка в пакете ${batchIdx + 1}:`, batchErr);
            /* Большая пачка, оборванная по длине или по времени, делится
               пополам и запрашивается заново: иначе один сбой терял бы все
               30 задач разом. */
            if (batchCount > 10 && /оборван|не ответила/.test(String(batchErr?.message))) {
              let recovered = 0;
              for (const part of [Math.ceil(batchCount / 2), Math.floor(batchCount / 2)]) {
                if (aiGenCancelled) break;
                try {
                  aiGenStatus.innerHTML = `<span>⏳</span> Пакет ${batchIdx + 1} оборвался — запрашиваем по ${part} задач…`;
                  const partTasks = await generator.generateTasksBatch({
                    grade: g, topicTitle: batchTopics[0] || topicTitle, topicsList: batchTopics, count: part,
                    subtopic, subtopicCode, difficulty: selectedDifficulty, taskType, context, customPrompt,
                    useGemini: usingGemini
                  });
                  for (const task of partTasks) {
                    const diff = task.difficulty || 'Средний';
                    generatedResults.push({ result: task, difficulty: diff });
                    if (diff === 'Лёгкий') easyCount++;
                    else if (diff === 'Средний') medCount++;
                    else hardCount++;
                    recovered++;
                  }
                } catch (partErr) {
                  console.warn(`Половина пакета ${batchIdx + 1} не удалась:`, partErr);
                }
              }
              for (let k = 0; k < batchCount - recovered; k++) {
                failures.push({ index: generatedResults.length + k + 1, message: batchErr.message });
              }
              continue;
            }
            /* Считаем потерянные задачи, а не пачки: иначе сорванный
               пакет из десяти показывался как «не вышло: 1», и итог
               «40 из 50» выглядел необъяснимо. */
            for (let k = 0; k < batchCount; k++) {
              failures.push({ index: generatedResults.length + k + 1, message: batchErr.message });
            }
          }

          if (PACE_MS && batchIdx < totalBatches - 1 && !aiGenCancelled) {
            await sleep(PACE_MS);
          }
        }

        if (btnCancelAiGenerator) btnCancelAiGenerator.hidden = true;

        if (!generatedResults.length) {
          const why = failures.length ? failures[failures.length - 1].message : 'генерация остановлена';
          throw new Error(why);
        }

        // Всё сгенерированное — в колонку «Результат»: там «Редактировать» или «В очередь проверки».
        showAiResults(generatedResults, { g, topicTitle, topicItem, subtopicCode, count, failures, easyCount, medCount, hardCount });
      } catch (err) {
        // Часть задач уже готова — показываем их, а не теряем вместе с ошибкой.
        if (generatedResults.length) {
          showAiResults(generatedResults, { g, topicTitle, topicItem, subtopicCode, count, failures, easyCount, medCount, hardCount, error: err.message });
        } else {
          aiGenStatus.className = 'ai-gen-status error';
          aiGenStatus.textContent = 'Ошибка генерации: ' + err.message;
        }
      } finally {
        btnRunAiGenerator.disabled = false;
        if (btnCancelAiGenerator) btnCancelAiGenerator.hidden = true;
        aiGenCancelled = false;
      }
    });
  }

  /* ── Генератор: колонка «Результат» (макет «Админка Skola2030») ─────
     Сгенерированное сначала показывается здесь, а не уходит сразу в форму
     или в окно импорта. «Редактировать» открывает задачу в редакторе (вместе
     с чертежом), «В очередь проверки» сохраняет оставшиеся черновиками —
     той же функцией, что и мастер импорта. */
  let aiResultItems = [];
  let aiLastSaved = null;

  // Задача генератора → строка импорта. Тему и подтему ищем именно в базе.
  function aiResultToItem(r, difficulty, idx, ctx) {
    const { g, topicTitle, topicItem, subtopicCode } = ctx;
    const clean = s => String(s || '').replace(/^\s*\d+(\.\d+)*\.?\s*/, '').trim().toLowerCase();
    const taskTopicTitle = r.topic_title || topicTitle;
    const catalogHit = skola2030Catalog.find(t => t.title_ru === taskTopicTitle || t.slug === r.topic_slug);
    const selectedTopic = topics.find(t => t.grade === g && (
      (t.slug && topicItem?.slug && t.slug === topicItem.slug) || clean(t.title) === clean(topicTitle)
    )) || (topicItem?.position ? topics.find(t => t.grade === g && t.position === topicItem.position) : null);
    const dbHit = topics.find(t => t.grade === g && clean(t.title) === clean(taskTopicTitle))
      || (catalogHit ? topics.find(t => t.grade === catalogHit.grade && t.position === catalogHit.position) : null)
      || selectedTopic || null;
    const subCode = r.subtopic_code || subtopicCode || null;
    const subHit = subCode && dbHit
      ? subtopics.find(s => s.topic_id === dbHit.id && String(s.code || '') === String(subCode))
      : null;
    return {
      key: `${Date.now()}-${idx}`,
      subtopic_id: subHit?.id || null,
      subtopic_code: subCode,
      title: r.title_ru || r.title || `${taskTopicTitle} #${idx + 1}`,
      title_lv: r.title_lv || null,
      condition_latex: r.condition_latex_ru || r.condition_latex || '',
      condition_latex_lv: r.condition_latex_lv || null,
      answer_latex: r.answer_latex || null,
      answer_latex_lv: r.answer_latex_lv || null,
      answer_check: r.answer_check || null,
      answer_check_lv: r.answer_check_lv || null,
      solution_latex: r.solution_latex_ru || r.solution_latex || null,
      solution_latex_lv: r.solution_latex_lv || null,
      hint_latex: r.hint_latex_ru || r.hint_latex || null,
      hint_latex_lv: r.hint_latex_lv || null,
      condition_svg: r.condition_svg || null,
      solution_svg: r.solution_svg || null,
      difficulty: difficulty || 'Средний',
      grade: g,
      topic_id: dbHit?.id || null,
      topic_title: taskTopicTitle,
      is_published: false
    };
  }

  function showAiResults(results, ctx) {
    aiLastSaved = null;
    aiResultItems = results.map(({ result, difficulty }, idx) => aiResultToItem(result, difficulty, idx, ctx));
    renderAiResults();
    const { count, failures = [], easyCount, medCount, hardCount, error } = ctx;
    const made = aiResultItems.length;
    const failLine = failures.length
      ? ` Не удалось получить ${failures.length}: ${failures.slice(0, 3).map(f => `#${f.index} — ${String(f.message).slice(0, 80)}`).join('; ')}${failures.length > 3 ? '…' : ''}`
      : '';
    aiGenStatus.className = `ai-gen-status${error ? ' error' : (failures.length ? '' : ' success')}`;
    aiGenStatus.textContent = error
      ? `Генерация прервалась: ${error}. Готово ${made} из ${count} — они справа.`
      : `Готово: ${made} из ${count} (лёгких ${easyCount}, средних ${medCount}, сложных ${hardCount}) — результат справа.${failLine}`;
  }

  function renderAiResults() {
    const list = byId('ai-results-list');
    if (!list) return;
    const n = aiResultItems.length;
    const countEl = byId('ai-results-count');
    if (countEl) countEl.textContent = n ? String(n) : '';
    const foot = byId('ai-results-foot');
    if (foot) foot.hidden = !n;
    const queueBtn = byId('ai-results-queue');
    if (queueBtn) queueBtn.textContent = `В очередь проверки (${n})`;
    if (!n) {
      list.innerHTML = aiLastSaved
        ? `<p class="ai-results-empty">Сохранено черновиками: ${aiLastSaved.saved}.<br /><a href="#review">Открыть «Проверку»</a></p>`
        : '<p class="ai-results-empty">Пока ничего не сгенерировано.<br />Заполните настройки слева и нажмите «Сгенерировать».</p>';
      return;
    }
    const codes = topicCodeMap();
    const diffTone = { 'Лёгкий': 'ok', 'Сложный': 'bad' };
    list.innerHTML = aiResultItems.map(item => {
      const topic = topics.find(t => t.id === item.topic_id);
      const sub = item.subtopic_id ? subtopics.find(s => s.id === item.subtopic_id) : null;
      const path = ['черновик', `${item.grade}. klase`, topic ? topicOptionText(topic, codes) : '', sub?.code || ''].filter(Boolean).join(' · ');
      const hasLv = Boolean(String(item.condition_latex_lv || '').trim());
      return `<article class="ai-result" data-ai-key="${item.key}">
        <div class="ai-result-path">${escapeHtml(path)}</div>
        <div class="ai-result-cond multiline"></div>
        <div class="ai-result-meta">
          <span class="adm-chip ${diffTone[item.difficulty] || 'warn'}">${escapeHtml(item.difficulty)}</span>
          <span class="adm-chip ${hasLv ? 'ok' : 'warn'}">${hasLv ? 'RU + LV' : 'только RU'}</span>
          ${item.condition_svg ? '<span class="adm-chip">чертёж</span>' : ''}
          ${topic ? '' : '<span class="adm-chip bad" title="Задача ляжет без темы — поправьте её в редакторе">тема не найдена</span>'}
        </div>
        <div class="ai-result-actions">
          <button type="button" class="adm-btn soft" data-ai-edit="${item.key}">Редактировать</button>
          <button type="button" class="adm-btn text" data-ai-drop="${item.key}" title="Убрать из результата — задача нигде не сохранится">Убрать</button>
        </div>
      </article>`;
    }).join('');
    // Условие — через KaTeX, как увидит посетитель.
    list.querySelectorAll('.ai-result').forEach(card => {
      const item = aiResultItems.find(i => i.key === card.dataset.aiKey);
      renderMath(card.querySelector('.ai-result-cond'), item?.condition_latex || '');
    });
  }

  // «Редактировать»: задача генератора — в форму редактора, чертёж — в поле рисунка.
  async function openAiItemInEditor(item) {
    await discardPendingImages();
    taskForm.reset();
    setTaskMode(null);
    if (taskForm.elements.title) taskForm.elements.title.value = item.title || '';
    if (taskForm.elements.title_lv) taskForm.elements.title_lv.value = item.title_lv || '';
    if (taskGradeSelect) taskGradeSelect.value = toAdminGradeVal(item.grade);
    updateTaskGradeDropdown();
    updateTaskTopicDropdown(item.topic_id ?? '');
    updateSubtopicDropdown(item.subtopic_id ?? '');
    if (taskForm.elements.difficulty) taskForm.elements.difficulty.value = item.difficulty || 'Средний';
    conditionInput.value = item.condition_latex || '';
    if (conditionInputLv) conditionInputLv.value = item.condition_latex_lv || '';
    answerInput.value = item.answer_latex || '';
    if (answerInputLv) answerInputLv.value = item.answer_latex_lv || '';
    if (answerCheckInput) answerCheckInput.value = item.answer_check || '';
    if (answerCheckInputLv) answerCheckInputLv.value = item.answer_check_lv || '';
    solutionInput.value = item.solution_latex || '';
    if (solutionInputLv) solutionInputLv.value = item.solution_latex_lv || '';
    if (hintInput) hintInput.value = item.hint_latex || '';
    if (hintInputLv) hintInputLv.value = item.hint_latex_lv || '';
    if (taskForm.elements.is_published) taskForm.elements.is_published.checked = false;
    updatePreviews();
    updateEditorCrumbs();
    taskSuccess.textContent = '✨ Задача из генератора открыта в редакторе — сохраните её черновиком или опубликуйте.';
    showView('new');
    for (const kind of ['condition', 'solution']) {
      const markup = item[`${kind}_svg`];
      if (!markup) continue;
      const errorElement = document.querySelector(`#${kind}-image-error`);
      const uploaded = await uploadSvgMarkup(kind, markup);
      if (!uploaded.path) {
        if (errorElement) errorElement.textContent = 'Чертёж от генератора не подошёл: ' + uploaded.error;
        continue;
      }
      const previous = images[kind].current;
      images[kind].current = uploaded.path;
      if (previous && previous !== images[kind].saved) await removeFile(previous);
      if (errorElement) errorElement.textContent = '';
      paintImage(kind);
      loadSvgCode(kind, uploaded.path);
    }
  }

  byId('ai-results-list')?.addEventListener('click', async event => {
    const editKey = event.target.closest('[data-ai-edit]')?.dataset.aiEdit;
    const dropKey = event.target.closest('[data-ai-drop]')?.dataset.aiDrop;
    const key = editKey || dropKey;
    if (!key) return;
    const item = aiResultItems.find(i => i.key === key);
    // Открытая в редакторе задача уходит из списка — иначе её легко сохранить дважды.
    aiResultItems = aiResultItems.filter(i => i.key !== key);
    renderAiResults();
    if (editKey && item) await openAiItemInEditor(item);
  });

  byId('ai-results-clear')?.addEventListener('click', () => {
    if (!aiResultItems.length) return;
    if (!confirm(`Убрать все задачи из результата (${aiResultItems.length})? Они нигде не сохранены.`)) return;
    aiResultItems = [];
    aiLastSaved = null;
    renderAiResults();
  });

  byId('ai-results-queue')?.addEventListener('click', async () => {
    if (!aiResultItems.length) return;
    const btn = byId('ai-results-queue');
    const items = aiResultItems.map(({ key, ...rest }) => rest);
    btn.disabled = true;
    let res;
    try {
      res = await importParsedItems({
        items,
        publishNow: false,
        labelOf: i => `Задача ${i + 1}`,
        onProgress: (i, total) => { btn.textContent = `Сохраняем… ${i} из ${total}`; }
      });
    } catch (err) {
      res = { successCount: 0, errors: [err.message], warnings: [] };
    } finally {
      btn.disabled = false;
    }
    const problems = [...(res.errors || []), ...(res.warnings || [])];
    if (res.successCount) {
      aiResultItems = [];
      aiLastSaved = { saved: res.successCount };
    }
    renderAiResults();
    aiGenStatus.className = `ai-gen-status${res.errors?.length ? ' error' : ' success'}`;
    aiGenStatus.textContent = res.successCount
      ? `Сохранено черновиками: ${res.successCount} из ${items.length} — они ждут в «Проверке».${problems.length ? ` Замечания: ${problems.slice(0, 3).join('; ')}${problems.length > 3 ? '…' : ''}` : ''}`
      : `Не сохранено: ${problems.slice(0, 3).join('; ') || 'неизвестная ошибка'}`;
    if (res.successCount) await refreshTasks();
  });

  /* ── Загрузка ─────────────────────────────────────────────────────── */

  async function loadCatalog() {
    const [subjectResult, topicResult, subtopicResult] = await Promise.all([
      db.from('subjects').select('*').order('position').order('title'),
      db.from('topics').select(TOPIC_LIST_COLS).order('position').order('title'),
      /* Подтемы появляются миграцией 020. До неё запрос падает, и админка
         должна работать без третьего уровня, а не отказывать целиком. */
      db.from('subtopics').select('id,topic_id,title,title_lv,code,position').order('position')
    ]);
    /* Колонку tasks.subtopic_id разрешаем к записи только когда таблица
       подтем реально ответила: иначе до миграции 020 сохранение задачи
       упало бы на неизвестной колонке. */
    subtopics = subtopicResult?.error ? [] : (subtopicResult?.data || []);
    if (!subtopicResult?.error) supportedTaskCols.add('subtopic_id');
    if (subtopicSelect) subtopicSelect.title = subtopicResult?.error ? 'Недоступно: не выполнена миграция 020_subtopics.sql' : '';
    if (subjectResult.error || topicResult.error) {
      const message = (subjectResult.error || topicResult.error).message;
      subjectList.innerHTML = `<p class="admin-empty">Не удалось загрузить разделы: ${escapeHtml(message)}. Возможно, не применена миграция 002_subjects.sql.</p>`;
      return;
    }
    subjects = subjectResult.data || [];
    topics = topicResult.data || [];
    if (topics.length > 0 && topics[0]) {
      Object.keys(topics[0]).forEach(k => supportedTopicCols.add(k));
    }
    fillSubtopicTopicSelects();
    renderSubtopics();

    const keepSubject = subjectSelect.value;
    subjectSelect.innerHTML = '<option value="">Без раздела</option>' +
      subjects.map(subject => `<option value="${subject.id}">${escapeHtml(subject.title)}</option>`).join('');
    subjectSelect.value = keepSubject;

    const keepTopic = topicSelect.value;
    topicSelect.innerHTML = '<option value="">Без темы</option>' +
      topics.map(topic => `<option value="${topic.id}">${escapeHtml(topic.title)} (${gradeText(topic.grade)})</option>`).join('');
    topicSelect.value = keepTopic;

    if (!editingTopicId && !topicForm.elements.subject_id.value) {
      topicForm.elements.subject_id.value = String(subjects[0]?.id ?? '');
    }

    if (taskFilterGrade && taskFilterGrade.children.length <= 1) {
      fillGradeSelect(taskFilterGrade, 'Все классы', { numeric: true });
    }
    if (taskFilterTopic) {
      const keepFilterTopic = taskFilterTopic.value;
      taskFilterTopic.innerHTML = '<option value="">Все темы</option>' +
        topics.map(topic => `<option value="${topic.id}">${escapeHtml(topic.title)} (${gradeText(topic.grade)})</option>`).join('');
      taskFilterTopic.value = keepFilterTopic;
    }

    if (topicFilterGrade && topicFilterGrade.children.length <= 1) {
      fillGradeSelect(topicFilterGrade, 'Все классы', { numeric: true });
    }
    if (topicFilterSubject) {
      const keepSubject = topicFilterSubject.value;
      topicFilterSubject.innerHTML = '<option value="">Все разделы</option>' +
        subjects.map(sub => `<option value="${sub.id}">${escapeHtml(sub.title)}</option>`).join('');
      topicFilterSubject.value = keepSubject;
    }

    updateTaskGradeDropdown();
    updateTaskTopicDropdown();
    updateSubtopicDropdown();
    updateFilterTopicDropdown();
    updateFilterSubtopicDropdown();

    if (subtopicFormGrade && subtopicFormGrade.children.length <= 1) {
      fillGradeSelect(subtopicFormGrade, 'Все классы и курсы', { numeric: true });
    }
    if (subtopicFilterGrade && subtopicFilterGrade.children.length <= 1) {
      fillGradeSelect(subtopicFilterGrade, 'Все классы и курсы', { numeric: true });
    }

    renderSubjectList();
    renderTopicList();
    renderTaskList();
    updateEditorCrumbs();
  }

  /* ── Сообщения об ошибках от посетителей (миграция 023) ─────────── */
  const reportSection = document.querySelector('#section-reports');
  const reportList = document.querySelector('#report-list');
  const reportCount = document.querySelector('#reports-count');
  const REPORT_KIND_LABELS = { condition: 'В условии', answer: 'В ответе', solution: 'В решении', figure: 'В чертеже', translation: 'В переводе', other: 'Другое' };
  let reports = [];

  async function loadReports() {
    if (!reportSection || !reportList) return;
    reportSection.hidden = false;
    const { data, error } = await db.from('task_reports')
      .select('id,task_id,kind,message,lang,created_at,tasks(title,position,topic_id,subtopic_id,grade,is_published)')
      .eq('resolved', false)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      /* Таблицы нет, пока не применена миграция: говорим, что сделать,
         а не прячем раздел — иначе о нём просто не узнать. */
      reports = [];
      if (reportCount) reportCount.textContent = '';
      reportList.innerHTML = '<p class="admin-empty">Сообщения пока недоступны: примените миграцию <code>supabase/migrations/023_task_reports.sql</code> в SQL Editor Supabase.</p>';
      return;
    }
    reports = data || [];
    renderReports();
  }

  // «2 дня назад» — когда посетитель написал; точная дата — во всплывающей подсказке.
  function timeAgo(iso) {
    const plural = (n, one, few, many) => {
      const m10 = n % 10, m100 = n % 100;
      if (m100 >= 11 && m100 <= 14) return many;
      if (m10 === 1) return one;
      return m10 >= 2 && m10 <= 4 ? few : many;
    };
    const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (minutes < 1) return 'только что';
    if (minutes < 60) return `${minutes} ${plural(minutes, 'минуту', 'минуты', 'минут')} назад`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} ${plural(hours, 'час', 'часа', 'часов')} назад`;
    const days = Math.round(hours / 24);
    if (days === 1) return 'вчера';
    if (days < 31) return `${days} ${plural(days, 'день', 'дня', 'дней')} назад`;
    return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  /* Последнее закрытое сообщение: 10 секунд его можно вернуть. В таблице
     есть только отметка resolved, поэтому и «Решено», и «Не ошибка»
     закрывают сообщение — «Вернуть» страхует от случайного клика. */
  let lastResolved = null;
  let lastResolvedTimer = null;
  function setLastResolved(value) {
    clearTimeout(lastResolvedTimer);
    lastResolved = value;
    if (value) {
      lastResolvedTimer = setTimeout(() => {
        lastResolved = null;
        renderReports();
      }, 10000);
    }
  }

  /* Карточка на сообщение, как в макете: слева задача и что написал
     посетитель, справа — «Открыть задачу», «Решено», «Не ошибка». */
  function renderReports() {
    updateShellCounts();
    if (reportCount) reportCount.textContent = reports.length ? `(${reports.length})` : '';
    const undo = lastResolved
      ? `<div class="adm-report-undo" role="status"><span>Сообщение по задаче #${lastResolved.report.task_id} закрыто: ${lastResolved.verdict === 'not-error' ? '«не ошибка»' : '«решено»'}.</span><button type="button" class="adm-link-btn" data-report-undo>Вернуть</button></div>`
      : '';
    if (!reports.length) {
      reportList.innerHTML = `${undo}<div class="adm-reports-empty"><div class="adm-reports-empty-title">Открытых сообщений нет</div><p>Посетители отмечают ошибки кнопкой «Нашли ошибку?» на странице задачи.</p></div>`;
      return;
    }
    const codes = topicCodeMap();
    reportList.innerHTML = undo + reports.map(r => {
      const task = r.tasks;
      const topic = task ? topics.find(t => t.id === task.topic_id) : null;
      const sub = task?.subtopic_id ? subtopics.find(s => s.id === task.subtopic_id) : null;
      const grade = parseFormGrade(task?.grade ?? topic?.grade);
      const path = [grade ? `${grade}. klase` : '', topic ? topicOptionText(topic, codes) : '', sub?.code || ''].filter(Boolean).join(' · ');
      const title = task ? (task.title || `Задача ${taskNo({ ...task, id: r.task_id })}`) : 'Задача удалена';
      const meta = [
        timeAgo(r.created_at),
        r.lang ? `страница ${r.lang.toUpperCase()}` : '',
        task && !task.is_published ? (isPaperTask({ ...task, id: r.task_id }) ? 'это задание контрольной' : 'задача сейчас в черновиках') : ''
      ].filter(Boolean).join(' · ');
      const exact = new Date(r.created_at).toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' });
      return `<article class="adm-report">
        <div class="adm-report-main">
          <div class="adm-report-head">
            <span class="adm-report-id">#${r.task_id}</span>
            <span class="adm-report-title">${escapeHtml(title)}</span>
            ${path ? `<span class="adm-report-path">${escapeHtml(path)}</span>` : ''}
          </div>
          <div class="adm-report-text"><span class="adm-report-kind">${escapeHtml(REPORT_KIND_LABELS[r.kind] || r.kind)}</span>${r.message ? escapeHtml(r.message) : '<span class="adm-report-no-text">Посетитель не оставил комментария.</span>'}</div>
          <div class="adm-report-meta" title="${escapeHtml(exact)}">${escapeHtml(meta)}</div>
        </div>
        <div class="adm-report-actions">
          <button type="button" class="adm-btn soft" data-report-open="${r.task_id}"${task ? '' : ' disabled'}>Открыть задачу</button>
          <button type="button" class="adm-btn ok" data-report-resolve="${r.id}" data-verdict="fixed">Решено</button>
          <button type="button" class="adm-btn text" data-report-resolve="${r.id}" data-verdict="not-error">Не ошибка</button>
        </div>
      </article>`;
    }).join('');
  }

  reportList?.addEventListener('click', async event => {
    const openBtn = event.target.closest('[data-report-open]');
    if (openBtn) {
      const full = await fetchFullRow('tasks', openBtn.dataset.reportOpen);
      if (!full) { alert('Задача не найдена — возможно, её удалили.'); return; }
      setTaskMode(full);
      // После сохранения или отмены правки — обратно к сообщениям.
      editorReturnView = { view: 'reports', taskId: full.id };
      showView('new');
      return;
    }
    const resolveBtn = event.target.closest('[data-report-resolve]');
    if (resolveBtn) {
      const id = resolveBtn.dataset.reportResolve;
      resolveBtn.disabled = true;
      const { error } = await db.from('task_reports').update({ resolved: true }).eq('id', id);
      if (error) {
        resolveBtn.disabled = false;
        alert('Не удалось отметить: ' + error.message);
        return;
      }
      const report = reports.find(r => String(r.id) === String(id));
      reports = reports.filter(r => String(r.id) !== String(id));
      setLastResolved(report ? { report, verdict: resolveBtn.dataset.verdict } : null);
      renderReports();
      return;
    }
    if (event.target.closest('[data-report-undo]') && lastResolved) {
      const { report } = lastResolved;
      const { error } = await db.from('task_reports').update({ resolved: false }).eq('id', report.id);
      if (error) { alert('Не удалось вернуть: ' + error.message); return; }
      reports = [report, ...reports].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      setLastResolved(null);
      renderReports();
    }
  });

  /* «На проверке: N» — черновики, которые ждут вычитки. Считается по
     указателю, чтобы счётчик был виден сразу, без загрузки полного списка. */
  const taskReviewChip = document.querySelector('#task-review-chip');
  function updateReviewChip() {
    updateShellCounts();
    if (!taskReviewChip) return;
    const drafts = taskIndex.filter(t => t.is_published === false && !isPaperTask(t)).length;
    taskReviewChip.hidden = !drafts;
    taskReviewChip.textContent = `🟡 На проверке: ${drafts}`;
  }
  taskReviewChip?.addEventListener('click', async () => {
    if (taskFilterStatus) taskFilterStatus.value = 'draft';
    await ensureTasksLoaded();
  });

  async function loadTaskIndex() {
    /* Страницами: одним запросом указатель обрезался бы на тысяче задач, и
       новые задачи получали бы уже занятые номера. */
    const pages = cols => window.MathTasksLib.fetchAllRows(() => db.from('tasks').select(cols).order('id'));
    await loadPaperTaskIds();
    const { data, error } = await pages(TASK_INDEX_COLS);
    if (!error) {
      taskIndex = data || [];
      updateReviewChip();
      refreshPlaceLists();
      return;
    }
    /* Колонка subtopic_id появляется миграцией 020. Без отката весь указатель
       оставался бы пустым, и у каждой темы значилось бы «задач: 0». */
    const retry = await pages('id,topic_id,position,grade');
    taskIndex = retry.error ? [] : (retry.data || []);
    updateReviewChip();
    refreshPlaceLists();
  }

  /* После правки всегда обновляем указатель, а список — только если
     администратор его уже открыл: иначе кнопка теряет смысл. */
  async function refreshTasks() {
    await loadTaskIndex();
    if (tasksLoaded) await loadTasks();
    else renderTopicList();
  }

  async function loadTasks() {
    if (tasksLoadingPromise) return tasksLoadingPromise;
    tasksLoadingPromise = (async () => {
      let selectCols = TASK_LIST_COLS;
      if (multilingualReady) selectCols += ',title_lv,condition_latex_lv,solution_latex_lv';
      if (tagsReady) selectCols += ',task_tags(tags(slug,title,title_lv))';
      /* id в конце порядка — чтобы страницы не теряли и не повторяли задачи
         с одинаковыми темой, номером и временем. */
      const { data, error } = await window.MathTasksLib.fetchAllRows(() => db.from('tasks').select(selectCols)
        .order('topic_id').order('position').order('created_at', { ascending: true }).order('id'));
      if (error) { taskList.innerHTML = `<p class="admin-empty">Не удалось загрузить задачи: ${escapeHtml(error.message)}</p>`; return false; }
      tasks = data || [];
      tasksLoaded = true;
      setTasksShown(true);
      if (tasks.length > 0 && tasks[0]) {
        Object.keys(tasks[0]).forEach(k => supportedTaskCols.add(k));
      }
      renderTaskList();
      renderTopicList();
      return true;
    })().finally(() => {
      tasksLoadingPromise = null;
    });
    return tasksLoadingPromise;
  }

  document.querySelectorAll('[data-sign-out]').forEach(button => button.addEventListener('click', async () => {
    try { if (db) await db.auth.signOut(); } catch {}
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.includes('supabase') || k.includes('auth'))) localStorage.removeItem(k);
      }
    } catch {}
    location.href = 'index.html';
  }));

  let adminAppStarted = false;
  async function startAdminApp() {
    if (adminAppStarted) return;
    adminAppStarted = true;
    try {
      initCollapsibleSections();
      fillGradeSelect(document.querySelector('#topic-grade'), 'Без класса', { numeric: true });
      updateTaskGradeDropdown();
      updateTaskTopicDropdown();
      updateSubtopicDropdown();
      if (subtopicFormGrade) fillGradeSelect(subtopicFormGrade, 'Все классы и курсы', { numeric: true });
      if (subtopicFilterGrade) fillGradeSelect(subtopicFilterGrade, 'Все классы и курсы', { numeric: true });
      setSubjectMode(null);
      setTopicMode(null);
      setTaskMode(null);
      await detectMultilingualColumns();
      await detectHintColumn();
      await detectAnswerCheckColumn();
      markLatvianFieldsUnavailable();
      // Возвращаем режим сортировки, выбранный в прошлый раз.
      const savedSort = loadSort();
      if (taskFilterSort && savedSort.tasks) taskFilterSort.value = savedSort.tasks;
      if (topicFilterSort && savedSort.topics) topicFilterSort.value = savedSort.topics;
      await Promise.all([
        detectTagsSupport(),
        loadSkola2030Catalog(),
        loadCatalog(),
        loadTaskIndex()
      ]);
      renderTopicList();
      // Без await: раздел сообщений не должен задерживать остальную панель.
      loadReports();
      loadOverview();
      activateCurrentView();
    } catch (err) {
      console.error('Ошибка загрузки данных каталога:', err);
    }
  }

  async function initAdminApp() {
    if (!db && !window.SUPABASE_CONFIG?.url) {
      deny('Сервис недоступен: не настроено подключение к Supabase.');
      return;
    }
    let viewer;
    try {
      viewer = await loadViewer();
    } catch (err) {
      console.error('Ошибка проверки пользователя:', err);
      deny('Не удалось связаться с сервером авторизации: ' + (err.message || 'таймаут соединения'), true);
      return;
    }
    const { user, isAdmin, error: viewerErr } = viewer || {};
    if (!user) {
      deny('Войдите с учётной записью администратора:', true);
      return;
    }
    if (!isAdmin) {
      const detail = viewerErr?.message ? ` (${viewerErr.message})` : '';
      deny(`У этого аккаунта (${user.email || ''}) нет прав администратора${detail}. Войдите под аккаунтом администратора:`, true);
      return;
    }

    document.querySelector('#admin-email').textContent = user.email || '';
    gate.hidden = true;
    gate.innerHTML = '';
    content.hidden = false;

    await startAdminApp();
  }

  /* ── Каркас: боковое меню и экраны ─────────────────────────────────
     Админка была одной длинной лентой разделов. Теперь у каждой части
     свой экран, как в макете «Админка Skola2030»: меню слева, наверху
     поиск и «+ Новая задача». Разделы остаются в разметке на своих
     местах и при загрузке переезжают на экраны — их id и обработчики не
     меняются. Экран выбирается адресом (#new, #tasks…): работают «назад»
     в браузере и прямые ссылки. */
  const shell = document.querySelector('.adm-shell');
  const viewEls = {};
  document.querySelectorAll('.adm-view').forEach(el => { viewEls[el.dataset.view] = el; });
  const VIEW_ALIASES = {};
  let currentView = null;
  let pendingTaskLink = null; // номер задачи из ссылки #task-123
  let reviewFilterApplied = false;

  const slot = name => shell?.querySelector(`[data-slot="${name}"]`);
  const viewBody = view => viewEls[view]?.querySelector('.adm-view-body');
  const moveInto = (target, ...nodes) => {
    if (target) nodes.filter(Boolean).forEach(node => target.appendChild(node));
  };

  if (shell) {
    moveInto(viewBody('catalog'), byId('section-subjects'), byId('section-topics'), byId('section-subtopics'));
    // Перенумерация — в шапку экрана: старые панели фильтров под колонками скрыты.
    moveInto(slot('catalog-actions'), byId('btn-renumber-topics'), byId('btn-renumber-subtopics'));
    moveInto(viewBody('ai'), byId('ai-generator-section'));
    // «Настройки AI» жили в шапке раздела, а она на этом экране скрыта — кнопку в шапку экрана.
    moveInto(slot('ai-actions'), byId('btn-toggle-ai-settings'));
    moveInto(viewBody('new'), byId('section-task-form'));
    moveInto(viewBody('reports'), byId('section-reports'));
    moveInto(viewBody('tasks'), byId('section-tasks-database'));
    // Кнопки загрузки, выгрузки, образцы и промпт — из тулбара каталога на экран импорта.
    moveInto(slot('import-tools'), document.querySelector('#task-toolbar .admin-bulk-actions'));
    moveInto(viewBody('import'), byId('tsv-sample-card'), byId('json-sample-card'));
    // Перенумерация — действие каталога, а не импорта.
    moveInto(slot('tasks-actions'), byId('btn-renumber-tasks'));
    // Заголовок формы меняет код («Редактировать задачу №…») — он и есть заголовок экрана.
    const formTitle = byId('task-form-title');
    if (formTitle) {
      formTitle.classList.add('adm-view-title');
      slot('new-title')?.prepend(formTitle);
    }
    moveInto(slot('new-actions'), byId('btn-toggle-math-guide'));
    /* Модальные окна — в конец страницы: внутри скрытого экрана окно
       могло не показаться. */
    [bulkDialog, aiPromptDialog].forEach(dialog => dialog && document.body.appendChild(dialog));
  }

  function showView(view, { push = true } = {}) {
    if (!shell) return;
    /* #task-123 — ссылка из уведомления о сообщении об ошибке: открываем
       задачу в редакторе. Саму задачу грузим после входа, в activateCurrentView. */
    const taskLink = /^task-(\d+)$/.exec(view || '');
    if (taskLink) {
      pendingTaskLink = Number(taskLink[1]);
      view = 'new';
      push = false;
    }
    if (!viewEls[view] && !VIEW_ALIASES[view]) view = 'home';
    const target = VIEW_ALIASES[view] || view;
    for (const [name, el] of Object.entries(viewEls)) el.hidden = name !== target;
    shell.querySelectorAll('[data-view-link]').forEach(link => {
      const on = link.dataset.viewLink === view;
      link.classList.toggle('is-active', on);
      if (on) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    const changed = currentView !== view;
    currentView = view;
    if (push && location.hash !== '#' + view) window.history.pushState(null, '', '#' + view);
    if (changed) window.scrollTo(0, 0);
    activateCurrentView();
  }

  /* До входа ничего не грузим: список, запрошенный без прав админа,
     закешировался бы без черновиков. */
  function activateCurrentView() {
    if (!adminAppStarted || !shell) return;
    if (currentView === 'new' && pendingTaskLink) {
      const id = pendingTaskLink;
      pendingTaskLink = null;
      fetchFullRow('tasks', id).then(full => { if (full) setTaskMode(full); });
      return;
    }
    if (currentView === 'review') {
      loadReviewQueue();
    } else if (currentView === 'tasks') {
      if (reviewFilterApplied && taskFilterStatus?.value === 'draft') taskFilterStatus.value = '';
      reviewFilterApplied = false;
      showTasksThenRender();
    } else if (currentView === 'home') {
      scheduleOverview();
    } else if (currentView === 'papers') {
      loadPapers();
    } else if (currentView === 'results') {
      loadResults();
    }
  }

  /* ── Результаты учеников (миграции 036 и 037, worker/cw.js, cw-review.js) ──
     Строку пишет воркер, когда ученик сдаёт контрольную с ником. Здесь
     учитель проверяет работу как тетрадь: условие, ответ ученика, верный
     ответ и решение, — и сам ставит за задание 0, ½ или 1 балл (функция
     cw_submission_review). Без отметки действует автопроверка. Ученик
     проверку учителя не видит. Удаление — по просьбе ученика или родителя. */
  const cwReview = window.MathTasksCwReview;
  let results = [];
  const resultsOpen = new Set();
  let resultsDeleteArmed = null;
  let resultsCapped = false;
  let resultsReviewReady = true;
  let resultsMode = 'list';
  const resultsTasks = new Map();
  const CW_SVG = (body, extra = '') => `<svg class="adm-cw-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"${extra}>${body}</svg>`;
  const CW_ICON = {
    ok: CW_SVG('<path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
    bad: CW_SVG('<path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    half: CW_SVG('<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor"/>'),
    self: CW_SVG('<path d="M4 14.5V2.5h7.5L10 5.5l1.5 3H4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>')
  };
  const cwGradeFn = (score, total) => window.MathTasksLib.calculateControlWorkGrade(score, total);
  const cwPoints = value => cwReview.formatPoints(value);
  const cwLang = row => (row && row.lang === 'ru' ? 'ru' : 'lv');
  const cwLoc = (task, field, lang) => window.MathTasksLib.getLocalizedText(task, field, lang);

  async function loadResults() {
    const list = byId('results-list');
    if (!list) return;
    const days = Number(byId('results-f-period')?.value) || 30;
    // С начала суток: тот же адрес запроса весь день — без лишних копий в кэше.
    const start = new Date(Date.now() - days * 86400000);
    start.setHours(0, 0, 0, 0);
    const since = start.toISOString();
    // Обещание политики: старше 12 месяцев не храним, даже если сдач давно не было.
    db.from('cw_submissions').delete().lt('created_at', new Date(Date.now() - 365 * 86400000).toISOString()).then(() => {}, () => {});
    const base = 'id,nick,kind,paper_id,topic_id,slug,title,score,total,percent,grade,time_sec,violations,lang,answers,created_at,updated_at';
    const query = cols => db.from('cw_submissions').select(cols)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1000);
    // Колонки проверки учителя появляются миграцией 037; до неё раздел работает без отметок.
    // Задачи могли исправить, пока раздел был открыт: «Обновить» берёт их заново.
    resultsTasks.clear();
    let { data, error } = await query(base + ',review,reviewed_at');
    // 42703 — нет колонки: миграция 037 ещё не применена. Другая ошибка — сбой, а не отсутствие миграции.
    resultsReviewReady = !error;
    if (error && error.code === '42703') ({ data, error } = await query(base));
    if (error) {
      results = [];
      list.innerHTML = error.code === '42P01'
        ? '<p class="adm-empty">Результаты пока недоступны: примените миграцию <code>supabase/migrations/036_cw_submissions.sql</code> в SQL Editor Supabase.</p>'
        : `<p class="adm-empty">Не удалось загрузить результаты: ${escapeHtml(error.message || 'ошибка сети')}. Нажмите «Обновить».</p>`;
      return;
    }
    results = data || [];
    resultsCapped = results.length >= 1000;
    const select = byId('results-f-paper');
    if (select) {
      const chosen = select.value;
      const works = [...new Map(results.map(r => [r.slug, r.title || r.slug])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
      select.innerHTML = '<option value="">все работы</option>'
        + works.map(([slug, title]) => `<option value="${escapeHtml(slug)}">${escapeHtml(title)}</option>`).join('');
      if (works.some(([slug]) => slug === chosen)) select.value = chosen;
    }
    renderResults();
  }

  const resultTime = sec => (Number.isFinite(sec) ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : '—');

  function resultsFiltered() {
    const paper = byId('results-f-paper')?.value || '';
    const nick = (byId('results-f-nick')?.value || '').trim().toLowerCase();
    const state = byId('results-f-state')?.value || '';
    return results.filter(r => {
      if (paper && r.slug !== paper) return false;
      if (nick && !String(r.nick).toLowerCase().includes(nick)) return false;
      if (state === 'unchecked') return !r.reviewed_at;
      if (state === 'self') return (r.answers || []).some(a => cwReview.needsLook(r, a));
      if (state === 'changed') return cwReview.changedAfterReview(r);
      return true;
    });
  }

  // Заголовок строки: итог с учётом баллов учителя и состояние проверки.
  function resultHead(r) {
    const t = cwReview.reviewTotals(r, cwGradeFn);
    const grade = t.grade !== null ? ` · оценка ${t.grade}` : '';
    let chip = '';
    if (resultsReviewReady) {
      if (cwReview.changedAfterReview(r)) chip = '<span class="adm-chip adm-cw-chip is-changed">изменена после проверки</span>';
      else if (r.reviewed_at) chip = '<span class="adm-chip adm-cw-chip is-done">проверено</span>';
      else chip = '<span class="adm-chip adm-cw-chip">не проверено</span>';
    }
    return `${escapeHtml(r.nick)} · ${cwPoints(t.score)} из ${t.total} (${t.percent}%)${grade} ${chip}`;
  }

  function resultMeta(r) {
    const t = cwReview.reviewTotals(r, cwGradeFn);
    const answers = Array.isArray(r.answers) ? r.answers : [];
    const when = new Date(r.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const selfCount = answers.filter(a => a.accepted).length;
    const parts = [escapeHtml(r.title || r.slug), escapeHtml(when), `время ${resultTime(r.time_sec)}`];
    if (r.violations) parts.push(`уходов со страницы: ${r.violations}`);
    if (selfCount) parts.push(`самозачёт: ${selfCount}`);
    if (t.marks) parts.push(`автопроверка: ${r.score} из ${r.total}${r.grade !== null && r.grade !== undefined ? `, оценка ${r.grade}` : ''}`);
    return parts.join(' · ');
  }

  function resultRowHtml(r) {
    const open = resultsOpen.has(r.id);
    const armed = resultsDeleteArmed === r.id;
    return `
      <div class="adm-paper-row adm-result-row" data-result-row="${r.id}">
        <div class="adm-paper-main">
          <strong data-result-head>${resultHead(r)}</strong>
          <span data-result-meta>${resultMeta(r)}</span>
        </div>
        <div class="adm-paper-actions">
          <button type="button" class="adm-btn soft" data-result-open="${r.id}" aria-expanded="${open}">${open ? 'Свернуть' : 'Проверить'}</button>
          <button type="button" class="adm-btn soft" data-result-delete="${r.id}">${armed ? 'Точно удалить?' : 'Удалить'}</button>
        </div>
        <div class="adm-cw-detail" data-result-detail${open ? '' : ' hidden'}></div>
      </div>`;
  }

  // Сводка над списком: сколько сдач, средний итог (с баллами учителя), сколько не проверено.
  function renderResultsNote(shown) {
    const note = byId('results-note');
    if (!note) return;
    if (!shown.length) { note.textContent = ''; return; }
    const avg = Math.round(shown.reduce((sum, r) => sum + cwReview.reviewTotals(r, cwGradeFn).percent, 0) / shown.length);
    const unchecked = resultsReviewReady ? shown.filter(r => !r.reviewed_at).length : 0;
    note.textContent = `сдач: ${shown.length} · средний результат ${avg}%${unchecked ? ` · не проверено: ${unchecked}` : ''}${resultsCapped ? ' · показаны последние 1000, сузьте период' : ''}`;
  }

  function renderResults() {
    const list = byId('results-list');
    if (!list) return;
    const paper = byId('results-f-paper')?.value || '';
    if (!paper) resultsMode = 'list';
    const shown = resultsFiltered();
    renderResultsNote(shown);
    const bulk = byId('results-delete-shown');
    if (bulk) {
      bulk.hidden = !shown.length;
      bulk.textContent = `Удалить показанные: ${shown.length}`;
    }
    const modeBtn = byId('results-mode');
    if (modeBtn) {
      modeBtn.hidden = !paper || !shown.length;
      modeBtn.textContent = resultsMode === 'matrix' ? 'Список сдач' : 'Сводка по заданиям';
    }
    const csvBtn = byId('results-csv');
    if (csvBtn) csvBtn.hidden = !paper || !shown.length;
    const migrate = byId('results-review-note');
    if (migrate) migrate.hidden = resultsReviewReady || !results.length;
    if (!shown.length) {
      list.innerHTML = results.length
        ? '<p class="adm-empty">Под фильтр ничего не подходит.</p>'
        : '<p class="adm-empty">За этот период никто не сдал контрольную с ником. Ученик вписывает ник в поле «Ник для учителя» в начале работы.</p>';
      return;
    }
    if (resultsMode === 'matrix') {
      renderResultsMatrix(list, shown);
      return;
    }
    list.innerHTML = shown.map(resultRowHtml).join('');
    shown.filter(r => resultsOpen.has(r.id)).forEach(r => {
      const rowEl = list.querySelector(`[data-result-row="${r.id}"]`);
      if (rowEl) fillResultDetail(rowEl, r);
    });
  }

  // Полные задачи для разбора: условие, ответ, решение, рисунки — на обоих языках.
  async function loadResultTasks(rows) {
    const ids = [...new Set(rows.flatMap(r => (r.answers || []).map(a => Number(a.task_id))))]
      .filter(id => id && !resultsTasks.has(id));
    if (!ids.length) return;
    const cols = ['id', 'title', 'position', 'is_published', 'condition_latex', 'answer_latex', 'solution_latex', 'condition_image', 'solution_image'];
    if (answerCheckReady) cols.push('answer_check');
    if (multilingualReady) cols.push('title_lv', 'condition_latex_lv', 'answer_latex_lv', 'solution_latex_lv');
    if (multilingualReady && answerCheckReady) cols.push('answer_check_lv');
    const { data, error } = await window.MathTasksLib.fetchByIdChunks(ids,
      chunk => db.from('tasks').select(cols.join(',')).in('id', chunk));
    if (error) return false;
    (data || []).forEach(task => resultsTasks.set(task.id, task));
    // Удалённые задачи запоминаем пустыми, чтобы не спрашивать базу снова.
    ids.forEach(id => { if (!resultsTasks.has(id)) resultsTasks.set(id, null); });
    return true;
  }

  function resultTaskHtml(r, a, index) {
    const lib = window.MathTasksLib;
    const id = Number(a.task_id);
    const task = resultsTasks.get(id) || null;
    const lang = cwLang(r);
    const points = cwReview.taskPoints(r, a);
    const mark = cwReview.teacherMark(r, id);
    const autoPoints = a.ok ? 1 : 0;
    const state = points === 1 ? 'is-ok' : (points === 0 ? 'is-bad' : 'is-half');
    const icon = points === 1 ? CW_ICON.ok : (points === 0 ? CW_ICON.bad : CW_ICON.half);
    const answerText = String(a.answer || '');
    const autoText = a.accepted ? 'засчитано по самозачёту ученика' : (a.ok ? 'верно' : (answerText ? 'неверно' : 'нет ответа'));
    const verdict = mark !== null
      ? `${cwPoints(mark)} из 1 — балл учителя (автопроверка: ${autoText})`
      : `${autoPoints} из 1 — автопроверка: ${autoText}`;
    // Ключ ответа могли исправить после сдачи. Ответ ровно в 80 знаков мог быть обрезан — его не перепроверяем.
    const recheck = task && !a.accepted && Array.from(answerText).length < 80
      ? lib.checkTaskAnswer(answerText, cwLoc(task, 'answer_latex', lang), cwLoc(task, 'answer_check', lang))
      : null;
    const differs = recheck !== null && recheck !== Boolean(a.ok);
    const condImg = task && getTaskImageUrl(task.condition_image);
    const solImg = task && getTaskImageUrl(task.solution_image);
    const hasSolution = task && (String(cwLoc(task, 'solution_latex', lang) || '').trim() || solImg);
    const buttons = resultsReviewReady ? `
          <div class="adm-cw-points" role="group" aria-label="Балл за задание №${index + 1}">
            <span class="adm-cw-label">Балл</span>
            ${cwReview.POINTS.map(v => `<button type="button" class="adm-cw-pt${mark === null && v === autoPoints ? ' is-auto' : ''}" data-cw-mark="${v}" aria-pressed="${mark === v}"${mark === null && v === autoPoints ? ' title="Так считает автопроверка"' : ''}>${v === 0.5 ? '½' : v}</button>`).join('')}
            <button type="button" class="adm-link-btn adm-cw-linkbtn" data-cw-mark="auto"${mark === null ? ' hidden' : ''}>как у автопроверки</button>
          </div>` : '';
    return `
        <li class="adm-cw-task ${state}" data-cw-task="${id}" data-cw-index="${index}">
          <div class="adm-cw-task-head">
            <span class="adm-cw-num">№${index + 1}</span>
            <span class="adm-cw-verdict">${icon}<span>${escapeHtml(verdict)}</span></span>
            ${a.accepted ? `<span class="adm-cw-self">${CW_ICON.self}<span>ученик отметил «Ответ всё же совпал»</span></span>` : ''}
            <a class="adm-cw-link" href="#task-${id}">задача #${id}</a>
          </div>
          ${task ? `<div class="adm-cw-cond multiline" data-cw-math="condition_latex"></div>${condImg ? `<img class="adm-cw-img" src="${escapeHtml(condImg)}" alt="Рисунок к заданию №${index + 1}" loading="lazy" />` : ''}` : '<p class="adm-empty">Задание удалено из базы — видны только ответ ученика и отметка.</p>'}
          <div class="adm-cw-answers">
            <div class="adm-cw-answer is-student"><span class="adm-cw-label">Ответ ученика</span><code>${answerText ? escapeHtml(answerText) : '—'}</code></div>
            ${task ? '<div class="adm-cw-answer is-key"><span class="adm-cw-label">Правильный ответ</span><span class="multiline" data-cw-math="answer_latex"></span></div>' : ''}
          </div>
          ${differs ? `<p class="adm-cw-warn">Автопроверка сейчас решила бы «${recheck ? 'верно' : 'неверно'}»: похоже, ответ задачи исправляли после сдачи.</p>` : ''}
          ${hasSolution ? `<details class="adm-cw-sol"><summary>Решение</summary><div class="multiline" data-cw-math="solution_latex"></div>${solImg ? `<img class="adm-cw-img" src="${escapeHtml(solImg)}" alt="Рисунок к решению №${index + 1}" loading="lazy" />` : ''}</details>` : ''}
          ${buttons}
        </li>`;
  }

  // Формулы — после вставки разметки: текст задачи идёт в renderMath, а не в HTML.
  function fillResultTaskMath(li, r) {
    const task = resultsTasks.get(Number(li.dataset.cwTask));
    if (!task) return;
    li.querySelectorAll('[data-cw-math]').forEach(el => renderMath(el, String(cwLoc(task, el.dataset.cwMath, cwLang(r)) || '')));
  }

  function resultToolbarHtml(r) {
    if (!resultsReviewReady) {
      return '<p class="adm-cw-hint">Чтобы ставить баллы самому, примените миграцию <code>supabase/migrations/037_cw_review.sql</code> в SQL Editor Supabase.</p>';
    }
    const changed = cwReview.changedAfterReview(r);
    return `
      <div class="adm-cw-toolbar">
        <p class="adm-cw-hint">Поставьте 0, ½ или 1, если не согласны с автопроверкой, — итог и оценка пересчитаются. Без отметки задание считается, как решила автопроверка.${changed ? ' Ученик изменил работу после вашей проверки — посмотрите задания с самозачётом.' : ''}</p>
        <span class="adm-cw-status" data-cw-status role="status"></span>
        <button type="button" class="adm-btn soft" data-cw-checked${r.reviewed_at && !changed ? ' hidden' : ''}>Отметить проверенной</button>
        <button type="button" class="adm-btn soft" data-cw-reset${r.reviewed_at ? '' : ' hidden'}>Вернуть автопроверку</button>
      </div>`;
  }

  async function fillResultDetail(rowEl, r) {
    const box = rowEl.querySelector('[data-result-detail]');
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<p class="adm-empty">Загружаем задания…</p>';
    const loaded = await loadResultTasks([r]);
    if (!rowEl.isConnected || !resultsOpen.has(r.id)) return;
    if (loaded === false) {
      box.innerHTML = '<p class="adm-empty">Не удалось загрузить задания. Нажмите «Свернуть» и «Проверить» ещё раз.</p>';
      return;
    }
    const answers = Array.isArray(r.answers) ? r.answers : [];
    box.innerHTML = `${resultToolbarHtml(r)}<ol class="adm-cw-tasks">${answers.map((a, i) => resultTaskHtml(r, a, i)).join('')}</ol>`;
    box.querySelectorAll('[data-cw-task]').forEach(li => fillResultTaskMath(li, r));
  }

  // После отметки — перерисовать одно задание, заголовок и кнопки строки, а не весь список.
  function repaintResultRow(rowEl, r, taskId) {
    const head = rowEl.querySelector('[data-result-head]');
    if (head) head.innerHTML = resultHead(r);
    const meta = rowEl.querySelector('[data-result-meta]');
    if (meta) meta.innerHTML = resultMeta(r);
    const changed = cwReview.changedAfterReview(r);
    const checkedBtn = rowEl.querySelector('[data-cw-checked]');
    if (checkedBtn) checkedBtn.hidden = Boolean(r.reviewed_at) && !changed;
    const resetBtn = rowEl.querySelector('[data-cw-reset]');
    if (resetBtn) resetBtn.hidden = !r.reviewed_at;
    const answers = Array.isArray(r.answers) ? r.answers : [];
    rowEl.querySelectorAll('[data-cw-task]').forEach(li => {
      if (taskId !== null && Number(li.dataset.cwTask) !== taskId) return;
      const index = Number(li.dataset.cwIndex);
      const a = answers[index];
      if (!a) return;
      const open = li.querySelector('details')?.open;
      const holder = document.createElement('ol');
      holder.innerHTML = resultTaskHtml(r, a, index);
      const fresh = holder.firstElementChild;
      if (open && fresh.querySelector('details')) fresh.querySelector('details').open = true;
      li.replaceWith(fresh);
      fillResultTaskMath(fresh, r);
    });
    renderResultsNote(resultsFiltered());
  }

  /* Одно действие учителя (mark / checked / reset). Сервер сливает балл с
     уже стоящими и отказывает (stale), если ученик изменил работу после того,
     как админка её загрузила. Ответ — свежая строка: её и показываем.
     Итог: 'ok' | 'stale' | 'error'. */
  async function saveResultReview(r, action, taskId = null, value = null) {
    const { data, error } = await db.rpc('cw_submission_review', {
      p_id: r.id, p_action: action, p_task: taskId, p_value: value, p_seen: r.updated_at || null
    });
    if (error || !data || typeof data !== 'object') return 'error';
    ['review', 'reviewed_at', 'updated_at', 'answers', 'score', 'percent', 'grade'].forEach(key => {
      if (key in data) r[key] = data[key];
    });
    if (!r.review || typeof r.review !== 'object') r.review = {};
    return data.stale ? 'stale' : 'ok';
  }

  // Строка могла перерисоваться (фильтр, «Обновить»), пока шёл запрос: берём ту, что на экране сейчас.
  const liveResultRow = id => ({
    row: results.find(item => item.id === id) || null,
    el: byId('results-list')?.querySelector(`[data-result-row="${id}"]`) || null
  });
  const resultsSaving = new Set();

  async function runResultAction(rowEl, row, action, taskId = null, value = null) {
    if (resultsSaving.has(row.id)) return;
    resultsSaving.add(row.id);
    // Пока идёт запрос, в этой работе ничего не нажимается: действия идут по одному.
    rowEl.querySelectorAll('[data-cw-mark], [data-cw-checked], [data-cw-reset]').forEach(btn => { btn.disabled = true; });
    const statusEl = rowEl.querySelector('[data-cw-status]');
    if (statusEl) statusEl.textContent = 'Сохраняем…';
    const outcome = await saveResultReview(row, action, taskId, value);
    resultsSaving.delete(row.id);
    const live = liveResultRow(row.id);
    const current = live.row || row;
    if (current !== row && outcome !== 'error') {
      ['review', 'reviewed_at', 'updated_at', 'answers', 'score', 'percent', 'grade'].forEach(key => { current[key] = row[key]; });
    }
    const target = live.el;
    if (!target) return;
    const text = {
      ok: { mark: 'Сохранено', checked: 'Отмечено проверенной', reset: 'Вернули автопроверку' }[action],
      stale: 'Ученик только что изменил работу — показаны свежие ответы, посмотрите ещё раз',
      error: 'Не сохранилось — проверьте вход и попробуйте ещё раз'
    }[outcome];
    if (outcome === 'stale') {
      // Работу могли свернуть, пока шёл запрос: тогда разбор не раскрываем.
      if (resultsOpen.has(row.id)) await fillResultDetail(target, current);
      repaintResultRow(target, current, -1);
    } else if (outcome === 'ok') {
      repaintResultRow(target, current, action === 'mark' ? taskId : null);
    }
    // Запрос закончен — кнопки работы снова нажимаются (перерисованные и так новые).
    target.querySelectorAll('[data-cw-mark], [data-cw-checked], [data-cw-reset]').forEach(btn => { btn.disabled = false; });
    const statusNow = target.querySelector('[data-cw-status]');
    if (statusNow) statusNow.textContent = text;
  }

  /* Сводка по одной работе: строки — ученики, столбцы — задания в порядке
     последней сдачи (порядок ответов = порядок на экране ученика). */
  function renderResultsMatrix(list, shown) {
    const order = (shown[0]?.answers || []).map(a => a.task_id);
    const m = cwReview.buildMatrix(shown, order, cwGradeFn);
    const cell = c => {
      if (!c) return '<td class="is-empty" title="Этого задания у ученика не было"></td>';
      const state = c.points === 1 ? 'is-ok' : (c.points === 0 ? 'is-bad' : 'is-half');
      const title = [c.mark ? 'балл учителя' : 'автопроверка', c.accepted ? 'самозачёт ученика' : ''].filter(Boolean).join(', ');
      return `<td class="${state}${c.mark ? ' is-mark' : ''}${c.accepted ? ' is-self' : ''}" title="${escapeHtml(title)}">${cwPoints(c.points)}</td>`;
    };
    list.innerHTML = `
      <p class="adm-cw-hint">1, ½, 0 — балл за задание. Рамка — балл поставил учитель, точка — ученик сам засчитал ответ. Нижняя строка — сколько процентов баллов набрали все ученики. Нажмите ник, чтобы проверить работу.</p>
      <div class="adm-cw-matrix-wrap">
        <table class="adm-cw-matrix">
          <thead><tr><th scope="col">Ученик</th>${m.columns.map((id, i) => `<th scope="col"><a href="#task-${id}" title="задача #${id}">№${i + 1}</a></th>`).join('')}<th scope="col">Итог</th><th scope="col">Оценка</th></tr></thead>
          <tbody>${m.lines.map(({ row, cells, totals }) => `
            <tr${row.reviewed_at ? ' class="is-reviewed"' : ''}>
              <th scope="row"><button type="button" class="adm-link-btn adm-cw-linkbtn" data-result-goto="${row.id}">${escapeHtml(row.nick)}</button></th>
              ${cells.map(cell).join('')}
              <td class="adm-cw-total">${cwPoints(totals.score)} / ${totals.total} (${totals.percent}%)</td>
              <td class="adm-cw-total">${totals.grade === null ? '—' : totals.grade}</td>
            </tr>`).join('')}
          </tbody>
          <tfoot><tr><th scope="row">Решили, %</th>${m.solved.map(p => `<td class="${p === null ? '' : (p < 50 ? 'is-weak' : '')}">${p === null ? '' : p}</td>`).join('')}<td></td><td></td></tr></tfoot>
        </table>
      </div>`;
  }

  function downloadResultsCsv() {
    const shown = resultsFiltered();
    const paper = byId('results-f-paper')?.value || '';
    if (!paper || !shown.length) return;
    const order = (shown[0]?.answers || []).map(a => a.task_id);
    const csv = cwReview.matrixCsv(cwReview.buildMatrix(shown, order, cwGradeFn));
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `rezultati-${paper}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  byId('results-list')?.addEventListener('click', async event => {
    const gotoBtn = event.target.closest('[data-result-goto]');
    if (gotoBtn) {
      const id = Number(gotoBtn.dataset.resultGoto);
      resultsMode = 'list';
      resultsOpen.add(id);
      renderResults();
      byId('results-list')?.querySelector(`[data-result-row="${id}"]`)?.scrollIntoView({ block: 'start' });
      return;
    }
    const rowEl = event.target.closest('[data-result-row]');
    const row = rowEl ? results.find(r => r.id === Number(rowEl.dataset.resultRow)) : null;

    const markBtn = event.target.closest('[data-cw-mark]');
    if (markBtn && row && resultsReviewReady) {
      const taskId = Number(markBtn.closest('[data-cw-task]')?.dataset.cwTask);
      if (!taskId) return;
      const raw = markBtn.dataset.cwMark;
      const value = raw === 'auto' ? null : Number(raw);
      if (value === cwReview.teacherMark(row, taskId)) return;
      await runResultAction(rowEl, row, 'mark', taskId, value);
      return;
    }
    if (event.target.closest('[data-cw-checked]') && row && resultsReviewReady) {
      await runResultAction(rowEl, row, 'checked');
      return;
    }
    if (event.target.closest('[data-cw-reset]') && row && resultsReviewReady) {
      if (cwReview.reviewTotals(row, cwGradeFn).marks && !confirm('Убрать все ваши баллы в этой работе и вернуть автопроверку?')) return;
      await runResultAction(rowEl, row, 'reset');
      return;
    }

    const openBtn = event.target.closest('[data-result-open]');
    if (openBtn && row) {
      const box = rowEl.querySelector('[data-result-detail]');
      if (resultsOpen.has(row.id)) {
        resultsOpen.delete(row.id);
        if (box) { box.hidden = true; box.innerHTML = ''; }
        openBtn.textContent = 'Проверить';
        openBtn.setAttribute('aria-expanded', 'false');
      } else {
        resultsOpen.add(row.id);
        openBtn.textContent = 'Свернуть';
        openBtn.setAttribute('aria-expanded', 'true');
        await fillResultDetail(rowEl, row);
      }
      return;
    }
    const delBtn = event.target.closest('[data-result-delete]');
    if (delBtn) {
      const id = Number(delBtn.dataset.resultDelete);
      if (resultsDeleteArmed !== id) {
        const previous = byId('results-list')?.querySelector(`[data-result-delete="${resultsDeleteArmed}"]`);
        if (previous) previous.textContent = 'Удалить';
        resultsDeleteArmed = id;
        delBtn.textContent = 'Точно удалить?';
        return;
      }
      resultsDeleteArmed = null;
      const { error } = await db.from('cw_submissions').delete().eq('id', id);
      if (error) {
        delBtn.textContent = 'Не удалилось';
        return;
      }
      results = results.filter(r => r.id !== id);
      resultsOpen.delete(id);
      renderResults();
    }
  });
  // Удалить всё, что под фильтром (например, мусор под одним ником), — после подтверждения.
  byId('results-delete-shown')?.addEventListener('click', async event => {
    const btn = event.currentTarget;
    const ids = resultsFiltered().map(r => r.id);
    if (!ids.length) return;
    if (!confirm(`Удалить результаты: ${ids.length}? Вернуть их нельзя — в резервные копии они не входят.`)) return;
    btn.disabled = true;
    const gone = new Set();
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const { error } = await db.from('cw_submissions').delete().in('id', chunk);
      if (error) break;
      chunk.forEach(id => gone.add(id));
    }
    btn.disabled = false;
    if (gone.size < ids.length) {
      results = results.filter(r => !gone.has(r.id));
      renderResults();
      btn.textContent = `Не удалилось: ${ids.length - gone.size}`;
      return;
    }
    await loadResults();
  });
  byId('results-f-paper')?.addEventListener('change', renderResults);
  byId('results-f-nick')?.addEventListener('input', renderResults);
  byId('results-f-state')?.addEventListener('change', renderResults);
  byId('results-f-period')?.addEventListener('change', loadResults);
  byId('results-reload')?.addEventListener('click', loadResults);
  byId('results-mode')?.addEventListener('click', () => {
    resultsMode = resultsMode === 'matrix' ? 'list' : 'matrix';
    renderResults();
  });
  byId('results-csv')?.addEventListener('click', downloadResultsCsv);

  /* ── Работы: контрольные и экзамены ────────────────────────────────
     Собранная вручную работа: какие задания, в каком порядке, сколько
     времени и на сколько частей. Задания берутся из решебника, клонируются
     с правкой или пишутся здесь же. Своё задание сохраняется черновиком:
     в решебник оно не попадёт, ученик увидит его только внутри работы.
     Пока опубликованной работы нет, сайт собирает её сам — из задач темы
     или уровня. */
  const PAPER_LEVELS = [
    ['pamat', 'Основная школа (9 класс)'],
    ['visp', 'Vispārīgais līmenis'],
    ['opt', 'Optimālais (Matemātika I)'],
    ['augst', 'Augstākais (Matemātika II)']
  ];
  // Сколько заданий добирать автоматически: у контрольной — как у сайта.
  // Как в EXAM_KINDS (public/lib.js): формат VISC 2026./2027. m. g.
  const PAPER_TARGET = { cw: 5, pamat: 27, visp: 27, opt: 34, augst: 32 };
  const PAPER_DEFAULT_PARTS = { pamat: '105 + 75', visp: '135 + 105', opt: '135 + 105', augst: '135 + 120' };
  const paperView = document.querySelector('.adm-view[data-view="papers"]');
  let papers = [];
  let paperTab = 'cw';
  let paperStatus = '';            // '' — все, 'live' — на сайте, 'off' — сняты
  const paperOpen = new Set();     // работы, у которых раскрыт список заданий
  let paperDraft = null;
  let paperFound = new Map();
  let paperSearchTimer = null;

  const paperLevelName = level => (PAPER_LEVELS.find(([key]) => key === level) || [null, level || '—'])[1];
  const paperGradeName = grade => (grade >= 10
    ? (['Vispārīgais', 'Matemātika I', 'Matemātika II'][grade - 10] || grade + ' курс')
    : grade + ' класс');
  const paperTopicName = topicId => {
    const topic = topics.find(item => item.id === Number(topicId));
    if (!topic) return 'тема #' + topicId;
    return (topic.grade ? topic.grade + ' кл · ' : '') + (topic.title || 'без названия');
  };
  const paperTopicIds = paper => {
    const linked = (paper.exam_paper_topics || []).map(row => Number(row.topic_id));
    if (linked.length) return linked;
    return paper.topic_id ? [Number(paper.topic_id)] : [];
  };
  const paperTargetName = paper => (paper.kind === 'cw'
    ? (paperTopicIds(paper).map(paperTopicName).join(' + ') || 'темы не выбраны')
    : paperLevelName(paper.level));
  const paperNote = text => {
    const note = byId('paper-save-note');
    if (note) note.textContent = text || '';
  };
  const paperPickerNote = text => {
    const note = byId('paper-picker-note');
    if (note) note.textContent = text || '';
  };
  const paperTaskNote = text => {
    const note = byId('paper-task-note');
    if (note) note.textContent = text || '';
  };
  const taskLine = task => {
    if (!task) return 'задача удалена';
    const topic = topics.find(item => item.id === task.topic_id);
    const where = topic ? (topic.title || '') : '';
    const text = String(task.condition_latex || task.title || '').replace(/\s+/g, ' ').slice(0, 80);
    // Номер в теме — только у опубликованных задач решебника.
    const numbered = Number(task.position) > 0 && task.is_published !== false;
    return (numbered ? '№' + task.position + ' · ' : '') + (where ? where + ' · ' : '') + text;
  };
  /* Задача без автопроверки в работе всегда считалась бы ошибкой, а
     черновик виден только внутри работы — про то и другое честно пишем. */
  const taskFlags = task => {
    const lib = window.MathTasksLib;
    const flags = [];
    // Своё задание работы — задание контрольной, а не черновик решебника: его не помечаем.
    if (task && task.is_published === false && !isPaperTask(task)) flags.push('черновик');
    if (task && !lib.isTaskAutoCheckable(task.answer_latex, task.answer_check)) flags.push('без автопроверки');
    if (task && task.difficulty) flags.push(String(task.difficulty).toLowerCase());
    return flags;
  };
  // Латышские колонки и варианты ответа появляются миграциями 007 и 024.
  const paperTaskCols = () => {
    const cols = ['id', 'title', 'position', 'topic_id', 'subtopic_id', 'grade', 'difficulty', 'is_published', 'condition_latex', 'answer_latex', 'solution_latex'];
    if (answerCheckReady) cols.push('answer_check');
    if (multilingualReady) cols.push('condition_latex_lv', 'answer_latex_lv');
    return cols.join(',');
  };

  async function loadPapers() {
    const list = byId('paper-list');
    if (!list) return;
    const { data, error } = await db.from('exam_papers')
      .select('id,slug,title,title_lv,kind,level,topic_id,minutes,parts,is_published,exam_paper_items(task_id,part,position),exam_paper_topics(topic_id)')
      .order('id');
    if (error) {
      /* Таблиц ещё нет: говорим, что сделать, а не прячем экран — иначе о
         нём просто не узнать. */
      papers = [];
      list.innerHTML = '<p class="adm-empty">Работы пока недоступны: примените миграции <code>supabase/migrations/025_exam_papers.sql</code> и <code>026_paper_topics.sql</code> в SQL Editor Supabase.</p>';
      return;
    }
    papers = data || [];
    renderPapers();
  }

  function setPaperTab(kind) {
    paperTab = kind === 'exam' ? 'exam' : 'cw';
    paperView?.querySelectorAll('[data-paper-tab]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.paperTab === paperTab);
    });
    const title = byId('paper-list-title');
    if (title) title.textContent = paperTab === 'cw' ? 'Контрольные работы' : 'Экзамены';
    const note = byId('paper-list-note');
    if (note) {
      note.textContent = paperTab === 'cw'
        ? 'опубликованная работа заменяет автоматическую на странице темы'
        : 'опубликованный экзамен виден на странице «Экзамены» рядом со случайным вариантом';
    }
    const newBtn = byId('paper-new');
    if (newBtn) newBtn.textContent = paperTab === 'cw' ? '+ Новая контрольная' : '+ Новый экзамен';
    if (paperDraft && paperDraft.kind !== paperTab) closePaperEditor();
    renderPapers();
  }

  // Класс контрольной — по её темам (у exam_papers колонки класса нет); экзамен — по уровню.
  const paperGrade = paper => {
    const grades = paperTopicIds(paper).map(id => Number(topics.find(t => t.id === id)?.grade)).filter(Boolean);
    return grades.length ? Math.min(...grades) : 0;
  };
  const paperGroupName = paper => paper.kind === 'cw'
    ? (paperGrade(paper) ? paperGradeName(paperGrade(paper)) : 'Без темы')
    : paperLevelName(paper.level);
  // «Kontroldarbs: Statistika (A variants)» → вариант A
  const paperVariant = paper => (String(paper.title || '').match(/\(([A-ZĀ-Ž])\s+variants?\)|(?:^|\s)вариант\s+([A-ZА-Я])(?=$|[\s)])/i) || []).slice(1).find(Boolean) || '';
  const paperStatusOk = paper => paperStatus === 'live' ? paper.is_published : paperStatus === 'off' ? !paper.is_published : true;

  function renderPapers() {
    const list = byId('paper-list');
    if (!list) return;
    const counts = { cw: 0, exam: 0 };
    papers.forEach(paper => { counts[paper.kind === 'cw' ? 'cw' : 'exam'] += 1; });
    paperView?.querySelectorAll('[data-paper-count]').forEach(el => {
      el.textContent = counts[el.dataset.paperCount] || '';
    });
    const navCount = byId('adm-count-papers');
    if (navCount) navCount.textContent = papers.length ? String(papers.filter(p => p.is_published).length) : '';
    const ofTab = papers.filter(paper => (paper.kind === 'cw' ? 'cw' : 'exam') === paperTab);
    paperView?.querySelectorAll('[data-paper-status]').forEach(btn => {
      const on = btn.dataset.paperStatus === paperStatus;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
      const n = btn.querySelector('.adm-seg-n');
      const st = btn.dataset.paperStatus;
      if (n) n.textContent = String(ofTab.filter(p => st === 'live' ? p.is_published : st === 'off' ? !p.is_published : true).length);
    });
    const shown = ofTab.filter(paperStatusOk);
    if (!shown.length) {
      list.innerHTML = paperStatus
        ? '<p class="adm-empty">Таких работ нет.</p>'
        : paperTab === 'cw'
          ? '<p class="adm-empty">Контрольных пока нет. Сайт собирает контрольную темы сам, пока здесь пусто.</p>'
          : '<p class="adm-empty">Экзаменов пока нет. Сайт собирает случайный вариант уровня сам, пока здесь пусто.</p>';
      return;
    }
    const base = paperTab === 'cw' ? '/control-work/' : '/exam/';
    // Группы: класс (или уровень экзамена), внутри — по названию, варианты A/B/C подряд.
    const sorted = shown.slice().sort((a, b) => (paperGrade(a) || 99) - (paperGrade(b) || 99)
      || paperGroupName(a).localeCompare(paperGroupName(b))
      || String(a.title || '').localeCompare(String(b.title || ''), 'lv'));
    let group = null;
    list.innerHTML = sorted.map(paper => {
      const name = paperGroupName(paper);
      const head = name !== group ? `<h3 class="adm-paper-group">${escapeHtml(name)}</h3>` : '';
      group = name;
      const n = (paper.exam_paper_items || []).length;
      const variant = paperVariant(paper);
      const open = paperOpen.has(paper.id);
      return `${head}
      <div class="adm-paper-row${paper.is_published ? '' : ' is-off'}">
        <div class="adm-paper-main">
          <strong>${variant ? `<span class="adm-paper-variant">${escapeHtml(variant)}</span>` : ''}${escapeHtml(paper.title || 'Без названия')}</strong>
          <span>${escapeHtml(paperTargetName(paper))} · заданий: ${n} · ${paper.minutes} мин · <a href="${base}${escapeHtml(paper.slug)}" target="_blank" rel="noopener">${base}${escapeHtml(paper.slug)}</a></span>
        </div>
        <div class="adm-paper-actions">
          <span class="adm-paper-state ${paper.is_published ? 'is-live' : ''}">${paper.is_published ? 'на сайте' : 'снята с сайта'}</span>
          <button type="button" class="adm-btn soft" data-paper-tasks="${paper.id}" aria-expanded="${open}">${open ? 'Скрыть задания' : 'Задания'}</button>
          <button type="button" class="adm-btn soft" data-paper-edit="${paper.id}">Изменить</button>
          <button type="button" class="adm-btn soft" data-paper-copy="${paper.id}">Дублировать</button>
          <button type="button" class="adm-link-btn" data-paper-delete="${paper.id}">Удалить</button>
        </div>
        ${open ? `<div class="adm-paper-tasklist" id="paper-tasklist-${paper.id}"><p class="adm-empty">Загружаем…</p></div>` : ''}
      </div>`;
    }).join('');
    for (const id of paperOpen) fillPaperTaskList(id);
  }

  // Задания работы — прямо в списке работ, с кнопкой «Правка» (обычный редактор задачи).
  async function fillPaperTaskList(id) {
    const paper = papers.find(item => item.id === Number(id));
    if (!byId('paper-tasklist-' + id) || !paper) return;
    const items = await loadPaperItemTasks(paperSortedItems(paper));
    const box = byId('paper-tasklist-' + id);
    if (!box) return;   // список успели перерисовать
    box.innerHTML = items.length ? items.map((item, index) => {
      const flags = taskFlags(item.task);
      return `<div class="adm-paper-item">
        <span class="adm-paper-index">${index + 1}</span>
        <span class="adm-paper-task">${escapeHtml(taskLine(item.task))}${flags.length ? ` <span class="adm-paper-flags">${escapeHtml(flags.join(' · '))}</span>` : ''}</span>
        <span class="adm-paper-part">#${item.task_id}${(item.part || 1) > 1 ? ' · часть ' + item.part : ''}</span>
        ${item.task ? `<button type="button" class="adm-rowbtn edit" data-paper-task-open="${item.task_id}">Правка</button>` : ''}
      </div>`;
    }).join('') : '<p class="adm-empty">Заданий нет.</p>';
  }

  function fillPaperSelects() {
    const levelSelect = byId('paper-level');
    if (levelSelect && !levelSelect.options.length) {
      levelSelect.innerHTML = PAPER_LEVELS.map(([key, name]) => `<option value="${key}">${escapeHtml(name)}</option>`).join('');
    }
    const sorted = [...topics].sort((a, b) => (a.grade || 0) - (b.grade || 0) || (a.position || 0) - (b.position || 0));
    const options = sorted.map(topic => `<option value="${topic.id}">${escapeHtml(paperTopicName(topic.id))}</option>`).join('');
    const topicSelect = byId('paper-topic');
    if (topicSelect) topicSelect.innerHTML = '<option value="">— выберите тему —</option>' + options;
    const taskTopic = byId('paper-task-topic');
    if (taskTopic) taskTopic.innerHTML = '<option value="">— выберите тему —</option>' + options;
    const filterTopic = byId('paper-f-topic');
    if (filterTopic) filterTopic.innerHTML = '<option value="">все темы</option>' + options;
    const filterGrade = byId('paper-f-grade');
    if (filterGrade) {
      const grades = [...new Set(topics.map(topic => Number(topic.grade)).filter(Boolean))].sort((a, b) => a - b);
      filterGrade.innerHTML = '<option value="">все классы</option>'
        + grades.map(grade => `<option value="${grade}">${escapeHtml(paperGradeName(grade))}</option>`).join('');
    }
  }

  function syncPaperKindFields() {
    const kind = paperDraft?.kind === 'exam' ? 'exam' : 'cw';
    const levelLabel = byId('paper-level-label');
    const topicsBox = byId('paper-topics-box');
    if (levelLabel) levelLabel.hidden = kind !== 'exam';
    if (topicsBox) topicsBox.hidden = kind !== 'cw';
  }

  function renderPaperTopicChips() {
    const box = byId('paper-topic-chips');
    if (!box || !paperDraft) return;
    if (!paperDraft.topic_ids.length) {
      box.innerHTML = '<p class="adm-empty">Тем пока нет. Одна тема — контрольная встанет на её страницу вместо автоматической, несколько — работа по разделу.</p>';
      return;
    }
    box.innerHTML = paperDraft.topic_ids.map(id => `
      <span class="adm-paper-chip">${escapeHtml(paperTopicName(id))}
        <button type="button" class="adm-link-btn" data-paper-topic-remove="${id}" title="Убрать тему">✕</button>
      </span>`).join('');
  }

  function renderPaperItems() {
    const box = byId('paper-items');
    const note = byId('paper-items-note');
    if (!box || !paperDraft) return;
    if (note) note.textContent = paperDraft.items.length ? 'порядок сверху вниз; часть — номер части работы' : '';
    if (!paperDraft.items.length) {
      box.innerHTML = '<p class="adm-empty">Заданий пока нет — найдите их поиском выше, доберите автоматически или напишите своё.</p>';
      return;
    }
    box.innerHTML = paperDraft.items.map((item, index) => {
      const flags = taskFlags(item.task);
      return `
      <div class="adm-paper-item">
        <span class="adm-paper-index">${index + 1}</span>
        <span class="adm-paper-task">${escapeHtml(taskLine(item.task))}${flags.length ? ` <span class="adm-paper-flags">${escapeHtml(flags.join(' · '))}</span>` : ''}</span>
        <label class="adm-paper-part">часть <input type="number" min="1" max="9" value="${item.part || 1}" data-paper-part="${index}" /></label>
        <button type="button" class="adm-link-btn" data-paper-up="${index}" title="Выше">↑</button>
        <button type="button" class="adm-link-btn" data-paper-down="${index}" title="Ниже">↓</button>
        <button type="button" class="adm-link-btn" data-paper-remove="${index}" title="Убрать">✕</button>
      </div>`;
    }).join('');
  }

  function openPaperEditorForm(paper) {
    const editor = byId('paper-editor');
    if (!editor) return;
    fillPaperSelects();
    editor.hidden = false;
    const kindName = paper.kind === 'exam' ? 'Экзамен' : 'Контрольная';
    byId('paper-editor-title').textContent = paper.id
      ? kindName + ': ' + (paper.title || 'без названия')
      : (paper.kind === 'exam' ? 'Новый экзамен' : 'Новая контрольная');
    byId('paper-title').value = paper.title || '';
    byId('paper-title-lv').value = paper.title_lv || '';
    byId('paper-level').value = paper.level || 'pamat';
    byId('paper-slug').value = paper.slug || '';
    byId('paper-minutes').value = paper.minutes || (paper.kind === 'exam' ? 180 : 40);
    byId('paper-parts').value = (Array.isArray(paper.parts) ? paper.parts : [])
      .map(part => Number(part?.minutes) || 0).filter(Boolean).join(' + ');
    byId('paper-published').checked = Boolean(paper.is_published);
    byId('paper-search').value = '';
    byId('paper-search-results').innerHTML = '';
    paperNote('');
    paperPickerNote('');
    closePaperTaskEditor();
    syncPaperKindFields();
    renderPaperTopicChips();
    renderPaperItems();
    editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closePaperEditor() {
    paperDraft = null;
    const editor = byId('paper-editor');
    if (editor) editor.hidden = true;
  }

  // Состав работы приходит без самих задач — подтягиваем их одним запросом.
  async function loadPaperItemTasks(items) {
    const ids = items.map(item => item.task_id);
    const { data } = ids.length
      ? await db.from('tasks').select(paperTaskCols()).in('id', ids)
      : { data: [] };
    const byTaskId = new Map((data || []).map(task => [task.id, task]));
    return items.map(item => ({ task_id: item.task_id, part: item.part || 1, task: byTaskId.get(item.task_id) || null }));
  }

  const paperSortedItems = paper => (paper.exam_paper_items || []).slice()
    .sort((a, b) => (a.part || 1) - (b.part || 1) || (a.position || 0) - (b.position || 0));

  async function editPaper(id) {
    const paper = papers.find(item => item.id === Number(id));
    if (!paper) return;
    paperDraft = {
      ...paper,
      kind: paper.kind === 'exam' ? 'exam' : 'cw',
      topic_ids: paperTopicIds(paper),
      parts: Array.isArray(paper.parts) ? paper.parts : [],
      items: await loadPaperItemTasks(paperSortedItems(paper))
    };
    openPaperEditorForm(paperDraft);
  }

  /* Дубль — обычный способ сделать второй вариант той же работы: состав
     остаётся, адрес и название расходятся, публикация снимается. */
  async function duplicatePaper(id) {
    const paper = papers.find(item => item.id === Number(id));
    if (!paper) return;
    paperDraft = {
      ...paper,
      id: null,
      kind: paper.kind === 'exam' ? 'exam' : 'cw',
      title: (paper.title || 'Работа') + ' (копия)',
      title_lv: paper.title_lv ? paper.title_lv + ' (kopija)' : '',
      slug: (paper.slug || 'rabota') + '-2',
      is_published: false,
      topic_ids: paperTopicIds(paper),
      parts: Array.isArray(paper.parts) ? paper.parts : [],
      items: await loadPaperItemTasks(paperSortedItems(paper))
    };
    openPaperEditorForm(paperDraft);
  }

  function newPaper() {
    const kind = paperTab === 'exam' ? 'exam' : 'cw';
    paperDraft = {
      id: null, slug: '', title: '', title_lv: '', kind,
      level: 'pamat', topic_ids: [], minutes: kind === 'exam' ? 180 : 40,
      parts: [], is_published: false, items: []
    };
    openPaperEditorForm(paperDraft);
    if (kind === 'exam') byId('paper-parts').value = PAPER_DEFAULT_PARTS.pamat;
  }

  function paperSearchFilters() {
    return {
      text: String(byId('paper-search')?.value || '').trim(),
      grade: Number(byId('paper-f-grade')?.value) || 0,
      topic: Number(byId('paper-f-topic')?.value) || 0,
      diff: byId('paper-f-diff')?.value || '',
      auto: Boolean(byId('paper-f-auto')?.checked),
      drafts: Boolean(byId('paper-f-drafts')?.checked)
    };
  }

  async function searchPaperTasks() {
    const box = byId('paper-search-results');
    if (!box) return;
    const lib = window.MathTasksLib;
    const filters = paperSearchFilters();
    const narrowed = filters.topic || filters.grade || filters.diff;
    if (filters.text.length < 2 && !narrowed) { box.innerHTML = ''; return; }

    /* Автопроверку в запросе не выразить — она считается по самому ответу,
       поэтому берём с запасом и отсеиваем уже здесь. */
    let request = db.from('tasks').select(paperTaskCols()).limit(filters.auto ? 80 : 30);
    if (!filters.drafts) request = request.eq('is_published', true);
    if (filters.topic) {
      request = request.eq('topic_id', filters.topic);
    } else if (filters.grade) {
      const ids = topics.filter(topic => Number(topic.grade) === filters.grade).map(topic => topic.id);
      if (!ids.length) { box.innerHTML = '<p class="adm-empty">В этом классе тем пока нет.</p>'; return; }
      request = request.in('topic_id', ids);
    }
    if (filters.diff) request = request.eq('difficulty', filters.diff);
    if (/^\d+$/.test(filters.text)) request = request.eq('id', Number(filters.text));
    else if (filters.text.length >= 2) request = request.ilike('condition_latex', '%' + filters.text + '%');

    const { data, error } = await request;
    if (error) {
      box.innerHTML = '<p class="adm-empty">Поиск не удался: ' + escapeHtml(error.message) + '</p>';
      return;
    }
    let found = data || [];
    if (filters.auto) found = found.filter(task => lib.isTaskAutoCheckable(task.answer_latex, task.answer_check));
    found = found.slice(0, 30);
    found.forEach(task => paperFound.set(task.id, task));
    if (!found.length) {
      box.innerHTML = '<p class="adm-empty">Ничего не нашлось. Снимите «только с автопроверкой» или включите черновики.</p>';
      return;
    }
    const inWork = new Set((paperDraft?.items || []).map(item => item.task_id));
    box.innerHTML = found.map(task => {
      const flags = taskFlags(task);
      return `
      <div class="adm-paper-found">
        <span class="adm-paper-found-text">${escapeHtml(taskLine(task))}${flags.length ? ` <span class="adm-paper-flags">${escapeHtml(flags.join(' · '))}</span>` : ''}</span>
        <span class="adm-paper-found-actions">
          <button type="button" class="adm-btn soft" data-paper-add="${task.id}"${inWork.has(task.id) ? ' disabled' : ''}>${inWork.has(task.id) ? 'уже в работе' : 'Добавить'}</button>
          <button type="button" class="adm-btn soft" data-paper-clone="${task.id}">Клонировать</button>
          <button type="button" class="adm-link-btn" data-paper-peek="${task.id}">Посмотреть</button>
        </span>
      </div>
      <div class="adm-paper-peek multiline" id="paper-peek-${task.id}" hidden></div>`;
    }).join('');
  }

  function peekTask(id) {
    const task = paperFound.get(Number(id));
    const box = byId('paper-peek-' + id);
    if (!task || !box) return;
    box.hidden = !box.hidden;
    if (box.hidden) return;
    const answer = task.answer_latex ? '\n\nОтвет: ' + task.answer_latex : '';
    renderMath(box, String(task.condition_latex || '') + answer);
  }

  function addTaskToPaper(task) {
    if (!paperDraft || !task) return false;
    if (paperDraft.items.some(item => item.task_id === task.id)) return false;
    paperDraft.items.push({ task_id: task.id, part: 1, task });
    renderPaperItems();
    return true;
  }

  /* «Добрать автоматически» — тем же отбором, что и сайт: только задания с
     автопроверкой, по одной из темы за круг, от простых к сложным. */
  async function autofillPaper() {
    if (!paperDraft) return;
    const lib = window.MathTasksLib;
    const target = PAPER_TARGET[paperDraft.kind === 'cw' ? 'cw' : (paperDraft.level || 'pamat')] || 5;
    const need = target - paperDraft.items.length;
    if (need <= 0) {
      paperPickerNote('Заданий уже ' + paperDraft.items.length + ' — добирать нечего.');
      return;
    }
    const topicIds = paperDraft.kind === 'cw'
      ? paperDraft.topic_ids.slice()
      : topics.filter(topic => Number(topic.grade) === lib.EXAM_KINDS[paperDraft.level]?.grade).map(topic => topic.id);
    if (!topicIds.length) {
      paperPickerNote(paperDraft.kind === 'cw' ? 'Сначала выберите темы работы.' : 'У этого уровня ещё нет тем.');
      return;
    }
    paperPickerNote('Ищем задания…');
    const { data, error } = await db.from('tasks').select(paperTaskCols())
      .eq('is_published', true).in('topic_id', topicIds).limit(1000);
    if (error) {
      paperPickerNote('Не получилось: ' + error.message);
      return;
    }
    const used = new Set(paperDraft.items.map(item => item.task_id));
    const pool = (data || []).filter(task => !used.has(task.id));
    const picked = lib.selectExamTasks(pool, { count: need });
    picked.forEach(task => addTaskToPaper(task));
    renderPaperItems();
    paperPickerNote(picked.length
      ? 'Добавлено заданий: ' + picked.length + (picked.length < need ? ' — на большее не хватило задач с автопроверкой.' : '.')
      : 'Подходящих задач с автопроверкой не нашлось.');
  }

  function openPaperTaskEditor(source) {
    if (!paperDraft) return;
    fillPaperSelects();
    const box = byId('paper-task-editor');
    if (!box) return;
    box.hidden = false;
    byId('paper-task-editor-title').textContent = source ? 'Клон задания' : 'Своё задание';
    byId('paper-task-topic').value = source?.topic_id || paperDraft.topic_ids[0] || '';
    byId('paper-task-diff').value = source?.difficulty || 'Средний';
    byId('paper-task-title').value = source ? (source.title || '') + ' (вариант)' : '';
    byId('paper-task-condition').value = source?.condition_latex || '';
    byId('paper-task-condition-lv').value = source?.condition_latex_lv || '';
    byId('paper-task-answer').value = source?.answer_latex || '';
    byId('paper-task-answer-lv').value = source?.answer_latex_lv || '';
    byId('paper-task-check').value = source?.answer_check || '';
    byId('paper-task-solution').value = source?.solution_latex || '';
    paperTaskNote('');
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function closePaperTaskEditor() {
    const box = byId('paper-task-editor');
    if (box) box.hidden = true;
  }

  async function savePaperTask() {
    if (!paperDraft) return;
    const topicId = Number(byId('paper-task-topic').value) || null;
    const condition = byId('paper-task-condition').value.trim();
    if (!condition) { paperTaskNote('Впишите условие.'); return; }
    if (!topicId) { paperTaskNote('Выберите тему — по ней задание найдётся в списке задач.'); return; }
    const topic = topics.find(item => item.id === topicId);
    const payload = sanitizeTaskPayload({
      title: byId('paper-task-title').value.trim() || 'Задание работы',
      topic_id: topicId,
      grade: topic?.grade ?? null,
      condition_latex: condition,
      condition_latex_lv: byId('paper-task-condition-lv').value.trim() || null,
      answer_latex: byId('paper-task-answer').value.trim() || null,
      answer_latex_lv: byId('paper-task-answer-lv').value.trim() || null,
      answer_check: byId('paper-task-check').value.trim() || null,
      solution_latex: byId('paper-task-solution').value.trim() || null,
      difficulty: byId('paper-task-diff').value,
      position: 0,
      is_published: false
    });
    paperTaskNote('Сохраняем…');
    const { data, error } = await db.from('tasks').insert(payload).select(paperTaskCols()).single();
    if (error) { paperTaskNote('Не сохранилось: ' + error.message); return; }
    paperTaskIds.add(Number(data.id));
    addTaskToPaper(data);
    paperFound.set(data.id, data);
    closePaperTaskEditor();
    paperPickerNote('Задание добавлено в работу.');
  }

  async function savePaper() {
    if (!paperDraft) return;
    const kind = paperDraft.kind === 'exam' ? 'exam' : 'cw';
    const title = byId('paper-title').value.trim();
    const slug = (byId('paper-slug').value.trim() || makeSlug(title)).toLowerCase();
    const topicIds = paperDraft.topic_ids.slice();
    const row = {
      slug,
      title,
      title_lv: byId('paper-title-lv').value.trim() || null,
      kind,
      level: kind === 'exam' ? byId('paper-level').value : null,
      /* Одна тема — работа встаёт на её страницу вместо автоматической;
         несколько тем — темы хранит отдельная таблица, а страницу темы
         работа не перехватывает, только добавляет ссылку. */
      topic_id: kind === 'cw' && topicIds.length === 1 ? topicIds[0] : null,
      minutes: Math.max(1, Math.min(600, Number(byId('paper-minutes').value) || 40)),
      parts: byId('paper-parts').value.split(/[+,;]/)
        .map(part => Number(String(part).trim()))
        .filter(minutes => minutes > 0)
        .map(minutes => ({ minutes })),
      is_published: byId('paper-published').checked
    };
    if (!title) { paperNote('Впишите название.'); return; }
    if (!slug) { paperNote('Впишите адрес страницы.'); return; }
    if (kind === 'exam' && !row.level) { paperNote('Выберите уровень.'); return; }
    if (kind === 'cw' && !topicIds.length) { paperNote('Добавьте хотя бы одну тему.'); return; }
    if (!paperDraft.items.length) { paperNote('Добавьте хотя бы одно задание.'); return; }

    paperNote('Сохраняем…');
    let paperId = paperDraft.id;
    if (paperId) {
      const { error } = await db.from('exam_papers').update(row).eq('id', paperId);
      if (error) { paperNote('Не сохранилось: ' + error.message); return; }
    } else {
      const { data, error } = await db.from('exam_papers').insert(row).select('id').single();
      if (error) { paperNote('Не сохранилось: ' + error.message); return; }
      paperId = data.id;
    }
    /* Состав и темы переписываем целиком: так на сайте окажется ровно то,
       что видно на экране, без сверки «что изменилось». */
    await db.from('exam_paper_items').delete().eq('paper_id', paperId);
    const items = paperDraft.items.map((item, index) => ({
      paper_id: paperId,
      task_id: item.task_id,
      part: Math.max(1, Math.min(9, Number(item.part) || 1)),
      position: index + 1
    }));
    const { error: itemsError } = await db.from('exam_paper_items').insert(items);
    if (itemsError) { paperNote('Задания не сохранились: ' + itemsError.message); return; }

    if (kind === 'cw') {
      await db.from('exam_paper_topics').delete().eq('paper_id', paperId);
      const { error: topicsError } = await db.from('exam_paper_topics')
        .insert(topicIds.map(topicId => ({ paper_id: paperId, topic_id: topicId })));
      if (topicsError) {
        paperNote('Темы не сохранились: ' + topicsError.message + ' — возможно, не применена миграция 026_paper_topics.sql.');
        return;
      }
    }
    paperNote('Сохранено.');
    await loadPapers();
    await loadPaperTaskIds();
    closePaperEditor();
  }

  async function deletePaper(id) {
    const paper = papers.find(item => item.id === Number(id));
    if (!paper) return;
    /* Свои задания работы (черновик без подтемы, ни в какой другой работе) удаляются вместе с ней:
       иначе они становятся обычными черновиками и попадают в очередь «Проверка». Задачи решебника
       остаются. Если работу уже сдавали ученики — задания оставляем: по ним смотрят результаты. */
    const inOther = new Set(papers.filter(p => p.id !== paper.id).flatMap(p => (p.exam_paper_items || []).map(i => Number(i.task_id))));
    const itemIds = (paper.exam_paper_items || []).map(i => Number(i.task_id)).filter(tid => !inOther.has(tid));
    const { data: own, error: ownError } = itemIds.length
      ? await db.from('tasks').select('id,condition_image,solution_image').in('id', itemIds).eq('is_published', false).is('subtopic_id', null)
      : { data: [], error: null };
    const ownRows = ownError ? [] : (own || []);
    const ownIds = ownRows.map(row => Number(row.id));
    const { count: sent, error: sentError } = await db.from('cw_submissions').select('id', { count: 'exact', head: true }).eq('paper_id', paper.id);
    // не прочитали сдачи — не рискуем: задания оставляем
    const keep = Boolean(sent) || Boolean(sentError);
    const what = !ownIds.length ? 'Задачи решебника в ней останутся на месте.'
      : keep ? `Её задания (${ownIds.length}) останутся: ${sentError ? 'не удалось проверить, сдавали ли её' : 'её уже сдавали ученики (' + sent + ')'} — по ним смотрят результаты. Они станут черновиками в очереди «Проверка»: не публикуйте их.`
        : `Вместе с ней удалятся её ${ownIds.length} заданий (только этой работы; задачи решебника останутся).`;
    if (!confirm('Удалить работу «' + (paper.title || 'без названия') + '»? ' + what)) return;
    const { error } = await db.from('exam_papers').delete().eq('id', paper.id);
    if (error) {
      alert('Не удалилось: ' + error.message);
      return;
    }
    if (ownIds.length && !keep) {
      const { data: gone, error: taskError } = await db.from('tasks').delete().in('id', ownIds).eq('is_published', false).is('subtopic_id', null).select('id');
      if (taskError) alert('Работа удалена, а её задания — нет: ' + taskError.message);
      else {
        const goneIds = new Set((gone || []).map(row => Number(row.id)));
        if (goneIds.size < ownIds.length) alert(`Работа удалена; удалилось заданий ${goneIds.size} из ${ownIds.length}.`);
        // чертежи удалённых заданий — из хранилища, как при удалении задачи
        for (const row of ownRows) if (goneIds.has(Number(row.id))) { await removeFile(row.condition_image); await removeFile(row.solution_image); }
      }
    }
    paperOpen.delete(paper.id);
    await refreshTasks();   // указатель, список работ заданий и каталог — без «призраков» удалённых заданий
    if (paperDraft?.id === paper.id) closePaperEditor();
    await loadPapers();
  }

  paperView?.addEventListener('click', event => {
    const target = event.target;
    const tab = target.closest('[data-paper-tab]');
    if (tab) { setPaperTab(tab.dataset.paperTab); return; }
    if (target.closest('#paper-new')) { newPaper(); return; }
    if (target.closest('#paper-cancel')) { closePaperEditor(); return; }
    if (target.closest('#paper-save')) { savePaper(); return; }
    if (target.closest('#paper-autofill')) { autofillPaper(); return; }
    if (target.closest('#paper-own')) { openPaperTaskEditor(null); return; }
    if (target.closest('#paper-task-cancel')) { closePaperTaskEditor(); return; }
    if (target.closest('#paper-task-save')) { savePaperTask(); return; }
    if (target.closest('#paper-topic-add')) {
      const select = byId('paper-topic');
      const topicId = Number(select?.value) || 0;
      if (paperDraft && topicId && !paperDraft.topic_ids.includes(topicId)) {
        paperDraft.topic_ids.push(topicId);
        renderPaperTopicChips();
      }
      if (select) select.value = '';
      return;
    }
    const dropTopic = target.closest('[data-paper-topic-remove]');
    if (dropTopic && paperDraft) {
      const topicId = Number(dropTopic.dataset.paperTopicRemove);
      paperDraft.topic_ids = paperDraft.topic_ids.filter(id => id !== topicId);
      renderPaperTopicChips();
      return;
    }
    const status = target.closest('[data-paper-status]');
    if (status) { paperStatus = status.dataset.paperStatus || ''; renderPapers(); return; }
    const toggle = target.closest('[data-paper-tasks]');
    if (toggle) {
      const id = Number(toggle.dataset.paperTasks);
      if (paperOpen.has(id)) paperOpen.delete(id); else paperOpen.add(id);
      renderPapers();
      return;
    }
    const openTask = target.closest('[data-paper-task-open]');
    if (openTask) {
      fetchFullRow('tasks', openTask.dataset.paperTaskOpen).then(full => { if (full) setTaskMode(full); });
      return;
    }
    const edit = target.closest('[data-paper-edit]');
    if (edit) { editPaper(edit.dataset.paperEdit); return; }
    const copy = target.closest('[data-paper-copy]');
    if (copy) { duplicatePaper(copy.dataset.paperCopy); return; }
    const remove = target.closest('[data-paper-delete]');
    if (remove) { deletePaper(remove.dataset.paperDelete); return; }
    const peek = target.closest('[data-paper-peek]');
    if (peek) { peekTask(peek.dataset.paperPeek); return; }
    const clone = target.closest('[data-paper-clone]');
    if (clone) { openPaperTaskEditor(paperFound.get(Number(clone.dataset.paperClone))); return; }
    const add = target.closest('[data-paper-add]');
    if (add && paperDraft) {
      if (addTaskToPaper(paperFound.get(Number(add.dataset.paperAdd)))) {
        add.disabled = true;
        add.textContent = 'уже в работе';
      }
      return;
    }
    const up = target.closest('[data-paper-up]');
    if (up && paperDraft) {
      const index = Number(up.dataset.paperUp);
      if (index > 0) {
        const items = paperDraft.items;
        [items[index - 1], items[index]] = [items[index], items[index - 1]];
        renderPaperItems();
      }
      return;
    }
    const down = target.closest('[data-paper-down]');
    if (down && paperDraft) {
      const index = Number(down.dataset.paperDown);
      const items = paperDraft.items;
      if (index < items.length - 1) {
        [items[index + 1], items[index]] = [items[index], items[index + 1]];
        renderPaperItems();
      }
      return;
    }
    const drop = target.closest('[data-paper-remove]');
    if (drop && paperDraft) {
      paperDraft.items.splice(Number(drop.dataset.paperRemove), 1);
      renderPaperItems();
    }
  });

  paperView?.addEventListener('input', event => {
    if (event.target.id === 'paper-search') {
      clearTimeout(paperSearchTimer);
      paperSearchTimer = setTimeout(searchPaperTasks, 250);
      return;
    }
    const part = event.target.closest('[data-paper-part]');
    if (part && paperDraft) {
      const item = paperDraft.items[Number(part.dataset.paperPart)];
      if (item) item.part = Math.max(1, Math.min(9, Number(part.value) || 1));
    }
  });

  paperView?.addEventListener('change', event => {
    if (['paper-f-grade', 'paper-f-topic', 'paper-f-diff', 'paper-f-auto', 'paper-f-drafts'].includes(event.target.id)) {
      searchPaperTasks();
      return;
    }
    if (event.target.id === 'paper-level' && paperDraft) {
      paperDraft.level = event.target.value;
      const parts = byId('paper-parts');
      if (parts && !paperDraft.id) parts.value = PAPER_DEFAULT_PARTS[paperDraft.level] || '';
      const minutes = byId('paper-minutes');
      const config = window.MathTasksLib.EXAM_KINDS[paperDraft.level];
      if (minutes && !paperDraft.id && config) minutes.value = config.minutes;
    }
  });

  function showViewOfElement(el) {
    const view = el?.closest?.('.adm-view')?.dataset.view;
    if (view && view !== (VIEW_ALIASES[currentView] || currentView)) showView(view);
  }
  /* Код, который открывает задачу в форме (генератор, «Клонировать»,
     «Открыть задачу»), прокручивает к ней страницу. Элемент на скрытом
     экране сначала показываем — иначе прокрутка вела в пустоту. */
  const nativeScrollIntoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...args) {
    showViewOfElement(this);
    return nativeScrollIntoView.apply(this, args);
  };

  window.addEventListener('hashchange', () => showView(location.hash.slice(1) || 'home', { push: false }));

  shell?.addEventListener('click', event => {
    const filterLink = event.target.closest('[data-status-filter]');
    if (filterLink && taskFilterStatus) {
      taskFilterStatus.value = filterLink.dataset.statusFilter;
      reviewFilterApplied = false;
      if (currentView === 'tasks') showTasksThenRender();
    }
  });

  async function startNewTask() {
    if (editingTaskId && !confirm('Бросить правку текущей задачи и начать новую?')) return;
    await discardPendingImages();
    taskForm.reset();
    setTaskMode(null);
    showView('new');
    conditionInput?.focus();
  }
  byId('adm-new-task')?.addEventListener('click', startNewTask);
  document.addEventListener('keydown', event => {
    if (!shell || content.hidden) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open]')) return;

    // В режиме «Проверка»: Enter — опубликовать, Стрелка вправо — пропустить.
    // На кнопке или ссылке в фокусе Enter нажимает её, а не публикует.
    if (currentView === 'review' && !event.target.closest?.('button, a, summary')) {
      if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        approveCurrentReviewTask();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        skipCurrentReviewTask();
        return;
      }
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!['n', 'N', 'т', 'Т'].includes(event.key)) return;
    event.preventDefault();
    startNewTask();
  });

  const globalSearch = byId('adm-global-search');
  globalSearch?.addEventListener('input', () => {
    if (taskSearchInput) {
      taskSearchInput.value = globalSearch.value;
      taskSearchInput.dispatchEvent(new Event('input'));
    }
    if (currentView !== 'tasks') showView('tasks');
  });

  const paintThemeLabel = () => {
    const label = byId('adm-theme-label');
    if (label) label.textContent = document.body.classList.contains('dark') ? 'Тёмная тема' : 'Светлая тема';
  };
  byId('adm-theme-btn')?.addEventListener('click', () => {
    // Тему переключает переключатель сайта — он в скрытой шапке страницы входа.
    document.querySelector('#theme-toggle')?.click();
    paintThemeLabel();
  });
  new MutationObserver(paintThemeLabel).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  paintThemeLabel();

  const setShellText = (selector, value) => {
    const el = shell?.querySelector(selector);
    if (el) el.textContent = value;
  };
  const setShellBadge = (selector, value) => {
    const el = shell?.querySelector(selector);
    if (!el) return;
    el.textContent = value;
    el.hidden = !value;
  };

  function updateShellCounts() {
    if (!shell) return;
    const drafts = taskIndex.filter(t => t.is_published === false && !isPaperTask(t)).length;
    setShellBadge('#adm-count-review', drafts);
    setShellBadge('#adm-count-reports', reports.length);
    // Задания контрольных — не задачи решебника: в счётчиках их нет.
    const catalogue = taskIndex.filter(t => !isPaperTask(t)).length;
    setShellText('#adm-count-tasks', catalogue || '');
    setShellText('#adm-stat-drafts', drafts);
    setShellText('#adm-stat-reports', reports.length);
    setShellText('#adm-stat-published', catalogue - drafts);
    paintStatusSegments();
    scheduleOverview();
  }

  let overviewTimer = null;
  function scheduleOverview() {
    clearTimeout(overviewTimer);
    overviewTimer = setTimeout(loadOverview, 300);
  }

  /* Обзор: задачи без латышского условия и четыре свежих черновика —
     два маленьких запроса; остальные числа уже есть в указателе. */
  /* ── Резервные копии и уведомления (worker/backup.js) ─────────────
     Воркер снимает копию каждую ночь и шлёт в Telegram новые сообщения
     об ошибках. Здесь видно, работает ли это, и есть кнопка «сейчас». */
  async function staffFetch(path, init = {}) {
    const session = (await db.auth.getSession())?.data?.session;
    return fetch(path, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${session?.access_token || ''}` } });
  }

  async function loadBackupStatus() {
    const status = byId('adm-backup-status');
    const notify = byId('adm-notify-status');
    const testBtn = byId('adm-notify-test');
    if (!status) return;
    try {
      const res = await staffFetch('/api/backup/list');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `ответ ${res.status}`);
      const last = data.backups?.[0];
      const when = iso => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      status.textContent = last
        ? `Последняя копия — ${when(last.created)}, ${(last.size / 1048576).toFixed(1)} МБ. Хранится ${data.backups.length} из 14, снимаются каждую ночь в 03:00 UTC. Вернуть: npm run backup:pull, затем npm run restore.`
        : 'Копий ещё нет: первая появится этой ночью (03:00 UTC) или по кнопке «Сделать копию сейчас».';
      if (notify) {
        notify.textContent = data.notify
          ? 'Новые сообщения об ошибках приходят в Telegram каждые 10 минут, со ссылкой на задачу в редакторе.'
          : 'Уведомления в Telegram не настроены: воркеру нужны секреты TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID.';
      }
      if (testBtn) testBtn.hidden = !data.notify;
    } catch (error) {
      status.textContent = `Список копий не загрузился: ${error.message}`;
    }
  }

  byId('adm-backup-run')?.addEventListener('click', async event => {
    const btn = event.currentTarget;
    const status = byId('adm-backup-status');
    btn.disabled = true;
    if (status) status.textContent = 'Снимаем копию…';
    try {
      const res = await staffFetch('/api/backup/run', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `ответ ${res.status}`);
      await loadBackupStatus();
    } catch (error) {
      if (status) status.textContent = `Копия не снялась: ${error.message}`;
    } finally {
      btn.disabled = false;
    }
  });

  byId('adm-notify-test')?.addEventListener('click', async event => {
    const btn = event.currentTarget;
    btn.disabled = true;
    try {
      const res = await staffFetch('/api/backup/notify-test', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      btn.textContent = res.ok ? 'Отправлено — проверьте Telegram' : `Не отправилось: ${data.error || res.status}`;
    } finally {
      btn.disabled = false;
    }
  });

  async function loadOverview() {
    if (!shell || !adminAppStarted || !db) return;
    const email = byId('admin-email')?.textContent.trim() || '';
    setShellText('#adm-avatar', email ? email[0] : '·');
    if (!paperTaskIdsReady) await loadPaperTaskIds();
    loadNoCheckList();
    loadBackupStatus();
    loadPaperStat();
    const [noLv, drafts] = await Promise.all([
      window.MathTasksLib.fetchAllRows(() => db.from('tasks').select('id,subtopic_id,is_published').or('condition_latex_lv.is.null,condition_latex_lv.eq.').order('id')),
      db.from('tasks').select('id,title,topic_id,subtopic_id,grade,condition_latex_lv,is_published')
        .eq('is_published', false).order('created_at', { ascending: false }).limit(40)
    ]);
    setShellText('#adm-stat-nolv', noLv.error ? '—' : (noLv.data || []).filter(row => !isPaperTask(row)).length);
    const peek = byId('adm-queue-peek');
    if (!peek) return;
    if (drafts.error) {
      peek.innerHTML = `<p class="adm-empty">Очередь не загрузилась: ${escapeHtml(drafts.error.message)}</p>`;
      return;
    }
    // Задания контрольных не ждут проверки — в очереди только задачи решебника.
    const rows = (drafts.data || []).filter(row => !isPaperTask(row)).slice(0, 4);
    peek.innerHTML = rows.length ? rows.map(row => {
      const topic = topics.find(t => t.id === row.topic_id);
      const sub = row.subtopic_id ? subtopics.find(s => s.id === row.subtopic_id) : null;
      const grade = row.grade ?? topic?.grade;
      const path = [grade ? gradeText(grade) : '', topic?.title || 'без темы', sub?.code || ''].filter(Boolean).join(' · ');
      const hasLv = Boolean((row.condition_latex_lv || '').trim());
      return `<button type="button" class="adm-queue-row" data-open-task="${row.id}">
        <span class="adm-queue-id">#${row.id}</span>
        <span class="adm-queue-title">${escapeHtml(row.title || `Задача #${row.id}`)}</span>
        <span class="adm-queue-path">${escapeHtml(path)}</span>
        <span class="adm-chip ${hasLv ? 'ok' : 'warn'}">${hasLv ? 'RU + LV' : 'только RU'}</span>
      </button>`;
    }).join('') : '<p class="adm-empty">Очередь пуста — всё опубликовано.</p>';
  }

  /* Задачи без автопроверки: ответа нет или он записан так, что его не
     сверить, а вариантов для проверки нет. У ученика вместо поля ответа
     будет самопроверка. Список на «Обзоре» — чтобы такие задачи доделать. */
  // Карточка «Контрольные на сайте» на «Обзоре»: опубликовано / снято.
  async function loadPaperStat() {
    const { data, error } = await db.from('exam_papers').select('id,is_published').order('id');
    if (error) { setShellText('#adm-stat-papers', '—'); return; }
    const live = (data || []).filter(p => p.is_published).length;
    setShellText('#adm-stat-papers', live);
    setShellText('#adm-stat-papers-note', `снято: ${(data || []).length - live} · к работам →`);
    const navCount = byId('adm-count-papers');
    if (navCount) navCount.textContent = String(live);
  }

  async function loadNoCheckList() {
    const list = byId('adm-nocheck-list');
    const lib = window.MathTasksLib;
    if (!list || !lib?.fetchAllRows || !lib.isTaskAutoCheckable) return;
    const cols = ['id', 'title', 'topic_id', 'subtopic_id', 'is_published', 'grade', 'answer_latex', 'answer_latex_lv'];
    if (answerCheckReady) cols.push('answer_check', 'answer_check_lv');
    const { data, error } = await lib.fetchAllRows(() => db.from('tasks').select(cols.join(',')).order('id'));
    if (error) {
      setShellText('#adm-stat-nocheck', '—');
      list.innerHTML = `<p class="adm-empty">Список не загрузился: ${escapeHtml(error.message)}</p>`;
      return;
    }
    const rows = [];
    for (const row of data || []) {
      if (isPaperTask(row)) continue;   // задания контрольных проверяет add-papers
      const ru = (row.answer_latex || '').trim();
      const lv = (row.answer_latex_lv || '').trim();
      let reason = '';
      if (!ru && !lv) reason = 'нет ответа';
      else if (ru && !lib.isTaskAutoCheckable(ru, row.answer_check)) reason = 'ответ не сверить';
      else if (lv && !lib.isTaskAutoCheckable(lv, row.answer_check_lv || row.answer_check)) reason = 'LV: ответ не сверить';
      if (reason) rows.push({ ...row, reason, answer: ru || lv });
    }
    setShellText('#adm-stat-nocheck', rows.length);
    list.innerHTML = rows.length ? rows.map(row => {
      const topic = topics.find(t => t.id === row.topic_id);
      const grade = row.grade ?? topic?.grade;
      const path = [grade ? gradeText(grade) : '', topic?.title || 'без темы'].filter(Boolean).join(' · ');
      return `<button type="button" class="adm-queue-row" data-open-task="${row.id}">
        <span class="adm-queue-id">#${row.id}</span>
        <span class="adm-queue-title">${escapeHtml(row.answer ? `Ответ: ${lib.latexToPlainText ? lib.latexToPlainText(row.answer, 120) : row.answer}` : (row.title || `Задача #${row.id}`))}</span>
        <span class="adm-queue-path">${escapeHtml(path)}</span>
        <span class="adm-chip warn">${escapeHtml(row.reason)}</span>
      </button>`;
    }).join('') : '<p class="adm-empty">Все ответы проверяются автоматически.</p>';
  }

  byId('adm-nocheck-list')?.addEventListener('click', async event => {
    const id = event.target.closest('[data-open-task]')?.dataset.openTask;
    if (!id) return;
    const full = await fetchFullRow('tasks', id);
    if (full) setTaskMode(full);
  });

  const scrollToNoCheck = () => byId('adm-nocheck-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.querySelector('[data-scroll-nocheck]')?.addEventListener('click', scrollToNoCheck);
  document.querySelector('[data-scroll-nocheck]')?.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); scrollToNoCheck(); }
  });

  byId('adm-queue-peek')?.addEventListener('click', async event => {
    const id = event.target.closest('[data-open-task]')?.dataset.openTask;
    if (!id) return;
    const full = await fetchFullRow('tasks', id);
    if (full) setTaskMode(full);
  });

  /* ── Экран проверки по одной задаче (макет «Админка Skola2030») ───
     Показывает черновики по одному: условие и решение в KaTeX,
     автопроверки (формулы, ответ, перевод на латышский, чертёж),
     кнопки «Опубликовать», «Редактировать», «Отклонить», «Пропустить» и
     горячие клавиши Enter и →. */
  let reviewAll = [];       // все черновики
  let reviewQueue = [];     // то, что сейчас проверяем, — с учётом фильтров
  let reviewIndex = 0;
  let reviewLoading = false;

  /* ── Фильтр очереди: класс → тема → подтема ─────────────────────────
     Однородные задачи проверяются быстрее, да и начать удобнее с того,
     что полегче. Списки вложенные: темы — только выбранного класса,
     подтемы — только выбранной темы. Что не выбрано, то и не сужает:
     одна подтема без темы и класса тоже рабочий фильтр. 'all' — «любой»,
     'none' — «не указан». */
  const REVIEW_LEVELS = ['grade', 'topic', 'sub'];
  let reviewPick = { grade: 'all', topic: 'all', sub: 'all' };

  const reviewTopicOf = task => topics.find(item => String(item.id) === String(task.topic_id)) || null;

  const reviewKey = {
    grade: task => {
      const grade = task.grade ?? reviewTopicOf(task)?.grade;
      return grade == null || grade === '' ? 'none' : String(grade);
    },
    topic: task => (task.topic_id == null ? 'none' : String(task.topic_id)),
    sub: task => (task.subtopic_id == null ? 'none' : String(task.subtopic_id))
  };

  const reviewLabel = {
    grade: key => (key === 'none' ? 'Без класса' : gradeText(Number(key) || key)),
    topic: key => {
      if (key === 'none') return 'Без темы';
      // Темы ещё не подгрузились — лучше номер, чем «Без темы» у всех подряд.
      return topics.find(item => String(item.id) === key)?.title || `Тема #${key}`;
    },
    sub: key => {
      if (key === 'none') return 'Без подтемы';
      const sub = subtopics.find(item => String(item.id) === key);
      if (!sub) return `Подтема #${key}`;
      return sub.code ? `${sub.code} ${sub.title || ''}`.trim() : (sub.title || `Подтема #${key}`);
    }
  };

  // Подходит ли задача под выбор класса, темы и подтемы.
  const reviewInScope = task => REVIEW_LEVELS.every(level =>
    reviewPick[level] === 'all' || reviewKey[level](task) === reviewPick[level]);
  // …и под выбор «без замечаний / с замечаниями» — очередь целиком.
  const reviewMatches = task => reviewInScope(task) && reviewStateMatches(task);

  /* Подходит ли задача под уровни выше этого: тема смотрит на класс,
     подтема — на класс и тему. Свой уровень и те, что ниже, не учитываются —
     иначе выбор подтемы оставил бы в списке классов один пункт, и сменить
     класс было бы нечем. */
  const reviewMatchesAbove = (task, level) => REVIEW_LEVELS
    .slice(0, REVIEW_LEVELS.indexOf(level))
    .every(upper => reviewPick[upper] === 'all' || reviewKey[upper](task) === reviewPick[upper]);

  /* Варианты одного списка: только то, что есть в очереди при выбранных
     уровнях выше. Пустых фильтров в списке не будет. */
  function reviewOptions(level) {
    const counts = new Map();
    for (const task of reviewAll) {
      if (!reviewMatchesAbove(task, level)) continue;
      const key = reviewKey[level](task);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const order = key => (key === 'none' ? 1 : 0);
    return [...counts.entries()]
      .map(([key, count]) => ({ key, count, label: reviewLabel[level](key) }))
      .sort((a, b) => (order(a.key) - order(b.key))
        || (level === 'grade' ? (Number(a.key) || 99) - (Number(b.key) || 99) : 0)
        || a.label.localeCompare(b.label, 'ru'));
  }

  const REVIEW_ANY = { grade: 'Любой класс', topic: 'Любая тема', sub: 'Любая подтема' };
  const REVIEW_TITLES = { grade: 'Класс', topic: 'Тема', sub: 'Подтема' };

  function renderReviewFilters() {
    const box = byId('adm-review-filters');
    if (!box) return;
    const total = reviewAll.length;
    // Один черновик или пустая очередь — фильтровать нечего.
    if (total < 2) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = REVIEW_LEVELS.map(level => {
      const options = reviewOptions(level);
      const opts = [`<option value="all">${escapeHtml(REVIEW_ANY[level])} (${options.reduce((sum, o) => sum + o.count, 0)})</option>`]
        .concat(options.map(o => `<option value="${escapeHtml(o.key)}"${o.key === reviewPick[level] ? ' selected' : ''}>${escapeHtml(o.label)} (${o.count})</option>`));
      return `<label class="adm-review-filter"><span>${escapeHtml(REVIEW_TITLES[level])}</span><select data-review-level="${level}">${opts.join('')}</select></label>`;
    }).join('') + `<button type="button" class="text-button" id="adm-review-filter-reset"${REVIEW_LEVELS.every(l => reviewPick[l] === 'all') ? ' hidden' : ''}>Сбросить</button>`;
  }

  /* Отбираем очередь по выбранному. Выбор, под который не подходит ни одна
     задача (тему проверили целиком), снимаем — иначе экран остался бы
     пустым при непустой очереди. */
  function applyReviewFilter(preserveIndex = false) {
    for (const level of REVIEW_LEVELS) {
      if (reviewPick[level] === 'all') continue;
      if (!reviewAll.some(task => reviewKey[level](task) === reviewPick[level])) reviewPick[level] = 'all';
    }
    /* Уровни вложены: выбор ниже не должен противоречить выбору выше.
       Выбор «без замечаний» класс и тему не сбрасывает: пустая выборка
       там — ответ, а не ошибка фильтра. */
    if (!reviewAll.some(task => reviewInScope(task))) {
      for (const level of [...REVIEW_LEVELS].reverse()) {
        if (reviewPick[level] === 'all') continue;
        reviewPick[level] = 'all';
        if (reviewAll.some(task => reviewInScope(task))) break;
      }
    }
    reviewQueue = reviewAll.filter(task => reviewMatches(task));
    if (!preserveIndex || reviewIndex >= reviewQueue.length) reviewIndex = 0;
    renderReviewFilters();
    renderReviewTriage();
  }

  // Подпись выбранного фильтра — для строки «N из M».
  const reviewScopeLabel = () => REVIEW_LEVELS
    .filter(level => reviewPick[level] !== 'all')
    .map(level => reviewLabel[level](reviewPick[level]))
    .join(' · ');

  // Задачу опубликовали или отклонили — убираем из очереди целиком.
  function dropFromReviewQueue(taskId) {
    reviewAll = reviewAll.filter(item => String(item.id) !== String(taskId));
    applyReviewFilter(true);
  }

  /* ── Проверка очереди роботом ──────────────────────────────────────
     Каждый черновик прогоняется через lib.auditTask: засчитывается ли
     правильный ответ, есть ли перевод, совпадают ли числа RU и LV, тот же
     ли ответ в конце решения, подписано ли поле, нет ли лишнего на
     чертеже. Формулы разбирает KaTeX — он есть только здесь, в админке.
     «Без замечаний» значит, что робот ничего не нашёл. Верно ли задача
     решена, он не знает: это решает тот, кто публикует. */
  let reviewState = 'all';                 // all | clean | issues
  let reviewNotice = '';                   // «Опубликовано 40 задач» — до следующего действия
  const reviewDrawings = new Map();        // путь чертежа → что на нём лишнего (null — ничего)
  let reviewDrawingsLoading = false;
  const reviewCheckCache = new WeakMap();

  const REVIEW_FORMULA_FIELDS = [
    ['условии', 'condition_latex'], ['ответе', 'answer_latex'], ['решении', 'solution_latex'], ['подсказке', 'hint_latex'],
    ['условии LV', 'condition_latex_lv'], ['ответе LV', 'answer_latex_lv'], ['решении LV', 'solution_latex_lv'], ['подсказке LV', 'hint_latex_lv']
  ];

  // Короткие причины для строки «Чаще всего: …» над очередью.
  const REVIEW_REASONS = {
    'formula:bad': 'формула не разбирается', 'answer:bad': 'нет ответа', 'answer:warn': 'нет решения',
    'accept:bad': 'ответ не засчитывается', 'accept:warn': 'самопроверка вместо автопроверки',
    'translation:bad': 'нет перевода', 'numbers:bad': 'числа RU и LV разные',
    'ending:bad': 'другой ответ в конце решения', 'label:warn': 'нет подписи у поля',
    'drawing:warn': 'лишнее на чертеже', 'young:warn': 'дроби в 5–6 классе',
    'title:warn': 'название-заглушка «Задача №N»'
  };

  // Чертёж ещё не прочитан — undefined: задача пока ни «без замечаний», ни «с ними».
  function reviewDrawingOf(task) {
    let found = null;
    for (const path of [task.condition_image, task.solution_image]) {
      if (!path) continue;
      if (!reviewDrawings.has(path)) return undefined;
      const issue = reviewDrawings.get(path);
      if (issue) found = found ? `${found}; ${issue}` : issue;
    }
    return found;
  }

  function reviewChecks(task) {
    const drawing = reviewDrawingOf(task);
    const topic = reviewTopicOf(task);
    // Тема нужна правилу про дроби в 5–6 классе: без неё итог устарел бы.
    const cached = reviewCheckCache.get(task);
    const subtopicTitle = subtopics.find(s => String(s.id) === String(task.subtopic_id))?.title;
    if (cached && cached.drawing === drawing && cached.topicTitle === topic?.title && cached.subtopicTitle === subtopicTitle) return cached.checks;
    const badFormula = REVIEW_FORMULA_FIELDS.find(([, field]) => !checkFormulaSyntax(task[field]).ok);
    const checks = [
      badFormula
        ? { code: 'formula', level: 'bad', text: `Формула не разбирается в ${badFormula[0]}` }
        : { code: 'formula', level: 'ok', text: 'Формулы KaTeX разбираются' },
      ...window.MathTasksLib.auditTask(task, { grade: task.grade ?? topic?.grade, topicTitle: topic?.title, subtopicTitle, drawing })
    ];
    reviewCheckCache.set(task, { drawing, topicTitle: topic?.title, subtopicTitle, checks });
    return checks;
  }

  // 'clean' — робот ничего не нашёл, 'issues' — есть замечания, 'pending' — чертёж ещё читается.
  function reviewVerdict(task) {
    const checks = reviewChecks(task);
    if (checks.some(check => check.level === 'bad' || check.level === 'warn')) return 'issues';
    if (checks.some(check => check.level === 'pending')) return 'pending';
    return 'clean';
  }

  const reviewStateMatches = task => reviewState === 'all' || reviewVerdict(task) === reviewState;

  async function readDrawingIssue(path) {
    const raw = String(path || '').trim();
    if (raw.startsWith('<svg')) return window.MathTasksLib.drawingIssues(raw);
    // Растровый рисунок робот не читает — о нём судит человек.
    if (!/\.svg(?:$|\?)/i.test(raw)) return null;
    try {
      const res = await fetch(getTaskImageUrl(raw), { cache: 'no-store' });
      return res.ok ? window.MathTasksLib.drawingIssues(await res.text()) : 'файл чертежа не открывается';
    } catch {
      return 'файл чертежа не открывается';
    }
  }

  /* Чертежи читаем сразу после загрузки очереди, по восемь за раз. Пока
     чертёж не прочитан, задача не попадает ни в одну из двух кучек. */
  async function loadReviewDrawings() {
    if (reviewDrawingsLoading) return;
    const paths = [...new Set(reviewAll.flatMap(task => [task.condition_image, task.solution_image]).filter(Boolean))]
      .filter(path => !reviewDrawings.has(path));
    if (!paths.length) return;
    reviewDrawingsLoading = true;
    try {
      for (let i = 0; i < paths.length; i += 8) {
        const batch = paths.slice(i, i + 8);
        const results = await Promise.all(batch.map(readDrawingIssue));
        batch.forEach((path, k) => reviewDrawings.set(path, results[k]));
      }
    } finally {
      reviewDrawingsLoading = false;
    }
    applyReviewFilter(true);
    await renderReviewCard();
  }

  function renderReviewTriage() {
    const bar = byId('adm-review-triage');
    if (!bar) return;
    bar.hidden = !reviewAll.length;
    if (!reviewAll.length) return;
    const scope = reviewAll.filter(task => reviewInScope(task));
    const count = { all: scope.length, clean: 0, issues: 0, pending: 0 };
    const reasons = new Map();
    for (const task of scope) {
      const verdict = reviewVerdict(task);
      count[verdict]++;
      if (verdict !== 'issues') continue;
      for (const check of reviewChecks(task)) {
        const label = REVIEW_REASONS[`${check.code}:${check.level}`];
        if (label) reasons.set(label, (reasons.get(label) || 0) + 1);
      }
    }
    bar.querySelectorAll('[data-review-count]').forEach(el => { el.textContent = count[el.dataset.reviewCount] ?? ''; });
    bar.querySelectorAll('[data-review-state]').forEach(btn => {
      const on = btn.dataset.reviewState === reviewState;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const reasonsEl = byId('adm-review-reasons');
    if (reasonsEl) {
      const top = [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([label, n]) => `${label} — ${n}`);
      reasonsEl.textContent = [
        reviewNotice,
        top.length ? `Чаще всего: ${top.join(', ')}` : '',
        count.pending ? `читаем чертежи: ${count.pending}` : ''
      ].filter(Boolean).join(' · ');
    }
    const publish = byId('adm-review-publish-clean');
    if (publish) {
      publish.disabled = !count.clean;
      publish.textContent = `Опубликовать без замечаний: ${count.clean}`;
      const scopeLabel = reviewScopeLabel();
      publish.title = `Черновики, в которых робот ничего не нашёл${scopeLabel ? ` — ${scopeLabel}` : ''}. Перед публикацией откроется список.`;
    }
  }

  function renderReviewChecks(task) {
    const checksEl = byId('adm-review-checks');
    if (!checksEl || !task) return;
    const checks = reviewChecks(task);
    const hasDrawing = Boolean(task.condition_image || task.solution_image);
    // Подсказка, а не замечание: чертёж нужен не каждой задаче про угол.
    const note = !hasDrawing && /черт[её]ж|рисун|график|треугольн|окружност|угол|трапеци/i.test(task.condition_latex || '')
      ? '<div class="adm-review-check info"><span class="adm-check-dot"></span><span>Чертежа нет — посмотрите, нужен ли он</span></div>'
      : '';
    checksEl.innerHTML = checks.map(check =>
      `<div class="adm-review-check ${check.level}"><span class="adm-check-dot"></span><span>${escapeHtml(check.text)}</span></div>`
    ).join('') + note;
    const chip = byId('adm-review-verdict');
    if (chip) {
      const verdict = reviewVerdict(task);
      const issues = checks.filter(check => check.level === 'bad' || check.level === 'warn').length;
      chip.hidden = false;
      chip.textContent = verdict === 'clean' ? 'Без замечаний' : (verdict === 'pending' ? 'Проверяется' : `Замечаний: ${issues}`);
      chip.className = `adm-chip ${verdict === 'clean' ? 'ok' : (verdict === 'pending' ? 'muted' : 'warn')}`;
    }
  }

  byId('adm-review-state')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-review-state]');
    if (!btn) return;
    reviewState = btn.dataset.reviewState;
    reviewNotice = '';
    applyReviewFilter();
    renderReviewCard();
  });

  /* «Опубликовать без замечаний»: список того, что уйдёт на сайт, с
     галочкой у каждой задачи. Публикуем только отмеченное и только после
     второго нажатия. */
  const publishDialog = byId('adm-publish-dialog');
  let publishBusy = false;
  const publishList = () => byId('adm-publish-list');
  const publishBoxes = () => [...(publishList()?.querySelectorAll('input[type="checkbox"]') || [])];
  const publishPicked = () => publishBoxes().filter(box => box.checked).map(box => Number(box.value));

  function setPublishStatus(text, isError = false) {
    const el = byId('adm-publish-status');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text;
    el.classList.toggle('is-error', isError);
  }

  function paintPublishConfirm() {
    const boxes = publishBoxes();
    const n = publishPicked().length;
    const btn = byId('adm-publish-confirm');
    if (btn) {
      btn.disabled = !n || publishBusy;
      btn.textContent = n ? `Опубликовать ${n} ${tasksAcc(n)}` : 'Ничего не выбрано';
    }
    const all = byId('adm-publish-all');
    if (all) {
      all.checked = boxes.length > 0 && n === boxes.length;
      all.indeterminate = n > 0 && n < boxes.length;
    }
  }

  function openPublishDialog() {
    if (!publishDialog) return;
    const lib = window.MathTasksLib;
    const clean = reviewAll.filter(task => reviewInScope(task) && reviewVerdict(task) === 'clean');
    if (!clean.length) return;
    publishList().innerHTML = clean.map(task => {
      const topic = reviewTopicOf(task);
      const grade = task.grade ?? topic?.grade;
      const path = [grade ? gradeText(grade) : '', topic?.title || 'без темы'].filter(Boolean).join(' · ');
      const text = lib.latexToPlainText ? lib.latexToPlainText(task.condition_latex || '', 140) : String(task.condition_latex || '');
      return `<label class="adm-publish-row">
        <input type="checkbox" value="${escapeHtml(String(task.id))}" checked />
        <span class="adm-publish-id">#${escapeHtml(String(task.id))}</span>
        <span class="adm-publish-text">${escapeHtml(text || task.title || '')}</span>
        <span class="adm-publish-path">${escapeHtml(path)}</span>
      </label>`;
    }).join('');
    setPublishStatus('');
    paintPublishConfirm();
    publishDialog.showModal();
  }

  async function publishPickedTasks() {
    if (publishBusy) return;
    const ids = publishPicked();
    if (!ids.length) return;
    publishBusy = true;
    paintPublishConfirm();
    setPublishStatus(`Публикуем ${ids.length} ${tasksAcc(ids.length)}…`);
    const done = [];
    let failure = '';
    let renumberFailed = false;
    const doneTopics = new Set();
    try {
      // Кусками по сотне: список номеров уходит в адрес запроса.
      for (let i = 0; i < ids.length; i += 100) {
        // position 0 — пересчёт ниже поставит их в конец своих подтем.
        const { data, error } = await db.from('tasks').update({ is_published: true, position: 0 }).in('id', ids.slice(i, i + 100)).select('id,topic_id');
        if (error) { failure = error.message; break; }
        for (const row of data || []) {
          done.push(String(row.id));
          if (row.topic_id) doneTopics.add(row.topic_id);
        }
      }
      // Пока номера не пересчитаны, окно занято: второе действие не начнётся.
      for (const topicId of doneTopics) {
        if (!(await rebalanceTaskPositions(topicId))) renumberFailed = true;
      }
    } catch (err) {
      failure = err?.message || String(err);
    } finally {
      publishBusy = false;
    }
    const doneSet = new Set(done);
    for (const list of [tasks, taskIndex]) {
      for (const row of list) if (doneSet.has(String(row.id))) row.is_published = true;
    }
    reviewAll = reviewAll.filter(task => !doneSet.has(String(task.id)));
    reviewNotice = done.length ? `Опубликовано ${done.length} ${tasksAcc(done.length)}${renumberFailed ? '.' + RENUMBER_FAILED_NOTE : ''}` : '';
    updateReviewChip();
    applyReviewFilter(true);
    await renderReviewCard();
    if (failure || done.length < ids.length) {
      // Вышедшие убираем из списка — повторное нажатие отправит только остальные.
      publishBoxes().forEach(box => { if (doneSet.has(box.value)) box.closest('.adm-publish-row')?.remove(); });
      setPublishStatus(`Опубликовано ${done.length} из ${ids.length}. Остальные не вышли${failure ? `: ${failure}` : ''}. Можно нажать ещё раз.`, true);
      paintPublishConfirm();
      return;
    }
    publishDialog.close();
  }

  byId('adm-review-publish-clean')?.addEventListener('click', openPublishDialog);
  byId('adm-publish-confirm')?.addEventListener('click', publishPickedTasks);
  byId('adm-publish-cancel')?.addEventListener('click', () => { if (!publishBusy) publishDialog?.close(); });
  byId('adm-publish-list')?.addEventListener('change', paintPublishConfirm);
  byId('adm-publish-all')?.addEventListener('change', event => {
    publishBoxes().forEach(box => { box.checked = event.target.checked; });
    paintPublishConfirm();
  });
  // Пока идёт публикация, Esc окно не закрывает: итог должен быть виден.
  publishDialog?.addEventListener('cancel', event => { if (publishBusy) event.preventDefault(); });

  byId('adm-review-filters')?.addEventListener('change', event => {
    const select = event.target.closest('[data-review-level]');
    if (!select) return;
    const level = select.dataset.reviewLevel;
    reviewPick[level] = select.value;
    /* Сменили класс или тему — выбор ниже мог остаться от прошлой темы.
       Оставляем его, только если он ещё встречается под новым выбором. */
    for (const lower of REVIEW_LEVELS.slice(REVIEW_LEVELS.indexOf(level) + 1)) {
      if (reviewPick[lower] === 'all') continue;
      const stillThere = reviewAll.some(task =>
        reviewMatchesAbove(task, lower) && reviewKey[lower](task) === reviewPick[lower]);
      if (!stillThere) reviewPick[lower] = 'all';
    }
    applyReviewFilter();
    renderReviewCard();
  });

  byId('adm-review-filters')?.addEventListener('click', event => {
    if (!event.target.closest('#adm-review-filter-reset')) return;
    reviewPick = { grade: 'all', topic: 'all', sub: 'all' };
    applyReviewFilter();
    renderReviewCard();
  });

  async function loadReviewQueue(preserveIndex = false) {
    if (!shell || !adminAppStarted || !db) return;
    reviewLoading = true;
    const progressEl = byId('adm-review-progress');
    if (progressEl && !reviewQueue.length) progressEl.textContent = 'Загружаем…';
    try {
      const { data, error } = await db.from('tasks')
        .select('*')
        .eq('is_published', false)
        .order('created_at', { ascending: false });
      if (error) {
        if (progressEl) progressEl.textContent = 'Ошибка загрузки';
        return;
      }
      /* Черновики внутри работ (свои задания работы, kontroldarbs из
         scripts/add-paper.mjs) в решебник не идут: им не место в очереди,
         иначе «Опубликовать без замечаний» выложит их в каталог. */
      const drafts = data || [];
      const inPapers = new Set();
      for (let i = 0; i < drafts.length; i += 200) {
        const ids = drafts.slice(i, i + 200).map(task => task.id);
        const { data: items, error: itemsError } = await db.from('exam_paper_items').select('task_id').in('task_id', ids);
        if (itemsError) {
          if (progressEl) progressEl.textContent = 'Ошибка загрузки';
          return;
        }
        (items || []).forEach(item => inPapers.add(item.task_id));
      }
      reviewAll = drafts.filter(task => !inPapers.has(task.id));
      applyReviewFilter(preserveIndex);
      await renderReviewCard();
    } finally {
      reviewLoading = false;
    }
    loadReviewDrawings();
  }

  function getTaskImageUrl(raw) {
    if (!raw || typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('<svg')) {
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(trimmed);
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:') || trimmed.startsWith('/')) {
      return trimmed;
    }
    if (window.MathTasks?.imageUrl) {
      return window.MathTasks.imageUrl(trimmed);
    }
    if (window.MathTasks?.db) {
      const bucket = window.MathTasks.IMAGE_BUCKET || 'task-images';
      return window.MathTasks.db.storage.from(bucket).getPublicUrl(trimmed)?.data?.publicUrl || trimmed;
    }
    return trimmed;
  }

  async function renderReviewCard() {
    const card = byId('adm-review-card');
    const empty = byId('adm-review-empty');
    const progress = byId('adm-review-progress');
    if (!card || !empty) return;

    if (!reviewQueue.length) {
      card.hidden = true;
      empty.hidden = false;
      /* Черновики в выборке есть, но не подходят под «без замечаний» или
         «с замечаниями» — очередь не разобрана, пусто только в этой кучке. */
      const inScope = reviewAll.filter(task => reviewInScope(task));
      const [title, text] = !inScope.length || reviewState === 'all'
        ? ['Очередь разобрана', 'Новые задачи появятся здесь после генератора или импорта.']
        : reviewState === 'clean'
          ? ['Задач без замечаний здесь нет', inScope.some(task => reviewVerdict(task) === 'pending')
            ? 'Робот ещё читает чертежи — через пару секунд список обновится.'
            : 'Откройте «С замечаниями»: у каждой задачи видно, что поправить.']
          : ['Замечаний нет', 'Робот ничего не нашёл во всей выборке — задачи можно опубликовать кнопкой выше.'];
      setShellText('#adm-review-empty-title', title);
      setShellText('#adm-review-empty-text', text);
      if (progress) progress.textContent = inScope.length ? `0 из ${inScope.length}` : 'Очередь пуста';
      return;
    }

    card.hidden = false;
    empty.hidden = true;
    const task = reviewQueue[Math.min(reviewIndex, reviewQueue.length - 1)];
    if (!task) return;

    if (progress) {
      // При фильтре счёт идёт внутри него — видно, сколько ещё осталось.
      const scope = reviewScopeLabel();
      progress.textContent = `${reviewIndex + 1} из ${reviewQueue.length}${scope ? ` · ${scope}` : ''}`;
    }

    const idEl = byId('adm-review-id');
    if (idEl) idEl.textContent = `#${task.id}`;

    const titleEl = byId('adm-review-title');
    if (titleEl) titleEl.textContent = task.title || `Задача #${task.id}`;

    const topic = topics.find(t => t.id === task.topic_id);
    const sub = task.subtopic_id ? subtopics.find(s => s.id === task.subtopic_id) : null;
    const grade = task.grade ?? topic?.grade;
    const pathParts = [];
    if (grade) pathParts.push(gradeText(grade));
    if (topic?.subject_id) {
      const subject = subjects.find(s => s.id === topic.subject_id);
      if (subject?.title) pathParts.push(subject.title);
    }
    if (topic?.title) pathParts.push(topic.title);
    if (sub?.code) pathParts.push(`${sub.code} ${sub.title || ''}`.trim());
    else if (sub?.title) pathParts.push(sub.title);
    const pathEl = byId('adm-review-path');
    if (pathEl) pathEl.textContent = pathParts.join(' · ') || 'Без темы';

    const diffEl = byId('adm-review-diff');
    if (diffEl) diffEl.textContent = task.difficulty || 'Средний';

    const hasLv = Boolean((task.condition_latex_lv || '').trim());
    const lvEl = byId('adm-review-lv');
    if (lvEl) {
      lvEl.textContent = hasLv ? 'RU + LV' : 'только RU';
      lvEl.className = `adm-chip ${hasLv ? 'ok' : 'warn'}`;
    }

    // Условие задачи с рендерингом KaTeX
    const hasRuCond = Boolean((task.condition_latex || '').trim());
    const hasLvCond = Boolean((task.condition_latex_lv || '').trim());
    const condEl = byId('adm-review-cond');
    const condLvWrap = byId('adm-review-cond-lv-wrap');
    const condLvEl = byId('adm-review-cond-lv');

    if (condEl) {
      renderMath(condEl, hasRuCond ? task.condition_latex : (hasLvCond ? task.condition_latex_lv : '—'));
    }
    if (condLvWrap && condLvEl) {
      if (hasRuCond && hasLvCond) {
        condLvWrap.hidden = false;
        renderMath(condLvEl, task.condition_latex_lv);
      } else {
        condLvWrap.hidden = true;
        condLvEl.textContent = '';
      }
    }

    const condImgWrap = byId('adm-review-cond-img');
    if (condImgWrap) {
      const imgUrl = getTaskImageUrl(task.condition_image);
      if (imgUrl) {
        condImgWrap.hidden = false;
        condImgWrap.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="Чертёж к условию" />`;
      } else {
        condImgWrap.hidden = true;
        condImgWrap.innerHTML = '';
      }
    }

    // Решение и ответ с рендерингом KaTeX
    const hasRuSol = Boolean((task.solution_latex || '').trim() || (task.answer_latex || '').trim());
    const hasLvSol = Boolean((task.solution_latex_lv || '').trim() || (task.answer_latex_lv || '').trim());
    const solEl = byId('adm-review-sol');
    const solLvWrap = byId('adm-review-sol-lv-wrap');
    const solLvEl = byId('adm-review-sol-lv');

    if (solEl) {
      const parts = [];
      if (task.solution_latex && task.solution_latex.trim()) parts.push(task.solution_latex);
      if (task.answer_latex && task.answer_latex.trim()) parts.push(`Ответ: ${task.answer_latex}`);
      if (!parts.length && hasLvSol) {
        if (task.solution_latex_lv && task.solution_latex_lv.trim()) parts.push(task.solution_latex_lv);
        if (task.answer_latex_lv && task.answer_latex_lv.trim()) parts.push(`Atbilde: ${task.answer_latex_lv}`);
      }
      renderMath(solEl, parts.join('\n\n') || '—');
    }

    if (solLvWrap && solLvEl) {
      if (hasRuSol && hasLvSol) {
        const lvParts = [];
        if (task.solution_latex_lv && task.solution_latex_lv.trim()) lvParts.push(task.solution_latex_lv);
        if (task.answer_latex_lv && task.answer_latex_lv.trim()) lvParts.push(`Atbilde: ${task.answer_latex_lv}`);
        solLvWrap.hidden = false;
        renderMath(solLvEl, lvParts.join('\n\n'));
      } else {
        solLvWrap.hidden = true;
        solLvEl.textContent = '';
      }
    }

    const solImgWrap = byId('adm-review-sol-img');
    if (solImgWrap) {
      const imgUrl = getTaskImageUrl(task.solution_image);
      if (imgUrl) {
        solImgWrap.hidden = false;
        solImgWrap.innerHTML = `<img src="${escapeHtml(imgUrl)}" alt="Рисунок к решению" />`;
      } else {
        solImgWrap.hidden = true;
        solImgWrap.innerHTML = '';
      }
    }

    // Язык карточки — по переключателю «Русский / Latviešu / RU + LV».
    applyReviewLang(task);

    // Кросс-теги
    const tagsEl = byId('adm-review-tags');
    if (tagsEl) {
      tagsEl.innerHTML = '';
      try {
        const { data: tagLinks } = await db.from('task_tags').select('tags(title)').eq('task_id', task.id);
        const tagNames = (tagLinks || []).map(tl => tl.tags?.title).filter(Boolean);
        if (tagNames.length) {
          tagsEl.innerHTML = tagNames.map(t => `<span class="adm-chip">${escapeHtml(t)}</span>`).join('');
        }
      } catch (_) {}
    }

    // Автопроверки: формулы, ответ, перевод, числа RU и LV, подпись, чертёж.
    renderReviewChecks(task);

    // Откуда
    const originEl = byId('adm-review-origin');
    if (originEl) {
      // Источник задачи в базе не хранится — показываем только то, что известно точно.
      const fmt = iso => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
      const lines = [];
      if (task.created_at) lines.push(`Создана ${fmt(task.created_at)}`);
      if (task.updated_at && fmt(task.updated_at) !== fmt(task.created_at || task.updated_at)) lines.push(`изменена ${fmt(task.updated_at)}`);
      originEl.textContent = lines.join(', ') || '—';
    }
  }

  /* Язык в «Проверке»: русский, латышский или оба рядом (латышский справа).
     Выбор помнится. Отсутствующий перевод называется прямо, а не прячется. */
  const REVIEW_LANG_KEY = 'mt-admin-review-lang';
  let reviewLang = 'ru';
  try {
    const saved = localStorage.getItem(REVIEW_LANG_KEY);
    if (['ru', 'lv', 'both'].includes(saved)) reviewLang = saved;
  } catch {}

  function paintReviewLang() {
    document.querySelectorAll('[data-review-lang]').forEach(btn => {
      const on = btn.dataset.reviewLang === reviewLang;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  function applyReviewLang(task) {
    paintReviewLang();
    const both = reviewLang === 'both';
    byId('adm-review-card')?.classList.toggle('is-both', both);
    const solution = (sol, ans, word) => [
      String(sol || '').trim(),
      String(ans || '').trim() ? `${word}: ${String(ans).trim()}` : ''
    ].filter(Boolean).join('\n\n');
    const ru = { cond: String(task.condition_latex || '').trim(), sol: solution(task.solution_latex, task.answer_latex, 'Ответ') };
    const lv = { cond: String(task.condition_latex_lv || '').trim(), sol: solution(task.solution_latex_lv, task.answer_latex_lv, 'Atbilde') };
    const set = (el, text, empty) => {
      if (!el) return;
      if (text) renderMath(el, text);
      else el.innerHTML = `<span class="adm-review-missing">${empty}</span>`;
    };
    const main = reviewLang === 'lv' ? lv : ru;
    set(byId('adm-review-cond'), main.cond, reviewLang === 'lv' ? 'Латышского условия нет' : 'Русского условия нет');
    set(byId('adm-review-sol'), main.sol, reviewLang === 'lv' ? 'Латышского решения и ответа нет' : 'Решения и ответа нет');
    const condLvWrap = byId('adm-review-cond-lv-wrap');
    const solLvWrap = byId('adm-review-sol-lv-wrap');
    if (condLvWrap) condLvWrap.hidden = !both;
    if (solLvWrap) solLvWrap.hidden = !both;
    if (both) {
      set(byId('adm-review-cond-lv'), lv.cond, 'Перевода нет');
      set(byId('adm-review-sol-lv'), lv.sol, 'Перевода нет');
    }
  }

  document.querySelectorAll('[data-review-lang]').forEach(btn => btn.addEventListener('click', () => {
    reviewLang = btn.dataset.reviewLang;
    try { localStorage.setItem(REVIEW_LANG_KEY, reviewLang); } catch {}
    const task = reviewQueue[reviewIndex];
    if (task) applyReviewLang(task);
    else paintReviewLang();
  }));
  paintReviewLang();

  /* Пока идёт запрос, второе нажатие Enter не принимаем: оно вырезало бы
     из очереди следующую задачу, так её и не опубликовав. */
  let reviewBusy = false;

  async function approveCurrentReviewTask() {
    if (reviewBusy || !reviewQueue.length) return;
    const task = reviewQueue[reviewIndex];
    if (!task) return;
    reviewBusy = true;
    if (admReviewApprove) admReviewApprove.disabled = true;
    try {
      // position 0 — пересчёт поставит её в конец своей подтемы.
      const { data: approved, error } = await db.from('tasks').update({ is_published: true, position: 0 }).eq('id', task.id).select('id,topic_id');
      if (error || !approved?.length) {
        alert('Ошибка при публикации: ' + (error?.message || 'нет прав администратора или сессия истекла'));
        return;
      }
      task.is_published = true;
      task.position = 0;
      patchIndexRow(task.id, { is_published: true, position: 0 });
      if (!(await rebalanceTaskPositions(approved[0].topic_id, task.id))) reviewNotice = 'Опубликовано.' + RENUMBER_FAILED_NOTE;
      updateReviewChip();
      dropFromReviewQueue(task.id);
      await renderReviewCard();
    } finally {
      reviewBusy = false;
      if (admReviewApprove) admReviewApprove.disabled = false;
    }
  }

  async function editCurrentReviewTask() {
    if (!reviewQueue.length) return;
    const task = reviewQueue[reviewIndex];
    if (!task) return;
    const full = await fetchFullRow('tasks', task.id);
    if (full) {
      setTaskMode(full);
      editorReturnView = { view: 'review', taskId: full.id };
      showView('new');
    }
  }

  async function rejectCurrentReviewTask() {
    if (!reviewQueue.length) return;
    const task = reviewQueue[reviewIndex];
    if (!task) return;
    if (reviewBusy) return;
    if (!confirm(`Отклонить и удалить задачу #${task.id}? Это действие необратимо.`)) return;
    reviewBusy = true;
    if (admReviewReject) admReviewReject.disabled = true;
    try {
      const { error } = await db.from('tasks').delete().eq('id', task.id);
      if (error) {
        alert('Ошибка при удалении: ' + error.message);
        return;
      }
      if (task.condition_image) await removeFile(task.condition_image);
      if (task.solution_image) await removeFile(task.solution_image);
      taskIndex = taskIndex.filter(t => String(t.id) !== String(task.id));
      tasks = tasks.filter(t => String(t.id) !== String(task.id));
      updateReviewChip();
      dropFromReviewQueue(task.id);
      await renderReviewCard();
    } finally {
      reviewBusy = false;
      if (admReviewReject) admReviewReject.disabled = false;
    }
  }

  function skipCurrentReviewTask() {
    if (reviewQueue.length > 1) {
      reviewIndex = (reviewIndex + 1) % reviewQueue.length;
      renderReviewCard();
    }
  }

  admReviewApprove?.addEventListener('click', approveCurrentReviewTask);
  admReviewEdit?.addEventListener('click', editCurrentReviewTask);
  admReviewReject?.addEventListener('click', rejectCurrentReviewTask);
  admReviewSkip?.addEventListener('click', skipCurrentReviewTask);

  /* Каталог: список открыт сразу — без блока «Показать задачи». Сегменты
     ставят значение фильтра статуса и запускают ту же перерисовку. */
  byId('task-status-seg')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-seg-status]');
    if (!btn || !taskFilterStatus) return;
    taskFilterStatus.value = btn.dataset.segStatus;
    reviewFilterApplied = false;
    taskFilterStatus.dispatchEvent(new Event('change'));
  });
  taskFilterStatus?.addEventListener('change', paintStatusSegments);
  taskList.addEventListener('click', event => {
    if (event.target.closest('[data-reset-task-filters]')) resetTaskFilters();
  });

  /* ── Импорт: мастер «Файл → Разбор и проверка → Импорт в очередь» ──
     Ничего не попадает в базу, пока не нажата кнопка импорта. Разбор
     показывает каждую строку: готова, с ошибкой или дублирует задачу.
     Импортируются только готовые строки — той же функцией, что и окно
     импорта, поэтому темы, подтемы, чертежи и теги сохраняются одинаково. */
  const imp = {
    steps: shell ? shell.querySelectorAll('#imp-steps [data-step]') : [],
    drop: byId('imp-drop'),
    file: byId('imp-file'),
    text: byId('imp-text'),
    fileName: byId('imp-file-name'),
    analyzeBtn: byId('imp-analyze'),
    clearBtn: byId('imp-clear'),
    error: byId('imp-error'),
    result: byId('imp-result'),
    notes: byId('imp-notes'),
    rows: byId('imp-rows'),
    publish: byId('imp-publish'),
    runBtn: byId('imp-run'),
    done: byId('imp-done')
  };
  let impAnalysis = null;
  let impFilter = 'all';
  let impBusy = false;
  // «Импортировать 1 задачу», «Опубликовать 21 задачу» — винительный падеж.
  const tasksAcc = n => (declTasks(n) === 'задача' ? 'задачу' : declTasks(n));

  function setImportStep(step) {
    imp.steps.forEach(el => {
      const n = Number(el.dataset.step);
      el.classList.toggle('is-active', n === step);
      el.classList.toggle('is-done', n < step);
      if (n === step) el.setAttribute('aria-current', 'step');
      else el.removeAttribute('aria-current');
    });
  }

  function resetImportResult() {
    impAnalysis = null;
    if (imp.result) imp.result.hidden = true;
    if (imp.done) imp.done.hidden = true;
    if (imp.error) {
      imp.error.hidden = true;
      imp.error.textContent = '';
    }
    setImportStep(1);
  }

  function showImportError(message) {
    if (!imp.error) return;
    imp.error.textContent = message;
    imp.error.hidden = false;
  }

  async function loadImportSource(file) {
    if (!file || !imp.text) return;
    imp.text.value = await file.text();
    if (imp.fileName) imp.fileName.textContent = file.name;
    await analyzeImport();
  }

  async function analyzeImport() {
    if (impBusy || !imp.text) return;
    resetImportResult();
    const raw = imp.text.value.trim();
    if (imp.clearBtn) imp.clearBtn.hidden = !raw;
    if (!raw) {
      showImportError('Вставьте JSON или таблицу либо выберите файл.');
      return;
    }
    let parsed;
    try {
      // Сломанный JSON иначе молча разбирался бы как таблица и давал мусор.
      if (/^[[{]/.test(raw)) {
        try { JSON.parse(raw); } catch (err) { throw new Error(`JSON не разобрался: ${err.message}`); }
      }
      parsed = window.MathTasksLib.parseTasksImport(raw);
    } catch (err) {
      showImportError(err.message);
      return;
    }
    if (!parsed.tasks.length) {
      showImportError('Задач не найдено. В таблице первая строка — названия столбцов, и нужен столбец condition_latex (или «Условие»).');
      return;
    }
    impBusy = true;
    imp.analyzeBtn.disabled = true;
    imp.analyzeBtn.textContent = 'Разбираем…';
    try {
      // Для поиска дублей нужны условия всех задач базы — только id и текст.
      const { data: existing, error } = await window.MathTasksLib.fetchAllRows(
        () => db.from('tasks').select('id,condition_latex').order('id'));
      const analysis = window.MathTasksLib.analyzeImportRows(parsed.tasks, {
        topics,
        subtopics,
        existingConditions: existing || [],
        tags: tagsReady && allTags.length ? allTags : null,
        checkFormula: checkFormulaSyntax
      });
      impAnalysis = { parsed, ...analysis, dupCheckFailed: Boolean(error) };
      impFilter = 'all';
      renderImportAnalysis();
      setImportStep(2);
    } finally {
      impBusy = false;
      imp.analyzeBtn.disabled = false;
      imp.analyzeBtn.textContent = 'Разобрать';
    }
  }

  function renderImportAnalysis() {
    const a = impAnalysis;
    if (!a || !imp.result) return;
    imp.result.hidden = false;
    byId('imp-stat-ok').textContent = a.counts.ok;
    byId('imp-stat-bad').textContent = a.counts.bad;
    byId('imp-stat-dup').textContent = a.counts.dup;
    byId('imp-stat-new').textContent = `${a.newTopics} / ${a.newSubtopics}`;
    const notes = [`Формат: ${a.parsed.format === 'json' ? 'JSON' : 'таблица TSV (через табуляцию)'}, строк с задачами: ${a.rows.length}.`];
    if (a.dupCheckFailed) notes.push('С задачами базы сверить не удалось — дубликаты проверены только внутри файла.');
    for (const warning of a.parsed.warnings || []) notes.push(warning);
    imp.notes.innerHTML = notes.map(text => `<p>${escapeHtml(text)}</p>`).join('');
    renderImportRows();
    const n = a.counts.ok;
    imp.runBtn.textContent = n ? `Импортировать ${n} ${tasksAcc(n)}` : 'Нечего импортировать';
    imp.runBtn.disabled = !n;
  }

  function renderImportRows() {
    const a = impAnalysis;
    if (!a || !imp.rows) return;
    shell.querySelectorAll('[data-imp-filter]').forEach(btn => {
      const on = btn.dataset.impFilter === impFilter;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const head = '<div class="imp-thead"><div>№</div><div>Условие</div><div>Тема</div><div>Класс</div><div>Проверка</div></div>';
    const list = impFilter === 'bad' ? a.rows.filter(r => r.status !== 'ok') : a.rows;
    if (!list.length) {
      imp.rows.innerHTML = head + '<p class="adm-empty">Проблемных строк нет — импортируется всё.</p>';
      return;
    }
    const codes = topicCodeMap();
    imp.rows.innerHTML = head + list.map(r => {
      const cond = String(r.item.condition_latex || '').replace(/\s+/g, ' ').trim();
      const topicText = r.topic ? topicOptionText(r.topic, codes) : (r.topicTitle ? `новая: ${r.topicTitle}` : '—');
      const sub = r.subtopic
        ? `${r.subtopic.code ? r.subtopic.code + ' ' : ''}${r.subtopic.title}`
        : String(r.item.subtopic_code || r.item.subtopic_title || '').trim();
      const grade = parseFormGrade(r.grade);
      const check = r.problems.length ? r.problems.map(p => p.text).join('; ') : ['готово', ...r.notes].join(' · ');
      const full = [...r.problems.map(p => p.text), ...r.notes].join('; ') || 'готово';
      return `<div class="imp-trow ${r.status}">
        <div class="imp-n">${r.n}</div>
        <div class="imp-cond" title="${escapeHtml(cond)}">${escapeHtml(cond.slice(0, 220)) || '—'}</div>
        <div class="imp-topic" title="${escapeHtml(sub ? `${topicText} · ${sub}` : topicText)}"><span>${escapeHtml(topicText)}</span>${sub ? `<small>${escapeHtml(sub)}</small>` : ''}</div>
        <div class="imp-grade">${grade ? `${grade}. klase` : '—'}</div>
        <div class="imp-check ${r.status}" title="${escapeHtml(full)}">${escapeHtml(check)}</div>
      </div>`;
    }).join('');
  }

  async function runImport() {
    const a = impAnalysis;
    if (!a || impBusy) return;
    const okRows = a.rows.filter(r => r.status === 'ok');
    if (!okRows.length) return;
    const publishNow = Boolean(imp.publish?.checked);
    if (publishNow && !confirm(`Опубликовать ${okRows.length} ${tasksAcc(okRows.length)} на сайте сразу, без проверки?`)) return;
    impBusy = true;
    imp.runBtn.disabled = true;
    imp.analyzeBtn.disabled = true;
    setImportStep(3);
    const items = okRows.map(r => r.item);
    // Темы и подтемы создаём только для строк, которые импортируются.
    const low = value => String(value || '').trim().toLowerCase();
    const topicKeys = new Set(items.flatMap(it => [low(it.topic_title), low(it.topic_title_lv)]).filter(Boolean));
    const subKeys = new Set(items.map(it => `${low(it.topic_title)}::${low(it.subtopic_code || it.subtopic_title)}`));
    let result;
    try {
      result = await importParsedItems({
        uniqueTopics: (a.parsed.uniqueTopics || []).filter(t => topicKeys.has(low(t.title)) || topicKeys.has(low(t.title_lv))),
        uniqueSubtopics: (a.parsed.uniqueSubtopics || []).filter(s => subKeys.has(`${low(s.topic_title)}::${low(s.code || s.title)}`)),
        items,
        publishNow,
        labelOf: i => `Строка ${okRows[i].n}`,
        onProgress: (i, total) => { imp.runBtn.textContent = `Импортируем… ${i} из ${total}`; }
      });
    } catch (err) {
      result = { successCount: 0, createdTopicsCount: 0, createdSubtopicsCount: 0, uploadedFigures: 0, errors: [err.message], warnings: [] };
    } finally {
      impBusy = false;
      imp.analyzeBtn.disabled = false;
    }
    renderImportDone(result, okRows.length, publishNow);
    await loadCatalog();
    await refreshTasks();
  }

  function renderImportDone(res, total, publishNow) {
    if (!imp.done) return;
    const list = (title, items, cls) => (items.length
      ? `<div class="imp-done-list ${cls}"><strong>${title} (${items.length})</strong><ul>${items.slice(0, 20).map(t => `<li>${escapeHtml(t)}</li>`).join('')}${items.length > 20 ? `<li>…и ещё ${items.length - 20}</li>` : ''}</ul></div>`
      : '');
    const created = [
      res.createdTopicsCount ? `новых тем: ${res.createdTopicsCount}` : '',
      res.createdSubtopicsCount ? `новых подтем: ${res.createdSubtopicsCount}` : '',
      res.uploadedFigures ? `чертежей: ${res.uploadedFigures}` : ''
    ].filter(Boolean).join(', ');
    const where = res.successCount
      ? (publishNow ? 'Задачи опубликованы и уже видны на сайте.' : 'Задачи сохранены черновиками: на сайте их не видно, пока вы не опубликуете их на экране «Проверка».')
      : '';
    imp.done.innerHTML = `<div class="imp-done-title">${res.successCount ? `Импортировано ${res.successCount} из ${total}` : 'Ничего не импортировано'}</div>
      <p>${where}${created ? ` Создано: ${created}.` : ''}</p>
      ${list('Предупреждения', res.warnings || [], 'warn')}${list('Ошибки', res.errors || [], 'bad')}
      <div class="imp-done-actions">
        ${res.successCount ? `<a class="adm-btn primary" href="${publishNow ? '#tasks' : '#review'}">${publishNow ? 'Открыть каталог' : 'Перейти к проверке'}</a>` : ''}
        <button type="button" class="adm-btn soft" data-imp-restart>Новый импорт</button>
      </div>`;
    imp.done.hidden = false;
    if (imp.result) imp.result.hidden = true;
    imp.done.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function restartImport() {
    if (imp.text) imp.text.value = '';
    if (imp.fileName) imp.fileName.textContent = '';
    if (imp.clearBtn) imp.clearBtn.hidden = true;
    resetImportResult();
    imp.text?.focus();
  }

  imp.analyzeBtn?.addEventListener('click', () => analyzeImport());
  imp.runBtn?.addEventListener('click', () => runImport());
  imp.clearBtn?.addEventListener('click', restartImport);
  imp.text?.addEventListener('input', () => {
    // Текст изменился — прежний разбор больше не про него.
    if (impAnalysis || (imp.error && !imp.error.hidden) || (imp.done && !imp.done.hidden)) resetImportResult();
    if (imp.fileName) imp.fileName.textContent = '';
    if (imp.clearBtn) imp.clearBtn.hidden = !imp.text.value.trim();
  });
  imp.file?.addEventListener('change', () => {
    const file = imp.file.files?.[0];
    imp.file.value = '';
    loadImportSource(file);
  });
  imp.drop?.addEventListener('click', () => imp.file?.click());
  imp.drop?.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      imp.file?.click();
    }
  });
  /* Файл можно бросить в любое место экрана импорта: брошенный мимо зоны
     файл браузер иначе открыл бы вместо админки. */
  const onImportScreen = () => currentView === 'import' && !content.hidden;
  document.addEventListener('dragover', event => {
    if (!onImportScreen()) return;
    event.preventDefault();
    imp.drop?.classList.add('is-over');
  });
  document.addEventListener('dragleave', event => {
    if (onImportScreen() && !event.relatedTarget) imp.drop?.classList.remove('is-over');
  });
  document.addEventListener('drop', event => {
    if (!onImportScreen()) return;
    event.preventDefault();
    imp.drop?.classList.remove('is-over');
    loadImportSource(event.dataTransfer?.files?.[0]);
  });
  shell?.addEventListener('click', event => {
    const filterBtn = event.target.closest('[data-imp-filter]');
    if (filterBtn) {
      impFilter = filterBtn.dataset.impFilter;
      renderImportRows();
      return;
    }
    if (event.target.closest('[data-imp-restart]')) {
      restartImport();
      return;
    }
    const sample = event.target.closest('[data-imp-sample]');
    if (sample && imp.text) {
      const kind = sample.dataset.impSample;
      imp.text.value = (kind === 'tsv'
        ? byId('tsv-sample-code')?.textContent
        : byId('json-sample-code')?.textContent) || '';
      if (imp.fileName) imp.fileName.textContent = `образец ${sample.dataset.impSample.toUpperCase()}`;
      analyzeImport();
    }
  });

  /* ── Разделы, темы, подтемы: три колонки (макет «Админка Skola2030») ──
     Выбрали раздел — справа его темы (с фильтром по классу), выбрали тему —
     её подтемы; справа в строке — число задач. Добавление — полем внизу
     колонки, правка (✎) открывает прежнюю форму под колонками, порядок —
     стрелками, удаление — ✕. Сохраняет всё прежний код форм, поэтому
     перенумерация тем и кодов подтем работает как раньше. */
  const catState = { subject: null, grade: '', topic: null };
  let catStatusTimer = null;

  function setCatStatus(text, tone = '') {
    const el = byId('cat3-status');
    if (!el) return;
    el.textContent = text;
    el.className = `adm-cat3-status${tone ? ` ${tone}` : ''}`;
    clearTimeout(catStatusTimer);
    if (text) catStatusTimer = setTimeout(() => setCatStatus(''), 7000);
  }

  /* В каркасе прежние разделы каталога скрыты — их заменяют колонки.
     Раздел показывается, только пока в нём открыта правка. */
  function catEditorShow(sectionId, on) {
    if (!document.querySelector('.adm-shell')) return;
    ['section-subjects', 'section-topics', 'section-subtopics'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (on) el.classList.toggle('is-editing', id === sectionId);
      else if (id === sectionId) el.classList.remove('is-editing');
    });
  }

  const declTopics = n => {
    const m10 = n % 10, m100 = n % 100;
    if (m100 >= 11 && m100 <= 14) return 'тем';
    if (m10 === 1) return 'тема';
    return m10 >= 2 && m10 <= 4 ? 'темы' : 'тем';
  };
  const catAct = (kind, id, act, label, text, disabled = false) =>
    `<button type="button" class="adm-cat3-act${act === 'delete' ? ' bad' : ''}" data-cat-act="${act}" data-kind="${kind}" data-id="${id}" title="${label}" aria-label="${label}"${disabled ? ' disabled' : ''}>${text}</button>`;

  function renderCat3() {
    const root = byId('adm-cat3');
    if (!root) return;
    const counts = countPlaces();
    const codes = topicCodeMap();

    // Разделы. Темы без раздела не видны в меню сайта — их собираем отдельной строкой.
    const subjectsSorted = [...subjects].sort((a, b) => positionOf(a) - positionOf(b) || titleCompare(a, b));
    const orphans = topics.filter(t => !subjects.some(s => s.id === t.subject_id));
    const subjectOk = catState.subject === 'none' ? orphans.length > 0 : subjects.some(s => s.id === catState.subject);
    if (!subjectOk) {
      catState.subject = subjectsSorted[0]?.id ?? (orphans.length ? 'none' : null);
      catState.topic = null;
    }
    const subjectRows = subjectsSorted.map(s => {
      const n = topics.filter(t => t.subject_id === s.id).length;
      const on = catState.subject === s.id;
      return `<div class="adm-cat3-row${on ? ' is-selected' : ''}">
        <button type="button" class="adm-cat3-pick" data-cat-subject="${s.id}" aria-pressed="${on}">
          <span class="adm-cat3-name"><b>${escapeHtml(s.title)}</b>${s.title_lv ? `<small>${escapeHtml(s.title_lv)}</small>` : ''}</span>
          <span class="adm-cat3-n">${n} ${declTopics(n)}</span>
        </button>
        <span class="adm-cat3-acts">${catAct('subject', s.id, 'edit', 'Изменить раздел', '✎')}${catAct('subject', s.id, 'delete', 'Удалить раздел', '✕')}</span>
      </div>`;
    }).join('') + (orphans.length ? `<div class="adm-cat3-row${catState.subject === 'none' ? ' is-selected' : ''}">
        <button type="button" class="adm-cat3-pick" data-cat-subject="none" aria-pressed="${catState.subject === 'none'}">
          <span class="adm-cat3-name"><b>Без раздела</b><small>эти темы не видны в меню сайта</small></span>
          <span class="adm-cat3-n">${orphans.length} ${declTopics(orphans.length)}</span>
        </button>
      </div>` : '');
    byId('cat3-subjects').innerHTML = subjectRows || '<p class="adm-cat3-empty">Разделов пока нет — добавьте первый ниже.</p>';
    byId('cat3-subjects-count').textContent = subjects.length || '';

    // Темы выбранного раздела, с фильтром по классу.
    const gradeSelect = byId('cat3-grade');
    if (gradeSelect && gradeSelect.options.length <= 1) {
      gradeSelect.innerHTML = '<option value="">Все классы</option>' + PLACE_GRADES.map(({ g, label }) => `<option value="${g}">${label}</option>`).join('');
    }
    if (gradeSelect) gradeSelect.value = catState.grade;
    const grade = parseFormGrade(catState.grade);
    const subjectName = catState.subject === 'none' ? 'Без раздела' : (subjects.find(s => s.id === catState.subject)?.title || '');
    byId('cat3-topics-title').innerHTML = `Темы${subjectName ? ` <span>· ${escapeHtml(subjectName)}</span>` : ''}`;
    const pool = (catState.subject === 'none' ? orphans : topics.filter(t => t.subject_id === catState.subject))
      .filter(t => grade === null || parseFormGrade(t.grade) === grade);
    if (catState.topic && !pool.some(t => t.id === catState.topic)) catState.topic = null;
    let lastGrade;
    const topicRows = sortTopics(pool, codes).map(t => {
      const tg = parseFormGrade(t.grade);
      let head = '';
      if (grade === null && tg !== lastGrade) {
        lastGrade = tg;
        head = `<div class="adm-cat3-group">${escapeHtml(PLACE_GRADES.find(x => x.g === tg)?.label || 'Без класса')}</div>`;
      }
      const n = getTopicTaskCount(t.id, counts);
      const on = catState.topic === t.id;
      const siblings = topicSiblingsOf(t);
      const i = siblings.findIndex(x => x.id === t.id);
      return `${head}<div class="adm-cat3-row${on ? ' is-selected' : ''}">
        <button type="button" class="adm-cat3-pick" data-cat-topic="${t.id}" aria-pressed="${on}" title="${escapeHtml(t.title)}">
          <span class="adm-cat3-code">${escapeHtml(codes.get(t.id) || '—')}</span>
          <span class="adm-cat3-name">${escapeHtml(cleanTopicTitle(t.title))}</span>
          <span class="adm-cat3-n${n ? '' : ' zero'}">${n} зад.</span>
        </button>
        <span class="adm-cat3-acts">${catAct('topic', t.id, 'up', 'Выше в классе', '↑', i <= 0)}${catAct('topic', t.id, 'down', 'Ниже в классе', '↓', i < 0 || i >= siblings.length - 1)}${catAct('topic', t.id, 'edit', 'Изменить тему', '✎')}${catAct('topic', t.id, 'delete', 'Удалить тему', '✕')}</span>
      </div>`;
    }).join('');
    byId('cat3-topics').innerHTML = topicRows
      || `<p class="adm-cat3-empty">${catState.subject ? `В этом разделе нет тем${grade !== null ? ' для выбранного класса' : ''}.` : 'Выберите раздел.'}</p>`;
    const topicInput = byId('cat3-add-topic')?.querySelector('input');
    if (topicInput) topicInput.placeholder = grade !== null ? `Новая тема · ${grade}. klase` : 'Новая тема — сначала выберите класс';

    // Подтемы выбранной темы.
    const topic = topics.find(t => t.id === catState.topic);
    byId('cat3-subtopics-title').innerHTML = `Подтемы${topic ? ` <span>· ${escapeHtml(codes.get(topic.id) || cleanTopicTitle(topic.title))}</span>` : ''}`;
    const byPosition = topic ? subtopicSiblingsOf(topic.id) : [];
    const subRows = [...byPosition]
      .sort((a, b) => (a.code ? 0 : 1) - (b.code ? 0 : 1) || naturalCompare(a.code || '', b.code || '') || positionOf(a) - positionOf(b))
      .map(s => {
        const n = getSubtopicTaskCount(s.id, counts);
        const i = byPosition.findIndex(x => x.id === s.id);
        return `<div class="adm-cat3-row static">
          <span class="adm-cat3-pick" title="${escapeHtml(s.title_lv || '')}">
            <span class="adm-cat3-code">${escapeHtml(s.code || '—')}</span>
            <span class="adm-cat3-name">${escapeHtml(s.title)}</span>
            <span class="adm-cat3-n${n ? '' : ' zero'}">${n} зад.</span>
          </span>
          <span class="adm-cat3-acts">${catAct('subtopic', s.id, 'up', 'Выше в теме', '↑', i <= 0)}${catAct('subtopic', s.id, 'down', 'Ниже в теме', '↓', i >= byPosition.length - 1)}${catAct('subtopic', s.id, 'edit', 'Изменить подтему', '✎')}${catAct('subtopic', s.id, 'delete', 'Удалить подтему', '✕')}</span>
        </div>`;
      }).join('');
    byId('cat3-subtopics').innerHTML = !topic
      ? '<p class="adm-cat3-empty">Выберите тему — здесь появятся её подтемы.</p>'
      : (subRows || '<p class="adm-cat3-empty">В этой теме пока нет подтем.</p>');
    const subForm = byId('cat3-add-subtopic');
    subForm?.querySelectorAll('input, button').forEach(el => { el.disabled = !topic; });
  }

  byId('adm-cat3')?.addEventListener('click', async event => {
    const subjectBtn = event.target.closest('[data-cat-subject]');
    if (subjectBtn) {
      const value = subjectBtn.dataset.catSubject;
      catState.subject = value === 'none' ? 'none' : Number(value);
      catState.topic = null;
      renderCat3();
      return;
    }
    const topicBtn = event.target.closest('[data-cat-topic]');
    if (topicBtn) {
      catState.topic = Number(topicBtn.dataset.catTopic);
      // «Перенумеровать подтемы» в шапке работает с выбранной темой.
      if (subtopicFilterTopic) {
        fillSubtopicFilterTopicSelect();
        subtopicFilterTopic.value = String(catState.topic);
      }
      renderCat3();
      return;
    }
    const act = event.target.closest('[data-cat-act]');
    if (!act) return;
    const { kind, id } = act.dataset;
    const what = act.dataset.catAct;
    if (what === 'up' || what === 'down') {
      if (kind === 'topic') await moveTopic(id, what);
      else await moveSubtopic(id, what);
    } else if (what === 'edit') {
      const table = { subject: 'subjects', topic: 'topics', subtopic: 'subtopics' }[kind];
      const full = await fetchFullRow(table, id);
      if (!full) { setCatStatus('Не удалось загрузить для правки.', 'bad'); return; }
      ({ subject: setSubjectMode, topic: setTopicMode, subtopic: setSubtopicMode })[kind](full);
    } else if (what === 'delete') {
      const deleted = await ({ subject: deleteSubjectById, topic: deleteTopicById, subtopic: deleteSubtopicById })[kind](id);
      if (deleted && kind === 'topic' && String(catState.topic) === String(id)) catState.topic = null;
      renderCat3();
    }
  });
  byId('cat3-grade')?.addEventListener('change', event => {
    catState.grade = event.target.value;
    catState.topic = null;
    renderCat3();
  });

  // Добавление полем внизу колонки — через прежние формы, со всей их логикой.
  byId('cat3-add-subject')?.addEventListener('submit', event => {
    event.preventDefault();
    const input = event.target.querySelector('input');
    const title = input.value.trim();
    if (!title) return;
    setSubjectMode(null);
    subjectForm.elements.title.value = title;
    subjectForm.elements.position.value = Math.max(0, ...subjects.map(s => Number(s.position) || 0)) + 1;
    input.value = '';
    subjectForm.requestSubmit();
  });
  byId('cat3-add-topic')?.addEventListener('submit', event => {
    event.preventDefault();
    const input = event.target.querySelector('input');
    const title = input.value.trim();
    if (!title) return;
    const grade = parseFormGrade(catState.grade);
    if (grade === null) { setCatStatus('Выберите класс над списком тем — новая тема встанет в него.', 'warn'); return; }
    if (!catState.subject || catState.subject === 'none') { setCatStatus('Выберите раздел — тема без раздела не видна в меню сайта.', 'warn'); return; }
    setTopicMode(null);
    topicForm.elements.title.value = title;
    topicForm.elements.subject_id.value = String(catState.subject);
    topicForm.elements.grade.value = toAdminGradeVal(grade);
    topicForm.elements.position.value = nextTopicPosition(grade, catState.subject, null);
    input.value = '';
    topicForm.requestSubmit();
  });
  byId('cat3-add-subtopic')?.addEventListener('submit', event => {
    event.preventDefault();
    const input = event.target.querySelector('input');
    const title = input.value.trim();
    const topic = topics.find(t => t.id === catState.topic);
    if (!title || !topic) return;
    setSubtopicMode(null);
    if (subtopicFormGrade) subtopicFormGrade.value = toAdminGradeVal(topic.grade);
    fillSubtopicFormTopicSelect();
    subtopicTopicSelect.value = String(topic.id);
    updateSubtopicFormDefaults();
    subtopicForm.elements.title.value = title;
    input.value = '';
    subtopicForm.requestSubmit();
  });

  // Сообщения прежних форм («Тема добавлена», ошибки) — в строку под колонками.
  [subjectSuccess, topicSuccess, subtopicSuccess].forEach(el => {
    if (!el) return;
    new MutationObserver(() => {
      const text = el.textContent.trim();
      if (text) setCatStatus(text, /^(Ошибка|Не удалось)/.test(text) ? 'bad' : 'ok');
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });

  /* Высота шапки — для всего, что прилипает под ней (строка «Место»,
     карточка превью). Шапка растёт, когда кнопки переносятся. */
  const topBar = shell?.querySelector('.adm-top');
  if (topBar && 'ResizeObserver' in window) {
    new ResizeObserver(() => shell.style.setProperty('--adm-top-h', `${topBar.offsetHeight}px`)).observe(topBar);
  }

  if (shell) showView(location.hash.slice(1) || 'home', { push: false });

  initAdminApp();
})();
