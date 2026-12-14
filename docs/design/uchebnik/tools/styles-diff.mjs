// node docs/design/uchebnik/tools/styles-diff.mjs <before-dir> <after-dir> [--all]
// Сравнивает снимки docs/design/uchebnik/tools/styles.mjs: элементы, которых нет с одной стороны, и свойства с разными значениями.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [A, B, ALL] = process.argv.slice(2);
const load = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
let total = 0;
for (const f of fs.readdirSync(A).filter(f => f.endsWith('.json.gz')).sort()) {
  const id = f.replace('.json.gz', '');
  if (!fs.existsSync(path.join(B, f))) { console.log(id, 'нет снимка «после»'); total++; continue; }
  const a = load(path.join(A, f)), b = load(path.join(B, f));
  const out = [];
  const sortCls = s => s.split(/\s+/).filter(Boolean).sort().join(' '); // порядок классов не важен (8.1 поставил uc первым)
  if (sortCls(a.cls) !== sortCls(b.cls)) out.push(`  класс html: «${a.cls}» → «${b.cls}»`);
  const bm = new Map(b.rows.map(([k, v]) => [k, v]));
  const am = new Map(a.rows.map(([k, v]) => [k, v]));
  const bi = new Map(b.props.map((p, i) => [p, i]));
  const byProp = new Map();
  for (const [k, va] of a.rows) {
    const vb = bm.get(k);
    if (!vb) { out.push(`  − ${k}`); continue; }
    a.props.forEach((p, i) => {
      const j = bi.get(p); if (j === undefined) return;
      if (va[i] !== vb[j]) {
        if (!byProp.has(p)) byProp.set(p, []);
        byProp.get(p).push(`${k}: ${va[i]} → ${vb[j]}`);
      }
    });
  }
  for (const [k] of b.rows) if (!am.has(k)) out.push(`  + ${k}`);
  for (const [p, list] of byProp) {
    out.push(`  ${p} (${list.length})`);
    for (const l of list.slice(0, ALL ? 1e9 : 4)) out.push('    ' + l);
  }
  if (out.length) { total++; console.log(id); console.log(out.slice(0, ALL ? 1e9 : 60).join('\n')); }
}
console.log(total ? `отличия в ${total} снимках` : 'отличий нет');
