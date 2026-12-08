-- Add optional Instagram publishing metadata columns to scheduled_posts
alter table public.scheduled_posts
  add column if not exists alt_text text,
  add column if not exists collaborators text[] not null default '{}',
  add column if not exists user_tags jsonb not null default '[]'::jsonb;
