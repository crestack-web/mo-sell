import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Helpers for the Supabase Auth "Send Email" hook.
 *
 * Supabase signs hook requests with the Standard Webhooks scheme
 * (HMAC-SHA256). The dashboard shows the secret as `v1,whsec_<base64>`;
 * the signing key is the base64-decoded part after `whsec_`.
 * Signed content is `${webhook-id}.${webhook-timestamp}.${raw body}` and
 * the `webhook-signature` header carries space-separated `v1,<base64>`
 * entries. Implemented with node:crypto so no extra dependency is needed.
 */

export const HOOK_TOLERANCE_SECONDS = 300; // 5 minutes

export function parseHookSecret(secret: string | undefined | null): Buffer | null {
  if (!secret) return null;
  let value = secret.trim();
  if (value.startsWith('v1,')) value = value.slice(3);
  if (value.startsWith('whsec_')) value = value.slice('whsec_'.length);
  if (!value) return null;
  try {
    const key = Buffer.from(value, 'base64');
    return key.length > 0 ? key : null;
  } catch {
    return null;
  }
}

export interface VerifyHookSignatureInput {
  secret: string | undefined | null;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  payload: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}

export function verifyHookSignature(input: VerifyHookSignatureInput): boolean {
  const key = parseHookSecret(input.secret);
  if (!key || !input.id || !input.timestamp || !input.signature) return false;

  const timestamp = Number(input.timestamp);
  if (!Number.isFinite(timestamp)) return false;
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = input.toleranceSeconds ?? HOOK_TOLERANCE_SECONDS;
  if (Math.abs(now - timestamp) > tolerance) return false;

  const expected = createHmac('sha256', key)
    .update(`${input.id}.${input.timestamp}.${input.payload}`)
    .digest();

  // Header may contain several space-separated `v1,<base64>` signatures
  // (e.g. during secret rotation); any one match is valid.
  for (const entry of input.signature.split(' ')) {
    const [version, encoded] = entry.split(',', 2);
    if (version !== 'v1' || !encoded) continue;
    let candidate: Buffer;
    try {
      candidate = Buffer.from(encoded, 'base64');
    } catch {
      continue;
    }
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return true;
    }
  }
  return false;
}

export interface SendEmailHookPayload {
  user: {
    email?: string;
    new_email?: string;
    [key: string]: unknown;
  };
  email_data: {
    token?: string;
    token_hash?: string;
    redirect_to?: string;
    email_action_type?: string;
    site_url?: string;
    token_new?: string;
    token_hash_new?: string;
    [key: string]: unknown;
  };
}

export function buildVerifyUrl(
  supabaseUrl: string,
  tokenHash: string,
  actionType: string,
  redirectTo?: string,
): string {
  const base = supabaseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({ token: tokenHash, type: actionType });
  if (redirectTo) params.set('redirect_to', redirectTo);
  return `${base}/auth/v1/verify?${params.toString()}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface AuthEmailContent {
  subject: string;
  html: string;
  text: string;
}

const COPY: Record<string, { subject: string; heading: string; body: string; cta: string }> = {
  signup: {
    subject: 'Confirm your mo-sell account',
    heading: 'Confirm your account',
    body: 'Welcome to mo-sell. Tap the button below to confirm your email address and finish setting up your store.',
    cta: 'Confirm email',
  },
  recovery: {
    subject: 'Reset your mo-sell password',
    heading: 'Reset your password',
    body: 'We received a request to reset the password for your mo-sell account. Tap the button below to choose a new one. If you did not ask for this, you can ignore this email.',
    cta: 'Reset password',
  },
  magiclink: {
    subject: 'Your mo-sell sign-in link',
    heading: 'Sign in to mo-sell',
    body: 'Tap the button below to sign in. This link expires soon and can only be used once.',
    cta: 'Sign in',
  },
  invite: {
    subject: "You've been invited to mo-sell",
    heading: "You've been invited",
    body: 'You have been invited to join mo-sell. Tap the button below to accept the invitation and set up your account.',
    cta: 'Accept invitation',
  },
  email_change: {
    subject: 'Confirm your new mo-sell email',
    heading: 'Confirm your new email',
    body: 'Tap the button below to confirm this email address for your mo-sell account.',
    cta: 'Confirm email',
  },
  email_change_new: {
    subject: 'Confirm your new mo-sell email',
    heading: 'Confirm your new email',
    body: 'Tap the button below to confirm this email address for your mo-sell account.',
    cta: 'Confirm email',
  },
  reauthentication: {
    subject: 'Your mo-sell verification code',
    heading: 'Verification code',
    body: 'Use this code to confirm it is you:',
    cta: '',
  },
};

export function buildAuthEmail(
  actionType: string,
  verifyUrl: string | null,
  token?: string,
): AuthEmailContent {
  const copy = COPY[actionType] ?? {
    subject: 'mo-sell account email',
    heading: 'mo-sell',
    body: 'Tap the button below to continue.',
    cta: 'Continue',
  };

  const isCode = actionType === 'reauthentication' && Boolean(token);
  const codeBlock = isCode
    ? `<p style="font-size:32px;font-weight:800;letter-spacing:6px;color:#0C1A2E;margin:24px 0;">${escapeHtml(token as string)}</p>`
    : '';
  const ctaBlock =
    !isCode && verifyUrl
      ? `<p style="margin:32px 0;"><a href="${escapeHtml(verifyUrl)}" style="display:inline-block;background:#0EA5E9;color:#ffffff;text-decoration:none;padding:14px 32px;border-radius:12px;font-size:15px;font-weight:700;">${copy.cta}</a></p>
         <p style="color:#8AAABF;font-size:12px;line-height:1.6;">Or paste this link into your browser:<br/>${escapeHtml(verifyUrl)}</p>`
      : '';

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:40px 20px;background:#ffffff;">
  <h1 style="color:#0C1A2E;font-size:24px;margin:0 0 12px;">${copy.heading}</h1>
  <p style="color:#3D5A7A;font-size:15px;line-height:1.7;margin:0;">${copy.body}</p>
  ${codeBlock}
  ${ctaBlock}
  <p style="color:#8AAABF;font-size:12px;line-height:1.6;margin-top:32px;border-top:1px solid #E0EFFA;padding-top:16px;">mo-sell · Sell from WhatsApp, Instagram and TikTok<br/>If you did not request this email, you can safely ignore it.</p>
</div>`;

  const text = [
    copy.heading,
    '',
    copy.body,
    isCode ? `\n${token}\n` : '',
    !isCode && verifyUrl ? `\n${copy.cta}: ${verifyUrl}\n` : '',
    'If you did not request this email, you can safely ignore it.',
    '',
    '— mo-sell',
  ]
    .filter((line) => line !== '')
    .join('\n');

  return { subject: copy.subject, html, text };
}
