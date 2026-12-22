/* Разбор ответа конспекта «Теория»: какие значения и выражения в нём названы.
   Нужен tests/theory.test.js, чтобы число в ответе нельзя было написать без проверки. */
export const formulas = text => [...text.matchAll(/\$([^$]+)\$/g)].map(m => m[1]);

const clean = tex => tex
  .replace(/(\d)(\\[,; ]|~|\s)+(?=\d{3}(?!\d))/g, '$1') // разряды: 12\,000
  .replace(/\\(left|right|displaystyle|quad|qquad)(?![a-z])/g, ' ').replace(/\\[,;:! ]/g, ' ').replace(/~/g, ' ')
  
  .replace(/_(?:\{([^}]*)\}|(\\?[a-z0-9]))/gi, (_, long, one) => `_${(long ?? one).replace(/-/g, 'm').replace(/\+/g, 'p').replace(/\W/g, '')} `) // a_{n-1} → «a_nm1»: своя переменная
  .replace(/\^\{?\\circ\}?|\\%|°/g, ' ').replace(/\{,\}/g, '.').replace(/(\d),(\d)/g, '$1.$2').replace(/[−–]/g, '-').replace(/\\[dt]frac/g, '\\frac').replace(/\\frac\s*(\d)\s*(\d)/g, '\\frac{$1}{$2}');

const VAR = /^[a-z](_\w+)?$/i;
const noIndex = tex => tex.replace(/_\w+/g, '');

/* Выражение LaTeX → функция от букв. Непонятное — ошибка, а не пропуск. */
export function compile(tex) {
  const src = clean(tex);
  const tokens = src.match(/\d+(?:\.\d+)?|\\[a-z]+|[a-z]_\w+|\S/gi) || [];
  let i = 0;
  const bad = () => { throw new Error(`не разобрать «${tex}» — запиши ответ проще`); };
  const take = t => { if (tokens[i] !== t) bad(); i += 1; };
  const group = () => { take('{'); const e = sum(); take('}'); return e; };
  const argument = () => {
    if (tokens[i] === '{') return group();
    const t = tokens[i] || bad(); // \frac12, x^2: один знак
    i += 1;
    if (/^\d$/.test(t)) return () => Number(t);
    if (VAR.test(t)) return v => v[t];
    return bad();
  };
  function base() {
    const t = tokens[i];
    i += 1;
    if (/^\d/.test(t)) {
      const n = Number(t);
      // Смешанное число: 2\dfrac{1}{3} — сумма, а не произведение.
      const mixed = /^\\frac\{\d+\}\{\d+\}/.test(tokens.slice(i, i + 7).join(''));
      if (mixed && Number.isInteger(n)) { const f = base(); return v => n + f(v); }
      return () => n;
    }
    if (VAR.test(t || '')) return v => v[t];
    if (t === '\\pi') return () => Math.PI;
    if (t === '\\frac') { const a = argument(), b = argument(); return v => a(v) / b(v); }
    if (t === '\\sqrt') {
      let n = () => 2;
      if (tokens[i] === '[') { i += 1; n = sum(); take(']'); }
      const a = argument();
      return v => { const x = a(v), k = n(v); return x < 0 && k % 2 ? -((-x) ** (1 / k)) : k === 2 ? Math.sqrt(x) : x ** (1 / k); };
    }
    if (t === '(' || t === '[' || t === '{') { const e = sum(); take({ '(': ')', '[': ']', '{': '}' }[t]); return e; }
    if (t === '|') { const e = sum(); take('|'); return v => Math.abs(e(v)); }
    return bad();
  }
  function power() {
    if (tokens[i] === '-') { i += 1; const e = power(); return v => -e(v); }
    const a = base();
    if (tokens[i] !== '^') return a;
    i += 1;
    const n = argument();
    return v => a(v) ** n(v);
  }
  function product() { // «2ab», «3(x+1)» — множители без знака
    let e = power();
    while (i < tokens.length && /^(\d|[a-z([{]|\\(?:frac|sqrt|pi)$)/i.test(tokens[i])) {
      if (/^\d/.test(tokens[i]) && /^\d/.test(tokens[i - 1])) bad(); // «2 3» — не произведение
      const a = e, b = power(); e = v => a(v) * b(v); }
    return e;
  }
  function term() {
    let e = product();
    while (['\\cdot', '\\times', '*', ':', '/', '\\div'].includes(tokens[i])) {
      const times = ['\\cdot', '\\times', '*'].includes(tokens[i]);
      i += 1;
      const a = e, b = product();
      e = times ? v => a(v) * b(v) : v => a(v) / b(v);
    }
    return e;
  }
  function sum() {
    let e = term();
    while (tokens[i] === '+' || tokens[i] === '-') {
      const sign = tokens[i] === '+' ? 1 : -1;
      i += 1;
      const a = e, b = term();
      e = v => a(v) + sign * b(v);
    }
    return e;
  }
  const run = sum();
  if (i < tokens.length) bad();
  return { run, vars: [...new Set(tokens.filter(t => VAR.test(t)))] };
}

const RELATION = /(\\(?:approx|leqslant|geqslant|leq|geq|le|ge|lt|gt|neq|ne|in|sim|cong|parallel|perp)(?![a-z])|[=<>])/;

/* Части ответа: { tex, value, set, digits } — число, { tex, vars, run } — выражение с буквами.
   Имена слева («x_1 =», «f(2) =», «S_{ABC} =», «\angle A =») — не части. */
export function answerParts(text) {
  return formulas(text).filter(tex => !/^\s*\^/.test(tex)).flatMap(tex => {
    // Имя точки, угла и «все числа» — не значения.
    const pieces = clean(tex).replace(/\\angle\s*\d+/g, 'A').replace(/\\mathbb\{[A-Z]\}/g, ' ').replace(/[A-Z]'?\s*(?=\([^()]*;)/g, ' ').split(RELATION);
    return pieces.flatMap((piece, k) => {
      if (k % 2 || !piece.trim()) return [];
      const relation = pieces[k - 1];
      const bare = noIndex(piece);
      const name = !/\d/.test(bare) && (
        /^[\sA-Z:'+()\-]*$/.test(bare.replace(/\\(angle|triangle|sphericalangle|frac|overline|vec|alpha|beta|gamma|varphi)(?![a-z])|[{}]/g, ' '))
        || (/^\s*[a-z]'?\s*$/i.test(bare) && relation !== '=' && pieces.length > 1)
        || (k === 0 && pieces.length > 1));
      if (name || (k === 0 && pieces.length > 1 && /^\s*[a-z]\s*\([^()]*\)\s*$/i.test(bare))) return [];
      const set = piece.includes('\\{');
      const list = piece.replace(/\\(cup|cap|emptyset|varnothing|setminus|infty|\{|\})(?![a-z])/g, ';');
      const split = list.includes(';') ? list.replace(/[()[\]]/g, ' ').split(/[;,]/) : list.split(',');
      return split.map(part => part.trim()).filter(part => part && !/^[+-]$/.test(part)).flatMap(part => {
        const signs = part.includes('\\pm') ? [part.replace('\\pm', '+').replace(/^\+/, ''), part.replace('\\pm', '-')] : [part];
        return signs.map(one => {
          const { run, vars } = compile(one);
          if (vars.length) return { tex: one, vars, run };
          return { tex: one, set, value: run({}), digits: relation === '\\approx' ? (one.split('.')[1] || '').length : null };
        });
      });
    });
  });
}

export const near = (a, b) => Math.abs(a - b) <= (b === 0 ? 5e-8 : Math.min(1e-6 * Math.abs(b), 0.01));

// Стороны равенств и неравенств текста: «$2x + 3 = 11$» → «2x + 3», «11». Непонятные пропускаем.
const sidesOf = text => formulas(text).map(tex => clean(tex).split(RELATION).filter((_, k) => k % 2 === 0)
  .map(side => { try { return { tex: side.trim(), ...compile(side) }; } catch { return null; } }));
const PROBES = [0.37, 0.83, 1.29, 2.33, 4.57, -0.61, -1.43, -3.19];
/* Выражение с x (запись калькулятора, готовая функция) — это вся сторона side, а не её кусок? Буква в side может быть любой. */
const isSide = (side, fn) => {
  if (!side || side.vars.length !== 1) return false;
  let points = 0;
  for (const p of PROBES) {
    const a = side.run({ [side.vars[0]]: p }), b = fn(p);
    if (!Number.isFinite(a) && !Number.isFinite(b)) continue;
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > 1e-7 * Math.max(1, Math.abs(a))) return false;
    points += 1;
  }
  return points >= 3;
};
const numbersOf = text => (noIndex(clean(text)).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);

/* Проверка { expr, x, is }: откуда взято выражение и то ли значение требует условие.
   { known } — это целая сторона из условия или ответа; { solves } — x подтверждён:
   значение равно другой стороне, а если равенства нет (функция) — 0 или числу из условия и ответа. */
export function pointCheck({ x, is }, fn, task, answer) {
  const value = Number(is);
  let known = false, solves = false;
  const own = sidesOf(task);
  const named = [...numbersOf(task), ...numbersOf(answer)];
  for (const sides of [...own, ...sidesOf(answer)]) {
    for (const side of sides) {
      if (!isSide(side, fn)) continue;
      known = true;
      if (!Number.isFinite(value) || !own.includes(sides)) continue; // «<0» — проба знака; ответ сам себя не подтверждает
      const others = sides.filter(other => other && other !== side && !VAR.test(other.tex) && other.vars.every(name => name === side.vars[0]));
      const at = { [side.vars[0]]: x };
      if (others.length ? others.some(other => near(value, other.run(at))) : named.some(n => near(x, n)) && (value === 0 || named.some(n => near(value, n)))) solves = true;
    }
  }
  return { known, solves };
}

/* Что в ответе осталось без проверки — списком; пусто — всё проверено.
   check: { expr, x, is }, { same, as } — два выражения LaTeX равны тождественно,
   { given, solve } — буква solve, выраженная из формулы given. parse — разбор expr (MathPlotter.parseExpr). */
export function unchecked(answer, task, check, noCheck, parse) {
  const flat = tex => clean(tex).replace(/\s/g, '');
  const points = check.filter(({ expr, x, given, same }) => expr && !given && !same && x !== undefined).map(item => ({ ...item, fn: parse(item.expr) }));
  const values = [
    ...points.filter(item => pointCheck(item, item.fn, task, answer).solves).flatMap(({ x, is }) => [x, Number(is)]),
    ...check.filter(({ expr, x, given, same }) => expr && !given && !same && x === undefined).map(({ is }) => Number(is))
  ].filter(Number.isFinite);
  // Номера «a_1 = 5, a_2 = 8» — тоже данные: точки формулы a_n.
  const given = [...numbersOf(task), ...[...clean(task).matchAll(/_(\d+)/g)].map(m => Number(m[1]))];
  const parts = answerParts(answer);
  const wrong = notSatisfying(answer, task);
  return [...wrong, ...parts.filter(part => {
    if (part.vars) {
      if (check.some(({ as }) => as && flat(as) === flat(part.tex))) return false;
      if (check.some(item => item.given && solvesFor(item, part))) return false;
      // «x^2 - 9 = (x-3)(x+3)»: левая часть — из условия, если правая ей тождественна.
      if (sidesOf(task).flat().some(side => side && flat(side.tex) === flat(part.tex))
        && parts.some(other => other.vars && flat(other.tex) !== flat(part.tex) && identical(part.tex, other.tex))) return false;
      // Формула функции: две точки (одна, если в формуле одно число: y = 3x), и все названы в условии — иначе она проверяла бы сама себя.
      return new Set(points.filter(({ x, is, fn }) => isSide(part, fn) && given.includes(x) && given.some(n => near(Number(is), n))).map(({ x }) => x)).size
        < Math.max(1, Math.min(2, (noIndex(part.tex).match(/\d+(\.\d+)?/g) || []).length));
    }
    if (part.set && noCheck) return false; // элементы множества выписывают, а не вычисляют
    if (part.digits !== null) return !values.some(n => Math.abs(n - part.value) <= 0.5 * 10 ** -part.digits + 1e-9);
    return !values.some(n => near(n, part.value));
  }).map(part => part.tex)];
}

/* Подставить ответ в условие. «x = 7», «x \in (-2; 3)», «(4; 1)» → значения букв; во все
   равенства условия с этими буквами они должны подойти. Возвращает неподошедшие. */
export function notSatisfying(answer, task) {
  const conditions = formulas(task).flatMap(tex => {
    const pieces = clean(tex).split(RELATION);
    return pieces.flatMap((sign, k) => {
      if (k % 2 === 0 || !/^(=|<|>|\\[gl](eq?(slant)?|t))$/.test(sign)) return [];
      try {
        const l = compile(pieces[k - 1]), r = compile(pieces[k + 1]);
        return [{ l, r, sign: sign.replace(/\\l.*/, '<').replace(/\\g.*/, '>'), strict: /^([<>]|\\[gl]t)$/.test(sign), vars: [...new Set([...l.vars, ...r.vars])] }];
      } catch { return []; }
    });
  }).filter(({ vars }) => vars.length);
  const known = new Set(conditions.flatMap(({ vars }) => vars));
  const nameOf = letter => known.has(letter) ? [letter, ...(known.has(letter[0]) && letter[0] !== letter ? [letter[0]] : [])] : [letter[0]];
  const holds = ({ l, r, sign, strict }, at) => {
    const a = l.run(at), b = r.run(at);
    if (sign === '=') return near(a, b);
    return (!strict && near(a, b)) || (sign === '<' ? a < b : a > b);
  };
  const equal = ({ l, r }, at) => { const a = l.run(at), b = r.run(at); return near(a, b) || !Number.isFinite(a) || !Number.isFinite(b); };

  const values = {}, edges = [], pairs = [];
  for (const tex of formulas(answer)) {
    const numbers = answerParts(`$${tex}$`).filter(part => !part.vars && part.digits === null).map(part => part.value);
    const pieces = clean(tex).split(RELATION).map(piece => piece.trim());
    const at = pieces.findIndex((piece, k) => k % 2 === 0 && VAR.test(piece));
    if (at >= 0 && pieces.length > 1) {
      const exact = pieces[1] === '=' || (pieces[1] === '\\in' && pieces[2].startsWith('\\{'));
      for (const name of nameOf(pieces[at])) for (const value of numbers) (exact ? (values[name] ??= []) : edges).push(exact ? value : { name, value });
    } else if (pieces.length === 1 && numbers.length === 2 && /^[A-Z]?'?\s*\([^()]*;[^()]*\)$/.test(pieces[0])) pairs.push({ x: numbers[0], y: numbers[1] });
  }
  const bad = [];
  // Край промежутка: в каком-то неравенстве условия стороны на нём равны (или дробь не определена).
  for (const { name, value } of edges) {
    const own = conditions.filter(({ sign, vars }) => sign !== '=' && vars.length === 1 && vars[0] === name);
    if (own.length && !own.some(item => equal(item, { [name]: value }))) bad.push(`${name}: край ${value}`);
  }
  const fits = at => conditions.filter(({ vars }) => vars.every(name => name in at)).every(item => holds(item, at));
  for (const pair of pairs) if (conditions.every(({ sign }) => sign === '=') && !fits(pair)) bad.push(`(${pair.x}; ${pair.y})`);
  // Несколько букв: у каждого значения есть подходящий набор остальных.
  let sets = [{}];
  for (const [name, list] of Object.entries(values)) sets = sets.flatMap(set => list.map(value => ({ ...set, [name]: value })));
  const good = sets.filter(fits);
  for (const [name, list] of Object.entries(values)) for (const value of list) if (!good.some(set => set[name] === value)) bad.push(`${name} = ${value}`);
  return bad;
}

// «S = \dfrac{ah}{2}», выразить h: подставляем ответ в формулу — стороны должны совпасть.
export function solvesFor({ given, solve }, part) {
  const [left, right] = (sidesOf(`$${given}$`)[0] || []);
  if (!left || !right || part.vars.includes(solve) || ![...left.vars, ...right.vars].includes(solve)) return false;
  let points = 0;
  for (const seed of [1.3, 2.1, 3.7, 5.9]) for (const back of [false, true]) { // оба порядка: для \sqrt{c^2 - b^2} нужно c > b
    const names = [...new Set([...left.vars, ...right.vars, ...part.vars])].filter(name => name !== solve);
    if (back) names.reverse();
    const at = Object.fromEntries(names.map((name, k) => [name, seed * (1 + 0.31 * k) + 0.17 * k]));
    at[solve] = part.run(at);
    if (!Number.isFinite(at[solve])) continue;
    if (!near(left.run(at), right.run(at))) return false;
    points += 1;
  }
  return points >= 3;
}

// Выражение — вся формула условия или сторона равенства, а не кусок: иначе потеряется множитель.
export const isWholeSide = (tex, task) => {
  const flat = value => clean(value).replace(/\s/g, '');
  return formulas(task).some(f => flat(f) === flat(tex) || clean(f).split(RELATION).some((side, k) => k % 2 === 0 && flat(side) === flat(tex)));
};

/* Равны ли два выражения тождественно: сравнение в нескольких точках. Там, где
   левое (из условия) не определено, не сравниваем; positive — в условии сказано «> 0». */
export function identical(left, right, positive = false) {
  const a = compile(left), b = compile(right);
  const vars = [...new Set([...a.vars, ...b.vars])];
  let points = 0;
  for (const seed of [0.37, 0.83, 1.29, 1.71, 2.33, 3.19, 4.57, 7.13, ...(positive ? [] : [-0.61, -1.43, -2.77])]) {
    const at = Object.fromEntries(vars.map((name, k) => [name, seed * (1 + 0.31 * k) + 0.17 * k]));
    const l = a.run(at), r = b.run(at);
    if (!Number.isFinite(l)) continue;
    if (!Number.isFinite(r) || Math.abs(l - r) > 1e-7 * Math.max(1, Math.abs(l))) return false;
    points += 1;
  }
  return points >= 3;
}
