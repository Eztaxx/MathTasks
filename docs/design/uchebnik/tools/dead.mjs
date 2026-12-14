// node docs/design/uchebnik/tools/dead.mjs <repo> <out.json> [css-файлы через запятую]
// Статический поиск мёртвых правил (PLAN-8, «Как доказываем», п. 1).
// Селектор мёртв, если вне скобок (:not/:is/:where/:has не считаются) требует класс или id, которого нет
// ни в одной странице, ни в клиентском JS, ни в воркере. Правило мёртво, если мертвы все селекторы списка.
// Консервативно: класс жив, если встречается где угодно как слово или начинается с «динамического» префикса
// ('grade-' + n, `is-${x}` …) или с префикса из белого списка.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const REPO = path.resolve(process.argv[2] || ".");
const OUT = process.argv[3];
const FILES = (process.argv[4] || 'nachala.css,style.css').split(',');
const require = createRequire(path.join(REPO, 'package.json'));
const postcss = require('postcss');

const WHITELIST = ['katex', 'mord', 'mrel', 'mbin', 'mop', 'mopen', 'mclose', 'mpunct', 'minner', 'vlist', 'mfrac', 'msupsub',
  'sizing', 'reset-size', 'size', 'fontsize', 'delimsizing', 'nulldelimiter', 'strut', 'pstrut', 'base', 'mspace', 'mtable',
  'arraycolsep', 'col-align', 'hline', 'frac-line', 'sqrt', 'hide-tail', 'svg-align', 'overline', 'underline', 'accent', 'mathnormal',
  'mathit', 'mathbf', 'mathrm', 'textrm', 'amsrm', 'boldsymbol', 'op-symbol', 'large-op', 'small-op', 'stretchy', 'brace',
  'grade-', 'subj-', 'is-', 'has-', 'lvl-', 'level-', 'theme-', 'lang-', 'color-', 'tag-', 'diff-'];

// ── Корпус: где классы могут появиться
function walk(dir, ok, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, ok, out); else if (ok(e.name)) out.push(p);
  }
  return out;
}
const corpusFiles = [
  ...fs.readdirSync(REPO).filter(f => f.endsWith('.html')).map(f => path.join(REPO, f)),
  ...walk(path.join(REPO, 'public'), n => /\.(js|html|json|svg|webmanifest)$/.test(n)),
  ...walk(path.join(REPO, 'worker'), n => /\.(js|mjs|html)$/.test(n)),
  ...walk(path.join(REPO, 'src'), n => /\.(js|mjs|html)$/.test(n)),
];
const corpus = corpusFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');
const dynPrefixes = new Set();
const shortPrefixes = new Set(); // 'l' + n, `l${x}` — без дефиса: жив только «префикс + буквы/цифры» без дефиса
for (const m of corpus.matchAll(/(?<![\w-])([a-z][a-z0-9_-]*)(?:\$\{|['"`]\s*\+)/gi)) (m[1].endsWith('-') ? dynPrefixes : shortPrefixes).add(m[1]);
const prefixes = [...WHITELIST.filter(w => w.endsWith('-')), ...dynPrefixes];
const exact = new Set(WHITELIST.filter(w => !w.endsWith('-')));
const seen = new Map();
function alive(name) {
  if (seen.has(name)) return seen.get(name);
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ok = exact.has(name) || prefixes.some(p => name.startsWith(p)) ||
    [...shortPrefixes].some(p => name.startsWith(p) && /^\w+$/.test(name.slice(p.length))) || new RegExp(`(^|[^\\w-])${esc}($|[^\\w-])`).test(corpus);
  seen.set(name, ok);
  return ok;
}

// ── Разбор селектора: что он требует вне скобок
function splitTop(sel) {
  const out = []; let depth = 0, cur = '', q = null;
  for (const ch of sel) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function topLevel(sel) { // вырезать всё в скобках () и []
  let depth = 0, out = '';
  for (const ch of sel) {
    if (ch === '(' || ch === '[') { depth++; continue; }
    if (ch === ')' || ch === ']') { depth--; continue; }
    if (depth === 0) out += ch;
  }
  return out;
}
function deadReason(sel) {
  const top = topLevel(sel);
  for (const m of top.matchAll(/([.#])(-?[_a-zA-Z][\w-]*)/g)) {
    // «.8» в числах не встречается вне скобок; псевдоэлементы начинаются с «:»
    if (!alive(m[2])) return m[1] + m[2];
  }
  return null;
}

const report = {};
for (const file of FILES) {
  const src = fs.readFileSync(path.join(REPO, file), 'utf8');
  const root = postcss.parse(src, { from: file });
  const dead = [], partial = [];
  let deadLines = 0, rules = 0;
  root.walkRules(rule => {
    if (rule.parent?.type === 'atrule' && /keyframes/i.test(rule.parent.name)) return;
    rules++;
    const sels = splitTop(rule.selector);
    const why = sels.map(deadReason);
    const ctx = []; for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) if (p.type === 'atrule') ctx.unshift('@' + p.name + ' ' + p.params);
    const lines = rule.source.end.line - rule.source.start.line + 1;
    if (why.every(Boolean)) {
      dead.push({ line: rule.source.start.line, lines, selector: rule.selector.replace(/\s+/g, ' '), why: [...new Set(why)], ctx: ctx.join(' ') });
      deadLines += lines;
    } else if (why.some(Boolean)) {
      partial.push({ line: rule.source.start.line, dead: sels.filter((_, i) => why[i]), why: [...new Set(why.filter(Boolean))] });
    }
  });
  report[file] = { totalLines: src.split('\n').length, rules, deadRules: dead.length, deadLines, partialRules: partial.length, dead, partial };
  console.log(`${file}: правил ${rules}, мёртвых ${dead.length} (${deadLines} строк), частично мёртвых списков ${partial.length}`);
}
const missing = [...seen].filter(([, ok]) => !ok).map(([n]) => n).sort();
report.missingNames = missing;
report.corpusFiles = corpusFiles.map(f => path.relative(REPO, f));
report.dynPrefixes = [...dynPrefixes].sort();
console.log('нет в корпусе:', missing.length, 'имён; динамических префиксов:', dynPrefixes.size, '; файлов корпуса:', corpusFiles.length);
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
