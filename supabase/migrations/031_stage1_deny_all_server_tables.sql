-- 031_stage1_deny_all_server_tables.sql (mo-sell RLS lockdown, Stage 1)
-- NOTE: applied to the live mo-sell Supabase project on 2026-12-23 (recorded
-- there under its stage name). This file records it in the repo; do not re-run
-- against prod. Repo numbering continues after 029_referrals.sql.
-- Enable RLS with no policies on server-only / unused tables.
-- anon + authenticated get deny-all; service_role bypasses RLS and is
-- unaffected. Code audit (crestack-web/mo-sell) confirmed these are only
-- touched by API routes / SSR with the service-role key, or not at all.
-- storeIndex and referrals held back pending client-reference check
-- (referrals table does not exist in prod).

alter table public."checkoutSessions" enable row level security;
alter table public."storeBookings" enable row level security;
alter table public."storeBookingAvailability" enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.products enable row level security;
alter table public."billingSubscriptions" enable row level security;
alter table public."billingCharges" enable row level security;
alter table public."businessMonthlyRevenue" enable row level security;
alter table public.ai_usage enable row level security;
alter table public.creator_metrics enable row level security;
alter table public.payout_otps enable row level security;
alter table public."contentIdeas" enable row level security;
alter table public.mo_lessons enable row level security;
alter table public.store_configs enable row level security;
alter table public.order_items enable row level security;
alter table public."storeOrderCounters" enable row level security;
