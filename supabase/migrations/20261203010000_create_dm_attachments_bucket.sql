-- dm-attachments: public bucket for AutoDM and DM Flow card images and attachments
-- (Instagram Graph API requires a public https:// URL to fetch media).
-- Owner-scoped writes (path prefixed by auth.uid()).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dm-attachments',
  'dm-attachments',
  true,
  25 * 1024 * 1024,
  array[
    'image/png',
    'image/jpeg',
    'image/webp',
    'video/mp4',
    'video/ogg',
    'video/x-msvideo',
    'video/quicktime',
    'video/webm',
    'audio/aac',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/wav',
    'audio/x-wav',
    'audio/mpeg',
    'application/pdf'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "dm_attachments_read_public"
  on storage.objects for select
  to public
  using (bucket_id = 'dm-attachments');

create policy "dm_attachments_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'dm-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "dm_attachments_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'dm-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'dm-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "dm_attachments_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'dm-attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
