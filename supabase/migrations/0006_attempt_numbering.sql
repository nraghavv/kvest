-- Kvest — number attempts in the database instead of a separate count query per answer.
create or replace function public.before_attempt_insert()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.attempt_no is null or new.attempt_no <= 1 then
    select count(*) + 1 into new.attempt_no
    from public.practice_attempts
    where user_id = new.user_id and question_id = new.question_id;
  end if;
  return new;
end; $$;

drop trigger if exists attempts_before_insert on public.practice_attempts;
create trigger attempts_before_insert before insert on public.practice_attempts
  for each row execute function public.before_attempt_insert();
