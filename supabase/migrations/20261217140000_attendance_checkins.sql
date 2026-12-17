-- Applied to the PaintPro project on 2026-12-17. Where attendance was marked from.
-- Each time someone saves attendance for a site, their phone records one check-in: their GPS
-- point, how far it was from the site's saved pin, and the time. Marking is never blocked; a
-- check-in further than the business's "away" distance shows as an alert for the contractor.

alter table public.organizations
  add column if not exists attendance_radius_m integer not null default 200;
alter table public.organizations drop constraint if exists organizations_attendance_radius_valid;
alter table public.organizations add constraint organizations_attendance_radius_valid
  check (attendance_radius_m between 50 and 5000);

create table if not exists public.attendance_checkins (
  id text primary key,
  org_id text not null,
  site_id text not null references public.sites(id) on delete cascade,
  date date not null,
  marked_by text not null,               -- auth user id of whoever saved the attendance
  marked_by_name text,
  painters integer not null default 0,   -- painters saved for this site in that save
  latitude double precision,
  longitude double precision,
  accuracy_m real,
  distance_m real,                       -- from the site pin; null when either point is missing
  radius_m integer,                      -- the "away" distance in force when it was marked
  status text not null check (status in ('ok', 'away', 'no_gps', 'no_pin')),
  gps_note text,                         -- why there's no GPS (permission off, GPS off, timed out)
  marked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_checkins_point_valid check (
    (latitude is null and longitude is null)
    or (latitude between -90 and 90 and longitude between -180 and 180))
);

create index if not exists attendance_checkins_org_date on public.attendance_checkins (org_id, date desc);
create index if not exists attendance_checkins_site_date on public.attendance_checkins (site_id, date desc);

drop trigger if exists attendance_checkins_set_updated_at on public.attendance_checkins;
create trigger attendance_checkins_set_updated_at before update on public.attendance_checkins
  for each row execute function set_updated_at();

alter table public.attendance_checkins enable row level security;

-- Everyone in the business can read them; you can only write your own; only the contractor deletes.
drop policy if exists attendance_checkins_select on public.attendance_checkins;
create policy attendance_checkins_select on public.attendance_checkins for select to authenticated
  using (org_id = get_user_org_id());
drop policy if exists attendance_checkins_insert on public.attendance_checkins;
create policy attendance_checkins_insert on public.attendance_checkins for insert to authenticated
  with check (org_id = get_user_org_id() and marked_by = (auth.uid())::text);
drop policy if exists attendance_checkins_update on public.attendance_checkins;
create policy attendance_checkins_update on public.attendance_checkins for update to authenticated
  using (org_id = get_user_org_id() and marked_by = (auth.uid())::text)
  with check (org_id = get_user_org_id() and marked_by = (auth.uid())::text);
drop policy if exists attendance_checkins_delete on public.attendance_checkins;
create policy attendance_checkins_delete on public.attendance_checkins for delete to authenticated
  using (org_id = get_user_org_id() and is_org_contractor());
