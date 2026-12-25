-- Applied to the live database on 2026-12-25.
--
-- A row had to belong to the caller's business, but the site or project it pointed at did not.
-- Triggers that skip row-level security then updated that other business's quotation, project
-- details or stages. Someone had to know the exact id, and could not read anything.
--
-- 1. Site stages and measurements: the site must be in the caller's business too.
-- 2. A site can only be linked to a project of its own business, or one it was invited to.
-- 3. The triggers themselves only touch their own business's project and their own kind of stage
--    copy. Bodies are otherwise unchanged from PaintPro-Web (m3_projects, m4_project_stages).
--
-- No rows change.

begin;

-- 1. Stages and measurements ------------------------------------------------------

do $$
declare
  t text;
  mine constant text := 'org_id in (select public.my_org_ids())';
  ours constant text := 'org_id in (select public.my_org_ids()) and site_id in (select s.id from public.sites s where s.org_id in (select public.my_org_ids()))';
begin
  foreach t in array array['site_stages', 'site_measurements'] loop
    execute format('alter policy %I on public.%I with check (%s)', t || '_insert', t, ours);
    execute format('alter policy %I on public.%I using (%s) with check (%s)', t || '_update', t, mine, ours);
  end loop;
end $$;

-- 2. Which project a site may belong to --------------------------------------------

create or replace function public.sites_project_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is null then
    return new;
  end if;
  -- An unchanged link is fine, including saving a whole site again (insert ... on conflict).
  if exists (select 1 from public.sites s
             where s.id = new.id and s.project_id = new.project_id and s.org_id is not distinct from new.org_id) then
    return new;
  end if;
  if exists (select 1 from public.projects p where p.id = new.project_id and p.org_id = new.org_id) then
    return new;
  end if;
  -- A contractor working on a builder's project (respond_to_invite adds the site, then accepts).
  if exists (select 1 from public.project_contractors pc
             where pc.project_id = new.project_id
               and ((pc.contractor_org_id = new.org_id and pc.status in ('Accepted', 'Completed'))
                 or (pc.status = 'Invited' and lower(pc.invite_email) = lower(auth.jwt() ->> 'email')))) then
    return new;
  end if;
  raise exception 'That project is not in this business' using errcode = '42501';
end $$;

revoke execute on function public.sites_project_guard() from public, anon, authenticated;

-- Runs after sites_private_project_insert (triggers run in name order), which fills project_id.
drop trigger if exists sites_project_guard on public.sites;
create trigger sites_project_guard before insert or update of project_id, org_id on public.sites
  for each row execute function public.sites_project_guard();

-- 3. The triggers --------------------------------------------------------------------

create or replace function public.site_private_project()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- The app saves sites with upsert, which runs this trigger even when the row
    -- already exists and the insert turns into an update. Leave those alone.
    if exists (select 1 from public.sites s where s.id = new.id) then
      return new;
    end if;
    if new.project_id is null and new.org_id is not null then
      insert into public.projects (id, org_id, name, client_name, address, floors, trades, total_budget,
                                   start_date, end_date, status, is_private, created_by)
      values ('prj_' || new.id, new.org_id, new.site_name, new.client_name, new.address, 1,
              coalesce(new.trades, '{painting}'), greatest(coalesce(new.total_budget, 0), 0), new.start_date,
              case when new.end_date >= new.start_date then new.end_date end,
              case new.status when 'Completed' then 'Completed' when 'On Hold' then 'On Hold' else 'Ongoing' end,
              true, new.user_id)
      on conflict (id) do nothing;
      new.project_id := 'prj_' || new.id;
    end if;
    return new;
  end if;

  -- UPDATE: a private project mirrors its site's details.
  update public.projects p set
    name = new.site_name,
    client_name = new.client_name,
    address = new.address,
    trades = coalesce(new.trades, p.trades),
    total_budget = greatest(coalesce(new.total_budget, 0), 0),
    start_date = new.start_date,
    end_date = case when new.end_date >= new.start_date then new.end_date end,
    status = case new.status when 'Completed' then 'Completed' when 'On Hold' then 'On Hold' else 'Ongoing' end
  where p.id = new.project_id and p.is_private and p.org_id = new.org_id;
  return new;
end $$;

create or replace function public.site_drop_private_project()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.projects p where p.id = old.project_id and p.is_private and p.org_id = old.org_id
    and not exists (select 1 from public.sites s where s.project_id = p.id);
  return old;
end $$;

create or replace function public.copy_site_stage(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
begin
  select ss.*, si.project_id, coalesce(ss.org_id, si.org_id) as owner_org
    into s
  from public.site_stages ss join public.sites si on si.id = ss.site_id
  where ss.id = p_id;

  if not found or s.project_id is null or s.owner_org is null then
    delete from public.project_stages where id = 'pst_' || p_id and legacy_source = 'site_stages';
    return;
  end if;

  insert into public.project_stages (id, org_id, project_id, phase_no, phase_name, name, order_index,
    trade_code, unit, status, progress_pct, weight_pct, budget, planned_shifts, actual_end, legacy_source, created_at)
  values ('pst_' || s.id, s.owner_org, s.project_id, 10, 'Painting', s.name, coalesce(s.order_index, 0) * 10,
    'painting', 'lump_sum', public.legacy_stage_status(s.status),
    case public.legacy_stage_status(s.status) when 'Completed' then 100 else 0 end,
    least(greatest(s.adjusted_weight_pct, 0), 9999), greatest(coalesce(s.target_labor_budget, 0), 0),
    greatest(coalesce(s.target_shifts, 0), 0), s.completion_date, 'site_stages', s.created_at)
  on conflict (id) do update set
    project_id = excluded.project_id, org_id = excluded.org_id, name = excluded.name,
    order_index = excluded.order_index, status = excluded.status, progress_pct = excluded.progress_pct,
    weight_pct = excluded.weight_pct, budget = excluded.budget, planned_shifts = excluded.planned_shifts,
    actual_end = excluded.actual_end
  where project_stages.legacy_source = 'site_stages';

  insert into public.stage_id_map (old_id, source, new_id) values (s.id, 'site_stages', 'pst_' || s.id)
  on conflict (old_id) do nothing;
end $$;

create or replace function public.sync_site_stage_copy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.project_stages where id = 'pst_' || old.id and legacy_source = 'site_stages';
    return old;
  end if;
  perform public.copy_site_stage(new.id);
  return new;
end $$;

create or replace function public.copy_trade_group(p_site_id text, p_trade text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent text := 'pst_grp_' || md5(p_site_id || '|' || p_trade);
  v_project text;
  v_org text;
  v_rank int;
begin
  select si.project_id, si.org_id into v_project, v_org from public.sites si where si.id = p_site_id;

  if v_project is null or v_org is null
     or not exists (select 1 from public.site_trade_stage_plans where site_id = p_site_id and trade_category = p_trade) then
    delete from public.project_stages where id = v_parent;          -- children go with it (cascade)
    return;
  end if;

  -- Groups sort after the site's own stages, one block of 100 per trade category.
  select count(distinct trade_category) into v_rank
  from public.site_trade_stage_plans where site_id = p_site_id and trade_category < p_trade;

  insert into public.project_stages (id, org_id, project_id, phase_no, phase_name, name, order_index,
    trade_code, unit, planned_qty, done_qty, status, progress_pct, weight_pct, budget, planned_shifts,
    used_shifts, used_wage, legacy_source)
  select v_parent, v_org, v_project, 10, 'Painting', p_trade, 10000 + v_rank * 1000,
    'painting', 'sqft',
    max(greatest(total_area_sqft, 0)),
    round(max(greatest(total_area_sqft, 0)) * least(greatest(
      coalesce(sum(progress_pct * stage_weight_pct) / nullif(sum(stage_weight_pct), 0), avg(progress_pct)), 0), 100) / 100, 3),
    case
      when bool_and(public.legacy_stage_status(status) = 'Completed') then 'Completed'
      when bool_or(public.legacy_stage_status(status) in ('In Progress','Completed')) then 'In Progress'
      else 'Pending' end,
    least(greatest(coalesce(sum(progress_pct * stage_weight_pct) / nullif(sum(stage_weight_pct), 0), avg(progress_pct)), 0), 100),
    null,
    greatest(coalesce(sum(allocated_stage_budget), 0), 0),
    greatest(coalesce(sum(target_shift_ceiling), 0), 0),
    coalesce(sum(consumed_shifts), 0), coalesce(sum(consumed_wage), 0),
    'trade_group'
  from public.site_trade_stage_plans
  where site_id = p_site_id and trade_category = p_trade
  on conflict (id) do update set
    project_id = excluded.project_id, org_id = excluded.org_id, order_index = excluded.order_index,
    planned_qty = excluded.planned_qty, done_qty = excluded.done_qty, status = excluded.status,
    progress_pct = excluded.progress_pct, budget = excluded.budget, planned_shifts = excluded.planned_shifts,
    used_shifts = excluded.used_shifts, used_wage = excluded.used_wage
  where project_stages.legacy_source = 'trade_group';

  insert into public.project_stages (id, org_id, project_id, parent_stage_id, phase_no, phase_name, name,
    order_index, trade_code, unit, planned_qty, done_qty, status, progress_pct, weight_pct, budget,
    planned_shifts, used_shifts, used_wage, legacy_source, created_at)
  select 'pst_' || p.id, v_org, v_project, v_parent, 10, 'Painting', p.stage_name,
    10000 + v_rank * 1000 + least(greatest(coalesce(p.stage_order, 0), 0), 998) + 1,
    'painting', 'sqft', greatest(p.total_area_sqft, 0),
    round(greatest(p.total_area_sqft, 0) * least(greatest(p.progress_pct, 0), 100) / 100, 3),
    public.legacy_stage_status(p.status), least(greatest(p.progress_pct, 0), 100),
    least(greatest(p.stage_weight_pct, 0), 9999), greatest(coalesce(p.allocated_stage_budget, 0), 0),
    greatest(coalesce(p.target_shift_ceiling, 0), 0), coalesce(p.consumed_shifts, 0), coalesce(p.consumed_wage, 0),
    'site_trade_stage_plans', p.created_at
  from public.site_trade_stage_plans p
  where p.site_id = p_site_id and p.trade_category = p_trade
  on conflict (id) do update set
    project_id = excluded.project_id, org_id = excluded.org_id, parent_stage_id = excluded.parent_stage_id,
    name = excluded.name, order_index = excluded.order_index, planned_qty = excluded.planned_qty,
    done_qty = excluded.done_qty, status = excluded.status, progress_pct = excluded.progress_pct,
    weight_pct = excluded.weight_pct, budget = excluded.budget, planned_shifts = excluded.planned_shifts,
    used_shifts = excluded.used_shifts, used_wage = excluded.used_wage
  where project_stages.legacy_source = 'site_trade_stage_plans';

  -- Plans that moved to another group or were deleted.
  delete from public.project_stages ps
  where ps.parent_stage_id = v_parent
    and not exists (select 1 from public.site_trade_stage_plans p
                    where 'pst_' || p.id = ps.id and p.site_id = p_site_id and p.trade_category = p_trade);

  insert into public.stage_id_map (old_id, source, new_id)
  select p.id, 'site_trade_stage_plans', 'pst_' || p.id
  from public.site_trade_stage_plans p where p.site_id = p_site_id and p.trade_category = p_trade
  on conflict (old_id) do nothing;
end $$;

commit;
