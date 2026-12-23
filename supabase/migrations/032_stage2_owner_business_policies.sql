-- 032_stage2_owner_business_policies.sql (mo-sell RLS lockdown, Stage 2)
-- NOTE: applied to the live mo-sell Supabase project on 2026-12-23 (recorded
-- there under its stage name). This file records it in the repo; do not re-run
-- against prod. Repo numbering continues after 029_referrals.sql.
-- Owner-business policies for dashboard tables the browser adapter reads
-- with the signed-in user's JWT. No anon access anywhere.
-- Linkage verified live before applying: 18/18 users.businessId match
-- businesses.id, 18/18 businesses.ownerUserId match users.id,
-- ai_conversation_meta.id = businessId.

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;

create or replace function private.current_business_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select "businessId" from public.users where id = auth.uid()
$$;
revoke execute on function private.current_business_id() from public, anon;
grant execute on function private.current_business_id() to authenticated, service_role;

-- Full owner CRUD (dashboard adapter)
do $$
declare t text;
begin
  foreach t in array array[
    'storeProducts','storeOrders','storeCollections','storeShippingZones',
    'ai_conversations','campaigns','contentCalendar','socialProfiles','storeIndex'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using ("businessId" = private.current_business_id()) '
      'with check ("businessId" = private.current_business_id())',
      t || '_owner_all', t);
  end loop;
end $$;

-- businesses: own business, or a business the user owns (onboarding,
-- before users.businessId is set)
alter table public.businesses enable row level security;
drop policy if exists businesses_owner_all on public.businesses;
create policy businesses_owner_all on public.businesses
  for all to authenticated
  using (id = private.current_business_id()
         or "ownerUserId" = auth.uid()::text
         or owner_id = auth.uid()::text)
  with check (id = private.current_business_id()
         or "ownerUserId" = auth.uid()::text
         or owner_id = auth.uid()::text);

-- ai_conversation_meta: id is the businessId
alter table public.ai_conversation_meta enable row level security;
drop policy if exists ai_conversation_meta_owner_all on public.ai_conversation_meta;
create policy ai_conversation_meta_owner_all on public.ai_conversation_meta
  for all to authenticated
  using (id = private.current_business_id())
  with check (id = private.current_business_id());

-- Read-only for owners (writes are server-side)
alter table public."storeAnalytics" enable row level security;
drop policy if exists storeAnalytics_owner_select on public."storeAnalytics";
create policy storeAnalytics_owner_select on public."storeAnalytics"
  for select to authenticated
  using ("businessId" = private.current_business_id());

alter table public."payoutRequests" enable row level security;
drop policy if exists payoutRequests_owner_select on public."payoutRequests";
create policy payoutRequests_owner_select on public."payoutRequests"
  for select to authenticated
  using ("businessId" = private.current_business_id());

-- storeEarnings: owner read + update (existing client update path),
-- no client insert/delete; earnings are created server-side.
alter table public."storeEarnings" enable row level security;
drop policy if exists storeEarnings_owner_select on public."storeEarnings";
create policy storeEarnings_owner_select on public."storeEarnings"
  for select to authenticated
  using ("businessId" = private.current_business_id());
drop policy if exists storeEarnings_owner_update on public."storeEarnings";
create policy storeEarnings_owner_update on public."storeEarnings"
  for update to authenticated
  using ("businessId" = private.current_business_id())
  with check ("businessId" = private.current_business_id());
