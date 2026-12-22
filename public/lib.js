/* Чистые функции без DOM и без сети — общие для сайта и админки.
   Файл работает и как обычный скрипт в браузере, и как модуль в тестах:
   именно эти три места дважды ломались на экранировании, и проверять их
   глазами оказалось недостаточно. */
(() => {
  const TRANSLITERATION = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
    й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
    у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ы: 'y', э: 'e',
    ю: 'yu', я: 'ya', ь: '', ъ: '',
    /* Латышские буквы — для адресов по латышскому названию: без них
       «Trijstūra laukums» давал «trijst-ra-laukums». */
    ā: 'a', č: 'c', ē: 'e', ģ: 'g', ī: 'i', ķ: 'k', ļ: 'l', ņ: 'n', š: 's', ū: 'u', ž: 'z'
  };

  const makeSlug = value => (value || '')
    .toLowerCase()
    .split('')
    .map(char => TRANSLITERATION[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'topic';

  /* PostgREST разбирает фильтр .or() по запятым и скобкам, поэтому эти символы
     из запроса убираем — иначе запрос ломается прямо на сервере. */
  const sanitizeSearch = value => (value || '')
    .replace(/[,()"'*%\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  /* Основы слов запроса: «пропорция» находит и «пропорции», и «пропорцию».
     Окончание срезаем, только если основа остаётся не короче четырёх букв —
     иначе «сила» искала бы всё с «сил». Слова короче трёх букв и числа
     из одной цифры в поиск не идут: они совпали бы почти с чем угодно.
     Порядок окончаний — от длинных к коротким. */
  const SEARCH_ENDINGS = [
    'иями', 'ями', 'ами', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'ией',
    'ия', 'ии', 'ию', 'ие', 'ье', 'ья', 'ей', 'ой', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ые', 'ую', 'юю', 'ов', 'ев', 'ах', 'ях', 'ам', 'ям', 'ом', 'ем', 'ть',
    'ām', 'ēm', 'īm', 'ūm', 'ās', 'ēs', 'ais', 'ies', 'ajā', 'ajās', 'iem', 'os', 'as', 'es', 'is', 'us', 'ai', 'ei', 'am', 'im', 'um',
    'а', 'я', 'о', 'е', 'ы', 'и', 'у', 'ю', 'ь', 'й', 'a', 'e', 'i', 'u', 's', 'š', 'ā', 'ē', 'ī', 'ū'
  ].sort((a, b) => b.length - a.length);
  const searchStems = query => sanitizeSearch(query).toLowerCase().split(' ')
    .filter(word => word.length >= 3 || /^\d{2,}$/.test(word))
    .map(word => {
      if (/\d/.test(word)) return word;
      const ending = SEARCH_ENDINGS.find(end => word.endsWith(end) && word.length - end.length >= 4);
      return ending ? word.slice(0, -ending.length) : word;
    })
    .filter((stem, i, all) => all.indexOf(stem) === i);

  /* Заглушка вместо названия задачи: «Задача №12», «Uzdevums №12». Номер
     в ней расходится с местом задачи в теме, поэтому сайт такое название
     не показывает, а робот очереди отмечает. */
  const isGenericTaskTitle = value => /^\s*(?:Задача|Uzdevums)\s*№?\s*\d+\s*$/i.test(String(value ?? ''));

  /* Условие задачи — текст с формулами, а не одна формула: KaTeX вызывается
     только внутри разделителей, поэтому пробелы в словах остаются на месте,
     а знак % не превращается в начало LaTeX-комментария. */
  const KATEX_DELIMITERS = [
    { left: '$$', right: '$$', display: true },
    { left: '\\[', right: '\\]', display: true },
    { left: '$', right: '$', display: false },
    { left: '\\(', right: '\\)', display: false }
  ];

  /* Шаги решения, пункты условия и подсказки лежат в базе через перевод
     строки. Класс .multiline (white-space: pre-line) его показывает, но
     рядом с выключной формулой он лишний: формула — блок и сама начинает
     строку, а «\n» между двумя блоками рисуется пустой строкой (решение из
     трёх формул подряд вырастало вдвое). Вызывать после KaTeX: он кладёт
     выключную формулу в безымянный <span>, поэтому соседей ищем у этой
     обёртки, а не у .katex-display. Переводы строк в начале и в конце текста
     тоже срезаем: ведущий «\n» давал пустую первую строку. */
  /* Часть решений в базе пришла из Windows с «\r\n». Chromium читает его как
     один перенос, по стандарту «\r» — пробел, но что сделают Safari на
     телефонах и старые движки, проверить нечем, а лишний «\r» рядом с формулой
     мог дать вторую пустую строку. Поэтому текст .multiline приводим к «\n»
     до показа. Не строка (null, число) — как есть. */
  const normalizeLineBreaks = text => (typeof text === 'string' ? text.replace(/\r\n?/g, '\n') : text);

  const trimBlockBreaks = root => {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const TEXT_NODE = 3;
    const trimEnd = node => {
      if (!node || node.nodeType !== TEXT_NODE) return;
      const value = node.nodeValue;
      const kept = value.trimEnd();
      if (kept.length < value.length && value.slice(kept.length).includes('\n')) node.nodeValue = kept;
    };
    const trimStart = node => {
      if (!node || node.nodeType !== TEXT_NODE) return;
      const value = node.nodeValue;
      const kept = value.trimStart();
      if (kept.length < value.length && value.slice(0, value.length - kept.length).includes('\n')) node.nodeValue = kept;
    };
    root.querySelectorAll('.katex-display').forEach(display => {
      let box = display;
      while (box.parentNode && box.parentNode !== root && box.parentNode.childNodes.length === 1) box = box.parentNode;
      trimEnd(box.previousSibling);
      trimStart(box.nextSibling);
    });
    trimStart(root.firstChild);
    trimEnd(root.lastChild);
  };

  /* Очистка условия задачи от шаблонных вводных фраз для компактного тренажёра */
  const cleanMathExample = val => {
    if (!val) return '';
    let s = String(val).trim();
    const prefixRegex = /^(?:atrisiniet(?:\s+(?:vienādojumu|kvadrātvienādojumu|nevienādību(?:\s+ar\s+intervālu\s+metodi)?|sistēmu))?|aprēķiniet(?:\s+(?:skaitliskās\s+)?izteiksmes\s+vērtību)?|vienkāršojiet(?:\s+izteiksmi)?|atrodiet(?:\s+izteiksmes\s+vērtību)?|решите(?:\s+(?:уравнение|квадратное\s+уравнение|неравенство(?:\s+методом\s+интервалов)?|систему(?:\s+уравнений)?))?|вычислите(?:\s+(?:значение\s+(?:числового\s+)?выражения)?)?|найдите(?:\s+значение\s+выражения)?|упростите(?:\s+выражение)?)\s*[:—–-]?\s*/i;
    const cleaned = s.replace(prefixRegex, '').trim();
    /* Фразу снимаем, только когда за ней идёт сама формула. Если предложение
       продолжается («Вычислите и запишите ответ в виде смешанного числа: …»),
       срез оставлял обрубок «и запишите ответ…» без главного слова. */
    return cleaned && /^[$\\(\[{|\d−-]/.test(cleaned) ? cleaned : s;
  };

  /* Нормализация и сравнение математических ответов ученика с эталоном из базы */
  const normalizeMathAnswer = val => {
    if (val == null) return '';
    let s = String(val).trim();
    s = s.replace(/\$+/g, ' ').trim();
    // Типографский минус «−» из скопированного текста — тот же знак, что дефис.
    s = s.replace(/\u2212/g, '-');
    /* «+5» и «.5» — то же, что 5 и 0,5: знак плюс перед числом и ноль
       перед точкой ученик пишет или нет — как привык. */
    s = s.replace(/^\+\s*(?=\d|\.\d)/, '');
    // После буквы точка — сокращение («1ч.30мин»), а не десятичная.
    s = s.replace(/(^|[^\d.,}a-zа-яёāčēģīķļņšūž])\.(\d)/gi, '$10.$2');
    s = s.replace(/\\left|\\right/g, '');
    /* Смешанное число: 2\frac{4}{7} в эталоне и «2 4/7» у ученика — это 18/7,
       а не 24/7, как выходило при простом снятии \frac. */
    s = s.replace(/(-?)(\d+)\s*\\[dt]?frac\{(\d+)\}\{(\d+)\}/g, (m, sign, whole, num, den) => `${sign}${Number(whole) * Number(den) + Number(num)}/${den}`);
    s = s.replace(/(^|[^\d.,/])(-?)(\d+)\s+(\d+)\/(\d+)(?![\d.,])/g, (m, pre, sign, whole, num, den) => `${pre}${sign}${Number(whole) * Number(den) + Number(num)}/${den}`);
    /* «30\,000» — разделитель тысяч, а не два числа. */
    s = s.replace(/(\d)\\,(?=\d{3}(?!\d))/g, '$1');
    s = s.replace(/(\d+)\{,\}(\d+)/g, '$1.$2');
    s = s.replace(/(\d+),(\d+)/g, '$1.$2');
    s = s.replace(/\\%/g, '%');
    s = s.replace(/\\[,;:! ]/g, ' ');
    s = s.replace(/\s*:\s*/g, ';');
    s = s.replace(/\\(text|mathbf|mathrm|operatorname|overline|bar|vec|hat)\s*\{([^{}]*)\}/g, '$2');
    s = s.replace(/\\(text|mathbf|mathrm|quad|qquad)/g, '');
    // Валюта одна: «30 евро», «30 eiro» и «30 €» — один и тот же ответ.
    s = s.replace(/(^|[^a-zа-яёāčēģīķļņšūž])(?:евро|eiro|euro|eur)(?![a-zа-яёāčēģīķļņšūž])/gi, '$1€');
    s = s.replace(/^[a-zA-Z](_\{?[0-9a-zA-Z]+\}?)?\s*=\s*/, '');
    s = s.replace(/\\(cdot|times)/g, '*');
    s = s.replace(/[·×]/g, '*');
    /* Градусы: в эталоне они записаны как 65^{'+'}circ, ученик набирает
       «65» или «65°». Без приведения к одному виду верный ответ в
       градусах не засчитывался ни в одном написании. */
    s = s.replace(/\^\{?\\circ\}?/g, '°');
    s = s.replace(/\\degree/g, '°');
    s = s.replace(/²/g, '^2');
    s = s.replace(/³/g, '^3');
    s = s.replace(/√\s*\(([^)]+)\)/g, 'sqrt($1)');
    s = s.replace(/√\s*(\d+(?:\.\d+)?|[a-zA-Z]+)/g, 'sqrt($1)');
    s = s.replace(/√/g, 'sqrt');
    s = s.replace(/±/g, '+-');
    s = s.replace(/\\pm\b/g, '+-');
    s = s.replace(/π/g, 'pi');
    s = s.replace(/\\pi\b/g, 'pi');
    s = s.replace(/≤/g, '<=');
    s = s.replace(/\\le\b|\\leq\b/g, '<=');
    s = s.replace(/≥/g, '>=');
    s = s.replace(/\\ge\b|\\geq\b/g, '>=');
    s = s.replace(/\\neq?\b|≠/g, '!=');
    s = s.replace(/\\infty\b|\binf(?:inity)?\b/gi, '∞');
    s = s.replace(/\\cup\b/g, '∪');
    s = s.replace(/\\cap\b/g, '∩');
    s = s.replace(/\\in\b/g, '∈');
    s = s.replace(/\\approx\b/g, '≈');
    /* Множество \{2; 4\}: скобки со слэшем — часть ответа, без слэша —
       группировка LaTeX. Прячем первые, пока разворачиваем вторые. */
    s = s.replace(/\\\{/g, '').replace(/\\\}/g, '');
    /* Вложенные дроби и корни (\frac{11}{5\sqrt{5}}) разворачиваем изнутри
       наружу. Числитель и знаменатель берём в скобки: иначе \frac{3x+1}{x-2}
       превращалось в «3x+1/x-2» — совсем другое выражение. */
    let prev;
    do {
      prev = s;
      s = s.replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)');
      s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)');
      s = s.replace(/\^\{([^{}]*)\}/g, '^($1)');
      s = s.replace(/_\{([^{}]*)\}/g, '_$1');
    } while (s !== prev);
    s = s.replace(//g, '{').replace(//g, '}');
    s = s.replace(/\s+/g, '');
    /* Лишние скобки вокруг одного числа или буквы: (pi)/(2) → pi/2,
       x^(2) → x^2. Скобки функции — sqrt(5), f(x) — не трогаем. */
    do {
      prev = s;
      s = s.replace(/(^|[^a-zа-яё0-9_)\]])\((-?\d+(?:\.\d+)?|-?[a-z](?:\^\d+)?|pi|∞)\)/gi, '$1$2');
    } while (s !== prev);
    /* Числитель-одночлен: (5pi)/6 и 5pi/6, (2s)/h и 2s/h — одно и то же.
       Знаменатель не трогаем: x/(2a) и x/2a — разные выражения. */
    s = s.replace(/(^|[^a-zа-яё0-9_)\]])\(((?:[^()+\-]|\([^()]*\))+)\)\//gi, '$1$2/');
    /* Объединение интервалов ученик набирает буквой U, «+∞» — просто «∞». */
    s = s.replace(/([)\]])u([(\[])/gi, '$1∪$2');
    s = s.replace(/\+∞/g, '∞');
    if (s.startsWith('(') && s.endsWith(')')) {
      let depth = 0;
      let ok = true;
      for (let i = 0; i < s.length - 1; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') depth--;
        if (depth === 0) { ok = false; break; }
      }
      if (ok) s = s.slice(1, -1);
    }
    return s.toLowerCase();
  };

  /* Единицы и валюты, которые пишут в ответе после числа. Степень
     (^2, ^3) снимаем вместе с ними: «см^2» — та же единица. */
  /* Единица снимается только целым словом: без этого «s» и «t» выедались
     из «sqrt», и «2√3» не совпадало с «2\sqrt{3} см». */
  const COMPOSITE_UNITS = '(?:км|km)\\s*\\/\\s*(?:ч|h)|(?:м|m)\\s*\\/\\s*(?:с|s)|(?:кВт|kWh?|квт)\\s*[·*]?\\s*ч?|(?:л|l)\\s*\\/\\s*(?:100\\s*)?(?:км|km)';
  const SIMPLE_UNITS = 'см|мм|дм|км|м|га|кг|мг|г|тонн[аы]?|л|мл|ч|мин|сек|с|руб|евро|eiro|долл|доллар[аов]*|гц|квт|вт|cm|mm|dm|km|m|l|ha|kg|mg|g|t|ml|min|sec|h|s|hz|eur|usd';
  const UNIT_WORDS = new RegExp(
    `(?<![a-zа-яёāčēģīķļņšūž])(?:${COMPOSITE_UNITS})(?![a-zа-яёāčēģīķļņšūž])`
    + `|(?<![a-zа-яёāčēģīķļņšūž])(?:${SIMPLE_UNITS})(?:\\^\\d)?(?![a-zа-яёāčēģīķļņšūž])`
    + '|(?:€|%|°c?)(?:\\^\\d)?',
    'gi'
  );

  /* Счётное слово в конце ответа — такая же единица: «19 дней», «5 книг»,
     «12 рейсов». Короткая латиница после числа — переменные («3ab»), а не
     счёт. Но латышское слово бывает и без диакритики — «19 dienas»,
     «4 gadi»: от четырёх латинских букв это слово. */
  const COUNTING_WORD = /(?<=\d)\s*(?:[а-яё]{2,}|[a-zāčēģīķļņšūž]*[āčēģīķļņšūž][a-zāčēģīķļņšūž]*|[a-z]{4,})\.?$/i;

  /* Однобуквенная латиница — m, l, g, t, h, s — бывает и единицей, и
     переменной: «5\text{ t}» — пять тонн, «5t» — одночлен. В базе единицу
     пишут в \text{} (339 ответов), а голая буква в формуле — всегда
     переменная. Снимать её как единицу можно только тогда, когда в эталоне
     она в \text{}; иначе «5» засчитывалось за «5t», а «2+3» — за «2m+3t». */
  const LETTER_UNITS = new Set(['m', 'l', 'g', 't', 'h', 's']);
  const UNIT_WORDS_NO_LETTERS = new RegExp(
    `(?<![a-zа-яёāčēģīķļņšūž])(?:${COMPOSITE_UNITS})(?![a-zа-яёāčēģīķļņšūž])`
    + `|(?<![a-zа-яёāčēģīķļņšūž])(?:${SIMPLE_UNITS.split('|').filter(unit => !LETTER_UNITS.has(unit)).join('|')})(?:\\^\\d)?(?![a-zа-яёāčēģīķļņšūž])`
    + '|(?:€|%|°c?)(?:\\^\\d)?',
    'gi'
  );
  /* Эталон без формул и команд, где буква отделена от числа пробелом
     («5 m» в варианте проверки), — тоже единица. Части составного ответа
     приходят уже без «$», поэтому «5t» без пробела — переменная. */
  const unitWordsFor = correctRaw => {
    const raw = String(correctRaw ?? '');
    const letterUnit = /\\(?:text|mathrm)\{\s*[mlgths]\s*\}/.test(raw)
      || (!/[$\\]/.test(raw) && /\d\s+[mlgths](?![a-zа-яёāčēģīķļņšūž])/i.test(raw));
    return letterUnit ? UNIT_WORDS : UNIT_WORDS_NO_LETTERS;
  };

  const stripUnits = (str, unitWords = UNIT_WORDS) => String(str)
    .replace(unitWords, '')
    .replace(COUNTING_WORD, '')
    .replace(/[\s;,]+$/, '')
    .trim();

  /* Время ученик пишет как привык: «1 ч 30 мин», «90 мин», «1,5 часа».
     Переводим любую запись в минуты и сверяем числа — иначе верный ответ
     не проходил только из-за формы записи. */
  const TIME_UNITS = [
    [/^(?:ч|час(?:а|ов|у)?|h|st|stund(?:a|as|u))$/i, 60],
    [/^(?:мин|минут(?:а|ы|у)?|min|minūt(?:e|es|i))$/i, 1],
    // «s» — секунды и по-латышски: «1 min 30 s».
    [/^(?:с|сек|секунд(?:а|ы|у)?|s|sec|sek|sekund(?:e|es)?)$/i, 1 / 60]
  ];
  const unitWeight = word => {
    for (const [re, weight] of TIME_UNITS) if (re.test(word)) return weight;
    return null;
  };
  /* Сумма частей со знаком первой: «−1 ч 30 мин» — это −90 минут, а не
     −60 + 30. Минус у следующей части — не запись величины. */
  const signedTotal = chunks => {
    if (chunks.slice(1).some(chunk => chunk.num < 0)) return null;
    const total = chunks.reduce((sum, chunk) => sum + Math.abs(chunk.num) * chunk.weight, 0);
    return chunks[0].num < 0 ? -total : total;
  };
  /* Запись ученика — как он привык: точка после сокращения («3 ч.»,
     «1 ч. 30 мин.»), запятая между частями («1 ч, 30 мин») и слово перед
     числом («через 2 часа»). Эталон читается строго: «4 ч; 1 ч» — два
     ответа, а не 5 часов. */
  const timeChunks = (str, { lenient = false } = {}) => {
    /* Подпись перед «=» — «Время = 3 ч», «Laiks = 3 h» — не часть величины.
       Снимается одна, до первого «;» или «,»: «4 ч; Экономия = 1 ч» так и
       остаётся двумя ответами. */
    let text = String(str || '').replace(/\s+/g, '').replace(/^[^=;,\d<>!]+=(?!=)/, '');
    if (lenient) {
      text = text
        .replace(/([a-zа-яёāčēģīķļņšūž])\.(?=\d|$)/gi, '$1')
        .replace(/([a-zа-яёāčēģīķļņšūž])[,;](?=\d)/gi, '$1')
        .replace(/^[a-zа-яёāčēģīķļņšūž]+(?=-?\d)/i, '');
    }
    if (!text) return null;
    const matches = [...text.matchAll(/(-?\d+(?:\.\d+)?)([a-zа-яёāčēģīķļņšūž]+)?/gi)];
    /* Вся запись — числа с единицами времени. Иначе «1h^30» читалось как
       1 ч 30 мин, а «^» просто пропускался. */
    if (!matches.length || matches.map(m => m[0]).join('') !== text) return null;
    const chunks = [];
    for (const [i, [, num, word]] of matches.entries()) {
      /* «1 ч 30» — число без единицы сразу после часов: это минуты. */
      const weight = word
        ? unitWeight(word)
        : (i > 0 && i === matches.length - 1 && chunks[i - 1].weight === 60 ? 1 : null);
      if (weight === null) return null;
      chunks.push({ num: Number(num), weight });
    }
    return signedTotal(chunks) === null ? null : chunks;
  };
  const timeToMinutes = (str, options) => {
    const chunks = timeChunks(str, options);
    return chunks ? signedTotal(chunks) : null;
  };

  /* Длина и масса из нескольких единиц — «2 м 5 см», «1 кг 200 г» — так же,
     как время: иначе после снятия единиц «2м5см» склеивалось в «25». Вес
     единицы — в самой мелкой: миллиметрах и граммах. */
  const LENGTH_UNITS = [
    [/^(?:км|km)$/i, 1e6], [/^(?:м|m)$/i, 1e3], [/^(?:дм|dm)$/i, 100], [/^(?:см|cm)$/i, 10], [/^(?:мм|mm)$/i, 1]
  ];
  const MASS_UNITS = [
    [/^(?:т|t|тонн[аы]?)$/i, 1e6], [/^(?:кг|kg)$/i, 1e3], [/^(?:г|g)$/i, 1], [/^(?:мг|mg)$/i, 1e-3]
  ];
  // Вся запись — числа с единицами одной величины, без посторонних знаков.
  const measureChunks = (str, table) => {
    const text = String(str || '').replace(/\s+/g, '');
    if (!text) return null;
    const matches = [...text.matchAll(/(-?\d+(?:\.\d+)?)([a-zа-яё]+)/gi)];
    if (!matches.length || matches.map(m => m[0]).join('') !== text) return null;
    const chunks = [];
    for (const [, num, word] of matches) {
      const row = table.find(([re]) => re.test(word));
      if (!row) return null;
      chunks.push({ num: Number(num), weight: row[1] });
    }
    return signedTotal(chunks) === null ? null : chunks;
  };
  const measureTotal = signedTotal;
  const isCompoundMeasure = str => [LENGTH_UNITS, MASS_UNITS].some(table => (measureChunks(str, table) || []).length > 1);

  const parseFractionOrNumber = str => {
    if (/^-?\d+(\.\d+)?$/.test(str)) return parseFloat(str);
    const frac = str.match(/^(-?\d+)\/(\d+)$/);
    if (frac && Number(frac[2]) !== 0) return Number(frac[1]) / Number(frac[2]);
    return null;
  };

  /* Имя перед «=» в начале ответа: «x =», «y_1 =». Нормализация его снимает,
     поэтому «x = 2x + 3» совпадало с эталоном «y = 2x + 3». */
  const LEADING_LABEL_RE = /^([a-zA-Z](?:_\{?[0-9a-zA-Z]+\}?)?)\s*=(?!=)/;
  const leadingAnswerLabel = raw => cleanAnswerRaw(raw).trim().match(LEADING_LABEL_RE)?.[1] || '';
  /* Имя важно, только когда справа выражение с переменной: «y = 2x + 3».
     У числа имя — как ученик назвал неизвестную: «x = 120» при эталоне
     «t = 120 мин» верно. */
  const labelMatters = raw => /[a-zA-Z]/.test(cleanAnswerRaw(raw).trim()
    .replace(LEADING_LABEL_RE, '')
    .replace(/\\(?:text|mathrm|operatorname)\{[^{}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/\b(?:sqrt|pi)\b/gi, ' '));

  const compareSingleAnswer = (userAns, correctAns, unitWords = unitWordsFor(correctAns)) => {
    const labelU = leadingAnswerLabel(userAns);
    const labelC = leadingAnswerLabel(correctAns);
    if (labelU && labelC && labelMatters(correctAns)
      && normalizeAnswerLabel(labelU) !== normalizeAnswerLabel(labelC)
      && baseAnswerLabel(labelU) !== baseAnswerLabel(labelC)) {
      return false;
    }
    const u = normalizeMathAnswer(userAns);
    const c = normalizeMathAnswer(correctAns);
    if (!u || !c) return false;
    if (u === c) return true;

    const numU = parseFractionOrNumber(u);
    const numC = parseFractionOrNumber(c);
    if (numU !== null && numC !== null && Math.abs(numU - numC) < 1e-6) return true;

    const cleanC = c.replace(/\\sqrt\{([^}]+)\}/g, 'sqrt($1)').replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1/$2)');
    if (u === cleanC) return true;

    /* Единицу измерения ученик обычно не набирает: в поле ответа он пишет
       «6», а не «6см» — какая это величина, сказано в условии. Эталон же
       хранится вместе с единицей у 124 задач из 435, и без этой поблажки
       верный ответ отмечался как ошибка. Сравниваем ещё раз, сняв единицы
       с обеих сторон; если после этого не осталось чисел, поблажка не
       применяется, чтобы «см» не совпало с «кг». */
    const timeU = timeToMinutes(u, { lenient: true });
    const timeC = timeToMinutes(c);
    if (timeU !== null && timeC !== null && Math.abs(timeU - timeC) < 1e-6) return true;
    /* Эталон — время из нескольких единиц («1 ч 30 мин»). Поле подписано
       самой мелкой из них, значит одно число ученика — в этой единице.
       Снимать единицы дальше нельзя: «1ч30мин» склеивалось в «130», и
       неверные 130 минут засчитывались. */
    const chunksC = timeC !== null ? timeChunks(c) : null;
    if (chunksC && chunksC.length > 1) {
      if (!/^-?\d+(\.\d+)?$/.test(u)) return false;
      const smallest = Math.min(...chunksC.map(chunk => chunk.weight));
      return Math.abs(Number(u) * smallest - timeC) < 1e-6;
    }

    for (const table of [LENGTH_UNITS, MASS_UNITS]) {
      const partsC = measureChunks(c, table);
      if (!partsC) continue;
      const totalC = measureTotal(partsC);
      const close = value => Math.abs(value - totalC) <= 1e-9 * Math.max(1, Math.abs(totalC));
      // «120 см», «1,2 м» и «1 м 20 см» — одна и та же длина.
      const partsU = measureChunks(u, table);
      if (partsU) return close(measureTotal(partsU));
      // Одно число в поле составной величины — в самой мелкой её единице.
      if (partsC.length > 1) {
        if (!/^-?\d+(\.\d+)?$/.test(u)) return false;
        return close(Number(u) * Math.min(...partsC.map(chunk => chunk.weight)));
      }
    }

    const uBare = stripUnits(u, unitWords);
    const cBare = stripUnits(c, unitWords);
    /* Поблажка только тогда, когда ученик единицу вовсе не писал. Если
       написал — она должна совпасть: «6 кг» не тот же ответ, что «6 см».
       Счётное слово — не единица: «240 деталей» при ответе 240 верно. */
    const userWroteUnit = u.replace(unitWords, '') !== u;
    if (!userWroteUnit && uBare && cBare && /\d/.test(cBare)) {
      if (uBare === cBare) return true;
      const nU = parseFractionOrNumber(uBare);
      const nC = parseFractionOrNumber(cBare);
      if (nU !== null && nC !== null && Math.abs(nU - nC) < 1e-6) return true;
    }

    return false;
  };

  /* ── Ответ из нескольких частей ──────────────────────────────────
     Эталон часто не одно число: «x_1 = 3, x_2 = 0,5», «(7; 0) и (2; 5)»,
     «3/5 (или 0,6)», «−22 (в точке x = 3)». Одной строкой такой ответ не
     совпадал почти никогда: из 541 задачи верно набранный ответ не
     принимался у 92. Поэтому эталон делится на варианты («или»), вариант —
     на части (запятая, точка с запятой, «и» вне скобок), а у части
     снимаются имя («x_1 =») и пояснение в скобках. */
  const ANSWER_LETTER = 'a-zа-яёāčēģīķļņšūž';
  /* Слово — кириллица от двух букв, латышское слово с диакритикой или латиница
     от четырёх букв. Короче латиницей — произведение переменных: xy, 4ab. */
  const ANSWER_WORD_RE = /[а-яё]{2,}|[a-zāčēģīķļņšūž]*[āčēģīķļņšūž][a-zāčēģīķļņšūž]*|[a-z]{4,}/gi;
  /* Пояснение — скобки, в которых есть слово от трёх букв не из команды LaTeX. */
  const ANSWER_REMARK_RE = new RegExp(`\\s*\\((?=[^()]*(?<![\\\\${ANSWER_LETTER}])[${ANSWER_LETTER}]{3,})[^()]*\\)`, 'gi');
  /* Слова, которые не мешают сверять ответ: единицы и имена функций. */
  const ANSWER_NON_WORDS = new Set([
    'см', 'мм', 'дм', 'км', 'га', 'кг', 'мг', 'мл', 'мин', 'сек', 'руб', 'евро', 'гц', 'квт', 'вт', 'тонн', 'тонна', 'тонны',
    'cm', 'mm', 'dm', 'km', 'ha', 'kg', 'mg', 'ml', 'min', 'sec', 'hz', 'eur', 'eiro',
    'sqrt', 'pi', 'inf', 'sin', 'cos', 'tg', 'tan', 'ctg', 'cot', 'log', 'lg', 'ln', 'arcsin', 'arccos', 'arctg', 'arctan', 'max', 'min'
  ]);

  const cleanAnswerRaw = raw => String(raw ?? '')
    .replace(/\$+/g, ' ')
    .replace(/\\left|\\right/g, '')
    .replace(/(\d)\\,(?=\d{3}(?!\d))/g, '$1')
    .replace(/\\[,;:! ]|\\q?quad\b/g, ' ')
    .replace(/>=/g, '≥').replace(/<=/g, '≤').replace(/!=/g, '≠');

  /* Деление по разделителям вне скобок. Запятая между цифрами без пробела
     («3,5») — десятичная, а не разделитель. */
  const splitAnswerTopLevel = (text, separators) => {
    const parts = [];
    let depth = 0;
    let current = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
      const decimalComma = ch === ',' && /\d/.test(text[i - 1] || '') && /\d/.test(text[i + 1] || '');
      if (depth === 0 && separators.includes(ch) && !decimalComma) {
        parts.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    parts.push(current);
    return parts.map(part => part.trim()).filter(Boolean);
  };

  /* Варианты ответа: «1,5 или 3/2», «3/5 (или 0,6)». */
  const answerAlternatives = raw => {
    const extra = [];
    let text = cleanAnswerRaw(raw).replace(/\\text\{\s*(или|vai|jeb|or)\s*\}/gi, ' $1 ');
    text = text.replace(/\(\s*(?:или|vai|jeb|or)\s+([^()]*)\)/gi, (m, alt) => {
      extra.push(alt);
      return ' ';
    });
    return [...text.split(/\s+(?:или|vai|jeb|or)\s+/i), ...extra].map(alt => alt.trim()).filter(Boolean);
  };

  /* Имя величины слева от «=»: x, x_1, S_{бок}, \sin\alpha, E(y), |A ∪ B|,
     «Медиана». Не имя — то, где есть числа или знаки действий. */
  const isAnswerLabel = piece => {
    let text = String(piece).trim();
    if (!text || text.length > 30) return false;
    text = text
      .replace(/_\{(?:[^{}]|\{[^{}]*\})*\}|_[0-9A-Za-z]+/g, '')
      .replace(/\\(?:text|mathrm|overline|bar|vec|hat)\{([^{}]*)\}/g, '$1')
      .replace(/\\[a-zA-Z]+/g, ' ')
      .replace(/([a-zа-яё])\d+/gi, '$1');
    if (/[0-9+\-*/^=<>≤≥]/.test(text)) return false;
    const groups = text.match(new RegExp(`[${ANSWER_LETTER}]+`, 'gi')) || [];
    if (groups.length <= 1 || groups.every(group => group.length === 1)) return true;
    /* Подпись словами — «Масштаб карты», «Время в пути». Так автор
       называет величину, которую спрашивают, и ученик видит её над полем.
       Формулы сюда не попадают: цифры и знаки действий отсеяны выше. */
    return groups.length <= 3 && /^[\s\p{L}.,-]+$/u.test(text.trim());
  };

  const normalizeAnswerLabel = label => String(label || '')
    .replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, '$1')
    .replace(/[\s{}_\\]/g, '')
    .toLowerCase();

  /* x_1, x_2, x1 — одна и та же неизвестная x: корни можно писать в любом порядке. */
  const baseAnswerLabel = label => normalizeAnswerLabel(String(label || '')
    .replace(/_\{(?:[^{}]|\{[^{}]*\})*\}|_[0-9A-Za-z]+/g, '')
    .replace(/([a-zа-яё])\d+$/i, '$1'));

  const parseAnswerParts = raw => {
    const text = cleanAnswerRaw(raw)
      .replace(ANSWER_REMARK_RE, ' ')
      .replace(/\s+(?:и|un|and)\s+|\\text\{\s*(?:и|un|and)\s*\}/gi, ';')
      .replace(/\\approx\b/g, '≈')
      .replace(/\\in\b/g, '∈');
    return splitAnswerTopLevel(text, [',', ';']).map(part => {
      const cleaned = part
        .replace(/^(?:в|на|par|uz|по)\s+/i, '')
        .replace(/\s+(?:раза?|reizes?)\s*$/i, '');
      const pieces = splitAnswerTopLevel(cleaned, ['=', '≈', '∈']);
      const label = pieces.length > 1 && isAnswerLabel(pieces[0]) ? pieces[0] : '';
      const valuePieces = label ? pieces.slice(1) : pieces;
      const values = [];
      for (const value of valuePieces) {
        values.push(value);
        /* Точка с именем: «B(3; 4)» — ученик может написать и «(3; 4)». */
        if (/^[A-Z]\s*\(/.test(value)) values.push(value.replace(/^[A-Z]\s*/, ''));
      }
      /* «√1,6 ≈ 1,26» и «32/3 = 10 2/3» — одно значение в двух записях,
         подходит любая. А «4^{k+1} − 1 = 4(4^k − 1) + 3» — тождество. */
      const equivalent = cleaned.includes('≈')
        || valuePieces.every(value => !/[a-zа-яё]/i.test(value.replace(/\\[a-zA-Z]+/g, '')));
      return { label, values, pieceCount: valuePieces.length, equivalent };
    }).filter(part => part.values.length);
  };

  const answerPartMatches = (userPart, correctPart, unitWords) => {
    if (userPart.label && correctPart.label
      && normalizeAnswerLabel(userPart.label) !== normalizeAnswerLabel(correctPart.label)
      && baseAnswerLabel(userPart.label) !== baseAnswerLabel(correctPart.label)) {
      return false;
    }
    return userPart.values.some(u => correctPart.values.some(c => compareSingleAnswer(u, c, unitWords)));
  };

  /* Единица измерения в конце ответа: «4\\sqrt{3}\\text{ см}» → «см»,
     «60\\text{ см}^2» → «см²». Нужна, чтобы подписать поле ввода и не
     заставлять ученика набирать единицу руками. */
  const ANSWER_UNIT_RE = /\\(?:text|mathrm)\{\s*([^{}]{1,8}?)\s*\}(\^\{?[23]\}?)?\s*\$*\s*$/;
  const answerUnitOf = raw => {
    const match = String(raw || '').match(ANSWER_UNIT_RE);
    if (!match || !/\p{L}/u.test(match[1])) return '';
    const power = match[2] ? (match[2].includes('2') ? '²' : '³') : '';
    return match[1] + power;
  };

  /* Подпись величины для поля ввода. Слово («Медиана») оставляем текстом:
     в формуле KaTeX нарисовал бы его вразрядку курсивом. */
  /* Подпись из условия для задач вида «Вычислите», «Упростите»,
     «Разложите на множители». Величины в вопросе нет, зато есть само
     выражение — оно и становится подписью: ученик видит
     «(2x−3)² − (2x+1)(2x−1) =» и вписывает результат. В ответ это не
     пишется: там выражение превратилось бы в тождество и сломало сверку. */
  const ASK_EXPRESSION = /(?<!\p{L})(вычислит\p{L}*|упростит\p{L}*|разложит\p{L}*|представьте|сократит\p{L}*|преобразуйте|раскройте|освободите|найдите значение (?:числового |алгебраического )?выражения|aprēķin\p{L}*|vienkāršo\p{L}*|sadali\p{L}*|pārveido\p{L}*|atbrīvo\p{L}*)(?!\p{L})/iu;
  const conditionPrompt = condition => {
    const text = String(condition || '');
    if (!ASK_EXPRESSION.test(text)) return '';
    // Формула в условии должна быть одна: иначе непонятно, какую спрашивают.
    const RELATION = /[=<>≤≥∈≠]|\\(?:ne|neq|le|leq|ge|geq|in)(?![a-zA-Z])/;
    /* «Упростите … и найдите значение при x = −1» просит число, а не
       выражение: подпись «(2x − 3)² =» сбила бы ученика, и он вписал бы
       упрощённый вид. Подстановку узнаём по формуле «буква = …». */
    if (/\$\s*[a-zA-Z]\s*=\s*[^$]+\$/.test(text) && /значени|vērtīb/i.test(text)) return '';
    const formulas = [...text.matchAll(/\$\$([^$]+)\$\$|\$([^$]+)\$/g)]
      .map(m => (m[1] || m[2]).trim())
      .filter(formula => !RELATION.test(formula))
      /* Одиночная буква или число («$a$», «$15$», «$0{,}6$») — не выражение,
         а данные. Считаем по виду, а не по длине: у «√(x·√x)» после снятия
         команд остаётся «xx», и оно выбрасывалось вместе с данными. */
      .filter(formula => !/^(?:[a-zA-Z]|[-+]?\d+(?:(?:[.,]|\{,\})\d+)?)$/.test(formula.replace(/\s+/g, '')));
    if (formulas.length !== 1) return '';
    const formula = formulas[0];
    if (/\\text\{|[а-яёāčēģīķļņšūž]{2}/i.test(formula)) return '';
    // Длинную формулу подписью не делаем: она и так стоит выше, в условии.
    if (formula.length > 64) return '';
    return '$' + formula + ' =$';
  };
  /* Ответ-утверждение подписи не просит: неравенство «$3^4 > 4^3$» или
     «$m > 4$», набор точек «(4; 3), (8; -1)», объединение промежутков.
     Ученик пишет его целиком, а форму задаёт условие («запишите верное
     неравенство», «укажите пары $(x; y)$»). */
  const isStatementAnswer = raw => {
    const text = cleanAnswerRaw(raw);
    if (/[<>≤≥]|\\(?:lt|gt|le|leq|ge|geq)(?![a-zA-Z])/.test(text)) return true;
    const parts = splitAnswerTopLevel(text.replace(/\\cup\b|∪/g, ',').replace(/\s+(?:и|un|and)\s+/gi, ','), [',', ';']);
    return parts.length > 1 && parts.every(part => /^[([]/.test(part));
  };

  const answerLabelText = label => {
    const text = String(label || '').trim();
    if (!text) return '';
    const wordy = !text.includes('\\') && /^[\p{L}][\p{L}\s.]{2,}$/u.test(text);
    return wordy ? `${text} =` : `$${text} =$`;
  };

  /* Заготовка ответа: подпись слева от «=» — «$AC = 11$ см» → «$AC =$».
     Ученик вписывает только значение, а не переписывает всю строку. */
  const answerLabelMarkup = raw => {
    const parts = parseAnswerParts(raw);
    if (parts.length !== 1 || !parts[0].label || parts[0].pieceCount > 1) return '';
    return answerLabelText(parts[0].label);
  };

  const NUMERIC_VALUE_RE = /^[-+]?[\d.,{}()\\a-zA-Z^/\s|°√π∞;:+*-]*$/;
  const isNumericValue = value => {
    const text = String(value || '').trim();
    if (!text) return false;
    if (!NUMERIC_VALUE_RE.test(text)) return false;
    return /[\d\\√π∞]/.test(text);
  };

  /* Точка на плоскости: «(3; 8)», «B(3; 4)». Ученику даём два поля — по
     координате: иначе он угадывает, какие скобки и разделитель набирать. */
  const POINT_RE = /^([A-ZА-Я](?:_\{?[0-9A-Za-z]+\}?)?)?\s*\(\s*([^;()]+)\s*;\s*([^;()]+)\s*\)$/;
  const pointFields = value => {
    const match = String(value || '').trim().match(POINT_RE);
    if (!match) return null;
    const [, name, x, y] = match;
    if (!isNumericValue(x) || !isNumericValue(y)) return null;
    const sub = name ? '_{' + name.replace(/[_{}]/g, '') + '}' : '';
    return [
      { label: '$x' + sub + ' =$', unit: '', value: x.trim() },
      { label: '$y' + sub + ' =$', unit: '', value: y.trim() }
    ];
  };

  /* Промежуток: «x ∈ (-3; 5]» — поля под границы. Объединение промежутков
     полями не разложить: кусков и скобок может быть сколько угодно, такой
     ответ остаётся строкой. */
  const RANGE_RE = /^([([])\s*([^;()\][]+)\s*;\s*([^;()\][]+)\s*([)\]])$/;
  const rangeFields = (value, hasIn, name = 'x') => {
    if (!hasIn) return null;
    const match = String(value || '').trim().match(RANGE_RE);
    if (!match) return null;
    const [, open, from, to, close] = match;
    if (!isNumericValue(from) || !isNumericValue(to)) return null;
    // Бесконечную границу в поле не впишешь — такой ответ остаётся строкой.
    if (/\\infty|∞/.test(from) || /\\infty|∞/.test(to)) return null;
    const who = String(name || 'x').trim() || 'x';
    return [
      { label: '$' + who + (open === '[' ? ' \\geq' : ' >') + '$', unit: '', value: from.trim() },
      { label: '$' + who + (close === ']' ? ' \\leq' : ' <') + '$', unit: '', value: to.trim() }
    ];
  };

  /* Единицу подписываем только у простого «число + единица». У «1 ч 30 мин»
     единиц две, и подпись «мин» справа от поля врала бы: вписывать нужно всё. */
  const simpleUnitOf = value => {
    const groups = String(value || '').match(/\\(?:text|mathrm)\{[^{}]*\}/g) || [];
    if (groups.length === 1) return answerUnitOf(value);
    /* «1 ч 30 мин» — две единицы. Поле подписываем самой мелкой из них
       (минутами): ученик пишет одно число, а сверка принимает и
       «1 ч 30 мин», и «1,5 ч». Слово берём из самого ответа — в латышской
       версии там «min». Так же длина и масса: «1 м 20 см» — поле в сантиметрах. */
    const norm = normalizeMathAnswer(value);
    if (groups.length > 1 && (timeToMinutes(norm) !== null || isCompoundMeasure(norm))) {
      return groups[groups.length - 1].replace(/\\(?:text|mathrm)\{|\}/g, '').trim();
    }
    return '';
  };

  /* Значение поля: число, выражение или величина с единицей. Единицы в
     \text{} снимаем перед проверкой — «1 ч 30 мин» это время, а не текст. */

  const isFieldValue = value => {
    const bare = String(value || '').replace(/\\(?:text|mathrm)\{[^{}]*\}/g, ' ').trim();
    if (!bare || answerHasWords(bare)) return false;
    return /[\d\\√π∞]/.test(bare);
  };

  /* Несколько значений без имён: корни «−9; −2; 0; 4; 7», стороны «6; 6√3»,
     но и разные величины подряд — «1 : 2 000 000; 1 ч 30 мин». Полей
     столько же, сколько значений.
     Порядок «от меньшего к большему» подсказываем только там, где значения
     однородны — голые числа. Если величины разные, порядок задаёт условие,
     и подсказка будет другой. */
  const plainFields = parts => {
    if (parts.length < 2 || parts.length > 5) return null;
    if (!parts.every(part => !part.label && part.pieceCount === 1 && isFieldValue(part.values[0]))) return null;
    // Точка и промежуток — составные значения: в одно поле их не впишешь.
    if (parts.some(part => /[();]/.test(part.values[0]))) return null;
    const sameKind = parts.every(part => isNumericValue(part.values[0]) && !/[:]/.test(part.values[0]));
    return parts.map(part => ({
      label: '',
      unit: simpleUnitOf(part.values[0]),
      value: part.values[0],
      ordered: sameKind
    }));
  };

  /* Несколько величин в ответе — несколько полей ввода: «AD = [ ] см»,
     «BC = [ ] см». Поля даём там, где разбор надёжен: альтернатив («или»)
     нет и задача вообще проверяется автоматически. Иначе поле остаётся
     одно, со строкой ответа целиком. */
  const answerFields = (raw, variants = '') => {
    const text = String(raw || '');
    if (!text.trim() || !isTaskAutoCheckable(text, variants)) return [];
    if (answerAlternatives(text).length > 1) return [];
    const parts = parseAnswerParts(text);
    if (!parts.length) return [];

    // Один кусок — это точка или промежуток.
    if (parts.length === 1 && parts[0].pieceCount === 1) {
      const single = parts[0].values[0];
      const hasIn = /\\in|∈/.test(text);
      return rangeFields(single, hasIn, parts[0].label) || pointFields(single) || [];
    }

    if (parts.every(part => part.label && part.pieceCount === 1 && part.values.length)) {
      if (parts.length > 4) return [];
      return parts.map(part => ({
        label: answerLabelText(part.label),
        unit: simpleUnitOf(part.values[0]),
        value: part.values[0]
      }));
    }

    return plainFields(parts) || [];
  };

  /* Поле-дробь. Когда верный ответ — дробь или смешанное число, ученик вместо
     строки «1 1/2» видит бланк: [целое] и числитель над чертой над знаменателем.
     Бланк рисуется только для целых числителя и знаменателя; «\frac{a}{b}»
     и дробь внутри выражения остаются обычным полем. Возвращает
     'fraction' (\frac{3}{8}), 'mixed' (1\frac{1}{2}) или ''. */
  const FRACTION_VALUE_RE = /^[-−]?\s*(\d+)?\s*\\[dt]?frac\{\s*\d+\s*\}\{\s*\d+\s*\}$/;
  const fractionAnswerKind = value => {
    const text = String(value ?? '').trim().replace(/^\$+|\$+$/g, '').trim();
    const match = text.match(FRACTION_VALUE_RE);
    if (!match) return '';
    return match[1] !== undefined ? 'mixed' : 'fraction';
  };

  /* Части бланка → строка, которую понимает проверка: «1 1/2», «3/8», «5».
     Знаменатель пуст — это просто число (целое или десятичное). */
  const composeFraction = ({ whole = '', num = '', den = '' } = {}) => {
    const clean = part => String(part ?? '').replace(/\s+/g, '').replace(/[−–]/g, '-');
    const w = clean(whole);
    const n = clean(num);
    const d = clean(den);
    if (!d) return [w, n].filter(Boolean).join(' ');
    return `${w ? `${w} ` : ''}${n}/${d}`;
  };

  /* Обратно: строка → части бланка. Смешанное число делится на три части,
     «3/8» — на две, всё остальное (число, текст) целиком уходит в числитель. */
  const splitFraction = text => {
    const s = String(text ?? '').trim().replace(/[−–]/g, '-');
    // Знаменатель может быть ещё не набран: «1 1/» и «3/» — тоже разбираются.
    let match = s.match(/^(-?\d+)\s+([\d.,]+)\s*\/\s*(\d*)$/);
    if (match) return { whole: match[1], num: match[2], den: match[3] };
    match = s.match(/^(-?[\d.,]+)\s*\/\s*(\d*)$/);
    if (match) return { whole: '', num: match[1], den: match[2] };
    return { whole: '', num: s, den: '' };
  };

  /* Проверка по полям: какое значение верное, какое нет. Итог подстрахован
     обычной сверкой склеенной строки — если наш разбор почему-то не сошёлся,
     а общая проверка принимает, задача засчитывается. */
  const checkAnswerFields = (values, answer, variants = '') => {
    const list = Array.isArray(values) ? values.map(v => String(v ?? '').trim()) : [];
    const parts = parseAnswerParts(answer);
    /* Точка и промежуток — один ответ из двух полей. Сверяем каждое поле
       со своей половиной эталона, а не пересобираем строку: у промежутка
       «[1; 4)» скобки разные, и сборка круглыми не совпадала с ответом. */
    if (parts.length === 1 && list.length === 2) {
      const pair = answerFields(answer, variants);
      if (pair.length === 2) {
        const correct = list.map((value, i) => Boolean(value) && compareAnswers(value, pair[i].value));
        const filled = list.filter(Boolean).length;
        return { correct, allCorrect: filled === 2 && correct.every(Boolean), filled };
      }
    }
    const correct = list.map((value, i) => {
      if (!value || !parts[i]) return false;
      const userParts = parseAnswerParts(value);
      if (!userParts.length) return false;
      return userParts.some(userPart => answerPartMatches(userPart, parts[i], unitWordsFor(answer)));
    });
    const filled = list.filter(Boolean);
    const joined = filled.join('; ');
    const byField = correct.length > 0 && correct.every(Boolean) && filled.length === list.length;
    /* Подстраховка на случай, когда разбор по полям не сошёлся, а обычная
       сверка ответ принимает: корни «3; 0,5» можно писать в любом порядке,
       и поле в поле они тогда не совпадают. */
    const byWhole = !byField && filled.length === list.length && checkTaskAnswer(joined, answer, variants);
    /* Раз ответ принят целиком, красных полей быть не должно: раньше
       ученик видел два красных поля и «Ответ верный» одновременно. */
    return {
      correct: byWhole ? list.map(() => true) : correct,
      allCorrect: byField || byWhole,
      filled: filled.length
    };
  };

  const matchAnswerParts = (userParts, correctParts, unitWords) => {
    if (!userParts.length || userParts.length !== correctParts.length) return false;
    if (correctParts.every((part, i) => answerPartMatches(userParts[i], part, unitWords))) return true;
    /* Порядок свободный, если это корни одной неизвестной, точки без имён
       или ученик сам подписал каждую часть. Иначе «x = 2; y = 3» приняло бы «3; 2». */
    const bases = new Set(correctParts.map(part => baseAnswerLabel(part.label)));
    const anyOrder = correctParts.every(part => !part.label)
      || (bases.size === 1 && !bases.has(''))
      || userParts.every(part => part.label);
    if (!anyOrder) return false;
    const used = new Array(correctParts.length).fill(false);
    const place = i => {
      if (i === userParts.length) return true;
      for (let j = 0; j < correctParts.length; j++) {
        if (used[j] || !answerPartMatches(userParts[i], correctParts[j], unitWords)) continue;
        used[j] = true;
        if (place(i + 1)) return true;
        used[j] = false;
      }
      return false;
    };
    return place(0);
  };

  const compareWholeAnswer = (userAns, correctAns) => {
    /* Единица или переменная — решаем один раз по эталону целиком: в варианты
       и части он приходит уже без «$», и «$5 t$» читался бы как «5 t» — тонны. */
    const unitWords = unitWordsFor(correctAns);
    if (compareSingleAnswer(userAns, correctAns, unitWords)) return true;
    const userParts = parseAnswerParts(userAns);
    if (!userParts.length) return false;
    return answerAlternatives(correctAns).some(alt =>
      compareSingleAnswer(userAns, alt, unitWords) || matchAnswerParts(userParts, parseAnswerParts(alt), unitWords));
  };

  const compareAnswers = (userAns, correctAns) => {
    const user = String(userAns ?? '');
    const candidates = [user];
    /* «a^2/3» набирают, имея в виду a^{2/3}: кнопка xⁿ скобок не ставит. */
    if (/\^\s*\d+\s*\/\s*\d+/.test(user)) candidates.push(user.replace(/\^\s*(\d+)\s*\/\s*(\d+)/g, '^($1/$2)'));
    /* Множество пишут и без фигурных скобок: «2; 6» вместо «{2; 6}». */
    if (/\\\{/.test(String(correctAns ?? '')) && !/[{}]/.test(user)) {
      candidates.push(`{${user.replace(/^\s*[A-Za-z]\s*=\s*/, '')}}`);
    }
    return candidates.some(candidate => compareWholeAnswer(candidate, correctAns));
  };

  const answerHasWords = value => {
    const text = String(value)
      .replace(/\\(?:text|mathrm|operatorname)\{([^{}]*)\}/g, ' $1 ')
      .replace(/\\[a-zA-Z]+/g, ' ');
    return (text.match(ANSWER_WORD_RE) || []).some(word => !ANSWER_NON_WORDS.has(word.toLowerCase()));
  };

  /* Счётное слово в конце ответа — единица, а не текст: «19 дней»,
     «5 книг», «12 рейсов». Значение при этом остаётся числом, и ученику
     достаточно написать само число — такой ответ сверяется. Убираем такой
     хвост только когда впереди действительно число и других слов нет. */
  const withoutCountingUnit = value => {
    const text = String(value || '');
    const stripped = text.replace(/\\(?:text|mathrm)\{[^{}]*\}(\^\{?[23]\}?)?\s*$/, '').trim();
    if (stripped === text.trim()) return text;
    if (!/\d/.test(stripped) || /\\(?:text|mathrm)\{/.test(stripped)) return text;
    return stripped;
  };

  /* Можно ли сверить ответ автоматически. Нельзя — если в нём слова
     («Да, подобны», «Даугавпилс»), тождество или доказательство, «≠» и
     «k ∈ ℤ». Такой задаче поле ответа не показывается: ученик сравнивает
     сам, а проверка не запирает ответ и решение за вечной «ошибкой». */
  const isAnswerAutoCheckable = raw => {
    const text = String(raw ?? '').trim();
    if (!text) return false;
    if (/\\(?:ne|neq|mathbb|forall|exists|Rightarrow|Leftrightarrow)(?![a-zA-Z])|≠/.test(text)) return false;
    const parts = parseAnswerParts(answerAlternatives(text)[0] || '');
    if (!parts.length) return false;
    return parts.every(part => (part.pieceCount === 1 || part.equivalent)
      && part.values.every(value => !answerHasWords(withoutCountingUnit(value))));
  };

  /* ── Личный прогресс ученика ─────────────────────────────────────
     Всё лежит в браузере: решённые задачи, ошибки, даты решений,
     контрольные. Функции чистые — страница «Мой прогресс» только
     раскладывает то, что они посчитали. */

  /* Дата по местному времени: день ученика кончается в его полночь, а не по UTC. */
  const localDateKey = (date = new Date()) => {
    const d = date instanceof Date ? date : new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const shiftDateKey = (key, days) => {
    const [y, m, d] = String(key).split('-').map(Number);
    return localDateKey(new Date(y, m - 1, d + days));
  };

  /* Серия дней подряд. Если сегодня ещё ничего не решено, считаем от вчера:
     утром серия не должна показывать ноль. */
  const computeStreak = (activity = {}, today = localDateKey()) => {
    const has = key => Number(activity[key]) > 0;
    let day = has(today) ? today : shiftDateKey(today, -1);
    let current = 0;
    while (has(day)) {
      current++;
      day = shiftDateKey(day, -1);
    }
    const days = Object.keys(activity).filter(has).sort();
    let best = 0;
    let run = 0;
    let prev = null;
    for (const key of days) {
      run = prev && shiftDateKey(prev, 1) === key ? run + 1 : 1;
      best = Math.max(best, run);
      prev = key;
    }
    return { current, best, activeDays: days.length, today: has(today) };
  };

  /* Календарь активности: столбец — неделя с понедельника, последний
     столбец — текущая неделя; дни после сегодня помечены future. */
  const buildActivityWeeks = (activity = {}, today = localDateKey(), weeks = 12) => {
    const [y, m, d] = String(today).split('-').map(Number);
    const mondayOffset = (new Date(y, m - 1, d).getDay() + 6) % 7;
    const result = [];
    for (let w = 0; w < weeks; w++) {
      const week = [];
      for (let i = 0; i < 7; i++) {
        const key = localDateKey(new Date(y, m - 1, d - mondayOffset - (weeks - 1 - w) * 7 + i));
        week.push({ key, count: Number(activity[key]) || 0, future: key > today });
      }
      result.push(week);
    }
    return result;
  };


  /* ── Журнал решений ───────────────────────────────────────────────
     Запись: { id, at (мс), outcome, ms }. Исход: 'correct' — верно без
     подсказки, 'hint' — верно, но подсказку или ответ открывали,
     'wrong' — ответ не сошёлся. Массив id в 'math-tasks:solved' этого
     не помнит: там нет ни дат, ни исхода, ни времени. */
  const JOURNAL_OUTCOMES = ['correct', 'hint', 'wrong'];
  const DAY_MS = 86400000;
  /* Пока в окне меньше записей, разница точности — шум, а не тренд. */
  const MIN_TREND_ENTRIES = 5;

  const normalizeJournal = (journal = []) => (Array.isArray(journal) ? journal : [])
    .map(entry => ({
      id: Number(entry?.id) || 0,
      at: Number(entry?.at) || 0,
      outcome: JOURNAL_OUTCOMES.includes(entry?.outcome) ? entry.outcome : 'wrong',
      ms: Number(entry?.ms) > 0 ? Number(entry.ms) : 0
    }))
    .filter(entry => entry.id && entry.at)
    .sort((a, b) => b.at - a.at);

  /* Время считается только по записям, где секундомер успел поработать:
     решённые до его появления задачи в среднее не тянут. */
  const summarizeSolveTime = (entries = []) => {
    const timed = entries.filter(entry => entry.ms > 0);
    const totalMs = timed.reduce((sum, entry) => sum + entry.ms, 0);
    return { totalMs, count: timed.length, avgMs: timed.length ? Math.round(totalMs / timed.length) : 0 };
  };

  /* Тренд точности: последние 30 дней против предыдущих 30, в пунктах. */
  const accuracyTrend = (entries = [], now = Date.now()) => {
    const share = list => Math.round((list.filter(entry => entry.outcome === 'correct').length / list.length) * 100);
    const recent = entries.filter(entry => entry.at > now - 30 * DAY_MS);
    const earlier = entries.filter(entry => entry.at <= now - 30 * DAY_MS && entry.at > now - 60 * DAY_MS);
    if (recent.length < MIN_TREND_ENTRIES || earlier.length < MIN_TREND_ENTRIES) return null;
    return share(recent) - share(earlier);
  };

  /* Последние решения: по одной, самой свежей записи на задачу — иначе
     одна задача с тремя промахами займёт весь список. */
  const latestPerTask = (entries = [], limit = 8) => {
    const seen = new Set();
    const rows = [];
    for (const entry of entries) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      rows.push(entry);
      if (rows.length >= limit) break;
    }
    return rows;
  };

  /* Освоение по разделам. grade === null — все классы сразу. */
  const buildSubjectBreakdown = (rows = [], { grade = null, subjects = [] } = {}) => {
    const wanted = grade === null || grade === undefined || grade === '' ? null : String(grade);
    const picked = wanted === null ? rows : rows.filter(row => String(row.topic.grade ?? '') === wanted);
    const groups = new Map();
    for (const row of picked) {
      const subjectId = row.topic.subject_id ?? null;
      const key = String(subjectId ?? '');
      if (!groups.has(key)) {
        groups.set(key, {
          subjectId,
          subject: subjects.find(item => item.id === subjectId) || null,
          total: 0,
          solved: 0
        });
      }
      const group = groups.get(key);
      group.total += row.total;
      group.solved += row.solved;
    }
    return [...groups.values()]
      .map(group => ({ ...group, percent: group.total ? Math.round((group.solved / group.total) * 100) : 0 }))
      .sort((a, b) => b.total - a.total);
  };

  /* Слабые места: темы, где ученик уже спотыкался. «Верно» — задачи,
     взятые с первой попытки; в знаменателе — все, за которые брался,
     решённые и брошенные. Темы, пройденные без ошибок, сюда не попадают. */
  const buildWeakSpots = ({
    topicRows = [],
    taskIdsOf = () => [],
    solvedSet = new Set(),
    wrongAttempts = {},
    journalByTask = new Map(),
    limit = 5
  } = {}) => {
    const rows = [];
    for (const row of topicRows) {
      let attempted = 0;
      let correct = 0;
      let hinted = 0;
      for (const id of taskIdsOf(row.topic.id).map(Number)) {
        const missed = Number(wrongAttempts[id]) > 0;
        const solved = solvedSet.has(id);
        if (!missed && !solved) continue;
        attempted++;
        if (solved && !missed) correct++;
        if (journalByTask.get(id) === 'hint') hinted++;
      }
      if (attempted && correct < attempted) {
        rows.push({ topic: row.topic, attempted, correct, hinted, percent: Math.round((correct / attempted) * 100) });
      }
    }
    return rows
      .sort((a, b) => a.percent - b.percent || b.attempted - a.attempted)
      .slice(0, limit);
  };

  /* Достижения: цель и текущее значение. counted: false — показывать
     только «получено / нет», без счёта (оценка 7 из 9 звучала бы странно). */
  const PROGRESS_ACHIEVEMENTS = [
    { id: 'first_task', icon: '🌱', goal: 1, value: s => s.solved },
    { id: 'solved_10', icon: '✏️', goal: 10, value: s => s.solved },
    { id: 'solved_50', icon: '📚', goal: 50, value: s => s.solved },
    { id: 'solved_100', icon: '🏅', goal: 100, value: s => s.solved },
    { id: 'solved_250', icon: '🎖', goal: 250, value: s => s.solved },
    { id: 'solved_500', icon: '🎓', goal: 500, value: s => s.solved },
    { id: 'first_try_10', icon: '🎯', goal: 10, value: s => s.firstTry },
    { id: 'first_try_50', icon: '🏹', goal: 50, value: s => s.firstTry },
    /* Точность засчитываем только на заметной выборке: 100% с одной
       решённой задачи — не меткость, а совпадение. */
    { id: 'accuracy_90', icon: '💎', goal: 90, value: s => (s.solved >= 20 ? s.accuracy.percent : 0), counted: false },
    { id: 'streak_3', icon: '🔥', goal: 3, value: s => s.streak.best },
    { id: 'streak_7', icon: '⚡', goal: 7, value: s => s.streak.best },
    { id: 'streak_14', icon: '📅', goal: 14, value: s => s.streak.best },
    { id: 'streak_30', icon: '🗓️', goal: 30, value: s => s.streak.best },
    { id: 'topic_done', icon: '🏁', goal: 1, value: s => s.topicsDone },
    { id: 'topics_5', icon: '🗺️', goal: 5, value: s => s.topicsDone },
    { id: 'topics_15', icon: '🧭', goal: 15, value: s => s.topicsDone },
    /* Время копится только по журналу, поэтому у старых пользователей
       эта полоса начинается с нуля — как и плитка «Время». */
    { id: 'time_10h', icon: '⏳', goal: 10, value: s => Math.floor(s.time.totalMs / 3600000) },
    { id: 'cw_five', icon: '📋', goal: 5, value: s => s.controlWorks.count },
    { id: 'cw_excellent', icon: '🏆', goal: 9, value: s => s.controlWorks.bestGrade, counted: false },
    /* Дуэли (Н5): счётчик math-tasks:duel-stats ведёт страница дуэли.
       Места в таблице недели — по ответу сервера, «из скольки» у них нет. */
    { id: 'duel_first_win', icon: '⚔️', goal: 1, value: s => s.duels.wins },
    { id: 'duels_10', icon: '🛡️', goal: 10, value: s => s.duels.played },
    { id: 'duel_daily', icon: '🌅', goal: 1, value: s => s.duels.daily },
    { id: 'duel_top3', icon: '🥉', goal: 1, value: s => s.duels.top3, counted: false },
    { id: 'duel_week_first', icon: '🥇', goal: 1, value: s => s.duels.first, counted: false }
  ];

  /* Счётчик дуэлей: сколько сыграно, выиграно, дуэлей дня, попаданий в
     тройку и на первое место таблицы недели. Мусор из хранилища — нули. */
  const DUEL_STAT_KEYS = ['played', 'wins', 'daily', 'top3', 'first'];
  const normalizeDuelStats = raw => Object.fromEntries(DUEL_STAT_KEYS.map(key => {
    const value = Math.floor(Number(raw?.[key]));
    return [key, Number.isFinite(value) && value > 0 ? value : 0];
  }));

  /* Полученные значки: { id: когда получен }. Новый — заработан, но ещё
     не записан. Первая проверка (записей ещё нет вовсе) — тихая: у
     старого ученика уже заработанное не должно разом «звенеть». */
  const newlyEarned = (achievements = [], earned = {}) => achievements
    .filter(item => item.earned && !(earned && Object.prototype.hasOwnProperty.call(earned, item.id)))
    .map(item => item.id);
  const markEarned = (earned = {}, ids = [], now = Date.now()) => {
    const out = { ...(earned || {}) };
    for (const id of ids) if (!out[id]) out[id] = now;
    return out;
  };

  const buildProgressSummary = ({
    solvedIds = [],
    topics = [],
    topicTaskIds = new Map(),
    wrongAttempts = {},
    activity = {},
    controlWorks = {},
    journal = [],
    subjects = [],
    today = localDateKey(),
    now = Date.now(),
    duels = {}
  } = {}) => {
    const taskIdsOf = id => (topicTaskIds instanceof Map ? topicTaskIds.get(id) : topicTaskIds[id]) || [];
    const solvedSet = new Set(solvedIds.map(Number));
    const catalogIds = new Set();
    const topicRows = [];
    for (const topic of topics) {
      const ids = taskIdsOf(topic.id).map(Number);
      if (!ids.length) continue;
      ids.forEach(id => catalogIds.add(id));
      const solved = ids.filter(id => solvedSet.has(id)).length;
      topicRows.push({ topic, total: ids.length, solved, percent: Math.round((solved / ids.length) * 100) });
    }
    /* Решённую задачу могли снять с публикации: в счёт идут только те, что в каталоге. */
    const solvedList = catalogIds.size ? [...solvedSet].filter(id => catalogIds.has(id)) : [...solvedSet];
    const firstTry = solvedList.filter(id => !(Number(wrongAttempts[id]) > 0)).length;

    const gradeMap = new Map();
    for (const row of topicRows) {
      const key = String(row.topic.grade ?? '');
      if (!gradeMap.has(key)) {
        gradeMap.set(key, { grade: row.topic.grade ?? null, total: 0, solved: 0, topicsDone: 0, topics: [] });
      }
      const group = gradeMap.get(key);
      group.total += row.total;
      group.solved += row.solved;
      group.topics.push(row);
      if (row.solved === row.total) group.topicsDone++;
    }
    const grades = [...gradeMap.values()].map(group => ({ ...group, percent: Math.round((group.solved / group.total) * 100) }));

    const inProgress = topicRows
      .filter(row => row.solved > 0 && row.solved < row.total)
      .sort((a, b) => b.percent - a.percent || b.solved - a.solved);

    const cwList = Object.entries(controlWorks || {})
      .map(([topicId, result]) => ({ topicId: Number(topicId), ...result }))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    /* Журнал завели позже массива решённых задач, и у старых решений
       записей в нём нет. Поэтому точность и слабые места считаем по
       wrongAttempts (работает задним числом), а время, тренд и «последние
       решения» — только по журналу. */
    const entries = normalizeJournal(journal);
    const journalByTask = new Map();
    for (const entry of entries) {
      if (!journalByTask.has(entry.id)) journalByTask.set(entry.id, entry.outcome);
    }

    const summary = {
      solved: solvedList.length,
      total: catalogIds.size,
      firstTry,
      topicsDone: topicRows.filter(row => row.solved === row.total).length,
      grades,
      inProgress,
      streak: computeStreak(activity, today),
      activityWeeks: buildActivityWeeks(activity, today),
      rows: topicRows,
      subjects,
      accuracy: {
        percent: solvedList.length ? Math.round((firstTry / solvedList.length) * 100) : 0,
        deltaPoints: accuracyTrend(entries, now)
      },
      time: summarizeSolveTime(entries),
      weakSpots: buildWeakSpots({ topicRows, taskIdsOf, solvedSet, wrongAttempts, journalByTask }),
      recent: latestPerTask(entries),
      controlWorks: {
        list: cwList,
        count: cwList.length,
        bestGrade: cwList.reduce((best, result) => Math.max(best, Number(result.grade) || 0), 0)
      },
      duels: normalizeDuelStats(duels)
    };
    summary.achievements = PROGRESS_ACHIEVEMENTS.map(item => {
      const value = Number(item.value(summary)) || 0;
      return {
        id: item.id,
        icon: item.icon,
        goal: item.goal,
        value: Math.min(value, item.goal),
        earned: value >= item.goal,
        counted: item.counted !== false
      };
    });
    return summary;
  };

  /* ── Варианты ответа для проверки (answer_check, миграция 024) ──────
     Ученик видит answer_latex как есть («120 книг»), а сверка идёт и с
     ним, и с вариантами из answer_check — по одному на строку («120»).
     Так проверяются ответы со словами, которые сами по себе не сверить.
     В ячейке таблицы перенос строки неудобен — там разделитель «||». */
  const answerCheckVariants = raw => String(raw ?? '')
    .split(/\r?\n|\s*\|\|\s*/)
    .map(item => item.trim())
    .filter(Boolean);

  // Задача проверяется автоматически, если есть варианты или сам ответ сверяемый.
  const isTaskAutoCheckable = (answer, variants = '') =>
    answerCheckVariants(variants).length > 0 || isAnswerAutoCheckable(answer);

  const checkTaskAnswer = (userAns, answer, variants = '') => {
    if (!String(userAns ?? '').trim()) return false;
    return answerCheckVariants(variants).some(variant => compareAnswers(userAns, variant))
      || compareAnswers(userAns, answer);
  };

  /* ── Проверка задачи перед публикацией ───────────────────────────
     То, что видно без человека: засчитывается ли правильный ответ, есть
     ли перевод, одинаковы ли числа в русском и латышском тексте, тот же
     ли ответ в конце решения, подписано ли поле, нет ли лишнего на
     чертеже. Верно ли решена задача, робот не знает — это остаётся за
     тем, кто публикует. Разбор общий для админки и scripts/audit-tasks.mjs. */

  /* Числа текста: «2\,000\,000» — одно число, «4{,}5» и «4,5» — одно и то же. */
  const textNumbers = text => String(text ?? '')
    .replace(/(\d)\\[,; ](?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d)\{,\}(\d)/g, '$1.$2')
    .replace(/(\d),(\d)/g, '$1.$2')
    .match(/\d+(?:\.\d+)?/g) || [];

  // Чего нет во втором списке (с повторами): [6, 4] и [4, 4.5] → [6].
  const missingNumbers = (from, other) => {
    const rest = [...other];
    return from.filter(n => {
      const i = rest.indexOf(n);
      if (i < 0) return true;
      rest.splice(i, 1);
      return false;
    });
  };

  /* Как ученик наберёт значение в поле: без единиц, «\frac{3}{4}» как
     «3/4», у составного времени — одно число в самой мелкой единице
     («1 ч 30 мин» → 90): так подписано поле. */
  const typedAnswerValue = value => {
    const norm = normalizeMathAnswer(value);
    const compound = [timeChunks(norm), measureChunks(norm, LENGTH_UNITS), measureChunks(norm, MASS_UNITS)]
      .find(chunks => chunks && chunks.length > 1);
    if (compound) {
      const smallest = Math.min(...compound.map(chunk => chunk.weight));
      const total = signedTotal(compound);
      return String(Math.round(total / smallest * 1e6) / 1e6).replace('.', ',');
    }
    return String(value ?? '')
      .replace(/\$/g, '')
      .replace(/\\(?:text|mathrm)\{[^{}]*\}(\^\{?\d\}?)?/g, ' ')
      .replace(/\^\{?\\circ\}?|°/g, '')
      // Смешанное число ученик пишет через пробел: «1 1/2», а не «11/2».
      .replace(/(\d)\s*\\[dt]?frac\{(\d+)\}\{(\d+)\}/g, '$1 $2/$3')
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (m, top, bottom) =>
        [top, bottom].map(part => (/^-?[\w.,]+$/.test(part.trim()) ? part.trim() : `(${part.trim()})`)).join('/'))
      .replace(/\\sqrt\{([^{}]*)\}/g, (m, inner) => (/^\w+$/.test(inner) ? `√${inner}` : `√(${inner})`))
      .replace(/(\d)\\,(?=\d{3}(?!\d))/g, '$1')
      .replace(/(\d)\{,\}(\d)/g, '$1,$2')
      .replace(/\\[,;:! ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  /* Правильный ответ, набранный так, как его набирают: все поля голыми
     числами, одной строкой, а у дроби и десятичной — в другой записи.
     Возвращает запись, которую сверка не приняла, или ''. */
  const rejectedAnswerForm = (answer, variants = '') => {
    const fields = answerFields(answer, variants);
    if (fields.length) {
      const values = fields.map(field => typedAnswerValue(field.value));
      return checkAnswerFields(values, answer, variants).allCorrect ? '' : values.join('; ');
    }
    const forms = [String(answer).replace(/\$/g, ' ').trim()];
    const parts = parseAnswerParts(answer);
    if (parts.length === 1 && parts[0].pieceCount === 1) {
      const value = parts[0].values[0];
      forms.push(typedAnswerValue(value));
      const bare = String(value).replace(/\s+/g, '');
      const frac = bare.match(/^(-?)\\[dt]?frac\{(\d+)\}\{(\d+)\}$/);
      if (frac && Number(frac[3])) forms.push(`${frac[1]}${String(Number(frac[2]) / Number(frac[3])).replace('.', ',')}`);
      const decimal = bare.match(/^(-?\d+)\{,\}(\d+)$/);
      if (decimal) forms.push(`${decimal[1]}.${decimal[2]}`);
    }
    return forms.find(form => form && !checkTaskAnswer(form, answer, variants)) || '';
  };

  // Последняя строка «Ответ: …» решения — с ней сверяем ответ задачи.
  const finalAnswerLine = (solution, word) => String(solution ?? '')
    .split('\n').map(line => line.trim())
    .filter(line => new RegExp(`^${word}\\s*:`, 'i').test(line))
    .pop() || '';

  /* Геометрический чертёж подписывают только вершинами. Числа, единицы,
     «?» и строчные подписи вроде «h» значат, что данные ушли из условия
     на картинку. График и числовая прямая — исключение: там числа и есть
     содержание. */
  /* Числовая прямая — подпись «0»; график — обе оси, «x» и «y». Одной
     буквы мало: «O» — это ещё и точка пересечения диагоналей, «x» — неизвестная
     длина. Чертёж трапеции с точкой O принимался за график, и числа на нём
     не ловились (#238, #249, #251 прошли бы в публикацию). */
  const hasText = (svg, pattern) => new RegExp(`<text[^>]*>\\s*${pattern}\\s*</text>`).test(svg);
  const GRAPH_MARKS = svg => hasText(svg, '0') || (hasText(svg, '[xX]') && hasText(svg, '[yY]'));
  const looksLikeChart = svg => /stroke-dasharray|marker-end|<path[^>]*d=['"][^'"]*[Cc]/.test(svg) === false
    && (/(<line|<polyline)[^>]*\b(x1|points)=/.test(svg) && GRAPH_MARKS(svg));
  const drawingIssues = svg => {
    const texts = [...String(svg ?? '').matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1].trim()).filter(Boolean);
    if (!texts.length || looksLikeChart(svg)) return null;
    const withNumbers = texts.filter(t => /\d/.test(t));
    const withUnits = texts.filter(t => /(?<!\p{L})(см|мм|дм|км|м|кг|г|cm|mm|km|kg)(?!\p{L})/iu.test(t));
    const questions = texts.filter(t => t.includes('?'));
    const lowercase = texts.filter(t => /^[a-zа-яё]/u.test(t) && t.length <= 3);
    const found = [];
    if (withNumbers.length) found.push('числа: ' + withNumbers.slice(0, 5).join(', '));
    if (withUnits.length) found.push('единицы: ' + withUnits.slice(0, 5).join(', '));
    if (questions.length) found.push('знак вопроса');
    if (lowercase.length) found.push('строчные подписи: ' + lowercase.slice(0, 5).join(', '));
    return found.length ? found.join('; ') : null;
  };

  /* В 5–6 классе дроби и десятичные проходят в своих темах. В остальных
     темах этих классов числа целые — так решил автор программы. */
  const FRACTION_TOPIC = /дроб|процент|смешанн|часть друго|daļ|procent/i;
  const HAS_FRACTION = /\\[dt]?frac\{|\d\s*\/\s*\d|\d\{,\}\d|\d,\d/;

  const TASK_TEXTS = [
    ['condition_latex', 'условии'], ['answer_latex', 'ответе'],
    ['solution_latex', 'решении'], ['hint_latex', 'подсказке']
  ];
  const filled = value => Boolean(String(value ?? '').trim());

  /* Числа русского и латышского текста одни и те же? Если нет —
     { onlyRu, onlyLv }: какие числа есть только в одном языке («4,5»
     вместо «6»). Правку часто делают в одном языке, и во втором остаются
     старые данные: так было с #778, #850, #625 и #798. Пустой текст на
     любом языке — не расхождение, а отсутствие перевода. */
  const numberMismatch = (ru, lv) => {
    if (!filled(ru) || !filled(lv)) return null;
    const a = textNumbers(ru);
    const b = textNumbers(lv);
    const onlyRu = missingNumbers(a, b);
    const onlyLv = missingNumbers(b, a);
    if (!onlyRu.length && !onlyLv.length) return null;
    const show = list => list.map(n => n.replace('.', ','));
    return { onlyRu: show(onlyRu), onlyLv: show(onlyLv) };
  };

  /* Все проверки задачи: [{ code, level, text }], level — 'ok', 'warn'
     (замечание) или 'bad' (ошибка). context: grade, topicTitle и subtopicTitle —
     для правила про дроби (подтема «…дробей» в теме без слова «дробь» — тоже про дроби); drawing — итог drawingIssues по чертежу: undefined,
     пока чертёж не прочитан, null — лишнего нет, строка — что нашлось. */
  const auditTask = (task, context = {}) => {
    const t = task || {};
    const checks = [];
    const push = (code, ok, okText, failText, level = 'bad') =>
      checks.push({ code, level: ok ? 'ok' : level, text: ok ? okText : failText });

    const answer = String(t.answer_latex ?? '').trim();
    const answerLv = String(t.answer_latex_lv ?? '').trim();
    const variants = t.answer_check || '';
    const variantsLv = t.answer_check_lv || variants;

    if (!answer) checks.push({ code: 'answer', level: 'bad', text: 'Нет ответа' });
    else if (!filled(t.solution_latex)) checks.push({ code: 'answer', level: 'warn', text: 'Нет решения' });
    else checks.push({ code: 'answer', level: 'ok', text: 'Есть ответ и решение' });

    // Засчитывается ли правильный ответ — в обоих языках.
    if (answer) {
      if (!isTaskAutoCheckable(answer, variants)) {
        checks.push({ code: 'accept', level: 'warn', text: 'Ответ не сверить автоматически — у ученика будет самопроверка' });
      } else {
        const failed = [[answer, variants, ''], [answerLv, variantsLv, ' (LV)']]
          .filter(([value]) => value)
          .map(([value, check, lang]) => {
            const form = rejectedAnswerForm(value, check);
            return form ? `«${form}»${lang}` : '';
          })
          .filter(Boolean);
        push('accept', !failed.length, 'Правильный ответ засчитывается',
          `Правильный ответ не засчитывается: ${failed.join(', ')}`);
      }
    }

    // Перевод: у каждого русского поля есть латышское.
    const noLv = TASK_TEXTS.filter(([field]) => filled(t[field]) && !filled(t[field + '_lv'])).map(([, name]) => name);
    push('translation', !noLv.length, 'Перевод на латышский полный',
      `Нет перевода на латышский в ${noLv.join(', ')}`);

    /* Числа в русском и латышском условии и ответе одни и те же. Правку
       часто делают в одном языке, и во втором остаются старые данные.
       Решения не сравниваем: латышское нередко короче, без промежуточных
       шагов, и это не ошибка. Конец решения сверяется отдельно, ниже. */
    const differ = [];
    for (const [field, name] of TASK_TEXTS.slice(0, 2)) {
      const diff = numberMismatch(t[field], t[field + '_lv']);
      if (!diff) continue;
      const show = list => list.slice(0, 4).join(', ') || '—';
      differ.push(`в ${name}: RU ${show(diff.onlyRu)}, LV ${show(diff.onlyLv)}`);
    }
    push('numbers', !differ.length, 'Числа в условии и ответе RU и LV совпадают',
      `Числа в RU и LV разные — ${differ.join('; ')}`);

    // Ответ в конце решения — тот же, что в поле «Ответ».
    const endings = [];
    for (const [value, solution, word, lang] of [[answer, t.solution_latex, 'Ответ', ''], [answerLv, t.solution_latex_lv, 'Atbilde', ' (LV)']]) {
      if (!value || answerAlternatives(value).length > 1) continue;
      const line = finalAnswerLine(solution, word);
      if (!line) continue;
      const expected = parseAnswerParts(value).flatMap(part => textNumbers(part.values[0]));
      if (missingNumbers(expected, textNumbers(line)).length) endings.push(`«${line.slice(0, 60)}»${lang}`);
    }
    push('ending', !endings.length, 'Ответ в решении совпадает с ответом задачи',
      `В конце решения другой ответ: ${endings.join(', ')}`);

    // Подпись перед полем: «AB =», «Площадь =» или выражение из условия.
    if (answer && isTaskAutoCheckable(answer, variants) && !isStatementAnswer(answer)) {
      /* Несколько полей без имён годятся, только если значения однородные
         (корни, углы — пишутся по возрастанию). «[ ] мм, [ ] мм, [ ] раз»
         без подписей — ученик гадает, что в какое поле вписывать. */
      const fields = answerFields(answer, variants);
      const unnamed = fields.length > 1 && fields.some(field => !field.label && !field.ordered);
      const labelled = (fields.length && !unnamed) || answerLabelMarkup(answer) || conditionPrompt(t.condition_latex);
      push('label', Boolean(labelled), 'У поля ответа есть подпись',
        unnamed ? 'У полей ответа нет имён — ученик не знает, что в какое поле вписывать'
          : 'Нет подписи перед полем ответа — ученик не видит, что вписывать', 'warn');
    }

    // Лишнее на чертеже — если чертёж уже прочитан.
    if (t.condition_image || t.solution_image) {
      if (context.drawing === undefined) checks.push({ code: 'drawing', level: 'pending', text: 'Чертёж проверяется…' });
      else push('drawing', !context.drawing, 'На чертеже только фигура и вершины',
        `Лишнее на чертеже: ${context.drawing}`, 'warn');
    }

    // 5–6 класс, тема и подтема не про дроби — числа целые.
    const grade = Number(context.grade ?? t.grade);
    const aboutFractions = FRACTION_TOPIC.test(String(context.topicTitle || '')) || FRACTION_TOPIC.test(String(context.subtopicTitle || ''));
    if (grade && grade <= 6 && !aboutFractions) {
      const withFraction = TASK_TEXTS.filter(([field]) => HAS_FRACTION.test(String(t[field] ?? ''))).map(([, name]) => name);
      push('young', !withFraction.length, 'Числа целые, как положено в этой теме',
        `Дроби в теме ${grade} класса, где их ещё не проходили: в ${withFraction.join(', ')}`, 'warn');
    }

    // Название — не заглушка «Задача №N»: по нему задачу находят в списках и поиске.
    if (t.title !== undefined || t.title_lv !== undefined) {
      const generic = [t.title, t.title_lv].some(isGenericTaskTitle);
      push('title', !generic, 'У задачи настоящее название',
        'Название — заглушка «Задача №N»: номер в нём расходится с местом в теме', 'warn');
    }

    return checks;
  };

  // Замечания и ошибки — всё, что мешает опубликовать задачу без человека.
  const taskIssues = (task, context) => auditTask(task, context).filter(check => check.level === 'warn' || check.level === 'bad');

  /* Подсчёт прогресса решения задач темы */
  const calcTopicProgress = (taskIds = [], solvedIds = []) => {
    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return { total: 0, solved: 0, percent: 0, isComplete: false };
    }
    const solvedSet = new Set((solvedIds || []).map(Number));
    const solvedCount = taskIds.filter(id => solvedSet.has(Number(id))).length;
    const percent = Math.round((solvedCount / taskIds.length) * 100);
    return {
      total: taskIds.length,
      solved: solvedCount,
      percent,
      isComplete: solvedCount === taskIds.length && taskIds.length > 0
    };
  };

  /* Форматирование времени секундомера / таймера в MM:SS или H:MM:SS */
  const formatTimerDisplay = seconds => {
    const s = Math.max(0, Math.floor(seconds || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = n => String(n).padStart(2, '0');
    if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  };

  /* Получение локализованного текста из сущности (task, topic, subject) с мягким fallback */
  const getLocalizedText = (item, field, lang = 'ru') => {
    if (!item || !field) return '';
    const currentLang = (lang || 'ru').toLowerCase();
    if (currentLang !== 'ru') {
      const localizedVal = item[`${field}_${currentLang}`];
      if (localizedVal && typeof localizedVal === 'string' && localizedVal.trim()) {
        return localizedVal;
      }
    }
    return item[field] || '';
  };

  /* Номер темы в заголовке: «9.1. …» в основной школе и «1. …» в старшей.
     У классов с первого по девятый номер темы двусоставный — так он и
     записан в программе Skola2030. Vispārīgais, Matemātika I и
     Matemātika II — не классы, а уровни: числа 10, 11 и 12 там служебные,
     ими в базе различают курсы, и в заголовке они только путают. */
  const formatTopicTitle = (topic, lang = 'ru') => {
    if (!topic) return '';
    if (typeof topic === 'string') return topic;
    const title = (getLocalizedText(topic, 'title', lang) || '').trim();
    if (!title) return '';

    const gradeNum = parseInt(topic.grade, 10);
    const posNum = parseInt(topic.position, 10);

    if (Number.isInteger(gradeNum) && gradeNum >= 1 && gradeNum <= 12 && Number.isInteger(posNum) && posNum > 0) {
      const expectedPrefix = gradeNum >= 10 ? `${posNum}. ` : `${gradeNum}.${posNum}. `;
      const numMatch = title.match(/^(\d+(?:\.\d+)*)\.?\s*(.*)$/);
      if (numMatch) {
        const rest = numMatch[2] || '';
        return `${expectedPrefix}${rest}`.trim();
      }
      return `${expectedPrefix}${title}`.trim();
    }

    return title;
  };

  /* Номер подтемы для показа: «7.5.2» в основной школе и «5.2» в старшей.
     В базе код всегда полный — им подтемы различаются между уровнями, —
     а в интерфейсе служебная десятка перед номером не нужна, иначе тема
     подписана «5.», а подтема внутри неё «10.5.1». */
  const formatSubtopicCode = (code, grade) => {
    const str = String(code || '').trim();
    if (!str) return '';
    const gradeNum = parseInt(grade, 10);
    if (!Number.isInteger(gradeNum) || gradeNum < 10) return str;
    const parts = str.split('.');
    return parts.length > 1 && String(parts[0]) === String(gradeNum) ? parts.slice(1).join('.') : str;
  };

  /* Форматирование счетчика подтем и задач с правильной грамматикой (LV/RU) */
  const formatSubtopicSummary = (subCount = 0, taskCount = 0, lang = 'ru') => {
    const s = Math.max(0, parseInt(subCount, 10) || 0);
    const t = Math.max(0, parseInt(taskCount, 10) || 0);
    if (lang === 'lv') {
      const sWord = (s % 10 === 1 && s % 100 !== 11) ? 'apakštēma' : 'apakštēmas';
      const tWord = (t % 10 === 1 && t % 100 !== 11) ? 'uzdevums' : 'uzdevumi';
      return `${s} ${sWord} • ${t} ${tWord}`;
    }
    let sWord = 'подтем';
    if (s % 10 === 1 && s % 100 !== 11) sWord = 'подтема';
    else if ([2, 3, 4].includes(s % 10) && ![12, 13, 14].includes(s % 100)) sWord = 'подтемы';

    let tWord = 'задач';
    if (t % 10 === 1 && t % 100 !== 11) tWord = 'задача';
    else if ([2, 3, 4].includes(t % 10) && ![12, 13, 14].includes(t % 100)) tWord = 'задачи';

    return `${s} ${sWord} • ${t} ${tWord}`;
  };

  /* Маскирование математических формул перед отправкой в переводчик */
  const maskLatexForTranslation = (text = '') => {
    if (!text) return { maskedText: '', tokens: [] };
    const tokens = [];
    const mathRegex = /(\$\$[\s\S]*?\$\$|\$[\s\S]*?\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\))/g;
    const maskedText = text.replace(mathRegex, match => {
      const idx = tokens.length;
      tokens.push(match);
      return `__MATH_EXPR_${idx}__`;
    });
    return { maskedText, tokens };
  };

  /* Восстановление математических формул после перевода */
  const unmaskLatexAfterTranslation = (maskedText = '', tokens = []) => {
    if (!maskedText) return '';
    let result = maskedText;
    (tokens || []).forEach((tok, idx) => {
      const reg = new RegExp(`__\\s*MATH_EXPR_${idx}\\s*__`, 'g');
      // Используем функцию () => tok, чтобы избежать спецсимволов ($$) в строках замены JS
      result = result.replace(reg, () => tok);
    });
    return result;
  };

  /* Парсер JSON с поддержкой нескольких тем и задач */
  const parseFormGrade = val => {
    if (!val && val !== 0) return null;
    if (val === 'visparigais' || val === '10' || val === 10) return 10;
    if (val === 'matematika-1' || val === '11' || val === 11) return 11;
    if (val === 'matematika-2' || val === '12' || val === 12) return 12;
    const num = Number(val);
    return Number.isFinite(num) ? num : null;
  };

  /* Адрес класса или уровня. У тем средней школы класс записан числом
     10–12, а страницы уровней живут по словам: /grade/10 отвечал 404, и
     Google собирал эти адреса по ссылкам в «хлебных крошках» и в карте
     сайта. */
  const GRADE_SLUGS = { 10: 'visparigais', 11: 'matematika-1', 12: 'matematika-2' };
  const gradeSlug = grade => GRADE_SLUGS[Number(grade)] || String(grade ?? '');

  /* Обратное к gradeSlug: число из колонки grade задач и тем. Выбранный
     уровень — слово, а колонка — smallint: 'matematika-1' в запросе база
     отвергала (22P02), и поиск на уровнях падал. Уровень — ровно один
     класс: у Optimālais задачи с grade 11, у Vispārīgais — с grade 10. */
  const GRADE_NUMBERS = { visparigais: 10, 'matematika-1': 11, 'matematika-2': 12 };
  const gradeNumber = grade => {
    if (grade == null || grade === '') return null;
    const level = GRADE_NUMBERS[grade];
    if (typeof level === 'number') return level;
    const num = Number(grade);
    return Number.isInteger(num) ? num : null;
  };

  const resolveDifficultyMix = (requestedDiff, index, total) => {
    if (requestedDiff !== 'mix') return requestedDiff;
    if (total <= 1) {
      const r = Math.random();
      if (r < 0.45) return 'Лёгкий';
      if (r < 0.80) return 'Средний';
      return 'Сложный';
    }
    // Распределение 45% лёгкий, 35% средний, 20% сложный
    const easyCount = Math.max(1, Math.round(total * 0.45));
    const medCount = Math.max(1, Math.round(total * 0.35));
    if (index < easyCount) return 'Лёгкий';
    if (index < easyCount + medCount) return 'Средний';
    return 'Сложный';
  };

  const parseMultiTopicJson = raw => {
    if (!raw || typeof raw !== 'string') {
      if (typeof raw === 'object' && raw !== null) {
        // уже распарсенный объект
      } else {
        throw new Error('Пустой или некорректный JSON');
      }
    }
    let parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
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
        // Вариант 2: Объект темы со вложенным массивом tasks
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
        // Вариант 3: Плоская запись задачи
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

    // Дедупликация тем по названию (case-insensitive)
    const uniqueTopics = [];
    const seenTopics = new Set();
    for (const top of normalizedTopics) {
      const key = top.title.toLowerCase();
      if (key && !seenTopics.has(key)) {
        seenTopics.add(key);
        uniqueTopics.push(top);
      }
    }

    // Дедупликация подтем по коду или связке тема:::название
    const uniqueSubtopics = [];
    const seenSubs = new Set();
    for (const sub of normalizedSubtopics) {
      const key = sub.code
        ? `${(sub.topic_title || '').toLowerCase()}:::code:${sub.code.toLowerCase()}`
        : `${(sub.topic_title || '').toLowerCase()}:::title:${sub.title.toLowerCase()}`;
      if (!seenSubs.has(key)) {
        seenSubs.add(key);
        uniqueSubtopics.push(sub);
      }
    }

    return { uniqueTopics, uniqueSubtopics, tasks: normalizedTasks };
  };

  /* Образец TSV в админке собирается из образца CSV — так два образца не
     разойдутся. TSV — то, что отдаёт нейросеть по промпту и что копируется
     из Excel / Google Таблиц. Ячейку с табуляцией, переносом строки или
     кавычкой в начале берём в кавычки, иначе она развалится на части. */
  const csvToTsv = csv => parseCsvRows(csv)
    .filter(row => row.some(cell => cell !== ''))
    .map(row => row.map(cell => (/[\t\r\n]|^"/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join('\t'))
    .join('\n');

  /* ── Парсер строк CSV / TSV с поддержкой кавычек RFC 4180 и переносов строк ── */
  const parseCsvRows = (text, delimiter) => {
    if (!text) return [];
    if (!delimiter) {
      const firstLine = text.split(/\r?\n/).find(l => l.trim().length > 0) || '';
      const tabs = (firstLine.match(/\t/g) || []).length;
      const semicolons = (firstLine.match(/;/g) || []).length;
      const commas = (firstLine.match(/,/g) || []).length;
      if (tabs > 0) delimiter = '\t';
      else if (semicolons > commas) delimiter = ';';
      else delimiter = ',';
    }

    const rows = [];
    let currentRow = [];
    let currentCell = '';
    let inQuotes = false;
    let i = 0;

    while (i < text.length) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (inQuotes) {
        if (char === '"') {
          if (nextChar === '"') {
            currentCell += '"';
            i += 2;
            continue;
          } else {
            inQuotes = false;
            i++;
            continue;
          }
        } else {
          currentCell += char;
          i++;
          continue;
        }
      } else {
        /* Кавычка открывает экранирование только в начале ячейки, как в
           RFC 4180. В середине это обычный символ: SVG-чертёж в ячейке полон
           кавычек атрибутов, и раньше они съедались, а разметка ломалась. */
        if (char === '"' && currentCell.trim() === '') {
          inQuotes = true;
          i++;
          continue;
        } else if (char === delimiter) {
          currentRow.push(currentCell.trim());
          currentCell = '';
          i++;
          continue;
        } else if (char === '\r') {
          if (nextChar === '\n') i++;
          currentRow.push(currentCell.trim());
          rows.push(currentRow);
          currentRow = [];
          currentCell = '';
          i++;
          continue;
        } else if (char === '\n') {
          currentRow.push(currentCell.trim());
          rows.push(currentRow);
          currentRow = [];
          currentCell = '';
          i++;
          continue;
        } else {
          currentCell += char;
          i++;
          continue;
        }
      }
    }

    if (currentCell.length > 0 || currentRow.length > 0) {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
    }

    return rows.filter(r => r.some(c => c && c.length > 0));
  };

  const CSV_KNOWN_COLUMNS = {
    grade: ['grade', 'класс', 'klase', 'kurs', 'курс', 'grade_id'],
    topic_title: ['topic_title', 'topic', 'тема', 'tēma', 'tema', 'название темы', 'tēmas nosaukums', 'temats'],
    topic_title_lv: ['topic_title_lv', 'тема lv', 'tēma lv', 'tema lv', 'topic lv'],
    subtopic_code: ['subtopic_code', 'code', 'код', 'kods', 'код подтемы', 'номер подтемы', 'apakštēmas kods', 'apakstēmas kods', 'apakštēmas numurs', 'subtopic code'],
    subtopic_title: ['subtopic_title', 'subtopic', 'подтема', 'apakštēma', 'apakstema', 'название подтемы', 'subtopic title'],
    subtopic_title_lv: ['subtopic_title_lv', 'подтема lv', 'apakštēma lv', 'apakstema lv', 'subtopic lv'],
    // Название задачи: без него админка подставляла «Задача №N» (А7).
    title: ['title', 'название', 'название задачи', 'nosaukums', 'uzdevuma nosaukums'],
    title_lv: ['title_lv', 'название lv', 'nosaukums lv', 'title lv'],
    condition_latex: ['condition_latex', 'condition', 'условие', 'uzdevums', 'nosacījums', 'nosacijums', 'текст', 'текст задачи', 'задача', 'question'],
    condition_latex_lv: ['condition_latex_lv', 'условие lv', 'uzdevums lv', 'nosacījums lv', 'condition lv'],
    answer_latex: ['answer_latex', 'answer', 'ответ', 'atbilde'],
    answer_latex_lv: ['answer_latex_lv', 'ответ lv', 'atbilde lv', 'answer lv'],
    // Варианты для проверки (миграция 024), в ячейке — через «||».
    answer_check: ['answer_check', 'варианты для проверки', 'варианты ответа', 'pārbaudes varianti'],
    answer_check_lv: ['answer_check_lv', 'варианты для проверки lv', 'варианты ответа lv', 'pārbaudes varianti lv'],
    solution_latex:['solution_latex', 'solution', 'решение', 'atrisinājums', 'atrisinajums', 'разбор'],
    solution_latex_lv: ['solution_latex_lv', 'решение lv', 'atrisinājums lv', 'solution lv'],
    hint_latex: ['hint_latex', 'hint', 'подсказка', 'padoms', 'ieteikums'],
    hint_latex_lv: ['hint_latex_lv', 'подсказка lv', 'padoms lv', 'hint lv'],
    difficulty: ['difficulty', 'сложность', 'grūtība', 'grutiba', 'уровень'],
    tags: ['tags', 'теги', 'birkas', 'cross_tags', 'метки'],
    /* Чертёж — SVG-разметкой в ячейке; админка сама сохранит его файлом. */
    condition_svg: ['condition_svg', 'svg', 'чертёж', 'чертеж', 'рисунок', 'zīmējums', 'zimejums', 'figure'],
    solution_svg: ['solution_svg', 'чертёж решения', 'чертеж решения', 'рисунок решения', 'zīmējums atrisinājumam', 'solution figure'],
    position: ['position', 'номер', 'позиция', 'nr', 'num'],
    /* Служебные столбцы выгрузок базы. Их узнаём, чтобы они не сработали
       как префикс: «topic_id» начинается с «topic» и без этой строки
       попадал бы в название темы. Значения не читаются. */
    ignore: ['id', 'topic_id', 'subtopic_id', 'task_id', 'created_at', 'updated_at', 'slug']
  };

  /* Скобки и точка в конце заголовка — оформление, а не часть имени:
     «Условие (LV)» и «Nr.» должны узнаваться так же, как «условие lv» и «nr». */
  const normalizeCsvHeader = value => String(value).trim().toLowerCase()
    .replace(/[()[\]]/g, ' ')
    .replace(/[_\s-]+/g, '_')
    .replace(/^_+|[_.:]+$/g, '');

  /* Точное совпадение важнее префиксного. Раньше побеждал первый ключ,
     чей синоним был началом заголовка, и «condition_latex_lv» уходил в
     «condition_latex»: латышский текст затирал русский, а задача без
     перевода при повторной загрузке выгрузки пропадала целиком — русское
     условие оказывалось пустым. Префикс оставлен для заголовков вроде
     «Условие задачи», но только по границе слова и самый длинный. */
  const matchCsvColumnHeader = rawHeader => {
    if (!rawHeader) return null;
    const clean = normalizeCsvHeader(rawHeader);
    if (!clean) return null;
    let best = null;
    let bestLength = 0;
    for (const [key, aliases] of Object.entries(CSV_KNOWN_COLUMNS)) {
      for (const alias of aliases) {
        const a = normalizeCsvHeader(alias);
        if (a === clean) return key;
        if (clean.startsWith(a + '_') && a.length > bestLength) {
          best = key;
          bestLength = a.length;
        }
      }
    }
    return best;
  };

  /* ── Парсер CSV / TSV в структурированные темы, подтемы и задачи ── */
  /* Модель нет-нет да и напишет «\n» двумя символами вместо настоящего
     переноса строки. Разворачиваем — но только там, где следом не буква:
     \neq, \nu, \notin, \nabla — обычные команды LaTeX, и замена всех
     «\n» подряд превратила бы их в «⏎eq», «⏎u», «⏎otin», «⏎abla». */
  const softenLiteralNewlines = value => (typeof value === 'string'
    ? value.replace(/\\n(?![a-zA-Z])/g, '\n')
    : value);

  const parseCsvToTasks = (csvText, delimiter) => {
    if (!csvText || typeof csvText !== 'string') {
      return { uniqueTopics: [], uniqueSubtopics: [], tasks: [] };
    }
    const cleanText = csvText.replace(/^\uFEFF/, '').trim();
    const rows = parseCsvRows(cleanText, delimiter);
    if (!rows.length) return { uniqueTopics: [], uniqueSubtopics: [], tasks: [] };

    const firstRow = rows[0];
    const headerMap = {};
    let matchedCount = 0;

    firstRow.forEach((cell, idx) => {
      const matched = matchCsvColumnHeader(cell);
      /* Первый столбец с этим смыслом остаётся за ним: второй такой же
         не должен молча перехватить место. */
      if (matched && matched !== 'ignore' && headerMap[matched] === undefined) {
        headerMap[matched] = idx;
        matchedCount++;
      }
    });

    const isHeaderRow = matchedCount >= 2;
    const dataRows = isHeaderRow ? rows.slice(1) : rows;

    if (!isHeaderRow) {
      const defaultCols = [
        'grade', 'topic_title', 'subtopic_code', 'subtopic_title',
        'condition_latex', 'answer_latex', 'solution_latex', 'difficulty'
      ];
      defaultCols.forEach((col, idx) => { headerMap[col] = idx; });
    }

    const tasks = [];
    const warnings = [];
    const topicsMap = new Map();
    const subtopicsMap = new Map();

    for (let rIdx = 0; rIdx < dataRows.length; rIdx++) {
      const row = dataRows[rIdx];
      /* Строка шире заголовка — почти всегда запятая внутри формулы без
         кавычек: ответ уезжает в решение, решение — в сложность. Молча
         такое импортировать нельзя. */
      if (isHeaderRow && row.length > firstRow.length) {
        warnings.push(`Строка ${rIdx + 2}: ячеек ${row.length}, а столбцов в заголовке ${firstRow.length} — вероятно, запятая внутри формулы без кавычек. Проверьте, не съехали ли столбцы.`);
      }
      const getVal = colKey => {
        const idx = headerMap[colKey];
        return (idx !== undefined && row[idx] !== undefined) ? String(row[idx]).trim() : '';
      };
      // Условие, подсказка и решение — единственные поля, где перенос строки осмыслен.
      const getText = colKey => softenLiteralNewlines(getVal(colKey));

      const cond = getText('condition_latex');
      if (!cond) {
        /* Непустая строка без условия — почти всегда ячейка с переносом
           строки, не обёрнутая в кавычки: продолжение решения уехало
           отдельной строкой. Раньше её молча пропускали, и решение
           обрезалось по первую строку без единого слова. */
        if (row.some(cell => String(cell ?? '').trim())) {
          warnings.push(`Строка ${rIdx + 2} пропущена: нет условия. Если это продолжение решения, оберните ячейку с переносом строки в двойные кавычки "…" — иначе решение обрежется по первую строку.`);
        }
        continue;
      }

      const gradeVal = parseFormGrade(getVal('grade'));
      /* Без столбца темы тему не придумываем. Раньше подставлялось «Без
         темы», и импорт заводил в базе настоящую тему с таким названием. */
      /* Номер темы — оформление сайта, в базе названия без него. Название,
         скопированное со страницы («8.8. Как определяют…»), иначе не нашло
         бы свою тему, и импорт завёл бы дубль. Просто число в начале
         («10 задач на проценты») номером не считается. */
      const stripTopicNumber = s => s.replace(/^\s*(?:\d+(?:\.\d+)+\.?|\d+\.)\s+/, '');
      const topicTitle = stripTopicNumber(getVal('topic_title'));
      const topicTitleLv = stripTopicNumber(getVal('topic_title_lv')) || null;
      const subCode = getVal('subtopic_code') || '';
      const subTitle = getVal('subtopic_title') || '';
      const subTitleLv = getVal('subtopic_title_lv') || null;
      const ans = getVal('answer_latex') || null;
      const ansLv = getVal('answer_latex_lv') || null;
      const sol = getText('solution_latex') || null;
      const solLv = getText('solution_latex_lv') || null;
      const hint = getText('hint_latex') || null;
      const hintLv = getText('hint_latex_lv') || null;
      const diff = getVal('difficulty') || 'Средний';
      const pos = Number(getVal('position')) || (rIdx + 1);
      const rawTags = getVal('tags');
      const tags = rawTags ? rawTags.split(/[,;]+/).map(t => t.trim()).filter(Boolean) : [];

      if (topicTitle && !topicsMap.has(topicTitle.toLowerCase())) {
        topicsMap.set(topicTitle.toLowerCase(), {
          title: topicTitle,
          title_lv: topicTitleLv,
          grade: gradeVal
        });
      }

      const subKey = `${topicTitle.toLowerCase()}:::${(subCode || subTitle).toLowerCase()}`;
      if ((subCode || subTitle) && !subtopicsMap.has(subKey)) {
        subtopicsMap.set(subKey, {
          topic_title: topicTitle,
          topic_title_lv: topicTitleLv,
          code: subCode || null,
          title: subTitle || subCode,
          title_lv: subTitleLv
        });
      }

      tasks.push({
        title: getVal('title') || null,
        title_lv: getVal('title_lv') || null,
        grade: gradeVal,
        topic_title: topicTitle,
        topic_title_lv: topicTitleLv,
        subtopic_code: subCode || null,
        subtopic_title: subTitle || null,
        subtopic_title_lv: subTitleLv,
        condition_latex: cond,
        condition_latex_lv: getText('condition_latex_lv') || null,
        answer_latex: ans,
        answer_latex_lv: ansLv,
        answer_check: getVal('answer_check') || null,
        answer_check_lv: getVal('answer_check_lv') || null,
        solution_latex: sol,
        solution_latex_lv: solLv,
        hint_latex: hint,
        hint_latex_lv: hintLv,
        difficulty: diff,
        position: pos,
        tags,
        condition_svg: getVal('condition_svg') || null,
        solution_svg: getVal('solution_svg') || null
      });
    }

    return {
      uniqueTopics: Array.from(topicsMap.values()),
      uniqueSubtopics: Array.from(subtopicsMap.values()),
      tasks,
      warnings
    };
  };

  /* ── Промпт для нейросети: таблица задач под конкретную тему ──
     Промпт собирается из базы: точные названия темы (по ним импорт
     находит тему), настоящие номера подтем и закрытый список тегов.
     С общим промптом модель выдумывала номера и теги, и импорт отвечал
     предупреждениями. Столбцы — ровно те, что узнаёт parseCsvToTasks. */
  const TASK_PROMPT_COLUMNS = [
    'grade', 'topic_title', 'topic_title_lv', 'subtopic_code', 'title', 'title_lv',
    'condition_latex', 'condition_latex_lv', 'answer_latex', 'answer_latex_lv',
    'hint_latex', 'hint_latex_lv', 'solution_latex', 'solution_latex_lv',
    'difficulty', 'tags', 'condition_svg'
  ];
  const DEFAULT_TAG_SLUGS = [
    'algebriskie-parveidojumi', 'vienadojumi', 'nevienadibas', 'funkcijas', 'grafiki',
    'koordinatu-metode', 'vektori', 'trigonometrija', 'planimetrija', 'stereometrija',
    'merijumi', 'dalas-procenti', 'dalamiba', 'pakapes-saknes', 'logaritmi',
    'virknes', 'kombinatorika', 'varbutiba', 'statistika', 'matematiska-analize',
    'modelesana', 'teksta-uzdevumi', 'pieradijumi'
  ];

  const buildTaskPrompt = ({ grade = null, gradeLabel = '', topic = null, subtopics = [], subtopic = null, count = 30, tags = [] } = {}) => {
    const n = Math.max(1, Math.min(60, Number(count) || 30));
    const tagSlugs = (tags && tags.length ? tags : DEFAULT_TAG_SLUGS).filter(Boolean);
    const coded = (subtopics || []).filter(s => s && s.code);
    const lines = [];
    const push = (...xs) => lines.push(...xs);

    push(`Составь ${n} задач по математике для MathTasks — двуязычного (русский и латышский) решебника по латвийскому стандарту Skola2030.`, '');

    push('ЧТО СОСТАВИТЬ');
    if (grade) push(`Класс / курс: ${gradeLabel || grade} — в столбце grade везде пиши ${grade}.`);
    else push('Класс / курс: [КЛАСС] — число в столбце grade: 1–9 для классов, 10 — Vispārīgais, 11 — Matemātika I, 12 — Matemātika II.');
    if (topic) {
      push(`Тема: «${topic.title}»${topic.title_lv ? ` / «${topic.title_lv}»` : ''}. Копируй в topic_title${topic.title_lv ? ' и topic_title_lv' : ''} дословно — по названию задача найдёт свою тему.`);
    } else {
      push('Тема: [НАЗВАНИЕ ТЕМЫ] — впиши в topic_title точное название темы, как на сайте, в topic_title_lv — латышское.');
    }
    if (subtopic && subtopic.code) {
      push(`Все задачи — на подтему ${subtopic.code} «${subtopic.title}»${subtopic.title_lv ? ` (${subtopic.title_lv})` : ''}. В subtopic_code везде пиши ${subtopic.code}.`);
    } else if (coded.length) {
      push('Распредели задачи между подтемами темы. В subtopic_code пиши номер из этого списка и никакой другой:');
      for (const s of coded) push(`- ${s.code} — ${s.title}${s.title_lv ? ` / ${s.title_lv}` : ''}`);
    } else if (topic) {
      push('Подтем с номерами у темы нет — столбец subtopic_code оставь пустым.');
    } else {
      push('subtopic_code — полный номер подтемы из справочника Skola2030 (например 8.8.3, для уровней 11.10.2). Не знаешь номер — оставь ячейку пустой, не выдумывай.');
    }
    push('Сложность — от простого к сложному: примерно 40% «Лёгкий», 40% «Средний», 20% «Сложный». Порядок строк станет нумерацией задач в теме.', '');

    push('ФОРМАТ ОТВЕТА');
    push('Ответ — одна таблица внутри одного блока кода ```tsv … ```: в блоке кода табуляции сохраняются при копировании, а в обычном тексте чат превращает их в пробелы или в картинку-таблицу. Столбцы разделены ТАБУЛЯЦИЕЙ, не запятой — запятая стоит в десятичных дробях и формулах. Первая строка — ровно эти заголовки:');
    push(TASK_PROMPT_COLUMNS.join('\t'));
    push('Одна строка — одна задача. Табуляции внутри ячейки нет. Если в ячейке нужен перенос строки (шаги решения), оберни всю ячейку в двойные кавычки "…", а кавычку внутри удвой: "".');
    /* Готовая строка-образец рядом с правилами: на ней видно и кавычки
       вокруг ячейки с переносом, и десятичную запятую, и единицы в
       \text{}, и однострочный SVG. Словесных правил моделям не хватало. */
    push('', 'ОБРАЗЕЦ ОДНОЙ ЗАПОЛНЕННОЙ СТРОКИ (после строки заголовков; решение в нём занимает две строки — так и должно быть, ячейка с переносом обёрнута в кавычки):');
    push("8\tТеорема Пифагора\tPitagora teorēma\t8.8.3\tГипотенуза по двум катетам\tHipotenūza pēc divām katetēm\tКатеты прямоугольного треугольника $ABC$ равны $6\\text{ см}$ и $8\\text{ см}$. Найдите гипотенузу.\tTaisnleņķa trijstūra $ABC$ katetes ir $6\\text{ cm}$ un $8\\text{ cm}$. Aprēķiniet hipotenūzu.\t$c = 10\\text{ см}$\t$c = 10\\text{ cm}$\tКвадрат гипотенузы равен сумме квадратов катетов.\tHipotenūzas kvadrāts ir vienāds ar katešu kvadrātu summu.\t\"1. По теореме Пифагора \"\"c^2=a^2+b^2\"\": $c^2=6^2+8^2$.\n2. $c^2=100$, значит $c=10\\text{ см}$.\"\t\"1. Pēc Pitagora teorēmas \"\"c^2=a^2+b^2\"\": $c^2=6^2+8^2$.\n2. $c^2=100$, tātad $c=10\\text{ cm}$.\"\tЛёгкий\tplanimetrija; merijumi\t<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'><g stroke='#000' stroke-width='2' fill='none'><polygon points='80,240 320,240 80,60'/><polyline points='80,218 102,218 102,240'/></g><text x='66' y='54' fill='#000' font-family='system-ui, sans-serif' font-size='15'>B</text><text x='62' y='258' fill='#000' font-family='system-ui, sans-serif' font-size='15'>A</text><text x='330' y='258' fill='#000' font-family='system-ui, sans-serif' font-size='15'>C</text></svg>", '');
    push('Вне блока кода — ничего: ни вступления, ни заключения. Если задачи не помещаются в один ответ, остановись на конце целой строки, закрой блок кода и напиши под ним: ПРОДОЛЖЕНИЕ СЛЕДУЕТ. Когда я напишу «дальше», продолжи со следующей задачи новым блоком кода и снова начни его со строки заголовков.', '');

    push('СТОЛБЦЫ');
    push('- title / title_lv — короткое название задачи, до 60 знаков, без номера и без слова «Задача»: по сути, что в ней ищут или считают («Гипотенуза по двум катетам»). Латышское совпадает по смыслу. Без названия строка не импортируется.');
    push('- condition_latex / condition_latex_lv — условие на русском и то же условие на латышском.');
    push('- answer_latex / answer_latex_lv — короткий ответ без разбора. Если в ответе нет слов, обе ячейки одинаковые: $x = 4$.');
    push('  Называй величину, которую спрашивают: не «$7$», а «$AB = 7\\text{ см}$», не «$0{,}6$», а «$\\sin\\alpha = 0{,}6$». По этому имени сайт подписывает поле ввода, и ученику остаётся вписать значение.');
    push('  Несколько величин — через запятую, каждая со своим именем: «$AD = 4\\sqrt{3}\\text{ см}$, $BC = 6\\sqrt{3}\\text{ см}$». Сайт даст по полю на величину.');
    push('  Несколько значений одной величины — через «;» по возрастанию: «$x_1 = -2;\\; x_2 = 5$», «$-9; -2; 0; 4; 7$».');
    push('  Точка — «$(3; 8)$» или «$B(3; 4)$», промежуток — «$x \\in (-3; 5]$»: сайт разложит их на поля по координатам и границам.');
    push('  Слов в ответе быть не должно, кроме единицы измерения в \\text{}. Если ответ словесный по сути («Да», «Доказано»), так и напиши, но тогда задача уйдёт на самопроверку.');
    push('- hint_latex / hint_latex_lv — подсказка: какой приём или теорему применить. Ответа и промежуточных чисел в ней нет.');
    push('- solution_latex / solution_latex_lv — решение по шагам «1. …», «2. …», каждый шаг с новой строки, в конце — ответ. Не пиши «очевидно» — называй теорему или свойство.');
    push('- difficulty — ровно одно слово: Лёгкий, Средний или Сложный.');
    push(`- tags — от 1 до 3 слагов через точку с запятой, только из этого списка: ${tagSlugs.join(', ')}. Тег ставится по приёму решения, а не только по разделу.`);
    push('- condition_svg — чертёж по правилам ниже или пустая ячейка.', '');

    push('ЯЗЫКИ И ФОРМУЛЫ');
    push('- Латышский — не машинный перевод, а формулировка на терминологии Skola2030. Английского нет нигде.');
    push('- Формулы — в $…$ внутри строки или $$…$$ отдельной строкой; обычный текст — вне долларов.');
    push('- Десятичная запятая: 0{,}5. Единицы — в \\text{}: в русской версии $12\\text{ см}$, в латышской $12\\text{ cm}$ (см→cm, км→km, м→m, кг→kg, ч→h, мин→min, НОД→LKD, НОК→MKD).');
    push('- Числа, формулы и знаки $ в обеих версиях совпадают до символа — расходится только текст.');
    push('- Сюжеты латвийские и современные: евро и центы, километры, латышские имена.');
    push('- Проверь арифметику до выдачи: ответ получается из условия, решение ровно одно. Не сошлось — переделай задачу, а не подгоняй ответ.', '');

    push('ЧЕРТЁЖ (condition_svg)');
    push('Обязателен в каждой задаче, где есть фигура, тело, график, точки на координатной плоскости, числовая прямая или диаграмма. В остальных задачах ячейка пустая.');
    push("- SVG одной строкой, атрибуты в одинарных кавычках: <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'>…</svg>, без width и height.");
    push("- Только line, polyline, polygon, path, circle, ellipse, text, g. Линии stroke='#000' stroke-width='2' fill='none'. Текст: <text> с fill='#000' font-family='system-ui, sans-serif' font-size='15'.");
    push("- НА ГЕОМЕТРИЧЕСКИХ ЧЕРТЕЖАХ подписаны ТОЛЬКО вершины: заглавными латинскими буквами (A, B, C, D...), снаружи фигуры рядом с точкой, не ближе 20 к краю. Никаких длин, единиц измерения (см, м), углов, «?», «h» на геометрическом чертеже быть НЕ должно — все числовые данные строго в тексте условия. Если вершины в условии не названы, чертёж идёт без подписей.");
    push("- ДЛЯ ГРАФИКОВ И ДИАГРАММ числа ОБЯЗАТЕЛЬНЫ: на осях координат обязательно подписывай ключевые деления и числа (1, 2, -1, ..., начало отсчёта 0 или O, стрелки и подписи осей x, y), над столбцами диаграмм — их числовые значения (высоты столбцов), на числовой прямой — значения ключевых точек. Без чисел графики и диаграммы бесполезны.");
    push("- Схема, а не масштаб: прямой угол — маленький квадрат в вершине; высоты, медианы и диагонали — пунктиром stroke-dasharray='5 4'. Ответ на чертеже не показывай.");
    return lines.join('\n');
  };

  /* ── Чтение таблиц целиком ──
     Supabase отдаёт не больше 1000 строк за запрос и режет молча: ни
     ошибки, ни признака обрезки в ответе. Всё, что читает таблицу целиком,
     читает её страницами. makeQuery строит запрос заново на каждую
     страницу и обязан задавать однозначный порядок (хотя бы order('id')):
     без него страницы на стыках теряют и повторяют строки. */
  const FETCH_PAGE_SIZE = 1000;
  const fetchAllRows = async (makeQuery, pageSize = FETCH_PAGE_SIZE) => {
    const rows = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await makeQuery().range(from, from + pageSize - 1);
      if (error) return { data: null, error };
      const chunk = data || [];
      rows.push(...chunk);
      if (chunk.length < pageSize) return { data: rows, error: null };
    }
  };

  /* Выборка по списку id: тысяча id в .in() — это адрес длиннее, чем
     пропустит сервер, и та же тысяча строк на ответ. Режем на пачки. */
  const fetchByIdChunks = async (ids, makeQuery, chunkSize = 200) => {
    const rows = [];
    for (let i = 0; i < ids.length; i += chunkSize) {
      const { data, error } = await makeQuery(ids.slice(i, i + chunkSize));
      if (error) return { data: null, error };
      rows.push(...(data || []));
    }
    return { data: rows, error: null };
  };

  /* Ответ catalog_index() (миграция 034): [{ t: тема, s: подтема, ids: [...] }].
     Разворачиваем в те же строки { id, topic_id, subtopic_id }, что давала
     постраничная выборка, и в том же порядке по id — от него зависит задача
     дня. Что-то не так в ответе — null, и каталог идёт старым путём. */
  const expandTaskIndex = groups => {
    if (!Array.isArray(groups)) return null;
    const rows = [];
    for (const group of groups) {
      if (!group || typeof group !== 'object' || !Array.isArray(group.ids)) return null;
      const topicId = group.t ?? null;
      const subtopicId = group.s ?? null;
      for (const id of group.ids) {
        if (!Number.isFinite(id)) return null;
        rows.push({ id, topic_id: topicId, subtopic_id: subtopicId });
      }
    }
    return rows.sort((a, b) => a.id - b.id);
  };

  /* ── Чертёж SVG из импорта или от нейросети ──
     Чужая разметка. На сайте она идёт через img, где скрипты не
     выполняются, но в хранилище лежит публичным файлом, а по прямой ссылке
     SVG открывается как живой документ. Поэтому всё исполняемое вырезаем
     до загрузки. Размеры не трогаем: без width и height чертёж тянется по
     ширине карточки. */
  const MAX_SVG_CHARS = 200000;
  const sanitizeSvg = raw => {
    let s = String(raw || '').trim()
      .replace(/^<\?xml[^>]*\?>\s*/i, '')
      .replace(/<!DOCTYPE[^>]*>\s*/i, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .trim();
    if (!s) return { error: 'пустой чертёж' };
    if (!/^<svg[\s>]/i.test(s) || !/<\/svg>$/i.test(s)) {
      return { error: 'разметка должна начинаться с <svg и заканчиваться </svg>' };
    }
    if (s.length > MAX_SVG_CHARS) {
      return { error: `чертёж ${Math.round(s.length / 1024)} КБ — больше допустимых ${MAX_SVG_CHARS / 1000} КБ` };
    }
    s = s
      .replace(/<(script|foreignObject|iframe|object|embed|audio|video)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<\/?(script|foreignObject|iframe|object|embed|audio|video)\b[^>]*>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s(?:xlink:)?href\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
    /* Без xmlns браузер не покажет SVG в теге img вовсе. */
    if (!/^<svg\b[^>]*\sxmlns\s*=/i.test(s)) s = s.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    return { svg: s };
  };

  /* ── Универсальный парсер импорта (автоопределение JSON / CSV / TSV) ── */
  /* Ответ нейросети почти всегда приходит блоком кода ```…``` с текстом
     вокруг, иногда — markdown-таблицей, а длинный — несколькими блоками,
     каждый со своей строкой заголовков. Разбор принимал строку ``` за
     заголовок таблицы и возвращал ноль задач. Здесь достаём содержимое
     блоков, markdown-таблицу переводим в табуляцию, повторы заголовков и
     строку «ПРОДОЛЖЕНИЕ СЛЕДУЕТ» убираем. */
  const unwrapModelAnswer = rawText => {
    let text = String(rawText || '').replace(/^﻿/, '');
    const blocks = [...text.matchAll(/```[\w-]*[ \t]*\r?\n([\s\S]*?)```/g)].map(m => m[1].replace(/\r?\n$/, ''));
    if (blocks.length) text = blocks.join('\n');
    let lines = text.trim().split(/\r?\n/);
    const pipeRow = line => /^\s*\|.*\|\s*$/.test(line);
    const pipeRule = line => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);
    if (lines.length >= 2 && pipeRow(lines[0]) && pipeRule(lines[1])) {
      lines = lines.filter(line => pipeRow(line) && !pipeRule(line))
        .map(line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim()).join('\t'));
    }
    lines = lines.filter(line => !/^\s*ПРОДОЛЖЕНИЕ СЛЕДУЕТ\.?\s*$/i.test(line));
    const header = (lines[0] || '').trim();
    if (/condition_latex|условие/i.test(header)) {
      lines = [lines[0], ...lines.slice(1).filter(line => line.trim() !== header)];
    }
    return lines.join('\n');
  };

  const parseTasksImport = rawText => {
    if (!rawText || typeof rawText !== 'string') {
      return { uniqueTopics: [], uniqueSubtopics: [], tasks: [], format: 'empty' };
    }
    const trimmed = unwrapModelAnswer(rawText).trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      // Похоже на JSON — ошибку называем, а не превращаем текст в мусорную таблицу.
      try {
        return { ...parseMultiTopicJson(trimmed), format: 'json' };
      } catch (e) {
        throw new Error(`JSON не разобрался: ${e.message}`);
      }
    }
    /* Таблицу принимаем только с табуляцией. CSV убран намеренно: и «;»,
       и «,» постоянно встречаются внутри самих задач — в координатах
       $(x; y)$, в перечислении корней $x_1=2, x_2=3$ и в списке тегов, — и
       строка тихо разъезжалась на лишние ячейки: ответ уезжал в решение,
       второй тег — в чертёж. У табуляции такого спора с содержимым нет. */
    const firstLine = trimmed.split(/\r?\n/).find(line => line.trim()) || '';
    if (!firstLine.includes('\t')) {
      throw new Error('Таблица принимается только с табуляцией (TSV). Похоже, столбцы разделены запятой или точкой с запятой — пересохраните файл как «Текст с разделителями-табуляциями» или скопируйте ячейки прямо из Excel / Google Таблиц.');
    }
    return { ...parseCsvToTasks(trimmed, '\t'), format: 'tsv' };
  };

  /* ── Экспорт задач в Excel / Google Таблицы (CSV с UTF-8 BOM) ── */
  const exportTasksToCsv = (taskList = [], topicsList = [], subtopicsList = []) => {
    const headers = [
      'grade',
      'topic_title',
      'topic_title_lv',
      'subtopic_code',
      'subtopic_title',
      'subtopic_title_lv',
      'condition_latex',
      'condition_latex_lv',
      'answer_latex',
      'answer_latex_lv',
      'solution_latex',
      'solution_latex_lv',
      'hint_latex',
      'hint_latex_lv',
      'difficulty',
      'tags'
    ];

    const escapeCsv = val => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r') || str.includes(';')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    /* Точка с запятой, а не запятая: латышский и русский Excel ждут её как
       разделитель списка и открывают выгрузку через запятую одним столбцом.
       Google Таблицы и наш разбор разделитель определяют сами. */
    const SEP = ';';
    const lines = [headers.join(SEP)];

    for (const task of taskList) {
      const topic = topicsList.find(t => t.id === task.topic_id);
      const sub = subtopicsList.find(s => s.id === task.subtopic_id);
      const tags = (task.task_tags || []).map(tt => tt.tags?.slug || tt.slug).filter(Boolean);

      const row = [
        escapeCsv(task.grade ?? topic?.grade ?? ''),
        escapeCsv(topic?.title || task.topic_title || ''),
        escapeCsv(topic?.title_lv || task.topic_title_lv || ''),
        escapeCsv(sub?.code || task.subtopic_code || ''),
        escapeCsv(sub?.title || task.subtopic_title || ''),
        escapeCsv(sub?.title_lv || task.subtopic_title_lv || ''),
        escapeCsv(task.condition_latex || ''),
        escapeCsv(task.condition_latex_lv || ''),
        escapeCsv(task.answer_latex || ''),
        escapeCsv(task.answer_latex_lv || ''),
        escapeCsv(task.solution_latex || ''),
        escapeCsv(task.solution_latex_lv || ''),
        escapeCsv(task.hint_latex || ''),
        escapeCsv(task.hint_latex_lv || ''),
        escapeCsv(task.difficulty || 'Средний'),
        escapeCsv(tags.join('; '))
      ];
      lines.push(row.join(SEP));
    }

    return '\uFEFF' + lines.join('\r\n');
  };


  /* Закрытый словарь кросс-тегов стандарта Skola2030 (23 тега) */
  const CROSS_TAGS = [
    { slug: 'algebriskie-parveidojumi', title: 'Алгебраические преобразования', title_lv: 'Algebriskie pārveidojumi', description: 'Тождественные преобразования выражений, формулы сокращённого умножения', description_lv: 'Izteiksmju identiski pārveidojumi, saīsinātās reizināšanas formulas' },
    { slug: 'vienadojumi', title: 'Уравнения', title_lv: 'Vienādojumi', description: 'Уравнения всех типов и их системы', description_lv: 'Visu veidu vienādojumi un to sistēmas' },
    { slug: 'nevienadibas', title: 'Неравенства', title_lv: 'Nevienādības', description: 'Неравенства всех типов и их системы', description_lv: 'Visu veidu nevienādības un to sistēmas' },
    { slug: 'funkcijas', title: 'Функции', title_lv: 'Funkcijas', description: 'Функции, их свойства, область определения и значений', description_lv: 'Funkcijas, to īpašības, definīcijas un vērtību kopa' },
    { slug: 'grafiki', title: 'Графики', title_lv: 'Grafiki', description: 'Построение и чтение графиков функций', description_lv: 'Funkciju grafiku veidošana un lasīšana' },
    { slug: 'koordinatu-metode', title: 'Координатный метод', title_lv: 'Koordinātu metode', description: 'Координатная прямая, плоскость, векторы в координатах', description_lv: 'Koordinātu taisne un plakne, vektori koordinātās' },
    { slug: 'vektori', title: 'Векторы', title_lv: 'Vektori', description: 'Действия с векторами, скалярное произведение', description_lv: 'Darbības ar vektoriem, skalārais reizinājums' },
    { slug: 'trigonometrija', title: 'Тригонометрия', title_lv: 'Trigonometrija', description: 'Тригонометрические функции, тождества, уравнения и треугольники', description_lv: 'Trigonometriskās funkcijas, identitātes, vienādojumi un trijstūri' },
    { slug: 'planimetrija', title: 'Планиметрия', title_lv: 'Planimetrija', description: 'Фигуры на плоскости, углы, подобие, теорема Пифагора', description_lv: 'Figūras plaknē, leņķi, līdzība, Pitagora teorēma' },
    { slug: 'stereometrija', title: 'Стереометрия', title_lv: 'Stereometrija', description: 'Пространственные тела, сечения, призмы, пирамиды, тела вращения', description_lv: 'Telpiski ķermeņi, šķēlumi, prizmas, piramīdas, rotācijas ķermeņi' },
    { slug: 'merijumi', title: 'Измерения', title_lv: 'Mērījumi', description: 'Длины, периметры, площади, объёмы и единицы измерения', description_lv: 'Garumi, perimetri, laukumi, tilpumi un mērvienības' },
    { slug: 'dalas-procenti', title: 'Дроби и проценты', title_lv: 'Daļas un procenti', description: 'Обыкновенные и десятичные дроби, проценты, пропорции', description_lv: 'Parastās un decimāldaļas, procenti, proporcijas' },
    { slug: 'dalamiba', title: 'Делимость', title_lv: 'Dalāmība', description: 'Простые числа, признаки делимости, НОД (LKD) и НОК (MKD)', description_lv: 'Pirmskaitļi, dalāmības pazīmes, LKD un MKD' },
    { slug: 'pakapes-saknes', title: 'Степени и корни', title_lv: 'Pakāpes un saknes', description: 'Действия со степенями, свойства арифметических корней', description_lv: 'Darbības ar pakāpēm, aritmētisko sakņu īpašības' },
    { slug: 'logaritmi', title: 'Логарифмы', title_lv: 'Logaritmi', description: 'Свойства логарифмов, логарифмические уравнения и неравенства', description_lv: 'Logaritmu īpašības, logaritmiskie vienādojumi un nevienādības' },
    { slug: 'virknes', title: 'Последовательности', title_lv: 'Virknes', description: 'Числовые последовательности, арифметическая и геометрическая прогрессии', description_lv: 'Skaitļu virknes, aritmētiskā un ģeometriskā progresija' },
    { slug: 'kombinatorika', title: 'Комбинаторика', title_lv: 'Kombinatorika', description: 'Правила суммы и произведения, перестановки, размещения, сочетания', description_lv: 'Summas un reizinājuma likumi, permutācijas, variācijas, kombinācijas' },
    { slug: 'varbutiba', title: 'Вероятность', title_lv: 'Varbūtība', description: 'Классическая и геометрическая вероятность, независимые события', description_lv: 'Klasiskā un ģeometriskā varbūtība, neatkarīgi notikumi' },
    { slug: 'statistika', title: 'Статистика', title_lv: 'Statistika', description: 'Среднее, медиана, мода, размах, диаграммы и анализ данных', description_lv: 'Vidējais, mediāna, moda, amplitūda, diagrammas un datu analīze' },
    { slug: 'matematiska-analize', title: 'Математический анализ', title_lv: 'Matemātiskā analīze', description: 'Пределы, производная, исследование функций, интеграл и площади', description_lv: 'Robežas, atvasinājums, funkciju pētīšana, integrālis un laukumi' },
    { slug: 'modelesana', title: 'Моделирование', title_lv: 'Modelēšana', description: 'Математическое моделирование реальных процессов', description_lv: 'Reālu procesu matemātiskā modelēšana' },
    { slug: 'teksta-uzdevumi', title: 'Текстовые задачи', title_lv: 'Teksta uzdevumi', description: 'Сюжетные задачи на движение, работу, смеси, покупки', description_lv: 'Sižeta uzdevumi par kustību, darbu, maisījumiem, pirkumiem' },
    { slug: 'pieradijumi', title: 'Доказательства', title_lv: 'Pierādījumi', description: 'Геометрические и алгебраические доказательства, метод индукции', description_lv: 'Ģeometriski un algebriski pierādījumi, indukcijas metode' }
  ];

  const getCrossTag = slug => CROSS_TAGS.find(t => t.slug === slug) || null;

  const suggestTagsForTopic = text => {
    if (!text || typeof text !== 'string') return [];
    const t = text.toLowerCase();
    const matches = [];
    const check = (slug, words) => {
      if (words.some(w => t.includes(w))) matches.push(slug);
    };

    check('trigonometrija', ['тригонометр', 'trigonometr', 'sin', 'cos', 'tg', 'ctg']);
    check('matematiska-analize', ['производн', 'интеграл', 'дифференциал', 'предел', 'atvasinājum', 'integrāl', 'robež']);
    check('logaritmi', ['логарифм', 'logaritm', 'ln', 'lg']);
    check('pakapes-saknes', ['степен', 'корен', 'корн', 'pakāp', 'sakn', 'квадратн']);
    check('nevienadibas', ['неравенств', 'nevienādīb']);
    check('vienadojumi', ['уравнен', 'vienādojum', 'систем', 'sistēm']);
    check('grafiki', ['график', 'grafik']);
    check('funkcijas', ['функци', 'funkcij']);
    check('koordinatu-metode', ['координат', 'koordināt']);
    check('vektori', ['вектор', 'vektor']);
    check('stereometrija', ['стереометр', 'пространствен', 'призм', 'пирамид', 'конус', 'цилиндр', 'шар', 'сфер', 'stereometr', 'telpisk']);
    check('planimetrija', ['планиметр', 'треугольник', 'четырехугольник', 'многоугольник', 'окружност', 'круг', 'пифагор', 'planimetr', 'trīsstūr', 'četrstūr', 'riņķ', 'daudzstūr']);
    check('merijumi', ['площад', 'объем', 'объём', 'периметр', 'длин', 'измерен', 'laukum', 'tilpum', 'perimetr', 'garum', 'mērījum']);
    check('dalas-procenti', ['дроб', 'процент', 'пропорци', 'отношен', 'daļ', 'procent', 'proporcij']);
    check('dalamiba', ['делимост', 'простые числа', 'нок', 'нод', 'dalāmīb', 'pirmskaitļ', 'lkd', 'mkd']);
    check('virknes', ['прогресси', 'последовательност', 'virkn', 'progresij']);
    check('kombinatorika', ['комбинаторик', 'сочетан', 'размещен', 'перестановк', 'kombinatorik']);
    check('varbutiba', ['вероятност', 'varbūtīb']);
    check('statistika', ['статистик', 'медиан', 'среднее', 'диаграмм', 'statistik']);
    check('algebriskie-parveidojumi', ['тождеств', 'преобразован', 'выражен', 'сокращен', 'daudznar', 'izteiksm', 'pārveidojum']);
    check('modelesana', ['моделирован', 'modelēšan']);
    check('teksta-uzdevumi', ['текстов', 'движен', 'скорост', 'купл', 'стоимост', 'teksta', 'kustīb', 'ātrum']);
    check('pieradijumi', ['доказательств', 'индукци', 'pierādījum', 'indukcij']);

    return [...new Set(matches)].slice(0, 3);
  };

  /* Определение образовательной ступени (Pamatskola 1–9 vs Vidusskola 10–12 / Līmeņi) */
  const isGradePamatskola = grade => {
    if (grade == null) return false;
    const num = Number(grade);
    return Number.isInteger(num) && num >= 1 && num <= 9;
  };

  const isGradeVidusskola = grade => {
    if (grade == null) return false;
    const s = String(grade).toLowerCase();
    if (s === 'visparigais' || s === 'matematika-1' || s === 'matematika-2') return true;
    const num = Number(grade);
    return Number.isInteger(num) && num >= 10 && num <= 12;
  };

  const getTopicStage = topic => {
    if (!topic) return 'pamatskola';
    const slug = String(topic.slug || '');
    if (slug.startsWith('visp-') || slug.startsWith('opt-') || slug.startsWith('augst-')) return 'vidusskola';
    if (isGradeVidusskola(topic.grade)) return 'vidusskola';
    return 'pamatskola';
  };

  const normalizeTextKey = str => {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9а-яё]/gi, '');
  };

  const resolveSubject = (slugOrTitle, subjectsList) => {
    if (!slugOrTitle || !Array.isArray(subjectsList) || !subjectsList.length) return null;
    const raw = String(slugOrTitle).trim().toLowerCase();
    const clean = normalizeTextKey(raw);
    if (!clean) return null;

    // 0. Снятый раздел «Kombinatorika un varbūtības» (пустой): его темы живут в statistika,
    //    даже пока сам раздел ещё не удалён из базы.
    if (clean === 'kombinatorikaunvarbutibas' || clean === 'комбинаторикаивероятности') {
      const target = subjectsList.find(s => s.slug === 'statistika');
      if (target) return target;
    }

    // 1. Прямое совпадение по slug
    const directSlug = subjectsList.find(s => s.slug?.toLowerCase() === raw);
    if (directSlug) return directSlug;

    // 2. Прямое совпадение по названию RU или LV
    const directTitle = subjectsList.find(s =>
      s.title?.toLowerCase() === raw ||
      s.title_lv?.toLowerCase() === raw
    );
    if (directTitle) return directTitle;

    // 3. Совпадение по нормализованному ключу (без пробелов, подчёркиваний, дефисов и диакритики)
    const normalizedMatch = subjectsList.find(s =>
      normalizeTextKey(s.slug) === clean ||
      normalizeTextKey(s.title) === clean ||
      normalizeTextKey(s.title_lv) === clean
    );
    if (normalizedMatch) return normalizedMatch;

    // 4. Поиск по алиасам / корням слов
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
  };

  const extractCleanJson = raw => {
    if (!raw) return '';
    let str = String(raw).trim();

    // 1. Извлекаем содержимое из markdown блоков ```json ... ``` или ``` ... ```
    const fenceMatch = str.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch && fenceMatch[1]) {
      str = fenceMatch[1].trim();
    }

    // 2. Находим границы внешнего JSON-объекта {...} или массива [...]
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
  };

  const safeParseJson = raw => {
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
  };

  /* ── Подпись поля ответа по условию (А5) ────────────────────────────
     Ученик вписывает только значение, а что именно — говорит подпись над
     полем: «Периметр = [ ] см». Правило ищет в условии, какую величину
     спрашивают, и переписывает ответ как «$\text{Периметр} = 48\text{ см}$».
     Общее для кнопки «Предложить подпись» в редакторе и для
     scripts/suggest-answer-labels.mjs. */
  /* Величины, которые спрашивают в условии. Слева — как пишут в задаче
     (винительный падеж и прочие формы), справа — как подписать поле. */
  const LABEL_NOUNS = [
    [/(?<!\p{L})(?:периметр\p{L}*)(?!\p{L})/iu, 'Периметр'],
    [/(?<!\p{L})(?:площад[ьи]\p{L}*)(?!\p{L})/iu, 'Площадь'],
    [/(?<!\p{L})(?:объ[её]м\p{L}*)(?!\p{L})/iu, 'Объём'],
    [/(?<!\p{L})(?:длин[ауы])(?!\p{L})/iu, 'Длина'],
    [/(?<!\p{L})(?:ширин[ауы])(?!\p{L})/iu, 'Ширина'],
    [/(?<!\p{L})(?:высот[ауы])(?!\p{L})/iu, 'Высота'],
    [/(?<!\p{L})(?:радиус\p{L}*)(?!\p{L})/iu, 'Радиус'],
    [/(?<!\p{L})(?:диаметр\p{L}*)(?!\p{L})/iu, 'Диаметр'],
    [/(?<!\p{L})(?:масс[ауы])(?!\p{L})/iu, 'Масса'],
    [/(?<!\p{L})(?:скорост[ьи])(?!\p{L})/iu, 'Скорость'],
    [/(?<!\p{L})(?:врем[яени]|времени)(?!\p{L})/iu, 'Время'],
    [/(?<!\p{L})(?:расстояни[еяю])(?!\p{L})/iu, 'Расстояние'],
    [/(?<!\p{L})(?:масштаб\p{L}*)(?!\p{L})/iu, 'Масштаб'],
    [/(?<!\p{L})(?:стоимост[ьи])(?!\p{L})/iu, 'Стоимость'],
    [/(?<!\p{L})(?:цен[ауы])(?!\p{L})/iu, 'Цена'],
    /* Тригонометрия идёт раньше «угла»: в «найдите косинус угла» спрашивают
       косинус, а не угол, и подпись «Угол» к дроби была бы враньём. */
    [/(?<!\p{L})косинус\p{L}*(?!\p{L})/iu, 'Косинус'],
    [/(?<!\p{L})синус\p{L}*(?!\p{L})/iu, 'Синус'],
    [/(?<!\p{L})тангенс\p{L}*(?!\p{L})/iu, 'Тангенс'],
    [/(?<!\p{L})котангенс\p{L}*(?!\p{L})/iu, 'Котангенс'],
    [/(?<!\p{L})(?:градусн\p{L}+ мер\p{L}*|угол|угла)(?!\p{L})/iu, 'Угол'],
    [/(?<!\p{L})(?:сумм[ауы])(?!\p{L})/iu, 'Сумма'],
    [/(?<!\p{L})(?:произведени[еяю])(?!\p{L})/iu, 'Произведение'],
    [/(?<!\p{L})(?:разност[ьи])(?!\p{L})/iu, 'Разность'],
    [/(?<!\p{L})(?:частное)(?!\p{L})/iu, 'Частное'],
    [/(?<!\p{L})(?:вероятност[ьи])(?!\p{L})/iu, 'Вероятность'],
    [/(?<!\p{L})(?:медиан[ауы])(?!\p{L})/iu, 'Медиана'],
    [/(?<!\p{L})(?:размах\p{L}*)(?!\p{L})/iu, 'Размах'],
    [/(?<!\p{L})(?:количеств[оа])(?!\p{L})/iu, 'Количество'],
    [/(?<!\p{L})(?:средне[ег]\p{L}* арифметическо\p{L}*)(?!\p{L})/iu, 'Среднее арифметическое']
  ];

  /* «Какова масса…», «Сколько евро…» — тот же вопрос, что и «Найдите…».
     Без них русская сторона оставалась без подписи там, где латышская её
     получала, и ученик видел разные поля в двух языках. */
  const LABEL_ASK = /(найдите|найти|вычислите|определите|чему равн\w*|посчитайте|укажите|какова|каков|каково|сколько)([^.?!]{0,90})/i;

  // «Сколько часов», «сколько евро» — величина названа самой единицей.
  /* Конец слова — (?!\p{L}), а не \b: в JavaScript \b видит только
     латиницу, и «сколько часов» раньше не узнавалось вовсе. */
  const LABEL_ASK_UNITS = [
    [/^\s*(?:часов|часа|час)(?!\p{L})/iu, 'Время'],
    [/^\s*(?:минут|мин)(?!\p{L})/iu, 'Время'],
    [/^\s*(?:евро|центов)(?!\p{L})/iu, 'Стоимость'],
    [/^\s*(?:километров|км|метров|сантиметров)(?!\p{L})/iu, 'Расстояние'],
    [/^\s*(?:литров|л)(?!\p{L})/iu, 'Объём'],
    [/^\s*(?:граммов|грамм|килограммов|кг)(?!\p{L})/iu, 'Масса'],
    [/^\s*(?:градусов)(?!\p{L})/iu, 'Угол'],
    [/^\s*(?:процентов)(?!\p{L})/iu, 'Доля']
  ];

  /* Латышская сторона: без неё ученик, читающий сайт по-латышски, видит
     поле без подписи там, где русский видит «Периметр =». */
  const LABEL_NOUNS_LV = [
    [/(?<!\p{L})perimetr\p{L}*(?!\p{L})/iu, 'Perimetrs'],
    [/(?<!\p{L})laukum\p{L}*(?!\p{L})/iu, 'Laukums'],
    [/(?<!\p{L})tilpum\p{L}*(?!\p{L})/iu, 'Tilpums'],
    [/(?<!\p{L})garum\p{L}*(?!\p{L})/iu, 'Garums'],
    [/(?<!\p{L})platum\p{L}*(?!\p{L})/iu, 'Platums'],
    [/(?<!\p{L})augstum\p{L}*(?!\p{L})/iu, 'Augstums'],
    [/(?<!\p{L})rādius\p{L}*(?!\p{L})/iu, 'Rādiuss'],
    [/(?<!\p{L})diametr\p{L}*(?!\p{L})/iu, 'Diametrs'],
    [/(?<!\p{L})mas[au](?!\p{L})/iu, 'Masa'],
    [/(?<!\p{L})ātrum\p{L}*(?!\p{L})/iu, 'Ātrums'],
    [/(?<!\p{L})laik\p{L}*(?!\p{L})/iu, 'Laiks'],
    [/(?<!\p{L})attālum\p{L}*(?!\p{L})/iu, 'Attālums'],
    [/(?<!\p{L})mērogs?(?!\p{L})/iu, 'Mērogs'],
    [/(?<!\p{L})cen[au](?!\p{L})/iu, 'Cena'],
    [/(?<!\p{L})leņķ\p{L}*(?!\p{L})/iu, 'Leņķis'],
    [/(?<!\p{L})summ[au](?!\p{L})/iu, 'Summa'],
    [/(?<!\p{L})reizinājum\p{L}*(?!\p{L})/iu, 'Reizinājums'],
    [/(?<!\p{L})starpīb[au](?!\p{L})/iu, 'Starpība'],
    [/(?<!\p{L})varbūtīb[au](?!\p{L})/iu, 'Varbūtība'],
    [/(?<!\p{L})skaits?(?!\p{L})/iu, 'Skaits']
  ];

  const LABEL_ASK_LV = /(?:aprēķin\p{L}*|atrod\p{L}*|nosaki\p{L}*|noteic\p{L}*|cik)([^.?!]{0,90})/iu;

  // Имя величины по-латышски — то же, что по-русски, только словом Skola2030.
  const LABEL_LV = {
    'Периметр': 'Perimetrs', 'Площадь': 'Laukums', 'Объём': 'Tilpums',
    'Длина': 'Garums', 'Ширина': 'Platums', 'Высота': 'Augstums',
    'Радиус': 'Rādiuss', 'Диаметр': 'Diametrs', 'Масса': 'Masa',
    'Скорость': 'Ātrums', 'Время': 'Laiks', 'Расстояние': 'Attālums',
    'Масштаб': 'Mērogs', 'Стоимость': 'Izmaksas', 'Цена': 'Cena',
    'Косинус': 'Kosinuss', 'Синус': 'Sinuss', 'Тангенс': 'Tangenss', 'Котангенс': 'Kotangenss',
    'Угол': 'Leņķis', 'Сумма': 'Summa', 'Произведение': 'Reizinājums',
    'Разность': 'Starpība', 'Частное': 'Dalījums', 'Вероятность': 'Varbūtība',
    'Медиана': 'Mediāna', 'Размах': 'Amplitūda', 'Количество': 'Skaits',
    'Среднее арифметическое': 'Vidējais aritmētiskais', 'Градусная мера': 'Leņķa lielums'
  };

  /* Что спрашивают. Сначала имя в формуле — «Найдите $AB$», потом слово. */
  const suggestAnswerLabel = (condition, lang = 'ru') => {
    const nouns = lang === 'lv' ? LABEL_NOUNS_LV : LABEL_NOUNS;
    const ask = (lang === 'lv' ? LABEL_ASK_LV : LABEL_ASK).exec(String(condition || ''));
    if (!ask) return null;
    const verb = (lang === 'lv' ? '' : (ask[1] || '')).toLowerCase();
    const tail = lang === 'lv' ? ask[1] : ask[2];

    /* «Сколько …» спрашивает величину единицей сразу после себя. Общий
       поиск слова здесь опасен: дальше в предложении стоят данные задачи. */
    if (verb === 'сколько') {
      const unit = LABEL_ASK_UNITS.find(([re]) => re.test(tail));
      return unit ? { label: unit[1], kind: 'слово' } : null;
    }

    const formula = /\$([^$]{1,14})\$/.exec(tail);
    if (formula) {
      const name = formula[1].trim();
      /* Имя величины — латиница или команда LaTeX: «AB», «\angle A», «x_1».
         Кириллица внутри долларов — это кусок текста, случайно попавший в
         формулу («$на отрезке$»), и именем он быть не может. */
      if (/^[\\{}A-Za-z_^\s0-9]+$/.test(name) && /[A-Za-z]/.test(name)) {
        return { label: name, kind: 'формула' };
      }
    }
    /* Берём слово, которое стоит ближе к «Найдите»: в условии их бывает
       несколько («найдите объём и площадь поверхности»). */
    let best = null;
    const head = tail.slice(0, 40);
    for (const [re, label] of nouns) {
      const at = head.search(re);
      if (at >= 0 && (!best || at < best.at)) best = { at, label };
    }
    return best ? { label: best.label, kind: 'слово' } : null;
  };

  // «48\text{ см}» + «Периметр» → «$\text{Периметр} = 48\text{ см}$».
  const withAnswerLabel = (answer, suggestion) => {
    const inner = String(answer).trim().replace(/^\$+|\$+$/g, '').trim();
    const name = suggestion.kind === 'формула' ? suggestion.label : `\\text{${suggestion.label}}`;
    return `$${name} = ${inner}$`;
  };

  /* Ответ ещё без подписи — тем же критерием, что у робота очереди
     (auditTask, код label): подпись из ответа, поля с именами или
     выражение из условия. */
  const answerLabelMissing = (answer, variants = '', condition = '') =>
    taskIssues({ answer_latex: answer, answer_check: variants, condition_latex: condition })
      .some(issue => issue.code === 'label');

  /* Проверка подписанного ответа на себе: частей столько же, у каждой
     имя и одно значение, значения те же, прежний ответ по-прежнему
     засчитывается, а робот больше не видит «нет подписи». */
  const answerLabelOk = (answer, next, variants = '', condition = '') => {
    if (!String(next || '').trim() || !isTaskAutoCheckable(next, variants)) return false;
    const before = parseAnswerParts(answer);
    const after = parseAnswerParts(next);
    if (!after.length || after.length !== before.length) return false;
    if (!after.every(part => part.label && part.pieceCount === 1)) return false;
    const sameValues = after.every((part, i) => before[i].values.some(old => part.values.some(value =>
      normalizeMathAnswer(value) === normalizeMathAnswer(old) || compareSingleAnswer(old, value) || compareSingleAnswer(value, old))));
    if (!sameValues) return false;
    if (!checkTaskAnswer(answer, next, variants)) return false;
    return !answerLabelMissing(next, variants, condition);
  };

  /* Подпись для одной языковой версии ответа: { answer, next, suggestion }
     или { skip: причина }. Для латышской версии имя берём из русского
     условия и переводим: отдельный разбор латышского текста ошибался на
     словах из данных. */
  const answerLabelPlan = (task, lang = 'ru') => {
    const lv = lang === 'lv';
    const answer = String((lv ? task.answer_latex_lv : task.answer_latex) || '').trim();
    const variants = (lv ? task.answer_check_lv : null) || task.answer_check || '';
    const condition = (lv ? task.condition_latex_lv : task.condition_latex) || '';
    if (!answer || !isTaskAutoCheckable(answer, variants)) return { skip: 'несверяемые' };
    if (!answerLabelMissing(answer, variants, condition)) return { skip: 'естьПодпись' };

    /* Неравенство, тождество и ответ с пояснением в скобках подписывать
       нельзя: «$m = m > 4$» — бессмыслица. */
    const bare = answer.replace(/\$/g, '').trim();
    if (isStatementAnswer(answer) || /[=<>≤≥∈]/.test(bare) || /\([^)]*[а-яёa-zāčēģīķļņšūž]{3}/i.test(bare)) return { skip: 'сложныйОтвет' };
    // Несколько величин без имён — правило их не различит: это к модели.
    if (parseAnswerParts(answer).length > 1) return { skip: 'несколькоПолей' };

    const ruSuggestion = suggestAnswerLabel(task.condition_latex, 'ru');
    if (!ruSuggestion) return { skip: 'неНашлиИмя' };
    const suggestion = lv
      ? (ruSuggestion.kind === 'формула'
        ? ruSuggestion
        : (LABEL_LV[ruSuggestion.label] ? { label: LABEL_LV[ruSuggestion.label], kind: 'слово' } : null))
      : ruSuggestion;
    if (!suggestion) return { skip: 'неНашлиИмя' };

    const next = withAnswerLabel(answer, suggestion);
    if (!answerLabelOk(answer, next, variants, condition)) return { skip: 'подписьНеПрижилась' };
    return { answer, next, suggestion };
  };

  /* Где правило не справилось, админка спрашивает Gemini. Модель
     переписывает ответ с именами величин; результат проходит ту же
     проверку answerLabelOk, иначе не подставляется. */
  const buildAnswerLabelPrompt = task => [
    'Ты редактор MathTasks — двуязычного (русский и латышский) сборника школьных задач по математике по стандарту Skola2030.',
    'Перепиши ответ задачи так, чтобы у каждой величины было имя: сайт делает из имени подпись над полем ввода, и ученик вписывает только значение.',
    '',
    'ПРАВИЛА:',
    '1. Каждая величина — «имя = значение»: словом в \\text{} («$\\text{Периметр} = 48\\text{ см}$») или обозначением из условия («$AB = 7\\text{ см}$»).',
    '2. Имя — до трёх слов, без цифр, именительный падеж: что именно спрашивают в задаче («Длина», «Скорость», «Во сколько раз»).',
    '3. Значения, единицы измерения и порядок частей не меняй. Части разделяй запятой.',
    '4. «Во сколько раз» — без слова «раз» в значении: «$\\text{Во сколько раз} = 400$».',
    '5. Латышский ответ — те же значения, имена на латышском по терминологии Skola2030 (Garums, Platums, Ātrums, Cik reizes).',
    '6. Верни ТОЛЬКО JSON: {"answer":"…","answer_lv":"…"} — без пояснений и без блока кода. Обратные слэши LaTeX в JSON удваивай.',
    '',
    `Условие (RU): ${String(task.condition_latex || '').trim() || '—'}`,
    `Ответ (RU): ${String(task.answer_latex || '').trim() || '—'}`,
    `Условие (LV): ${String(task.condition_latex_lv || '').trim() || '—'}`,
    `Ответ (LV): ${String(task.answer_latex_lv || '').trim() || '—'}`
  ].join('\n');

  // Ответ модели → { answer, answer_lv } или null.
  const parseAnswerLabelSuggestion = raw => {
    let parsed;
    try {
      parsed = typeof raw === 'string' ? safeParseJson(raw) : raw;
    } catch {
      return null;
    }
    if (Array.isArray(parsed)) parsed = parsed[0];
    if (!parsed || typeof parsed !== 'object') return null;
    const answer = String(parsed.answer ?? parsed.answer_ru ?? '').trim();
    if (!answer) return null;
    return { answer, answer_lv: String(parsed.answer_lv ?? '').trim() };
  };

  /* ── Название задачи по условию (А7) ────────────────────────────────
     Админка просит Gemini короткое название на двух языках. Промпт и
     разбор ответа — здесь, чтобы их можно было проверить без сети. */
  const TITLE_MAX = 60;
  const buildTitlePrompt = ({ condition = '', conditionLv = '', topicTitle = '', gradeLabel = '' } = {}) => [
    'Ты редактор MathTasks — двуязычного (русский и латышский) сборника школьных задач по математике по стандарту Skola2030.',
    'Придумай задаче короткое название на русском и на латышском.',
    '',
    'ПРАВИЛА:',
    `1. Не длиннее ${TITLE_MAX} знаков, именительный падеж, без точки в конце.`,
    '2. Без номера, без слов «Задача», «Uzdevums», без кавычек.',
    '3. Название говорит, что в задаче ищут или считают: «Гипотенуза по двум катетам», «Скидка на рюкзак в процентах». Не пересказывай условие и не пиши ответ.',
    '4. Латышское название совпадает по смыслу, терминология Skola2030 (trijstūris, laukums, vienādojums).',
    '5. Формулы можно, но коротко: «Уравнение 8 · a = 12 · 6».',
    '6. Верни ТОЛЬКО JSON: {"title":"…","title_lv":"…"} — без пояснений и без блока кода.',
    '',
    topicTitle ? `Тема: ${topicTitle}${gradeLabel ? `, ${gradeLabel}` : ''}` : '',
    `Условие (RU): ${String(condition || '').trim() || '—'}`,
    `Условие (LV): ${String(conditionLv || '').trim() || '—'}`
  ].filter(line => line !== null).join('\n');

  const cleanSuggestedTitle = value => String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["«»“”'„]+|["«»“”'„]+$/g, '')
    .replace(/^(?:Задача|Uzdevums)\s*[:.—-]\s*/i, '')
    .replace(/[.。]+$/, '')
    .trim();

  // Ответ модели → { title, title_lv } или null, если он не годится.
  const parseTitleSuggestion = raw => {
    let parsed;
    try {
      parsed = typeof raw === 'string' ? safeParseJson(raw) : raw;
    } catch {
      return null;
    }
    if (Array.isArray(parsed)) parsed = parsed[0];
    if (!parsed || typeof parsed !== 'object') return null;
    const title = cleanSuggestedTitle(parsed.title ?? parsed.title_ru);
    const titleLv = cleanSuggestedTitle(parsed.title_lv);
    const bad = text => !text || text.length > TITLE_MAX + 10 || isGenericTaskTitle(text) || text.includes('№');
    if (bad(title) || bad(titleLv)) return null;
    return { title, title_lv: titleLv };
  };

  /* Вес сложности задачи для упорядочивания */
  const getDifficultyWeight = diff => {
    if (!diff) return 2; // Средний по умолчанию
    const d = String(diff).trim().toLowerCase();
    if (d.includes('лёгк') || d.includes('легк') || d.includes('баз') || d.includes('easy') || d.includes('pamat') || d.includes('vienk')) {
      return 1;
    }
    if (d.includes('олимп') || d.includes('olimp')) {
      return 4;
    }
    if (d.includes('сложн') || d.includes('hard') || d.includes('проф') || d.includes('augst') || d.includes('padziļ') || d.includes('sarežģ')) {
      return 3;
    }
    return 2; // Средний / vidējs / medium
  };

  /* Несмещённое перемешивание массива (Фишер — Йетс) */
  const shuffleArray = (array, randomFn = Math.random) => {
    if (!Array.isArray(array)) return [];
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(randomFn() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  /* Сортировка списка задач по заданному критерию */
  const sortTasks = (tasks, sortBy = 'default', options = {}) => {
    if (!Array.isArray(tasks) || tasks.length <= 1) return Array.isArray(tasks) ? [...tasks] : [];
    if (sortBy === 'shuffle') {
      return shuffleArray(tasks, options.random || Math.random);
    }

    const isSolvedFn = typeof options.isSolved === 'function'
      ? options.isSolved
      : (id => {
          if (options.solvedIds) {
            if (options.solvedIds instanceof Set) return options.solvedIds.has(Number(id));
            if (Array.isArray(options.solvedIds)) return options.solvedIds.includes(Number(id));
          }
          return false;
        });

    const subtopicRankMap = new Map();
    if (Array.isArray(options.subtopics)) {
      options.subtopics.forEach((sub, idx) => {
        const rank = (typeof sub.position === 'number' && sub.position > 0) ? sub.position : (idx + 1);
        if (sub.id != null) subtopicRankMap.set(String(sub.id), rank);
        if (sub.code) subtopicRankMap.set(String(sub.code).trim().toLowerCase(), rank);
      });
    }

    const getSubtopicRank = task => {
      if (task.subtopic_id && subtopicRankMap.has(String(task.subtopic_id))) {
        return subtopicRankMap.get(String(task.subtopic_id));
      }
      if (task.subtopic_code && subtopicRankMap.has(String(task.subtopic_code).trim().toLowerCase())) {
        return subtopicRankMap.get(String(task.subtopic_code).trim().toLowerCase());
      }
      return 9999;
    };

    const decorated = tasks.map((task, index) => {
      const pos = Number(task.position);
      return {
        task,
        index,
        position: Number.isFinite(pos) && pos > 0 ? pos : index + 1,
        diffWeight: getDifficultyWeight(task.difficulty),
        isSolved: isSolvedFn(task.id) ? 1 : 0,
        subtopicRank: getSubtopicRank(task)
      };
    });

    decorated.sort((a, b) => {
      if (sortBy === 'num_desc') {
        if (a.position !== b.position) return b.position - a.position;
      } else if (sortBy === 'subtopic') {
        if (a.subtopicRank !== b.subtopicRank) return a.subtopicRank - b.subtopicRank;
        if (a.position !== b.position) return a.position - b.position;
      } else if (sortBy === 'diff_asc') {
        if (a.diffWeight !== b.diffWeight) return a.diffWeight - b.diffWeight;
      } else if (sortBy === 'diff_desc') {
        if (a.diffWeight !== b.diffWeight) return b.diffWeight - a.diffWeight;
      } else if (sortBy === 'unsolved') {
        if (a.isSolved !== b.isSolved) return a.isSolved - b.isSolved; // 0 (unsolved) first
      } else if (sortBy === 'solved') {
        if (a.isSolved !== b.isSolved) return b.isSolved - a.isSolved; // 1 (solved) first
      }
      // Вторичный / дефолтный критерий (num_asc): по порядку позиции в теме
      if (a.position !== b.position) return a.position - b.position;
      return a.index - b.index;
    });

    return decorated.map(item => item.task);
  };

  /* Расчет нового непрерывного порядка задач (1..N) внутри темы:
     порядок: подтема (subtopic.position) -> текущая позиция (task.position) -> дата создания (created_at) -> id */
  /* Номер в теме получают только опубликованные задачи: подряд 1..N, без
     пропусков. Черновик (is_published === false) номера не занимает —
     у него 0. Задачи без поля is_published считаются опубликованными. */
  const isDraftTask = task => task?.is_published === false;
  const validTaskPosition = value => Number.isFinite(Number(value)) && Number(value) > 0;

  const computeTaskRenumbering = (tasks = [], subtopics = []) => {
    if (!Array.isArray(tasks) || !tasks.length) return [];
    const drafts = tasks.filter(isDraftTask);
    tasks = tasks.filter(task => !isDraftTask(task));
    const subMap = new Map();
    if (Array.isArray(subtopics)) {
      subtopics.forEach((s, idx) => {
        const pos = Number(s.position);
        subMap.set(s.id, Number.isFinite(pos) && pos > 0 ? pos : idx + 1);
      });
    }

    const copy = [...tasks];
    copy.sort((a, b) => {
      const subA = a.subtopic_id ? (subMap.get(a.subtopic_id) ?? 9999) : 9999;
      const subB = b.subtopic_id ? (subMap.get(b.subtopic_id) ?? 9999) : 9999;
      if (subA !== subB) return subA - subB;

      const posA = Number(a.position);
      const posB = Number(b.position);
      const validA = Number.isFinite(posA) && posA > 0;
      const validB = Number.isFinite(posB) && posB > 0;
      if (validA && validB && posA !== posB) return posA - posB;
      if (validA && !validB) return -1;
      if (!validA && validB) return 1;

      const timeA = String(a.created_at || '');
      const timeB = String(b.created_at || '');
      if (timeA && timeB && timeA !== timeB) return timeA.localeCompare(timeB);

      return (a.id || 0) - (b.id || 0);
    });

    const entry = (task, newPosition) => {
      const oldPosition = Number(task.position);
      return {
        id: task.id,
        oldPosition: Number.isFinite(oldPosition) ? oldPosition : null,
        newPosition,
        changed: oldPosition !== newPosition,
        task
      };
    };
    return [...copy.map((task, idx) => entry(task, idx + 1)), ...drafts.map(task => entry(task, 0))];
  };

  /* Номера одной темы после правки: сохранили, опубликовали, сняли, удалили.
     В отличие от computeTaskRenumbering порядок опубликованных не
     пересобирается по подтемам — сохраняется тот, что есть (по position),
     пропуски закрываются. Опубликованная задача без номера (только что
     вышла) встаёт в конец своей подтемы; если в подтеме ещё нет
     опубликованных — перед первой задачей следующей подтемы, иначе в конец
     темы. targetId + desiredPosition — ручной номер из редактора: задача
     встаёт ровно на это место. Черновики получают 0.
     Возвращает [{ id, oldPosition, newPosition, changed, task }]. */
  const planTaskNumbers = (tasks = [], subtopics = [], { targetId = null, desiredPosition = null } = {}) => {
    if (!Array.isArray(tasks) || !tasks.length) return [];
    const subOrder = new Map();
    if (Array.isArray(subtopics)) {
      subtopics.forEach((s, idx) => subOrder.set(s.id, validTaskPosition(s.position) ? Number(s.position) : idx + 1));
    }
    const orderOf = task => (task.subtopic_id != null && subOrder.has(task.subtopic_id) ? subOrder.get(task.subtopic_id) : 9999);
    const byAge = (a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || (Number(a.id) || 0) - (Number(b.id) || 0);
    const isTarget = task => targetId != null && String(task.id) === String(targetId);
    const manual = validTaskPosition(desiredPosition) ? Number(desiredPosition) : null;

    const published = tasks.filter(task => !isDraftTask(task));
    const pinned = published.find(task => manual && isTarget(task)) || null;
    const placed = published
      .filter(task => task !== pinned && validTaskPosition(task.position))
      .sort((a, b) => Number(a.position) - Number(b.position) || byAge(a, b));
    const fresh = published
      .filter(task => task !== pinned && !validTaskPosition(task.position))
      .sort(byAge);

    for (const task of fresh) {
      const order = orderOf(task);
      let at = -1;
      for (let i = placed.length - 1; i >= 0; i--) {
        if (orderOf(placed[i]) === order) { at = i + 1; break; }
      }
      if (at < 0) {
        const next = placed.findIndex(item => orderOf(item) > order);
        at = next < 0 ? placed.length : next;
      }
      placed.splice(at, 0, task);
    }
    if (pinned) placed.splice(Math.min(manual - 1, placed.length), 0, pinned);

    const entry = (task, newPosition) => {
      const oldPosition = Number(task.position);
      return {
        id: task.id,
        oldPosition: Number.isFinite(oldPosition) ? oldPosition : null,
        newPosition,
        changed: oldPosition !== newPosition,
        task
      };
    };
    return [
      ...placed.map((task, idx) => entry(task, idx + 1)),
      ...tasks.filter(isDraftTask).map(task => entry(task, 0))
    ];
  };

  /* Расчет нового непрерывного порядка тем (1..N) внутри каждого класса */
  const computeTopicRenumbering = (topics = []) => {
    if (!Array.isArray(topics) || !topics.length) return [];
    const byGrade = new Map();
    topics.forEach(t => {
      const g = t.grade ?? 0;
      if (!byGrade.has(g)) byGrade.set(g, []);
      byGrade.get(g).push(t);
    });

    const results = [];
    for (const [grade, list] of byGrade.entries()) {
      list.sort((a, b) => {
        const posA = Number(a.position);
        const posB = Number(b.position);
        const validA = Number.isFinite(posA) && posA > 0;
        const validB = Number.isFinite(posB) && posB > 0;
        if (validA && validB && posA !== posB) return posA - posB;
        if (validA && !validB) return -1;
        if (!validA && validB) return 1;
        return (a.id || 0) - (b.id || 0);
      });

      list.forEach((t, idx) => {
        const newPosition = idx + 1;
        const oldPosition = Number(t.position);
        results.push({
          id: t.id,
          grade,
          oldPosition: Number.isFinite(oldPosition) ? oldPosition : null,
          newPosition,
          changed: oldPosition !== newPosition,
          topic: t
        });
      });
    }
    return results;
  };

  /* Расчет нового непрерывного порядка подтем (1..M) внутри темы и кодов Skola2030 */
  const computeSubtopicRenumbering = (subtopics = [], topic = null) => {
    if (!Array.isArray(subtopics) || !subtopics.length) return [];
    const copy = [...subtopics];
    copy.sort((a, b) => {
      const posA = Number(a.position);
      const posB = Number(b.position);
      const validA = Number.isFinite(posA) && posA > 0;
      const validB = Number.isFinite(posB) && posB > 0;
      if (validA && validB && posA !== posB) return posA - posB;
      if (validA && !validB) return -1;
      if (!validA && validB) return 1;
      return String(a.code || '').localeCompare(String(b.code || '')) || (a.id || 0) - (b.id || 0);
    });

    const topicPos = topic ? Number(topic.position) : null;
    const topicGrade = topic ? topic.grade : null;

    return copy.map((sub, idx) => {
      const newPosition = idx + 1;
      const oldPosition = Number(sub.position);
      let expectedCode = sub.code || null;
      if (topicGrade != null && Number.isFinite(Number(topicGrade)) && topicPos != null && Number.isFinite(topicPos)) {
        expectedCode = `${topicGrade}.${topicPos}.${newPosition}`;
      }
      return {
        id: sub.id,
        oldPosition: Number.isFinite(oldPosition) ? oldPosition : null,
        newPosition,
        oldCode: sub.code || null,
        newCode: expectedCode,
        changed: oldPosition !== newPosition || (expectedCode && sub.code !== expectedCode),
        subtopic: sub
      };
    });
  };

  /* Проверка, относится ли задача к контрольной работе (по тегам или префиксу названия) */
  const isControlWorkTask = task => {
    if (!task) return false;
    const title = String(task.title || '').trim();
    if (/^\[(?:к[\/.]?р|p[\/.]?d)\]/i.test(title) || /контрольн|pārbaudes\s+darb/i.test(title)) {
      return true;
    }
    const tags = Array.isArray(task.tags)
      ? task.tags
      : (Array.isArray(task.task_tags) ? task.task_tags.map(tt => tt.tags?.slug || tt.slug).filter(Boolean) : []);
    return tags.some(t => {
      const s = String(t).toLowerCase();
      return s === 'kontroldarbs' || s === 'parbaudes-darbs' || s === 'kontrolnaya-rabota';
    });
  };

  /* Отбор задач для контрольной работы темы:
     1. Если автор создал специальные задачи (с префиксом [К/Р] или тегом kontroldarbs) — берём их.
     2. Если их нет (автор составит позже) — формируем тренировочный вариант из 4-5 задач темы с балансом сложности. */
  const selectControlWorkTasks = (tasks = []) => {
    if (!Array.isArray(tasks) || tasks.length === 0) return [];

    // 1. Ищем авторские задачи контрольной работы
    const authored = tasks.filter(isControlWorkTask);
    if (authored.length >= 3) {
      return sortTasks(authored, 'default');
    }

    /* Контрольная сверяет ответы автоматически: задача, чей ответ так не
       сверить («Да, подобны»), всегда считалась бы ошибкой. Берём такие
       только если без них не набрать хотя бы трёх задач. */
    const checkable = tasks.filter(t => isTaskAutoCheckable(t.answer_latex, t.answer_check));
    if (checkable.length >= Math.min(tasks.length, 3)) tasks = checkable;

    // 2. Если задач всего 5 или меньше — берём все
    if (tasks.length <= 5) {
      return sortTasks(tasks, 'default');
    }

    // 3. Формируем сбалансированный вариант: 1-2 лёгкие, 2 средние, 1 сложная
    const easy = tasks.filter(t => getDifficultyWeight(t.difficulty) === 1);
    const med = tasks.filter(t => getDifficultyWeight(t.difficulty) === 2);
    const hard = tasks.filter(t => getDifficultyWeight(t.difficulty) >= 3);

    const picked = [];
    const pickFrom = (arr, count) => {
      const sorted = [...arr].sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0));
      for (const item of sorted) {
        if (picked.length < 5 && count > 0 && !picked.includes(item)) {
          picked.push(item);
          count--;
        }
      }
    };

    pickFrom(easy, 2);
    pickFrom(med, 2);
    pickFrom(hard, 1);

    // Если не набралось 5 задач, добираем из оставшихся по порядку
    if (picked.length < 5) {
      for (const t of tasks) {
        if (picked.length >= 5) break;
        if (!picked.includes(t)) picked.push(t);
      }
    }

    return sortTasks(picked, 'default');
  };

  /* Перевод результатов проверочной работы в 10-балльную систему VISC */
  const calculateControlWorkGrade = (score = 0, total = 0) => {
    if (!total || total <= 0) return { grade: 0, percent: 0, levelKey: 'none', levelRu: 'Нет данных', levelLv: 'Nav datu' };
    const validScore = Math.max(0, Math.min(score, total));
    const percent = Math.round((validScore / total) * 100);

    let grade = 1;
    let levelKey = 'nepietiekams';
    let levelRu = 'Неудовлетворительно';
    let levelLv = 'Nepietiekams';

    if (percent >= 95) {
      grade = 10;
      levelKey = 'izcili';
      levelRu = 'Превосходно (Высший уровень)';
      levelLv = 'Izcili (Augstākais līmenis)';
    } else if (percent >= 88) {
      grade = 9;
      levelKey = 'teicami';
      levelRu = 'Отлично (Высший уровень)';
      levelLv = 'Teicami (Augstākais līmenis)';
    } else if (percent >= 78) {
      grade = 8;
      levelKey = 'loti_labi';
      levelRu = 'Очень хорошо (Оптимальный уровень)';
      levelLv = 'Ļoti labi (Optimālais līmenis)';
    } else if (percent >= 68) {
      grade = 7;
      levelKey = 'labi';
      levelRu = 'Хорошо (Оптимальный уровень)';
      levelLv = 'Labi (Optimālais līmenis)';
    } else if (percent >= 58) {
      grade = 6;
      levelKey = 'gandriz_labi';
      levelRu = 'Почти хорошо (Оптимальный уровень)';
      levelLv = 'Gandrīz labi (Optimālais līmenis)';
    } else if (percent >= 48) {
      grade = 5;
      levelKey = 'viduveji';
      levelRu = 'Удовлетворительно (Базовый уровень)';
      levelLv = 'Viduvēji (Pamatlīmenis)';
    } else if (percent >= 38) {
      grade = 4;
      levelKey = 'gandriz_viduveji';
      levelRu = 'Базово достаточно';
      levelLv = 'Gandrīz viduvēji (Pamatlīmenis)';
    } else if (percent >= 25) {
      grade = 3;
      levelKey = 'vaji';
      levelRu = 'Слабо (Ниже стандарта)';
      levelLv = 'Vāji (Zem standarta)';
    } else if (percent >= 12) {
      grade = 2;
      levelKey = 'loti_vaji';
      levelRu = 'Очень слабо';
      levelLv = 'Ļoti vāji';
    } else {
      grade = 1;
      levelKey = 'loti_loti_vaji';
      levelRu = 'Крайне слабо';
      levelLv = 'Ļoti, ļoti vāji';
    }

    return { grade, percent, levelKey, levelRu, levelLv, score: validScore, total };
  };

  /* Фабрика экзаменационного таймера (без DOM).
   *
   * Время считается по часам, а не по числу тиков. Счёт вида seconds++
   * на каждом срабатывании setInterval кажется естественным, но браузер
   * притормаживает таймеры в фоновой вкладке — а ученик уходит на
   * страницу задачи и возвращается. Замер при торможении впятеро: за
   * пятьдесят реальных секунд счётчик насчитывал десять, то есть врал на
   * восемьдесят процентов; трёхчасовой экзамен тянулся бы девятьсот
   * минут. setInterval остаётся, но только чтобы перерисовывать цифры.
   */
  const createExamTimer = (opts = {}) => {
    const now = typeof opts.now === 'function' ? opts.now : () => Date.now();

    let initialSeconds = Math.max(0, Number(opts.initialSeconds) || 0);
    let isRunning = false;
    let intervalId = null;
    let startedAt = 0;      // отметка времени последнего запуска
    let carried = 0;        // сколько уже отсчитано до текущего запуска

    const elapsed = () => carried + (isRunning ? Math.floor((now() - startedAt) / 1000) : 0);
    /* Обратный отсчёт не уходит ниже нуля, секундомер растёт без предела. */
    const current = () => initialSeconds === 0
      ? elapsed()
      : Math.max(0, initialSeconds - elapsed());

    const listeners = new Set();
    const notify = (event) => {
      const state = { seconds: current(), initialSeconds, isRunning };
      listeners.forEach(fn => fn(event, state));
    };

    const start = () => {
      if (isRunning) return;
      /* Уже досчитанный до нуля таймер запускать нечего — иначе он
         молча пойдёт по второму кругу. */
      if (initialSeconds > 0 && current() === 0) return;
      isRunning = true;
      startedAt = now();
      notify('start');
      intervalId = setInterval(() => {
        /* Вкладка могла проспать конец отсчёта целиком: проверяем не
           «дошло ли до нуля именно сейчас», а «не пора ли уже». */
        if (initialSeconds > 0 && current() === 0) {
          pause();
          notify('finish');
          return;
        }
        notify('tick');
      }, 1000);
    };

    const pause = () => {
      if (!isRunning) return;
      carried = elapsed();
      isRunning = false;
      if (intervalId) clearInterval(intervalId);
      intervalId = null;
      notify('pause');
    };

    const reset = () => {
      pause();
      carried = 0;
      startedAt = 0;
      notify('reset');
    };

    const setSeconds = (sec) => {
      pause();
      initialSeconds = Math.max(0, Number(sec) || 0);
      carried = 0;
      startedAt = 0;
      notify('set');
    };

    return {
      get seconds() { return current(); },
      get initialSeconds() { return initialSeconds; },
      get isRunning() { return isRunning; },
      start,
      pause,
      stop: pause,
      reset,
      setSeconds,
      setTimer: setSeconds,
      /* Сколько времени прошло — одинаково для обоих режимов. */
      getElapsed: () => elapsed(),
      on: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
  };

  /* Пробный экзамен в формате VISC. Части, баллы, время и калькулятор — по
     программам централизованных экзаменов 2026./2027. m. g. (viaa.gov.lv,
     раздел 3 «Eksāmena uzbūve» и 6 «Palīglīdzekļi»):
       9 класс      — 60 б. / 105 мин без калькулятора + 20 б. / 75 мин;
       Vispārīgais  — 60 б. / 135 мин + 20 б. / 105 мин;
       Optimālais   — 75 б. / 135 мин + 25 б. / 105 мин;
       Augstākais   — 70 б. / 135 мин + 30 б. / 120 мин, ~30 % — содержание Optimālais.
     Экзамен не сдан ниже 20 %. Число заданий программа строго не задаёт —
     ориентир по демо-вариантам. grade — «свой» класс уровня (его читает
     админка), grades — откуда берутся задачи, gradeShare — доля чужого
     класса (Augstākais берёт 30 % из 11-го). minutes и tasks — суммы частей.
     sectionShare — доли разделов по числу заданий, как в программе экзамена:
     у Vispārīgais алгебра 45 %, геометрия 30 %, вероятность и статистика 25 %.
     Раздел задачи — task.topic_section ('alg' | 'geo' | 'stat', по разделу
     темы, см. UC_SECTIONS в app.js). */
  const EXAM_KINDS = {
    pamat: {
      grade: 9, grades: [7, 8, 9], minutes: 180, tasks: 27, passPercent: 20,
      parts: [{ minutes: 105, points: 60, tasks: 22, calc: false }, { minutes: 75, points: 20, tasks: 5, calc: true }]
    },
    visp: {
      grade: 10, grades: [10], minutes: 240, tasks: 27, passPercent: 20,
      sectionShare: { alg: 0.45, geo: 0.3, stat: 0.25 },
      parts: [{ minutes: 135, points: 60, tasks: 22, calc: true }, { minutes: 105, points: 20, tasks: 5, calc: true }]
    },
    opt: {
      grade: 11, grades: [11], minutes: 240, tasks: 34, passPercent: 20,
      parts: [{ minutes: 135, points: 75, tasks: 28, calc: true }, { minutes: 105, points: 25, tasks: 6, calc: true }]
    },
    augst: {
      grade: 12, grades: [12, 11], gradeShare: { 11: 0.3 }, minutes: 255, tasks: 32, passPercent: 20,
      parts: [{ minutes: 135, points: 70, tasks: 26, calc: true }, { minutes: 120, points: 30, tasks: 6, calc: true }]
    }
  };

  const examLevelOf = task => {
    const weight = getDifficultyWeight(task.difficulty);
    return weight === 1 ? 1 : weight >= 3 ? 3 : 2;
  };

  /* Баллы части: вес задачи по сложности, потом раздача суммы части методом
     наибольших остатков — сумма всегда ровно points, у каждой задачи ≥ 1. */
  const assignExamPoints = (tasks = [], total = 0, weights = { 1: 1, 2: 2, 3: 3 }) => {
    const list = Array.isArray(tasks) ? tasks : [];
    if (!list.length || total <= 0) return list.map(() => 0);
    if (total < list.length) return list.map((_, i) => (i < total ? 1 : 0));
    const w = list.map(task => weights[examLevelOf(task)] || 1);
    const sum = w.reduce((a, b) => a + b, 0);
    const spare = total - list.length;
    const raw = w.map(x => (spare * x) / sum);
    const points = raw.map(x => 1 + Math.floor(x));
    let left = total - points.reduce((a, b) => a + b, 0);
    raw.map((x, i) => ({ i, rest: x - Math.floor(x) }))
      .sort((a, b) => b.rest - a.rest || a.i - b.i)
      .forEach(({ i }) => { if (left > 0) { points[i] += 1; left -= 1; } });
    return points;
  };

  /* Вариант по частям: [{ tasks, points, minutes, calc, maxPoints }].
     1-я часть — как selectExamTasks: по задаче из темы за круг, 40 % лёгких,
     45 % средних, 15 % сложных. 2-я — сложные (не хватит — средние) из разных
     тем, без повторов с 1-й. У Augstākais доля 11-го класса берётся отдельно
     и подмешивается. Задач меньше нужного — часть короче, сумма баллов та же. */
  const buildExamVariant = (tasks = [], config = {}, { random = Math.random } = {}) => {
    const all = (Array.isArray(tasks) ? tasks : [])
      .filter(task => isTaskAutoCheckable(task.answer_latex, task.answer_check));
    const grades = Array.isArray(config.grades) && config.grades.length ? config.grades : [config.grade];
    const gradeOf = task => Number(task.topic_grade ?? task.grade);
    const share = config.gradeShare || {};
    const used = new Set();

    const pickFrom = (pool, count, mix) => {
      const byTopic = new Map();
      for (const task of shuffleArray(pool.filter(task => !used.has(task.id)), random)) {
        if (!byTopic.has(task.topic_id)) byTopic.set(task.topic_id, []);
        byTopic.get(task.topic_id).push(task);
      }
      const picked = [];
      /* 2-я часть: сперва сложные по кругу тем, потом средние, потом остальные —
         иначе тема без сложных задач подсунула бы лёгкую, хотя сложные есть в
         других темах. */
      if (mix.prefer) {
        for (const level of mix.prefer) {
          let added = true;
          while (picked.length < count && added) {
            added = false;
            for (const list of byTopic.values()) {
              if (picked.length >= count) break;
              const index = list.findIndex(task => examLevelOf(task) === level);
              if (index < 0) continue;
              const [task] = list.splice(index, 1);
              picked.push(task);
              used.add(task.id);
              added = true;
            }
          }
        }
        return picked;
      }
      const need = {};
      let assigned = 0;
      for (const level of [1, 3]) { need[level] = Math.round(count * (mix[level] || 0)); assigned += need[level]; }
      need[2] = Math.max(0, count - assigned);
      while (picked.length < count) {
        let added = false;
        for (const list of byTopic.values()) {
          if (picked.length >= count) break;
          if (!list.length) continue;
          const wanted = list.findIndex(task => need[examLevelOf(task)] > 0);
          const [task] = list.splice(wanted >= 0 ? wanted : 0, 1);
          need[examLevelOf(task)] -= 1;
          picked.push(task);
          used.add(task.id);
          added = true;
        }
        if (!added) break;
      }
      return picked;
    };

    // Сколько задач части взять из каждого класса уровня.
    const split = count => {
      const plan = [];
      let rest = count;
      for (const grade of grades.slice(1)) {
        const n = Math.round(count * (share[grade] || 0));
        plan.push([grade, n]);
        rest -= n;
      }
      plan.unshift([grades[0], rest]);
      // У «9 класса» grades = [7, 8, 9] без долей: весь пул общий.
      return Object.keys(share).length ? plan : [[null, count]];
    };
    const poolOf = grade => (grade === null ? all.filter(task => grades.includes(gradeOf(task))) : all.filter(task => gradeOf(task) === grade));

    /* Сколько задач части взять из каждого раздела. Доли считаются от
       нарастающего итога по частям: так весь вариант (27 задач) делится
       12 / 8 / 7, хотя 2-я часть из пяти задач поровну не делится. */
    const sectionShare = config.sectionShare || null;
    const sectionDone = {};
    let tasksDone = 0;
    const sectionPlan = count => {
      const keys = Object.keys(sectionShare);
      const want = keys.map(key => Math.max(0, sectionShare[key] * (tasksDone + count) - (sectionDone[key] || 0)));
      const take = want.map(x => Math.floor(x));
      let left = count - take.reduce((a, b) => a + b, 0);
      const order = want.map((x, i) => ({ i, rest: x - Math.floor(x) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
      for (let j = 0; left > 0; j = (j + 1) % order.length, left--) take[order[j].i] += 1;
      while (left < 0) { take[take.indexOf(Math.max(...take))] -= 1; left += 1; }
      tasksDone += count;
      keys.forEach((key, i) => { sectionDone[key] = (sectionDone[key] || 0) + take[i]; });
      const levelPool = poolOf(null);
      return keys.map((key, i) => [levelPool.filter(task => task.topic_section === key), take[i]]);
    };

    const parts = (config.parts || []).map((part, index) => {
      const mix = index === 0 ? { 1: 0.4, 3: 0.15 } : { prefer: [3, 2, 1] };
      let picked = [];
      const plan = sectionShare
        ? sectionPlan(part.tasks || 0)
        : split(part.tasks || 0).map(([grade, n]) => [poolOf(grade), n]);
      for (const [pool, n] of plan) picked = picked.concat(pickFrom(pool, n, mix));
      // Не хватило в своём классе — добираем из всего пула уровня.
      if (picked.length < (part.tasks || 0)) picked = picked.concat(pickFrom(poolOf(null), part.tasks - picked.length, mix));
      picked.sort((a, b) => examLevelOf(a) - examLevelOf(b));
      const weights = index === 0 ? { 1: 1, 2: 2, 3: 3 } : { 1: 3, 2: 4, 3: 5 };
      return {
        tasks: picked,
        points: assignExamPoints(picked, part.points || 0, weights),
        minutes: part.minutes || 0,
        calc: Boolean(part.calc),
        maxPoints: picked.length ? part.points || 0 : 0
      };
    });
    return parts;
  };

  /* Итог экзамена по баллам. correct — Set id верных задач. Порог — 20 %. */
  const scoreExam = (parts = [], correct = new Set(), passPercent = 20) => {
    const percentOf = (points, max) => (max ? Math.round((points / max) * 100) : 0);
    const byPart = (Array.isArray(parts) ? parts : []).map(part => {
      const ids = part.ids || (part.tasks || []).map(task => task.id);
      const points = ids.reduce((sum, id, i) => sum + (correct.has(id) ? Number(part.points?.[i]) || 0 : 0), 0);
      const max = (part.points || []).reduce((sum, value) => sum + (Number(value) || 0), 0);
      return { points, max, percent: percentOf(points, max) };
    });
    const points = byPart.reduce((sum, part) => sum + part.points, 0);
    const max = byPart.reduce((sum, part) => sum + part.max, 0);
    const percent = percentOf(points, max);
    return { points, max, percent, passed: percent >= passPercent, parts: byPart };
  };

  /* Вариант экзамена: только задачи с автопроверкой, по одной из темы за
     круг — чтобы вариант покрывал весь уровень, а не одну тему, — с долей
     сложности как в настоящем экзамене: 40 % простых, 40 % средних, 20 %
     сложных. Порядок — от простых к сложным. Темы кончились раньше, чем
     набралось задач, — второй круг по тем же темам. */
  const selectExamTasks = (tasks = [], { count = 12, random = Math.random } = {}) => {
    const level = task => {
      const weight = getDifficultyWeight(task.difficulty);
      return weight === 1 ? 1 : weight >= 3 ? 3 : 2;
    };
    const pool = shuffleArray(
      (Array.isArray(tasks) ? tasks : []).filter(task => isTaskAutoCheckable(task.answer_latex, task.answer_check)),
      random
    );
    const need = { 1: Math.round(count * 0.4), 3: Math.round(count * 0.2) };
    need[2] = count - need[1] - need[3];

    const byTopic = new Map();
    for (const task of pool) {
      if (!byTopic.has(task.topic_id)) byTopic.set(task.topic_id, []);
      byTopic.get(task.topic_id).push(task);
    }
    const picked = [];
    while (picked.length < count) {
      let added = false;
      for (const list of byTopic.values()) {
        if (picked.length >= count) break;
        if (!list.length) continue;
        const wanted = list.findIndex(task => need[level(task)] > 0);
        const [task] = list.splice(wanted >= 0 ? wanted : 0, 1);
        need[level(task)] -= 1;
        picked.push(task);
        added = true;
      }
      if (!added) break;
    }
    return picked.sort((a, b) => level(a) - level(b));
  };

  /* ── Собранный вариант ────────────────────────────────────────────
     Вариант, составленный в админке: задачи идут в заданном порядке —
     сперва по частям, внутри части по позиции. Снятая с публикации или
     удалённая задача вариант не ломает: её просто нет в выдаче. */
  /* Варианты одной контрольной: составленные работы «…-a», «…-b», «…-c»
     с «(A variants)» / «(вариант A)» в названии — это одна работа в трёх
     вариантах. Группа: общий slug без буквы, название без варианта и без
     «Kontroldarbs:» в начале, варианты по букве. titleOf — название на
     языке страницы. Порядок групп — как у первой работы группы. */
  const PAPER_VARIANT_SLUG = /-([a-z])$/;
  const PAPER_VARIANT_TITLE = /\s*\((?:([A-ZĀ-Ž])\s+variants|вариант\s+([A-ZА-Я]))\)\s*$/i;
  const PAPER_KIND_PREFIX = /^\s*(?:kontroldarbs|контрольная(?:\s+работа)?)\s*:\s*/i;
  // «(вариант А)» в русской раскладке — кириллица; в slug буква латинская.
  const CYRILLIC_TO_LATIN = { А: 'A', В: 'B', С: 'C', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', Т: 'T', Х: 'X' };
  const paperVariantLetter = (title = '') => {
    const byTitle = PAPER_VARIANT_TITLE.exec(String(title || ''));
    if (!byTitle) return '';
    const letter = String(byTitle[1] || byTitle[2]).toUpperCase();
    return CYRILLIC_TO_LATIN[letter] || letter;
  };
  const groupPaperVariants = (papers = [], titleOf = paper => paper?.title || '') => {
    const groups = new Map();
    (papers || []).forEach(paper => {
      if (!paper || !paper.slug) return;
      const title = String(titleOf(paper) || '');
      const letter = paperVariantLetter(title);
      const slugMatch = PAPER_VARIANT_SLUG.exec(paper.slug);
      // Вариант — только когда и название, и slug говорят одну букву: «…-a» без «(A variants)» — просто slug.
      const variant = letter && slugMatch && slugMatch[1].toUpperCase() === letter ? letter : '';
      const key = variant ? paper.slug.replace(PAPER_VARIANT_SLUG, '') : paper.slug;
      // Букву из названия убираем, только если вариант распознан: иначе три карточки вышли бы одинаковыми.
      const base = (variant ? title.replace(PAPER_VARIANT_TITLE, '') : title).replace(PAPER_KIND_PREFIX, '').trim() || title;
      if (!groups.has(key)) groups.set(key, { key, title: base, variants: [] });
      groups.get(key).variants.push({ paper, variant });
    });
    groups.forEach(group => group.variants.sort((a, b) => a.variant.localeCompare(b.variant)));
    return [...groups.values()];
  };

  const orderPaperTasks = (items = [], tasks = []) => {
    const byId = new Map((Array.isArray(tasks) ? tasks : []).map(task => [Number(task.id), task]));
    return (Array.isArray(items) ? items : [])
      .slice()
      .sort((a, b) =>
        (Number(a.part) || 1) - (Number(b.part) || 1)
        || (Number(a.position) || 0) - (Number(b.position) || 0)
        || Number(a.task_id) - Number(b.task_id))
      .map(item => {
        const task = byId.get(Number(item.task_id));
        return task ? { ...task, paperPart: Number(item.part) || 1 } : null;
      })
      .filter(Boolean);
  };

  /* Время варианта: сумма частей, если они заданы, иначе поле minutes.
     Часть без времени в сумму не идёт — иначе опечатка в одной части
     молча укоротила бы всю работу. */
  const paperMinutes = paper => {
    const parts = Array.isArray(paper?.parts) ? paper.parts : [];
    const sum = parts.reduce((total, part) => total + Math.max(0, Number(part?.minutes) || 0), 0);
    return sum > 0 ? sum : Math.max(1, Number(paper?.minutes) || 40);
  };

  /* Честный режим контрольной и экзамена (без DOM). leave() — ученик ушёл
     со страницы; back() — вернулся: это нарушение, и решение блокируется
     на lockMs с момента возвращения, а не ухода — иначе долгий уход прошёл
     бы без последствий. strike() — нарушение на месте (PrintScreen).
     Блокировку не укорачивает новое нарушение, только продлевает. */
  const createFocusGuard = ({ lockMs = 60 * 1000, now = () => Date.now() } = {}) => {
    let away = false;
    let lockedUntil = 0;
    let violations = 0;
    const lock = () => {
      violations += 1;
      lockedUntil = Math.max(lockedUntil, now() + lockMs);
    };
    return {
      leave() { away = true; },
      back() {
        if (!away) return false;
        away = false;
        lock();
        return true;
      },
      strike() { lock(); },
      remaining: () => Math.max(0, lockedUntil - now()),
      get violations() { return violations; },
      get lockedUntil() { return lockedUntil; },
      restore({ lockedUntil: until = 0, violations: count = 0 } = {}) {
        away = false;
        lockedUntil = Number(until) || 0;
        violations = Number(count) || 0;
      }
    };
  };

  /* Инициализация UI экзаменационного таймера в DOM */
  const initExamTimerUi = (root = (typeof document !== 'undefined' ? document : null)) => {
    if (!root) return null;
    const btn = root.querySelector('#exam-timer-btn');
    const dropdown = root.querySelector('#timer-dropdown');
    if (!btn || !dropdown) return null;

    const display = root.querySelector('#timer-display');
    const bigDisplay = root.querySelector('#timer-big-display');
    const toggleBtn = root.querySelector('#timer-toggle-btn');
    const resetBtn = root.querySelector('#timer-reset-btn');
    const closeBtn = root.querySelector('#timer-close-btn');
    const presetBtns = root.querySelectorAll('.timer-preset-btn');

    const timer = createExamTimer({ initialSeconds: 0 });

    const updateDisplay = () => {
      const str = formatTimerDisplay(timer.seconds);
      if (display) display.textContent = str;
      if (bigDisplay) bigDisplay.textContent = str;
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.hidden = !dropdown.hidden;
    });

    closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.hidden = true;
    });

    root.addEventListener('click', (e) => {
      if (!e.target.closest('#exam-timer-wrap')) {
        dropdown.hidden = true;
      }
    });

    presetBtns.forEach(pBtn => {
      pBtn.addEventListener('click', () => {
        presetBtns.forEach(b => b.classList.remove('active'));
        pBtn.classList.add('active');
        const sec = Number(pBtn.dataset.timerSeconds) || 0;
        timer.setSeconds(sec);
        updateDisplay();
      });
    });

    toggleBtn?.addEventListener('click', () => {
      if (timer.isRunning) timer.pause();
      else timer.start();
    });

    resetBtn?.addEventListener('click', () => {
      timer.reset();
      updateDisplay();
    });

    timer.on((event, state) => {
      const tr = (typeof window !== 'undefined' && window.MathTasks?.t) || (k => k);
      if (event === 'start') {
        btn.classList.add('running');
        btn.classList.remove('warning');
        if (toggleBtn) toggleBtn.textContent = tr('timer_pause');
      } else if (event === 'pause') {
        btn.classList.remove('running');
        if (toggleBtn) toggleBtn.textContent = tr('timer_start');
      } else if (event === 'reset') {
        btn.classList.remove('running', 'warning');
        if (toggleBtn) toggleBtn.textContent = tr('timer_start');
      } else if (event === 'tick') {
        if (state.initialSeconds > 0 && state.seconds <= 60 && state.seconds > 0) {
          btn.classList.add('warning');
        } else {
          btn.classList.remove('warning');
        }
        updateDisplay();
      } else if (event === 'finish') {
        btn.classList.remove('running');
        btn.classList.add('warning');
        if (toggleBtn) toggleBtn.textContent = tr('timer_start');
        updateDisplay();
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(587.33, ctx.currentTime);
            gain.gain.setValueAtTime(0.2, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8);
            osc.start();
            osc.stop(ctx.currentTime + 0.8);
          }
        } catch {}
      }
    });

    updateDisplay();
    return timer;
  };

  /* ── Разбор импорта до записи в базу ──────────────────────────────
     Для каждой строки файла: нашлась ли тема и подтема или они будут
     созданы, нет ли дубля — среди задач базы или выше в том же файле, —
     разбираются ли формулы, известны ли теги. Тему и подтему ищет теми же
     правилами, что и сам импорт, поэтому предпросмотр совпадает с
     результатом. Ничего не пишет. Статус строки: ok — импортируется,
     bad — ошибка, dup — дубликат; bad и dup пропускаются. */
  const importDupKey = value => String(value || '').toLowerCase().replace(/\s+/g, '');
  const IMPORT_FORMULA_FIELDS = [
    ['condition_latex', 'условии'], ['answer_latex', 'ответе'], ['solution_latex', 'решении'], ['hint_latex', 'подсказке'],
    ['condition_latex_lv', 'условии LV'], ['answer_latex_lv', 'ответе LV'], ['solution_latex_lv', 'решении LV'], ['hint_latex_lv', 'подсказке LV']
  ];
  const analyzeImportRows = (items = [], ctx = {}) => {
    const { topics = [], subtopics = [], existingConditions = [], tags = null, checkFormula = () => ({ ok: true }) } = ctx;
    const low = value => String(value || '').trim().toLowerCase();
    const existing = new Map();
    for (const row of existingConditions) {
      const key = importDupKey(row.condition_latex);
      if (key && !existing.has(key)) existing.set(key, row.id);
    }
    const seen = new Map();
    const rows = items.map((raw, index) => {
      const item = raw || {};
      const n = index + 1;
      const problems = [];
      const notes = [];
      const cond = String(item.condition_latex || '').trim();
      if (!cond) problems.push({ level: 'bad', text: 'нет условия' });
      /* Без названия админка раньше подставляла «Задача №N» — так в базе
         оказались 284 заглушки. Теперь такую строку не пускаем. */
      const itemTitle = String(item.title || '').trim();
      if (!itemTitle) problems.push({ level: 'bad', text: 'нет названия (title)' });
      else if (isGenericTaskTitle(itemTitle)) problems.push({ level: 'bad', text: `название-заглушка «${itemTitle}»` });

      const needle = low(item.topic_title);
      const needleLv = low(item.topic_title_lv);
      let topic = item.topic_id ? topics.find(t => String(t.id) === String(item.topic_id)) || null : null;
      if (!topic && (needle || needleLv)) {
        topic = topics.find(t =>
          (needle && low(t.title) === needle) || (needleLv && low(t.title_lv) === needleLv) ||
          (needle && low(t.title_lv) === needle) || (needleLv && low(t.title) === needleLv)) || null;
      }
      // Новую тему импорт заводит только по русскому названию.
      const topicIsNew = !topic && Boolean(needle);
      let newTopicKey = null;
      if (topicIsNew) {
        newTopicKey = needle;
        notes.push('новая тема');
      } else if (!topic && needleLv) {
        problems.push({ level: 'bad', text: `тема «${String(item.topic_title_lv).trim()}» не найдена` });
      } else if (!topic) {
        problems.push({ level: 'bad', text: 'не указана тема' });
      }

      const code = String(item.subtopic_code || '').trim();
      const subNeedle = low(item.subtopic_title);
      const subNeedleLv = low(item.subtopic_title_lv);
      let subtopic = null;
      let newSubtopicKey = null;
      if (code || subNeedle || subNeedleLv) {
        const pool = topic ? subtopics.filter(s => String(s.topic_id) === String(topic.id)) : (topicIsNew ? [] : subtopics);
        subtopic = pool.find(s => code && String(s.code || '').trim() === code)
          || pool.find(s => (subNeedle && low(s.title) === subNeedle) || (subNeedleLv && low(s.title_lv) === subNeedleLv))
          || null;
        // Подтему импорт заводит, если есть её номер или русское название.
        if (!subtopic && (topic || topicIsNew) && (code || subNeedle)) {
          newSubtopicKey = `${topic ? topic.id : needle}::${code || subNeedle}`;
          notes.push(`новая подтема ${code || String(item.subtopic_title).trim()}`);
        } else if (!subtopic) {
          notes.push('подтема не найдена — задача ляжет в тему');
        }
      }

      const broken = IMPORT_FORMULA_FIELDS.find(([key]) => item[key] && !checkFormula(String(item[key])).ok);
      if (broken) problems.push({ level: 'bad', text: `сломана формула в ${broken[1]}` });

      if (cond) {
        const key = importDupKey(cond);
        if (existing.has(key)) {
          problems.push({ level: 'dup', text: `уже есть в базе — задача #${existing.get(key)}` });
        } else if (seen.has(key)) {
          problems.push({ level: 'dup', text: `повтор строки ${seen.get(key)}` });
        } else if (!problems.some(p => p.level === 'bad')) {
          // Строка с ошибкой не импортируется — её копия ниже дублем не считается.
          seen.set(key, n);
        }
      }

      if (tags && Array.isArray(item.tags)) {
        const unknown = item.tags.map(low).filter(Boolean)
          .filter(tag => !tags.some(t => low(t.slug) === tag || low(t.title) === tag || low(t.title_lv) === tag));
        if (unknown.length) notes.push(`неизвестные теги: ${unknown.join(', ')}`);
      }
      if (cond && !String(item.condition_latex_lv || '').trim()) notes.push('без перевода LV');

      const status = problems.some(p => p.level === 'bad') ? 'bad' : problems.length ? 'dup' : 'ok';
      return {
        n, item, status, problems, notes, topic, topicIsNew, subtopic,
        topicTitle: topic ? topic.title : String(item.topic_title || item.topic_title_lv || '').trim(),
        grade: item.grade ?? topic?.grade ?? null,
        newTopicKey, newSubtopicKey
      };
    });
    // Новые темы и подтемы считаем только по строкам, которые будут импортированы.
    const counts = { ok: 0, bad: 0, dup: 0 };
    const newTopics = new Set();
    const newSubtopics = new Set();
    for (const row of rows) {
      counts[row.status]++;
      if (row.status !== 'ok') continue;
      if (row.newTopicKey) newTopics.add(row.newTopicKey);
      if (row.newSubtopicKey) newSubtopics.add(row.newSubtopicKey);
    }
    return { rows, counts, newTopics: newTopics.size, newSubtopics: newSubtopics.size };
  };

  /* ── LaTeX → обычный текст ─────────────────────────────────────────
     Нужен там, где формулы не рисуются: превью ссылки в мессенджере,
     описание страницы для поисковика, текстовая версия страницы из
     воркера. Раньше жил в воркере; перенесён сюда, чтобы описание задачи
     в приложении и на сервере совпадало. Команды не вырезаются, а
     переводятся в символы: иначе «S = \pi r^2» становилось «S = r2». */
  const LATEX_SYMBOLS = {
    pi: 'π', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', varphi: 'φ', phi: 'φ',
    lambda: 'λ', mu: 'μ', sigma: 'σ', omega: 'ω', theta: 'θ',
    cdot: '·', times: '×', div: ':', pm: '±', mp: '∓',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈',
    infty: '∞', circ: '°', degree: '°', angle: '∠', triangle: '△', perp: '⊥', parallel: '∥',
    in: '∈', notin: '∉', cup: '∪', cap: '∩', emptyset: '∅', to: '→', Rightarrow: '⇒'
  };
  const SUPERSCRIPTS = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '°': '°' };
  const SUBSCRIPTS = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };

  // Перевод строки целиком или null, если хоть одного символа в таблице нет.
  const mapAllChars = (text, table) => [...text].every(c => Object.hasOwn(table, c))
    ? [...text].map(c => table[c]).join('') : null;
  // Короткий аргумент корня и дроби пишется без скобок (√16, 1/2), выражение — в скобках.
  const wrapPlain = text => (/^[^\s+\-−*\/:=<>·×]+$/.test(text) ? text : `(${text})`);
  // Знаки, которые стоят вплотную к следующей букве: «∠A», а не «∠ A».
  const PREFIX_SYMBOLS = new Set(['angle', 'triangle']);

  const latexToPlainText = (latex = '', maxLength = 200) => String(latex || '')
    .replace(/\\(begin|end)\{[^}]*\}/g, ' ')
    .replace(/\\([a-zA-Z]+)(\s*)/g, (match, name, space) => {
      if (!Object.hasOwn(LATEX_SYMBOLS, name)) return match;
      return LATEX_SYMBOLS[name] + (PREFIX_SYMBOLS.has(name) ? '' : space);
    })
    .replace(/\^\{([^{}]*)\}|\^([^\s{}\\])/g, (match, group, single) => {
      const text = group ?? single;
      return mapAllChars(text, SUPERSCRIPTS) ?? (text.length > 1 ? `^(${text})` : `^${text}`);
    })
    .replace(/_\{([^{}]*)\}|_([^\s{}\\])/g, (match, group, single) => {
      const text = group ?? single;
      return mapAllChars(text, SUBSCRIPTS) ?? (text.length > 1 ? `_(${text})` : `_${text}`);
    })
    .replace(/\\(text|textbf|textit|mathrm)\{([^}]+)\}/g, '$2')
    .replace(/\\sqrt\[([^\]]+)\]\{([^}]+)\}/g, (match, n, body) => `${mapAllChars(n, SUPERSCRIPTS) ?? n}√${wrapPlain(body)}`)
    .replace(/\\sqrt\{([^}]+)\}/g, (match, body) => `√${wrapPlain(body)}`)
    .replace(/\\[dt]?frac\{([^}]+)\}\{([^}]+)\}/g, (match, a, b) => `${wrapPlain(a)}/${wrapPlain(b)}`)
    .replace(/\\\\|\\[,;:! ]/g, ' ')
    .replace(/\\([{}%&#])/g, '$1')
    .replace(/\\[a-zA-Z]+/g, ' ')
    .replace(/[${}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);

  /* Описание страницы задачи для поисковика: номер и начало условия.
     Прежнее «Задача №3: условие, ответ и подробное решение» было
     одинаковым у сотен страниц. Ограничение — около 155 символов: длиннее
     поисковик всё равно обрежет. Этим же текстом пользуются и приложение,
     и воркер — после загрузки скриптов описание не меняется. */
  const taskDescription = ({ condition = '', number = null, topicTitle = '', lang = 'ru' } = {}) => {
    const lv = lang === 'lv';
    const word = lv ? 'Uzdevums' : 'Задача';
    const head = number ? `${word} №${number}` : word;
    const text = latexToPlainText(condition, 400);
    if (!text) {
      const topicPart = topicTitle ? (lv ? ` Tēma «${topicTitle}».` : ` Тема «${topicTitle}».`) : '';
      return `${head}: ${lv ? 'nosacījums, atbilde un detalizēts risinājums' : 'условие, ответ и подробное решение'}.${topicPart}`;
    }
    const tail = lv ? 'Ar atbildi un risinājumu.' : 'С ответом и разбором решения.';
    const room = 155 - head.length - tail.length - 3;
    // Обрезаем по слову и снимаем знак в конце: иначе выходило «…от точки A.…».
    const short = text.length > room
      ? `${text.slice(0, room).replace(/\s+\S*$/, '').replace(/[\s.,;:!?…—–-]+$/, '')}…`
      : text;
    return `${head}. ${short} ${tail}`;
  };

  /* ── Проверки готовности задачи (полоса в редакторе админки) ───────
     Сверяют поля между собой — то, чего не видно, когда смотришь на
     каждое поле отдельно: ответ на двух языках, ответ и решение,
     подсказка и ответ. Сверка идёт по числам: слова на двух языках
     разные, а числа в ответе, решении и переводе обязаны совпадать. */

  /* Числа текста. Дробь «1/2» — одно число 0,5; с withParts к нему
     добавляются и 1, 2 (так в решении ищется ответ, записанный иначе).
     Показатели степени («см²») в числа не попадают: они уходят в
     надстрочные цифры. Знак не учитывается: «5-3» не должно давать −3. */
  const numberValues = (text, { withParts = false } = {}) => {
    let plain = latexToPlainText(text, 100000)
      .replace(/(\d)[\s ](?=\d{3}(?!\d))/g, '$1')
      .replace(/(\d),(\d)/g, '$1.$2');
    const values = [];
    plain = plain.replace(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/g, (m, a, b) => {
      if (Number(b) !== 0) values.push(Number(a) / Number(b));
      if (withParts) values.push(Number(a), Number(b));
      return ' ';
    });
    for (const m of plain.match(/\d+(?:\.\d+)?/g) || []) values.push(Number(m));
    return values;
  };
  const sameNumber = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));

  // Ответы на двух языках с разными числами — почти наверняка ошибка перевода.
  const answersDisagree = (answerRu, answerLv) => {
    if (!String(answerRu || '').trim() || !String(answerLv || '').trim()) return false;
    const a = numberValues(answerRu).sort((x, y) => x - y);
    const b = numberValues(answerLv).sort((x, y) => x - y);
    return a.length !== b.length || a.some((value, i) => !sameNumber(value, b[i]));
  };

  // Числа ответа, которых нет в решении: решение должно приходить к ответу.
  const missingAnswerNumbers = (answer, solution) => {
    if (!String(answer || '').trim() || !String(solution || '').trim()) return [];
    const pool = numberValues(solution, { withParts: true });
    const missing = numberValues(answer).filter(value => !pool.some(p => sameNumber(p, value)));
    return [...new Set(missing)];
  };

  /* Подсказка выдаёт ответ, если в ней уже записан результат — все числа
     ответа стоят после «=» или «≈». «Разделите обе части на 4» при ответе
     4 подсказкой остаётся: там 4 — не результат. */
  const hintRevealsAnswer = (answer, hint) => {
    const values = numberValues(answer);
    if (!values.length || !String(hint || '').trim()) return false;
    const plain = latexToPlainText(hint, 100000)
      .replace(/(\d)[\s ](?=\d{3}(?!\d))/g, '$1')
      .replace(/(\d),(\d)/g, '$1.$2');
    const stated = [];
    /* Результат — число, на котором выражение кончается. «= 4 ± 4√3 + 3»
       это не ответ 4, а начало выражения: после числа идёт знак действия. */
    const result = /[=≈]\s*-?(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?(?!\s*[±∓+\-−*/·×:^√(\d\p{L}])/gu;
    for (const m of plain.matchAll(result)) {
      stated.push(m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1]));
    }
    return values.every(value => stated.some(s => sameNumber(s, value)));
  };

  /* ── Прогресс ученика для профиля ──────────────────────────────────
     Весь прогресс лежит в браузере. Профиль переносит его между
     устройствами: снимок нужных ключей уходит на сервер, а при встрече
     двух снимков — телефон и ноутбук — они сливаются по правилам ключа:
     решённое складывается, счётчики берутся по максимуму, журнал
     объединяется по записям. Тема, язык, открытая сессия экзамена и
     блокировка контрольной — не прогресс и не синхронизируются. */
  const PROGRESS_KEYS = [
    'math-tasks:solved', 'math-tasks:favorites', 'math-tasks:activity', 'math-tasks:journal',
    'math-tasks:wrong-attempts', 'math-tasks:last-place', 'math-tasks:control-works',
    'math-tasks:exam-results', 'math-tasks:lessons', 'math-tasks:duel-history',
    'math-tasks:duel-stats', 'math-tasks:achievements',
    'math-tasks:trainer-mistakes', 'math-tasks:trainer-days',
    'math-tasks:favorites-changes', 'math-tasks:trainer-mistakes-changes'
  ];
  const PROGRESS_PREFIXES = ['math-tasks:trainer-record:'];
  const isProgressKey = key => PROGRESS_KEYS.includes(key) || PROGRESS_PREFIXES.some(prefix => String(key).startsWith(prefix));

  const collectProgress = storage => {
    const data = {};
    if (!storage) return data;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!isProgressKey(key)) continue;
      try { data[key] = JSON.parse(storage.getItem(key)); } catch {}
    }
    return data;
  };

  const applyProgress = (storage, data) => {
    if (!storage || !data || typeof data !== 'object') return;
    for (const [key, value] of Object.entries(data)) {
      if (!isProgressKey(key) || value === undefined) continue;
      try { storage.setItem(key, JSON.stringify(value)); } catch {}
    }
  };

  const isPlainObject = value => value && typeof value === 'object' && !Array.isArray(value);
  const unionBy = (a, b, keyOf) => {
    const seen = new Set();
    const out = [];
    for (const item of [...a, ...b]) {
      const key = keyOf(item);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  };
  const maxPerKey = (a, b) => {
    const out = { ...a };
    for (const [key, value] of Object.entries(b)) {
      out[key] = Math.max(Number(out[key]) || 0, Number(value) || 0);
    }
    return out;
  };

  /* Списки, из которых убирают, — избранное и работа над ошибками
     тренажёра. Одно объединение вернуло бы убранное с другого устройства,
     поэтому у такого списка есть журнал: { ключ элемента: ±время }, плюс —
     добавлен, минус — убран; побеждает более поздняя запись. Журнал ведут не
     страницы, а синхронизация (noteListChanges): она сравнивает список с
     тем, каким он был после её прошлого слияния на этом устройстве. */
  const LIST_JOURNALS = [
    { list: 'math-tasks:favorites', changes: 'math-tasks:favorites-changes', keyOf: item => item },
    { list: 'math-tasks:trainer-mistakes', changes: 'math-tasks:trainer-mistakes-changes', keyOf: item => item?.latex, max: 60 }
  ];
  const JOURNAL_MAX = 400;

  const listKeys = (list, keyOf) => (Array.isArray(list)
    ? list.map(keyOf).filter(key => key !== undefined && key !== null && key !== '').map(String)
    : []);

  // Самые давние записи журнала отпадают: их исход давно разошёлся по устройствам.
  const trimJournal = journal => {
    const entries = Object.entries(journal);
    if (entries.length <= JOURNAL_MAX) return journal;
    return Object.fromEntries(entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, JOURNAL_MAX));
  };

  const mergeJournals = (a, b) => {
    const out = { ...a };
    for (const [key, value] of Object.entries(b)) {
      const at = Number(value) || 0;
      if (!(key in out) || Math.abs(at) > Math.abs(Number(out[key]) || 0)) out[key] = at;
    }
    return trimJournal(out);
  };

  /* Что изменилось в списках с прошлой синхронизации: пропавшее — убрано,
     новое — добавлено. base — ключи списков после прошлого слияния
     (syncBaseOf). Без него (первая синхронизация устройства) сравнивать не
     с чем, и журнал не трогаем. */
  const noteListChanges = (local = {}, base = null, at = Date.now()) => {
    const out = { ...local };
    for (const { list, changes, keyOf } of LIST_JOURNALS) {
      if (!Array.isArray(base?.[list])) continue;
      const before = new Set(base[list].map(String));
      const now = new Set(listKeys(local[list], keyOf));
      const journal = isPlainObject(local[changes]) ? { ...local[changes] } : {};
      let changed = false;
      for (const key of before) if (!now.has(key)) { journal[key] = -at; changed = true; }
      for (const key of now) if (!before.has(key)) { journal[key] = at; changed = true; }
      if (changed) out[changes] = trimJournal(journal);
    }
    return out;
  };

  const syncBaseOf = data => Object.fromEntries(LIST_JOURNALS.map(({ list, keyOf }) => [list, listKeys(data?.[list], keyOf)]));

  /* Убранное по журналу выпадает из списка. Элемент без записи в журнале
     (со старого устройства) считается добавленным в момент 0 — любое
     удаление его перебивает. Очередь ошибок идёт по времени добавления и не
     длиннее своего предела, как в trainer.js (rememberMistake). */
  const applyJournals = data => {
    for (const { list, changes, keyOf, max } of LIST_JOURNALS) {
      if (!Array.isArray(data[list]) || !isPlainObject(data[changes])) continue;
      const journal = data[changes];
      const stamp = item => Number(journal[String(keyOf(item))]) || 0;
      let items = data[list].filter(item => stamp(item) >= 0);
      if (max) {
        items = items.map((item, index) => [item, index])
          .sort((x, y) => stamp(x[0]) - stamp(y[0]) || x[1] - y[1])
          .map(([item]) => item)
          .slice(-max);
      }
      data[list] = items;
    }
    return data;
  };

  const mergeProgressValue = (key, local, remote) => {
    if (remote === undefined || remote === null) return local;
    if (local === undefined || local === null) return remote;
    switch (key) {
      case 'math-tasks:solved':
      case 'math-tasks:favorites':
        return Array.isArray(local) && Array.isArray(remote) ? unionBy(local, remote, item => String(item)) : local;
      case 'math-tasks:activity':
      case 'math-tasks:trainer-days':
      case 'math-tasks:wrong-attempts':
      case 'math-tasks:duel-stats':
        return isPlainObject(local) && isPlainObject(remote) ? maxPerKey(local, remote) : local;
      case 'math-tasks:favorites-changes':
      case 'math-tasks:trainer-mistakes-changes':
        return isPlainObject(local) && isPlainObject(remote) ? mergeJournals(local, remote) : local;
      case 'math-tasks:trainer-mistakes':
        return Array.isArray(local) && Array.isArray(remote) ? unionBy(local, remote, item => String(item?.latex)) : local;
      // Значок получен — навсегда; дата — самая ранняя из двух устройств.
      case 'math-tasks:achievements': {
        if (!isPlainObject(local) || !isPlainObject(remote)) return local;
        const out = { ...remote, ...local };
        for (const [id, at] of Object.entries(remote)) {
          if (Number(at) && Number(local[id])) out[id] = Math.min(Number(at), Number(local[id]));
        }
        return out;
      }
      case 'math-tasks:journal':
        return Array.isArray(local) && Array.isArray(remote)
          ? unionBy(local, remote, item => `${item?.id}:${item?.at}`)
            .sort((x, y) => (Number(x?.at) || 0) - (Number(y?.at) || 0))
            .slice(-300)
          : local;
      case 'math-tasks:last-place':
        return (Number(remote?.at) || 0) > (Number(local?.at) || 0) ? remote : local;
      case 'math-tasks:lessons': {
        if (!isPlainObject(local) || !isPlainObject(remote)) return local;
        const out = { ...local };
        for (const [slug, state] of Object.entries(remote)) {
          const mine = out[slug];
          out[slug] = !mine ? state : {
            step: Math.max(Number(mine.step) || 1, Number(state?.step) || 1),
            done: Boolean(mine.done || state?.done),
            at: Math.max(Number(mine.at) || 0, Number(state?.at) || 0)
          };
        }
        return out;
      }
      case 'math-tasks:duel-history':
        return Array.isArray(local) && Array.isArray(remote)
          ? unionBy(local, remote, item => `${item?.seed}:${item?.role}`)
            .sort((x, y) => (Number(y?.at) || 0) - (Number(x?.at) || 0))
            .slice(0, 20)
          : local;
      default:
        if (String(key).startsWith('math-tasks:trainer-record:')) {
          return Math.max(Number(local) || 0, Number(remote) || 0);
        }
        // Результаты контрольных и экзаменов: объединяем, при споре — это устройство.
        if (isPlainObject(local) && isPlainObject(remote)) return { ...remote, ...local };
        if (Array.isArray(local) && Array.isArray(remote)) return unionBy(local, remote, item => JSON.stringify(item)).slice(0, 60);
        return local;
    }
  };

  const mergeProgress = (local = {}, remote = {}) => {
    const out = {};
    for (const key of new Set([...Object.keys(local || {}), ...Object.keys(remote || {})])) {
      if (!isProgressKey(key)) continue;
      out[key] = mergeProgressValue(key, local?.[key], remote?.[key]);
    }
    return applyJournals(out);
  };

  /* Когда ник профиля можно сменить снова (миграция 031: не чаще раза в
     3 месяца). null — можно сейчас: ник ещё не меняли или срок прошёл.
     Решает сервер (rename_profile); здесь — только подпись в карточке. */
  const nickChangeAvailableAt = (changedAt, now = Date.now(), months = 3) => {
    if (!changedAt) return null;
    const changed = new Date(changedAt);
    if (Number.isNaN(changed.getTime())) return null;
    const next = new Date(changed.getTime());
    next.setUTCMonth(next.getUTCMonth() + months); // как interval в базе — по UTC, без перехода на зимнее время
    return next.getTime() > now ? next : null;
  };

  // Стабильная подпись снимка: отправляем на сервер, только если что-то поменялось.
  const progressSignature = data => {
    const keys = Object.keys(data || {}).sort();
    return JSON.stringify(keys.map(key => [key, data[key]]));
  };

  /* ── Язык в адресе ─────────────────────────────────────────────────
     Латышская версия — на адресах без префикса (/topic/…), русская — на
     /ru/… (/ru/topic/…, главная — /ru/). У каждой страницы два адреса, и
     поисковик получает каждую версию отдельно, со ссылками друг на друга
     (hreflang). Файлы (PDF), /api, админка и отдельные страницы — тренажёр,
     экзамены, пробники, графопостроитель — префикса не получают: языковых
     версий по адресу у них нет. Cloudflare отдаёт эти страницы без
     расширения (/trainer), поэтому узнавать их по «.html» нельзя:
     /ru/trainer вернул бы оболочку приложения, то есть главную.
     До 27.09.2026 было наоборот: русский без префикса, латышский на /lv/…
     Старые /lv/… сервер переводит (301) на адрес без префикса; клиент
     тоже снимает /lv — на случай страницы, открытой из кеша. */
  const isRuPath = pathname => pathname === '/ru' || String(pathname || '').startsWith('/ru/');
  const isOldLvPath = pathname => pathname === '/lv' || String(pathname || '').startsWith('/lv/');
  const stripLangPath = pathname => (isRuPath(pathname) || isOldLvPath(pathname)
    ? (String(pathname).slice(3) || '/')
    : (pathname || '/'));
  const langOfPath = pathname => (isRuPath(pathname) ? 'ru' : 'lv');
  const PAGE_FILES = /^\/(?:api|admin|assets|formulas|trainer|exams|mock-exams|plotter|duel)(?:\/|$)/;
  const isLocalizablePath = pathname => typeof pathname === 'string'
    && pathname.startsWith('/') && !pathname.startsWith('//')
    && !/\.[a-z0-9]+$/i.test(pathname)
    && !PAGE_FILES.test(pathname);
  const toLangPath = (pathname, lang) => {
    const clean = stripLangPath(pathname);
    if (lang !== 'ru') return clean;
    return clean === '/' ? '/ru/' : `/ru${clean}`;
  };
  // Строка запроса и якорь сохраняются: язык меняется только у пути.
  const localizeHref = (href, lang) => {
    if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return href;
    const [, path, rest] = href.match(/^([^?#]*)(.*)$/);
    if (!isLocalizablePath(path)) return href;
    return toLangPath(path, lang) + rest;
  };

  /* Список тем для выпадающего списка в админке: сначала выбранный класс,
     потом остальные. Чужие классы не выбрасываем — у задачи класс бывает
     свой, отличный от класса темы, и такую тему всё равно надо найти. */
  const orderTopicsByGrade = (topics = [], grade = null, gradeOf = topic => topic.grade) => {
    const list = Array.isArray(topics) ? topics : [];
    if (grade === null || grade === undefined || grade === '') return { current: [], rest: [...list] };
    const mine = topic => String(gradeOf(topic) ?? '') === String(grade);
    return { current: list.filter(mine), rest: list.filter(topic => !mine(topic)) };
  };

  /* Подборка на печать: сколько задач в листе и сколько разных вариантов.
     Вариантов больше одного — каждому своя выборка, чтобы соседи по парте
     решали разное; задач в теме меньше запрошенного — берём сколько есть. */
  /* Кусок списка «с какой по какую»: номера — порядковые, как их видит
     учитель на экране. Пустое поле — от начала или до конца, перепутанные
     местами границы меняем сами, выход за края обрезаем. */
  const sliceTaskRange = (tasks = [], from = null, to = null) => {
    const list = Array.isArray(tasks) ? tasks : [];
    const num = value => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
    };
    let start = num(from);
    let end = num(to);
    if (start && end && start > end) [start, end] = [end, start];
    return list.slice(start ? start - 1 : 0, end ? Math.min(end, list.length) : list.length);
  };

  const PRINT_ORDERS = ['topic', 'shuffle', 'diff_asc', 'subtopic'];
  /* Части варианта экзамена (orderPaperTasks кладёт в задачу paperPart):
     [{ part, tasks }] в порядке следования. Без частей — одна группа. */
  const groupByPaperPart = (tasks = []) => {
    const groups = [];
    for (const task of Array.isArray(tasks) ? tasks : []) {
      if (!task) continue;
      const part = Number(task.paperPart) || null;
      const last = groups[groups.length - 1];
      if (last && last.part === part) last.tasks.push(task);
      else groups.push({ part, tasks: [task] });
    }
    return groups;
  };

  /* Печать готового набора (Н11): контрольная, экзамен, собранная работа.
     Задачи те же, что в работе: первый вариант — как в работе, остальные —
     перемешаны, но внутри своих частей, чтобы часть 1 оставалась частью 1. */
  const buildFixedPrintVariants = (tasks = [], { variants = 1, random = Math.random } = {}) => {
    const pool = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
    const sheets = Math.max(1, Math.min(9, Math.floor(variants) || 1));
    return Array.from({ length: sheets }, (unused, index) => (index === 0
      ? pool.slice()
      : groupByPaperPart(pool).flatMap(group => shuffleArray(group.tasks, random))));
  };

  const buildPrintVariants = (tasks = [], { count = 0, variants = 1, order = 'topic', random = Math.random, subtopics = [] } = {}) => {
    const pool = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
    const sheets = Math.max(1, Math.min(9, Math.floor(variants) || 1));
    const size = count > 0 ? Math.min(Math.floor(count), pool.length) : pool.length;
    if (!pool.length) return Array.from({ length: sheets }, () => []);
    const mode = PRINT_ORDERS.includes(order) ? order : 'topic';
    const place = new Map(pool.map((task, index) => [task, index]));

    return Array.from({ length: sheets }, (unused, index) => {
      /* Один лист «как в теме» — первые задачи по порядку: учителю привычнее.
         Во всех остальных случаях выборка случайная, иначе второй вариант
         повторил бы первый. */
      const sample = (mode === 'topic' && sheets === 1 && index === 0)
        ? pool.slice(0, size)
        : shuffleArray(pool, random).slice(0, size);
      if (mode === 'shuffle') return sample;
      /* Вся тема в нескольких вариантах: задачи у всех одни и те же, и
         различать листы может только порядок. */
      const wholeTopic = size === pool.length && sheets > 1;
      if (mode === 'topic') {
        return wholeTopic ? sample : [...sample].sort((a, b) => place.get(a) - place.get(b));
      }
      return sortTasks(sample, mode, { subtopics });
    });
  };

  const api = {
    orderTopicsByGrade,
    buildPrintVariants,
    groupByPaperPart,
    buildFixedPrintVariants,
    sliceTaskRange,
    makeSlug,
    buildTitlePrompt,
    normalizeDuelStats,
    newlyEarned,
    markEarned,
    nickChangeAvailableAt,
    suggestAnswerLabel,
    withAnswerLabel,
    answerLabelPlan,
    answerLabelOk,
    buildAnswerLabelPrompt,
    parseAnswerLabelSuggestion,
    parseTitleSuggestion,
    isRuPath,
    stripLangPath,
    langOfPath,
    isLocalizablePath,
    toLangPath,
    localizeHref,
    latexToPlainText,
    taskDescription,
    numberValues,
    answersDisagree,
    missingAnswerNumbers,
    hintRevealsAnswer,
    gradeSlug,
    PROGRESS_KEYS,
    isProgressKey,
    collectProgress,
    applyProgress,
    mergeProgress,
    noteListChanges,
    syncBaseOf,
    progressSignature,
    gradeNumber,
    importDupKey,
    sanitizeSearch,
    KATEX_DELIMITERS,
    normalizeLineBreaks,
    trimBlockBreaks,
    cleanMathExample,
    normalizeMathAnswer,
    parseFractionOrNumber,
    compareAnswers,
    isAnswerAutoCheckable,
    answerCheckVariants,
    isTaskAutoCheckable,
    checkTaskAnswer,
    searchStems,
    isGenericTaskTitle,
    numberMismatch,
    auditTask,
    taskIssues,
    drawingIssues,
    parseAnswerParts,
    answerLabelMarkup,
    conditionPrompt,
    answerFields,
    fractionAnswerKind,
    composeFraction,
    splitFraction,
    checkAnswerFields,
    answerUnitOf,
    localDateKey,
    computeStreak,
    buildActivityWeeks,
    buildProgressSummary,
    buildSubjectBreakdown,
    buildWeakSpots,
    normalizeJournal,
    summarizeSolveTime,
    accuracyTrend,
    latestPerTask,
    calcTopicProgress,
    formatTimerDisplay,
    getLocalizedText,
    formatTopicTitle,
    formatSubtopicCode,
    formatSubtopicSummary,
    maskLatexForTranslation,
    unmaskLatexAfterTranslation,
    parseMultiTopicJson,
    resolveDifficultyMix,
    CROSS_TAGS,
    getCrossTag,
    suggestTagsForTopic,
    isGradePamatskola,
    isGradeVidusskola,
    getTopicStage,
    normalizeTextKey,
    resolveSubject,
    extractCleanJson,
    safeParseJson,
    getDifficultyWeight,
    shuffleArray,
    sortTasks,
    isControlWorkTask,
    selectControlWorkTasks,
    calculateControlWorkGrade,
    createExamTimer,
    initExamTimerUi,
    EXAM_KINDS,
    orderPaperTasks,
    groupPaperVariants,
    paperMinutes,
    selectExamTasks,
    buildExamVariant,
    assignExamPoints,
    scoreExam,
    createFocusGuard,
    parseCsvRows,
    csvToTsv,
    parseCsvToTasks,
    parseTasksImport,
    unwrapModelAnswer,
    analyzeImportRows,
    exportTasksToCsv,
    sanitizeSvg,
    fetchAllRows,
    fetchByIdChunks,
    expandTaskIndex,
    buildTaskPrompt,
    TASK_PROMPT_COLUMNS,
    computeTaskRenumbering,
    planTaskNumbers,
    computeTopicRenumbering,
    computeSubtopicRenumbering
  };
  if (typeof globalThis !== 'undefined' && typeof globalThis.window !== 'undefined') {
    globalThis.window.MathTasksLib = api;
  }
  /* Воркер Cloudflare: там нет ни window, ни module, а esbuild не видит в
     этом файле модуля. Через globalThis функции достаются ему (worker/lib.js). */
  if (typeof globalThis !== 'undefined') globalThis.MathTasksLib = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
