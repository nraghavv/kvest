-- Kvest — core schema
-- Runs on Supabase Postgres. Idempotent where practical.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums (as check constraints for easier evolution)
-- ---------------------------------------------------------------------------
-- exam codes: jee_main | jee_advanced | neet
-- exam family: jee | neet

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  email text,
  target_exam text check (target_exam in ('jee_main','jee_advanced','neet')),
  prep_start_date date,
  target_exam_date date,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'moderator' check (role in ('admin','moderator')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Syllabus hierarchy (configurable in DB)
-- ---------------------------------------------------------------------------
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  family text not null check (family in ('jee','neet')),
  slug text not null,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (family, slug)
);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  slug text not null,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (subject_id, slug)
);
create index if not exists chapters_subject_idx on public.chapters(subject_id);

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  slug text not null,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (chapter_id, slug)
);
create index if not exists topics_chapter_idx on public.topics(chapter_id);

-- ---------------------------------------------------------------------------
-- Questions
-- ---------------------------------------------------------------------------
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  code text unique,                                   -- human-friendly id e.g. KQ-000123
  subject_id uuid not null references public.subjects(id) on delete restrict,
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  topic_id uuid references public.topics(id) on delete set null,
  exams text[] not null default '{}',                 -- applicable exams
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  qtype text not null check (qtype in ('single','multiple','numerical')),
  statement text not null,                            -- markdown-ish text with $LaTeX$
  image_url text,
  marks numeric(5,2) not null default 4,
  negative_marks numeric(5,2) not null default 1,     -- stored as positive number
  source text,
  year int,
  tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','review','published')),
  is_sample boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (
    to_tsvector('english', coalesce(statement,'') || ' ' || coalesce(source,''))
  ) stored
);
create sequence if not exists public.question_code_seq;
create index if not exists questions_filter_idx on public.questions(status, subject_id, chapter_id, difficulty, qtype);
create index if not exists questions_topic_idx on public.questions(topic_id);
create index if not exists questions_exams_idx on public.questions using gin(exams);
create index if not exists questions_tags_idx on public.questions using gin(tags);
create index if not exists questions_search_idx on public.questions using gin(search);

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null,                                 -- A, B, C, D
  body text not null,
  sort_order int not null default 0,
  unique (question_id, label)
);
create index if not exists question_options_q_idx on public.question_options(question_id);

-- Answer keys are NOT readable by students directly (no select policy).
-- Evaluation happens on the server.
create table if not exists public.question_answers (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_options text[] not null default '{}',
  numeric_value numeric,
  numeric_tolerance numeric not null default 0
);

-- Solutions are revealed by the server only when the student is allowed to see them.
create table if not exists public.question_solutions (
  question_id uuid primary key references public.questions(id) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Exam templates and mock tests
-- ---------------------------------------------------------------------------
create table if not exists public.exam_templates (
  id uuid primary key default gen_random_uuid(),
  exam text not null check (exam in ('jee_main','jee_advanced','neet')),
  slug text not null unique,
  name text not null,
  duration_minutes int not null check (duration_minutes between 1 and 600),
  -- sections: [{ "subject": "physics", "single": 20, "multiple": 0, "numerical": 5 }]
  sections jsonb not null default '[]',
  -- marking: { "single": {"correct":4,"wrong":-1}, "multiple": {...,"partial":1}, "numerical": {...} }
  marking jsonb not null,
  instructions text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.mock_tests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  exam text not null check (exam in ('jee_main','jee_advanced','neet')),
  kind text not null check (kind in ('full','subject','chapter','custom','daily')),
  template_id uuid references public.exam_templates(id) on delete set null,
  duration_minutes int not null check (duration_minutes between 1 and 600),
  marking jsonb not null,
  description text,
  owner_id uuid references auth.users(id) on delete cascade,   -- null = official
  is_published boolean not null default false,
  daily_date date,
  created_at timestamptz not null default now()
);
create index if not exists mock_tests_list_idx on public.mock_tests(is_published, exam, kind);
create index if not exists mock_tests_owner_idx on public.mock_tests(owner_id);
create unique index if not exists mock_tests_daily_uq on public.mock_tests(exam, daily_date) where kind = 'daily';

create table if not exists public.mock_test_questions (
  mock_test_id uuid not null references public.mock_tests(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  position int not null,
  section text not null default '',
  primary key (mock_test_id, question_id)
);
create index if not exists mtq_order_idx on public.mock_test_questions(mock_test_id, position);

-- ---------------------------------------------------------------------------
-- Student activity (private)
-- ---------------------------------------------------------------------------
create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('practice','test')),
  kind text not null default 'custom' check (kind in ('custom','revision','bank')),
  title text not null default 'Practice session',
  config jsonb not null default '{}',
  question_ids uuid[] not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  score numeric,
  max_score numeric
);
create index if not exists practice_sessions_user_idx on public.practice_sessions(user_id, created_at desc);

-- Every evaluated answer (practice, test-mode practice, revision, bank, mock) lands here.
create table if not exists public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  session_id uuid references public.practice_sessions(id) on delete set null,
  mock_attempt_id uuid,
  source text not null check (source in ('practice','test','revision','bank','mock')),
  response jsonb not null default '{}',
  is_correct boolean,                 -- null = unattempted (mock only)
  marks numeric not null default 0,
  time_spent_sec int not null default 0 check (time_spent_sec >= 0),
  attempt_no int not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists attempts_user_time_idx on public.practice_attempts(user_id, created_at desc);
create index if not exists attempts_user_q_idx on public.practice_attempts(user_id, question_id);
create index if not exists attempts_session_idx on public.practice_attempts(session_id);

create table if not exists public.mock_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mock_test_id uuid not null references public.mock_tests(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress','submitted')),
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  auto_submitted boolean not null default false,
  score numeric,
  max_score numeric,
  correct int,
  incorrect int,
  unattempted int,
  time_spent_sec int,
  summary jsonb
);
create index if not exists mock_attempts_user_idx on public.mock_attempts(user_id, started_at desc);
create unique index if not exists mock_attempts_one_open on public.mock_attempts(user_id, mock_test_id) where status = 'in_progress';

create table if not exists public.mock_responses (
  attempt_id uuid not null references public.mock_attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  response jsonb not null default '{}',
  state text not null default 'not_visited' check (state in ('not_visited','not_answered','answered','marked','answered_marked')),
  time_spent_sec int not null default 0 check (time_spent_sec >= 0),
  is_correct boolean,
  marks numeric,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table if not exists public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists public.mistake_book (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  first_wrong_at timestamptz not null default now(),
  last_wrong_at timestamptz not null default now(),
  wrong_count int not null default 1,
  category text check (category in ('conceptual','calculation','silly','formula','time_pressure','guessing')),
  note text,
  revised boolean not null default false,
  revised_at timestamptz,
  retry_correct boolean,
  primary key (user_id, question_id)
);
create index if not exists mistake_book_user_idx on public.mistake_book(user_id, last_wrong_at desc);

create table if not exists public.daily_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  attempted int not null default 0,
  correct int not null default 0,
  time_spent_sec int not null default 0,
  primary key (user_id, day)
);

-- ---------------------------------------------------------------------------
-- Functions & triggers
-- ---------------------------------------------------------------------------
create or replace function public.is_content_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admin_roles where user_id = auth.uid());
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
drop trigger if exists questions_touch on public.questions;
create trigger questions_touch before update on public.questions
  for each row execute function public.touch_updated_at();

create or replace function public.assign_question_code()
returns trigger language plpgsql as $$
begin
  if new.code is null then
    new.code := 'KQ-' || lpad(nextval('public.question_code_seq')::text, 6, '0');
  end if;
  return new;
end; $$;
drop trigger if exists questions_code on public.questions;
create trigger questions_code before insert on public.questions
  for each row execute function public.assign_question_code();

-- Create a profile row for every new auth user
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep mistake book + daily activity in sync with attempts
create or replace function public.after_attempt_insert()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  ist_day date := (new.created_at at time zone 'Asia/Kolkata')::date;
begin
  if new.is_correct is not null then
    insert into public.daily_activity (user_id, day, attempted, correct, time_spent_sec)
    values (new.user_id, ist_day, 1, case when new.is_correct then 1 else 0 end, new.time_spent_sec)
    on conflict (user_id, day) do update set
      attempted = daily_activity.attempted + 1,
      correct = daily_activity.correct + excluded.correct,
      time_spent_sec = daily_activity.time_spent_sec + excluded.time_spent_sec;
  end if;

  if new.is_correct = false then
    insert into public.mistake_book (user_id, question_id, first_wrong_at, last_wrong_at, wrong_count)
    values (new.user_id, new.question_id, new.created_at, new.created_at, 1)
    on conflict (user_id, question_id) do update set
      last_wrong_at = excluded.last_wrong_at,
      wrong_count = mistake_book.wrong_count + 1,
      retry_correct = case when mistake_book.revised then false else mistake_book.retry_correct end;
  elsif new.is_correct = true then
    update public.mistake_book
      set retry_correct = true
      where user_id = new.user_id and question_id = new.question_id
        and last_wrong_at < new.created_at;
  end if;
  return new;
end; $$;
drop trigger if exists attempts_after_insert on public.practice_attempts;
create trigger attempts_after_insert after insert on public.practice_attempts
  for each row execute function public.after_attempt_insert();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_answers enable row level security;
alter table public.question_solutions enable row level security;
alter table public.exam_templates enable row level security;
alter table public.mock_tests enable row level security;
alter table public.mock_test_questions enable row level security;
alter table public.practice_sessions enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.mock_attempts enable row level security;
alter table public.mock_responses enable row level security;
alter table public.bookmarks enable row level security;
alter table public.mistake_book enable row level security;
alter table public.daily_activity enable row level security;

-- helper to (re)create policies idempotently
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- profiles: own row only
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- admin_roles: a user may see their own role; only admins manage roles
create policy admin_roles_select_own on public.admin_roles for select to authenticated using (user_id = auth.uid());

-- syllabus: readable by everyone signed in; writable by content admins
create policy subjects_read on public.subjects for select to authenticated using (true);
create policy subjects_admin on public.subjects for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy chapters_read on public.chapters for select to authenticated using (true);
create policy chapters_admin on public.chapters for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy topics_read on public.topics for select to authenticated using (true);
create policy topics_admin on public.topics for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());

-- questions: published readable by students; admins full access
create policy questions_read_published on public.questions for select to authenticated using (status = 'published' or public.is_content_admin());
create policy questions_admin on public.questions for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy options_read on public.question_options for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and (q.status = 'published' or public.is_content_admin())));
create policy options_admin on public.question_options for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
-- answers & solutions: admins only (students receive them through server-side evaluation)
create policy answers_admin on public.question_answers for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy solutions_admin on public.question_solutions for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());

-- templates
create policy templates_read on public.exam_templates for select to authenticated using (is_active or public.is_content_admin());
create policy templates_admin on public.exam_templates for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());

-- mock tests: official published ones + own custom ones
create policy mocks_read on public.mock_tests for select to authenticated
  using ((owner_id is null and is_published) or owner_id = auth.uid() or public.is_content_admin());
create policy mocks_admin on public.mock_tests for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy mtq_read on public.mock_test_questions for select to authenticated
  using (exists (select 1 from public.mock_tests m where m.id = mock_test_id
    and ((m.owner_id is null and m.is_published) or m.owner_id = auth.uid() or public.is_content_admin())));
create policy mtq_admin on public.mock_test_questions for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());

-- private student data: read own. Writes that affect scoring go through the server.
create policy sessions_own_read on public.practice_sessions for select to authenticated using (user_id = auth.uid());
create policy attempts_own_read on public.practice_attempts for select to authenticated using (user_id = auth.uid());
create policy mock_attempts_own_read on public.mock_attempts for select to authenticated using (user_id = auth.uid());
create policy mock_responses_own_read on public.mock_responses for select to authenticated
  using (exists (select 1 from public.mock_attempts a where a.id = attempt_id and a.user_id = auth.uid()));
create policy daily_own_read on public.daily_activity for select to authenticated using (user_id = auth.uid());

create policy bookmarks_own_all on public.bookmarks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy mistakes_own_read on public.mistake_book for select to authenticated using (user_id = auth.uid());
create policy mistakes_own_update on public.mistake_book for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mistakes_own_delete on public.mistake_book for delete to authenticated using (user_id = auth.uid());

-- Students may only change the classification / revision columns of their mistakes.
revoke update on public.mistake_book from authenticated;
grant update (category, note, revised, revised_at) on public.mistake_book to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, target_exam, prep_start_date, target_exam_date, onboarded) on public.profiles to authenticated;

-- anon gets nothing
revoke all on all tables in schema public from anon;
