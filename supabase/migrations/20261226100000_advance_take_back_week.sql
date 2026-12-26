-- Applied to the live database on 2026-12-26.
--
-- Lets the owner choose which week an advance is taken back from pay. The date it was given stays
-- as it is. deduct_week is the Monday of that week; empty means the week it was given (as before),
-- so no existing pay changes.

alter table public.advances add column if not exists deduct_week date;
alter table public.advances drop constraint if exists advances_deduct_week_monday;
alter table public.advances add constraint advances_deduct_week_monday
  check (deduct_week is null or extract(isodow from deduct_week) = 1);
comment on column public.advances.deduct_week is 'Monday of the week this advance is taken back from pay. Empty = the week it was given.';

-- Moves one advance to another week. The advance and the saved weekly payments change together.
create or replace function public.move_advance_week(p_advance_id text, p_week date)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  a public.advances%rowtype;
  v_given date;
  v_old date;
  w public.weekly_payments%rowtype;
  v_due numeric;
  v_paid numeric;
  v_settled boolean := false;
  v_payment text := null;
begin
  select * into a from public.advances x
   where x.id = p_advance_id and x.org_id in (select public.my_contractor_org_ids()) for update;
  if not found then
    raise exception 'Only the business owner can move an advance' using errcode = '42501';
  end if;

  v_given := date_trunc('week', a.date::timestamp)::date;
  v_old := greatest(v_given, coalesce(a.deduct_week, v_given));
  if p_week is null or extract(isodow from p_week) <> 1 then
    raise exception 'Pick a week that starts on a Monday' using errcode = '22023';
  end if;
  if p_week < v_given then
    raise exception 'An advance can''t be taken back before it was given' using errcode = '22023';
  end if;
  if p_week = v_old then
    return jsonb_build_object('id', a.id, 'week', v_old);
  end if;

  -- Hold this worker's payments still while checking them.
  perform 1 from public.weekly_payments p where p.org_id = a.org_id and p.labour_id = a.labour_id for update;
  -- Weeks after the earlier of the two must be unpaid, or money already paid would no longer add up.
  if exists (select 1 from public.weekly_payments p
              where p.org_id = a.org_id and p.labour_id = a.labour_id and p.week_start_date > least(v_old, p_week)
                and (p.amount_paid > 0 or (p.payment_status = 'Paid' and p.net_salary_paid > 0))) then
    raise exception 'A later week is already paid, so this advance can''t be moved' using errcode = '22023';
  end if;

  -- The week it leaves: that much more is due.
  select * into w from public.weekly_payments p
   where p.org_id = a.org_id and p.labour_id = a.labour_id and p.week_start_date = v_old
     and (p.amount_paid > 0 or (p.payment_status = 'Paid' and p.net_salary_paid > 0))
   order by p.amount_paid desc, p.created_at desc limit 1;
  if found then
    -- Cash handed over: amount_paid, or net_salary_paid on very old rows (same as the apps).
    v_paid := case when w.amount_paid > 0 then w.amount_paid else w.net_salary_paid end;
    v_due := w.total_payable_amount + a.amount;
    update public.weekly_payments p set
      advances_deducted = greatest(0, p.advances_deducted - a.amount),
      total_payable_amount = v_due,
      remaining_pending_balance = greatest(0, v_due - v_paid),
      payment_status = case when v_due > v_paid then 'Pending' else 'Paid' end,
      amount_paid = v_paid
     where p.id = w.id;
  end if;

  -- The week it joins: it must still fit in what is left to pay, or it would never be taken back.
  select * into w from public.weekly_payments p
   where p.org_id = a.org_id and p.labour_id = a.labour_id and p.week_start_date = p_week
     and (p.amount_paid > 0 or (p.payment_status = 'Paid' and p.net_salary_paid > 0))
   order by p.amount_paid desc, p.created_at desc limit 1;
  if found then
    v_paid := case when w.amount_paid > 0 then w.amount_paid else w.net_salary_paid end;
    v_due := w.total_payable_amount - a.amount;
    if v_due < v_paid then
      raise exception 'That week is already paid. Choose a later week' using errcode = '22023';
    end if;
    update public.weekly_payments p set
      advances_deducted = p.advances_deducted + a.amount,
      total_payable_amount = v_due,
      remaining_pending_balance = v_due - v_paid,
      payment_status = case when v_due > v_paid then 'Pending' else 'Paid' end,
      amount_paid = v_paid
     where p.id = w.id;
    v_settled := true;
    v_payment := w.id;
  end if;

  update public.advances x set
    deduct_week = nullif(p_week, v_given), is_settled = v_settled, settled_in_payment_id = v_payment
   where x.id = a.id;
  return jsonb_build_object('id', a.id, 'week', p_week);
end $$;

revoke execute on function public.move_advance_week(text, date) from public, anon;
grant execute on function public.move_advance_week(text, date) to authenticated;
