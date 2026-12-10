/* Флаг нового оформления «Учебник» (перенос по docs/design/uchebnik/PLAN.md).
   Пока перенос не закончен, новый вид видит только тот, кто включил его в своём
   браузере: ?design=uchebnik включает, ?design=nachala выключает, выбор хранится
   в localStorage. Класс uc на <html> ставится до первой отрисовки — отдельным
   файлом, потому что встроенные скрипты запрещены политикой CSP.
   Без флага сайт прежний: все правила uchebnik.css начинаются с html.uc. */
(() => {
  const KEY = 'math-tasks:design';
  let on = false;
  try {
    const url = new URL(location.href);
    const want = url.searchParams.get('design');
    if (want === 'uchebnik') localStorage.setItem(KEY, 'uchebnik');
    else if (want === 'nachala') localStorage.removeItem(KEY);
    on = localStorage.getItem(KEY) === 'uchebnik';
    if (want !== null) {
      // Параметр больше не нужен: адрес остаётся чистым для ссылок и истории.
      url.searchParams.delete('design');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
  } catch (e) {}
  if (!on) return;
  const root = document.documentElement;
  root.classList.add('uc');
  // Условие на доске набрано STIX, формулы — шрифтами KaTeX. Браузер грузит шрифт,
  // только когда видит текст с ним: доска сначала стоит запасным шрифтом, потом
  // строки переносятся иначе и всё ниже прыгает. Шрифты запрашиваем сразу, как
  // только подключены их стили, — пока задачи ещё идут из базы.
  if (document.fonts && document.fonts.load) {
    const warm = (faces) => faces.forEach((f) => { document.fonts.load(f).catch(() => {}); });
    const onSheet = (part, faces) => {
      const link = document.querySelector(`link[rel="stylesheet"][href*="${part}"]`);
      if (!link) return;
      if (link.sheet) warm(faces);
      else link.addEventListener('load', () => warm(faces), { once: true });
    };
    onSheet('fonts.googleapis.com', ['400 21px "STIX Two Text"', 'italic 400 21px "STIX Two Text"']);
    onSheet('katex', ['400 21px KaTeX_Main', 'italic 400 21px KaTeX_Math']);
  }
  // Шапка «Учебника» — белый лист, а не тёмно-синяя полоса: полоса браузера на телефоне под неё.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const paint = () => { meta.content = root.classList.contains('dark') ? '#1E1E1E' : '#FFFFFF'; };
  paint();
  // Переключатель темы меняет класс dark — полоса браузера следом.
  if (typeof MutationObserver === 'function') {
    new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['class'] });
  }
})();
