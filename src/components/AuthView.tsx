import { useState } from 'react';
import { ArrowLeft, KeyRound, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import { api, setInMemoryAuthToken } from '../lib/api.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import { AVATAR_PRESETS, type UserProfile } from '../shared/types.ts';
import type { CurrencyCode } from '../shared/currencies.ts';
import { PennyWordmark } from './ui/Primitives.tsx';
import { CurrencyPicker } from './ui/CurrencyPicker.tsx';

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

interface AuthViewProps {
  initialMode?: 'login' | 'signup';
  pendingInviteCode?: string | null;
  onAuthenticated: (user: UserProfile, joinedInvite?: string | null) => void;
  onBack: () => void;
}

export function AuthView({
  initialMode = 'login',
  pendingInviteCode,
  onAuthenticated,
  onBack,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [avatar, setAvatar] = useState('mint');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>('INR');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        const res = await api.login({ email, password });
        setInMemoryAuthToken(res.token);
        onAuthenticated(res.user, pendingInviteCode);
      } else if (mode === 'signup') {
        const res = await api.signup({
          username,
          email,
          password,
          avatar,
          defaultCurrency,
        });
        setInMemoryAuthToken(res.token);
        onAuthenticated(res.user, pendingInviteCode);
      } else if (mode === 'forgot') {
        const res = await api.forgotPassword(email);
        setNotice(res.message);
        if (res.previewResetCode) {
          setResetToken(res.previewResetCode);
          setMode('reset');
        }
      } else if (mode === 'reset') {
        const res = await api.resetPassword({ token: resetToken, newPassword });
        setNotice(res.message);
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      setInMemoryAuthToken(idToken);
      const res = await api.googleSync(idToken);
      onAuthenticated(res.user, pendingInviteCode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      setError(msg.includes('popup-closed') ? 'Sign-in popup was closed before finishing.' : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8F0] bg-grain lg:grid lg:grid-cols-12">
      {/* Left Ink Navy Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#12102B] p-10 text-[#FFF8F0] relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#FF7AAE]/12 blur-3xl" />

        <div className="relative z-10">
          <button type="button" onClick={onBack} className="text-left">
            <PennyWordmark dark />
          </button>
        </div>

        <div className="relative z-10 my-10 space-y-6">
          <h2 className="font-display text-3xl font-bold leading-tight tracking-tight">
            Shared goals stay calm when everyone sees the same math.
          </h2>
          <p className="text-sm leading-relaxed text-[#FFF8F0]/70 max-w-sm">
            Save in your preferred currency, add friends by name even before they sign up, and track
            every milestone from first deposit to funded.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-[#FFF8F0]/85">
            {[
              'Nine currencies with exact rounding',
              'Separate totals per currency — never mixed',
              'Guest friends & account linking anytime',
            ].map((line) => (
              <li key={line} className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#FF7AAE]" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-[#FFF8F0]/45">
          Penny · Collaborative &amp; personal savings
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-col justify-center px-6 py-10 lg:col-span-7 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5D5878] hover:text-[#12102B]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </button>
            <div className="lg:hidden">
              <PennyWordmark />
            </div>
          </div>

          <div className="penny-card p-6 sm:p-8 bg-white">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#12102B]">
              {mode === 'login' && 'Sign in to Penny'}
              {mode === 'signup' && 'Create your account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Set a new password'}
            </h1>
            <p className="mt-1.5 text-sm text-[#5D5878]">
              {pendingInviteCode
                ? `Sign in to accept invitation code ${pendingInviteCode}.`
                : mode === 'login'
                  ? 'Access your shared rooms and personal savings goals.'
                  : mode === 'signup'
                    ? 'Pick your primary currency and start saving together.'
                    : mode === 'forgot'
                      ? 'Enter your email address to generate a one-time reset code.'
                      : 'Enter the reset code and choose a new password.'}
            </p>

            {error ? (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-[#E5484D]/25 bg-[#FEECEE] px-4 py-3 text-sm font-medium text-[#B4232C]"
              >
                {error}
              </div>
            ) : null}

            {notice ? (
              <div className="mt-5 rounded-xl border border-[#1BC98E]/30 bg-[#E7FBF4] px-4 py-3 text-sm font-medium text-[#0E7A55]">
                {notice}
                {mode === 'reset' && resetToken ? (
                  <p className="mt-1 font-money text-xs font-semibold">
                    Preview reset code: {resetToken}
                  </p>
                ) : null}
              </div>
            ) : null}

            {(mode === 'login' || mode === 'signup') && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={busy}
                  className="penny-btn penny-btn-cream mt-6 flex w-full items-center justify-center gap-2.5 px-4 py-2.5 text-sm"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#12102B]/12" />
                  <span className="text-xs text-[#5D5878]">or with email</span>
                  <div className="h-px flex-1 bg-[#12102B]/12" />
                </div>
              </>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div>
                    <label htmlFor="auth-username" className="block text-xs font-semibold text-[#363254]">
                      Full name or username
                    </label>
                    <div className="relative mt-1.5">
                      <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D5878]" />
                      <input
                        id="auth-username"
                        type="text"
                        required
                        minLength={2}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Priya Patel"
                        className="penny-input w-full py-2.5 pl-10 pr-3 text-sm"
                      />
                    </div>
                  </div>

                  <CurrencyPicker
                    id="auth-currency"
                    label="Which currency do you save in?"
                    value={defaultCurrency}
                    onChange={setDefaultCurrency}
                  />

                  <div>
                    <span className="block text-xs font-semibold text-[#363254] mb-2">
                      Avatar colour
                    </span>
                    <div className="flex items-center gap-2">
                      {AVATAR_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setAvatar(p.id)}
                          aria-label={`Choose ${p.label} avatar`}
                          className={`h-8 w-8 rounded-full border ${p.bg} transition-transform ${
                            avatar === p.id
                              ? 'scale-110 border-[#12102B] ring-2 ring-[#FF7AAE]/50'
                              : 'border-[#12102B]/15 opacity-75 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              {mode !== 'reset' && (
                <div>
                  <label htmlFor="auth-email" className="block text-xs font-semibold text-[#363254]">
                    Email address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D5878]" />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="penny-input w-full py-2.5 pl-10 pr-3 text-sm"
                    />
                  </div>
                </div>
              )}

              {(mode === 'login' || mode === 'signup') && (
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="block text-xs font-semibold text-[#363254]">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setNotice(null);
                          setMode('forgot');
                        }}
                        className="text-xs font-medium text-[#D94682] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1.5">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D5878]" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={mode === 'signup' ? 6 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                      className="penny-input w-full py-2.5 pl-10 pr-3 text-sm"
                    />
                  </div>
                </div>
              )}

              {mode === 'reset' && (
                <>
                  <div>
                    <label htmlFor="reset-code" className="block text-xs font-semibold text-[#363254]">
                      One-time reset code
                    </label>
                    <input
                      id="reset-code"
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="penny-input mt-1.5 w-full px-3.5 py-2.5 font-money text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-password" className="block text-xs font-semibold text-[#363254]">
                      New password
                    </label>
                    <input
                      id="reset-password"
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="penny-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="penny-btn penny-btn-ink w-full px-4 py-3 text-sm"
              >
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign in'
                    : mode === 'signup'
                      ? 'Create account'
                      : mode === 'forgot'
                        ? 'Send reset code'
                        : 'Update password'}
              </button>
            </form>

            <p className="mt-5 text-center text-sm text-[#5D5878]">
              {mode === 'login' ? (
                <>
                  New to Penny?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setMode('signup');
                    }}
                    className="font-semibold text-[#12102B] hover:text-[#D94682]"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setMode('login');
                    }}
                    className="font-semibold text-[#12102B] hover:text-[#D94682]"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
