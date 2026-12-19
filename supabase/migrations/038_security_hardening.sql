-- Миграция 038: права, проверки и индексы по аудиту 17.12.2026
--
-- Зачем. Внешний аудит нашёл в базе несколько дыр. Сайт после миграции
-- работает как раньше: ни один запрос страниц не меняется.
--   A. Служебные функции profile_random_code и profile_code_hash вошедший
--      ученик мог вызывать напрямую (в 027 права отозваны только у anon).
--   B. Ученик читал в своём профиле хеш кода восстановления. Теперь ему
--      открыты только безобидные колонки своего профиля: те, что читает сайт
--      (profile.js, progress-sync.js), и две даты.
--   C. join_by_code: два устройства одновременно входили по одному
--      одноразовому коду (select, потом отдельный delete). Теперь код
--      гасится тем же delete, который его находит.
--   D. Бакет task-images: любой посетитель мог получить список всех файлов,
--      включая чертежи черновиков и решений контрольных. Картинки на сайте
--      идут по публичному адресу и политики не требуют; список, замена и
--      удаление остаются администратору (Storage требует для них SELECT).
--      Бакет остаётся публичным: файл, имя которого известно или угадано,
--      по-прежнему открывается — закрыт только список.
--   E. task_reports: посетитель мог вставить свой id (настоящие жалобы
--      потом падали бы на уникальности) и created_at (жалоба навсегда
--      сверху в админке). Теперь вставлять можно только четыре поля,
--      которые шлёт сайт (app.js: task_id, kind, message, lang).
--   F. save_push_subscription принимала любой https-адрес; мусорные
--      подписки пять запусков подряд стояли первыми в очереди напоминаний
--      (бюджет — 45 пушей за запуск) и вытесняли настоящих учеников.
--      Теперь адрес — только пуш-сервиса браузера (тот же список, что
--      PUSH_HOSTS в worker/push.js); повторное сохранение не обнуляет
--      счётчик сбоев (его обнуляет только удачная отправка), а в очереди
--      сначала подписки без сбоев. Выдуманный адрес настоящего сервиса всё
--      ещё можно завести, но после первого сбоя он уходит за все живые
--      подписки и через пять сбоев удаляется.
--   G. cw_submission_save: сдачей контрольной можно было прислать экзамен,
--      а повтор той же попытки переписывал строку другой работы.
--   H. Индексы: exam_paper_items(task_id) — его проверяет политика чтения
--      tasks при каждом запросе; recovery_hash — вход по коду
--      восстановления; duel_runs — номер игрока и брошенные попытки.
--      Дубль idx_task_tags_task убран: ту же работу делает первичный ключ.
--
-- Запускать в Supabase: SQL Editor → New query → Run (после 037).
-- Повторный запуск безопасен. Таблицы маленькие, индексы строятся за
-- миллисекунды; если блокировку не получить за 5 секунд — всё откатится.
--
-- ВНИМАНИЕ: после 038 не перезапускать 005, 023, 027, 033 и 036 — они
-- вернут старые права, политику бакета и старые версии функций.
-- Права теперь по колонкам: новая колонка student_profiles не читается,
-- а новое поле жалобы (task_reports) не вставляется, пока его не добавят
-- в grant ниже новой миграцией.

begin;
set local lock_timeout = '5s';

-- ── A. Служебные функции кодов ─────────────────────────────────────────
revoke all on function public.profile_random_code(int), public.profile_code_hash(text)
  from public, anon, authenticated;

-- ── B. Профиль: без хеша кода восстановления ───────────────────────────
-- Табличный revoke снимает и колоночные права, поэтому grant — сразу за ним
-- в той же транзакции.
revoke select on public.student_profiles from anon, authenticated;
grant select (id, nick, nick_changed_at, avatar, created_at, last_seen_at)
  on public.student_profiles to authenticated;

-- ── C. Одноразовый код второго устройства ──────────────────────────────
create or replace function public.join_by_code(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  hashed text := public.profile_code_hash(p_code);
  pid uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  -- Находит и гасит код одним оператором: второй параллельный вход его уже не найдёт.
  delete from public.profile_transfer_codes
    where code_hash = hashed and expires_at > now()
    returning profile_id into pid;
  if pid is null then raise exception 'code_invalid'; end if;
  insert into public.profile_members (user_id, profile_id) values (uid, pid)
    on conflict (user_id) do update set profile_id = excluded.profile_id, joined_at = now();
  return pid;
end;
$$;

-- ── D. Бакет чертежей: список файлов — только администратору ────────────
drop policy if exists "Public read task images" on storage.objects;
drop policy if exists "Admins read task images" on storage.objects;
create policy "Admins read task images" on storage.objects
  for select to authenticated
  using (bucket_id = 'task-images' and (select public.is_admin()));

-- ── E. Жалобы: посетитель задаёт только четыре поля ────────────────────
revoke insert on public.task_reports from anon, authenticated;
grant insert (task_id, kind, message, lang) on public.task_reports to anon, authenticated;

-- ── F. Напоминания: только адреса пуш-сервисов ─────────────────────────
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_lang text, p_hour int, p_tz text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  pid uuid := public.my_profile_id();
  zone text := coalesce(nullif(trim(p_tz), ''), 'Europe/Riga');
begin
  if pid is null then raise exception 'no_profile'; end if;
  -- Тот же список, что PUSH_HOSTS в worker/push.js: после хоста — сразу путь.
  if p_endpoint is null or p_endpoint !~* (
    '^https://(fcm\.googleapis\.com|jmt17\.google\.com'
    || '|([a-z0-9-]+\.)*push\.services\.mozilla\.com'
    || '|([a-z0-9-]+\.)*notify\.windows\.com'
    || '|([a-z0-9-]+\.)*push\.apple\.com)(:443)?(/|$)'
  ) then
    raise exception 'push_endpoint';
  end if;
  -- Неизвестный пояс сломал бы выборку для всех — берём рижский.
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = zone) then zone := 'Europe/Riga'; end if;
  insert into public.push_subscriptions (endpoint, profile_id, p256dh, auth, lang, remind_hour, tz)
    values (p_endpoint, pid, p_p256dh, p_auth,
            case when p_lang = 'ru' then 'ru' else 'lv' end,
            greatest(0, least(23, coalesce(p_hour, 18))), zone)
  on conflict (endpoint) do update set
    profile_id = excluded.profile_id, p256dh = excluded.p256dh, auth = excluded.auth,
    lang = excluded.lang, remind_hour = excluded.remind_hour, tz = excluded.tz;
    -- failures не трогаем: сбои прощает только удачная отправка (mark_reminders),
    -- иначе мусорная подписка обнуляла бы их пересохранением.
  -- Больше десяти устройств на профиль не бывает: лишние, самые старые, убираем.
  delete from public.push_subscriptions
    where profile_id = pid and endpoint not in (
      select endpoint from public.push_subscriptions where profile_id = pid order by created_at desc limit 10);
end;
$$;

create or replace function public.due_reminders(p_now timestamptz default now())
returns table (endpoint text, p256dh text, auth text, lang text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, s.lang
  from public.push_subscriptions s
  left join public.student_progress p on p.profile_id = s.profile_id
  cross join lateral (select (p_now at time zone s.tz)::date as local_day) d
  where extract(hour from (p_now at time zone s.tz)) = s.remind_hour
    and (s.last_sent_on is null or s.last_sent_on < d.local_day)
    and not (coalesce(p.data -> 'math-tasks:activity', '{}'::jsonb) ? to_char(d.local_day, 'YYYY-MM-DD'))
    and not (coalesce(p.data -> 'math-tasks:trainer-days', '{}'::jsonb) ? to_char(d.local_day, 'YYYY-MM-DD'))
  -- Воркер за запуск отправляет не все (лимит запросов тарифа): первыми — подписки
  -- без сбоев; среди них — кому напоминали давнее всего (новой подписке —
  -- со дня её создания), так очередь доходит до всех.
  order by s.failures asc, coalesce(s.last_sent_on, s.created_at::date) asc, s.created_at
  limit 2000
$$;

revoke all on function public.save_push_subscription(text, text, text, text, int, text), public.due_reminders(timestamptz)
  from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text, text, int, text) to authenticated;
grant execute on function public.due_reminders(timestamptz) to service_role;

-- ── G. Сдача контрольной ───────────────────────────────────────────────
create or replace function public.cw_submission_save(
  p_attempt uuid, p_nick text, p_kind text, p_paper_id bigint, p_topic_id bigint, p_slug text, p_title text,
  p_score int, p_total int, p_percent int, p_grade int, p_time_sec int, p_violations int, p_lang text, p_answers jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  paper bigint := null;
  topic bigint := null;
  ids bigint[];
begin
  -- Старые результаты не копятся (и ещё раз — при открытии раздела в админке).
  delete from public.cw_submissions where created_at < now() - interval '12 months';

  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) <> p_total then
    return false;
  end if;
  select array_agg((a->>'task_id')::bigint) into ids from jsonb_array_elements(p_answers) a;

  -- Работа или тема должна существовать, а задачи ответа — быть из неё:
  -- иначе это не сдача, а мусор, и строка не пишется.
  if p_kind = 'paper' then
    -- Только контрольная: экзамены сюда не сдаются.
    select p.id into paper from public.exam_papers p where p.id = p_paper_id and p.is_published and p.kind = 'cw';
    if paper is null then return false; end if;
    if exists (select 1 from unnest(ids) as t(id)
               where not exists (select 1 from public.exam_paper_items i where i.paper_id = paper and i.task_id = t.id)) then
      return false;
    end if;
    if p_topic_id is not null then
      select t.id into topic from public.topics t where t.id = p_topic_id;
    end if;
  else
    select t.id into topic from public.topics t where t.id = p_topic_id;
    if topic is null then return false; end if;
    if exists (select 1 from unnest(ids) as x(id)
               where not exists (select 1 from public.tasks k where k.id = x.id and k.topic_id = topic and k.is_published)) then
      return false;
    end if;
  end if;
  if (select count(distinct x) from unnest(ids) as x) <> p_total then
    return false;
  end if;

  -- Общий потолок новых строк: цикл из консоли не забьёт базу (200 в час —
  -- с запасом на шесть классов разом). Это ошибка, а не false: воркер ответит
  -- 502, браузер ученика оставит результат в ящике и дошлёт позже.
  -- Обновление уже сданной попытки под потолок не попадает.
  if not exists (select 1 from public.cw_submissions s where s.attempt = p_attempt)
     and (select count(*) from public.cw_submissions s where s.created_at > now() - interval '1 hour') >= 200 then
    raise exception 'cw_submissions: hourly cap reached';
  end if;

  -- Слаг и название — из базы, а не со слов браузера.
  if paper is not null then
    select p.slug, coalesce(nullif(p.title, ''), p.title_lv) into p_slug, p_title from public.exam_papers p where p.id = paper;
  elsif topic is not null then
    select t.slug, coalesce(nullif(t.title, ''), t.title_lv) into p_slug, p_title from public.topics t where t.id = topic;
  end if;

  insert into public.cw_submissions as s (attempt, nick, kind, paper_id, topic_id, slug, title, score, total, percent,
    grade, time_sec, violations, lang, answers)
  values (p_attempt, left(trim(p_nick), 24), p_kind, paper, topic, left(p_slug, 160), left(p_title, 200), p_score, p_total,
    p_percent, p_grade, p_time_sec, p_violations, p_lang, p_answers)
  on conflict (attempt) do update
    set score = excluded.score, percent = excluded.percent, grade = excluded.grade, answers = excluded.answers,
        updated_at = now()
    -- Повтор той же попытки обновляет только ту же работу.
    where s.created_at > now() - interval '2 hours' and s.total = excluded.total and s.nick = excluded.nick
      and s.kind = excluded.kind and s.paper_id is not distinct from excluded.paper_id
      and (s.kind = 'paper' or s.topic_id is not distinct from excluded.topic_id);
  return found;
end;
$$;

revoke all on function public.cw_submission_save(uuid, text, text, bigint, bigint, text, text, int, int, int, int, int, int, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.cw_submission_save(uuid, text, text, bigint, bigint, text, text, int, int, int, int, int, int, text, jsonb)
  to service_role;

-- ── H. Индексы ─────────────────────────────────────────────────────────
create index if not exists idx_exam_paper_items_task on public.exam_paper_items (task_id);
create index if not exists idx_student_profiles_recovery on public.student_profiles (recovery_hash)
  where recovery_hash is not null;
create index if not exists idx_duel_runs_player on public.duel_runs (player);
create index if not exists idx_duel_runs_open on public.duel_runs (started_at) where finished_at is null;
drop index if exists public.idx_task_tags_task;

commit;

notify pgrst, 'reload schema';
