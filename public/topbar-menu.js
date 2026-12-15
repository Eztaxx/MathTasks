/* Меню «☰» в шапке отдельных страниц (тренажёр, дуэль, экзамены, пробные
   экзамены, графопостроитель): закрывается кликом мимо и клавишей Escape.
   Обработчик — на все details.topbar-menu страницы: открытое одно закрывает
   остальные. */
(() => {
  const menus = () => document.querySelectorAll('details.topbar-menu');
  document.addEventListener('click', (event) => {
    menus().forEach((menu) => { if (menu.open && !menu.contains(event.target)) menu.open = false; });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    menus().forEach((menu) => {
      if (!menu.open) return;
      menu.open = false;
      menu.querySelector('summary')?.focus();
    });
  });
})();
