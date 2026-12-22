/* Оформление «Учебник» — единственный вид сайта (с 10.12.2026 для всех, выход к старому
   виду «Начала» убран на этапе 8.1). Класс uc стоит прямо в <html> шести страниц; этот
   файл ставит его ещё раз — на случай старой страницы из кэша — и делает остальное до
   первой отрисовки: шрифты доски и цвет полосы браузера. Отдельным файлом, потому что
   встроенные скрипты запрещены политикой CSP. Все правила uchebnik.css начинаются с html.uc. */
(() => {
  const root = document.documentElement;
  root.classList.add('uc');
  // Параметр ?design= из старых ссылок больше ничего не значит — молча убираем его из адреса,
  // а старый выбор вида стираем. Порознь: запрещённое хранилище не должно оставить параметр.
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('design')) {
      url.searchParams.delete('design');
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
  } catch (e) {}
  try { localStorage.removeItem('math-tasks:design'); } catch (e) {}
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
  // Телефон: первый экран главной рисуется раньше app.js, и кнопки под заголовком потом
  // сдвигали бы список тем. Место держим сразу: высота прошлого показа (её пишет
  // renderUcHero), а если её нет — обычная для выбранного класса. Без класса — в uchebnik.css.
  try {
    const grade = localStorage.getItem('math-tasks:grade');
    const saved = JSON.parse(localStorage.getItem('math-tasks:uc-hero-h') || 'null');
    const fits = saved && saved.grade === (grade || '') && saved.w === window.innerWidth && saved.h > 0 && saved.h < 600;
    if (fits || grade) root.style.setProperty('--uc-hero-h', `${fits ? saved.h : 303}px`);
  } catch (e) {}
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
