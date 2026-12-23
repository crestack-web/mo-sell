-- 033_stage3_ugc_own_row_policies.sql (mo-sell RLS lockdown, Stage 3)
-- NOTE: applied to the live mo-sell Supabase project on 2026-12-23 (recorded
-- there under its stage name). This file records it in the repo; do not re-run
-- against prod. Repo numbering continues after 029_referrals.sql.
-- UGC own-row policies. Linkage verified live: ugcCreators.id and
-- "userId" both equal users.id; ugcVideos."creatorId" = ugcCreators.id.
-- Public creator discovery stays on the server API; no anon access.

alter table public."ugcCreators" enable row level security;
drop policy if exists ugcCreators_own_all on public."ugcCreators";
create policy ugcCreators_own_all on public."ugcCreators"
  for all to authenticated
  using (id = auth.uid()::text or "userId" = auth.uid()::text)
  with check (id = auth.uid()::text or "userId" = auth.uid()::text);

alter table public."ugcVideos" enable row level security;
drop policy if exists ugcVideos_own_all on public."ugcVideos";
create policy ugcVideos_own_all on public."ugcVideos"
  for all to authenticated
  using ("creatorId" = auth.uid()::text)
  with check ("creatorId" = auth.uid()::text);

-- ugcOrders: creator reads own orders, brand reads orders for its brand;
-- all writes stay in app/api/ugc/* (service-role).
alter table public."ugcOrders" enable row level security;
drop policy if exists ugcOrders_creator_select on public."ugcOrders";
create policy ugcOrders_creator_select on public."ugcOrders"
  for select to authenticated
  using ("creatorId" = auth.uid()::text);
drop policy if exists ugcOrders_brand_select on public."ugcOrders";
create policy ugcOrders_brand_select on public."ugcOrders"
  for select to authenticated
  using ("brandId" in (select id::text from public.brands where "userId" = auth.uid()));
