-- Voice Comments — full idempotent migration
-- Safe to re-run. Paste the whole thing into the Supabase SQL Editor.

-- ============================================================
-- Table
-- ============================================================

create table if not exists voice_comments (
  id uuid primary key default gen_random_uuid(),
  file_id text not null,
  page_id text not null,
  node_id text,
  node_name text,
  x double precision not null default 0,
  y double precision not null default 0,
  author_name text not null,
  audio_url text not null,
  duration_seconds double precision not null default 0,
  parent_comment_id uuid references voice_comments(id) on delete cascade,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================
-- Indexes
-- ============================================================

create index if not exists idx_voice_comments_file_page
  on voice_comments (file_id, page_id);

create index if not exists idx_voice_comments_parent
  on voice_comments (parent_comment_id);

-- ============================================================
-- Row Level Security (open access for now)
-- ============================================================

alter table voice_comments enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where policyname = 'Allow all reads' and tablename = 'voice_comments') then
    create policy "Allow all reads" on voice_comments for select using (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Allow all inserts' and tablename = 'voice_comments') then
    create policy "Allow all inserts" on voice_comments for insert with check (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Allow all updates' and tablename = 'voice_comments') then
    create policy "Allow all updates" on voice_comments for update using (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Allow all deletes' and tablename = 'voice_comments') then
    create policy "Allow all deletes" on voice_comments for delete using (true);
  end if;
end $$;

-- ============================================================
-- Realtime
-- ============================================================

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'voice_comments'
  ) then
    alter publication supabase_realtime add table voice_comments;
  end if;
end $$;

-- ============================================================
-- Recording Sessions (for external recorder flow)
-- ============================================================

create table if not exists recording_sessions (
  id text primary key,
  status text not null default 'pending',   -- pending | recording | done | error
  audio_url text,
  duration_seconds double precision default 0,
  created_at timestamptz not null default now()
);

alter table recording_sessions enable row level security;

do $$ begin
  if not exists (select 1 from pg_policies where policyname = 'Allow all reads on sessions' and tablename = 'recording_sessions') then
    create policy "Allow all reads on sessions" on recording_sessions for select using (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Allow all inserts on sessions' and tablename = 'recording_sessions') then
    create policy "Allow all inserts on sessions" on recording_sessions for insert with check (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Allow all updates on sessions' and tablename = 'recording_sessions') then
    create policy "Allow all updates on sessions" on recording_sessions for update using (true);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Allow all deletes on sessions' and tablename = 'recording_sessions') then
    create policy "Allow all deletes on sessions" on recording_sessions for delete using (true);
  end if;
end $$;

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'recording_sessions'
  ) then
    alter publication supabase_realtime add table recording_sessions;
  end if;
end $$;

-- ============================================================
-- Storage bucket + policies
-- ============================================================

insert into storage.buckets (id, name, public)
values ('voice-audio', 'voice-audio', true)
on conflict (id) do nothing;

do $$ begin
  if not exists (select 1 from pg_policies where policyname = 'Public read access' and tablename = 'objects') then
    create policy "Public read access" on storage.objects
      for select to anon, authenticated
      using (bucket_id = 'voice-audio');
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Public upload access' and tablename = 'objects') then
    create policy "Public upload access" on storage.objects
      for insert to anon, authenticated
      with check (bucket_id = 'voice-audio');
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Public delete access' and tablename = 'objects') then
    create policy "Public delete access" on storage.objects
      for delete to anon, authenticated
      using (bucket_id = 'voice-audio');
  end if;
end $$;
