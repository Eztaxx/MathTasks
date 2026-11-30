/*
 * Чертёж по описанию и его проверка без человека — общее ядро для scripts/figs и скилла add-tasks.
 *
 * Описание (spec) — данные, а не рисунок:
 *   { pts: { O: [0, 0], A: [5, 0], … },          модельные координаты, y вверх
 *     draw: [['circ', 'O', 'A'], ['seg', 'AB'], ['seg', 'OA', 'dash'], ['poly', 'ABC'], ['dot', 'P'],
 *            ['right', 'ACB'], ['arc', 'ACB', 2], ['tick', 'AB', 1], ['ray', 'AB'], ['line', 'MN']],
 *     given: [['ang', 'AOB', 110], ['onCirc', 'ABC', 'O'], …],   факты условия, проверяются по координатам
 *     ask:   [['ang', 'ACB']],                                    что спрашивают: мерим и сверяем с ответом
 *     hide:  ['O'],          точки без подписи (подписываются только названные в условии)
 *     dirs:  { A: [0, -1] }, направление подписи, если по умолчанию налезает
 *     W, H }
 * Подписи ставит сборка сама: буква — по имени точки, у той самой точки.
 * Отметки (tick, arc, right) должны опираться на факты given — иначе «на просмотр»: отметка может подсказать решение.
 *
 * checkFig(spec, { condition, answer, lib }) → { svg, errors, review, verdict }
 *   verdict: 'error' (чинить), 'proved' (всё сошлось), 'review' (чисто, но доказать числом не удалось).
 */
import { Fig, sub, dist, unit, dot, cross, centroid } from '../figs/figlib.mjs';

const SUBS = '₀₁₂₃₄₅₆₇₈₉';
/** «ACB» → ['A','C','B']; «A1A4A7» → ['A1','A4','A7']. */
export const names = s => String(s).match(/[A-Z]\d*/g) || [];
export const labelOf = n => n[0] + n.slice(1).replace(/\d/g, d => SUBS[d]);

const deg = r => r * 180 / Math.PI;
/** Угол AVB в градусах, 0…180. */
export const angle = (A, V, B) => {
  const u = sub(A, V), v = sub(B, V);
  return deg(Math.atan2(Math.abs(cross(u, v)), dot(u, v)));
};
const segDist = (p, a, b) => {
  const d = sub(b, a), L = dot(d, d);
  const t = L ? Math.max(0, Math.min(1, dot(sub(p, a), d) / L)) : 0;
  return dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]);
};
const lineDist = (p, a, b) => Math.abs(cross(sub(b, a), sub(p, a))) / (dist(a, b) || 1);
const sideOf = (p, a, b) => Math.sign(cross(sub(b, a), sub(p, a)));

const ANG_TOL = 0.5;       // градуса
const REL_TOL = 2e-3;      // относительная погрешность длин

/** Числа текста так же, как их видит робот сайта (lib.textNumbers). */
const numbersOf = text => String(text ?? '')
  .replace(/(\d)\\[,; ](?=\d{3}(?!\d))/g, '$1')
  .replace(/(\d)\{,\}(\d)/g, '$1.$2')
  .replace(/(\d),(\d)/g, '$1.$2')
  .match(/\d+(?:\.\d+)?/g)?.map(Number) || [];

/** Заглавные буквы-точки в формулах условия: $A_{10}$ → A10. */
export const conditionPoints = text => {
  const out = new Set();
  for (const m of String(text ?? '').matchAll(/\$([^$]+)\$/g)) {
    // «A_1, A_2, \ldots, A_{10}» — все точки ряда
    for (const r of m[1].matchAll(/([A-Z])_\{?(\d+)\}?\s*,\s*\1_\{?\d+\}?\s*,\s*\\ldots\s*,\s*\1_\{?(\d+)\}?/g))
      for (let i = Number(r[2]); i <= Number(r[3]) && i - Number(r[2]) < 60; i++) out.add(r[1] + i);
    const f = m[1].replace(/\\text\{[^}]*\}/g, ' ').replace(/\\[a-zA-Z]+/g, ' ');
    for (const p of f.matchAll(/([A-Z])(?:_\{?(\d+)\}?)?/g)) out.add(p[1] + (p[2] || ''));
  }
  return out;
};

/** Числа условия с градусом и с единицами длины — их должны покрыть факты. */
const degreeNumbers = text => numbersOf((String(text).match(/\d+(?:(?:[.,]|\{,\})\d+)?\s*(?:\^\s*\{?\\circ\}?|°)/g) || []).join(' '));
// «14 см», «$14$ см», «14\,\text{см}», «14~\text{ cm}»
const lengthNumbers = text => numbersOf((String(text).match(/\d+(?:(?:[.,]|\{,\})\d+)?\$?(?:\s|\\[,;: ]|~)*(?:\\(?:text|mathrm)\{\s*)?(?:см|мм|дм|м|cm|mm|dm|m)(?![\p{L}])/gu) || []).join(' '));

/** Слова условия, которые требуют факта на чертеже: [регулярка, нужные факты, что сказать]. */
const LEXICON = [
  [/середин|viduspunkt/i, ['mid'], 'середина'],
  [/касательн|pieskar/i, ['tan'], 'касательная'],
  [/биссектрис|bisektris/i, ['bis'], 'биссектриса'],
  [/диаметр|diametr/i, ['diam'], 'диаметр'],
  [/в (?:указанном |таком |этом |)порядке|secībā/i, ['cyc', 'order'], 'порядок точек'],
  [/высот|augstum/i, ['perp'], 'высота'],
  [/медиан|mediān/i, ['mid'], 'медиана'],
  [/равнобедренн|равносторонн|vienādsān|vienādmal/i, ['eq'], 'равные стороны'],
  [/прямоугольн\S* треугольн|taisnleņķa trijstūr/i, ['perp', 'ang90'], 'прямоугольный треугольник'],
  [/продолжени|pagarinājum/i, ['ext'], 'продолжение'],
  [/по разные стороны|pretējās pusēs|dažādās pusēs/i, ['opp'], 'по разные стороны'],
  [/по одну сторону|vienā pusē/i, ['side'], 'по одну сторону'],
  [/вертикальн\S* угл|krustleņķ/i, ['x'], 'вертикальные углы'],
  [/смежн\S* угл|blakusleņķ/i, ['line', 'ext', 'order'], 'смежные углы'],
  [/вписан|ievilkt/i, ['onCirc', 'tan', 'inside'], 'вписанная фигура'],
  [/описан|apvilkt/i, ['onCirc', 'tan'], 'описанная фигура'],
  [/симметрич|simetrisk/i, ['sym', 'mid'], 'симметрия'],
  [/периметр|perimetr/i, ['perim'], 'периметр'],
  [/больш\S* дуг|lielāk\S* lok/i, ['major'], 'большая дуга'],
  [/меньш\S* дуг|mazāk\S* lok/i, ['minor'], 'меньшая дуга'],
  [/окружност|riņķa līnij/i, ['onCirc'], 'окружность'],
  [/перпендикуляр|perpendikul/i, ['perp'], 'перпендикуляр'],
  [/параллел|paralēl/i, ['par'], 'параллельность'],
];

const labW = t => 5 + 9 * [...t].length;
/** Насколько две подписи свободны друг от друга (≥ 0 — не налезают). */
const labGap = (a, b) => Math.max(Math.abs(a.x - b.x) - (labW(a.text) + labW(b.text)) / 2 - 2, Math.abs(a.y - b.y) - 16);

/** Собрать Fig из описания. */
export function buildFig(spec) {
  const P = spec.pts || {};
  const pt = n => { if (!P[n]) throw new Error(`точки ${n} нет в pts`); return P[n]; };
  const f = new Fig({ W: spec.W || 400, H: spec.H || 260 });
  const segs = [], circles = [], drawn = new Set();
  // луч и прямая уходят за крайние точки на долю размера чертежа
  const span = (() => { const xs = Object.values(P); let m = 0; for (const a of xs) for (const b of xs) m = Math.max(m, dist(a, b)); return m || 1; })();
  const past = (from, to) => { const u = unit(sub(to, from)); return [to[0] + u[0] * 0.22 * span, to[1] + u[1] * 0.22 * span]; };
  for (const op of spec.draw || []) {
    const [k, a, b, c] = op;
    const dash = op.includes('dash');
    if (k === 'seg') { const [p, q] = names(a); drawn.add(p).add(q); f.line(pt(p), pt(q), { dash }); segs.push([pt(p), pt(q)]); }
    else if (k === 'ray' || k === 'line') {
      const [p, q] = names(a); drawn.add(p).add(q);
      if (dist(pt(p), pt(q)) < 1e-9) throw new Error(`${k} ${a}: точки совпадают`);
      const s0 = k === 'line' ? past(pt(q), pt(p)) : pt(p), s1 = past(pt(p), pt(q));
      f.line(s0, s1, { dash }); segs.push([s0, s1]);
      f.dotAt(pt(q)); if (k === 'line') f.dotAt(pt(p));   // точки посреди линии — с маркером
    }
    else if (k === 'poly') { names(a).forEach(n => drawn.add(n)); const ps = names(a).map(pt); f.poly(ps, { dash, fill: op.includes('fill') }); ps.forEach((p, i) => segs.push([p, ps[(i + 1) % ps.length]])); }
    else if (k === 'circ') { const r = typeof b === 'number' ? b : dist(pt(a), pt(b)); f.circ(pt(a), r, { dash }); circles.push([pt(a), r]); }
    else if (k === 'dot') names(a).forEach(n => { drawn.add(n); f.dotAt(pt(n)); });
    else if (k === 'right') { const [p, v, q] = names(a); f.right(pt(v), pt(p), pt(q)); }
    else if (k === 'arc') { const [p, v, q] = names(a); f.arcAng(pt(v), pt(p), pt(q), 22, typeof b === 'number' ? b : 1); }
    else if (k === 'tick') { const [p, q] = names(a); f.tick(pt(p), pt(q), typeof b === 'number' ? b : 1); }
    else throw new Error('неизвестный элемент ' + k);
  }
  const hide = new Set(spec.hide || []);
  // подписанная точка должна быть видна: не конец отрезка и не вершина — ставим точку
  for (const n of Object.keys(P)) if (!hide.has(n) && !drawn.has(n)) f.dotAt(P[n]);
  const circC = circles.length ? circles[0][0] : null;
  const cen = spec.center ? pt(spec.center) : circC || centroid(Object.values(P));
  // Подпись — от центра фигуры; если там линия или другая подпись, ищем свободное направление.
  const { T, s } = f.frame();
  const W = f.W, H = f.H;
  const px = segs.map(([a, b]) => [T(a), T(b)]);
  const pc = circles.map(([c, r]) => [T(c), r * s]);
  const placed = [];
  const room = (q, text) => {
    const w = labW(text);
    let m = Math.min(q[0] - w / 2, W - q[0] - w / 2, q[1] - 9, H - q[1] - 9) + 7;
    for (const [a, b] of px) m = Math.min(m, segDist(q, a, b));
    for (const [c, r] of pc) m = Math.min(m, Math.abs(dist(q, c) - r));
    for (const l of placed) m = Math.min(m, labGap(l, { x: q[0], y: q[1], text }) + 9);
    return m;
  };
  for (const [n, p] of Object.entries(P)) {
    if (hide.has(n)) continue;
    const text = labelOf(n);
    const at = d => { const u = unit(d), q = T(p); return [q[0] + u[0] * 15, q[1] - u[1] * 15]; };
    let d = spec.dirs?.[n] || sub(p, cen);
    if (Math.hypot(d[0], d[1]) < 1e-9) d = [0.75, -0.65];
    if (!spec.dirs?.[n] && room(at(d), text) < 9) {
      let best = room(at(d), text);
      for (let i = 0; i < 16; i++) {
        const c = [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)];
        const r = room(at(c), text);
        if (r > best + 0.5) { best = r; d = c; }
      }
    }
    { const q = at(d); placed.push({ x: q[0], y: q[1], text }); }
    f.lab(text, p, { dir: unit(d) });
  }
  return { fig: f, segs, circles };
}

/** Проверить факты по координатам; вернуть ошибки и значения. */
function checkFacts(spec) {
  const P = spec.pts || {};
  const pt = n => P[n];
  const errors = [], values = { ang: [], len: [] };
  let k = null;  // модельных единиц на единицу условия
  const lenOk = (m, v) => {
    if (k === null) { k = m / v; return true; }
    return Math.abs(m / k - v) <= REL_TOL * Math.max(1, v);
  };
  const scale = (() => { const xs = Object.values(P); let m = 0; for (const a of xs) for (const b of xs) m = Math.max(m, dist(a, b)); return m || 1; })();
  const near = d => d <= 1e-3 * scale;
  const has = list => list.every(n => pt(n));
  const radius = {};
  for (const [kd, a, b] of spec.draw || []) if (kd === 'circ' && P[a]) radius[a] = typeof b === 'number' ? b : P[b] ? dist(P[a], P[b]) : NaN;
  // отметки на чертеже — тоже утверждения: прямой угол, равные отрезки, равные углы
  const groups = { tick: {}, arc: {} };
  for (const [kd, a, b] of spec.draw || []) {
    const A = names(a);
    if (!A.every(n => P[n])) continue;
    if (kd === 'right' && Math.abs(angle(P[A[0]], P[A[1]], P[A[2]]) - 90) > 0.2) errors.push(`знак прямого угла ${a}, а угол ${angle(P[A[0]], P[A[1]], P[A[2]]).toFixed(1)}°`);
    if (kd === 'tick') (groups.tick[b || 1] ||= []).push([a, dist(P[A[0]], P[A[1]])]);
    if (kd === 'arc') (groups.arc[b || 1] ||= []).push([a, angle(P[A[0]], P[A[1]], P[A[2]])]);
  }
  for (const [kd, byN] of Object.entries(groups)) for (const list of Object.values(byN)) {
    const vals = list.map(x => x[1]);
    const tol = kd === 'tick' ? REL_TOL * scale : 0.2;
    if (Math.max(...vals) - Math.min(...vals) > tol) errors.push(`одинаковые отметки (${kd}) на неравных: ${list.map(x => x[0]).join(', ')}`);
  }
  for (const fact of spec.given || []) try {
    const [t, a, b, c] = fact;
    const A = names(a), B = names(b);
    const need = [...A, ...(typeof b === 'string' ? B : []), ...(typeof c === 'string' ? names(c) : [])];
    if (!has(need)) { errors.push(`факт ${JSON.stringify(fact)}: нет точки`); continue; }
    const bad = why => errors.push(`факт ${JSON.stringify(fact)} не выполнен на чертеже${why ? ': ' + why : ''}`);
    if (['ang', 'len', 'arc'].includes(t) && typeof b !== 'number' || t === 'ratio' && typeof c !== 'number') { errors.push(`факт ${JSON.stringify(fact)}: нет числа`); continue; }
    switch (t) {
      case 'ang': { const m = angle(pt(A[0]), pt(A[1]), pt(A[2])); values.ang.push(b); if (Math.abs(m - b) > ANG_TOL) bad(`${m.toFixed(1)}°`); break; }
      case 'len': { const m = dist(pt(A[0]), pt(A[1])); values.len.push(b); if (!lenOk(m, b)) bad(); break; }
      case 'arc': { const m = angle(pt(A[0]), pt(c), pt(A[1])); values.ang.push(b); if (Math.abs(m - Math.min(b, 360 - b)) > ANG_TOL) bad(`${m.toFixed(1)}°`); break; }
      case 'eq': if (Math.abs(dist(pt(A[0]), pt(A[1])) - dist(pt(B[0]), pt(B[1]))) > REL_TOL * scale) bad(); break;
      case 'eqAng': if (Math.abs(angle(pt(A[0]), pt(A[1]), pt(A[2])) - angle(pt(B[0]), pt(B[1]), pt(B[2]))) > ANG_TOL) bad(); break;
      case 'ratio': { const m = dist(pt(A[0]), pt(A[1])) / dist(pt(B[0]), pt(B[1])); if (Math.abs(m - c) > REL_TOL * Math.max(1, c)) bad(m.toFixed(3)); break; }
      case 'onCirc': { const r = A.map(n => dist(pt(n), pt(b)));
        if (radius[b] !== undefined) r.push(radius[b]); else if (A.length < 2) { bad('окружность с центром ' + b + ' не нарисована'); break; }
        if (Math.max(...r) - Math.min(...r) > REL_TOL * scale) bad(); break; }
      case 'mid': case 'diam': { const [p, q] = t === 'mid' ? B : A; const m = t === 'mid' ? A[0] : b;
        if (!near(dist(pt(m), [(pt(p)[0] + pt(q)[0]) / 2, (pt(p)[1] + pt(q)[1]) / 2]))) bad(); break; }
      case 'on': if (!near(segDist(pt(A[0]), pt(B[0]), pt(B[1])))) bad(); break;
      case 'line': if (!near(lineDist(pt(A[0]), pt(B[0]), pt(B[1])))) bad(); break;
      case 'x': { const C = names(c); if (!near(segDist(pt(A[0]), pt(B[0]), pt(B[1]))) || !near(segDist(pt(A[0]), pt(C[0]), pt(C[1])))) bad(); break; }
      case 'perp': if (Math.abs(dot(unit(sub(pt(A[1]), pt(A[0]))), unit(sub(pt(B[1]), pt(B[0]))))) > 0.01) bad(); break;
      case 'par': if (Math.abs(cross(unit(sub(pt(A[1]), pt(A[0]))), unit(sub(pt(B[1]), pt(B[0]))))) > 0.01) bad(); break;
      case 'bis': { const [v, d] = A, [p, vv, q] = B; if (v !== vv) { bad('луч начинается не в вершине угла'); break; }
        const a1 = angle(pt(p), pt(v), pt(d)), a2 = angle(pt(d), pt(v), pt(q)), all = angle(pt(p), pt(v), pt(q));
        if (Math.abs(a1 - a2) > ANG_TOL || Math.abs(a1 + a2 - all) > ANG_TOL) bad(); break; }
      case 'tan': { const [p, tp] = A; if (radius[b] !== undefined && Math.abs(dist(pt(tp), pt(b)) - radius[b]) > REL_TOL * scale) { bad('точка касания не на окружности'); break; } if (Math.abs(dot(unit(sub(pt(p), pt(tp))), unit(sub(pt(b), pt(tp))))) > 0.01) bad(); break; }
      case 'cyc': { if (A.length < 4) { bad('порядок проверяется для 4 точек и больше'); break; } const O = pt(b); const th = A.map(n => Math.atan2(pt(n)[1] - O[1], pt(n)[0] - O[0]));
        const steps = th.map((x, i) => ((th[(i + 1) % th.length] - x) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI));
        const total = steps.reduce((s, x) => s + x, 0);
        // по кругу в одну сторону: сумма шагов ровно один оборот (в обратную — тоже один)
        const backSteps = steps.map(x => 2 * Math.PI - x), back = backSteps.reduce((s, x) => s + x, 0);
        if (Math.abs(total - 2 * Math.PI) > 1e-6 && Math.abs(back - 2 * Math.PI) > 1e-6) bad(); break; }
      case 'major': case 'minor': { const [p, q] = B; const sC = sideOf(pt(A[0]), pt(p), pt(q)), sO = sideOf(pt(c), pt(p), pt(q));
        if (sO !== 0 && (t === 'major' ? sC !== sO : sC === sO)) bad(); break; }
      case 'side': case 'opp': { const [p, q] = names(c); const s1 = sideOf(pt(A[0]), pt(p), pt(q)), s2 = sideOf(pt(B[0]), pt(p), pt(q));
        if (near(lineDist(pt(A[0]), pt(p), pt(q))) || near(lineDist(pt(B[0]), pt(p), pt(q))) || (t === 'side' ? s1 !== s2 : s1 === s2)) bad(); break; }
      case 'order': { if (A.length < 3) { bad('порядок — для 3 точек и больше'); break; }
        const [p0, p1] = [pt(A[0]), pt(A[A.length - 1])], d = sub(p1, p0), L = dot(d, d);
        if (!(L > 0)) { bad('крайние точки совпадают'); break; }
        const ts = A.map(n => dot(sub(pt(n), p0), d) / L);
        if (A.some(n => !near(lineDist(pt(n), p0, p1))) || ts.some((x, i) => i && x <= ts[i - 1] + 1e-6)) bad(); break; }
      case 'ext': { const [p, q] = B; const d = sub(pt(q), pt(p)), L = dot(d, d);   // точка A[0] на продолжении PQ за Q
        if (!(L > 0)) { bad('точки отрезка совпадают'); break; }
        if (!near(lineDist(pt(A[0]), pt(p), pt(q))) || dot(sub(pt(A[0]), pt(p)), d) / L <= 1 + 1e-6) bad(); break; }
      case 'perim': { if (typeof b !== 'number') { errors.push(`факт ${JSON.stringify(fact)}: нет числа`); break; }
        if (A.length < 3) { bad('периметр — от 3 точек'); break; }
        const m = A.reduce((s, n, i) => s + dist(pt(n), pt(A[(i + 1) % A.length])), 0); values.len.push(b); if (!lenOk(m, b)) bad(); break; }
      case 'sym': { const [p, q] = names(c); const P1 = pt(A[0]), P2 = pt(B[0]);   // A и B симметричны относительно прямой PQ
        const M = [(P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2];
        if (near(dist(pt(p), pt(q)))) { bad('точки прямой совпадают'); break; }
        if (!near(lineDist(M, pt(p), pt(q))) || (dist(P1, P2) > 1e-9 && Math.abs(dot(unit(sub(P2, P1)), unit(sub(pt(q), pt(p))))) > 0.01)) bad(); break; }
      case 'ratioAng': { if (typeof c !== 'number') { errors.push(`факт ${JSON.stringify(fact)}: нет числа`); break; }
        const den = angle(pt(B[0]), pt(B[1]), pt(B[2])); if (!(den > ANG_TOL)) { bad('нулевой угол'); break; }
        const m = angle(pt(A[0]), pt(A[1]), pt(A[2])) / den; if (!(Math.abs(m - c) <= 0.01 * Math.max(1, c))) bad(m.toFixed(3)); break; }
      case 'inside': { const ps = B.map(pt); const s = ps.map((p, i) => sideOf(pt(A[0]), p, ps[(i + 1) % ps.length]));
        if (!(s.every(x => x > 0) || s.every(x => x < 0))) bad(); break; }
      default: errors.push(`неизвестный факт ${t}`);
    }
  } catch (e) { errors.push(`факт ${JSON.stringify(fact)}: ${e.message}`); }
  return { errors, values, k };
}

/** Проверка раскладки в пикселях: подписи в поле, не друг на друге, не на линиях, точки не слиплись. */
function checkLayout(fig, segs, circles) {
  const out = [];
  const { W, H, labels, points, T } = fig.layout();
  const px = segs.map(([a, b]) => [T(a), T(b)]);
  const pc = circles.map(([c, r]) => [T(c), Math.abs(T([c[0] + r, c[1]])[0] - T(c)[0])]);
  for (const l of labels) {
    const w = labW(l.text);
    if (l.x - w / 2 < 2 || l.x + w / 2 > W - 2 || l.y - 9 < 2 || l.y + 9 > H - 2) out.push(`подпись ${l.text} выходит за поле`);
    for (const [a, b] of px) if (segDist([l.x, l.y], a, b) < 7) { out.push(`подпись ${l.text} на линии`); break; }
    for (const [c, r] of pc) if (Math.abs(dist([l.x, l.y], c) - r) < 6) { out.push(`подпись ${l.text} на окружности`); break; }
  }
  for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
    const a = labels[i], b = labels[j];
    if (labGap(a, b) < 0) out.push(`подписи ${a.text} и ${b.text} налезают`);
  }
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++)
    if (dist([points[i].x, points[i].y], [points[j].x, points[j].y]) < 12) out.push(`точки ${points[i].text} и ${points[j].text} слиплись`);
  return out;
}

const hasNumber = (list, v, tol) => list.some(n => Math.abs(n - v) <= tol);

/** Отметки, которые не опираются на факты условия: равенство, прямой угол, равные углы
 *  ученик видит как данное — значит, оно должно быть в given (иначе отметка может подсказать решение). */
function unsupportedMarks(spec) {
  const out = [];
  const segKey = s => names(s).slice(0, 2).sort().join('');
  const angKey = s => { const [p, v, q] = names(s); return v + [p, q].sort().join(''); };
  // равенства из условия — объединение множеств (AB = AC и AC = AD дают одну группу)
  const parent = new Map();
  const find = x => { while (parent.has(x) && parent.get(x) !== x) x = parent.get(x); return x; };
  const join = keys => { for (const k of keys) if (!parent.has(k)) parent.set(k, k); for (const k of keys.slice(1)) parent.set(find(k), find(keys[0])); };
  const right = new Set(), perps = [], givenAng = new Set(), lens = {}, angs = {};
  for (const [t, a, b] of spec.given || []) {
    const A = names(a);
    if (t === 'eq') join(['s' + segKey(a), 's' + segKey(b)]);
    if (t === 'mid') { const [p, q] = names(b); join(['s' + segKey(A[0] + p), 's' + segKey(A[0] + q)]); }
    if (t === 'diam') join(['s' + segKey(A[0] + b), 's' + segKey(A[1] + b)]);
    if (t === 'onCirc' || t === 'cyc') join(A.map(n => 's' + segKey(n + b)));   // радиусы одной окружности
    if (t === 'len') (lens[b] ||= []).push('s' + segKey(a));
    if (t === 'eqAng') join(['a' + angKey(a), 'a' + angKey(b)]);
    if (t === 'bis') { const [v, d] = A, [p, , q] = names(b); join(['a' + angKey(p + v + d), 'a' + angKey(d + v + q)]); }
    if (t === 'ang') { (angs[b] ||= []).push('a' + angKey(a)); givenAng.add(angKey(a)); if (b === 90) right.add(angKey(a)); }
    if (t === 'perp') perps.push([names(a), names(b)]);
  }
  for (const list of [...Object.values(lens), ...Object.values(angs)]) if (list.length > 1) join(list);
  // точки, про которые дано «лежит на прямой/отрезке PQ»: прямая PQ проходит и через них
  const onLine = [];
  for (const [t, a, b, c] of spec.given || []) {
    if (t === 'on' || t === 'line' || t === 'ext') onLine.push([names(b), names(a)[0]]);
    if (t === 'x') { onLine.push([names(b), names(a)[0]]); onLine.push([names(c), names(a)[0]]); }
    if (t === 'order') { const A = names(a); for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) onLine.push([[A[i], A[j]], ...A]); }
  }
  const lineSet = L => { const s = new Set(L); for (const [M, ...ps] of onLine) if (M.every(n => s.has(n)) || M.every(n => L.includes(n))) ps.forEach(p => s.add(p)); return s; };
  const asked = new Set((spec.ask || []).filter(f => f[0] === 'ang').map(f => angKey(f[1])));
  for (const k of asked) givenAng.add(k);
  const same = (x, y) => parent.has(x) && parent.has(y) && find(x) === find(y);
  const groups = { tick: {}, arc: {} };
  for (const [kd, a, b] of spec.draw || []) {
    if (kd === 'tick') (groups.tick[b || 1] ||= []).push(segKey(a));
    if (kd === 'arc') (groups.arc[b || 1] ||= []).push(angKey(a));
    if (kd === 'right') {
      const [p, v, q] = names(a);
      // прямой угол дан: угол 90°, касательная или перпендикуляр, одна прямая которого идёт по стороне VP, другая — по VQ
      // прямые фактов perp вместе с точками, лежащими на них; угол pvq прямой, если одна прямая идёт по vp, другая — по vq
      const byPerp = perps.some(([a1, a2]) => {
        const L1 = lineSet(a1), L2 = lineSet(a2);
        return L1.has(v) && L2.has(v) && ((L1.has(p) && L2.has(q)) || (L1.has(q) && L2.has(p)));
      });
      // прямой угол при касании — ключевой шаг решения, а знак на спрошенном угле — сам ответ
      if (asked.has(angKey(a))) out.push(`знак прямого угла ${a} на спрошенном угле — это ответ`);
      else if (!right.has(angKey(a)) && !byPerp) out.push(`отметка прямого угла ${a} не из условия`);
    }
  }
  for (const [kd, byN] of Object.entries(groups)) for (const list of Object.values(byN)) {
    const pre = kd === 'tick' ? 's' : 'a';
    if (list.length < 2) {
      // одна дуга — просто «вот этот угол» (данный или спрошенный); одна чёрточка ничего не значит
      if (kd === 'tick' || !givenAng.has(list[0])) out.push(`одиночная отметка ${kd === 'tick' ? 'отрезка' : 'угла'} ${list[0]} не из условия`);
      continue;
    }
    for (const x of list.slice(1)) if (!same(pre + list[0], pre + x)) { out.push(`отметка равенства ${list[0]} = ${x} не из условия`); break; }
  }
  return out;
}

/** Главная проверка. lib — MathTasksLib (sanitizeSvg, drawingIssues). */
export function checkFig(spec, { condition = '', conditionLv = '', answer = '', lib } = {}) {
  const errors = [], review = [];
  let built;
  try { built = buildFig(spec); } catch (e) { return { svg: '', errors: ['построение: ' + e.message], review, verdict: 'error' }; }
  const svg = built.fig.render();
  // 1. робот сайта
  if (lib) {
    const clean = lib.sanitizeSvg(svg);
    if (clean.error) errors.push('sanitizeSvg: ' + clean.error);
    else if (clean.svg !== undefined && clean.svg !== svg) errors.push('sanitizeSvg меняет файл');
    const issue = lib.drawingIssues(svg);
    if (issue) errors.push('робот: ' + issue);
  }
  if (/\n/.test(svg)) errors.push('перевод строки в SVG');
  if (/NaN|Infinity|undefined/.test(svg)) errors.push('в SVG NaN/undefined — координата не число (circumcircle и incircle дают { c, r }, точка — .c)');
  if (svg.length > 8000) errors.push(`SVG длиннее 8000 знаков (${svg.length})`);
  // 2. факты
  const facts = checkFacts(spec);
  errors.push(...facts.errors);
  // 3. подписи против условия
  const cond = conditionPoints(condition);
  for (const n of conditionPoints(conditionLv)) cond.add(n);
  for (const q of spec.quantities || []) cond.delete(q);   // $S$, $P$, $R$ — величины, а не точки
  const shown = Object.keys(spec.pts || {}).filter(n => !(spec.hide || []).includes(n));
  for (const n of shown) if (!cond.has(n)) errors.push(`подпись ${labelOf(n)} не названа в условии`);
  for (const n of cond) if (!spec.pts?.[n]) errors.push(`точка ${labelOf(n)} из условия не нарисована`);
    else if ((spec.hide || []).includes(n)) errors.push(`точка ${labelOf(n)} названа в условии, а подпись спрятана`);
  // 4. числа: факты из условия и условие покрыто фактами
  const condNums = numbersOf(condition);
  for (const v of [...facts.values.ang, ...facts.values.len]) if (!hasNumber(condNums, v, 1e-9)) review.push(`число ${v} в фактах не из условия`);
  for (const v of degreeNumbers(condition)) if (!hasNumber(facts.values.ang, v, 1e-9)) review.push(`${v}° из условия не проверено фактом`);
  for (const v of lengthNumbers(condition)) if (!hasNumber(facts.values.len, v, 1e-9)) review.push(`длина ${v} из условия не проверена фактом`);
  // 5. слова условия требуют фактов
  const kinds = new Set((spec.given || []).map(f => f[0]));
  if ((spec.given || []).some(f => f[0] === 'ang' && f[2] === 90)) kinds.add('ang90');
  if ((spec.ask || []).some(f => f[0] === 'perim')) kinds.add('perim');   // «найдите периметр» — спрошен, а не дан
  for (const [re, need, what] of LEXICON) if ((re.test(condition) || re.test(conditionLv)) && !need.some(n => kinds.has(n))) review.push(`в условии «${what}», а факта нет`);
  // 5б. отметки на чертеже — только то, что дано
  review.push(...unsupportedMarks(spec));
  // 6. спрошенное = ответ
  const ansNums = numbersOf(String(answer).replace(/_\{?\d+\}?/g, ''));   // индексы A_1 — не числа ответа
  if (!(spec.ask || []).length) review.push('нет ask: ответ по чертежу не сверен');
  const measured = [];
  for (const [t, a] of spec.ask || []) try {
    const A = names(a);
    if (t === 'perim' ? A.length < 3 : A.length !== (t === 'ang' ? 3 : 2)) { errors.push(`ask ${t} ${a}: нужно ${t === 'ang' ? 3 : t === 'perim' ? 'от 3' : 2} букв`); continue; }
    if (!A.every(n => spec.pts?.[n])) { errors.push(`ask ${a}: нет точки`); continue; }
    let m;
    if (t === 'ang') m = angle(spec.pts[A[0]], spec.pts[A[1]], spec.pts[A[2]]);
    else if (t === 'len' || t === 'perim') {
      if (facts.k === null) { review.push(`ask ${a}: длину не с чем сравнить (нет len в фактах)`); continue; }
      m = (t === 'len' ? dist(spec.pts[A[0]], spec.pts[A[1]]) : A.reduce((s, n, i) => s + dist(spec.pts[n], spec.pts[A[(i + 1) % A.length]]), 0)) / facts.k;
    }
    else { errors.push(`ask ${t}: неизвестный вид`); continue; }
    const tol = t === 'ang' ? ANG_TOL : Math.max(0.01, REL_TOL * m);
    measured.push([m, tol]);
    // корень, π, дробь в ответе: буквальных чисел не сравнить — это на просмотр, а не ошибка
    if (!hasNumber(ansNums, m, tol)) (/\\sqrt|\\pi|\\frac/.test(answer) ? review : errors).push(`ask ${t} ${a}: на чертеже ${m.toFixed(2)}, в ответе ${ansNums.join(', ') || 'чисел нет'}`);
  } catch (e) { errors.push(`ask ${JSON.stringify([t, a])}: ${e.message}`); }
  if ((spec.ask || []).length) for (const v of ansNums) if (!measured.some(([m, tol]) => Math.abs(m - v) <= tol)) review.push(`число ${v} из ответа по чертежу не сверено`);
  // 7. раскладка
  errors.push(...checkLayout(built.fig, built.segs, built.circles));
  const verdict = errors.length ? 'error' : review.length ? 'review' : 'proved';
  return { svg, errors, review, verdict };
}
