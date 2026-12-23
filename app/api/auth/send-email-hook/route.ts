import { NextResponse } from 'next/server';
import {
  buildAuthEmail,
  buildVerifyUrl,
  verifyHookSignature,
  type SendEmailHookPayload,
} from '@/lib/auth/send-email-hook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Supabase Auth "Send Email" hook.
 *
 * Supabase POSTs here instead of sending auth email itself (SMTP /
 * built-in mailer). We verify the Standard Webhooks signature, build the
 * /auth/v1/verify link from the token hash, and send through Resend using
 * RESEND_API_KEY — the key already configured in Vercel, which is marked
 * sensitive there and therefore cannot be copied into Supabase SMTP.
 *
 * Required env (Vercel):
 * - SUPABASE_AUTH_HOOK_SECRET  same secret set on the hook in the
 *   Supabase dashboard (Authentication > Hooks > Send Email), `v1,whsec_...`
 * - RESEND_API_KEY             existing Resend key
 * - NEXT_PUBLIC_SUPABASE_URL   existing Supabase project URL
 *
 * Fail-closed: any missing secret or bad signature is a 401 and no email
 * is sent. Never log the key, tokens, or verify URL.
 */
export async function POST(request: Request) {
  const rawBody = await request.text();

  const valid = verifyHookSignature({
    secret: process.env.SUPABASE_AUTH_HOOK_SECRET,
    id: request.headers.get('webhook-id'),
    timestamp: request.headers.get('webhook-timestamp'),
    signature: request.headers.get('webhook-signature'),
    payload: rawBody,
  });
  if (!valid) {
    return NextResponse.json({ error: 'Invalid hook signature' }, { status: 401 });
  }

  let payload: SendEmailHookPayload;
  try {
    payload = JSON.parse(rawBody) as SendEmailHookPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const emailData = payload.email_data ?? {};
  const actionType = emailData.email_action_type ?? '';
  const isNewEmail = actionType === 'email_change_new';
  const recipient = isNewEmail
    ? payload.user?.new_email || payload.user?.email
    : payload.user?.email;
  if (!recipient || !actionType) {
    return NextResponse.json({ error: 'Missing recipient or action type' }, { status: 400 });
  }

  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    console.error('send-email-hook: RESEND_API_KEY is not configured');
    return NextResponse.json({ error: 'Email service not configured' }, { status: 500 });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const tokenHash = isNewEmail
    ? emailData.token_hash_new || emailData.token_hash
    : emailData.token_hash;
  const token = isNewEmail ? emailData.token_new || emailData.token : emailData.token;

  let verifyUrl: string | null = null;
  if (actionType !== 'reauthentication') {
    if (!supabaseUrl || !tokenHash) {
      console.error('send-email-hook: missing Supabase URL or token hash');
      return NextResponse.json({ error: 'Email link could not be built' }, { status: 500 });
    }
    verifyUrl = buildVerifyUrl(supabaseUrl, tokenHash, actionType, emailData.redirect_to);
  }

  const { subject, html, text } = buildAuthEmail(actionType, verifyUrl, token);

  let resendResponse: Response;
  try {
    resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'mo-sell <no-reply@mo-sell.store>',
        to: [recipient],
        subject,
        html,
        text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    console.error('send-email-hook: Resend request failed');
    return NextResponse.json({ error: 'Email provider unreachable' }, { status: 500 });
  }

  if (!resendResponse.ok) {
    // Status only — provider bodies can echo request details.
    console.error(`send-email-hook: Resend returned ${resendResponse.status}`);
    return NextResponse.json({ error: 'Email provider rejected the message' }, { status: 500 });
  }

  return NextResponse.json({});
}
