-- Applied to the PaintPro project on 2026-12-17. Exact site location for the mobile app (and later the web and a painters' view).
-- Set on the phone from GPS ("Use my current location") or from a pasted Google Maps link;
-- used for Directions and for sharing the pin with painters on WhatsApp.
alter table public.sites
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  -- GPS accuracy in metres when it came from the phone; null when it came from a Maps link.
  add column if not exists location_accuracy_m real,
  add column if not exists location_updated_at timestamptz;

alter table public.sites drop constraint if exists sites_location_valid;
alter table public.sites add constraint sites_location_valid check (
  (latitude is null and longitude is null)
  or (latitude between -90 and 90 and longitude between -180 and 180)
);
-- Existing row-level security on sites covers the new columns: whoever can update a site can set its location.
