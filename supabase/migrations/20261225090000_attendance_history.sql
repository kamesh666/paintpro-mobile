-- Applied to the PaintPro project on 2026-12-25.
-- Who marked, changed or removed each attendance entry, and when.
-- attendance.user_id can't say: phone and web both save rows under the business owner's id.
-- The database writes this itself on every change, so it covers phone, web and anything else,
-- and nobody (the owner included) can add, edit or delete history through the API.
-- Starts from when it is applied; nothing recorded who marked earlier entries.

create table if not exists public.attendance_history (
  id bigint generated always as identity primary key,
  org_id text not null,
  attendance_id text not null,           -- no foreign keys: history outlives what it describes
  labour_id text not null,
  labour_name text,
  date date not null,
  action text not null check (action in ('added', 'changed', 'removed')),
  changed_by text,                       -- auth user id; null when the server did it itself
  changed_by_name text,
  changed_by_role text not null check (changed_by_role in ('Owner', 'Contractor', 'Supervisor', 'System')),
  source text check (source in ('app', 'web')),
  before jsonb,                          -- {site_id, site_name, casual, shifts, wage, notes, stage}
  after jsonb,
  changed_at timestamptz not null default now()  -- when it reached the server
);

create index if not exists attendance_history_org_date on public.attendance_history (org_id, date desc);

create or replace function public.attendance_snapshot(a public.attendance)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'site_id', a.site_id,
    'site_name', (select s.site_name from public.sites s where s.id = a.site_id),
    'casual', coalesce(a.is_casual_work, false),
    'shifts', a.shift_count,
    'wage', a.wage_for_day,
    'notes', nullif(btrim(coalesce(a.notes, '')), ''),
    'stage', a.work_stage_name)
$$;

create or replace function public.log_attendance_change()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  r public.attendance;
  v_uid text := auth.uid()::text;
  v_name text;
  v_role text;
  v_client text;
  v_before jsonb;
  v_after jsonb;
begin
  -- Never let the history stop attendance from being saved.
  begin
    if tg_op = 'DELETE' then r := old; else r := new; end if;
    if r.org_id is null then return null; end if;

    if tg_op <> 'INSERT' then v_before := public.attendance_snapshot(old); end if;
    if tg_op <> 'DELETE' then v_after := public.attendance_snapshot(new); end if;
    -- The web saves whole days again; only real changes are kept.
    if tg_op = 'UPDATE' and v_before = v_after and old.date = new.date and old.labour_id = new.labour_id then return null; end if;

    if v_uid is null then
      v_role := 'System';
    else
      select 'Owner' into v_role from public.organizations o where o.id = r.org_id and o.owner_id = v_uid;
      if v_role is null then
        select m.name, case when m.role = 'Contractor' then 'Contractor' else 'Supervisor' end into v_name, v_role
        from public.organization_members m
        where m.org_id = r.org_id
          and (m.user_id = v_uid or (m.email is not null and lower(m.email) = lower(auth.jwt() ->> 'email')))
        order by coalesce(m.is_active, true) desc, m.created_at limit 1;
      end if;
      v_role := coalesce(v_role, 'System');
      v_name := coalesce(nullif(btrim(v_name), ''), (select nullif(btrim(p.full_name), '') from public.profiles p where p.id = v_uid));
    end if;

    v_client := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info';

    insert into public.attendance_history (org_id, attendance_id, labour_id, labour_name, date, action,
      changed_by, changed_by_name, changed_by_role, source, before, after)
    values (r.org_id, r.id, r.labour_id, (select l.name from public.labours l where l.id = r.labour_id), r.date,
      case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'changed' else 'removed' end,
      v_uid, v_name, v_role,
      case when v_client ilike '%react-native%' then 'app' when v_client is not null then 'web' end,
      v_before, v_after);
  exception when others then
    raise warning 'attendance history not recorded: %', sqlerrm;
  end;
  return null;
end $$;

revoke execute on function public.attendance_snapshot(public.attendance) from public, anon, authenticated;
revoke execute on function public.log_attendance_change() from public, anon, authenticated;

drop trigger if exists attendance_history_log on public.attendance;
create trigger attendance_history_log after insert or update or delete on public.attendance
  for each row execute function public.log_attendance_change();

alter table public.attendance_history enable row level security;
revoke all on public.attendance_history from public, anon, authenticated;
grant select on public.attendance_history to authenticated;

-- Contractor only: it shows wages and who changed what.
drop policy if exists attendance_history_select on public.attendance_history;
create policy attendance_history_select on public.attendance_history for select to authenticated
  using (org_id = get_user_org_id() and is_org_contractor());
