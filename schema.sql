create table if not exists public.intern_genie_profiles (
 user_id uuid primary key default auth.uid() references auth.users on delete cascade,
 profile jsonb not null default '{}' check (octet_length(profile::text)<1000000),
 revision int not null default 0
);
alter table public.intern_genie_profiles enable row level security;
revoke all on public.intern_genie_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.intern_genie_profiles to authenticated;
drop policy if exists "Own profile" on public.intern_genie_profiles;
create policy "Own profile" on public.intern_genie_profiles for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
