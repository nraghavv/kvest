-- Kvest — server logic inside Postgres.
-- Students call these through Supabase's REST API (rpc). Every function runs as the
-- owner (security definer), identifies the caller with auth.uid(), checks ownership,
-- and never returns an answer key before the student has answered.

-- ===========================================================================
-- Small helpers
-- ===========================================================================
create or replace function public.kv_uid()
returns uuid language plpgsql stable as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return u;
end; $$;

create or replace function public.kv_bit_get(b bytea, n int)
returns boolean language sql immutable as $$
  select case when n < 0 or n >= length(b) * 8 then false else get_bit(b, n) = 1 end;
$$;

create or replace function public.kv_bit_set(b bytea, n int, v boolean)
returns bytea language plpgsql immutable as $$
declare need int := n / 8 + 1;
begin
  if length(b) < need then b := b || decode(repeat('00', need - length(b)), 'hex'); end if;
  return set_bit(b, n, case when v then 1 else 0 end);
end; $$;

-- Normalise an untrusted response for a question type.
create or replace function public.kv_normalise(p_qtype text, p_resp jsonb)
returns jsonb language plpgsql immutable as $$
declare
  opts text[];
  num text;
begin
  if p_resp is null or jsonb_typeof(p_resp) <> 'object' then return '{}'::jsonb; end if;
  if p_qtype = 'numerical' then
    num := left(trim(coalesce(p_resp->>'numeric', '')), 32);
    if num = '' then return '{}'::jsonb; end if;
    return jsonb_build_object('numeric', num);
  end if;
  if jsonb_typeof(p_resp->'options') <> 'array' then return '{}'::jsonb; end if;
  select array_agg(distinct o order by o) into opts
  from jsonb_array_elements_text(p_resp->'options') o
  where o ~ '^[A-H]$';
  if opts is null or array_length(opts, 1) is null then return '{}'::jsonb; end if;
  if p_qtype = 'single' then opts := opts[1:1]; end if;
  return jsonb_build_object('options', to_jsonb(opts));
end; $$;

-- Grade a normalised response. Rule: {"correct":4,"wrong":-1,"partial":1}
-- Returns {a: attempted, c: correct (null if not attempted), p: partial, m: marks}
create or replace function public.kv_grade(p_qtype text, p_key public.question_answers, p_resp jsonb, p_rule jsonb)
returns jsonb language plpgsql immutable as $$
declare
  r_correct numeric := coalesce((p_rule->>'correct')::numeric, 4);
  r_wrong numeric := coalesce((p_rule->>'wrong')::numeric, -1);
  r_partial numeric := coalesce((p_rule->>'partial')::numeric, 0);
  v numeric;
  chosen text[];
  ok boolean;
begin
  if p_qtype = 'numerical' then
    if p_resp->>'numeric' is null then return jsonb_build_object('a', false, 'c', null, 'p', false, 'm', 0); end if;
    begin
      v := (p_resp->>'numeric')::numeric;
    exception when others then
      return jsonb_build_object('a', true, 'c', false, 'p', false, 'm', r_wrong);
    end;
    ok := p_key.numeric_value is not null and abs(v - p_key.numeric_value) <= coalesce(p_key.numeric_tolerance, 0) + 1e-9;
    return jsonb_build_object('a', true, 'c', ok, 'p', false, 'm', case when ok then r_correct else r_wrong end);
  end if;

  select array_agg(x order by x) into chosen from jsonb_array_elements_text(coalesce(p_resp->'options', '[]'::jsonb)) x;
  if chosen is null then return jsonb_build_object('a', false, 'c', null, 'p', false, 'm', 0); end if;

  if p_qtype = 'single' then
    ok := array_length(chosen, 1) = 1 and chosen[1] = any(p_key.correct_options);
    return jsonb_build_object('a', true, 'c', ok, 'p', false, 'm', case when ok then r_correct else r_wrong end);
  end if;

  -- multiple correct: any wrong option → negative; all correct → full; subset → partial per option
  if exists (select 1 from unnest(chosen) o where not (o = any(p_key.correct_options))) then
    return jsonb_build_object('a', true, 'c', false, 'p', false, 'm', r_wrong);
  end if;
  if array_length(chosen, 1) = array_length(p_key.correct_options, 1) then
    return jsonb_build_object('a', true, 'c', true, 'p', false, 'm', r_correct);
  end if;
  return jsonb_build_object('a', true, 'c', false, 'p', true, 'm', r_partial * array_length(chosen, 1));
end; $$;

create or replace function public.kv_question_rule(q public.questions)
returns jsonb language sql immutable as $$
  select jsonb_build_object('correct', q.marks, 'wrong', -abs(q.negative_marks), 'partial', case when q.qtype = 'multiple' then 1 else 0 end);
$$;

create or replace function public.kv_key_json(k public.question_answers)
returns jsonb language sql immutable as $$
  select jsonb_build_object('k', to_jsonb(k.correct_options), 'n', k.numeric_value, 'tol', k.numeric_tolerance);
$$;

-- Questions inside the caller's running mock (their keys and solutions stay hidden).
create or replace function public.kv_is_locked(p_user uuid, p_question uuid)
returns boolean language sql stable as $$
  select exists (
    select 1 from public.mock_attempts a
    join public.mock_test_questions mq on mq.mock_test_id = a.mock_test_id
    where a.user_id = p_user and a.status = 'in_progress' and a.deadline_at > now() and mq.question_id = p_question
  );
$$;

-- ===========================================================================
-- Recording a graded answer into the compact aggregates
-- ===========================================================================
create or replace function public.kv_record(p_user uuid, p_q public.questions, p_correct boolean, p_time int, p_source text, p_at timestamptz default now())
returns void language plpgsql as $$
declare
  day_ist date := (p_at at time zone 'Asia/Kolkata')::date;
  t int := greatest(0, least(coalesce(p_time, 0), 36000));
begin
  insert into public.user_chapter_stats as s (user_id, chapter_id, difficulty, attempted, correct, unattempted, time_sum)
  values (p_user, p_q.chapter_id, p_q.difficulty,
          case when p_correct is null then 0 else 1 end,
          case when p_correct then 1 else 0 end,
          case when p_correct is null then 1 else 0 end,
          case when p_correct is null then 0 else t end)
  on conflict (user_id, chapter_id, difficulty) do update set
    attempted = s.attempted + excluded.attempted,
    correct = s.correct + excluded.correct,
    unattempted = s.unattempted + excluded.unattempted,
    time_sum = s.time_sum + excluded.time_sum;

  if p_correct is null then return; end if;

  insert into public.user_chapter_trend as tr (user_id, chapter_id, first_n, first_correct, recent_bits, recent_n)
  values (p_user, p_q.chapter_id, 1, case when p_correct then 1 else 0 end, case when p_correct then 1 else 0 end, 1)
  on conflict (user_id, chapter_id) do update set
    first_n = least(tr.first_n + 1, 5),
    first_correct = tr.first_correct + case when tr.first_n < 5 and p_correct then 1 else 0 end,
    recent_bits = (((tr.recent_bits << 1) | case when p_correct then 1 else 0 end) & 31)::smallint,
    recent_n = least(tr.recent_n + 1, 5);

  insert into public.user_progress as up (user_id, attempted, last_correct, recent, updated_at)
  values (p_user, public.kv_bit_set(''::bytea, p_q.seq, true), public.kv_bit_set(''::bytea, p_q.seq, p_correct),
          jsonb_build_array(jsonb_build_object('q', p_q.id, 'ch', p_q.chapter_id, 'c', p_correct, 's', p_source, 'at', p_at)), now())
  on conflict (user_id) do update set
    attempted = public.kv_bit_set(up.attempted, p_q.seq, true),
    last_correct = public.kv_bit_set(up.last_correct, p_q.seq, p_correct),
    recent = (jsonb_build_array(jsonb_build_object('q', p_q.id, 'ch', p_q.chapter_id, 'c', p_correct, 's', p_source, 'at', p_at))
              || coalesce((select jsonb_agg(e) from (select e from jsonb_array_elements(up.recent) with ordinality x(e, i) where i <= 9) z), '[]'::jsonb)),
    updated_at = now();

  insert into public.daily_activity as d (user_id, day, attempted, correct, time_spent_sec)
  values (p_user, day_ist, 1, case when p_correct then 1 else 0 end, t)
  on conflict (user_id, day) do update set
    attempted = d.attempted + 1,
    correct = d.correct + excluded.correct,
    time_spent_sec = d.time_spent_sec + excluded.time_spent_sec;
  -- keep ~4 months of daily rows per student
  if random() < 0.05 then
    delete from public.daily_activity where user_id = p_user and day < day_ist - 120;
  end if;

  if not p_correct then
    insert into public.mistake_book as mb (user_id, question_id, first_wrong_at, last_wrong_at, wrong_count)
    values (p_user, p_q.id, p_at, p_at, 1)
    on conflict (user_id, question_id) do update set
      last_wrong_at = excluded.last_wrong_at,
      wrong_count = mb.wrong_count + 1,
      retry_correct = case when mb.revised then false else mb.retry_correct end;
    -- cap the mistake book at 300 entries per student (drop oldest revised first)
    if random() < 0.1 then
      delete from public.mistake_book where user_id = p_user and question_id in (
        select question_id from public.mistake_book where user_id = p_user
        order by revised desc, last_wrong_at asc
        offset 0 limit greatest(0, (select count(*) from public.mistake_book where user_id = p_user) - 300));
    end if;
  else
    update public.mistake_book set retry_correct = true
    where user_id = p_user and question_id = p_q.id and last_wrong_at < p_at;
  end if;
end; $$;

-- ===========================================================================
-- Practice
-- ===========================================================================
create or replace function public.kv_pick(
  p_user uuid, p_exam text, p_count int, p_subject uuid, p_chapter uuid, p_topic uuid,
  p_difficulty text, p_qtype text, p_pool text, p_chapters uuid[]
) returns uuid[] language sql stable as $$
  with prog as (select coalesce((select attempted from public.user_progress where user_id = p_user), ''::bytea) a,
                       coalesce((select last_correct from public.user_progress where user_id = p_user), ''::bytea) c)
  select coalesce(array_agg(id), '{}') from (
    select q.id
    from public.questions q, prog
    where q.status = 'published'
      and q.exams @> array[p_exam]
      and (p_subject is null or q.subject_id = p_subject)
      and (p_chapter is null or q.chapter_id = p_chapter)
      and (p_topic is null or q.topic_id = p_topic)
      and (p_chapters is null or q.chapter_id = any(p_chapters))
      and (p_difficulty is null or q.difficulty = p_difficulty)
      and (p_qtype is null or q.qtype = p_qtype)
      and case coalesce(p_pool, 'all')
        when 'unattempted' then not public.kv_bit_get(prog.a, q.seq)
        when 'attempted' then public.kv_bit_get(prog.a, q.seq)
        when 'incorrect' then exists (select 1 from public.mistake_book m where m.user_id = p_user and m.question_id = q.id)
        when 'bookmarked' then exists (select 1 from public.bookmarks b where b.user_id = p_user and b.question_id = q.id)
        else true end
    order by random()
    limit least(greatest(coalesce(p_count, 10), 1), 100)
  ) s;
$$;

create or replace function public.kv_new_session(p_user uuid, p_mode text, p_kind text, p_title text, p_ids uuid[])
returns uuid language plpgsql as $$
declare sid uuid;
begin
  if p_ids is null or array_length(p_ids, 1) is null then
    raise exception 'No questions match these settings yet. Try widening the filters.' using errcode = 'P0001';
  end if;
  insert into public.practice_sessions (user_id, mode, kind, title, question_ids)
  values (p_user, case when p_mode = 'test' then 'test' else 'practice' end, p_kind, left(coalesce(p_title, 'Practice session'), 120), p_ids)
  returning id into sid;
  -- keep the 30 most recent sessions per student
  delete from public.practice_sessions where user_id = p_user and id in (
    select id from public.practice_sessions where user_id = p_user order by created_at desc offset 30);
  return sid;
end; $$;

create or replace function public.create_practice_session(
  p_exam text, p_count int default 10, p_subject uuid default null, p_chapter uuid default null, p_topic uuid default null,
  p_difficulty text default null, p_qtype text default null, p_pool text default 'all', p_mode text default 'practice',
  p_title text default null, p_chapters uuid[] default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := public.kv_uid();
begin
  if p_exam not in ('jee_main','jee_advanced','neet') then raise exception 'Invalid exam'; end if;
  return public.kv_new_session(u, p_mode, 'custom',
    coalesce(p_title, case when p_mode = 'test' then 'Test-mode session' else 'Practice session' end),
    public.kv_pick(u, p_exam, p_count, p_subject, p_chapter, p_topic, nullif(p_difficulty, 'all'), nullif(p_qtype, 'all'), p_pool, p_chapters));
end; $$;

create or replace function public.create_session_from_ids(p_ids uuid[], p_mode text default 'practice', p_title text default 'Selected questions')
returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := public.kv_uid(); ids uuid[];
begin
  select coalesce(array_agg(q.id), '{}') into ids
  from (select distinct unnest(p_ids[1:50]) id) x join public.questions q on q.id = x.id and q.status = 'published';
  return public.kv_new_session(u, p_mode, 'bank', p_title, ids);
end; $$;

create or replace function public.create_revision_session(
  p_source text, p_count int default 10, p_mode text default 'practice', p_exam text default null,
  p_chapters uuid[] default null, p_chapter uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  ids uuid[];
  n int := least(greatest(coalesce(p_count, 10), 1), 50);
  titles jsonb := '{"mistakes":"Mistake Book revision","unrevised":"Unrevised mistakes","bookmarks":"Bookmarked questions","attempted":"Previously attempted questions","weak":"Weak chapter revision"}';
begin
  if p_source in ('mistakes','unrevised') then
    select coalesce(array_agg(id), '{}') into ids from (
      select m.question_id id from public.mistake_book m join public.questions q on q.id = m.question_id and q.status = 'published'
      where m.user_id = u and (p_source = 'mistakes' or not m.revised) and (p_chapter is null or q.chapter_id = p_chapter)
      order by random() limit n) s;
  elsif p_source = 'bookmarks' then
    select coalesce(array_agg(id), '{}') into ids from (
      select b.question_id id from public.bookmarks b join public.questions q on q.id = b.question_id and q.status = 'published'
      where b.user_id = u order by random() limit n) s;
  elsif p_source = 'attempted' then
    ids := public.kv_pick(u, coalesce(p_exam, 'jee_main'), n, null, null, null, null, null, 'attempted', null);
    if p_exam is null then
      ids := ids || public.kv_pick(u, 'neet', n, null, null, null, null, null, 'attempted', null);
    end if;
  elsif p_source = 'weak' then
    if p_chapters is null or p_exam is null then raise exception 'No weak chapters detected yet.' using errcode = 'P0001'; end if;
    ids := public.kv_pick(u, p_exam, n, null, null, null, null, null, 'all', p_chapters);
  else
    raise exception 'Choose what to revise.' using errcode = 'P0001';
  end if;
  if array_length(ids, 1) is null then raise exception 'Nothing to revise here yet.' using errcode = 'P0001'; end if;
  return public.kv_new_session(u, p_mode, 'revision', titles->>p_source, ids[1:n]);
end; $$;

-- Grade one answer in practice mode (or from the question bank when p_session is null).
create or replace function public.submit_answer(p_question uuid, p_session uuid default null, p_response jsonb default '{}', p_time int default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  q public.questions;
  k public.question_answers;
  s public.practice_sessions;
  resp jsonb;
  g jsonb;
  src text := 'bank';
begin
  select * into q from public.questions where id = p_question and status = 'published';
  if not found then raise exception 'Question not found' using errcode = 'P0001'; end if;
  if public.kv_is_locked(u, p_question) then
    raise exception 'This question is part of a mock test you are taking. Finish the mock first.' using errcode = 'P0001';
  end if;
  if p_session is not null then
    select * into s from public.practice_sessions where id = p_session and user_id = u for update;
    if not found or not (p_question = any(s.question_ids)) then raise exception 'Question is not part of this session' using errcode = 'P0001'; end if;
    if s.mode <> 'practice' then raise exception 'Test-mode answers are submitted together at the end' using errcode = 'P0001'; end if;
    src := case when s.kind = 'revision' then 'revision' else 'practice' end;
  end if;
  select * into k from public.question_answers where question_id = p_question;
  if not found then raise exception 'Answer key missing for this question' using errcode = 'P0001'; end if;

  resp := public.kv_normalise(q.qtype, p_response);
  g := public.kv_grade(q.qtype, k, resp, public.kv_question_rule(q));
  if not (g->>'a')::boolean then raise exception 'Choose an answer first' using errcode = 'P0001'; end if;

  perform public.kv_record(u, q, (g->>'c')::boolean, p_time, src);
  if p_session is not null then
    update public.practice_sessions
      set results = results || jsonb_build_object(p_question::text, jsonb_build_object('r', resp, 'c', g->'c', 'm', g->'m', 'p', g->'p'))
      where id = p_session;
  end if;
  if src = 'revision' then
    update public.mistake_book set revised = true, revised_at = now() where user_id = u and question_id = p_question;
  end if;
  return jsonb_build_object('c', g->'c', 'p', g->'p', 'm', g->'m') || public.kv_key_json(k);
end; $$;

-- Finish a test-mode session: grade everything with exam-style (question) marking.
create or replace function public.submit_test_session(p_session uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  s public.practice_sessions;
  q public.questions;
  k public.question_answers;
  a jsonb;
  resp jsonb;
  g jsonb;
  res jsonb := '{}';
  v_score numeric := 0;
  v_max numeric := 0;
  src text;
begin
  select * into s from public.practice_sessions where id = p_session and user_id = u for update;
  if not found then raise exception 'Session not found' using errcode = 'P0001'; end if;
  if s.mode <> 'test' then raise exception 'Not a test-mode session' using errcode = 'P0001'; end if;
  if s.completed_at is not null then return jsonb_build_object('score', s.score, 'max', s.max_score, 'already', true); end if;
  src := case when s.kind = 'revision' then 'revision' else 'test' end;

  for q in select * from public.questions where id = any(s.question_ids) loop
    v_max := v_max + q.marks;
    select x into a from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb)) x where x->>'q' = q.id::text limit 1;
    if a is null then continue; end if;
    select * into k from public.question_answers where question_id = q.id;
    if not found then continue; end if;
    resp := public.kv_normalise(q.qtype, a->'r');
    g := public.kv_grade(q.qtype, k, resp, public.kv_question_rule(q));
    if not (g->>'a')::boolean then continue; end if;
    v_score := v_score + (g->>'m')::numeric;
    res := res || jsonb_build_object(q.id::text, jsonb_build_object('r', resp, 'c', g->'c', 'm', g->'m', 'p', g->'p'));
    perform public.kv_record(u, q, (g->>'c')::boolean, coalesce((a->>'t')::int, 0), src);
  end loop;

  update public.practice_sessions set results = res, completed_at = now(), score = v_score, max_score = v_max where id = p_session;
  return jsonb_build_object('score', v_score, 'max', v_max);
end; $$;

-- Answer keys for a session the student may review: answered questions (practice) or all (finished test).
create or replace function public.get_session_keys(p_session uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  s public.practice_sessions;
begin
  select * into s from public.practice_sessions where id = p_session and user_id = u;
  if not found then raise exception 'Session not found' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_object_agg(k.question_id, public.kv_key_json(k))
    from public.question_answers k
    where k.question_id = any(s.question_ids)
      and ((s.mode = 'test' and s.completed_at is not null) or (s.mode = 'practice' and s.results ? k.question_id::text))
      and not public.kv_is_locked(u, k.question_id)
  ), '{}'::jsonb);
end; $$;

-- Answer key + written solution for one question (blocked while it is in a running mock).
create or replace function public.get_solution(p_question uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  k public.question_answers;
begin
  if not exists (select 1 from public.questions where id = p_question and status = 'published') then
    raise exception 'Question not found' using errcode = 'P0001';
  end if;
  if public.kv_is_locked(u, p_question) then
    raise exception 'Finish your ongoing mock test to see this solution.' using errcode = 'P0001';
  end if;
  select * into k from public.question_answers where question_id = p_question;
  return public.kv_key_json(k) || jsonb_build_object('sol', coalesce((select body from public.question_solutions where question_id = p_question), ''));
end; $$;

create or replace function public.question_status(p_questions uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  -- For each question: a = ever answered, c = last answer correct, b = bookmarked
  select coalesce(jsonb_object_agg(q.id, jsonb_build_object(
      'a', public.kv_bit_get(coalesce(p.attempted, ''::bytea), q.seq),
      'c', public.kv_bit_get(coalesce(p.last_correct, ''::bytea), q.seq),
      'b', exists (select 1 from public.bookmarks b where b.user_id = auth.uid() and b.question_id = q.id))), '{}'::jsonb)
  from public.questions q
  left join public.user_progress p on p.user_id = auth.uid()
  where q.id = any(p_questions[1:100]) and auth.uid() is not null;
$$;

-- ===========================================================================
-- Mock tests
-- ===========================================================================
create or replace function public.kv_finalize_mock(p_attempt uuid, p_auto boolean)
returns void language plpgsql as $$
declare
  a public.mock_attempts;
  m public.mock_tests;
  q public.questions;
  k public.question_answers;
  item record;
  saved jsonb;
  resp jsonb;
  g jsonb;
  rule jsonb;
  res jsonb := '{}';
  subj jsonb := '{}';
  chap jsonb := '{}';
  sname text; cname text;
  v_score numeric := 0; v_max numeric := 0;
  n_c int := 0; n_w int := 0; n_u int := 0;
  sub_at timestamptz;
  elapsed int;
  t int;
  cstate text;
begin
  select * into a from public.mock_attempts where id = p_attempt for update;
  if not found or a.status = 'submitted' then return; end if;
  select * into m from public.mock_tests where id = a.mock_test_id;
  sub_at := least(now(), a.deadline_at);
  elapsed := greatest(0, extract(epoch from (sub_at - a.started_at))::int);

  for item in
    select mq.question_id, mq.position from public.mock_test_questions mq where mq.mock_test_id = a.mock_test_id order by mq.position
  loop
    select * into q from public.questions where id = item.question_id;
    if not found then continue; end if;
    k := null;
    select * into k from public.question_answers where question_id = q.id;
    rule := coalesce(m.marking->q.qtype, '{"correct":4,"wrong":-1}'::jsonb);
    saved := a.responses->(q.id::text);
    resp := public.kv_normalise(q.qtype, saved->'r');
    if k.question_id is null then
      g := jsonb_build_object('a', false, 'c', null, 'p', false, 'm', 0);
    else
      g := public.kv_grade(q.qtype, k, resp, rule);
    end if;
    v_max := v_max + coalesce((rule->>'correct')::numeric, 4);
    v_score := v_score + (g->>'m')::numeric;
    cstate := case when not (g->>'a')::boolean then 'u' when (g->>'c')::boolean then 'c' else 'w' end;
    if cstate = 'u' then n_u := n_u + 1; elsif cstate = 'c' then n_c := n_c + 1; else n_w := n_w + 1; end if;
    t := least(coalesce((saved->>'t')::int, 0), elapsed);
    res := res || jsonb_build_object(q.id::text, jsonb_build_object('c', g->'c', 'm', g->'m'));

    select s.name into sname from public.subjects s where s.id = q.subject_id;
    select c.name into cname from public.chapters c where c.id = q.chapter_id;
    subj := jsonb_set(subj, array[sname], jsonb_build_object(
      'key', sname, 'label', sname,
      'total', coalesce((subj->sname->>'total')::int, 0) + 1,
      'correct', coalesce((subj->sname->>'correct')::int, 0) + (cstate = 'c')::int,
      'incorrect', coalesce((subj->sname->>'incorrect')::int, 0) + (cstate = 'w')::int,
      'unattempted', coalesce((subj->sname->>'unattempted')::int, 0) + (cstate = 'u')::int,
      'score', coalesce((subj->sname->>'score')::numeric, 0) + (g->>'m')::numeric,
      'max', coalesce((subj->sname->>'max')::numeric, 0) + coalesce((rule->>'correct')::numeric, 4)));
    chap := jsonb_set(chap, array[q.chapter_id::text], jsonb_build_object(
      'key', q.chapter_id, 'label', cname,
      'total', coalesce((chap->(q.chapter_id::text)->>'total')::int, 0) + 1,
      'correct', coalesce((chap->(q.chapter_id::text)->>'correct')::int, 0) + (cstate = 'c')::int,
      'incorrect', coalesce((chap->(q.chapter_id::text)->>'incorrect')::int, 0) + (cstate = 'w')::int,
      'unattempted', coalesce((chap->(q.chapter_id::text)->>'unattempted')::int, 0) + (cstate = 'u')::int,
      'score', coalesce((chap->(q.chapter_id::text)->>'score')::numeric, 0) + (g->>'m')::numeric,
      'max', coalesce((chap->(q.chapter_id::text)->>'max')::numeric, 0) + coalesce((rule->>'correct')::numeric, 4)));

    perform public.kv_record(a.user_id, q, case when cstate = 'u' then null else (g->>'c')::boolean end, t, 'mock', sub_at);
  end loop;

  update public.mock_attempts set
    status = 'submitted', submitted_at = sub_at, auto_submitted = p_auto or now() >= a.deadline_at,
    results = res, score = v_score, max_score = v_max, correct = n_c, incorrect = n_w, unattempted = n_u,
    time_spent_sec = elapsed,
    summary = jsonb_build_object(
      'subjects', coalesce((select jsonb_agg(v) from jsonb_each(subj) e(k2, v)), '[]'::jsonb),
      'chapters', coalesce((select jsonb_agg(v) from jsonb_each(chap) e(k2, v)), '[]'::jsonb))
  where id = p_attempt;
end; $$;

create or replace function public.close_expired_mocks()
returns int language plpgsql security definer set search_path = public as $$
declare u uuid := public.kv_uid(); r record; n int := 0;
begin
  for r in select id from public.mock_attempts where user_id = u and status = 'in_progress' and deadline_at < now() - interval '20 seconds' loop
    perform public.kv_finalize_mock(r.id, true);
    n := n + 1;
  end loop;
  return n;
end; $$;

create or replace function public.start_mock(p_mock uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  m public.mock_tests;
  open_a public.mock_attempts;
  aid uuid;
begin
  select * into m from public.mock_tests where id = p_mock and ((owner_id is null and is_published) or owner_id = u);
  if not found then raise exception 'Mock test not found' using errcode = 'P0001'; end if;
  if m.question_count = 0 then raise exception 'This mock has no questions yet.' using errcode = 'P0001'; end if;
  select * into open_a from public.mock_attempts where user_id = u and mock_test_id = p_mock and status = 'in_progress';
  if found then
    if open_a.deadline_at + interval '20 seconds' > now() then return open_a.id; end if;
    perform public.kv_finalize_mock(open_a.id, true);
  end if;
  insert into public.mock_attempts (user_id, mock_test_id, deadline_at)
  values (u, p_mock, now() + make_interval(mins => m.duration_minutes))
  returning id into aid;
  -- keep full answer detail for the 15 most recent attempts; older ones keep scores only
  update public.mock_attempts set responses = '{}', results = null
  where user_id = u and status = 'submitted' and id in (
    select id from public.mock_attempts where user_id = u and status = 'submitted' order by started_at desc offset 15);
  return aid;
end; $$;

-- Autosave. Returns the server clock (ms) so the client can correct its timer.
create or replace function public.save_mock(p_attempt uuid, p_items jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  a public.mock_attempts;
  it jsonb;
  q public.questions;
  resp jsonb;
  st text;
  has boolean;
  patch jsonb := '{}';
  elapsed int;
begin
  select * into a from public.mock_attempts where id = p_attempt and user_id = u for update;
  if not found then raise exception 'Attempt not found' using errcode = 'P0001'; end if;
  if a.status <> 'in_progress' then raise exception 'closed: This test has already been submitted.' using errcode = 'P0001'; end if;
  if now() > a.deadline_at + interval '20 seconds' then raise exception 'closed: Time is up.' using errcode = 'P0001'; end if;
  elapsed := extract(epoch from (now() - a.started_at))::int + 5;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) limit 200 loop
    select qq.* into q from public.questions qq
      join public.mock_test_questions mq on mq.question_id = qq.id and mq.mock_test_id = a.mock_test_id
      where qq.id = (it->>'q')::uuid;
    if not found then continue; end if;
    resp := public.kv_normalise(q.qtype, it->'r');
    has := resp ? 'options' or resp ? 'numeric';
    st := coalesce(it->>'s', 'not_answered');
    if st not in ('not_answered','answered','marked','answered_marked') then st := 'not_answered'; end if;
    if not has and st = 'answered' then st := 'not_answered'; end if;
    if not has and st = 'answered_marked' then st := 'marked'; end if;
    if has and st = 'not_answered' then st := 'answered'; end if;
    patch := patch || jsonb_build_object(q.id::text, jsonb_build_object(
      'r', resp, 's', st, 't', least(greatest(coalesce((it->>'t')::int, 0), 0), elapsed)));
  end loop;
  update public.mock_attempts set responses = responses || patch where id = p_attempt;
  return (extract(epoch from now()) * 1000)::bigint;
end; $$;

create or replace function public.submit_mock(p_attempt uuid, p_auto boolean default false)
returns boolean language plpgsql security definer set search_path = public as $$
declare u uuid := public.kv_uid();
begin
  if not exists (select 1 from public.mock_attempts where id = p_attempt and user_id = u) then
    raise exception 'Attempt not found' using errcode = 'P0001';
  end if;
  perform public.kv_finalize_mock(p_attempt, p_auto);
  return true;
end; $$;

-- Keys for a finished attempt (solutions are fetched one at a time with get_solution).
create or replace function public.get_mock_keys(p_attempt uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := public.kv_uid(); a public.mock_attempts;
begin
  select * into a from public.mock_attempts where id = p_attempt and user_id = u and status = 'submitted';
  if not found then raise exception 'Result not available' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_object_agg(k.question_id, public.kv_key_json(k))
    from public.question_answers k join public.mock_test_questions mq on mq.question_id = k.question_id
    where mq.mock_test_id = a.mock_test_id), '{}'::jsonb);
end; $$;

create or replace function public.get_daily_challenge(p_exam text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_uid();
  d date := (now() at time zone 'Asia/Kolkata')::date;
  mid uuid;
  tpl public.exam_templates;
begin
  if p_exam not in ('jee_main','jee_advanced','neet') then raise exception 'Invalid exam'; end if;
  select id into mid from public.mock_tests where kind = 'daily' and exam = p_exam and daily_date = d;
  if found then return mid; end if;
  select * into tpl from public.exam_templates where exam = p_exam and is_active order by created_at limit 1;
  begin
    insert into public.mock_tests (title, exam, kind, template_id, duration_minutes, marking, description, is_published, daily_date)
    values ('Daily challenge · ' || to_char(d, 'DD Mon'), p_exam, 'daily', tpl.id, 20,
            coalesce(tpl.marking, '{"single":{"correct":4,"wrong":-1},"multiple":{"correct":4,"wrong":-2,"partial":1},"numerical":{"correct":4,"wrong":-1}}'),
            'Ten questions, twenty minutes. A new set every day.', true, d)
    returning id into mid;
  exception when unique_violation then
    select id into mid from public.mock_tests where kind = 'daily' and exam = p_exam and daily_date = d;
    return mid;
  end;
  insert into public.mock_test_questions (mock_test_id, question_id, position, section)
  select mid, x.id, row_number() over (order by x.sort_order, x.h), x.sname from (
    select q.id, s.sort_order, s.name sname, md5(q.id::text || d::text) h
    from public.questions q join public.subjects s on s.id = q.subject_id
    where q.status = 'published' and q.exams @> array[p_exam]
    order by md5(q.id::text || d::text) limit 10) x;
  if not exists (select 1 from public.mock_test_questions where mock_test_id = mid) then
    delete from public.mock_tests where id = mid;
    raise exception 'There aren''t enough published questions for a daily challenge yet.' using errcode = 'P0001';
  end if;
  return mid;
end; $$;

create or replace function public.kv_build_mock(
  p_owner uuid, p_title text, p_exam text, p_kind text, p_template uuid, p_subject uuid, p_chapter uuid,
  p_difficulty text, p_count int, p_duration int, p_description text, p_published boolean
) returns uuid language plpgsql as $$
declare
  tpl public.exam_templates;
  mid uuid;
  sec jsonb;
  t text;
  dur int;
begin
  if p_template is not null then select * into tpl from public.exam_templates where id = p_template;
  else select * into tpl from public.exam_templates where exam = p_exam and is_active order by created_at limit 1; end if;
  if tpl.id is null then raise exception 'No exam template is configured for this exam.' using errcode = 'P0001'; end if;
  if p_kind = 'subject' and p_subject is null then raise exception 'Choose a subject for a subject-wise mock.' using errcode = 'P0001'; end if;
  if p_kind = 'chapter' and p_chapter is null then raise exception 'Choose a chapter for a chapter-wise mock.' using errcode = 'P0001'; end if;
  dur := case when p_kind = 'full' then coalesce(p_duration, tpl.duration_minutes) else least(greatest(coalesce(p_duration, 60), 5), 600) end;

  insert into public.mock_tests (title, exam, kind, template_id, duration_minutes, marking, description, owner_id, is_published)
  values (p_title, tpl.exam, p_kind, tpl.id, dur, tpl.marking, p_description, p_owner, p_published)
  returning id into mid;

  create temp table if not exists kv_pick_tmp (id uuid, sort_order int, sname text, qorder int) on commit drop;
  delete from kv_pick_tmp;
  if p_kind = 'full' then
    for sec in select * from jsonb_array_elements(tpl.sections) loop
      foreach t in array array['single','multiple','numerical'] loop
        insert into kv_pick_tmp
        select q.id, s.sort_order, s.name, array_position(array['single','multiple','numerical'], q.qtype)
        from public.questions q join public.subjects s on s.id = q.subject_id
        where q.status = 'published' and q.exams @> array[tpl.exam] and s.slug = sec->>'subject' and q.qtype = t
        order by random() limit coalesce((sec->>t)::int, 0);
      end loop;
    end loop;
  else
    insert into kv_pick_tmp
    select q.id, s.sort_order, s.name, array_position(array['single','multiple','numerical'], q.qtype)
    from public.questions q join public.subjects s on s.id = q.subject_id
    where q.status = 'published' and q.exams @> array[tpl.exam]
      and (p_subject is null or q.subject_id = p_subject)
      and (p_chapter is null or q.chapter_id = p_chapter)
      and (p_difficulty is null or q.difficulty = p_difficulty)
    order by random() limit least(greatest(coalesce(p_count, 30), 1), 300);
  end if;
  if not exists (select 1 from kv_pick_tmp) then
    raise exception 'No published questions match these settings yet.' using errcode = 'P0001';
  end if;
  insert into public.mock_test_questions (mock_test_id, question_id, position, section)
  select mid, id, row_number() over (order by sort_order, qorder, random()), sname from kv_pick_tmp;
  return mid;
end; $$;

create or replace function public.create_custom_mock(
  p_exam text, p_kind text default 'custom', p_subject uuid default null, p_chapter uuid default null,
  p_difficulty text default null, p_count int default 30, p_duration int default 60
) returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := public.kv_uid(); title text;
begin
  if p_exam not in ('jee_main','jee_advanced','neet') or p_kind not in ('full','subject','chapter','custom') then
    raise exception 'Check the mock settings' using errcode = 'P0001';
  end if;
  title := case p_kind
    when 'full' then (select name from public.exam_templates where exam = p_exam and is_active order by created_at limit 1) || ' (personal)'
    when 'subject' then 'Subject-wise mock · ' || coalesce((select name from public.subjects where id = p_subject), '')
    when 'chapter' then 'Chapter-wise mock · ' || coalesce((select name from public.chapters where id = p_chapter), '')
    else 'Custom mock' end;
  -- tidy up personal mocks that were created but never attempted (keep the latest 10)
  delete from public.mock_tests where owner_id = u and id in (
    select id from public.mock_tests where owner_id = u order by created_at desc offset 9)
    and not exists (select 1 from public.mock_attempts a where a.mock_test_id = mock_tests.id);
  return public.kv_build_mock(u, title, p_exam, p_kind, null, p_subject, p_chapter, nullif(p_difficulty, 'all'), p_count,
    case when p_kind = 'full' then null else p_duration end, null, false);
end; $$;

-- ===========================================================================
-- Dashboard / analytics in one compact call
-- ===========================================================================
create or replace function public.get_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := public.kv_uid();
begin
  return jsonb_build_object(
    'stats', coalesce((select jsonb_agg(jsonb_build_array(chapter_id, difficulty, attempted, correct, unattempted, time_sum))
                       from public.user_chapter_stats where user_id = u), '[]'),
    'trend', coalesce((select jsonb_agg(jsonb_build_array(chapter_id, first_n, first_correct, recent_bits, recent_n))
                       from public.user_chapter_trend where user_id = u), '[]'),
    'daily', coalesce((select jsonb_agg(jsonb_build_array(day, attempted, correct) order by day)
                       from public.daily_activity where user_id = u and day > current_date - 121), '[]'),
    'recent', coalesce((select recent from public.user_progress where user_id = u), '[]'),
    'repeated', coalesce((select jsonb_object_agg(chapter_id, n) from (
                       select q.chapter_id, count(*) n from public.mistake_book m join public.questions q on q.id = m.question_id
                       where m.user_id = u and m.wrong_count >= 2 group by q.chapter_id) r), '{}'),
    'mistakes', coalesce((select jsonb_object_agg(coalesce(category, 'unclassified'), n) from (
                       select category, count(*) n from public.mistake_book where user_id = u group by category) r), '{}'),
    'mistakes_fixed', (select count(*) from public.mistake_book where user_id = u and retry_correct),
    'mock_count', (select count(*) from public.mock_attempts where user_id = u and status = 'submitted'),
    'mocks', coalesce((select jsonb_agg(jsonb_build_array(a.id, m.title, m.exam, m.kind, a.score, a.max_score, a.correct, a.incorrect, a.submitted_at) order by a.submitted_at desc)
                       from (select * from public.mock_attempts where user_id = u and status = 'submitted' order by submitted_at desc limit 30) a
                       join public.mock_tests m on m.id = a.mock_test_id), '[]'),
    'open_mocks', coalesce((select jsonb_agg(jsonb_build_array(a.id, m.title, a.deadline_at))
                       from public.mock_attempts a join public.mock_tests m on m.id = a.mock_test_id
                       where a.user_id = u and a.status = 'in_progress'), '[]')
  );
end; $$;

-- ===========================================================================
-- Content management (admins only)
-- ===========================================================================
create or replace function public.kv_require_admin()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare u uuid := public.kv_uid();
begin
  if not exists (select 1 from public.admin_roles where user_id = u) then raise exception 'Admins only' using errcode = '42501'; end if;
  return u;
end; $$;

-- Save a question atomically. payload mirrors the editor form.
create or replace function public.admin_save_question(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  u uuid := public.kv_require_admin();
  qid uuid := nullif(p->>'id', '')::uuid;
  qtype text := p->>'qtype';
  opt jsonb;
  i int := 0;
begin
  if not exists (select 1 from public.chapters c where c.id = (p->>'chapterId')::uuid and c.subject_id = (p->>'subjectId')::uuid) then
    raise exception 'Chapter does not belong to the chosen subject' using errcode = 'P0001';
  end if;
  if nullif(p->>'topicId', '') is not null and not exists (select 1 from public.topics t where t.id = (p->>'topicId')::uuid and t.chapter_id = (p->>'chapterId')::uuid) then
    raise exception 'Topic does not belong to the chosen chapter' using errcode = 'P0001';
  end if;
  if length(coalesce(p->>'statement', '')) < 5 then raise exception 'Question statement is too short' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(p->'exams', '[]')) = 0 then raise exception 'Pick at least one exam' using errcode = 'P0001'; end if;
  if qtype = 'numerical' then
    if nullif(p->>'numericValue', '') is null then raise exception 'Numerical questions need a numeric answer' using errcode = 'P0001'; end if;
  else
    if jsonb_array_length(coalesce(p->'options', '[]')) < 2 then raise exception 'Add at least two options' using errcode = 'P0001'; end if;
    if jsonb_array_length(coalesce(p->'correct', '[]')) = 0 then raise exception 'Mark the correct option(s)' using errcode = 'P0001'; end if;
    if qtype = 'single' and jsonb_array_length(p->'correct') <> 1 then raise exception 'Single-correct questions need exactly one correct option' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements_text(p->'correct') c where not exists (
      select 1 from jsonb_array_elements(p->'options') o where o->>'label' = c)) then
      raise exception 'Correct answer must be one of the options' using errcode = 'P0001';
    end if;
  end if;

  if qid is null then
    insert into public.questions (subject_id, chapter_id, topic_id, exams, difficulty, qtype, statement, image_url, marks, negative_marks, source, year, tags, status, created_by)
    values ((p->>'subjectId')::uuid, (p->>'chapterId')::uuid, nullif(p->>'topicId', '')::uuid,
      array(select jsonb_array_elements_text(p->'exams')), p->>'difficulty', qtype, p->>'statement', nullif(p->>'imageUrl', ''),
      coalesce((p->>'marks')::numeric, 4), coalesce((p->>'negativeMarks')::numeric, 1), nullif(p->>'source', ''), nullif(p->>'year', '')::int,
      array(select jsonb_array_elements_text(coalesce(p->'tags', '[]'))), coalesce(p->>'status', 'draft'), u)
    returning id into qid;
  else
    update public.questions set subject_id = (p->>'subjectId')::uuid, chapter_id = (p->>'chapterId')::uuid, topic_id = nullif(p->>'topicId', '')::uuid,
      exams = array(select jsonb_array_elements_text(p->'exams')), difficulty = p->>'difficulty', qtype = qtype, statement = p->>'statement',
      image_url = nullif(p->>'imageUrl', ''), marks = coalesce((p->>'marks')::numeric, 4), negative_marks = coalesce((p->>'negativeMarks')::numeric, 1),
      source = nullif(p->>'source', ''), year = nullif(p->>'year', '')::int, tags = array(select jsonb_array_elements_text(coalesce(p->'tags', '[]'))),
      status = coalesce(p->>'status', 'draft')
    where id = qid;
    if not found then raise exception 'Question not found' using errcode = 'P0001'; end if;
  end if;

  delete from public.question_options where question_id = qid;
  if qtype <> 'numerical' then
    for opt in select * from jsonb_array_elements(p->'options') loop
      i := i + 1;
      insert into public.question_options (question_id, label, body, sort_order) values (qid, opt->>'label', opt->>'body', i);
    end loop;
  end if;
  insert into public.question_answers (question_id, correct_options, numeric_value, numeric_tolerance)
  values (qid,
    case when qtype = 'numerical' then '{}'::text[] else array(select distinct x from jsonb_array_elements_text(p->'correct') x order by x) end,
    case when qtype = 'numerical' then (p->>'numericValue')::numeric end,
    case when qtype = 'numerical' then coalesce((p->>'tolerance')::numeric, 0) else 0 end)
  on conflict (question_id) do update set correct_options = excluded.correct_options, numeric_value = excluded.numeric_value, numeric_tolerance = excluded.numeric_tolerance;
  insert into public.question_solutions (question_id, body, updated_at) values (qid, coalesce(p->>'solution', ''), now())
  on conflict (question_id) do update set body = excluded.body, updated_at = now();
  return qid;
end; $$;

create or replace function public.admin_get_question(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := public.kv_require_admin(); q public.questions; k public.question_answers;
begin
  select * into q from public.questions where id = p_id;
  if not found then return null; end if;
  select * into k from public.question_answers where question_id = p_id;
  return to_jsonb(q) || jsonb_build_object(
    'options', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'body', body) order by sort_order) from public.question_options where question_id = p_id), '[]'),
    'correct', to_jsonb(coalesce(k.correct_options, '{}')), 'numeric_value', k.numeric_value, 'numeric_tolerance', k.numeric_tolerance,
    'solution', coalesce((select body from public.question_solutions where question_id = p_id), ''));
end; $$;

create or replace function public.admin_create_official_mock(
  p_title text, p_template uuid, p_kind text, p_subject uuid default null, p_chapter uuid default null,
  p_count int default 30, p_duration int default null, p_description text default null
) returns uuid language plpgsql security definer set search_path = public as $$
begin
  perform public.kv_require_admin();
  return public.kv_build_mock(null, p_title, null, p_kind, p_template, p_subject, p_chapter, null, p_count, p_duration, p_description, false);
end; $$;

-- Ask the host to rebuild the static site (so newly published questions appear).
-- Uses pg_net when available and a deploy hook URL stored in app_settings.
create or replace function public.request_site_rebuild()
returns text language plpgsql security definer set search_path = public as $$
declare hook text;
begin
  perform public.kv_require_admin();
  select value into hook from public.app_settings where key = 'deploy_hook_url';
  if hook is null or hook = '' then
    return 'No deploy hook configured. Add one in Content manager → Publishing.';
  end if;
  begin
    execute 'select net.http_post(url := $1, body := ''{}''::jsonb)' using hook;
  exception when others then
    return 'Could not call the deploy hook (is the pg_net extension enabled?): ' || sqlerrm;
  end;
  insert into public.app_settings (key, value) values ('last_rebuild_request', now()::text)
  on conflict (key) do update set value = excluded.value;
  return 'Rebuild requested. New content will be live in a few minutes.';
end; $$;

-- ===========================================================================
-- Permissions: only the public RPCs are callable by signed-in users
-- ===========================================================================
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'kv\_%' or p.proname in ('handle_new_user','touch_updated_at','assign_question_code','mock_count_questions')) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in (
             'create_practice_session','create_session_from_ids','create_revision_session','submit_answer','submit_test_session',
             'get_session_keys','get_solution','question_status','close_expired_mocks','start_mock','save_mock','submit_mock',
             'get_mock_keys','get_daily_challenge','create_custom_mock','get_overview','admin_save_question','admin_get_question',
             'admin_create_official_mock','request_site_rebuild','is_content_admin') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- pg_net powers request_site_rebuild(); it is available on Supabase but optional elsewhere.
do $$ begin
  create extension if not exists pg_net;
exception when others then null;
end $$;
