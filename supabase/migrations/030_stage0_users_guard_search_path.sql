-- 030_stage0_users_guard_search_path.sql (mo-sell RLS lockdown, Stage 0)
-- NOTE: applied to the live mo-sell Supabase project on 2026-12-23 (recorded
-- there under its stage name). This file records it in the repo; do not re-run
-- against prod. Repo numbering continues after 029_referrals.sql.
-- Safe subset: no client access pattern changes.
--   1. Guard entitlement/payment columns on public.users so a signed-in
--      user cannot self-upgrade (plan, moSellAccess, moSellSubscription,
--      subscription status/dates, last payment fields, emailVerified).
--      businessId is deliberately NOT guarded yet: onboarding may set it
--      client-side; revisit in Stage 2.
--   2. Pin search_path on the three advisor-flagged functions.
--   3. Revoke anon EXECUTE on those functions (callers are server/API;
--      authenticated + service_role keep execute).
--   4. Revoke TRUNCATE/REFERENCES/TRIGGER from anon/authenticated.

create or replace function public.protect_mosell_user_entitlements()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- service_role / SQL editor / auth trigger: no end-user JWT.
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- New self-created rows start on defaults, whatever the client sent.
    new.plan := 'starter';
    new."moSellAccess" := true;
    new."moSellSubscription" := null;
    new."subscriptionStatus" := null;
    new."subscriptionStartDate" := null;
    new."subscriptionEndDate" := null;
    new."lastPaymentReference" := null;
    new."lastPaymentAmount" := null;
    new."lastPaymentDate" := null;
    new."emailVerified" := false;
    return new;
  end if;

  -- UPDATE: entitlement/payment values only change server-side.
  new.plan := old.plan;
  new."moSellAccess" := old."moSellAccess";
  new."moSellSubscription" := old."moSellSubscription";
  new."subscriptionStatus" := old."subscriptionStatus";
  new."subscriptionStartDate" := old."subscriptionStartDate";
  new."subscriptionEndDate" := old."subscriptionEndDate";
  new."lastPaymentReference" := old."lastPaymentReference";
  new."lastPaymentAmount" := old."lastPaymentAmount";
  new."lastPaymentDate" := old."lastPaymentDate";
  new."emailVerified" := old."emailVerified";
  return new;
end;
$$;

drop trigger if exists trg_users_protect_entitlements on public.users;
create trigger trg_users_protect_entitlements
  before insert or update on public.users
  for each row execute function public.protect_mosell_user_entitlements();

revoke execute on function public.protect_mosell_user_entitlements() from public, anon, authenticated;

alter function public.next_order_number(text) set search_path = public;
alter function public.increment_business_field(text, text, numeric) set search_path = public;
alter function public.increment_creator_field(text, text, numeric) set search_path = public;

revoke execute on function public.next_order_number(text) from public, anon;
revoke execute on function public.increment_business_field(text, text, numeric) from public, anon;
revoke execute on function public.increment_creator_field(text, text, numeric) from public, anon;
grant execute on function public.next_order_number(text) to authenticated, service_role;
grant execute on function public.increment_business_field(text, text, numeric) to authenticated, service_role;
grant execute on function public.increment_creator_field(text, text, numeric) to authenticated, service_role;

revoke truncate, references, trigger
  on all tables in schema public from anon, authenticated;
alter default privileges in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;
