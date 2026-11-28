-- PaintPro Mobile · Phase 0 · storage buckets and RLS changes
-- APPLIED to production 28 Nov 2026 (mobile_storage_and_rls). Items in section 3 are still open.
-- REVIEW BEFORE APPLYING: parts of this change who can see what.

-- 1. Private buckets, read through signed URLs (§3.3) ------------------------
insert into storage.buckets (id, name, public)
values ('site-photos', 'site-photos', false),
       ('equipment-photos', 'equipment-photos', false),
       ('contractor-branding', 'contractor-branding', false)
on conflict (id) do nothing;

-- Paths start with the org id: {org_id}/...
drop policy if exists paintpro_org_objects_select on storage.objects;
create policy paintpro_org_objects_select on storage.objects for select to authenticated
  using (bucket_id in ('site-photos','equipment-photos','contractor-branding','site-expense-receipts')
         and (storage.foldername(name))[1] = public.get_user_org_id());

drop policy if exists paintpro_org_objects_insert on storage.objects;
create policy paintpro_org_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('site-photos','equipment-photos','contractor-branding','site-expense-receipts')
              and (storage.foldername(name))[1] = public.get_user_org_id());

drop policy if exists paintpro_org_objects_update on storage.objects;
create policy paintpro_org_objects_update on storage.objects for update to authenticated
  using ((storage.foldername(name))[1] = public.get_user_org_id()
         and bucket_id in ('site-photos','equipment-photos','contractor-branding','site-expense-receipts'));

drop policy if exists paintpro_org_objects_delete on storage.objects;
create policy paintpro_org_objects_delete on storage.objects for delete to authenticated
  using ((storage.foldername(name))[1] = public.get_user_org_id()
         and public.is_org_contractor()
         and bucket_id in ('site-photos','equipment-photos','contractor-branding','site-expense-receipts'));

-- 2. Let supervisors see and add site photos -------------------------------
-- Today site_photos select/insert/update require is_org_contractor(), which
-- blocks the supervisor photo flow in the guide. Delete stays contractor-only.
drop policy if exists site_photos_select on public.site_photos;
create policy site_photos_select on public.site_photos for select
  using ((org_id = public.get_user_org_id()) or (user_id = auth.uid()::text));
drop policy if exists site_photos_insert on public.site_photos;
create policy site_photos_insert on public.site_photos for insert
  with check ((org_id = public.get_user_org_id()) or (user_id = auth.uid()::text));
drop policy if exists site_photos_update on public.site_photos;
create policy site_photos_update on public.site_photos for update
  using ((org_id = public.get_user_org_id()) or (user_id = auth.uid()::text))
  with check ((org_id = public.get_user_org_id()) or (user_id = auth.uid()::text));

-- 3. NOT INCLUDED, decide first ------------------------------------------
-- a) site-expense-receipts is public. Making it private breaks the web app,
--    which stores getPublicUrl() links (storage.ts ~line 4030). Switch the web
--    app to signed URLs first, then:
--      update storage.buckets set public = false where id = 'site-expense-receipts';
-- b) Every INSERT policy allows `user_id = auth.uid()` OR org match, so a user
--    can insert a row tagged with ANY org_id as long as user_id is theirs.
--    Fix by requiring org_id = get_user_org_id() whenever org_id is not null.
-- c) Supervisors' assigned_site_ids are not enforced by RLS: sites_select and
--    attendance_select allow the whole org. The app filters in the UI only.
