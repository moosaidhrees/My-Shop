'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabase } from '@/lib/supabase/client';

type Phase = 'loading' | 'enroll' | 'verify';

/**
 * Two-factor authentication (authenticator app) is mandatory for every staff account.
 * Without an aal2 session the database refuses all admin data, so this step cannot be skipped.
 */
export default function MfaPage() {
  const router = useRouter();
  const supabase = createBrowserSupabase();
  const [phase, setPhase] = useState<Phase>('loading');
  const [factorId, setFactorId] = useState('');
  const [qr, setQr] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return router.replace('/admin/login');

      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === 'aal2') return router.replace('/admin');

      const { data: factors } = await supabase.auth.mfa.listFactors();
      const verified = factors?.totp?.find((f) => f.status === 'verified');
      if (verified) {
        setFactorId(verified.id);
        setPhase('verify');
        return;
      }
      // Clean up any half-finished enrollment, then start a fresh one.
      for (const f of factors?.totp ?? []) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data, error: enrollErr } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator app' });
      if (enrollErr || !data) {
        setError('Could not start two-factor setup. Please sign in again.');
        return;
      }
      setFactorId(data.id);
      setQr(data.totp.qr_code);
      setSecret(data.totp.secret);
      setPhase('enroll');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId });
    if (cErr || !challenge) {
      setBusy(false);
      return setError('Could not start verification. Please try again.');
    }
    const { error: vErr } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code: code.trim() });
    setBusy(false);
    if (vErr) return setError('That code is not correct. Check your authenticator app and try again.');
    router.replace('/admin');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{phase === 'enroll' ? 'Set up two-factor authentication' : 'Two-factor authentication'}</h1>
      {phase === 'loading' && !error && <p>Loading…</p>}
      {phase === 'enroll' && (
        <div className="card space-y-3 p-5 text-sm">
          <p>Scan this QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password).</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Two-factor setup QR code" className="mx-auto h-44 w-44" />
          <p className="text-gray-600">
            Cannot scan? Enter this key manually: <code className="break-all">{secret}</code>
          </p>
        </div>
      )}
      {(phase === 'enroll' || phase === 'verify') && (
        <form onSubmit={verify} className="card space-y-4 p-5">
          <div>
            <label className="label" htmlFor="code">6-digit code</label>
            <input
              id="code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="input tracking-widest"
            />
          </div>
          <button className="btn-primary w-full" disabled={busy}>Verify</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
