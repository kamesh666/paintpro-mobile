-- NOT APPLIED YET. Optional tidy-up flagged by the Supabase security advisor.
-- log_deleted_row() is a trigger function; calling it over the API already fails
-- ("trigger functions can only be called as triggers"), so this only clears the warning.
revoke execute on function public.log_deleted_row() from public, anon, authenticated;
