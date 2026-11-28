-- PaintPro Mobile · Phase 0 · delta sync support
-- APPLIED to production 28 Nov 2026 (mobile_sync_columns). The created_at backfill was removed
-- before applying: it would have fired trg_sync_attendance_stage_burn on every attendance row.
-- Adds updated_at (kept current by a trigger) to every synced table and a
-- deleted_rows log so phones can drop rows deleted elsewhere.
-- Additive only: no existing column, row or policy is changed.

create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare
  t text;
  synced text[] := array[
    'attendance','advances','client_payments','crew_assignments','engineers_builders',
    'equipment_check_events','equipment_items','equipment_transfers','labour_bank_accounts',
    'labours','materials','organization_members','organizations','profiles','sites',
    'site_expenses','site_measurements','site_photos','site_stages','site_trade_stage_plans',
    'weekly_payments'];
begin
  foreach t in array synced loop
    if not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = t and column_name = 'updated_at') then
      -- Existing rows get the migration time. No backfill from created_at on purpose: an
      -- UPDATE over every row would fire existing update triggers (attendance has
      -- trg_sync_attendance_stage_burn, which recomputes trade-stage shift burn).
      execute format('alter table public.%I add column updated_at timestamptz not null default now()', t);
    end if;
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_set_updated_at', t);
    execute format('create index if not exists %I on public.%I (updated_at)', t || '_updated_at_idx', t);
  end loop;
end $$;

-- Deleted-rows log -------------------------------------------------------
create table if not exists public.deleted_rows (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  row_id      text not null,
  org_id      text,
  user_id     text,
  deleted_at  timestamptz not null default now()
);
create index if not exists deleted_rows_org_idx on public.deleted_rows (org_id, deleted_at);
create index if not exists deleted_rows_user_idx on public.deleted_rows (user_id, deleted_at);

alter table public.deleted_rows enable row level security;
drop policy if exists deleted_rows_select on public.deleted_rows;
create policy deleted_rows_select on public.deleted_rows for select to authenticated
  using ((org_id is not null and org_id = public.get_user_org_id()) or user_id = auth.uid()::text);
-- No insert/update/delete policies: only the trigger below writes here.

create or replace function public.log_deleted_row()
returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  r jsonb := to_jsonb(old);
begin
  insert into public.deleted_rows (table_name, row_id, org_id, user_id)
  values (tg_table_name,
          coalesce(r ->> 'id', r ->> 'labour_id'),
          r ->> 'org_id',
          r ->> 'user_id');
  return old;
end $$;

do $$
declare
  t text;
  logged text[] := array[
    'attendance','advances','client_payments','crew_assignments','engineers_builders',
    'equipment_check_events','equipment_items','equipment_transfers','labour_bank_accounts',
    'labours','materials','organization_members','sites','site_expenses','site_measurements',
    'site_photos','site_stages','site_trade_stage_plans','weekly_payments'];
begin
  foreach t in array logged loop
    execute format('drop trigger if exists %I on public.%I', t || '_log_delete', t);
    execute format('create trigger %I after delete on public.%I for each row execute function public.log_deleted_row()',
                   t || '_log_delete', t);
  end loop;
end $$;
