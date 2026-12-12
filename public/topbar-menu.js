/* Меню «☰» в шапке отдельных страниц (тренажёр, дуэль, экзамены, пробные
   экзамены, графопостроитель): закрывается кликом мимо и клавишей Escape;
   открытое одно — закрывает остальные. В шапке два меню: прежнее («Начала»)
   и меню разделов «Учебника»; видно одно из них, обработчик — на оба. */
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
