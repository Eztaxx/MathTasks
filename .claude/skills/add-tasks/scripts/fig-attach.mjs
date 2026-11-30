/*
 * Привязка одного чертежа к задаче — общая для figs.mjs (владелец) и fig-check.mjs (дорисовка без просмотра).
 * Файл condition/task-<id>-v1.svg в бакет task-images (без перезаписи), ссылка в condition_image — только у
 * опубликованной задачи с пустым condition_image; перед загрузкой файл ещё раз проходит робота сайта.
 */
import { REST, H, lib } from './common.mjs';

const STORAGE = REST.replace(/\/rest\/v1\/$/, '/storage/v1/object/');

/** → { ok: true } или { ok: false, why } */
export async function attachFig(id, svg) {
  try { return await attach(id, svg); } catch (e) { return { ok: false, why: 'сеть: ' + e.message, transient: true }; }
}
async function attach(id, svg) {
  const clean = lib.sanitizeSvg(svg);
  if (clean.error || clean.svg !== svg || lib.drawingIssues(svg)) return { ok: false, why: 'робот против файла' };
  const path = `condition/task-${id}-v1.svg`;
  const up = await fetch(STORAGE + 'task-images/' + path, { method: 'POST', headers: { apikey: H.apikey, Authorization: H.Authorization, 'Content-Type': 'image/svg+xml', 'x-upsert': 'false' }, body: svg });
  // файл мог остаться от прошлой попытки, где не прошла ссылка: это тот же файл (дорисовка заранее отсеивает чужие старые)
  if (!up.ok && !/exist|duplicate/i.test(await up.text())) return { ok: false, why: `загрузка: ${up.status}`, transient: up.status >= 500 || [408, 425, 429].includes(up.status) };
  const patch = await fetch(REST + `tasks?id=eq.${id}&is_published=eq.true&condition_image=is.null`, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ condition_image: path }) });
  const j = await patch.json().catch(() => null);
  if (!patch.ok || !Array.isArray(j) || j.length !== 1) return { ok: false, why: `ссылка: ${patch.status}`, transient: !patch.ok };
  return { ok: true };
}
