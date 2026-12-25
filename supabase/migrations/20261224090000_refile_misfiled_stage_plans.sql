-- Applied to the PaintPro project on 2026-12-25. Apply before 20261224100000_enforce_business_boundaries.sql.
--
-- 33 stage plans, all for one site and created 10–14 September 2026, were saved under
-- 'org-contractor-01' (the web app's built-in demo id) instead of the site's own business.
-- This files them under the business that owns the site. Only org_id changes (and updated_at, by
-- trigger). Their copies in project_stages already have the right business; the copy trigger
-- rewrites those with the same values.
--
-- To reverse: set org_id back to 'org-contractor-01' for the ids below.

do $$
declare n integer;
begin
  update public.site_trade_stage_plans p
     set org_id = s.org_id
    from public.sites s
   where s.id = p.site_id
     and s.org_id is not null
     and p.org_id = 'org-contractor-01'
     and s.org_id <> p.org_id
     and p.id in (
       'stg-mtva8hux-1-a7by', 'stg-mtva8hux-2-trqw', 'stg-mtva8hux-3-p6rv', 'stg-mtva8hux-4-jzor', 'stg-mtva8hux-5-fq1q',
       'stg-mtvo35y2-1-aygl', 'stg-mtvo35y2-2-wmww', 'stg-mtvo35y2-3-a9ul', 'stg-mtvo35y2-4-f8na', 'stg-mtvo35y2-5-teks',
       'stg-mtvo35y2-6-414v', 'stg-mtvo35y3-1-7iji', 'stg-mtvo35y3-2-h83h', 'stg-mtvo35y3-3-7h2b', 'stg-mtvo35y3-4-1zlc',
       'stg-mtvo35y3-5-fzju', 'stg-mtvo65yu-1-k5f5', 'stg-mtvo65yu-2-vuoz', 'stg-mtvo65yu-3-7rni', 'stg-mtvo65yu-4-hstp',
       'stg-mtvo65yu-5-en70', 'stg-mtvo65yu-6-h6cq', 'stg-mtyizlmx-1-7txf', 'stg-mtyizlmx-2-l0wa', 'stg-mtyizlmx-3-77ds',
       'stg-mtyizlmx-4-xs0p', 'stg-mtyizlmx-5-js2o', 'stg-mtyizlmx-6-otwl', 'stg-mu198shy-3-iwy4', 'stg-mu198shy-4-2u88',
       'stg-mu198shy-5-gwau', 'stg-mu198shy-6-xxgu', 'stg-mu198shz-3-92q1');
  get diagnostics n = row_count;
  raise notice 'Refiled % stage plans (33 expected the first time, 0 after that)', n;
end $$;
