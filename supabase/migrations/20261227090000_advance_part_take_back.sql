-- Applied to the live database on 2026-12-26.
--
-- Lets the owner take back only part of a worker's advances in a week and leave the rest for later.
-- An advance is split in two when needed: same date, reason and payment mode, same total.
-- split_from links the parts, so they join up again if they end up in the same week.

alter table public.advances add column if not exists split_from text;
comment on column public.advances.split_from is 'The advance this part was split from. Empty for a whole advance.';

-- p_take: how much comes off in p_week. p_now: what the screen showed coming off, to refuse a stale screen.
-- p_rest_week: where the part that is put off goes (only used when taking less).
create or replace function public.set_advance_take_back(p_labour_id text, p_week date, p_take numeric, p_now numeric, p_rest_week date)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_org text;
  v_take numeric := round(p_take, 2);
  v_now numeric;
  v_left numeric;
  v_total numeric;
  v_after numeric;
  v_paid numeric;
  v_due numeric;
  v_part numeric;
  v_given date;
  w public.weekly_payments%rowtype;
  a public.advances%rowtype;
  g record;
begin
  select l.org_id into v_org from public.labours l
   where l.id = p_labour_id and l.org_id in (select public.my_contractor_org_ids());
  if not found then
    raise exception 'Only the business owner can change this' using errcode = '42501';
  end if;
  if p_week is null or extract(isodow from p_week) <> 1 then
    raise exception 'Pick a week that starts on a Monday' using errcode = '22023';
  end if;
  if v_take is null or v_take < 0 then
    raise exception 'Enter how much to take back' using errcode = '22023';
  end if;

  perform 1 from public.advances x where x.org_id = v_org and x.labour_id = p_labour_id for update;
  perform 1 from public.weekly_payments p where p.org_id = v_org and p.labour_id = p_labour_id for update;

  select coalesce(sum(x.amount), 0),
         coalesce(sum(x.amount) filter (where greatest(date_trunc('week', x.date::timestamp)::date, x.deduct_week) = p_week), 0)
    into v_total, v_now
    from public.advances x where x.org_id = v_org and x.labour_id = p_labour_id;
  if v_now is distinct from round(p_now, 2) then
    raise exception 'These advances changed since you opened this. Close it and try again' using errcode = '22023';
  end if;
  if v_take = v_now then
    return jsonb_build_object('taken', v_now);
  end if;
  if exists (select 1 from public.weekly_payments p
              where p.org_id = v_org and p.labour_id = p_labour_id and p.week_start_date > p_week
                and (p.amount_paid > 0 or (p.payment_status = 'Paid' and p.net_salary_paid > 0))) then
    raise exception 'A later week is already paid, so this can''t be changed' using errcode = '22023';
  end if;

  -- This week's saved payment, if any: what is due changes by the same amount.
  select * into w from public.weekly_payments p
   where p.org_id = v_org and p.labour_id = p_labour_id and p.week_start_date = p_week
     and (p.amount_paid > 0 or (p.payment_status = 'Paid' and p.net_salary_paid > 0))
   order by p.amount_paid desc, p.created_at desc limit 1;
  if found then
    v_paid := case when w.amount_paid > 0 then w.amount_paid else w.net_salary_paid end;
    v_due := w.total_payable_amount + v_now - v_take;
    if v_take > v_now and v_due < v_paid then
      raise exception 'That is more than is left to pay this week' using errcode = '22023';
    end if;
    update public.weekly_payments p set
      advances_deducted = greatest(0, p.advances_deducted - v_now + v_take),
      total_payable_amount = v_due,
      remaining_pending_balance = greatest(0, v_due - v_paid),
      payment_status = case when v_due > v_paid then 'Pending' else 'Paid' end,
      amount_paid = v_paid
     where p.id = w.id;
  end if;

  if v_take < v_now then
    if p_rest_week is null or extract(isodow from p_rest_week) <> 1 or p_rest_week <= p_week then
      raise exception 'Pick a later week for the rest' using errcode = '22023';
    end if;
    -- Oldest advances stay in this week; the newest are put off.
    v_left := v_now - v_take;
    for a in select * from public.advances x where x.org_id = v_org and x.labour_id = p_labour_id
               and greatest(date_trunc('week', x.date::timestamp)::date, x.deduct_week) = p_week
              order by x.date desc, x.created_at desc, x.id desc loop
      exit when v_left <= 0;
      v_part := least(a.amount, v_left);
      if v_part = a.amount then
        update public.advances x set deduct_week = p_rest_week, is_settled = false, settled_in_payment_id = null where x.id = a.id;
      else
        update public.advances x set amount = a.amount - v_part where x.id = a.id;
        insert into public.advances (id, user_id, created_by, org_id, labour_id, date, amount, reason, payment_mode, is_settled, deduct_week, split_from, created_at)
        values ('adv-' || gen_random_uuid(), a.user_id, a.created_by, a.org_id, a.labour_id, a.date, v_part, a.reason, a.payment_mode, false, p_rest_week, coalesce(a.split_from, a.id), a.created_at);
      end if;
      v_left := v_left - v_part;
    end loop;
  else
    -- Bring forward what was put off, soonest week first.
    v_left := v_take - v_now;
    for a in select * from public.advances x where x.org_id = v_org and x.labour_id = p_labour_id
               and x.date <= p_week + 6 and x.deduct_week > p_week
              order by x.deduct_week, x.date, x.created_at, x.id loop
      exit when v_left <= 0;
      v_part := least(a.amount, v_left);
      v_given := date_trunc('week', a.date::timestamp)::date;
      if v_part = a.amount then
        update public.advances x set deduct_week = nullif(p_week, v_given), is_settled = w.id is not null, settled_in_payment_id = w.id where x.id = a.id;
      else
        update public.advances x set amount = a.amount - v_part where x.id = a.id;
        insert into public.advances (id, user_id, created_by, org_id, labour_id, date, amount, reason, payment_mode, is_settled, settled_in_payment_id, deduct_week, split_from, created_at)
        values ('adv-' || gen_random_uuid(), a.user_id, a.created_by, a.org_id, a.labour_id, a.date, v_part, a.reason, a.payment_mode, w.id is not null, w.id, nullif(p_week, v_given), coalesce(a.split_from, a.id), a.created_at);
      end if;
      v_left := v_left - v_part;
    end loop;
    if v_left > 0 then
      raise exception 'That is more than this worker''s advances' using errcode = '22023';
    end if;
  end if;

  -- Parts of one advance that are in the same week again become one.
  for g in select (array_agg(x.id order by (x.split_from is null) desc, x.id))[1] as keep, array_agg(x.id) as ids, sum(x.amount) as amount
             from public.advances x where x.org_id = v_org and x.labour_id = p_labour_id
              and greatest(date_trunc('week', x.date::timestamp)::date, x.deduct_week) >= p_week
            group by coalesce(x.split_from, x.id), x.date, x.payment_mode, x.reason, x.deduct_week, x.is_settled, x.settled_in_payment_id
           having count(*) > 1 loop
    delete from public.advances x where x.id = any(g.ids) and x.id <> g.keep;
    update public.advances x set amount = g.amount where x.id = g.keep;
  end loop;

  -- Never lose or create money.
  select coalesce(sum(x.amount), 0) into v_after from public.advances x where x.org_id = v_org and x.labour_id = p_labour_id;
  if v_after <> v_total then
    raise exception 'The advances did not add up, so nothing was changed';
  end if;
  return jsonb_build_object('taken', v_take);
end $$;

revoke execute on function public.set_advance_take_back(text, date, numeric, numeric, date) from public, anon;
grant execute on function public.set_advance_take_back(text, date, numeric, numeric, date) to authenticated;
