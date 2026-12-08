/* Короткие названия глав 1–9 классов для оглавления «Учебника».
   В базе у этих тем название — вопрос программы Skola2030 («Как определяют
   и характеризуют подобные треугольники»); в оглавлении он стоит второй
   строкой, а первой — короткое название главы, как в учебнике.
   Ключ — слаг темы. Темы уровней средней школы (Vispārīgais, Mat. I, Mat. II)
   здесь не нужны: их названия в базе и так короткие.
   Новая тема 1–9 класса без записи здесь покажется по полному названию —
   запись стоит дописать (тест tests/uchebnik.test.js проверяет только, что у
   каждой записи есть оба языка). */
(() => {
  const N = (lv, ru) => ({ lv, ru });
  window.MathTasksTopicNames = {
    // 1 класс
    'skola2030-g1-1-ka-izstasta-un-parada-cik-kur-kads': N('Cik, kur, kāds', 'Сколько, где, какой'),
    'skola2030-g1-2-cik-kopa-cik-palika': N('Cik kopā, cik palika', 'Сколько всего, сколько осталось'),
    'skola2030-g1-3-ka-mera-garumus-un-ka-iegust-simetrisku-figuru': N('Garums un simetrija', 'Длина и симметрия'),
    'skola2030-g1-4-ka-pieraksta-un-salidzina-skaitlus-kuri-ir-lielaki': N('Skaitļi, lielāki nekā 10', 'Числа больше 10'),
    'skola2030-g1-5-ka-saskaita-un-atnem-skaitlus-kuri-lielaki-neka-10': N('Saskaitīšana un atņemšana aiz 10', 'Сложение и вычитание после 10'),
    'skola2030-g1-6-ko-nozime-par-tik-vairak-par-tik-mazak': N('Par tik vairāk, par tik mazāk', 'На столько больше, на столько меньше'),
    'skola2030-g1-7-kur-sastopamies-ar-lieliem-skaitliem': N('Lieli skaitļi', 'Большие числа'),
    'skola2030-g1-8-apraksta-un-veido-figuras': N('Figūras', 'Фигуры'),
    // 2 класс
    'skola2030-g2-1-grupe-objektus': N('Objektu grupēšana', 'Группировка предметов'),
    'skola2030-g2-2-nosaka-dazadus-garumus': N('Garumi', 'Длины'),
    'skola2030-g2-3-ka-saskaita-un-atnem-divciparu-skaitlus': N('Divciparu skaitļu saskaitīšana un atņemšana', 'Сложение и вычитание двузначных чисел'),
    'skola2030-g2-4-laika-rekini-palidz-planot': N('Laiks un plānošana', 'Время и планирование'),
    'skola2030-g2-5-rodas-izteiksme': N('Izteiksmes', 'Выражения'),
    'skola2030-g2-6-veido-un-raksturo-figuras': N('Figūras un to īpašības', 'Фигуры и их свойства'),
    'skola2030-g2-7-reizinat-un-dalit-ar-2': N('Reizināšana un dalīšana ar 2', 'Умножение и деление на 2'),
    'skola2030-g2-8-ka-reizina-un-dala-ar-3-4-un-5': N('Reizināšana un dalīšana ar 3, 4 un 5', 'Умножение и деление на 3, 4 и 5'),
    // 3 класс
    'skola2030-g3-1-ka-reizina-un-dala-ar-6-7-8-9-un-10': N('Reizināšana un dalīšana ar 6–10', 'Умножение и деление на 6–10'),
    'skola2030-g3-2-ka-izmanto-visas-darbibas': N('Visas četras darbības', 'Все четыре действия'),
    'skola2030-g3-3-ka-veido-vietas-planu': N('Vietas plāns', 'План местности'),
    'skola2030-g3-4-ko-nozime-dala-no-vesela': N('Daļa no veselā', 'Часть от целого'),
    'skola2030-g3-5-kadi-lielumi-raksturo-figuru': N('Figūru lielumi', 'Величины фигур'),
    'skola2030-g3-6-saskaita-un-atnem-trisciparu': N('Trīsciparu skaitļu saskaitīšana un atņemšana', 'Сложение и вычитание трёхзначных чисел'),
    'skola2030-g3-7-ka-veido-telpiskus-modelus': N('Telpiski modeļi', 'Пространственные модели'),
    // 4 класс
    'skola2030-g4-1-ka-saskaita-un-atnem-daudzciparu-skaitlus': N('Daudzciparu skaitļu saskaitīšana un atņemšana', 'Сложение и вычитание многозначных чисел'),
    'skola2030-g4-2-ka-daudzciparu-skaitlus-reizina-un-dala': N('Reizināšana un dalīšana ar viencipara skaitli', 'Умножение и деление на однозначное число'),
    'skola2030-g4-3-ka-mera-lenki': N('Leņķi', 'Углы'),
    'skola2030-g4-4-ka-daudzciparu-skaitlus-reizina-un-dala': N('Reizināšana un dalīšana ar divciparu skaitli', 'Умножение и деление на двузначное число'),
    'skola2030-g4-5-ka-salidzina-saskaita-un-atnem-dalskaitlus': N('Daļskaitļu salīdzināšana, saskaitīšana un atņemšana', 'Сравнение, сложение и вычитание дробей'),
    'skola2030-g4-6-ko-nozime-dala-no-vesela': N('Daļa no veselā', 'Часть от целого'),
    'skola2030-g4-7-nosaka-dazadu-figuru-laukumu': N('Figūru laukums', 'Площадь фигур'),
    'skola2030-g4-8-kas-kopigs-iepirksanas-un-kustibas-matematiskaja': N('Iepirkšanās un kustība', 'Покупки и движение'),
    // 5 класс
    'skola2030-g5-1-ka-dazadi-pieraksta-naturalos-skaitlus': N('Naturālie skaitļi', 'Натуральные числа'),
    'skola2030-g5-2-ka-lieto-skaitla-sadalisanu-reizinatajos': N('Skaitļa sadalīšana reizinātājos', 'Разложение числа на множители'),
    'skola2030-g5-3-ka-skaidro-un-lieto-dalas-pamatipasibu': N('Daļas pamatīpašība', 'Основное свойство дроби'),
    'skola2030-g5-4-ka-vienu-skaitli-izsaka-ka-otra-skaitla-dalu': N('Skaitlis kā otra skaitļa daļa', 'Число как часть другого числа'),
    'skola2030-g5-5-ka-saskaita-un-atnem-jauktus-skaitlus': N('Jaukti skaitļi', 'Смешанные числа'),
    'skola2030-g5-6-ka-nosaka-figuru-nezinamos-lielumus': N('Figūru nezināmie lielumi', 'Неизвестные величины фигур'),
    'skola2030-g5-7-ka-lieto-decimaldalas-un-procentus': N('Decimāldaļas un procenti', 'Десятичные дроби и проценты'),
    'skola2030-g5-8-vizuali-attelo-sakaribu': N('Sakarību attēlošana', 'Изображение зависимостей'),
    // 6 класс
    'skola2030-g6-1-ka-kopumu-sadala-noteikta-attieciba': N('Dalīšana attiecībā', 'Деление в данном отношении'),
    'skola2030-g6-2-ka-reizina-un-dala-parastas-dalas': N('Parasto daļu reizināšana un dalīšana', 'Умножение и деление обыкновенных дробей'),
    'skola2030-g6-3-komata-lietojums-decimaldalas': N('Decimāldaļu reizināšana un dalīšana', 'Умножение и деление десятичных дробей'),
    'skola2030-g6-4-ka-attelo-un-raksturo-telpiskus-kermenus': N('Telpiski ķermeņi', 'Пространственные тела'),
    'skola2030-g6-5-sadzives-situacijas-procentus': N('Procenti', 'Проценты'),
    'skola2030-g6-6-kapec-nepieciesami-skaitli-kuri-ir-mazaki-neka-nulle': N('Negatīvi skaitļi', 'Отрицательные числа'),
    'skola2030-g6-7-ko-nozime-skaitlim-pieskaitit-negativu-skaitli': N('Darbības ar negatīviem skaitļiem', 'Действия с отрицательными числами'),
    'skola2030-g6-8-plano-darbibu-izpildi': N('Darbību secība', 'Порядок действий'),
    // 7 класс
    'skola2030-g7-1-ka-nosaka-kopas-visus-elementus-aprekina-notikuma': N('Kopas un varbūtība', 'Множества и вероятность'),
    'skola2030-g7-2-ka-define-geometriskas-figuras': N('Ģeometriskas figūras', 'Геометрические фигуры'),
    'skola2030-g7-3-ka-raksturo-sakaribu-starp-mainigiem-lielumiem': N('Sakarības starp lielumiem', 'Зависимости между величинами'),
    'skola2030-g7-4-ka-pieraksta-un-peta-funkcijas-kuru-grafiks': N('Lineāra funkcija', 'Линейная функция'),
    'skola2030-g7-5-ka-raksturo-trijsturi-izmantojot-ta-elementus': N('Trijstūra elementi', 'Элементы треугольника'),
    'skola2030-g7-6-kadas-ir-sakaribas-starp-lielumiem-trijsturi': N('Sakarības trijstūrī', 'Соотношения в треугольнике'),
    'skola2030-g7-7-ko-nozime-parveidot-izteiksmi-ar-mainigo-lielumu': N('Izteiksmju pārveidošana', 'Преобразование выражений'),
    'skola2030-g7-8-kadi-ir-panemieni-nezinama-noteiksanai': N('Lineāri vienādojumi', 'Линейные уравнения'),
    'skola2030-g7-9-ka-salidzina-izteiksmes-kuras-ir-mainigais-lielums': N('Nevienādības', 'Неравенства'),
    // 8 класс
    'skola2030-g8-1-ka-matematiski-raksturo-un-analize-datus': N('Datu analīze', 'Анализ данных'),
    'skola2030-g8-2-ka-skaidro-un-lieto-pakapi-ar-veselu-kapinataju': N('Pakāpe ar veselu kāpinātāju', 'Степень с целым показателем'),
    'skola2030-g8-3-ka-rikojas-ja-skaitli-nevar-pierakstit-ka-dalu': N('Kvadrātsakne', 'Квадратный корень'),
    'skola2030-g8-4-ka-aprekina-laukumu-jebkuram-trijsturim-rinkim': N('Laukumi un tilpumi', 'Площади и объёмы'),
    'skola2030-g8-5-kas-kopigs-cetrsturiem-kuru-pretejas-malas': N('Paralelograms', 'Параллелограмм'),
    'skola2030-g8-6-ka-skaidro-un-izpilda-darbibas-ar-izteiksmem': N('Darbības ar izteiksmēm', 'Действия с выражениями'),
    'skola2030-g8-7-ka-dazadas-funkcijas-izmanto-matematiskai': N('Funkcijas un modelēšana', 'Функции и моделирование'),
    'skola2030-g8-8-ka-nosaka-taisnlenka-trijstura-nezinamas-malas': N('Pitagora teorēma', 'Теорема Пифагора'),
    // 9 класс
    'skola2030-g9-1-ka-define-un-raksturo-lidzigus-trijsturus': N('Līdzīgi trijstūri', 'Подобные треугольники'),
    'skola2030-g9-2-kas-kopigs-cetrsturiem-kuriem-tiesi-divas-malas': N('Trapece', 'Трапеция'),
    'skola2030-g9-3-ka-aprekinos-izmanto-taisnlenka-trijstura-divu-malu': N('Taisnleņķa trijstūra trigonometrija', 'Тригонометрия прямоугольного треугольника'),
    'skola2030-g9-4-ka-izmanto-izteiksmju-sadalisanu-reizinajos': N('Sadalīšana reizinātājos', 'Разложение на множители'),
    'skola2030-g9-5-ka-skaidro-un-izmanto-formulas-darba': N('Kvadrātvienādojums un kvadrātfunkcija', 'Квадратное уравнение и квадратичная функция'),
    'skola2030-g9-6-ka-apraksta-situacijas-ar-diviem-nezinamiem': N('Sistēmas ar diviem nezināmajiem', 'Системы с двумя неизвестными'),
    'skola2030-g9-7-ka-skaitlu-virkni-pieraksta-ar-formulu': N('Skaitļu virknes', 'Числовые последовательности'),
    'skola2030-g9-8-ka-raksturo-rinka-linijas-un-daudzstura-savstarpejo': N('Riņķa līnija un daudzstūris', 'Окружность и многоугольник'),
    'skola2030-g9-9-olimpiazu-metodes-invarianti-un-diofanta-vienadojumi': N('Olimpiāžu metodes', 'Олимпиадные методы')
  };
})();
