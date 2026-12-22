/*
 * Замена заданий опубликованных контрольных новыми: проверки файла замен, запись и откат.
 * Базу видит только через store (см. scripts/replace-paper-tasks.mjs) — в тестах он подставной.
 *
 * Старое задание не правится: у сданной работы условие берётся из tasks по id, и после правки на месте
 * старый ответ ученика стоял бы рядом с новым условием. Поэтому вставляется новый черновик, а строка
 * состава (exam_paper_items) переводится на него. Старое уходит в снятую с публикации работу-архив:
 * черновик вне работ попал бы в админке в очередь «Проверка», откуда его можно выложить в каталог.
 */

export const ARCHIVE_SLUG = 'arhivs-aizstatie-kontroldarbu-uzdevumi';
export const ARCHIVE_TITLE = 'АРХИВ (не удалять): заменённые задания контрольных';

/** Поля старого задания, которые не должны были измениться после выгрузки. */
export const ROW_COLS = ['topic_id', 'subtopic_id', 'grade', 'difficulty', 'is_published', 'position', 'title', 'title_lv',
  'condition_latex', 'condition_latex_lv', 'answer_latex', 'answer_latex_lv', 'solution_latex', 'solution_latex_lv',
  'answer_check', 'condition_image', 'solution_image'];

const prefixOf = title => (String(title ?? '').match(/^K[DV][^:]*:/) || [''])[0];

/** Файл замен против выгрузки: каждое задание ровно один раз, поля и префикс названия на месте. */
export function checkReplacements(old, replacements) {
  const problems = [];
  if (!Array.isArray(replacements)) return ['replace.mjs: export default должен быть массивом'];
  const byId = new Map(old.map(o => [o.task.id, o]));
  const seen = new Set();
  replacements.forEach((r, i) => {
    const o = byId.get(r.old);
    const name = `#${i + 1} (${r.old})`;
    if (!o) { problems.push(`${name}: такого задания нет в выгрузке`); return; }
    if (seen.has(r.old)) problems.push(`${name}: задание заменяется дважды`);
    seen.add(r.old);
    for (const k of Object.keys(r)) if (!['old', 'title', 'c', 'a', 's'].includes(k)) problems.push(`${name}: лишнее поле ${k}`);
    if (prefixOf(r.title) !== prefixOf(o.task.title_lv || o.task.title)) problems.push(`${name}: префикс названия «${prefixOf(r.title)}», у старого «${prefixOf(o.task.title_lv || o.task.title)}»`);
  });
  for (const o of old) if (!seen.has(o.task.id)) problems.push(`нет замены для ${o.task.id} (${o.slug} № ${o.item.position})`);
  return problems;
}

/**
 * Строка состава этого места. Админка при сохранении работы пересоздаёт строки, id меняется, —
 * тогда ищем по работе и заданию (старому или новому).
 */
export function locate(o, items, fresh) {
  return items.find(i => i.id === o.item.id)
    ?? items.find(i => i.paper_id === o.item.paper_id && (i.task_id === o.task.id || (fresh && i.task_id === fresh)));
}

/** База не изменилась с выгрузки. items — состав всех работ пачки, map — { старый: новый } уже вставленных. */
export function checkUnchanged(old, rows, items, map = {}) {
  const problems = [];
  const rowById = new Map(rows.map(r => [r.id, r]));
  for (const o of old) {
    const name = `${o.slug} № ${o.item.position} (${o.task.id})`;
    const row = rowById.get(o.task.id);
    if (!row) { problems.push(`${name}: задания уже нет в базе`); continue; }
    for (const col of ROW_COLS) if (String(row[col] ?? '') !== String(o.task[col] ?? '')) problems.push(`${name}: ${col} изменилось после выгрузки`);
    if (row.is_published || row.subtopic_id != null) problems.push(`${name}: это задача каталога, а не задание работы`);
    const fresh = map[o.task.id];
    const item = locate(o, items, fresh);
    if (!item) { problems.push(`${name}: строки состава больше нет`); continue; }
    for (const k of ['paper_id', 'part', 'position']) if (item[k] !== o.item[k]) problems.push(`${name}: состав работы изменился (${k})`);
    if (item.task_id !== o.task.id && !(fresh && item.task_id === fresh)) problems.push(`${name}: состав работы изменился (task_id)`);
  }
  return problems;
}

/**
 * Уже вставленные задания против файла замен. Правка replace.mjs после вставки в базу сама не попадёт:
 * на сайт вышел бы прежний текст, хотя владельцу показан новый. rows — строки базы по id из map.
 */
export function checkInserted(old, rowOf, rows, map = {}) {
  const problems = [];
  const byId = new Map(rows.map(r => [r.id, r]));
  for (const o of old) {
    const fresh = map[o.task.id];
    if (!fresh) continue;
    const row = byId.get(fresh), want = rowOf(o.task.id);
    if (!row) { problems.push(`${o.task.id}: нового задания ${fresh} нет в базе — сначала --rollback --apply`); continue; }
    // position не сверяем: пока задание не стоит в работе, его меняет автопоток задач; нигде не показывается.
    for (const col of ROW_COLS) if (col !== 'position' && String(row[col] ?? '') !== String(want[col] ?? '')) problems.push(`${o.task.id} → ${fresh}: ${col} в базе не как в replace.mjs — сначала --rollback --apply`);
  }
  return problems;
}

/**
 * Ответ на вставку мог потеряться: черновики в базе есть, а их id неизвестны. Перед вставкой в state.pending
 * записаны названия и тексты — по ним находим свои черновики. Вставка пачки атомарна: есть либо все, либо ни одного.
 */
export async function adoptPending(state, store) {
  if (!state.pending?.length) return 0;
  const drafts = await store.draftsByTitle(state.pending.map(p => p.title));
  state.map ||= {};
  let n = 0;
  for (const p of state.pending) {
    if (state.map[p.old]) continue;
    const mine = drafts.filter(d => d.title === p.title && d.condition_latex_lv === p.c && d.answer_latex_lv === p.a);
    if (mine.length > 1) throw new Error(`«${p.title}»: в базе ${mine.length} одинаковых черновика — разберите вручную`);
    if (mine.length) { state.map[p.old] = mine[0].id; n++; }
  }
  return n;
}

/**
 * Запись. state — содержимое replaced.json: { pending, archive, map: { старый: новый } }; save(state) — после
 * каждого шага. Какие места уже переведены, решает база, а не файл: ответ сервера мог потеряться после записи.
 * rowOf(старый id) — строка нового задания для вставки.
 */
export async function applyReplacements({ old, rowOf, state, save, store, log = () => {} }) {
  state.map ||= {};
  await adoptPending(state, store);
  const missing = old.filter(o => !state.map[o.task.id]);
  if (missing.length) {
    const rows = missing.map(o => rowOf(o.task.id));
    const taken = await store.titlesTaken(rows.map(r => r.title));
    if (taken.length) throw new Error(`названия уже есть в базе: ${taken.join('; ')}`);
    state.pending = missing.map((o, i) => ({ old: o.task.id, title: rows[i].title, c: rows[i].condition_latex_lv, a: rows[i].answer_latex_lv }));
    save(state);
    const ids = await store.insertTasks(rows);
    if (ids.length !== rows.length) throw new Error(`вставлено ${ids.length} из ${rows.length}`);
    missing.forEach((o, i) => { state.map[o.task.id] = ids[i]; });
    log(`вставлено новых заданий: ${ids.length}`);
  }
  delete state.pending;
  save(state);
  state.archive ||= await store.archive();
  save(state);
  await store.archiveAdd(state.archive, old.map(o => o.task.id));

  for (const [slug, group] of byPaper(old)) {
    const paper = group[0].item.paper_id;
    try {
      const before = await store.itemsOfPaper(paper);
      for (const o of group) {
        const fresh = state.map[o.task.id];
        const item = locate(o, before, fresh);
        if (item?.task_id === fresh) continue;
        if (item?.task_id !== o.task.id || await store.link(item.id, o.task.id, fresh) !== 1) throw new Error(`${slug} № ${o.item.position}: строка состава изменилась`);
      }
      const now = await store.itemsOfPaper(paper);
      const seen = await store.visible(now.map(i => i.task_id));
      if (seen >= 0 && seen !== now.length) throw new Error(`${slug}: посетитель видит ${seen} из ${now.length}`);
      log(`${slug}: заменено ${group.length}, посетитель видит ${seen < 0 ? '? (не удалось проверить)' : seen} из ${now.length}`);
    } catch (e) {
      // Работу не оставляем наполовину: возвращаем все её места, что бы ни успело записаться.
      try {
        const now = await store.itemsOfPaper(paper);
        for (const o of group) {
          const item = locate(o, now, state.map[o.task.id]);
          if (item?.task_id === state.map[o.task.id]) await store.link(item.id, state.map[o.task.id], o.task.id);
        }
      } catch (again) { throw new Error(`${e.message}; вернуть работу ${slug} тоже не вышло (${again.message})`); }
      throw e;
    }
  }
  return state;
}

/**
 * Откат: ссылки назад, старые — из архива, новые удалить или, если их уже сдавали, оставить в архиве.
 * Место, где уже третье задание, пропускается, остальные возвращаются; потом ошибка со списком.
 */
export async function rollbackReplacements({ old, state, save, store, log = () => {} }) {
  await adoptPending(state, store);
  delete state.pending;
  save(state);
  const kept = [], stuck = [], done = [];
  for (const [slug, group] of byPaper(old)) {
    const items = await store.itemsOfPaper(group[0].item.paper_id);
    for (const o of group) {
      const fresh = state.map?.[o.task.id];
      if (!fresh) continue;
      const item = locate(o, items, fresh);
      if (item?.task_id === fresh) {
        if (await store.link(item.id, fresh, o.task.id) !== 1) { stuck.push(`${slug} № ${o.item.position}: ссылка не вернулась`); continue; }
      } else if (item?.task_id !== o.task.id) {
        stuck.push(`${slug} № ${o.item.position}: в составе уже другое задание (${item?.task_id ?? 'строки нет'})`);
        continue;
      }
      done.push(o);
    }
  }
  for (const o of done) {
    const fresh = state.map[o.task.id];
    const what = await store.fate(fresh); // 'gone' — удалено прошлым, прерванным откатом
    if (what === 'delete') await store.deleteTask(fresh);
    else if (what === 'keep') { state.archive ||= await store.archive(); await store.archiveAdd(state.archive, [fresh]); kept.push(fresh); }
    if (state.archive) await store.archiveRemove(state.archive, [o.task.id]);
    delete state.map[o.task.id];
    save(state);
  }
  log(`откат: возвращено заданий ${done.length}${kept.length ? `, новые ${kept.join(', ')} нельзя удалить (их сдавали или они ещё где-то стоят) — оставлены в архиве` : ''}`);
  if (stuck.length) throw new Error(`не возвращено, разберите вручную: ${stuck.join('; ')}`);
  return kept;
}

export function byPaper(old) {
  const groups = new Map();
  for (const o of old) (groups.get(o.slug) || groups.set(o.slug, []).get(o.slug)).push(o);
  return groups;
}
