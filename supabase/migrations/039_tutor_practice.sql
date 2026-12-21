-- Миграция 039: практика ученика репетитора — код учителя
--
-- Зачем. Репетитор (помощник math-boriss) даёт ученику ссылки на задачи по
-- теме урока. В ссылке — код ученика из помощника (?t=…, 12 знаков 0-9A-F).
-- Ученик включает код кнопкой «Включить»; пока он включён, сайт сообщает о каждой
-- проверенной задаче: какая задача, сам / с подсказкой / неверно, сколько
-- секунд. Контрольная с кодом помечается им же. Помощник раз в час забирает
-- сводку по своим кодам и показывает репетитору, что ученик решал между уроками.
--
-- Дети. Хранится только случайный код — имени, ника, почты, IP здесь нет; кто
-- за кодом, знает только помощник репетитора. Ученик отключает код одной
-- кнопкой на сайте (строка «Результаты видит твой учитель»). Записи старше
-- 12 месяцев удаляет сводка (помощник зовёт её раз в час) и каждая запись;
-- удалить по просьбе может администратор (политика delete ниже).
--
-- Реестр кодов. Задачи пишутся только по кодам, которые помощник сам назвал
-- в сводке (tutor_codes): выдуманный код ничего не запишет и не займёт
-- часовой потолок. Новый ученик попадает в реестр при ближайшей сводке (до
-- часа) — до этого воркер отвечает «код неизвестен», и браузер держит очередь
-- и шлёт позже. Контрольная помечается кодом всегда: строка в cw_submissions
-- пишется и без кода, а сводка отдаёт только коды своего ключа.
--
-- Кто пишет. Браузер сюда не пишет: только воркер сайта (служебная роль)
-- функциями tutor_events_save и cw_submission_tag — у воркера проверка, что
-- запрос со страницы самого сайта, предел размера и счётчики частоты.
--
-- Кто читает. Администратор — в админке (select). Помощник — функцией
-- tutor_summary с ключом не короче 32 знаков: в tutor_keys лежит только его
-- sha256. Хеш считается вне базы (сам ключ в SQL Editor не вставлять — он
-- останется в истории запросов) и вставляется отдельно, вне репозитория:
--   insert into public.tutor_keys (key_hash, note) values ('<sha256 ключа, hex>', 'math-boriss');
--
-- Запускать в Supabase: SQL Editor → New query → Run (после 038).

begin;
set local lock_timeout = '5s';

-- ── Решённые задачи по коду ─────────────────────────────────────────────

create table if not exists public.tutor_events (
  id bigint generated always as identity primary key,
  code text not null check (code ~ '^[0-9A-F]{12}$'),
  task_id bigint not null references public.tasks(id) on delete cascade,
  outcome text not null check (outcome in ('correct', 'hint', 'wrong')),
  spent_sec int check (spent_sec is null or spent_sec between 0 and 1800),
  at timestamptz not null,
  created_at timestamptz not null default now(),
  -- Одна и та же проверка, присланная дважды (сеть оборвалась после записи), — одна строка.
  unique (code, task_id, at)
);
create index if not exists idx_tutor_events_code_at on public.tutor_events (code, at desc);
create index if not exists idx_tutor_events_created on public.tutor_events (created_at);

alter table public.tutor_events enable row level security;
drop policy if exists "Admins read tutor events" on public.tutor_events;
create policy "Admins read tutor events" on public.tutor_events
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "Admins delete tutor events" on public.tutor_events;
create policy "Admins delete tutor events" on public.tutor_events
  for delete to authenticated using ((select public.is_admin()));
revoke all on public.tutor_events from anon, authenticated;
grant select, delete on public.tutor_events to authenticated;

-- ── Контрольная с кодом ─────────────────────────────────────────────────

alter table public.cw_submissions
  add column if not exists tutor_code text check (tutor_code is null or tutor_code ~ '^[0-9A-F]{12}$');
create index if not exists idx_cw_submissions_tutor_code on public.cw_submissions (tutor_code, created_at desc)
  where tutor_code is not null;

-- ── Ключи помощника (только хеш) и его коды ─────────────────────────────

create table if not exists public.tutor_keys (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  note text check (note is null or char_length(note) <= 100),
  created_at timestamptz not null default now()
);
alter table public.tutor_keys enable row level security;
revoke all on public.tutor_keys from anon, authenticated;

create table if not exists public.tutor_codes (
  code text primary key check (code ~ '^[0-9A-F]{12}$'),
  key_hash text not null references public.tutor_keys(key_hash) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.tutor_codes enable row level security;
revoke all on public.tutor_codes from anon, authenticated;

-- ── Только воркер (служебная роль) ──────────────────────────────────────

/* Пачка проверок одного кода: [{ "task_id": 1, "outcome": "correct", "spent_sec": 40, "at": "…" }].
   Возвращает, сколько строк записано; -1 — код не в реестре (воркер скажет
   браузеру подождать). Чужие задачи (нет такой или не опубликована), время из
   будущего или старше 7 дней — пропускаются. */
create or replace function public.tutor_events_save(p_code text, p_events jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare
  saved int := 0;
begin
  if p_code is null or p_code !~ '^[0-9A-F]{12}$' then return 0; end if;
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) not between 1 and 50 then
    return 0;
  end if;
  if not exists (select 1 from public.tutor_codes c where c.code = p_code) then return -1; end if;

  delete from public.tutor_events where created_at < now() - interval '12 months';

  -- Потолки: один код — 300 проверок в час, весь сайт — 5000. Это ошибка, а
  -- не 0: воркер ответит 502, браузер оставит пачку в очереди и пришлёт позже.
  if (select count(*) from public.tutor_events e where e.code = p_code and e.created_at > now() - interval '1 hour') >= 300
     or (select count(*) from public.tutor_events e where e.created_at > now() - interval '1 hour') >= 5000 then
    raise exception 'tutor_events: hourly cap reached';
  end if;

  insert into public.tutor_events (code, task_id, outcome, spent_sec, at)
  select p_code, k.id, x.outcome, x.spent_sec, x.at
  from jsonb_to_recordset(p_events) as x(task_id bigint, outcome text, spent_sec int, at timestamptz)
  join public.tasks k on k.id = x.task_id and k.is_published
  where x.outcome in ('correct', 'hint', 'wrong')
    and (x.spent_sec is null or x.spent_sec between 0 and 1800)
    and x.at between now() - interval '7 days' and now() + interval '5 minutes'
  on conflict (code, task_id, at) do nothing;
  get diagnostics saved = row_count;
  return saved;
end;
$$;

/* Пометить кодом только что сданную контрольную (та же попытка, не позже 2 часов).
   Реестр не нужен: работа сдана до первой сводки (новый ученик) — помощник
   увидит её, когда занесёт код. */
create or replace function public.cw_submission_tag(p_attempt uuid, p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_code is null or p_code !~ '^[0-9A-F]{12}$' then return false; end if;
  update public.cw_submissions set tutor_code = p_code
   where attempt = p_attempt and created_at > now() - interval '2 hours';
  return found;
end;
$$;

revoke all on function public.tutor_events_save(text, jsonb) from public, anon, authenticated;
grant execute on function public.tutor_events_save(text, jsonb) to service_role;
revoke all on function public.cw_submission_tag(uuid, text) from public, anon, authenticated;
grant execute on function public.cw_submission_tag(uuid, text) to service_role;

-- ── Сводка для помощника (по ключу) ─────────────────────────────────────

/* { "days": [[код, "YYYY-MM-DD" (Рига), номер подтемы или темы, сам, с подсказкой, неверно, секунд], …],
     "works": [[код, номер записи, slug, название, номер темы, верных, всего, процент, оценка, сдана], …] }
   Номер — «9.1.2» (подтема) или «9.1» (тема, если у задачи нет подтемы).
   Названные коды заносятся в реестр этого ключа (код чужого ключа не отдаётся).
   Заодно удаляет записи старше 12 месяцев. Неверный ключ — null; больше 300
   кодов — ошибка; глубже 120 дней не отдаёт. Изменяет базу, поэтому volatile: только POST. */
create or replace function public.tutor_summary(p_key text, p_codes text[], p_since date)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  hash text;
  since timestamptz;
  codes text[];
begin
  if p_key is null or char_length(p_key) < 32 then return null; end if;
  hash := encode(extensions.digest(p_key, 'sha256'), 'hex');
  if not exists (select 1 from public.tutor_keys k where k.key_hash = hash) then return null; end if;
  if cardinality(coalesce(p_codes, '{}')) > 300 then raise exception 'tutor_summary: too many codes'; end if;

  insert into public.tutor_codes (code, key_hash)
  select distinct c, hash from unnest(coalesce(p_codes, '{}')) as c where c ~ '^[0-9A-F]{12}$'
  on conflict (code) do nothing;
  select coalesce(array_agg(c.code), '{}') into codes
    from public.tutor_codes c where c.key_hash = hash and c.code = any(coalesce(p_codes, '{}'));

  delete from public.tutor_events where created_at < now() - interval '12 months';

  -- День начала — по Риге, как и дни в сводке.
  since := (greatest(coalesce(p_since, current_date - 60), current_date - 120)::timestamp) at time zone 'Europe/Riga';

  return jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(jsonb_build_array(d.code, d.day, d.num, d.ok, d.hint, d.wrong, d.secs) order by d.code, d.day, d.num)
      from (
        select e.code, to_char(e.at at time zone 'Europe/Riga', 'YYYY-MM-DD') as day,
               coalesce(nullif(s.code, ''),
                        substring(coalesce(nullif(t.title_lv, ''), t.title) from '^(\d{1,2}\.\d{1,2})\.?(\s|$)'), '') as num,
               count(*) filter (where e.outcome = 'correct') as ok,
               count(*) filter (where e.outcome = 'hint') as hint,
               count(*) filter (where e.outcome = 'wrong') as wrong,
               coalesce(sum(e.spent_sec), 0) as secs
        from public.tutor_events e
        join public.tasks k on k.id = e.task_id
        left join public.subtopics s on s.id = k.subtopic_id
        left join public.topics t on t.id = k.topic_id
        where e.code = any(codes) and e.at >= since
        group by 1, 2, 3
      ) d
    ), '[]'::jsonb),
    'works', coalesce((
      select jsonb_agg(jsonb_build_array(w.tutor_code, w.id, w.slug, w.title,
               coalesce(substring(coalesce(nullif(t.title_lv, ''), t.title) from '^(\d{1,2}\.\d{1,2})\.?(\s|$)'), ''),
               w.score, w.total, w.percent, w.grade, w.created_at) order by w.created_at)
      from public.cw_submissions w
      left join public.topics t on t.id = w.topic_id
      where w.tutor_code = any(codes) and w.created_at >= since
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.tutor_summary(text, text[], date) from public, anon, authenticated;
grant execute on function public.tutor_summary(text, text[], date) to anon, service_role;

commit;
notify pgrst, 'reload schema';
