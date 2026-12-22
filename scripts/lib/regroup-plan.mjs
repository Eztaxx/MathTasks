/* Перегруппировка Vispārīgais līmenis (grade 10): 7 прикладных тем → 14
 * математических (21.12.2026). Чистая логика без базы — её читают
 * scripts/regroup-visparigais.mjs и tests/regroup-visparigais.test.js.
 *
 * Подтемы не сливаются и не переименовываются: меняются тема, номер, код и
 * хвост слага (`…-10-5-6` → `…-10-6-1`). Семь старых тем (id 358–364) остаются
 * в базе с новыми названиями — у них ссылки работ, результаты контрольных и
 * «Продолжить» у учеников; семь создаются заново.
 *
 * Подтема опознаётся по id: код по ходу переноса меняется, а id — нет.
 */

/** Старый код → id подтемы (база на 21.12.2026). */
export const SUB_ID = {
  '10.1.1': 871, '10.1.2': 872, '10.1.3': 873, '10.1.4': 874, '10.1.5': 875, '10.1.6': 876,
  '10.1.7': 877, '10.1.8': 878, '10.1.9': 992, '10.1.10': 993, '10.1.11': 994, '10.1.12': 995,
  '10.2.1': 879, '10.2.2': 880, '10.2.3': 881, '10.2.4': 882, '10.2.5': 883, '10.2.6': 884,
  '10.2.7': 885, '10.2.8': 886, '10.2.9': 996, '10.2.10': 997, '10.2.11': 998, '10.2.12': 999,
  '10.3.1': 887, '10.3.2': 888, '10.3.3': 889, '10.3.4': 890, '10.3.5': 891, '10.3.6': 892,
  '10.3.7': 893, '10.3.8': 894, '10.3.9': 1000, '10.3.10': 1001, '10.3.11': 1002, '10.3.12': 1003,
  '10.4.1': 895, '10.4.2': 896, '10.4.3': 897, '10.4.4': 898, '10.4.5': 899, '10.4.6': 900,
  '10.4.7': 901, '10.4.8': 902, '10.4.9': 1004, '10.4.10': 1005, '10.4.11': 1006, '10.4.12': 1007,
  '10.5.1': 903, '10.5.2': 904, '10.5.3': 905, '10.5.4': 906, '10.5.5': 907, '10.5.6': 908,
  '10.5.7': 909, '10.5.8': 910, '10.5.9': 1008, '10.5.10': 1009, '10.5.11': 1010, '10.5.12': 1011,
  '10.6.1': 911, '10.6.2': 912, '10.6.3': 913, '10.6.4': 914, '10.6.5': 915, '10.6.6': 916,
  '10.6.7': 917, '10.6.8': 918, '10.6.9': 1012, '10.6.10': 1013, '10.6.11': 1014, '10.6.12': 1015,
  '10.6.13': 1016,
  '10.7.1': 919, '10.7.2': 920, '10.7.3': 921, '10.7.4': 922, '10.7.5': 923, '10.7.6': 924,
  '10.7.7': 925, '10.7.8': 926, '10.7.9': 1017, '10.7.10': 1018, '10.7.11': 1019, '10.7.12': 1020,
  '10.7.13': 1021,
};

/** Старые темы и их слаги до переноса. */
export const OLD_TOPICS = {
  358: 'visp-kopas-un-varbutiba',
  359: 'visp-statistikas-elementi',
  360: 'visp-skaitliskie-aprekini-dzives-darbiba',
  361: 'visp-plaknes-figuras-praktiskos-kontekstos',
  362: 'visp-funkcijas-ka-realu-situaciju-matematiskais-mod',
  363: 'visp-algebrisko-modelu-lietojums-realas-situacijas',
  364: 'visp-telpiski-kermeni-praktiskos-kontekstos',
};

/** Разделы (subjects.id): у старой темы разделы те же, что у аналога в Matemātika I. */
export const SUBJECT = { algebra: 1, statistika: 3, funkcijas: 15, stereometrija: 17, planimetrija: 28 };

/**
 * 14 тем по порядку. reuse — id старой темы, которая становится этой (иначе тема
 * создаётся). subs — старые коды подтем в новом порядке.
 */
export const TOPICS = [
  {
    reuse: null, slug: 'visp-kopas', subject: SUBJECT.statistika,
    title_lv: 'Kopas', title: 'Множества',
    description_lv: 'Kopa, elements un apakškopa, galīgas un bezgalīgas kopas, skaitļu kopas, darbības ar kopām, Eilera–Venna diagrammas.',
    description: 'Множество, элемент и подмножество, конечные и бесконечные множества, числовые множества, операции над множествами, диаграммы Эйлера–Венна.',
    subs: ['10.1.1', '10.1.2', '10.1.3', '10.1.4', '10.1.9'],
  },
  {
    reuse: 358, slug: 'visp-kombinatorika-un-varbutiba', subject: SUBJECT.statistika,
    title_lv: 'Kombinatorika un varbūtība', title: 'Комбинаторика и вероятность',
    description_lv: 'Saskaitīšanas un reizināšanas likums, pilnā pārlase, nejauši notikumi, biežums, statistiskā un klasiskā varbūtība, pretējais notikums.',
    description: 'Правила суммы и произведения, полный перебор, случайные события, частота, статистическая и классическая вероятность, противоположное событие.',
    subs: ['10.1.10', '10.1.11', '10.1.5', '10.1.6', '10.1.7', '10.1.8', '10.1.12'],
  },
  {
    reuse: 359, slug: 'visp-statistika', subject: SUBJECT.statistika,
    title_lv: 'Statistika', title: 'Статистика',
    description_lv: 'Ģenerālkopa un izlase, datu veidi, tabulas un diagrammas, centrālās tendences un izkliedes rādītāji, kvartiles, divu mainīgo sakarība, statistiskais pētījums.',
    description: 'Генеральная совокупность и выборка, виды данных, таблицы и диаграммы, меры центра и разброса, квартили, связь двух переменных, статистическое исследование.',
    subs: ['10.2.1', '10.2.2', '10.2.3', '10.2.4', '10.2.5', '10.2.6', '10.2.7', '10.2.8', '10.2.9', '10.2.10', '10.2.11', '10.2.12'],
  },
  {
    reuse: 360, slug: 'visp-skaitli-procenti-un-tuvinajumi', subject: SUBJECT.algebra,
    title_lv: 'Skaitļi, procenti un tuvinājumi', title: 'Числа, проценты и приближённые вычисления',
    description_lv: 'Darbības ar racionāliem skaitļiem, procenti un procentu punkti, attiecības un proporcijas, skaitļa standartforma, saliktie procenti, noapaļošana un mērvienības.',
    description: 'Действия с рациональными числами, проценты и процентные пункты, отношения и пропорции, стандартный вид числа, сложные проценты, округление и единицы измерения.',
    subs: ['10.3.1', '10.3.2', '10.3.3', '10.3.6', '10.3.8', '10.3.9'],
  },
  {
    reuse: null, slug: 'visp-pakapes-un-saknes', subject: SUBJECT.algebra,
    title_lv: 'Pakāpes un saknes', title: 'Степени и корни',
    description_lv: 'Pakāpe ar veselu un racionālu kāpinātāju, pakāpju īpašības, n-tās pakāpes sakne un darbības ar saknēm.',
    description: 'Степень с целым и рациональным показателем, свойства степеней, корень n-й степени и действия с корнями.',
    subs: ['10.3.4', '10.3.5', '10.3.10'],
  },
  {
    reuse: null, slug: 'visp-eksponentfunkcija-un-logaritms', subject: SUBJECT.funkcijas,
    title_lv: 'Eksponentfunkcija, eksponentvienādojumi un logaritms', title: 'Показательная функция, показательные уравнения и логарифм',
    description_lv: 'Eksponentfunkcija un tās grafiks, logaritma definīcija, eksponentvienādojumi, decimāllogaritms un logaritma lietojumi.',
    description: 'Показательная функция и её график, определение логарифма, показательные уравнения, десятичный логарифм и применения логарифма.',
    // Определение логарифма — раньше уравнений, которые через него решаются.
    subs: ['10.5.6', '10.5.12', '10.3.7', '10.5.7', '10.6.6', '10.6.13', '10.3.11', '10.3.12'],
  },
  {
    reuse: 361, slug: 'visp-planimetrija', subject: SUBJECT.planimetrija,
    title_lv: 'Planimetrija', title: 'Планиметрия',
    description_lv: 'Sakarības trijstūrī un četrstūrī, figūru vienādība un līdzība, laukuma aprēķināšana, pārvietojumi plaknē.',
    description: 'Соотношения в треугольнике и четырёхугольнике, равенство и подобие фигур, вычисление площади, движения плоскости.',
    subs: ['10.4.1', '10.4.2', '10.4.3', '10.4.4'],
  },
  {
    reuse: null, slug: 'visp-vektori-un-taisnes-vienadojums', subject: SUBJECT.planimetrija,
    title_lv: 'Vektori un taisnes vienādojums', title: 'Векторы и уравнение прямой',
    description_lv: 'Vektori un darbības ar tiem, vektora koordinātas un garums, attālums starp punktiem, vektori telpā, taisnes vienādojums.',
    description: 'Векторы и действия с ними, координаты и длина вектора, расстояние между точками, векторы в пространстве, уравнение прямой.',
    subs: ['10.4.5', '10.4.6', '10.4.9', '10.4.10', '10.4.7', '10.4.8', '10.4.11', '10.4.12'],
  },
  {
    reuse: 362, slug: 'visp-funkcijas', subject: SUBJECT.funkcijas,
    title_lv: 'Funkcijas', title: 'Функции',
    description_lv: 'Funkcijas jēdziens, definīcijas kopa un vērtību kopa, lineārā funkcija, kvadrātfunkcija un daļveida funkcija, situāciju raksturošana pēc grafika.',
    description: 'Понятие функции, область определения и множество значений, линейная, квадратичная и дробно-линейная функции, описание ситуаций по графику.',
    subs: ['10.5.11', '10.5.3', '10.5.4', '10.5.5', '10.5.8'],
  },
  {
    reuse: null, slug: 'visp-virknes-un-geometriska-progresija', subject: SUBJECT.algebra,
    title_lv: 'Virknes un ģeometriskā progresija', title: 'Последовательности и геометрическая прогрессия',
    description_lv: 'Skaitļu virknes un to veidi, vispārīgā locekļa formula, ģeometriskā progresija un tās īpašības, salīdzinājums ar aritmētisko progresiju.',
    description: 'Числовые последовательности и их виды, формула общего члена, геометрическая прогрессия и её свойства, сравнение с арифметической прогрессией.',
    subs: ['10.5.1', '10.5.9', '10.5.2', '10.5.10'],
  },
  {
    reuse: 363, slug: 'visp-algebriskas-dalas-un-dalveida-vienadojumi', subject: SUBJECT.algebra,
    title_lv: 'Algebriskās daļas un daļveida vienādojumi', title: 'Алгебраические дроби и дробные уравнения',
    description_lv: 'Identiski pārveidojumi, algebriskās daļas un darbības ar tām, daļveida vienādojumi un to lietojums teksta uzdevumos.',
    description: 'Тождественные преобразования, алгебраические дроби и действия с ними, дробные уравнения и их применение в текстовых задачах.',
    subs: ['10.6.1', '10.6.3', '10.6.4', '10.6.10', '10.6.11', '10.6.5', '10.6.12'],
  },
  {
    reuse: null, slug: 'visp-vienadojumi-un-vienadojumu-sistemas', subject: SUBJECT.algebra,
    title_lv: 'Vienādojumi un vienādojumu sistēmas', title: 'Уравнения и системы уравнений',
    description_lv: 'Vienādojumu risināšanas metodes, nepilnie kvadrātvienādojumi, vienādojumu sistēmas ar diviem nezināmajiem, teksta uzdevumu modelēšana.',
    description: 'Методы решения уравнений, неполные квадратные уравнения, системы уравнений с двумя неизвестными, моделирование текстовых задач.',
    subs: ['10.6.2', '10.6.9', '10.6.7', '10.6.8'],
  },
  {
    reuse: null, slug: 'visp-taisnes-un-plaknes-telpa', subject: SUBJECT.stereometrija,
    title_lv: 'Taisnes un plaknes telpā', title: 'Прямые и плоскости в пространстве',
    description_lv: 'Taišņu un plakņu savstarpējais novietojums, telpisku ķermeņu attēlošana, perpendikularitāte, slīpne un projekcija, triju perpendikulu teorēma, divplakņu kakts, daudzskaldņu šķēlumi.',
    description: 'Взаимное расположение прямых и плоскостей, изображение тел, перпендикулярность, наклонная и проекция, теорема о трёх перпендикулярах, двугранный угол, сечения многогранников.',
    subs: ['10.7.1', '10.7.2', '10.7.4', '10.7.10', '10.7.9', '10.7.3'],
  },
  {
    reuse: 364, slug: 'visp-daudzskaldni-un-rotacijas-kermeni', subject: SUBJECT.stereometrija,
    title_lv: 'Daudzskaldņi un rotācijas ķermeņi', title: 'Многогранники и тела вращения',
    description_lv: 'Prizma un piramīda, nošķelta piramīda un nošķelts konuss, cilindrs, konuss un lode, virsmas laukums un tilpums, ķermeņu kombinācijas.',
    description: 'Призма и пирамида, усечённые пирамида и конус, цилиндр, конус и шар, площадь поверхности и объём, комбинации тел.',
    subs: ['10.7.5', '10.7.11', '10.7.12', '10.7.6', '10.7.13', '10.7.7', '10.7.8'],
  },
];

export const GRADE = 10;

/** Новый код подтемы: 10.<номер темы>.<номер подтемы>. */
export const newCode = (topicIndex, subIndex) => `${GRADE}.${topicIndex + 1}.${subIndex + 1}`;

/** Слаг подтемы с новым кодом в хвосте. Хвост — всегда старый или уже новый код.
    У пяти подтем слаг был обрезан по длине на дефисе (`…skaita--10-1-11`):
    в новом слаге двойного дефиса нет. Поэтому старый слаг по новому не
    восстановить — пары для переадресаций считаются до переноса. */
export function slugWithCode(slug, fromCode, toCode) {
  const tail = c => '-' + c.replace(/\./g, '-');
  if (slug.endsWith(tail(toCode))) return slug;
  if (!slug.endsWith(tail(fromCode))) throw new Error(`слаг ${slug} не кончается кодом ${fromCode}`);
  return slug.slice(0, -tail(fromCode).length).replace(/-+$/, '') + tail(toCode);
}

/** Целевое место каждой подтемы: { id, oldCode, topicIndex, position, code }. */
export function subtopicTargets() {
  return TOPICS.flatMap((topic, t) => topic.subs.map((oldCode, s) => ({
    id: SUB_ID[oldCode], oldCode, topicIndex: t, position: s + 1, code: newCode(t, s),
  })));
}

/** Целостность таблицы: 86 подтем по одному разу, слаги и id без повторов. */
export function checkPlan() {
  const problems = [];
  const all = TOPICS.flatMap(t => t.subs);
  const codes = Object.keys(SUB_ID);
  if (all.length !== codes.length) problems.push(`подтем в таблице ${all.length}, в SUB_ID ${codes.length}`);
  const seen = new Set();
  for (const c of all) {
    if (!(c in SUB_ID)) problems.push(`нет id у ${c}`);
    if (seen.has(c)) problems.push(`подтема ${c} дважды`);
    seen.add(c);
  }
  for (const c of codes) if (!seen.has(c)) problems.push(`подтема ${c} не попала ни в одну тему`);
  const ids = Object.values(SUB_ID);
  if (new Set(ids).size !== ids.length) problems.push('повтор id в SUB_ID');
  const slugs = TOPICS.map(t => t.slug);
  if (new Set(slugs).size !== slugs.length) problems.push('повтор слага темы');
  for (const s of slugs) {
    if (!/^visp-[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) problems.push(`слаг ${s}: нужен префикс visp- и латиница`);
    if (Object.values(OLD_TOPICS).includes(s)) problems.push(`слаг ${s} совпадает со старым`);
  }
  const reused = TOPICS.map(t => t.reuse).filter(Boolean);
  if (reused.length !== 7 || new Set(reused).size !== 7 || reused.some(id => !(id in OLD_TOPICS))) problems.push('нужно ровно 7 разных старых тем');
  for (const t of TOPICS) for (const f of ['title', 'title_lv', 'description', 'description_lv']) if (!t[f]) problems.push(`${t.slug}: пусто ${f}`);
  return problems;
}

/* ── Контрольные ─────────────────────────────────────────────────────────── */

/**
 * Опубликованные работы 10 класса до переноса и как их делить.
 * split 'sub' — по подтеме задания (из папок запусков add-papers);
 * split 'kopas' — задания 1–7 про множества (тема 1), остальные — тема 2;
 * split 'all' — целиком в одну тему. main — индекс темы-преемницы для 301.
 */
export const OLD_PAPERS = [
  ...['a', 'b', 'c'].map(v => ({ slug: `kd-kopas-un-varbutiba-${v}`, variant: v.toUpperCase(), split: 'kopas', main: 1 })),
  ...['a', 'b', 'c'].map(v => ({ slug: `kd-statistikas-elementi-${v}`, variant: v.toUpperCase(), split: 'all', to: 2, main: 2 })),
  ...['a', 'b'].flatMap(v => [
    { slug: `kd-10-3-skaitliskie-aprekini-dzives-darbiba-${v}`, main: 3 },
    { slug: `kd-10-4-plaknes-figuras-praktiskos-kontekstos-${v}`, main: 6 },
    { slug: `kd-10-5-funkcijas-ka-realu-situaciju-${v}`, main: 8 },
    { slug: `kd-10-6-algebrisko-modelu-lietojums-realas-${v}`, main: 10 },
    { slug: `kd-10-7-telpiski-kermeni-praktiskos-kontekstos-${v}`, main: 13 },
  ].map(p => ({ ...p, variant: v.toUpperCase(), split: 'sub' }))),
];

/** Последние задания работы «Kopas un varbūtība», которые про множества (позиции 1–7). */
export const KOPAS_LAST = 7;

/** Индекс новой темы по старому коду подтемы. */
export const topicIndexOfCode = code => TOPICS.findIndex(t => t.subs.includes(code));

/* Слаг, название и префикс заданий — как у скилла add-papers
   (.claude/skills/add-papers/scripts/plan.mjs), чтобы его потоки видели варианты. */
export const slugPart = (text, words = 4) => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, words).join('-');
export const paperSlug = (t, v) => `kd-${GRADE}-${t + 1}-${slugPart(TOPICS[t].title_lv)}-${v.toLowerCase()}`;
export const paperTitle = (t, v) => `Kontroldarbs: ${TOPICS[t].title_lv} (${v} variants)`;
export const taskPrefix = (t, v) => `KD ${GRADE}.${t + 1} ${v}:`;

/** Время работы: 45 минут на 20 заданий, кратно 5, от 15 до 45. */
export const paperMinutes = n => Math.min(45, Math.max(15, Math.round((45 * n) / 20 / 5) * 5));

/** Название задания с новым префиксом: «KV A: x» / «KD 10.3 A: x» → «KD 10.6 A: x». */
export const retitle = (title, prefix) => `${prefix} ${String(title || '').replace(/^[^:]*:\s*/, '').trim()}`;

/**
 * Новые работы. papers — [{ slug, items: [{ task, position, sub? }] }] (старые
 * работы с заданиями в их порядке; sub — старый код подтемы для split 'sub').
 * Возвращает { papers: [{ topicIndex, variant, slug, title, minutes, items: [task] }],
 * taskTopic: Map(task → topicIndex), redirects: { старый слаг: новый }, problems }.
 */
export function planPapers(papers) {
  const problems = [];
  const bySlug = new Map(papers.map(p => [p.slug, p]));
  const buckets = new Map(); // `${t}|${v}` → [{ task, order }]
  const taskTopic = new Map();
  const redirects = {};
  OLD_PAPERS.forEach((rule, ruleIndex) => {
    const paper = bySlug.get(rule.slug);
    if (!paper) { problems.push(`нет работы ${rule.slug}`); return; }
    const items = [...paper.items].sort((a, b) => a.position - b.position);
    if (rule.split === 'kopas' && items.length !== 22) problems.push(`${rule.slug}: заданий ${items.length}, ждали 22`);
    items.forEach((item, i) => {
      let t;
      let subOrder = 0;
      if (rule.split === 'all') t = rule.to;
      else if (rule.split === 'kopas') t = i < KOPAS_LAST ? 0 : 1;
      else {
        t = item.sub ? topicIndexOfCode(item.sub) : -1;
        if (t < 0) { problems.push(`${rule.slug}: у задания ${item.task} нет подтемы (${item.sub ?? '—'})`); return; }
        subOrder = TOPICS[t].subs.indexOf(item.sub);
      }
      if (taskTopic.has(item.task) && taskTopic.get(item.task) !== t) problems.push(`задание ${item.task} попадает в две темы`);
      taskTopic.set(item.task, t);
      const key = `${t}|${rule.variant}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ task: item.task, order: [subOrder, ruleIndex, item.position] });
    });
  });
  const out = [];
  for (const [key, list] of buckets) {
    const [t, v] = [Number(key.split('|')[0]), key.split('|')[1]];
    list.sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2]);
    out.push({ topicIndex: t, variant: v, slug: paperSlug(t, v), title: paperTitle(t, v), minutes: paperMinutes(list.length), items: list.map(x => x.task) });
  }
  out.sort((a, b) => a.topicIndex - b.topicIndex || a.variant.localeCompare(b.variant));
  for (const rule of OLD_PAPERS) {
    const target = paperSlug(rule.main, rule.variant);
    if (!out.some(p => p.slug === target)) problems.push(`${rule.slug}: нет преемницы ${target}`);
    redirects[rule.slug] = target;
  }
  for (let t = 0; t < TOPICS.length; t++) for (const v of ['A', 'B']) {
    if (!out.some(p => p.topicIndex === t && p.variant === v)) problems.push(`у темы ${t + 1} нет варианта ${v}`);
  }
  return { papers: out, taskTopic, redirects, problems };
}

/**
 * Задания, которых перенос не знает: после него в новых работах заменили повторы каталога (replace-paper-tasks.mjs).
 * Повторный перенос вернул бы старые задания, откат удалил бы работы с новыми. Возвращает [{ slug, tasks }].
 */
export function foreignItems(papers, items, knownIds) {
  const known = new Set(knownIds);
  return papers.map(p => ({ slug: p.slug, tasks: items.filter(i => i.paper_id === p.id && !known.has(i.task_id)).map(i => i.task_id) }))
    .filter(p => p.tasks.length);
}
