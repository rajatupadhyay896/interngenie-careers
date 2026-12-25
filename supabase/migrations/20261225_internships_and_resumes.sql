-- Additive only. Existing profile rows and policies are not touched.
create table if not exists public.internships (
  id text primary key,
  data jsonb not null,
  deadline date,
  first_seen timestamptz not null,
  synced_at timestamptz not null,
  active boolean not null default true
);
create index if not exists internships_active_idx on public.internships (active, first_seen desc);
alter table public.internships enable row level security;
revoke all on public.internships from public, anon, authenticated;
grant select on public.internships to anon, authenticated;
grant all on public.internships to service_role;
drop policy if exists "Read active listings" on public.internships;
create policy "Read active listings" on public.internships for select to anon, authenticated using (active);

create table if not exists public.source_health (
  source text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.source_health enable row level security;
revoke all on public.source_health from public, anon, authenticated;
grant select on public.source_health to anon, authenticated;
grant all on public.source_health to service_role;
drop policy if exists "Read source health" on public.source_health;
create policy "Read source health" on public.source_health for select to anon, authenticated using (true);

-- Private resume files, one folder per user.
insert into storage.buckets (id, name, public, file_size_limit)
values ('resumes', 'resumes', false, 5242880)
on conflict (id) do nothing;
drop policy if exists "Own resume files" on storage.objects;
create policy "Own resume files" on storage.objects for all to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
