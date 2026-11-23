-- Kvest: mock builder for admins (hand-picked or auto-picked question lists).
-- Applied once by scripts/migrate.mjs.

-- Save (create or update) an official mock with an explicit, ordered question list.
-- p = { id?, title, exam, kind, template_id?, duration, description?, published,
--       questions: [{ id, section }] }   (array order = position)
create or replace function public.admin_save_mock(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  mid uuid := nullif(p->>'id', '')::uuid;
  v_exam text := p->>'exam';
  v_kind text := coalesce(nullif(p->>'kind', ''), 'custom');
  v_title text := btrim(coalesce(p->>'title', ''));
  v_dur int := (p->>'duration')::int;
  v_tpl public.exam_templates;
  v_pub boolean := coalesce((p->>'published')::boolean, false);
  v_qs jsonb := coalesce(p->'questions', '[]'::jsonb);
  v_n int;
  v_bad int;
  v_attempted boolean := false;
  v_same boolean := false;
begin
  perform public.kv_require_admin();
  if length(v_title) < 3 then raise exception 'Give the mock a title (at least 3 characters).' using errcode = 'P0001'; end if;
  if v_exam not in ('jee_main','jee_advanced','neet') then raise exception 'Choose an exam.' using errcode = 'P0001'; end if;
  if v_kind not in ('full','subject','chapter','custom') then raise exception 'Unknown mock type.' using errcode = 'P0001'; end if;
  if v_dur is null or v_dur < 5 or v_dur > 600 then raise exception 'Duration must be between 5 and 600 minutes.' using errcode = 'P0001'; end if;
  if jsonb_typeof(v_qs) <> 'array' then raise exception 'Questions must be a list.' using errcode = 'P0001'; end if;

  v_n := jsonb_array_length(v_qs);
  if v_n = 0 then raise exception 'Add at least one question.' using errcode = 'P0001'; end if;
  if v_n > 300 then raise exception 'A mock can have at most 300 questions.' using errcode = 'P0001'; end if;
  if (select count(distinct e->>'id') from jsonb_array_elements(v_qs) e) <> v_n then
    raise exception 'The same question is in the list twice.' using errcode = 'P0001';
  end if;

  select count(*) into v_bad from jsonb_array_elements(v_qs) e
  left join public.questions q on q.id = (e->>'id')::uuid
  where q.id is null;
  if v_bad > 0 then raise exception '% question(s) no longer exist. Reload and try again.', v_bad using errcode = 'P0001'; end if;

  if v_pub then
    select count(*) into v_bad from jsonb_array_elements(v_qs) e
    join public.questions q on q.id = (e->>'id')::uuid
    where q.status <> 'published';
    if v_bad > 0 then
      raise exception '% question(s) are still draft/review. Publish them first, or save the mock unpublished.', v_bad using errcode = 'P0001';
    end if;
  end if;

  if p->>'template_id' is not null and p->>'template_id' <> '' then
    select * into v_tpl from public.exam_templates where id = (p->>'template_id')::uuid;
  end if;
  if v_tpl.id is null then
    select * into v_tpl from public.exam_templates where exam = v_exam and is_active order by created_at limit 1;
  end if;
  if v_tpl.id is null then raise exception 'No exam template exists for this exam.' using errcode = 'P0001'; end if;

  if mid is null then
    insert into public.mock_tests (title, exam, kind, template_id, duration_minutes, marking, description, owner_id, is_published)
    values (v_title, v_exam, v_kind, v_tpl.id, v_dur, v_tpl.marking, nullif(btrim(coalesce(p->>'description', '')), ''), null, false)
    returning id into mid;
  else
    if not exists (select 1 from public.mock_tests where id = mid and owner_id is null) then
      raise exception 'Mock not found.' using errcode = 'P0001';
    end if;
    v_attempted := exists (select 1 from public.mock_attempts where mock_test_id = mid);
    v_same := (select coalesce(array_agg(question_id::text || '|' || section order by position), '{}') from public.mock_test_questions where mock_test_id = mid)
            = (select coalesce(array_agg((e->>'id') || '|' || coalesce(e->>'section', '') order by o), '{}') from jsonb_array_elements(v_qs) with ordinality t(e, o));
    if v_attempted and not v_same then
      raise exception 'Students have already attempted this mock, so its questions are locked. Duplicate it as a new mock instead.' using errcode = 'P0001';
    end if;
    update public.mock_tests set title = v_title, exam = v_exam, kind = v_kind, template_id = v_tpl.id,
      duration_minutes = v_dur, description = nullif(btrim(coalesce(p->>'description', '')), ''),
      marking = case when v_attempted then marking else v_tpl.marking end
    where id = mid;
  end if;

  if not v_same then
    delete from public.mock_test_questions where mock_test_id = mid;
    insert into public.mock_test_questions (mock_test_id, question_id, position, section)
    select mid, (e->>'id')::uuid, o::int, left(coalesce(e->>'section', ''), 60)
    from jsonb_array_elements(v_qs) with ordinality t(e, o);
  end if;

  update public.mock_tests set is_published = v_pub where id = mid;
  return mid;
end; $$;

-- Publish/unpublish with the same safety check as saving.
create or replace function public.admin_set_mock_published(p_mock uuid, p_published boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_bad int; v_n int;
begin
  perform public.kv_require_admin();
  if not exists (select 1 from public.mock_tests where id = p_mock and owner_id is null) then
    raise exception 'Mock not found.' using errcode = 'P0001';
  end if;
  if p_published then
    select count(*), count(*) filter (where q.status <> 'published') into v_n, v_bad
    from public.mock_test_questions m join public.questions q on q.id = m.question_id where m.mock_test_id = p_mock;
    if v_n = 0 then raise exception 'This mock has no questions.' using errcode = 'P0001'; end if;
    if v_bad > 0 then raise exception '% question(s) in this mock are not published yet.', v_bad using errcode = 'P0001'; end if;
  end if;
  update public.mock_tests set is_published = p_published where id = p_mock;
end; $$;

-- Delete a mock nobody has attempted (attempted mocks can only be unpublished).
create or replace function public.admin_delete_mock(p_mock uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.kv_require_admin();
  if exists (select 1 from public.mock_attempts where mock_test_id = p_mock) then
    raise exception 'Students have attempted this mock, so it cannot be deleted. Unpublish it instead.' using errcode = 'P0001';
  end if;
  delete from public.mock_tests where id = p_mock and owner_id is null;
end; $$;

-- Which of these mocks have any attempts (a yes/no only; admins never see student results).
create or replace function public.admin_mocks_attempted(p_ids uuid[])
returns uuid[] language plpgsql stable security definer set search_path = public as $$
begin
  perform public.kv_require_admin();
  return coalesce((select array_agg(distinct mock_test_id) from public.mock_attempts where mock_test_id = any(p_ids)), '{}');
end; $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('admin_save_mock','admin_set_mock_published','admin_delete_mock','admin_mocks_attempted') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
