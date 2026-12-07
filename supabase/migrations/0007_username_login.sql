-- Sign up with your own email OR a username, plus a password. No confirmation, no emails sent.
--
-- Supabase Auth needs an email on every account, so username sign-ups use
--   <username>@users.kvest-ochre.vercel.app
-- That address is internal only: "Confirm email" is turned off in Supabase, so nothing is
-- ever sent to it, and students never see it. The domain is a subdomain of Kvest's own
-- Vercel app, so even a misconfigured mailer could not send to a stranger.
-- NEVER change this domain once students exist: it is part of every login.

alter table public.profiles add column if not exists username text;
create unique index if not exists profiles_username_key on public.profiles (lower(username));

-- Backfill usernames for accounts made with the internal domain.
update public.profiles p
set username = split_part(u.email, '@', 1)
from auth.users u
where u.id = p.id and p.username is null and u.email like '%@users.kvest-ochre.vercel.app';

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  admins text;
  uname text := nullif(lower(new.raw_user_meta_data->>'username'), '');
begin
  if uname is null and new.email like '%@users.kvest-ochre.vercel.app' then
    uname := split_part(lower(new.email), '@', 1);
  end if;
  insert into public.profiles (id, email, username, display_name)
  values (
    new.id,
    case when new.email like '%@users.kvest-ochre.vercel.app' then null else new.email end,
    uname,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), uname, split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  -- app_settings.admin_emails may list real emails and/or usernames (comma separated)
  select value into admins from public.app_settings where key = 'admin_emails';
  if admins is not null and (
       lower(new.email) = any(string_to_array(replace(lower(admins), ' ', ''), ','))
    or (uname is not null and uname = any(string_to_array(replace(lower(admins), ' ', ''), ',')))
  ) then
    insert into public.admin_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  end if;
  return new;
end; $$;

-- Lets the sign-up form say "username taken" before trying. Returns only true/false.
create or replace function public.username_available(p_username text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(trim(p_username)));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- Kvest sends no emails, so an admin resets forgotten passwords (by username or email).
create or replace function public.admin_reset_password(p_username text, p_password text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid;
begin
  perform public.kv_require_admin();
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Password must be at least 8 characters';
  end if;
  select id into uid from public.profiles where lower(username) = lower(trim(p_username));
  if uid is null then
    select id into uid from auth.users where lower(email) = lower(trim(p_username));
  end if;
  if uid is null then
    raise exception 'No student with username or email %', p_username;
  end if;
  update auth.users
  set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
  where id = uid;
  return 'Password reset for ' || lower(trim(p_username));
end; $$;
revoke all on function public.admin_reset_password(text, text) from public, anon;
grant execute on function public.admin_reset_password(text, text) to authenticated;

-- "Rebuild site now" can trigger several hosts at once (e.g. Vercel + Cloudflare Pages):
-- app_settings.deploy_hook_url may hold several URLs separated by commas, spaces or new lines.
create or replace function public.request_site_rebuild()
returns text language plpgsql security definer set search_path = public as $$
declare
  hooks text;
  h text;
  sent int := 0;
begin
  perform public.kv_require_admin();
  select value into hooks from public.app_settings where key = 'deploy_hook_url';
  if hooks is null or btrim(hooks) = '' then
    return 'No deploy hook configured. Add one in Content manager → Publishing.';
  end if;
  foreach h in array regexp_split_to_array(btrim(hooks), '[\s,]+') loop
    continue when h = '';
    begin
      execute 'select net.http_post(url := $1, body := ''{}''::jsonb)' using h;
      sent := sent + 1;
    exception when others then
      return 'Could not call a deploy hook (is the pg_net extension enabled?): ' || sqlerrm;
    end;
  end loop;
  insert into public.app_settings (key, value) values ('last_rebuild_request', now()::text)
  on conflict (key) do update set value = excluded.value;
  return 'Rebuild requested on ' || sent || ' host' || case when sent = 1 then '' else 's' end || '. New content will be live in a few minutes.';
end; $$;
revoke all on function public.request_site_rebuild() from public, anon;
grant execute on function public.request_site_rebuild() to authenticated;
