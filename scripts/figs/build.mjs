/*
 * Сборка чертежей к задачам: node scripts/figs/build.mjs specs8a [specs8b …]
 *
 * Читает файлы specs*.mjs (id задачи → функция, возвращающая рисунок Fig из figlib.mjs),
 * рисует SVG, проверяет тем же разбором, что и админка (lib.drawingIssues, lib.sanitizeSvg),
 * пишет out/task-<id>-v1.svg и листы просмотра out/sheet-<имя>-<страница>.html
 * (по 12 чертежей на страницу; если есть out/candidates.json — с подписью-условием).
 * Загрузка в базу — upload.mjs.
 *
 * Описание может быть и данными (формат scripts/lib/fig-core.mjs: pts/draw/given/ask): тогда чертёж
 * проверяется ещё и по условию и ответу задачи из базы (только чтение), а на листе виден вердикт
 * «доказан» / «на просмотр» / «ошибка». out/verdicts.json — итог по id.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { checkFig } from '../lib/fig-core.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT = join(HERE, 'out');
mkdirSync(OUT, { recursive: true });
new Function(readFileSync(join(ROOT, 'public/lib.js'), 'utf8'))();
const lib = globalThis.MathTasksLib;
const candFile = join(OUT, 'candidates.json');
const cand = existsSync(candFile) ? Object.fromEntries(JSON.parse(readFileSync(candFile, 'utf8')).map(r => [r.id, r])) : {};

// База нужна только описаниям-данным: старые specs собираются офлайн и без .env.
const readEnv = () => Object.fromEntries(readFileSync(join(ROOT, '.env'), 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#')).map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }));
async function taskRows(ids) {
  if (!ids.length) return {};
  const env = readEnv(), KEY = env.SUPABASE_ANON_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(env.SUPABASE_URL + `/rest/v1/tasks?select=id,condition_latex,condition_latex_lv,answer_latex&id=in.(${ids.join(',')})`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
  if (!res.ok) throw new Error('задачи не прочитались: ' + res.status);
  return Object.fromEntries((await res.json()).map(r => [r.id, r]));
}
const VERDICT = { proved: 'доказан', review: 'на просмотр', error: 'ОШИБКА' };
const verdicts = existsSync(join(OUT, 'verdicts.json')) ? JSON.parse(readFileSync(join(OUT, 'verdicts.json'), 'utf8')) : {};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const names = process.argv.slice(2);
if (!names.length) { console.log('Укажите файлы: node scripts/figs/build.mjs specs8a specs9c'); process.exit(1); }
const PER = 12;
let total = 0, bad = 0;
for (const name of names) {
  const specs = (await import(pathToFileURL(join(HERE, name + '.mjs')).href)).default;
  const cards = [];
  const made = {};
  for (const [id, fn] of Object.entries(specs)) {
    try { made[id] = fn(); } catch (e) { console.log(`#${id}: ОШИБКА построения — ${e.message}`); bad++; }
  }
  const rows = await taskRows(Object.keys(made).filter(id => typeof made[id].render !== 'function').map(Number));
  for (const id of Object.keys(made)) {
    let svg, note = '', rejected = false;
    try {
      if (typeof made[id].render === 'function') svg = made[id].render();
      else {
        delete verdicts[id];
        rmSync(join(OUT, `task-${id}-v1.svg`), { force: true });   // старый файл не должен пережить неудачную сборку
        const row = rows[id];
        if (!row) { console.log(`#${id}: задачи нет в базе`); bad++; continue; }
        const r = checkFig(made[id], { condition: row.condition_latex, conditionLv: row.condition_latex_lv, answer: row.answer_latex, lib });
        verdicts[id] = { verdict: r.verdict, errors: r.errors, review: r.review };
        if (r.verdict === 'error') { console.log(`#${id}: ОШИБКА — ${r.errors.join('; ')}`); bad++; }
        else console.log(`#${id}: ${VERDICT[r.verdict]}${r.review.length ? ' — ' + r.review.join('; ') : ''}`);
        if (!r.svg) continue;
        // чертёж с ошибкой не должен попасть к upload.mjs: он берёт все out/task-*-v1.svg
        if (r.verdict === 'error') { mkdirSync(join(OUT, 'rejected'), { recursive: true }); writeFileSync(join(OUT, 'rejected', `task-${id}.svg`), r.svg); rmSync(join(OUT, `task-${id}-v1.svg`), { force: true }); rejected = true; }
        svg = r.svg;
        note = `<div class="v ${r.verdict}">${VERDICT[r.verdict]}${[...r.errors, ...r.review].length ? ': ' + esc([...r.errors, ...r.review].join('; ')) : ''}</div><div class="full">${esc(row.condition_latex)}<br><i>${esc(row.answer_latex)}</i></div>`;
      }
    } catch (e) { console.log(`#${id}: ОШИБКА построения — ${e.message}`); bad++; continue; }
    if (!note) {   // описания-данные робот уже проверил в checkFig
      const clean = lib.sanitizeSvg(svg);
      const issue = lib.drawingIssues(svg);
      if (clean.error || issue) { console.log(`#${id}: ${clean.error || issue}`); bad++; }
      if (/\n/.test(svg)) { console.log(`#${id}: перевод строки в SVG`); bad++; }
    }
    if (!rejected) writeFileSync(join(OUT, `task-${id}-v1.svg`), svg);
    total++;
    const c = cand[id];
    cards.push(`<div class="card"><div class="img">${svg}</div><div class="cap"><b>#${id}</b> ${c ? c.code : ''}<br>${c && !note ? c.c.replace(/</g, '&lt;').slice(0, 95) : ''}</div>${note}</div>`);
  }
  for (let p = 0; p * PER < cards.length; p++) {
    const html = `<!doctype html><meta charset="utf-8"><title>${name} ${p + 1}</title><style>
body{font:12px system-ui;margin:6px;background:#fff;color:#111}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.card{border:1px solid #ccc;border-radius:5px;padding:4px;background:#fff}
.img svg{width:100%;height:auto;display:block;background:#fff}
.cap{font-size:10px;line-height:1.25;margin-top:2px;color:#333;max-height:38px;overflow:hidden}
.v{font-size:11px;font-weight:600;margin-top:3px}.v.proved{color:#0a7a2f}.v.review{color:#a26200}.v.error{color:#c0182b}
.full{font-size:11px;line-height:1.3;margin-top:3px;color:#222}
</style><div class="grid">${cards.slice(p * PER, (p + 1) * PER).join('')}</div>`;
    writeFileSync(join(OUT, `sheet-${name}-${p + 1}.html`), html);
  }
  console.log(`  ${name}: чертежей ${cards.length}, страниц просмотра ${Math.ceil(cards.length / PER)}`);
}
writeFileSync(join(OUT, 'verdicts.json'), JSON.stringify(verdicts, null, 1));
console.log(`собрано: ${total}; проблем: ${bad}`);
if (bad) process.exitCode = 1;
