-- Applied to the live database on 2026-12-25.
--
-- Workers' bank details are for the business owner only. The old rule had a second condition
-- (own user_id) that let any member of the business add details for a worker who had none.
-- To undo, add back: or (org_id in (select public.my_org_ids()) and user_id = (select auth.uid())::text)

alter policy labour_bank_owner_all on public.labour_bank_accounts
  using (org_id in (select public.my_contractor_org_ids()))
  with check (org_id in (select public.my_contractor_org_ids()));
