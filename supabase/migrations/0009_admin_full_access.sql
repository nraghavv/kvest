-- Admin panel: full read access to students, their results and every mock, plus account actions.
-- Every function checks kv_require_admin(), so only users in admin_roles can call them.

-- Platform overview -----------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform public.kv_require_admin();
  select jsonb_build_object(
    'students', (select count(*) from public.profiles p where not exists (select 1 from public.admin_roles a where a.user_id = p.id)),
    'new_7d', (select count(*) from public.profiles p where p.created_at > now() - interval '7 days' and not exists (select 1 from public.admin_roles a where a.user_id = p.id)),
    'active_today', (select count(distinct user_id) from public.daily_activity where day = (now() at time zone 'Asia/Kolkata')::date),
    'active_7d', (select count(distinct user_id) from public.daily_activity where day > (now() at time zone 'Asia/Kolkata')::date - 7),
    'answers_total', (select coalesce(sum(attempted), 0) from public.daily_activity),
    'answers_correct', (select coalesce(sum(correct), 0) from public.daily_activity),
    'mocks_submitted', (select count(*) from public.mock_attempts where status = 'submitted'),
    'mocks_in_progress', (select count(*) from public.mock_attempts where status = 'in_progress'),
    'avg_mock_pct', (select round(avg(greatest(score, 0) / nullif(max_score, 0) * 100)::numeric, 1) from public.mock_attempts where status = 'submitted'),
    'questions_published', (select count(*) from public.questions where status = 'published'),
    'questions_draft', (select count(*) from public.questions where status <> 'published'),
    'by_exam', (select coalesce(jsonb_object_agg(coalesce(target_exam, 'unset'), n), '{}') from (select target_exam, count(*) n from public.profiles p where not exists (select 1 from public.admin_roles a where a.user_id = p.id) group by 1) x),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'active', coalesce(a.active, 0), 'answers', coalesce(a.answers, 0), 'signups', coalesce(s.signups, 0)) order by d.day), '[]')
      from generate_series((now() at time zone 'Asia/Kolkata')::date - 29, (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d(day)
      left join (select day, count(distinct user_id) active, sum(attempted) answers from public.daily_activity group by day) a on a.day = d.day::date
      left join (select (created_at at time zone 'Asia/Kolkata')::date as sday, count(*) signups from public.profiles group by 1) s on s.sday = d.day::date
    ),
    'recent_students', (
      select coalesce(jsonb_agg(x order by x->>'joined' desc), '[]') from (
        select jsonb_build_object('id', p.id, 'name', p.display_name, 'username', p.username, 'email', p.email, 'exam', p.target_exam, 'joined', p.created_at) x
        from public.profiles p where not exists (select 1 from public.admin_roles a where a.user_id = p.id) order by p.created_at desc limit 8) t
    ),
    'mocks', (
      select coalesce(jsonb_agg(x order by (x->>'attempts')::int desc, x->>'title'), '[]') from (
        select jsonb_build_object('id', m.id, 'title', m.title, 'exam', m.exam, 'published', m.is_published, 'questions', m.question_count,
          'attempts', count(a.id), 'avg_pct', round(avg(greatest(a.score, 0) / nullif(a.max_score, 0) * 100)::numeric, 1),
          'high_pct', round(max(greatest(a.score, 0) / nullif(a.max_score, 0) * 100)::numeric, 1)) x
        from public.mock_tests m left join public.mock_attempts a on a.mock_test_id = m.id and a.status = 'submitted'
        where m.owner_id is null and m.kind <> 'daily'
        group by m.id) t
    ),
    'hardest', (
      select coalesce(jsonb_agg(x order by (x->>'accuracy')::numeric), '[]') from (
        select jsonb_build_object('chapter', c.name, 'subject', s.name, 'attempted', sum(u.attempted), 'accuracy', round(sum(u.correct)::numeric / nullif(sum(u.attempted), 0) * 100, 1)) x
        from public.user_chapter_stats u join public.chapters c on c.id = u.chapter_id join public.subjects s on s.id = c.subject_id
        group by c.id, c.name, s.name having sum(u.attempted) >= 5
        order by sum(u.correct)::numeric / nullif(sum(u.attempted), 0) limit 8) t
    )
  ) into r;
  return r;
end; $$;

-- Student list ------------------------------------------------------------------
create or replace function public.admin_students(p_search text default null, p_limit int default 50, p_offset int default 0, p_sort text default 'joined')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  perform public.kv_require_admin();
  return (
    with base as (
      select p.id, p.display_name, p.username, coalesce(p.email, case when u.email like '%@users.kvest-ochre.vercel.app' then null else u.email end) email,
        p.target_exam, p.target_exam_date, p.created_at, u.last_sign_in_at,
        exists (select 1 from public.admin_roles a where a.user_id = p.id) is_admin,
        coalesce((select sum(attempted) from public.daily_activity d where d.user_id = p.id), 0) answered,
        coalesce((select sum(correct) from public.daily_activity d where d.user_id = p.id), 0) correct,
        (select max(day) from public.daily_activity d where d.user_id = p.id) last_active,
        (select count(*) from public.mock_attempts m where m.user_id = p.id and m.status = 'submitted') mocks,
        (select round(avg(greatest(m.score, 0) / nullif(m.max_score, 0) * 100)::numeric, 1) from public.mock_attempts m where m.user_id = p.id and m.status = 'submitted') mock_avg
      from public.profiles p left join auth.users u on u.id = p.id
      where q is null or lower(p.display_name) like '%' || q || '%' or lower(coalesce(p.username, '')) like '%' || q || '%' or lower(coalesce(p.email, u.email, '')) like '%' || q || '%'
    )
    select jsonb_build_object(
      'total', (select count(*) from base),
      'rows', coalesce((select jsonb_agg(to_jsonb(b) - 'created_at' || jsonb_build_object('joined', b.created_at)) from (
        select * from base order by
          case when p_sort = 'active' then coalesce(last_active, '1970-01-01') end desc nulls last,
          case when p_sort = 'answered' then answered end desc nulls last,
          case when p_sort = 'mock_avg' then mock_avg end desc nulls last,
          case when p_sort = 'name' then lower(display_name) end asc,
          created_at desc
        limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) b), '[]')
    )
  );
end; $$;

-- One student, everything ---------------------------------------------------------
create or replace function public.admin_student(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform public.kv_require_admin();
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Student not found' using errcode = 'P0001'; end if;
  select jsonb_build_object(
    'profile', (select to_jsonb(p) || jsonb_build_object(
        'login_email', case when u.email like '%@users.kvest-ochre.vercel.app' then null else u.email end,
        'last_sign_in_at', u.last_sign_in_at,
        'is_admin', exists (select 1 from public.admin_roles a where a.user_id = p.id))
      from public.profiles p left join auth.users u on u.id = p.id where p.id = p_user),
    'totals', (select jsonb_build_object('answered', coalesce(sum(attempted), 0), 'correct', coalesce(sum(correct), 0), 'time_sec', coalesce(sum(time_spent_sec), 0), 'days_active', count(*))
      from public.daily_activity where user_id = p_user),
    'subjects', (select coalesce(jsonb_agg(x order by x->>'subject'), '[]') from (
        select jsonb_build_object('subject', s.name, 'attempted', sum(u.attempted), 'correct', sum(u.correct), 'unattempted', sum(u.unattempted), 'time_sum', sum(u.time_sum)) x
        from public.user_chapter_stats u join public.chapters c on c.id = u.chapter_id join public.subjects s on s.id = c.subject_id
        where u.user_id = p_user group by s.name) t),
    'chapters', (select coalesce(jsonb_agg(x order by (x->>'attempted')::int desc), '[]') from (
        select jsonb_build_object('chapter', c.name, 'subject', s.name, 'attempted', sum(u.attempted), 'correct', sum(u.correct), 'time_sum', sum(u.time_sum)) x
        from public.user_chapter_stats u join public.chapters c on c.id = u.chapter_id join public.subjects s on s.id = c.subject_id
        where u.user_id = p_user group by c.id, c.name, s.name) t),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'attempted', attempted, 'correct', correct) order by day), '[]')
      from public.daily_activity where user_id = p_user and day > (now() at time zone 'Asia/Kolkata')::date - 60),
    'mocks', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'mock_id', m.id, 'title', m.title, 'status', a.status, 'score', a.score, 'max', a.max_score,
        'correct', a.correct, 'incorrect', a.incorrect, 'unattempted', a.unattempted, 'time_sec', a.time_spent_sec,
        'started_at', a.started_at, 'submitted_at', a.submitted_at, 'auto', a.auto_submitted) order by a.started_at desc), '[]')
      from public.mock_attempts a join public.mock_tests m on m.id = a.mock_test_id where a.user_id = p_user),
    'practice', (select jsonb_build_object('sessions', count(*), 'completed', count(completed_at)) from public.practice_sessions where user_id = p_user),
    'mistakes', (select jsonb_build_object('total', count(*), 'revised', count(*) filter (where revised),
        'by_category', coalesce((select jsonb_object_agg(coalesce(category, 'untagged'), n) from (select category, count(*) n from public.mistake_book where user_id = p_user group by 1) c), '{}'))
      from public.mistake_book where user_id = p_user)
  ) into r;
  return r;
end; $$;

-- One mock: every submitted attempt + per-question correctness -----------------------
create or replace function public.admin_mock_results(p_mock uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform public.kv_require_admin();
  if not exists (select 1 from public.mock_tests where id = p_mock) then raise exception 'Mock not found' using errcode = 'P0001'; end if;
  select jsonb_build_object(
    'mock', (select jsonb_build_object('id', id, 'title', title, 'exam', exam, 'kind', kind, 'duration', duration_minutes, 'questions', question_count, 'published', is_published, 'created_at', created_at)
      from public.mock_tests where id = p_mock),
    'attempts', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'user_id', p.id, 'name', p.display_name, 'username', p.username, 'email', p.email,
        'status', a.status, 'score', a.score, 'max', a.max_score, 'correct', a.correct, 'incorrect', a.incorrect, 'unattempted', a.unattempted,
        'time_sec', a.time_spent_sec, 'submitted_at', a.submitted_at, 'auto', a.auto_submitted) order by a.score desc nulls last, a.submitted_at), '[]')
      from public.mock_attempts a join public.profiles p on p.id = a.user_id where a.mock_test_id = p_mock),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'code', q.code, 'position', mq.position, 'section', mq.section, 'qtype', q.qtype,
        'attempted', coalesce(st.attempted, 0), 'correct', coalesce(st.correct, 0)) order by mq.position), '[]')
      from public.mock_test_questions mq join public.questions q on q.id = mq.question_id
      left join lateral (
        select count(*) filter (where (a.results -> q.id::text ->> 'c') is not null) attempted,
               count(*) filter (where (a.results -> q.id::text ->> 'c') = 'true') correct
        from public.mock_attempts a where a.mock_test_id = p_mock and a.status = 'submitted') st on true
      where mq.mock_test_id = p_mock)
  ) into r;
  return r;
end; $$;

-- Actions --------------------------------------------------------------------------
create or replace function public.admin_set_admin(p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.kv_require_admin();
begin
  if p_user = me and not p_on then raise exception 'You cannot remove your own admin access.' using errcode = 'P0001'; end if;
  if p_on then
    insert into public.admin_roles (user_id, role) values (p_user, 'admin') on conflict (user_id) do update set role = 'admin';
  else
    delete from public.admin_roles where user_id = p_user;
  end if;
end; $$;

-- Permanently deletes the account and all of its data (cascades from auth.users).
create or replace function public.admin_delete_student(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.kv_require_admin();
begin
  if p_user = me then raise exception 'You cannot delete your own account here.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.admin_roles where user_id = p_user) then
    raise exception 'Remove admin access first, then delete.' using errcode = 'P0001';
  end if;
  delete from auth.users where id = p_user;
end; $$;

do $$
declare f text;
begin
  foreach f in array array['admin_overview()', 'admin_students(text,int,int,text)', 'admin_student(uuid)', 'admin_mock_results(uuid)',
                           'admin_set_admin(uuid,boolean)', 'admin_delete_student(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
