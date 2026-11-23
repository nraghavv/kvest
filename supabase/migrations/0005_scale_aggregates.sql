-- Kvest — scale: pre-aggregated per-student stats and a database-side question picker.
-- Dashboards read a few dozen aggregate rows instead of thousands of raw attempts.

create table if not exists public.user_chapter_stats (
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  difficulty text not null check (difficulty in ('easy','medium','hard')),
  attempted int not null default 0,     -- answered (correct or not)
  correct int not null default 0,
  unattempted int not null default 0,   -- skipped in mocks
  time_sum int not null default 0,      -- seconds, answered only
  updated_at timestamptz not null default now(),
  primary key (user_id, chapter_id, difficulty)
);

-- First answers per chapter, for fair "first vs latest" comparisons.
create table if not exists public.user_chapter_first (
  user_id uuid not null references auth.users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  n int not null default 0,
  correct int not null default 0,
  primary key (user_id, chapter_id)
);

alter table public.user_chapter_stats enable row level security;
alter table public.user_chapter_first enable row level security;
drop policy if exists stats_own_read on public.user_chapter_stats;
create policy stats_own_read on public.user_chapter_stats for select to authenticated using (user_id = auth.uid());
drop policy if exists first_own_read on public.user_chapter_first;
create policy first_own_read on public.user_chapter_first for select to authenticated using (user_id = auth.uid());
revoke all on public.user_chapter_stats, public.user_chapter_first from anon;

-- Extend the attempt trigger: daily activity + mistake book + aggregates
create or replace function public.after_attempt_insert()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  ist_day date := (new.created_at at time zone 'Asia/Kolkata')::date;
  q_chapter uuid;
  q_diff text;
begin
  select chapter_id, difficulty into q_chapter, q_diff from public.questions where id = new.question_id;

  if q_chapter is not null then
    insert into public.user_chapter_stats (user_id, chapter_id, difficulty, attempted, correct, unattempted, time_sum, updated_at)
    values (
      new.user_id, q_chapter, q_diff,
      case when new.is_correct is null then 0 else 1 end,
      case when new.is_correct then 1 else 0 end,
      case when new.is_correct is null then 1 else 0 end,
      case when new.is_correct is null then 0 else new.time_spent_sec end,
      now()
    )
    on conflict (user_id, chapter_id, difficulty) do update set
      attempted = user_chapter_stats.attempted + excluded.attempted,
      correct = user_chapter_stats.correct + excluded.correct,
      unattempted = user_chapter_stats.unattempted + excluded.unattempted,
      time_sum = user_chapter_stats.time_sum + excluded.time_sum,
      updated_at = now();

    if new.is_correct is not null then
      insert into public.user_chapter_first (user_id, chapter_id, n, correct)
      values (new.user_id, q_chapter, 1, case when new.is_correct then 1 else 0 end)
      on conflict (user_id, chapter_id) do update set
        n = user_chapter_first.n + 1,
        correct = user_chapter_first.correct + excluded.correct
      where user_chapter_first.n < 5;
    end if;
  end if;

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

-- Backfill aggregates from existing attempts (idempotent: rebuilds from scratch)
delete from public.user_chapter_stats;
insert into public.user_chapter_stats (user_id, chapter_id, difficulty, attempted, correct, unattempted, time_sum)
select a.user_id, q.chapter_id, q.difficulty,
  count(*) filter (where a.is_correct is not null),
  count(*) filter (where a.is_correct),
  count(*) filter (where a.is_correct is null),
  coalesce(sum(a.time_spent_sec) filter (where a.is_correct is not null), 0)
from public.practice_attempts a join public.questions q on q.id = a.question_id
group by 1, 2, 3;

delete from public.user_chapter_first;
insert into public.user_chapter_first (user_id, chapter_id, n, correct)
select user_id, chapter_id, count(*), count(*) filter (where is_correct)
from (
  select a.user_id, q.chapter_id, a.is_correct,
    row_number() over (partition by a.user_id, q.chapter_id order by a.created_at, a.id) rn
  from public.practice_attempts a join public.questions q on q.id = a.question_id
  where a.is_correct is not null
) s where rn <= 5
group by 1, 2;

-- Helpful indexes for the hot paths
create index if not exists mistake_book_user_wrong_idx on public.mistake_book(user_id) where wrong_count >= 2;
create index if not exists mock_attempts_open_idx on public.mock_attempts(user_id) where status = 'in_progress';
create index if not exists questions_published_exam_idx on public.questions using gin(exams) where status = 'published';

-- Pick practice questions entirely inside Postgres (respects RLS: security invoker).
create or replace function public.pick_practice_questions(
  p_exam text,
  p_count int,
  p_subject uuid default null,
  p_chapter uuid default null,
  p_topic uuid default null,
  p_difficulty text default null,
  p_qtype text default null,
  p_pool text default 'all',
  p_chapters uuid[] default null
) returns setof uuid
language sql stable security invoker set search_path = public
as $$
  select q.id
  from public.questions q
  where q.status = 'published'
    and q.exams @> array[p_exam]
    and (p_subject is null or q.subject_id = p_subject)
    and (p_chapter is null or q.chapter_id = p_chapter)
    and (p_topic is null or q.topic_id = p_topic)
    and (p_chapters is null or q.chapter_id = any(p_chapters))
    and (p_difficulty is null or q.difficulty = p_difficulty)
    and (p_qtype is null or q.qtype = p_qtype)
    and case p_pool
      when 'unattempted' then not exists (select 1 from public.practice_attempts a where a.user_id = auth.uid() and a.question_id = q.id and a.is_correct is not null)
      when 'attempted' then exists (select 1 from public.practice_attempts a where a.user_id = auth.uid() and a.question_id = q.id and a.is_correct is not null)
      when 'incorrect' then exists (select 1 from public.mistake_book m where m.user_id = auth.uid() and m.question_id = q.id)
      when 'bookmarked' then exists (select 1 from public.bookmarks b where b.user_id = auth.uid() and b.question_id = q.id)
      else true
    end
  order by random()
  limit least(greatest(p_count, 1), 100);
$$;

revoke all on function public.pick_practice_questions(text, int, uuid, uuid, uuid, text, text, text, uuid[]) from public, anon;
grant execute on function public.pick_practice_questions(text, int, uuid, uuid, uuid, text, text, text, uuid[]) to authenticated;
