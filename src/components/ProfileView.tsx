import { useState } from 'react';
import { api, setInMemoryAuthToken } from '../lib/api.ts';
import { AVATAR_PRESETS, type NotificationPrefs, type UserProfile } from '../shared/types.ts';
import type { CurrencyCode } from '../shared/currencies.ts';
import { AvatarBadge } from './ui/Primitives.tsx';
import { CurrencyPicker } from './ui/CurrencyPicker.tsx';

interface ProfileViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onSwitchAccount: (user: UserProfile) => void;
}

const PREF_ITEMS: { key: keyof NotificationPrefs; label: string; description: string }[] = [
  { key: 'memberJoined', label: 'New members', description: 'Notify when someone joins your savings group.' },
  { key: 'newContribution', label: 'Recorded contributions', description: 'Notify when a friend logs a deposit.' },
  { key: 'milestones', label: 'Milestone updates', description: 'Alert at 25%, 50%, 75%, and 100% progress.' },
  { key: 'weeklyReminder', label: 'Weekly savings reminder', description: 'Pace check-ins for active goals.' },
  { key: 'deadlineAlerts', label: 'Approaching deadlines', description: 'Notify when goals are within 14 days of deadline.' },
  { key: 'targetChanges', label: 'Target updates', description: 'Alert when an admin changes targets or deadlines.' },
];

export function ProfileView({ user, onUserUpdated, onSwitchAccount }: ProfileViewProps) {
  const [username, setUsername] = useState(user.username);
  const [avatar, setAvatar] = useState(user.avatar || 'mint');
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(user.defaultCurrency || 'INR');
  const [prefs, setPrefs] = useState<NotificationPrefs>(user.notificationPrefs);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.updateProfile({
        username: username.trim(),
        avatar,
        defaultCurrency,
        notificationPrefs: prefs,
      });
      onUserUpdated(res.user);
      setNotice('Profile, default currency, and notification preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.changePassword({
        currentPassword: currentPassword || undefined,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setBusy(false);
    }
  };

  const switchDemoUser = async (email: string) => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.demoLogin(email);
      setInMemoryAuthToken(res.token);
      onSwitchAccount(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch demo user.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#12102B]">
          Profile &amp; preferences
        </h1>
        <p className="mt-1 text-sm text-[#5D5878]">
          Update your display name, default savings currency, and notification settings.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#E5484D]/25 bg-[#FEECEE] px-4 py-3 text-sm font-medium text-[#B4232C]"
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-[#1BC98E]/30 bg-[#E7FBF4] px-4 py-3 text-sm font-medium text-[#0E7A55]">
          {notice}
        </div>
      ) : null}

      <form onSubmit={saveProfile} className="space-y-6">
        <section className="penny-card bg-white p-6 space-y-5">
          <div className="flex items-center gap-4">
            <AvatarBadge name={username || user.username} avatar={avatar} size="lg" />
            <div>
              <p className="font-display text-xl font-bold text-[#12102B]">{user.username}</p>
              <p className="text-sm text-[#5D5878]">{user.email}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-username"
                className="block text-xs font-semibold text-[#363254]"
              >
                Display name
              </label>
              <input
                id="profile-username"
                type="text"
                required
                minLength={2}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="penny-input mt-1.5 w-full px-3.5 py-2.5 text-sm font-medium"
              />
            </div>

            <CurrencyPicker
              id="profile-currency"
              label="Default savings currency"
              value={defaultCurrency}
              onChange={setDefaultCurrency}
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[#363254] mb-2">
              Avatar colour
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {AVATAR_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`Choose ${p.label}`}
                  onClick={() => setAvatar(p.id)}
                  className={`h-8 w-8 rounded-full border ${p.bg} transition-transform ${
                    avatar === p.id
                      ? 'scale-110 border-[#12102B] ring-2 ring-[#FF7AAE]/50'
                      : 'border-[#12102B]/15 opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <p className="text-xs text-[#5D5878]">
            Changing your default currency affects new goals you create. Existing goals keep their own currency.
          </p>
        </section>

        <section className="penny-card bg-white p-6">
          <h2 className="font-display text-lg font-bold text-[#12102B]">
            Notification preferences
          </h2>
          <div className="mt-4 divide-y divide-[#12102B]/10">
            {PREF_ITEMS.map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-semibold text-[#12102B]">{item.label}</p>
                  <p className="text-xs text-[#5D5878]">{item.description}</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="h-4.5 w-4.5 rounded border border-[#12102B]/25 accent-[#12102B]"
                />
              </label>
            ))}
          </div>

          <div className="mt-5 flex justify-end border-t border-[#12102B]/10 pt-4">
            <button
              type="submit"
              disabled={busy}
              className="penny-btn penny-btn-ink px-5 py-2.5 text-sm"
            >
              {busy ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </section>
      </form>

      {/* Password Update */}
      <section className="penny-card bg-white p-6">
        <h2 className="font-display text-lg font-bold text-[#12102B]">
          {user.hasPassword ? 'Change password' : 'Set an email password'}
        </h2>
        <form onSubmit={handlePasswordChange} className="mt-4 grid gap-3 sm:grid-cols-3 items-end">
          {user.hasPassword ? (
            <div>
              <label htmlFor="cur-pw" className="block text-xs font-semibold text-[#363254]">
                Current password
              </label>
              <input
                id="cur-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="penny-input mt-1.5 w-full px-3 py-2 text-sm"
              />
            </div>
          ) : null}
          <div>
            <label htmlFor="new-pw" className="block text-xs font-semibold text-[#363254]">
              New password
            </label>
            <input
              id="new-pw"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="penny-input mt-1.5 w-full px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="penny-btn penny-btn-cream px-5 py-2 text-sm"
          >
            Update password
          </button>
        </form>
      </section>

      {/* Demo Multi-User Switcher */}
      <section className="penny-card bg-[#FFF8F0] p-6">
        <h2 className="font-display text-base font-bold text-[#12102B]">
          Switch demo account
        </h2>
        <p className="mt-1 text-xs text-[#5D5878]">
          Test owner, admin, and member permissions across seeded rooms.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            { email: 'aarav@penny.demo', label: 'Aarav (Owner)' },
            { email: 'meera@penny.demo', label: 'Meera (Admin)' },
            { email: 'rohan@penny.demo', label: 'Rohan (Member)' },
            { email: 'ananya@penny.demo', label: 'Ananya (Member)' },
            { email: 'kabir@penny.demo', label: 'Kabir (Member)' },
          ].map((d) => (
            <button
              key={d.email}
              type="button"
              disabled={busy || user.email === d.email}
              onClick={() => switchDemoUser(d.email)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                user.email === d.email
                  ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                  : 'border-[#12102B]/15 bg-white text-[#363254] hover:border-[#12102B]/35'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
