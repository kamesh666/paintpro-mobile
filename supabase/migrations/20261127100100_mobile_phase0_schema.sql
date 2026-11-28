-- PaintPro Mobile · Phase 0 · schema additions for the mobile app
-- APPLIED to production 28 Nov 2026 (mobile_phase0_schema).
-- Additive: new columns, indexes, a unique index on attendance and new RPCs.
-- Checked against production on 27 Nov 2026: no duplicate (labour_id, date, site_id)
-- attendance rows exist, and the web app keeps one row per painter per day.

-- site_photos: columns the web SitePhoto type already uses -------------------
alter table public.site_photos
  add column if not exists stage_category   text not null default 'During'
    check (stage_category in ('Before','During','After')),
  add column if not exists location_tag     text,
  add column if not exists notes            text,
  add column if not exists stage_id         text,
  add column if not exists stage_name       text,
  add column if not exists captured_by_name text,
  add column if not exists is_starred       boolean not null default false,
  add column if not exists tags             text[] not null default '{}';

-- sites.engineer_builder_id: the web's Site type has it, but the column was never
-- created, so the web drops it on sync and the Engineers screen falls back to
-- name matching (the "₹0 totals" bug). Mobile and web both read it once it exists.
alter table public.sites
  add column if not exists engineer_builder_id text references public.engineers_builders(id) on delete set null;
create index if not exists sites_engineer_idx on public.sites (engineer_builder_id);

-- Indexes for mobile queries (§3.6) ------------------------------------------
create index if not exists attendance_org_date_idx        on public.attendance (org_id, date);
create index if not exists attendance_labour_date_idx     on public.attendance (labour_id, date);
create index if not exists weekly_payments_labour_week_idx on public.weekly_payments (labour_id, week_start_date);
create index if not exists materials_site_idx             on public.materials (site_id, dispatch_date);
create index if not exists site_expenses_site_idx         on public.site_expenses (site_id, date);
create index if not exists site_photos_site_idx           on public.site_photos (site_id, taken_at);
create index if not exists crew_assignments_date_idx      on public.crew_assignments (org_id, date);
create index if not exists advances_labour_idx            on public.advances (labour_id, is_settled);

-- One attendance row per painter per date per site (§9 Conflicts) -------------
create unique index if not exists attendance_labour_date_site_uq
  on public.attendance (labour_id, date, site_id) nulls not distinct;

-- RPC: replace one site's attendance for one date in one transaction ----------
-- p_rows: [{id, labour_id, shift_count, wage_for_day, is_casual_work, notes,
--           stage_id, work_stage_id, work_stage_name}]
-- Painters not in p_rows lose their row for that site and date.
create or replace function public.save_attendance_for_date(
  p_date date, p_site_id text, p_rows jsonb)
returns setof public.attendance
language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_org text := public.get_user_org_id();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  delete from public.attendance a
   where a.date = p_date
     and a.site_id is not distinct from p_site_id
     and ((v_org is not null and a.org_id = v_org) or a.user_id = v_uid)
     and not exists (select 1 from jsonb_array_elements(p_rows) r
                      where r ->> 'labour_id' = a.labour_id);

  return query
  insert into public.attendance as a (
    id, org_id, user_id, labour_id, date, site_id, shift_count, wage_for_day,
    is_casual_work, notes, stage_id, work_stage_id, work_stage_name)
  select r ->> 'id', v_org, v_uid, r ->> 'labour_id', p_date, p_site_id,
         (r ->> 'shift_count')::numeric, (r ->> 'wage_for_day')::numeric,
         coalesce((r ->> 'is_casual_work')::boolean, p_site_id is null),
         r ->> 'notes', r ->> 'stage_id', r ->> 'work_stage_id', r ->> 'work_stage_name'
    from jsonb_array_elements(p_rows) r
  on conflict (labour_id, date, site_id) do update set
    shift_count     = excluded.shift_count,
    wage_for_day    = excluded.wage_for_day,
    is_casual_work  = excluded.is_casual_work,
    notes           = excluded.notes,
    stage_id        = excluded.stage_id,
    work_stage_id   = excluded.work_stage_id,
    work_stage_name = excluded.work_stage_name
  returning a.*;
end $$;
-- security invoker: the caller's RLS still applies to every row touched.

-- RPC: bulk material reimbursement (contractor only) ------------------------
create or replace function public.mark_materials_reimbursed(
  p_ids text[], p_date date, p_ref text default null)
returns integer
language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare n integer;
begin
  if not public.is_org_contractor() then
    raise exception 'Only contractors can mark reimbursements' using errcode = '42501';
  end if;
  update public.materials
     set is_reimbursed = true, reimbursement_date = p_date, reimbursement_ref = p_ref
   where id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end $$;

-- RPCs: equipment transfer, dispatch then receive ---------------------------
create or replace function public.record_equipment_transfer(p_transfer jsonb)
returns public.equipment_transfers
language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_org text := public.get_user_org_id();
  t public.equipment_transfers;
begin
  insert into public.equipment_transfers
  select * from jsonb_populate_record(null::public.equipment_transfers,
    p_transfer || jsonb_build_object('user_id', v_uid, 'org_id', v_org,
                                     'status', coalesce(p_transfer ->> 'status', 'In-Transit'),
                                     'created_at', now(), 'updated_at', now()))
  on conflict (id) do nothing
  returning * into t;

  if t.id is null then
    select * into t from public.equipment_transfers where id = p_transfer ->> 'id';
    return t;  -- replayed from the outbox: already recorded
  end if;

  -- Same as the web (storage.ts recordEquipmentTransfer)
  update public.equipment_items
     set status = 'In-Transit', current_location_type = 'In-Transit',
         current_site_id = null, current_site_name = null,
         assigned_to_labour_id = null, assigned_to_labour_name = null,
         condition_status = t.condition_on_dispatch, last_transfer_date = now()
   where id = t.equipment_id;
  return t;
end $$;

create or replace function public.complete_equipment_transfer(
  p_transfer_id text, p_received_by_labour_id text, p_received_by_name text,
  p_condition text, p_notes text default null, p_photo_url text default null)
returns public.equipment_transfers
language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare t public.equipment_transfers;
begin
  update public.equipment_transfers
     set status = 'Completed', received_at = coalesce(received_at, now()),
         received_by_labour_id = p_received_by_labour_id, received_by_name = p_received_by_name,
         condition_on_receipt = p_condition, receipt_notes = p_notes,
         receipt_photo_url = coalesce(p_photo_url, receipt_photo_url)
   where id = p_transfer_id
  returning * into t;
  if t.id is null then
    raise exception 'Transfer % not found', p_transfer_id using errcode = 'P0002';
  end if;

  update public.equipment_items
     set current_location_type = t.to_location_type,
         current_site_id = t.to_site_id, current_site_name = t.to_site_name,
         assigned_to_labour_id = t.assigned_recipient_labour_id,
         assigned_to_labour_name = t.assigned_recipient_name,
         condition_status = p_condition,
         status = case when t.to_location_type = 'Site' then 'Deployed'
                       when t.to_location_type = 'Warehouse' then 'Available'
                       else 'Under Maintenance' end,
         last_transfer_date = coalesce(t.received_at, now())
   where id = t.equipment_id;
  return t;
end $$;

grant execute on function public.save_attendance_for_date(date, text, jsonb) to authenticated;
grant execute on function public.mark_materials_reimbursed(text[], date, text) to authenticated;
grant execute on function public.record_equipment_transfer(jsonb) to authenticated;
grant execute on function public.complete_equipment_transfer(text, text, text, text, text, text) to authenticated;
