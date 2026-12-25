-- Applied to the live database on 2026-12-25.
--
-- A stage plan's used shifts and wages are added up from attendance by a trigger that skips
-- row-level security. It matched on the stage id alone, so attendance saved in one business could
-- change the totals of another business's stage. Now both must belong to the same business.
--
-- Only the function changes. Saved totals are left as they are: on 2026-12-25, 21 plans had totals
-- with no attendance behind them, and recalculating would set those to zero.
--
-- To undo (this reopens the gap), drop both org_id conditions and the new.org_id check below: that
-- is the only difference from the previous version.

create or replace function public.sync_trade_stage_shift_burn()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.work_stage_id is not null and new.org_id is not null then
    update public.site_trade_stage_plans p
       set consumed_shifts = t.shifts, consumed_wage = t.wage, updated_at = now()
      from (select coalesce(sum(a.shift_count), 0) as shifts, coalesce(sum(a.wage_for_day), 0) as wage
              from public.attendance a
             where a.work_stage_id = new.work_stage_id and a.org_id = new.org_id) t
     where p.id = new.work_stage_id and p.org_id = new.org_id;
  end if;
  return new;
end $$;
