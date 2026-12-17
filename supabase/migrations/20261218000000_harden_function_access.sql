-- Tighten who can call database functions (from Supabase's security check).
-- Nobody signed out can call any of them, trigger functions can't be called
-- directly at all, and every function has a fixed search_path.

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.is_trigger then
      execute format('revoke execute on function %s from authenticated', f.sig);
    end if;
  end loop;
end $$;

-- Signed-out visitors get nothing from new functions either.
alter default privileges in schema public revoke execute on functions from public, anon;

alter function public.freshness_window() set search_path = public;
alter function public.clock_skew_allowance() set search_path = public;
alter function public.guard_account_type() set search_path = public;
