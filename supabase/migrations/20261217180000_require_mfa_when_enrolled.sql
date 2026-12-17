-- NOT APPLIED YET. Two-step verification, enforced by the database.
-- An account that has turned on two-step verification (a verified authenticator) can read and
-- change data only with a session that passed the code step (JWT aal = 'aal2'). Accounts without
-- it are unaffected. A RESTRICTIVE policy is ANDed with every existing policy on the table.
--
-- Not covered: SECURITY DEFINER functions called directly (they skip row-level security), and
-- storage buckets. The web app must ask for the code too, or such an account sees no data there.

create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      );
$$;
revoke execute on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

-- Every table with row-level security in public. "(select …)" runs the check once per query, not per row.
do $$
declare t text;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format('drop policy if exists require_mfa_when_enrolled on public.%I', t);
    execute format(
      'create policy require_mfa_when_enrolled on public.%I as restrictive for all to authenticated '
      'using ((select public.mfa_ok())) with check ((select public.mfa_ok()))', t);
  end loop;
end $$;
