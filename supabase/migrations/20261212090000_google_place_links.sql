alter table public.clubs
  add column if not exists locality text,
  add column directory_lat double precision generated always as (extensions.st_y(location)) stored,
  add column directory_lng double precision generated always as (extensions.st_x(location)) stored;

create table public.club_google_places (
  club_slug text primary key check (club_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  club_id uuid unique references public.clubs(id) on delete cascade,
  place_id text unique not null check (place_id ~ '^[A-Za-z0-9_-]{1,512}$')
);

alter table public.club_google_places enable row level security;
grant select on public.club_google_places to anon;
grant select, insert, update, delete on public.club_google_places to authenticated;

-- The admin flag lives in Auth app_metadata, never in the editable public profile.
create policy "Public Google links are readable" on public.club_google_places
  for select using (
    club_id is null or exists (
      select 1 from public.clubs where id = club_id and status = 'active'
    )
  );

create policy "Directory admins manage Google links" on public.club_google_places
  for all to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'weedclub_role') = 'directory_admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'weedclub_role') = 'directory_admin');

create policy "Directory admins read clubs" on public.clubs
  for select to authenticated using ((select auth.jwt() -> 'app_metadata' ->> 'weedclub_role') = 'directory_admin');

create policy "Directory admins create drafts" on public.clubs
  for insert to authenticated with check (
    (select auth.jwt() -> 'app_metadata' ->> 'weedclub_role') = 'directory_admin'
    and status = 'pending' and owner_id is null
  );

create policy "Directory admins publish unclaimed clubs" on public.clubs
  for update to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'weedclub_role') = 'directory_admin' and owner_id is null)
  with check ((select auth.jwt() -> 'app_metadata' ->> 'weedclub_role') = 'directory_admin' and owner_id is null);

create function public.create_google_club_draft(
  p_slug text, p_name text, p_city text, p_province text, p_place_id text,
  p_locality text, p_address text, p_lat double precision, p_lng double precision
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  new_club_id uuid;
begin
  if (select auth.jwt() -> 'app_metadata' ->> 'weedclub_role') is distinct from 'directory_admin' then
    raise exception 'Directory administrator required' using errcode = '42501';
  end if;

  insert into public.clubs (slug, name, city, province, locality, address, location, status)
  values (
    p_slug, p_name, p_city, p_province, p_locality, p_address,
    case when p_lat is not null and p_lng is not null then extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326) end,
    'pending'
  )
  returning id into new_club_id;

  insert into public.club_google_places (club_slug, club_id, place_id)
  values (p_slug, new_club_id, p_place_id);

  return new_club_id;
end;
$$;

revoke all on function public.create_google_club_draft(text, text, text, text, text, text, text, double precision, double precision) from public;
grant execute on function public.create_google_club_draft(text, text, text, text, text, text, text, double precision, double precision) to authenticated;
