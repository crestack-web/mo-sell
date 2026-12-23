// Run: node scripts/test-send-email-hook.mjs
// Uses a throwaway test secret only — never a real one.
import { createHmac, randomBytes } from 'node:crypto';
import assert from 'node:assert';
import {
  buildAuthEmail,
  buildVerifyUrl,
  parseHookSecret,
  verifyHookSignature,
} from '../lib/auth/send-email-hook.ts';

const key = randomBytes(32);
const secret = `v1,whsec_${key.toString('base64')}`;
const id = 'msg_test123';
const now = Math.floor(Date.now() / 1000);
const payload = JSON.stringify({ user: { email: 'a@example.com' }, email_data: {} });

function sign(ts, body) {
  const sig = createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64');
  return `v1,${sig}`;
}

assert.ok(parseHookSecret(secret)?.equals(key), 'parses v1,whsec_ secret');
assert.ok(parseHookSecret(`whsec_${key.toString('base64')}`)?.equals(key), 'parses whsec_ secret');
assert.equal(parseHookSecret(undefined), null, 'missing secret -> null');
assert.equal(parseHookSecret(''), null, 'empty secret -> null');

assert.equal(
  verifyHookSignature({ secret, id, timestamp: String(now), signature: sign(now, payload), payload }),
  true,
  'valid signature accepted',
);
assert.equal(
  verifyHookSignature({ secret, id, timestamp: String(now), signature: sign(now, payload + 'x'), payload }),
  false,
  'tampered payload rejected',
);
assert.equal(
  verifyHookSignature({
    secret,
    id,
    timestamp: String(now - 3600),
    signature: sign(now - 3600, payload),
    payload,
  }),
  false,
  'stale timestamp rejected',
);
assert.equal(
  verifyHookSignature({ secret: undefined, id, timestamp: String(now), signature: sign(now, payload), payload }),
  false,
  'unset secret fails closed',
);
assert.equal(
  verifyHookSignature({
    secret,
    id,
    timestamp: String(now),
    signature: `v1,${randomBytes(32).toString('base64')} ${sign(now, payload)}`,
    payload,
  }),
  true,
  'rotation header with one valid entry accepted',
);

assert.equal(
  buildVerifyUrl('https://proj.supabase.co/', 'abc+/=', 'recovery', 'https://www.mo-sell.store/auth/reset-password'),
  'https://proj.supabase.co/auth/v1/verify?token=abc%2B%2F%3D&type=recovery&redirect_to=https%3A%2F%2Fwww.mo-sell.store%2Fauth%2Freset-password',
  'verify URL encoded',
);

const recovery = buildAuthEmail('recovery', 'https://example.com/verify');
assert.match(recovery.subject, /Reset/);
assert.ok(recovery.html.includes('https://example.com/verify'));
const reauth = buildAuthEmail('reauthentication', null, '123456');
assert.ok(reauth.html.includes('123456') && reauth.text.includes('123456'), 'code shown');

console.log('send-email-hook tests passed');
