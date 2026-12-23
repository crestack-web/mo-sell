# Environment Variables

## AI Provider — Mistral (primary)

All AI text generation runs on **Mistral** (`https://api.mistral.ai/v1`,
OpenAI-compatible) through the provider-agnostic layer in `lib/ai/`:
Ask MO chat, content ideas, store wizard, support chat, UGC ideas, history
summaries, and PDF/ebook generation. Default model is `mistral-small-latest`;
the paid PDF/ebook feature uses `mistral-medium-latest`. Groq is kept only as
a secondary fallback if Mistral fails or `MISTRAL_API_KEY` is not set yet —
it is never preferred. OpenAI and Anthropic are no longer in any routing
chain. There is no `.env.example`; this file is the env reference.

```env
# Required
MISTRAL_API_KEY=your_mistral_api_key

# Model overrides (optional; defaults shown)
MISTRAL_MODEL=mistral-small-latest        # all surfaces except PDF ebooks
MISTRAL_PDF_MODEL=mistral-medium-latest   # PDF/ebook generation only
# MISTRAL_DEFAULT_MODEL is still honoured as a legacy alias of MISTRAL_MODEL.

# Fallback (optional; only used if Mistral fails / key missing)
GROQ_API_KEY=your_groq_api_key

# Switches (optional; defaults shown)
AI_ROUTING_ENABLED=true    # 'false' skips complexity routing; chain unchanged
AI_PROVIDER=auto           # 'auto' | 'mistral' | 'groq' (manual override)
MISTRAL_ENABLED=true       # 'false' to disable even with a key set
GROQ_ENABLED=true          # 'false' disables the Groq fallback

# Limits & cost guards (optional)
MAX_INPUT_TOKENS_PER_REQUEST=12000
MAX_OUTPUT_TOKENS_PER_REQUEST=8192

PEXELS_API_KEY=your_pexels_api_key        # Ask MO PDF images (stock photos)
```

Routing policy (see `lib/ai/config.ts`): Mistral first for every task and
complexity tier (including Hausa), then Groq as fallback. Every call is
logged to the `ai_usage` table (migration 015) — never throws. Legacy vars
`AI_MODEL`, `AI_MODEL_FAST`, `GROQ_DEFAULT_MODEL`, `GROQ_FAST_MODEL`, and
`PDF_MODEL` now only affect the Groq fallback path and can be removed once
the Mistral key is confirmed live; `OPENAI_*` / `ANTHROPIC_*` vars are no
longer used by routing.

### Getting a Mistral API Key

1. Go to https://console.mistral.ai/
2. Create an account or sign in
3. Navigate to API Keys
4. Generate a new API key
5. Add it as `MISTRAL_API_KEY` in Vercel (Production + Preview) and redeploy

### Getting a Pexels API Key (Ask MO PDF images)

1. Go to https://www.pexels.com/api/
2. Sign in and create an API key
3. Add `PEXELS_API_KEY` to your environment. If it is missing, Ask MO still generates the PDF using colored placeholders instead of photos.

### Getting a Groq API Key (fallback only)

1. Go to https://console.groq.com/
2. Create an account or sign in
3. Navigate to API Keys
4. Generate a new API key
5. Add the key to your environment variables

## Database Provider

Choose between Firebase and Supabase for the database:

```env
DATABASE_PROVIDER=firebase  # Options: firebase, supabase
```

### Supabase Configuration (if using DATABASE_PROVIDER=supabase)

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_KEY=your_supabase_service_role_key
```

### Brand Auth setup (Supabase)

Run these in the Supabase SQL Editor once, then redeploy:
- `supabase/migrations/001_email_otps.sql` — OTP table (brand email verification)
- `supabase/migrations/002_brands.sql` — `brands` table + RLS policies

Then in Supabase Dashboard → Authentication:
1. **Settings → Email** — turn OFF "Confirm email" (the app verifies emails itself via OTP).
2. **Providers → Google** — enable it and add your Google OAuth Client ID/Secret.
3. **URL Configuration → Redirect URLs** — add `https://your-domain.com/brand-auth/callback`.
4. Add the same redirect URL to the Google OAuth console's authorized redirect URIs.

### Firebase Configuration (if using DATABASE_PROVIDER=firebase)

```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_firebase_api_key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_storage_bucket
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
FIREBASE_SERVICE_ACCOUNT_KEY=your_service_account_key
```

## Storage Provider

Choose between Firebase Storage and Cloudflare R2 for file storage:

```env
STORAGE_PROVIDER=firebase  # Options: firebase, r2
```

### Cloudflare R2 Configuration (if using STORAGE_PROVIDER=r2)

```env
R2_ACCOUNT_ID=your_r2_account_id
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_BUCKET=mo-sell-uploads
R2_PUBLIC_URL=https://your-account.r2.cloudflarestorage.com/mo-sell-uploads
```

## Payment Configuration

```env
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=your_paystack_public_key
PAYSTACK_SECRET_KEY=your_paystack_secret_key
PAYSTACK_CALLBACK_URL=your_callback_url
```

## Vercel Deployment

Add these environment variables in your Vercel project settings:
1. Go to your Vercel dashboard
2. Navigate to the mo-sell project
3. Go to Settings > Environment Variables
4. Add all the required variables above
5. Redeploy the project

## Custom domains

| Variable | Purpose | Default |
|----------|---------|---------|
| `CUSTOM_DOMAIN_CNAME_TARGET` | CNAME value merchants must point at | `store.busmo.io` |
| `NEXT_PUBLIC_CUSTOM_DOMAIN_CNAME` | Same target, safe for client UI | `store.busmo.io` |
| `NEXT_PUBLIC_APP_URL` | Main app origin (not treated as a merchant domain) | `https://mo-sell.store` |

Merchants CNAME their domain to the target. That host must be attached to this Vercel project (or the project that serves storefront traffic). Middleware rewrites `Host: merchant.domain` → `/store/{storeSlug}/…` after DNS verification.
