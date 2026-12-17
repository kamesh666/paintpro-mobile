-- NOT APPLIED YET. The rest of the contractor's business details, which the app kept only on the
-- phone: business email, alternate mobile, website, state, bank account, UPI, SAC code and
-- quotation validity/terms. On the owner's profile, next to GSTIN, PAN and the other details,
-- so they survive a new phone and the web can use them. Existing profile access rules apply:
-- you edit your own profile; people in your business can read it (these print on invoices anyway).
alter table public.profiles
  add column if not exists business_email text,
  add column if not exists alt_phone_number text,
  add column if not exists website text,
  add column if not exists state text,
  add column if not exists bank_account_holder text,
  add column if not exists bank_name text,
  add column if not exists bank_branch text,
  add column if not exists bank_account_number text,
  add column if not exists bank_ifsc text,
  add column if not exists upi_id text,
  add column if not exists sac_code text,
  add column if not exists quote_validity_days integer,
  add column if not exists quote_terms text;

alter table public.profiles drop constraint if exists profiles_quote_validity_days_valid;
alter table public.profiles add constraint profiles_quote_validity_days_valid
  check (quote_validity_days is null or quote_validity_days between 1 and 365);
