-- Applied to the PaintPro project on 2026-12-25. Keeps every business's data to that business. Shared by the web and mobile apps.
--
-- 1. is_org_contractor() was true for a contractor in ANY business, so a supervisor could get
--    owner rights here by being added as "Contractor" to some other business. Now it is about the
--    caller's current business only.
-- 2. Many policies allowed a row when "org_id is mine OR user_id is me", so anyone signed in could
--    write rows into another business by using their own user_id. Now org_id must always be the
--    caller's business; "I created it" only counts inside that business.
--
-- Someone can own more than one business (one owner does today, and the web app writes to the
-- second), so "mine" means the current business plus every business the caller owns.
--
-- Effects to know about: a removed supervisor no longer sees or edits rows they created, and rows
-- without an org_id are visible to nobody (there were none on 2026-12-24).

begin;

-- Helpers ---------------------------------------------------------------------

create or replace function public.is_org_contractor() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
      select 1 from public.organizations o
      where o.id = public.get_user_org_id() and o.owner_id = (auth.uid())::text)
    or exists (
      select 1 from public.organization_members m
      where m.org_id = public.get_user_org_id()
        and m.role = 'Contractor' and coalesce(m.is_active, true)
        and (m.user_id = (auth.uid())::text
             or (m.email is not null and lower(m.email) = lower(auth.jwt() ->> 'email'))));
$$;

/* Businesses the caller works in: the current one and any they own. */
create or replace function public.my_org_ids() returns setof text
language sql stable security definer set search_path = ''
as $$
  select public.get_user_org_id() where public.get_user_org_id() is not null
  union
  select o.id from public.organizations o where o.owner_id = (auth.uid())::text;
$$;

/* Businesses where the caller has owner rights. */
create or replace function public.my_contractor_org_ids() returns setof text
language sql stable security definer set search_path = ''
as $$
  select public.get_user_org_id() where public.is_org_contractor()
  union
  select o.id from public.organizations o where o.owner_id = (auth.uid())::text;
$$;

revoke execute on function public.my_org_ids(), public.my_contractor_org_ids() from public, anon;
grant execute on function public.my_org_ids(), public.my_contractor_org_ids() to authenticated;

-- Policies --------------------------------------------------------------------
-- ALTER POLICY fails if a policy is missing, so this can't half-apply to a different schema.
-- "(select …)" runs each helper once per query, not once per row.

-- Team tables: everyone in the business reads, adds and edits.
-- Deleting: the owner, or whoever created the row.
do $$
declare
  t text;
  p text;
  mine constant text := 'org_id in (select public.my_org_ids())';
  del constant text := '(org_id in (select public.my_contractor_org_ids()) or (org_id in (select public.my_org_ids()) and user_id = (select auth.uid())::text))';
begin
  foreach t in array array[
    'attendance', 'equipment_check_events', 'equipment_items', 'equipment_transfers', 'labours',
    'legacy_site_profit_plans_archive', 'materials', 'site_expenses', 'site_measurements',
    'site_photos', 'site_stages', 'sites'
  ] loop
    p := case t when 'legacy_site_profit_plans_archive' then 'site_profit_plans' else t end;
    execute format('alter policy %I on public.%I to authenticated using (%s)', p || '_select', t, mine);
    execute format('alter policy %I on public.%I to authenticated with check (%s)', p || '_insert', t, mine);
    execute format('alter policy %I on public.%I to authenticated using (%s) with check (%s)', p || '_update', t, mine, mine);
    -- Attendance: anyone in the business can clear a mark, as before.
    execute format('alter policy %I on public.%I to authenticated using (%s)', p || '_delete', t,
                   case t when 'attendance' then mine else del end);
  end loop;
end $$;

alter policy crew_assignments_team on public.crew_assignments
  using (org_id in (select public.my_org_ids()))
  with check (org_id in (select public.my_org_ids()));

-- Money tables: the owner, or whoever created the row, inside the business.
do $$
declare
  t text;
  rule constant text := '(org_id in (select public.my_contractor_org_ids()) or (org_id in (select public.my_org_ids()) and user_id = (select auth.uid())::text))';
begin
  foreach t in array array['client_payments', 'engineers_builders', 'weekly_payments'] loop
    execute format('alter policy %I on public.%I to authenticated using (%s)', t || '_select', t, rule);
    execute format('alter policy %I on public.%I to authenticated with check (%s)', t || '_insert', t, rule);
    execute format('alter policy %I on public.%I to authenticated using (%s) with check (%s)', t || '_update', t, rule, rule);
    execute format('alter policy %I on public.%I to authenticated using (%s)', t || '_delete', t, rule);
  end loop;
  execute format('alter policy labour_bank_owner_all on public.labour_bank_accounts using (%s) with check (%s)', rule, rule);
end $$;

-- Advances: as above, and created_by (the web files a supervisor's advance under the owner's user_id).
do $$
declare
  rule constant text := '(org_id in (select public.my_contractor_org_ids()) or (org_id in (select public.my_org_ids()) and (select auth.uid())::text in (user_id, created_by)))';
begin
  execute format('alter policy advances_select on public.advances using (%s)', rule);
  execute format('alter policy advances_insert on public.advances with check (%s)', rule);
  execute format('alter policy advances_update on public.advances using (%s) with check (%s)', rule, rule);
  execute format('alter policy advances_delete on public.advances using (%s)', rule);
end $$;

-- Stage plans hang off a site. Reading: the row or its site is in my business (33 older rows are
-- filed under a different business from their site; both still see them). Writing: both must be mine.
drop policy if exists site_trade_stage_plans_all on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_select on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_insert on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_update on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_delete on public.site_trade_stage_plans;
create policy site_trade_stage_plans_select on public.site_trade_stage_plans for select to authenticated
  using (org_id in (select public.my_org_ids())
         or site_id in (select s.id from public.sites s where s.org_id in (select public.my_org_ids())));
create policy site_trade_stage_plans_insert on public.site_trade_stage_plans for insert to authenticated
  with check (org_id in (select public.my_org_ids())
              and site_id in (select s.id from public.sites s where s.org_id in (select public.my_org_ids())));
create policy site_trade_stage_plans_update on public.site_trade_stage_plans for update to authenticated
  using (site_id in (select s.id from public.sites s where s.org_id in (select public.my_org_ids())))
  with check (org_id in (select public.my_org_ids())
              and site_id in (select s.id from public.sites s where s.org_id in (select public.my_org_ids())));
create policy site_trade_stage_plans_delete on public.site_trade_stage_plans for delete to authenticated
  using (site_id in (select s.id from public.sites s where s.org_id in (select public.my_org_ids())));

-- Payroll ---------------------------------------------------------------------
-- The mobile app's payroll function skips row-level security and had the same "or user_id is me"
-- gap. Same signature and result; the only changes are the business checks.

create or replace function public.disburse_weekly_payroll(
  p_payment_id text, p_user_id text, p_org_id text, p_labour_id text, p_week_start_date date, p_week_end_date date,
  p_total_days_worked integer, p_total_shifts_worked numeric, p_gross_salary numeric, p_advances_deducted numeric,
  p_previous_pending_balance numeric, p_total_payable_amount numeric, p_amount_paid_now numeric, p_payment_mode text,
  p_notes text default null, p_advance_ids text[] default '{}')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid text := (auth.uid())::text;
  v_org text := public.get_user_org_id();
  v_remaining numeric;
  v_status text;
begin
  -- p_user_id / p_org_id are kept for signature compatibility but never trusted.
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if v_org is null or not public.is_org_contractor() then
    raise exception 'Only contractors can disburse payroll' using errcode = '42501';
  end if;
  if not exists (select 1 from public.labours l where l.id = p_labour_id and l.org_id = v_org) then
    raise exception 'Labour % not found in your organisation', p_labour_id using errcode = '42501';
  end if;
  if exists (select 1 from public.weekly_payments w where w.id = p_payment_id and w.org_id is distinct from v_org) then
    raise exception 'Payment % belongs to another organisation', p_payment_id using errcode = '42501';
  end if;

  v_remaining := greatest(0.00, p_total_payable_amount - p_amount_paid_now);
  v_status := case when v_remaining <= 0 then 'Paid' else 'Pending' end;

  insert into public.weekly_payments (
    id, user_id, org_id, labour_id, week_start_date, week_end_date,
    total_days_worked, total_shifts_worked, gross_salary, advances_deducted,
    previous_pending_balance, total_payable_amount, amount_paid,
    remaining_pending_balance, net_salary_paid, payment_mode, payment_status,
    paid_date, notes, created_at
  ) values (
    p_payment_id, v_uid, v_org, p_labour_id, p_week_start_date, p_week_end_date,
    p_total_days_worked, p_total_shifts_worked, p_gross_salary, p_advances_deducted,
    p_previous_pending_balance, p_total_payable_amount, p_amount_paid_now,
    v_remaining, p_amount_paid_now, p_payment_mode, v_status,
    current_date, p_notes, now()
  )
  on conflict (id) do update set
    total_days_worked         = excluded.total_days_worked,
    total_shifts_worked       = excluded.total_shifts_worked,
    gross_salary              = excluded.gross_salary,
    advances_deducted         = excluded.advances_deducted,
    previous_pending_balance  = excluded.previous_pending_balance,
    total_payable_amount      = excluded.total_payable_amount,
    amount_paid               = excluded.amount_paid,
    remaining_pending_balance = excluded.remaining_pending_balance,
    net_salary_paid           = excluded.net_salary_paid,
    payment_mode              = excluded.payment_mode,
    payment_status            = excluded.payment_status,
    paid_date                 = current_date,
    notes                     = excluded.notes;

  if coalesce(array_length(p_advance_ids, 1), 0) > 0 then
    update public.advances a
       set is_settled = true, settled_in_payment_id = p_payment_id
     where a.id = any(p_advance_ids) and a.labour_id = p_labour_id and a.org_id = v_org;
  end if;

  return jsonb_build_object(
    'id', p_payment_id,
    'labour_id', p_labour_id,
    'payment_status', v_status,
    'amount_paid', p_amount_paid_now,
    'remaining_pending_balance', v_remaining,
    'total_payable_amount', p_total_payable_amount
  );
end $$;

commit;
