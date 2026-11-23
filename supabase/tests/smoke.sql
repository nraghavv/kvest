-- Kvest database smoke test. Run against a scratch database AFTER migrations:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/smoke.sql
-- Creates two throwaway users, exercises grading, sessions, mocks and RLS, then rolls back.
begin;
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'smoke-student@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'smoke-other@example.com');
update public.profiles set target_exam = 'jee_main', onboarded = true where id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

do $$
declare sid uuid; q uuid; g jsonb; mid uuid; aid uuid;
begin
  assert (select count(*) from public.question_answers) = 0, 'students must not read answer keys';
  sid := public.create_practice_session('jee_main', 5);
  select question_ids[1] into q from public.practice_sessions where id = sid;
  g := public.submit_answer(q, sid, '{"options":["A"],"numeric":"1"}', 30);
  assert g ? 'c' and g ? 'k', 'grading returns correctness and key';
  assert (select count(*) from public.user_chapter_stats) > 0, 'aggregates updated';

  select id into mid from public.mock_tests where title = 'Sample JEE Main Mini Mock';
  aid := public.start_mock(mid);
  assert public.start_mock(mid) = aid, 'start_mock resumes the open attempt';
  begin
    perform public.get_solution((select question_id from public.mock_test_questions where mock_test_id = mid limit 1));
    raise exception 'solution leaked during mock';
  exception when sqlstate 'P0001' then null;
  end;
  perform public.save_mock(aid, (select jsonb_agg(jsonb_build_object('q', question_id, 'r', '{"options":["B"]}'::jsonb, 's', 'answered', 't', 20))
                                from public.mock_test_questions where mock_test_id = mid));
  perform public.submit_mock(aid);
  perform public.submit_mock(aid);  -- idempotent
  assert (select status from public.mock_attempts where id = aid) = 'submitted', 'mock submitted';
  assert (select count(*) from public.mock_attempts where id = aid and summary is not null) = 1, 'summary written';
  assert jsonb_typeof(public.get_overview()) = 'object', 'overview';
end $$;

-- the other student sees none of it
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.practice_sessions) = 0, 'session isolation';
  assert (select count(*) from public.mock_attempts) = 0, 'attempt isolation';
  assert (select count(*) from public.user_chapter_stats) = 0, 'stats isolation';
  assert (select count(*) from public.mistake_book) = 0, 'mistake isolation';
end $$;

select 'kvest smoke test passed' as result;
rollback;
