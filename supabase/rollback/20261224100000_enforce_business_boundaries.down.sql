-- UNDO for migrations/20261224100000_enforce_business_boundaries.sql. Run by hand, only if needed.
-- Kept outside migrations/ so a deploy never runs it.
--
-- Puts back the policies and functions exactly as they were live on 2026-12-24. That REOPENS both
-- holes: supervisors can gain owner rights, and anyone signed in can write into another business.
-- Use it to get people working again, then fix forward.
--
-- It changes rules only, no rows. The stage plan fix (20261224090000) is separate and can stay.
-- If the migration was applied with the Supabase CLI, also run:
--   supabase migration repair --status reverted 20261224100000

begin;

do $$
declare
  t text;
  p text;
  who text;
  org constant text := 'org_id = public.get_user_org_id()';
  me constant text := 'user_id = (auth.uid())::text';
  team constant text := format('((%s) or (%s))', org, me);
  owner_or_me constant text := format('(((%s) and public.is_org_contractor()) or (%s))', org, me);
  any_owner_or_me constant text := format('(public.is_org_contractor() or (%s))', me);
begin
  -- Team tables
  foreach t in array array[
    'attendance', 'equipment_check_events', 'equipment_items', 'equipment_transfers', 'labours',
    'legacy_site_profit_plans_archive', 'materials', 'site_expenses', 'site_measurements',
    'site_photos', 'site_stages', 'sites'
  ] loop
    p := case t when 'legacy_site_profit_plans_archive' then 'site_profit_plans' else t end;
    who := case t when 'site_photos' then 'public' else 'authenticated' end;
    execute format('alter policy %I on public.%I to %s using (%s)', p || '_select', t, who, team);
    execute format('alter policy %I on public.%I to %s with check (%s)', p || '_insert', t, who, team);
    execute format('alter policy %I on public.%I to %s using (%s) with check (%s)', p || '_update', t, who, team, team);
    execute format('alter policy %I on public.%I to %s using (%s)', p || '_delete', t, who,
      case when t = 'attendance' then team
           when t in ('site_expenses', 'site_measurements', 'site_photos', 'site_stages') then owner_or_me
           else any_owner_or_me end);
  end loop;

  execute format('alter policy crew_assignments_team on public.crew_assignments using (%s) with check (%s)', team, team);

  -- Money tables
  foreach t in array array['client_payments', 'engineers_builders', 'weekly_payments'] loop
    who := case t when 'engineers_builders' then 'public' else 'authenticated' end;
    execute format('alter policy %I on public.%I to %s using (%s)', t || '_select', t, who, owner_or_me);
    execute format('alter policy %I on public.%I to %s with check (%s)', t || '_insert', t, who, owner_or_me);
    execute format('alter policy %I on public.%I to %s using (%s) with check (%s)', t || '_update', t, who, owner_or_me, owner_or_me);
    execute format('alter policy %I on public.%I to %s using (%s)', t || '_delete', t, who, owner_or_me);
  end loop;
  execute format('alter policy labour_bank_owner_all on public.labour_bank_accounts using (%s) with check (%s)', owner_or_me, owner_or_me);
end $$;

-- Advances
do $$
declare
  seen constant text := '((org_id = public.get_user_org_id() and public.is_org_contractor()) or user_id = (auth.uid())::text or (org_id = public.get_user_org_id() and created_by = (auth.uid())::text))';
  written constant text := '((org_id = public.get_user_org_id() and (public.is_org_contractor() or created_by = (auth.uid())::text)) or user_id = (auth.uid())::text)';
begin
  execute format('alter policy advances_select on public.advances using (%s)', seen);
  execute format('alter policy advances_insert on public.advances with check (%s)', written);
  execute format('alter policy advances_update on public.advances using (%s) with check (%s)', seen, written);
  execute format('alter policy advances_delete on public.advances using (%s)', seen);
end $$;

-- Stage plans: back to one policy
drop policy if exists site_trade_stage_plans_select on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_insert on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_update on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_delete on public.site_trade_stage_plans;
drop policy if exists site_trade_stage_plans_all on public.site_trade_stage_plans;
create policy site_trade_stage_plans_all on public.site_trade_stage_plans for all to authenticated
  using (org_id = public.get_user_org_id() or exists (
    select 1 from public.sites s where s.id = site_trade_stage_plans.site_id
      and (s.org_id = public.get_user_org_id() or s.user_id = (auth.uid())::text)))
  with check (org_id = public.get_user_org_id() or exists (
    select 1 from public.sites s where s.id = site_trade_stage_plans.site_id
      and (s.org_id = public.get_user_org_id() or s.user_id = (auth.uid())::text)));

-- Functions
create or replace function public.is_org_contractor()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select exists (select 1 from public.organizations where owner_id = auth.uid()::text)
      or exists (select 1 from public.organization_members m
                  where m.role = 'Contractor' and coalesce(m.is_active, true)
                    and (m.user_id = auth.uid()::text
                         or (m.email is not null and lower(m.email) = lower(auth.jwt() ->> 'email'))));
$function$;

create or replace function public.disburse_weekly_payroll(p_payment_id text, p_user_id text, p_org_id text, p_labour_id text, p_week_start_date date, p_week_end_date date, p_total_days_worked integer, p_total_shifts_worked numeric, p_gross_salary numeric, p_advances_deducted numeric, p_previous_pending_balance numeric, p_total_payable_amount numeric, p_amount_paid_now numeric, p_payment_mode text, p_notes text default null::text, p_advance_ids text[] default '{}'::text[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_org text := public.get_user_org_id();
  v_remaining numeric;
  v_status text;
begin
  -- p_user_id / p_org_id are kept for signature compatibility but never trusted.
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if v_org is not null and not public.is_org_contractor() then
    raise exception 'Only contractors can disburse payroll' using errcode = '42501';
  end if;
  if not exists (select 1 from public.labours l
                  where l.id = p_labour_id
                    and ((v_org is not null and l.org_id = v_org) or l.user_id = v_uid)) then
    raise exception 'Labour % not found in your organisation', p_labour_id using errcode = '42501';
  end if;
  if exists (select 1 from public.weekly_payments w
              where w.id = p_payment_id
                and not ((v_org is not null and w.org_id = v_org) or w.user_id = v_uid)) then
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
     where a.id = any(p_advance_ids)
       and a.labour_id = p_labour_id
       and ((v_org is not null and a.org_id = v_org) or a.user_id = v_uid);
  end if;

  return jsonb_build_object(
    'id', p_payment_id,
    'labour_id', p_labour_id,
    'payment_status', v_status,
    'amount_paid', p_amount_paid_now,
    'remaining_pending_balance', v_remaining,
    'total_payable_amount', p_total_payable_amount
  );
end;
$function$;

drop function public.my_org_ids();
drop function public.my_contractor_org_ids();

commit;
