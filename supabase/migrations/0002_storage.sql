-- Kvest — Supabase Storage bucket for question images.
-- Skipped automatically when the storage schema is not present (e.g. plain Postgres in CI).
do $mig$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('question-images', 'question-images', true, 1048576, array['image/png','image/jpeg','image/webp','image/gif'])
    on conflict (id) do update set public = true, file_size_limit = 1048576;

    execute 'drop policy if exists "kvest images public read" on storage.objects';
    execute 'drop policy if exists "kvest images admin write" on storage.objects';
    execute 'drop policy if exists "kvest images admin update" on storage.objects';
    execute 'drop policy if exists "kvest images admin delete" on storage.objects';
    execute $p$create policy "kvest images public read" on storage.objects for select using (bucket_id = 'question-images')$p$;
    execute $p$create policy "kvest images admin write" on storage.objects for insert to authenticated with check (bucket_id = 'question-images' and public.is_content_admin())$p$;
    execute $p$create policy "kvest images admin update" on storage.objects for update to authenticated using (bucket_id = 'question-images' and public.is_content_admin())$p$;
    execute $p$create policy "kvest images admin delete" on storage.objects for delete to authenticated using (bucket_id = 'question-images' and public.is_content_admin())$p$;
  end if;
end
$mig$;
