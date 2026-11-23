-- Kvest — schema (free-tier edition)
-- Content tables are normal relational tables. Student data is stored compactly
-- (aggregates, bitsets and small JSON blobs) so a 500 MB database can hold tens of
-- thousands of students. All scoring happens inside Postgres functions (0005).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- People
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

-- Private key/value settings (admin emails, deploy hook URL). Never readable by students.
create table if not exists public.app_settings (
  key text primary key,
  value text not null
);

-- ---------------------------------------------------------------------------
-- Syllabus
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
create sequence if not exists public.question_seq;

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  seq int not null unique default nextval('public.question_seq'),   -- compact index used in per-student bitsets
  code text unique,                                                 -- KQ-000123
  subject_id uuid not null references public.subjects(id) on delete restrict,
  chapter_id uuid not null references public.chapters(id) on delete restrict,
  topic_id uuid references public.topics(id) on delete set null,
  exams text[] not null default '{}',
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  qtype text not null check (qtype in ('single','multiple','numerical')),
  statement text not null,
  image_url text,
  marks numeric(5,2) not null default 4,
  negative_marks numeric(5,2) not null default 1,
  source text,
  year int,
  tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','review','published')),
  is_sample boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists questions_filter_idx on public.questions(status, subject_id, chapter_id, difficulty, qtype);
create index if not exists questions_exams_idx on public.questions using gin(exams);

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null,
  body text not null,
  sort_order int not null default 0,
  unique (question_id, label)
);
create index if not exists question_options_q_idx on public.question_options(question_id);

-- Answer keys and solutions: no student read access, ever. Served by functions only.
create table if not exists public.question_answers (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_options text[] not null default '{}',
  numeric_value numeric,
  numeric_tolerance numeric not null default 0
);

create table if not exists public.question_solutions (
  question_id uuid primary key references public.questions(id) on delete cascade,
  body text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Exam templates and mocks
-- ---------------------------------------------------------------------------
create table if not exists public.exam_templates (
  id uuid primary key default gen_random_uuid(),
  exam text not null check (exam in ('jee_main','jee_advanced','neet')),
  slug text not null unique,
  name text not null,
  duration_minutes int not null check (duration_minutes between 1 and 600),
  sections jsonb not null default '[]',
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
  owner_id uuid references auth.users(id) on delete cascade,
  is_published boolean not null default false,
  daily_date date,
  question_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists mock_tests_list_idx on public.mock_tests(is_published, exam, kind);
create index if not exists mock_tests_owner_idx on public.mock_tests(owner_id, created_at desc);
create unique index if not exists mock_tests_daily_uq on public.mock_tests(exam, daily_date) where kind = 'daily';

create table if not exists public.mock_test_questions (
  mock_test_id uuid not null references public.mock_tests(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  position int not null,
  section text not null default '',
  primary key (mock_test_id, question_id)
);
create index if not exists mtq_order_idx on public.mock_test_questions(mock_test_id, position);
create index if not exists mtq_question_idx on public.mock_test_questions(question_id);

-- ---------------------------------------------------------------------------
-- Student data (compact, private)
-- ---------------------------------------------------------------------------
-- Per chapter × difficulty totals: powers accuracy, subject/chapter/difficulty charts.
create table if not exists public.user_chapter_stats (
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  difficulty text not null,
  attempted int not null default 0,
  correct int not null default 0,
  unattempted int not null default 0,
  time_sum int not null default 0,
  primary key (user_id, chapter_id, difficulty)
);

-- Per chapter trend: first five answers + rolling last five (as bitmasks).
create table if not exists public.user_chapter_trend (
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  first_n smallint not null default 0,
  first_correct smallint not null default 0,
  recent_bits smallint not null default 0,  -- bit i = i-th most recent answer correct
  recent_n smallint not null default 0,     -- up to 5
  primary key (user_id, chapter_id)
);

-- Per student: which questions were ever answered / last answered correctly (bitsets
-- indexed by questions.seq) and a short ring of recent activity.
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempted bytea not null default ''::bytea,
  last_correct bytea not null default ''::bytea,
  recent jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  attempted int not null default 0,
  correct int not null default 0,
  time_spent_sec int not null default 0,
  primary key (user_id, day)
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

create table if not exists public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- Practice sessions keep their own results inline (no per-answer rows).
create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('practice','test')),
  kind text not null default 'custom' check (kind in ('custom','revision','bank')),
  title text not null default 'Practice session',
  question_ids uuid[] not null,
  results jsonb not null default '{}',     -- { qid: { r: response, c: bool|null, m: marks, p: partial } }
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  score numeric,
  max_score numeric
);
create index if not exists practice_sessions_user_idx on public.practice_sessions(user_id, created_at desc);

create table if not exists public.mock_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mock_test_id uuid not null references public.mock_tests(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress','submitted')),
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  auto_submitted boolean not null default false,
  responses jsonb not null default '{}',   -- { qid: { r, s: state, t: seconds } }
  results jsonb,                           -- { qid: { c: bool|null, m: marks } } after submit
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

-- ---------------------------------------------------------------------------
-- Helpers & triggers
-- ---------------------------------------------------------------------------
create or replace function public.is_content_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.admin_roles where user_id = auth.uid()); $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists questions_touch on public.questions;
create trigger questions_touch before update on public.questions for each row execute function public.touch_updated_at();

create or replace function public.assign_question_code()
returns trigger language plpgsql as $$
begin
  if new.code is null then new.code := 'KQ-' || lpad(new.seq::text, 6, '0'); end if;
  return new;
end; $$;
drop trigger if exists questions_code on public.questions;
create trigger questions_code before insert on public.questions for each row execute function public.assign_question_code();

create or replace function public.mock_count_questions()
returns trigger language plpgsql security definer set search_path = public as $$
declare m uuid := coalesce(new.mock_test_id, old.mock_test_id);
begin
  update public.mock_tests set question_count = (select count(*) from public.mock_test_questions where mock_test_id = m) where id = m;
  return null;
end; $$;
drop trigger if exists mtq_count on public.mock_test_questions;
create trigger mtq_count after insert or delete on public.mock_test_questions for each row execute function public.mock_count_questions();

-- New auth user → profile (+ admin role if the email is listed in app_settings.admin_emails)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare admins text;
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  select value into admins from public.app_settings where key = 'admin_emails';
  if admins is not null and lower(new.email) = any(string_to_array(replace(lower(admins), ' ', ''), ',')) then
    insert into public.admin_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','admin_roles','app_settings','subjects','chapters','topics','questions','question_options',
    'question_answers','question_solutions','exam_templates','mock_tests','mock_test_questions','user_chapter_stats',
    'user_chapter_trend','user_progress','daily_activity','mistake_book','bookmarks','practice_sessions','mock_attempts'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy admin_roles_select_own on public.admin_roles for select to authenticated using (user_id = auth.uid());
create policy settings_admin on public.app_settings for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());

-- content: syllabus/templates readable when signed in; questions readable by admins
-- (students read published content from the static export, not the database)
create policy subjects_read on public.subjects for select to authenticated using (true);
create policy subjects_admin on public.subjects for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy chapters_read on public.chapters for select to authenticated using (true);
create policy chapters_admin on public.chapters for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy topics_read on public.topics for select to authenticated using (true);
create policy topics_admin on public.topics for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy questions_read on public.questions for select to authenticated using (status = 'published' or public.is_content_admin());
create policy questions_admin on public.questions for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy options_read on public.question_options for select to authenticated using (public.is_content_admin());
create policy options_admin on public.question_options for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy answers_admin on public.question_answers for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy solutions_admin on public.question_solutions for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy templates_read on public.exam_templates for select to authenticated using (is_active or public.is_content_admin());
create policy templates_admin on public.exam_templates for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy mocks_read on public.mock_tests for select to authenticated
  using ((owner_id is null and is_published) or owner_id = auth.uid() or public.is_content_admin());
create policy mocks_admin on public.mock_tests for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());
create policy mtq_read on public.mock_test_questions for select to authenticated
  using (exists (select 1 from public.mock_tests m where m.id = mock_test_id
    and ((m.owner_id is null and m.is_published) or m.owner_id = auth.uid() or public.is_content_admin())));
create policy mtq_admin on public.mock_test_questions for all to authenticated using (public.is_content_admin()) with check (public.is_content_admin());

-- student data: read own; scoring-relevant writes only through functions
create policy stats_own on public.user_chapter_stats for select to authenticated using (user_id = auth.uid());
create policy trend_own on public.user_chapter_trend for select to authenticated using (user_id = auth.uid());
create policy progress_own on public.user_progress for select to authenticated using (user_id = auth.uid());
create policy daily_own on public.daily_activity for select to authenticated using (user_id = auth.uid());
create policy sessions_own on public.practice_sessions for select to authenticated using (user_id = auth.uid());
create policy attempts_own on public.mock_attempts for select to authenticated using (user_id = auth.uid());
create policy bookmarks_own on public.bookmarks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mistakes_read on public.mistake_book for select to authenticated using (user_id = auth.uid());
create policy mistakes_update on public.mistake_book for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mistakes_delete on public.mistake_book for delete to authenticated using (user_id = auth.uid());

revoke update on public.mistake_book from authenticated;
grant update (category, note, revised, revised_at) on public.mistake_book to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, target_exam, prep_start_date, target_exam_date, onboarded) on public.profiles to authenticated;
revoke insert on public.bookmarks from authenticated;
grant insert (user_id, question_id) on public.bookmarks to authenticated;

revoke all on all tables in schema public from anon;
