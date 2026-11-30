/*
 * Очередь чертежей потоков — для владельца; автозапуск дорисовки вызывает только --sheet-new (чтобы прислать лист).
 *
 *   node .claude/skills/add-tasks/scripts/figs.mjs                       сколько в очереди
 *   node .claude/skills/add-tasks/scripts/figs.mjs --sheet               листы просмотра state/figs-sheet-N.html
 *   node .claude/skills/add-tasks/scripts/figs.mjs --sheet-new           лист из 12 ещё не отправленных (state/figs-new-<id>.html),
 *                                                                        их отмечает sent; единственный режим, который зовёт дорисовка
 *   node .claude/skills/add-tasks/scripts/figs.mjs --attach 101,102      сухой прогон привязки
 *   node .claude/skills/add-tasks/scripts/figs.mjs --attach proved       все «доказанные» из очереди
 *   node .claude/skills/add-tasks/scripts/figs.mjs --attach … --apply    загрузить и привязать (страж спросит)
 *   node .claude/skills/add-tasks/scripts/figs.mjs --reject 103,104      убрать из очереди (чертёж не годится)
 *
 * Привязка: файл condition/task-<id>-v1.svg в бакет task-images (без перезаписи), ссылка в
 * condition_image — только там, где она пуста, и только у опубликованной задачи; файл ещё раз
 * проходит робота сайта.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATE, REST, H, lib, fetchAll, readJson, writeJson, batchDir, batchIds } from './common.mjs';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const listArg = flag => { const i = args.indexOf(flag); return i < 0 ? null : String(args[i + 1] || ''); };
const STORAGE = REST.replace(/\/rest\/v1\/$/, '/storage/v1/object/');

// Вся очередь: [{ batch, id, verdict, review, status }]
const entries = [];
for (const b of existsSync(join(STATE, 'batches')) ? batchIds() : []) {
  const list = readJson(join(batchDir(b), 'figs.json'));
  if (Array.isArray(list)) for (const e of list) entries.push({ ...e, batch: b });
}
const save = batch => writeJson(join(batchDir(batch), 'figs.json'),
  entries.filter(e => e.batch === batch).map(({ batch: _b, ...e }) => e));
const svgOf = e => readFileSync(join(batchDir(e.batch), 'figs', `task-${e.id}.svg`), 'utf8');
const queued = entries.filter(e => e.status === 'queued');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

const pickIds = spec => spec === 'proved' ? queued.filter(e => e.verdict === 'proved').map(e => e.id)
  : spec.split(',').map(Number).filter(Boolean);

if (args.includes('--sheet') || args.includes('--sheet-new')) {
  // --sheet-new: лист только из ещё не отправленных владельцу — когда их набралось на целый лист (12);
  // отмечает их sent, печатает «ЛИСТ: <путь>» (его присылает запуск дорисовки). Иначе — «новых мало».
  const NEW = args.includes('--sheet-new');
  const list = NEW ? queued.filter(e => !e.sent) : queued;
  if (NEW && list.length < 12) console.log(`новых чертежей ${list.length} — лист соберётся с 12`);
  else {
  const show = NEW ? list.slice(0, 12) : list;
  const rows = show.length ? await fetchAll(`tasks?select=id,is_published,condition_latex,answer_latex&id=in.(${show.map(e => e.id).join(',')})&order=id`) : [];
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const cards = show.map(e => {
    const r = byId[e.id] || {};
    const v = e.verdict === 'proved' ? '<b style="color:#0a7a2f">доказан</b>' : `<b style="color:#a26200">на просмотр</b>: ${esc(e.review.join('; '))}`;
    return `<div class="card"><div class="img">${svgOf(e)}</div><div class="cap"><b>#${e.id}</b> ${r.is_published ? '' : '(не опубликована) '}${v}<br>${esc(r.condition_latex)}<br><i>${esc(r.answer_latex)}</i></div></div>`;
  });
  const PER = 12;
  if (NEW) {
    const file = join(STATE, `figs-new-${show[0].id}.html`);
    writeFileSync(file, `<!doctype html><meta charset="utf-8"><title>Чертежи ${show[0].id}…</title><style>
body{font:12px system-ui;margin:6px;background:#fff;color:#111}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px}
.card{border:1px solid #ccc;border-radius:5px;padding:4px}.img svg{width:100%;height:auto;display:block}.cap{font-size:11px;line-height:1.3;margin-top:3px}
</style><p>Чертежи на просмотр: ${show.map(e => e.id).join(', ')}</p><div class="grid">${cards.join('')}</div>`);
    for (const e of show) e.sent = true;
    for (const b of new Set(show.map(e => e.batch))) save(b);
    console.log(`ЛИСТ: ${file}`);
    console.log(`id: ${show.map(e => e.id).join(',')}`);
  } else {
  for (let p = 0; p * PER < cards.length; p++) {
    writeFileSync(join(STATE, `figs-sheet-${p + 1}.html`), `<!doctype html><meta charset="utf-8"><title>Чертежи ${p + 1}</title><style>
body{font:12px system-ui;margin:6px;background:#fff;color:#111}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px}
.card{border:1px solid #ccc;border-radius:5px;padding:4px}.img svg{width:100%;height:auto;display:block}.cap{font-size:11px;line-height:1.3;margin-top:3px}
</style><div class="grid">${cards.slice(p * PER, (p + 1) * PER).join('')}</div>`);
  }
  console.log(`в очереди ${queued.length}; листов: ${Math.ceil(cards.length / PER)} (state/figs-sheet-*.html)`);
  }
  }
} else if (listArg('--reject') !== null) {
  const ids = new Set(pickIds(listArg('--reject')));
  const hit = queued.filter(e => ids.has(e.id));
  for (const e of hit) e.status = 'rejected';
  for (const b of new Set(hit.map(e => e.batch))) save(b);
  console.log(`убрано из очереди: ${hit.length}${ids.size !== hit.length ? `; не найдено в очереди: ${[...ids].filter(id => !hit.some(e => e.id === id))}` : ''}`);
} else if (listArg('--attach') !== null) {
  const ids = new Set(pickIds(listArg('--attach')));
  const hit = queued.filter(e => ids.has(e.id));
  if (!hit.length) { console.log('нечего привязывать'); process.exitCode = 1; }
  else {
    const rows = await fetchAll(`tasks?select=id,is_published,condition_image&id=in.(${hit.map(e => e.id).join(',')})&order=id`);
    const byId = Object.fromEntries(rows.map(r => [r.id, r]));
    const ready = [];
    for (const e of hit) {
      const r = byId[e.id];
      const svg = svgOf(e);
      const clean = lib.sanitizeSvg(svg);
      if (!r) console.log(`  #${e.id}: задачи нет в базе`);
      else if (!r.is_published) console.log(`  #${e.id}: не опубликована — пропуск`);
      else if (r.condition_image) console.log(`  #${e.id}: чертёж уже есть (${r.condition_image}) — пропуск`);
      else if (clean.error || clean.svg !== svg || lib.drawingIssues(svg)) console.log(`  #${e.id}: робот против файла — пропуск`);
      else ready.push(e);
    }
    console.log(`к привязке: ${ready.length} из ${hit.length}`);
    if (!APPLY) console.log('сухой прогон; запись — тот же запуск с --apply');
    else {
      let ok = 0;
      for (const e of ready) {
        const path = `condition/task-${e.id}-v1.svg`;
        const up = await fetch(STORAGE + 'task-images/' + path, { method: 'POST', headers: { apikey: H.apikey, Authorization: H.Authorization, 'Content-Type': 'image/svg+xml', 'x-upsert': 'false' }, body: svgOf(e) });
        // файл мог остаться от прошлой попытки, где не прошла ссылка: это тот же файл из очереди
        if (!up.ok && !/exist|duplicate/i.test(await up.text())) { console.log(`  ✗ #${e.id} загрузка: ${up.status}`); continue; }
        const patch = await fetch(REST + `tasks?id=eq.${e.id}&is_published=eq.true&condition_image=is.null`, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ condition_image: path }) });
        const j = await patch.json().catch(() => null);
        if (!patch.ok || !Array.isArray(j) || j.length !== 1) { console.log(`  ✗ #${e.id} ссылка: ${patch.status}`); continue; }
        e.status = 'attached'; ok++;
        save(e.batch);   // сразу: сбой посреди цикла не должен терять уже привязанные
      }
      console.log(`привязано: ${ok}`);
      if (ok !== ready.length) process.exitCode = 1;
    }
  }
} else {
  const by = v => queued.filter(e => e.verdict === v).length;
  console.log(`в очереди ${queued.length} (доказано ${by('proved')}, на просмотр ${by('review')}); привязано ${entries.filter(e => e.status === 'attached').length}, отклонено ${entries.filter(e => e.status === 'rejected').length}`);
}
