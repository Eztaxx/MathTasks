import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isPushEndpoint } from '../worker/push.js';

/* Миграция 038: права, проверки и индексы по аудиту 17.12.2026.
   Проверяется текст SQL; на деле — npm run verify:access. */
describe('миграция 038', () => {
  const sql = readFileSync(new URL('../supabase/migrations/038_security_hardening.sql', import.meta.url), 'utf8');
  const code = sql.replace(/--.*$/gm, '');
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const profile = readFileSync(new URL('../public/profile.js', import.meta.url), 'utf8');

  it('всё в одной транзакции с ограничением ожидания блокировки', () => {
    expect(code.trim()).toMatch(/^begin;\s*set local lock_timeout = '5s';/);
    expect(code).toMatch(/commit;\s*notify pgrst, 'reload schema';\s*$/);
  });

  it('A: служебные функции кодов закрыты и вошедшим', () => {
    expect(code).toMatch(/revoke all on function public\.profile_random_code\(int\), public\.profile_code_hash\(text\)\s+from public, anon, authenticated;/);
  });

  it('B: хеш кода восстановления не читается, а колонки сайта — читаются', () => {
    const grant = code.match(/grant select \(([^)]*)\)\s+on public\.student_profiles to authenticated;/);
    expect(grant).not.toBeNull();
    const columns = grant[1].split(',').map(c => c.trim());
    expect(columns).not.toContain('recovery_hash');
    // Колонки, которые читает profile.js.
    const read = profile.match(/from\('student_profiles'\)\.select\('([^']+)'\)/)[1].split(',');
    for (const column of read) expect(columns).toContain(column);
    // Табличный revoke — перед колоночным grant: иначе он снял бы и его.
    expect(code.indexOf('revoke select on public.student_profiles')).toBeLessThan(code.indexOf('grant select ('));
  });

  it('C: код второго устройства гасится тем же оператором, что его находит', () => {
    const fn = code.slice(code.indexOf('function public.join_by_code'), code.indexOf('$$;', code.indexOf('function public.join_by_code')));
    expect(fn).toMatch(/delete from public\.profile_transfer_codes\s+where code_hash = hashed and expires_at > now\(\)\s+returning profile_id into pid;/);
    expect(fn).not.toMatch(/select profile_id into pid/);
  });

  it('D: публичного чтения бакета нет, список — администратору', () => {
    expect(code).toMatch(/drop policy if exists "Public read task images" on storage\.objects;/);
    expect(code).not.toMatch(/create policy "Public read task images"/);
    expect(code).toMatch(/create policy "Admins read task images" on storage\.objects\s+for select to authenticated\s+using \(bucket_id = 'task-images' and \(select public\.is_admin\(\)\)\);/);
  });

  it('E: жалоба — ровно четыре поля, и сайт шлёт именно их', () => {
    expect(code).toMatch(/revoke insert on public\.task_reports from anon, authenticated;/);
    const grant = code.match(/grant insert \(([^)]*)\) on public\.task_reports to anon, authenticated;/);
    expect(grant[1].split(',').map(c => c.trim()).sort()).toEqual(['kind', 'lang', 'message', 'task_id']);
    const insert = app.match(/from\('task_reports'\)\.insert\(\{([^}]*)\}/)[1];
    expect(insert.match(/^\s*(\w+)\s*[:,]/gm).map(k => k.replace(/[\s:,]/g, '')).sort()).toEqual(['kind', 'lang', 'message', 'task_id']);
  });

  it('F: адрес подписки — тот же список пуш-сервисов, что в воркере', () => {
    const block = code.match(/p_endpoint !~\* \(([\s\S]*?)\) then/)[1];
    const pattern = new RegExp([...block.matchAll(/'([^']*)'/g)].map(m => m[1]).join(''), 'i');
    for (const url of ['https://fcm.googleapis.com/fcm/send/abc', 'https://jmt17.google.com/fcm/send/x',
      'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-db5p.notify.windows.com/w/?token=1',
      'https://web.push.apple.com/QWE', 'https://FCM.googleapis.com:443/fcm/send/abc',
      'http://fcm.googleapis.com/fcm/send/abc', 'https://evil.example/fcm.googleapis.com',
      'https://fcm.googleapis.com.evil.example/x', 'https://notpush.apple.com.evil/x',
      'https://fcm.googleapis.com@evil.example/x', 'https://evilpush.apple.com/x', 'not a url']) {
      expect(pattern.test(url), url).toBe(isPushEndpoint(url));
    }
    expect(code).toMatch(/order by s\.failures asc, coalesce\(s\.last_sent_on, s\.created_at::date\) asc, s\.created_at/);
    // Пересохранение не прощает сбои.
    const save = code.slice(code.indexOf('function public.save_push_subscription'), code.indexOf('function public.due_reminders'));
    expect(save).toMatch(/on conflict \(endpoint\) do update set/);
    expect(save).not.toMatch(/failures\s*=/);
    expect(code).toMatch(/grant execute on function public\.due_reminders\(timestamptz\) to service_role;/);
  });

  it('G: сдача — только контрольная, повтор — только той же работы', () => {
    expect(code).toMatch(/p\.is_published and p\.kind = 'cw';/);
    expect(code).toMatch(/and s\.kind = excluded\.kind and s\.paper_id is not distinct from excluded\.paper_id/);
    expect(code).toMatch(/to service_role;/);
  });

  it('H: индексы и снятый дубль', () => {
    expect(code).toMatch(/create index if not exists idx_exam_paper_items_task on public\.exam_paper_items \(task_id\);/);
    expect(code).toMatch(/idx_student_profiles_recovery on public\.student_profiles \(recovery_hash\)/);
    expect(code).toMatch(/idx_duel_runs_player on public\.duel_runs \(player\);/);
    expect(code).toMatch(/drop index if exists public\.idx_task_tags_task;/);
  });

  it('у переписанных функций search_path пустой', () => {
    const defs = code.match(/security definer[^$]*\$\$/g);
    expect(defs.length).toBe(4);
    for (const def of defs) expect(def).toMatch(/set search_path = ''/);
  });
});
