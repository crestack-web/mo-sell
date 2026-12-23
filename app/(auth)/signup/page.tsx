'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseClient } from '@/lib/supabase-client';
import { getDatabase } from '@/lib/database/adapter';
import posthog from 'posthog-js';
import { PAYG_COMMISSION_RATE, formatCommissionPct } from '@/lib/pricing';

const C = {
  primary: '#0EA5E9',
  primaryDk: '#0369A1',
  accent: '#6366F1',
  bg: '#F0F9FF',
  surface: '#FFFFFF',
  border: '#E0EFFA',
  text1: '#0C1A2E',
  text2: '#3D5A7A',
  text3: '#8AAABF',
  green: '#16A34A',
  greenBg: '#DCFCE7',
  red: '#DC2626',
  redBg: '#FEE2E2',
};
const FONT_DISPLAY = "'Clash Display','Plus Jakarta Sans',sans-serif";
const FONT_BODY = "'Plus Jakarta Sans',system-ui,sans-serif";

function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 30);
}

function BusmoMark() {
  return (
    <img
      src="/brand/busmo-mark.png"
      alt="Busmo"
      width={20}
      height={20}
      style={{ objectFit: 'contain', flexShrink: 0 }}
    />
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853" />
      <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
    </svg>
  );
}

const inputStyle: React.CSSProperties = {
  padding: '12px 14px',
  borderRadius: 10,
  border: `1.5px solid ${C.border}`,
  // 16px prevents iOS Safari auto-zoom on focus.
  fontSize: 16,
  fontFamily: FONT_BODY,
  color: C.text1,
  outline: 'none',
  background: '#F8FBFF',
  width: '100%',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 13, fontWeight: 600, color: C.text2,
  fontFamily: FONT_BODY, marginBottom: 6,
};

function PasswordToggle({ shown, onToggle, controls }: {
  shown: boolean;
  onToggle: () => void;
  controls: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-controls={controls}
      aria-label={shown ? 'Hide password' : 'Show password'}
      aria-pressed={shown}
      style={{
        position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)',
        background: 'none', border: 'none', cursor: 'pointer', padding: '8px 10px',
        fontSize: 13, fontWeight: 700, color: C.primaryDk, fontFamily: FONT_BODY,
      }}
    >
      {shown ? 'Hide' : 'Show'}
    </button>
  );
}

export default function SellSignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [otpSent, setOtpSent] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [userId, setUserId] = useState('');
  const [businessId, setBusinessId] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'busmo' | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ fullName?: string; email?: string; password?: string }>({});

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref') || params.get('referral');
    if (ref) {
      try { localStorage.setItem('mo_sell_ref', ref.trim().toUpperCase()); } catch { /* */ }
    }
    if (params.get('onboarding') !== '1') return;
    (async () => {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session?.user) {
        router.replace('/signup');
        return;
      }
      const db = getDatabase();
      const userDoc = await db.doc(`users/${session.user.id}`).get();
      const userData = userDoc.exists ? userDoc.data() : {};
      setUserId(session.user.id);
      setBusinessId(userData.businessId || `biz_${session.user.id.slice(0, 12)}`);
      setEmail(session.user.email || '');
      setFullName(
        userData.fullName ||
          session.user.user_metadata?.full_name ||
          session.user.user_metadata?.name ||
          ''
      );
      if (userData.businessName) setBusinessName(userData.businessName);
      setStep(userData.onboardingComplete ? 3 : 2);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ensureCleanSession() {
    try {
      const { data } = await supabaseClient.auth.getSession();
      if (data.session) await supabaseClient.auth.signOut();
    } catch {
      /* ignore */
    }
  }

  const handleGoogleSignup = async () => {
    setOauthLoading('google');
    setError('');
    try {
      await ensureCleanSession();
      const { error: oauthError } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (oauthError) throw oauthError;
    } catch (err: unknown) {
      console.error('[Signup] Google auth error:', err);
      // Never dead-end on Google: email signup below is the first-class path.
      setError('Google sign-up is not available right now. Continue with email below — it takes about a minute.');
      setOauthLoading(null);
    }
  };

  const handleBusmoSignup = () => {
    setOauthLoading('busmo');
    setError('');
    const busmoUrl = (process.env.NEXT_PUBLIC_BUSMO_APP_URL || 'https://busmo.app').replace(/\/$/, '');
    window.location.href = `${busmoUrl}/auth/mo-sell-handoff`;
  };

  const validateAccountFields = () => {
    const errors: { fullName?: string; email?: string; password?: string } = {};
    if (!fullName.trim()) errors.fullName = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Enter a valid email address, like you@example.com.';
    }
    if (password.length < 6) errors.password = 'Use at least 6 characters.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSendOTP = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!validateAccountFields()) {
      setError('Check the highlighted fields and try again.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send-otp', email, password, fullName }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to send verification code');
      setOtpSent(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send verification code');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify-otp', email, otp, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to verify email');
      setUserId(data.userId);
      setBusinessId(data.businessId);
      const signIn = await supabaseClient.auth.signInWithPassword({
        email: data.authEmail || email,
        password,
      });
      if (signIn.error) {
        throw new Error('Account created, but auto sign-in failed. Please try logging in.');
      }
      posthog.capture('sell_signup_completed', { step: 1 });
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to verify email');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const db = getDatabase();
      await db.doc(`businesses/${businessId}`).set(
        { businessName, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      if (userId) {
        await db.doc(`users/${userId}`).set(
          { businessName, onboardingComplete: false, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      }
      posthog.capture('sell_signup_completed', { step: 2 });
      // Attach referral if present
      try {
        const refCode = localStorage.getItem('mo_sell_ref');
        if (refCode && businessId) {
          await fetch('/api/referrals', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'attach',
              referralCode: refCode,
              referredBusinessId: businessId,
              referredUserId: userId || undefined,
            }),
          });
          localStorage.removeItem('mo_sell_ref');
        }
      } catch { /* non-blocking */ }
      setStep(3);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFreeStore = async () => {
    setCreating(true);
    setError('');
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session?.user || !session.access_token) {
        throw new Error('Not authenticated. Please sign in again.');
      }
      const bid = businessId || `biz_${session.user.id.slice(0, 12)}`;
      const name = businessName.trim() || 'My Store';
      const response = await fetch('/api/auth/complete-onboarding', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ businessName: name, businessId: bid }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'Something went wrong. Please try again.');
      }
      posthog.capture('sell_payg_store_created', { businessId: data.businessId || bid });
      try {
        const refCode = localStorage.getItem('mo_sell_ref');
        if (refCode) {
          await fetch('/api/referrals', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'attach',
              referralCode: refCode,
              referredBusinessId: bid,
              referredUserId: session.user.id,
            }),
          });
          localStorage.removeItem('mo_sell_ref');
        }
      } catch { /* non-blocking */ }
      router.push('/dashboard/overview?welcome=1');
    } catch (err: unknown) {
      console.error('[Signup] store creation error:', err);
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setCreating(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '32px 16px',
      background: `linear-gradient(135deg, ${C.bg} 0%, #E0E7FF 100%)`,
      fontFamily: FONT_BODY,
    }}>
      <div style={{ width: '100%', maxWidth: 440 }}>
        <div
          role="list"
          aria-label={`Signup progress: step ${step} of 3`}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 28 }}
        >
          {[1, 2, 3].map(s => (
            <div key={s} role="listitem" aria-current={step === s ? 'step' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%', display: 'flex',
                alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700,
                background: step >= s ? `linear-gradient(135deg, ${C.primary}, ${C.accent})` : C.border,
                color: step >= s ? '#fff' : C.text3,
              }}>{s}</div>
              {s < 3 && <div style={{ width: 24, height: 2, background: step > s ? C.primary : C.border, borderRadius: 1 }} />}
            </div>
          ))}
        </div>

        <div style={{
          background: C.surface, borderRadius: 20, padding: '32px 28px',
          border: `1px solid ${C.border}`, boxShadow: '0 8px 32px rgba(14,88,140,0.08)',
        }}>
          {error && (
            <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: C.redBg, color: C.red, fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>{error}</div>
          )}

          {step === 1 && (
            <>
              <div style={{ textAlign: 'center', marginBottom: 24 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://res.cloudinary.com/dzjoqbg2u/image/upload/v1785078071/mosell_gpzl2q.png"
                  alt="Mo-sell"
                  style={{ width: 48, height: 48, objectFit: 'contain', marginBottom: 12 }}
                />
                <h1 style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 22, color: C.text1, margin: '0 0 4px' }}>
                  {!otpSent ? 'Create your account' : 'Verify your email'}
                </h1>
                <p style={{ fontSize: 14, color: C.text2, margin: 0 }}>
                  {!otpSent ? 'Step 1 of 3 — Account info' : `Code sent to ${email}`}
                </p>
                {!otpSent && (
                  <p style={{
                    fontSize: 13, fontWeight: 700, color: C.primaryDk, margin: '12px 0 0',
                    background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: '9px 12px',
                  }}>
                    Keep {formatCommissionPct(1 - PAYG_COMMISSION_RATE)} of every sale · No card required · Paystack payouts in naira
                  </p>
                )}
              </div>

              {!otpSent ? (
                <>
                  <form onSubmit={handleSendOTP} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div>
                      <label htmlFor="su-name" style={labelStyle}>Full name</label>
                      <input
                        id="su-name" name="name" type="text" placeholder="Your full name" required
                        autoComplete="name" value={fullName}
                        aria-invalid={Boolean(fieldErrors.fullName)}
                        aria-describedby={fieldErrors.fullName ? 'su-name-error' : undefined}
                        onChange={e => { setFullName(e.target.value); setFieldErrors(f => ({ ...f, fullName: undefined })); }}
                        style={{ ...inputStyle, borderColor: fieldErrors.fullName ? C.red : C.border }}
                      />
                      {fieldErrors.fullName && (
                        <p id="su-name-error" style={{ margin: '6px 0 0', fontSize: 13, color: C.red }}>{fieldErrors.fullName}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="su-email" style={labelStyle}>Email address</label>
                      <input
                        id="su-email" name="email" type="email" placeholder="you@example.com" required
                        autoComplete="email" inputMode="email" value={email}
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email ? 'su-email-error' : undefined}
                        onChange={e => { setEmail(e.target.value); setFieldErrors(f => ({ ...f, email: undefined })); }}
                        style={{ ...inputStyle, borderColor: fieldErrors.email ? C.red : C.border }}
                      />
                      {fieldErrors.email && (
                        <p id="su-email-error" style={{ margin: '6px 0 0', fontSize: 13, color: C.red }}>{fieldErrors.email}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="su-password" style={labelStyle}>Password</label>
                      <div style={{ position: 'relative' }}>
                        <input
                          id="su-password" name="password" type={showPassword ? 'text' : 'password'}
                          placeholder="At least 6 characters" required minLength={6}
                          autoComplete="new-password" value={password}
                          aria-invalid={Boolean(fieldErrors.password)}
                          aria-describedby={fieldErrors.password ? 'su-password-error' : 'su-password-hint'}
                          onChange={e => { setPassword(e.target.value); setFieldErrors(f => ({ ...f, password: undefined })); }}
                          style={{ ...inputStyle, paddingRight: 64, borderColor: fieldErrors.password ? C.red : C.border }}
                        />
                        <PasswordToggle shown={showPassword} onToggle={() => setShowPassword(s => !s)} controls="su-password" />
                      </div>
                      {fieldErrors.password ? (
                        <p id="su-password-error" style={{ margin: '6px 0 0', fontSize: 13, color: C.red }}>{fieldErrors.password}</p>
                      ) : (
                        <p id="su-password-hint" style={{ margin: '6px 0 0', fontSize: 12, color: C.text2 }}>
                          We&apos;ll email you a 6-digit code to verify this address.
                        </p>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={loading || oauthLoading !== null}
                      style={{
                        padding: 14, borderRadius: 10, border: 'none',
                        cursor: loading ? 'not-allowed' : 'pointer',
                        background: loading ? C.text3 : `linear-gradient(135deg, ${C.primary}, ${C.accent})`,
                        color: '#fff', fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15,
                      }}
                    >
                      {loading ? 'Sending code…' : 'Continue with email →'}
                    </button>
                  </form>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0 14px' }}>
                    <div style={{ flex: 1, height: 1, background: C.border }} />
                    <span style={{ fontSize: 12, color: C.text2, fontWeight: 600 }}>or continue with</span>
                    <div style={{ flex: 1, height: 1, background: C.border }} />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleSignup}
                    disabled={loading || oauthLoading !== null}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                      width: '100%', padding: 13, borderRadius: 10,
                      border: `1.5px solid ${C.border}`, background: C.surface,
                      cursor: oauthLoading ? 'not-allowed' : 'pointer',
                      color: C.text1, fontFamily: FONT_BODY, fontWeight: 600, fontSize: 14, marginBottom: 10,
                      opacity: oauthLoading && oauthLoading !== 'google' ? 0.6 : 1,
                    }}
                  >
                    <GoogleMark />
                    {oauthLoading === 'google' ? 'Redirecting to Google…' : 'Continue with Google'}
                  </button>

                  <button
                    type="button"
                    onClick={handleBusmoSignup}
                    disabled={loading || oauthLoading !== null}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                      width: '100%', padding: 13, borderRadius: 10,
                      border: `1.5px solid ${C.border}`, background: C.surface,
                      cursor: oauthLoading ? 'not-allowed' : 'pointer',
                      color: C.text1, fontFamily: FONT_BODY, fontWeight: 600, fontSize: 14,
                      opacity: oauthLoading && oauthLoading !== 'busmo' ? 0.6 : 1,
                    }}
                  >
                    <BusmoMark />
                    {oauthLoading === 'busmo' ? 'Redirecting to Busmo…' : 'Continue with Busmo'}
                  </button>
                </>
              ) : (
                <form onSubmit={handleVerifyOTP} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label htmlFor="su-otp" style={labelStyle}>Verification code</label>
                    <input
                      id="su-otp" name="otp" type="text" placeholder="6-digit code" required value={otp} maxLength={6}
                      autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}"
                      aria-describedby="su-otp-hint"
                      onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      style={{ ...inputStyle, textAlign: 'center', letterSpacing: 8, fontSize: 22 }}
                    />
                    <p id="su-otp-hint" style={{ margin: '6px 0 0', fontSize: 12, color: C.text2, textAlign: 'center' }}>
                      Check your inbox (and spam) for the code we just sent.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={loading || otp.length !== 6}
                    style={{
                      padding: 13, borderRadius: 10, border: 'none',
                      cursor: loading || otp.length !== 6 ? 'not-allowed' : 'pointer',
                      background: loading || otp.length !== 6 ? C.text3 : C.green,
                      color: '#fff', fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15,
                    }}
                  >
                    {loading ? 'Verifying…' : 'Verify email →'}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleSendOTP()}
                    style={{
                      padding: 10, borderRadius: 10, border: 'none', background: 'none',
                      color: C.primaryDk, cursor: loading ? 'not-allowed' : 'pointer',
                      fontFamily: FONT_BODY, fontWeight: 700, fontSize: 13,
                    }}
                  >
                    {loading ? 'Sending a new code…' : "Didn't get it? Resend code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtp(''); setError(''); }}
                    style={{
                      padding: 10, borderRadius: 10, border: `1.5px solid ${C.border}`,
                      background: C.surface, color: C.text2, cursor: 'pointer',
                      fontFamily: FONT_BODY, fontWeight: 600, fontSize: 13,
                    }}
                  >
                    ← Edit email
                  </button>
                </form>
              )}

              <p style={{ textAlign: 'center', marginTop: 16, fontSize: 13, color: C.text2 }}>
                Already have an account?{' '}
                <a href="/login" style={{ color: C.primaryDk, fontWeight: 700, textDecoration: 'none' }}>Log in</a>
              </p>
            </>
          )}

          {step === 2 && (
            <>
              <div style={{ textAlign: 'center', marginBottom: 24 }}>
                <h1 style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 22, color: C.text1, margin: '0 0 4px' }}>Name your business</h1>
                <p style={{ fontSize: 14, color: C.text2, margin: 0 }}>Step 2 of 3 — Store name</p>
              </div>
              <form onSubmit={handleSaveBusiness} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label htmlFor="su-business" style={labelStyle}>Business name</label>
                  <input
                    id="su-business" name="organization" type="text" placeholder="e.g. Ada Fashion Store" required
                    autoComplete="organization" value={businessName}
                    aria-describedby="su-business-hint"
                    onChange={e => setBusinessName(e.target.value)} style={inputStyle}
                  />
                  <p id="su-business-hint" style={{ margin: '6px 0 0', fontSize: 12, color: C.text2 }}>
                    This is the name customers will see on your store. You can change it later.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    padding: 13, borderRadius: 10, border: 'none',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    background: loading ? C.text3 : `linear-gradient(135deg, ${C.primary}, ${C.accent})`,
                    color: '#fff', fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15,
                  }}
                >
                  {loading ? 'Saving…' : 'Continue →'}
                </button>
              </form>
            </>
          )}

          {step === 3 && (
            <>
              <div style={{ textAlign: 'center', marginBottom: 20 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://res.cloudinary.com/dzjoqbg2u/image/upload/v1785078071/mosell_gpzl2q.png"
                  alt="Mo-sell"
                  style={{ width: 48, height: 48, objectFit: 'contain', marginBottom: 12 }}
                />
                <h1 style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 22, color: C.text1, margin: '0 0 4px' }}>Start selling free</h1>
                <p style={{ fontSize: 14, color: C.text2, margin: 0 }}>Pay {formatCommissionPct(PAYG_COMMISSION_RATE)} only when you sell · No card required</p>
              </div>
              <div style={{ borderRadius: 14, border: `2px solid ${C.primary}`, padding: 16, marginBottom: 16, background: `${C.primary}10` }}>
                <div style={{ fontWeight: 700, color: C.text1, marginBottom: 8, fontFamily: FONT_DISPLAY }}>{businessName || 'Your store'}</div>
                <ul style={{ margin: 0, paddingLeft: 18, color: C.text2, fontSize: 13, lineHeight: 1.6 }}>
                  <li>AI-powered store builder</li>
                  <li>Unlimited products</li>
                  <li>Paystack payments</li>
                  <li>{formatCommissionPct(PAYG_COMMISSION_RATE)} commission — you keep {formatCommissionPct(1 - PAYG_COMMISSION_RATE)} · cancel anytime</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={handleCreateFreeStore}
                disabled={creating}
                style={{
                  width: '100%', padding: 14, borderRadius: 12, border: 'none',
                  cursor: creating ? 'not-allowed' : 'pointer',
                  background: creating ? C.text3 : `linear-gradient(135deg, ${C.primary}, ${C.accent})`,
                  color: '#fff', fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 16, marginBottom: 10,
                }}
              >
                {creating ? 'Creating your store…' : 'Create my free store →'}
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={creating}
                style={{
                  width: '100%', padding: 10, borderRadius: 10, border: `1.5px solid ${C.border}`,
                  background: C.surface, color: C.text2, cursor: 'pointer',
                  fontFamily: FONT_BODY, fontWeight: 600, fontSize: 13,
                }}
              >
                ← Back
              </button>
            </>
          )}
        </div>

        <p style={{ textAlign: 'center', marginTop: 20, fontSize: 12, color: C.text3 }}>
          © {new Date().getFullYear()} Busmo · Mo-sell
        </p>
      </div>
    </div>
  );
}
