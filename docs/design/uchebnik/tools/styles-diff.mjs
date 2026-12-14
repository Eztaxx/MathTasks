// node docs/design/uchebnik/tools/styles-diff.mjs <before-dir> <after-dir> [--all]
// Сравнивает снимки docs/design/uchebnik/tools/styles.mjs: элементы, которых нет с одной стороны, и свойства с разными значениями.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [A, B, ALL] = process.argv.slice(2);
// Допуск 0,25 px: ширина текста гуляет на сотые–десятые доли пикселя, пока догружается шрифт.
const TOL = 0.25;
const num = /-?\d*\.?\d+(?:e-?\d+)?/g;
const same = (x, y) => {
  if (x === y) return true;
  if (x.replace(num, '#') !== y.replace(num, '#')) return false;
  const nx = x.match(num), ny = y.match(num);
  return nx.every((v, i) => Math.abs(parseFloat(v) - parseFloat(ny[i])) <= TOL);
};
const load = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
let total = 0, visGone = 0, visNew = 0;
for (const f of fs.readdirSync(A).filter(f => f.endsWith('.json.gz')).sort()) {
  const id = f.replace('.json.gz', '');
  if (!fs.existsSync(path.join(B, f))) { console.log(id, 'нет снимка «после»'); total++; continue; }
  const a = load(path.join(A, f)), b = load(path.join(B, f));
  const out = [];
  const sortCls = s => s.split(/\s+/).filter(Boolean).sort().join(' '); // порядок классов не важен (8.1 поставил uc первым)
  if (sortCls(a.cls) !== sortCls(b.cls)) out.push(`  класс html: «${a.cls}» → «${b.cls}»`);
  const bm = new Map(b.rows.map(([k, v]) => [k, v]));
  const am = new Map(a.rows.map(([k, v]) => [k, v]));
  const seen = (row) => (row[2] === undefined ? '' : row[2] ? ' ВИДИМ' : ' (скрыт)');
  const bi = new Map(b.props.map((p, i) => [p, i]));
  const byProp = new Map();
  for (const row of a.rows) {
    const [k, va] = row;
    const vb = bm.get(k);
    if (!vb) { out.push(`  − ${k}${seen(row)}`); if (row[2]) visGone++; continue; }
    a.props.forEach((p, i) => {
      const j = bi.get(p); if (j === undefined) return;
      if (!same(va[i], vb[j])) {
        if (!byProp.has(p)) byProp.set(p, []);
        byProp.get(p).push(`${k}: ${va[i]} → ${vb[j]}`);
      }
    });
  }
  for (const row of b.rows) if (!am.has(row[0])) { out.push(`  + ${row[0]}${seen(row)}`); if (row[2]) visNew++; }
  for (const [p, list] of byProp) {
    out.push(`  ${p} (${list.length})`);
    for (const l of list.slice(0, ALL ? 1e9 : 4)) out.push('    ' + l);
  }
  if (out.length) { total++; console.log(id); console.log(out.slice(0, ALL ? 1e9 : 60).join('\n')); }
}
console.log(total ? `отличия в ${total} снимках; видимых элементов убрано ${visGone}, добавлено ${visNew}` : 'отличий нет');
