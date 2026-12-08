-- ============================================================
-- Instagram Content Publishing: scheduled_posts + post-media bucket
-- ============================================================

-- 1. Public storage bucket for post/reel/story/carousel media
-- (Instagram Graph API requires a public https:// URL to fetch media).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-media',
  'post-media',
  true,
  50 * 1024 * 1024,
  array[
    'image/png',
    'image/jpeg',
    'image/webp',
    'video/mp4',
    'video/quicktime'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "post_media_read_public"
  on storage.objects for select
  to public
  using (bucket_id = 'post-media');

create policy "post_media_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "post_media_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "post_media_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. scheduled_posts table
create table public.scheduled_posts (
  id uuid primary key default gen_random_uuid(),

  instagram_account_id uuid not null
    references public.instagram_accounts(id)
    on delete cascade,

  post_type text not null
    check (post_type in ('image', 'video', 'reel', 'story', 'carousel')),

  caption text,

  -- Array of { url: string, media_type: 'image' | 'video', storage_path?: string }
  media_items jsonb not null default '[]'::jsonb,

  -- Optional cover image URL for reels
  cover_url text,

  -- Reels only: whether to also show in the main profile grid
  share_to_feed boolean not null default true,

  status text not null default 'scheduled'
    check (status in ('draft', 'scheduled', 'publishing', 'published', 'failed')),

  scheduled_at timestamptz,
  published_at timestamptz,

  ig_container_id text,
  ig_media_id text,
  error_message text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_scheduled_posts_account
  on public.scheduled_posts(instagram_account_id, created_at desc);

create index idx_scheduled_posts_due
  on public.scheduled_posts(status, scheduled_at)
  where status = 'scheduled';

alter table public.scheduled_posts enable row level security;

create policy "scheduled_posts_select_own"
  on public.scheduled_posts for select
  to authenticated
  using (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );

create policy "scheduled_posts_insert_own"
  on public.scheduled_posts for insert
  to authenticated
  with check (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );

create policy "scheduled_posts_update_own"
  on public.scheduled_posts for update
  to authenticated
  using (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );

create policy "scheduled_posts_delete_own"
  on public.scheduled_posts for delete
  to authenticated
  using (
    instagram_account_id in (
      select id from public.instagram_accounts where profile_id = auth.uid()
    )
  );
