import { useState } from 'react';
import { ArrowLeft, Mail, Shield, Trash2, UserMinus } from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  CONTRIBUTION_FREQUENCIES,
  GOAL_CATEGORIES,
  type ContributionFrequency,
  type ContributionType,
  type CoverAttribution,
  type GoalCategory,
  type GoalStatus,
  type GroupDetail,
  type UserProfile,
} from '../shared/types.ts';
import {
  formatMoney,
  getCurrencyConfig,
  roundToCurrencyUnit,
  type CurrencyCode,
} from '../shared/currencies.ts';
import { AvatarBadge } from './ui/Primitives.tsx';
import { CurrencyPicker } from './ui/CurrencyPicker.tsx';
import { GoalPhotoPicker } from './ui/GoalPhotoPicker.tsx';

interface GroupSettingsViewProps {
  group: GroupDetail;
  currentUser: UserProfile;
  onBack: () => void;
  onGroupUpdated: (group: GroupDetail) => void;
  onGroupLeftOrDeleted: () => void;
}

export function GroupSettingsView({
  group,
  currentUser,
  onBack,
  onGroupUpdated,
  onGroupLeftOrDeleted,
}: GroupSettingsViewProps) {
  const isOwner = group.myRole === 'owner';
  const isPrivileged = group.myRole === 'owner' || group.myRole === 'admin';
  const isPersonal = Boolean(group.goal.isPersonal);

  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description);
  const [currency, setCurrency] = useState<CurrencyCode>(group.goal.currency);
  const [targetAmount, setTargetAmount] = useState(String(group.goal.targetAmount));
  const [deadline, setDeadline] = useState(group.goal.deadline);
  const [category, setCategory] = useState<GoalCategory>(group.goal.category);
  const [contributionType, setContributionType] = useState<ContributionType>(
    group.goal.contributionType,
  );
  const [frequency, setFrequency] = useState<ContributionFrequency>(group.goal.frequency);
  const [status, setStatus] = useState<GoalStatus>(group.goal.status);
  const [coverImage, setCoverImage] = useState(group.coverImage);
  const [coverAttribution, setCoverAttribution] = useState<CoverAttribution | null>(
    group.coverAttribution ?? null,
  );

  const cfg = getCurrencyConfig(currency);
  const fmt = (val: number) => formatMoney(val, currency);

  const [inviteEmail, setInviteEmail] = useState('');
  const [targetDrafts, setTargetDrafts] = useState<Record<number, string>>(() =>
    Object.fromEntries(group.members.map((m) => [m.id, String(m.effectiveTarget)])),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const saveGoalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const numTarget = roundToCurrencyUnit(Number(targetAmount), currency);
    if (!Number.isFinite(numTarget) || numTarget < cfg.minTarget) {
      setError(`Target amount must be at least ${fmt(cfg.minTarget)}.`);
      return;
    }

    setBusy(true);
    try {
      const res = await api.updateGroup(group.id, {
        name: name.trim(),
        description: description.trim(),
        targetAmount: numTarget,
        currency: group.goal.currencyLocked ? undefined : currency,
        deadline,
        category,
        contributionType,
        frequency,
        status,
        coverImage,
        coverAttribution: coverAttribution ?? undefined,
      });
      setNotice('Goal settings saved.');
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save goal settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleInviteEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!inviteEmail.trim()) return;
    setBusy(true);
    try {
      const res = await api.inviteByEmail(group.id, inviteEmail.trim());
      setInviteEmail('');
      setNotice(
        `Invitation recorded for ${inviteEmail.trim()}. Share code ${group.invitationCode} so they can join.`,
      );
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send invitation.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMemberTarget = async (memberId: number) => {
    setError(null);
    setNotice(null);
    const raw = Number(targetDrafts[memberId] ?? 0);
    if (!Number.isFinite(raw) || raw < 0) {
      setError('Target must be a non-negative amount.');
      return;
    }
    try {
      const res = await api.updateMemberById(group.id, memberId, {
        individualTarget: roundToCurrencyUnit(raw, currency),
      });
      setNotice('Member share updated.');
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member target.');
    }
  };

  const handleToggleAdmin = async (memberId: number, currentRole: string) => {
    setError(null);
    setNotice(null);
    const nextRole = currentRole === 'admin' ? 'member' : 'admin';
    try {
      const res = await api.updateMemberById(group.id, memberId, { role: nextRole });
      setNotice(`Member role updated to ${nextRole}.`);
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    }
  };

  const handleRemoveMember = async (memberId: number) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.removeMemberById(group.id, memberId);
      if (res.leftGroup) {
        onGroupLeftOrDeleted();
        return;
      }
      if (res.group) {
        setNotice('Member removed from group.');
        onGroupUpdated(res.group);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update membership.');
    }
  };

  const handleDeleteGroup = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.deleteGroup(group.id);
      onGroupLeftOrDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete group.');
      setBusy(false);
    }
  };

  const myMember = group.members.find((m) => m.userId === currentUser.id);
  const customDraftTotal = roundToCurrencyUnit(
    group.members.reduce(
      (sum, m) => sum + Math.max(0, Number(targetDrafts[m.id] ?? m.effectiveTarget) || 0),
      0,
    ),
    currency,
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <button
        type="button"
        onClick={onBack}
        className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to {group.name}</span>
      </button>

      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#12102B]">
          {isPersonal ? 'Personal goal settings' : 'Group settings'}
        </h1>
        <p className="mt-1 text-sm text-[#5D5878]">
          {isPersonal ? (
            'Private savings goal · Visible only to you'
          ) : (
            <>
              Invite code:{' '}
              <span className="rounded-md bg-[#F4ECE1] px-2 py-0.5 font-money text-xs font-bold text-[#12102B]">
                {group.invitationCode}
              </span>{' '}
              · Role: <span className="capitalize font-semibold text-[#12102B]">{group.myRole}</span>
            </>
          )}
        </p>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-[#E5484D]/25 bg-[#FEECEE] px-4 py-3 text-sm font-medium text-[#B4232C]">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-[#1BC98E]/30 bg-[#E7FBF4] px-4 py-3 text-sm font-medium text-[#0E7A55]">
          {notice}
        </div>
      ) : null}

      {isPrivileged ? (
        <section className="penny-card bg-white p-6">
          <h2 className="font-display text-lg font-bold text-[#12102B]">Goal configuration</h2>
          <form onSubmit={saveGoalSettings} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-name" className="block text-xs font-semibold text-[#363254]">
                  Goal name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm font-medium"
                />
              </div>

              <CurrencyPicker
                id="settings-currency"
                label="Goal currency"
                value={currency}
                onChange={setCurrency}
                disabled={group.goal.currencyLocked}
                lockedReason="Locked after first contribution"
              />
            </div>

            <div>
              <label htmlFor="settings-desc" className="block text-xs font-semibold text-[#363254]">
                Description
              </label>
              <textarea
                id="settings-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div className={`grid gap-4 sm:grid-cols-2 ${isPersonal ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}>
              <div>
                <label htmlFor="settings-target" className="block text-xs font-semibold text-[#363254]">
                  Target ({cfg.symbol})
                </label>
                <input
                  id="settings-target"
                  type="number"
                  min={cfg.minTarget}
                  step={cfg.smallestUnit}
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  className="penny-input mt-1.5 w-full px-3.5 py-2 font-money text-sm font-semibold"
                />
              </div>
              <div>
                <label htmlFor="settings-deadline" className="block text-xs font-semibold text-[#363254]">
                  Deadline
                </label>
                <input
                  id="settings-deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="penny-input mt-1.5 w-full px-3.5 py-2 font-money text-sm"
                />
              </div>
              {!isPersonal ? (
                <div>
                  <label htmlFor="settings-split" className="block text-xs font-semibold text-[#363254]">
                    Split mode
                  </label>
                  <select
                    id="settings-split"
                    value={contributionType}
                    onChange={(e) => setContributionType(e.target.value as ContributionType)}
                    className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm"
                  >
                    <option value="Equal">Equal</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>
              ) : null}
              <div>
                <label htmlFor="settings-freq" className="block text-xs font-semibold text-[#363254]">
                  Frequency
                </label>
                <select
                  id="settings-freq"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as ContributionFrequency)}
                  className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm"
                >
                  {CONTRIBUTION_FREQUENCIES.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-category" className="block text-xs font-semibold text-[#363254]">
                  Category
                </label>
                <select
                  id="settings-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GoalCategory)}
                  className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm"
                >
                  {GOAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="settings-status" className="block text-xs font-semibold text-[#363254]">
                  Status
                </label>
                <select
                  id="settings-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as GoalStatus)}
                  className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm"
                >
                  <option value="Active">Active</option>
                  <option value="Completed">Completed</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="border-t border-[#12102B]/10 pt-4">
              <span className="block text-xs font-semibold text-[#363254] mb-2">Goal picture</span>
              <GoalPhotoPicker
                goalName={name}
                category={category}
                value={coverImage}
                attribution={coverAttribution}
                onChange={(url, attr) => {
                  setCoverImage(url);
                  setCoverAttribution(attr);
                }}
              />
            </div>

            <div className="flex justify-end border-t border-[#12102B]/10 pt-4">
              <button type="submit" disabled={busy} className="penny-btn penny-btn-ink px-5 py-2.5 text-sm">
                {busy ? 'Saving...' : 'Save settings'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {!isPersonal ? (
        <section className="penny-card bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-bold text-[#12102B]">
              Members &amp; shares
            </h2>
            {group.goal.contributionType === 'Custom' ? (
              <span className="rounded-lg bg-[#FFF8F0] px-2.5 py-1 font-money text-xs font-semibold text-[#12102B]">
                Sum: {fmt(customDraftTotal)} / {fmt(group.goal.targetAmount)}
              </span>
            ) : null}
          </div>

          <div className="divide-y divide-[#12102B]/10">
            {group.members.map((m) => {
              const canEditTarget = m.userId === currentUser.id || isPrivileged;
              return (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarBadge name={m.username} avatar={m.avatar} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#12102B] truncate">
                        {m.username} {m.userId === currentUser.id ? '(You)' : ''}
                        {m.isGuest ? ' · Guest' : ''}
                      </p>
                      <p className="text-xs text-[#5D5878] truncate">
                        {m.email || 'Added by name'} · <span className="capitalize">{m.role}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {group.goal.contributionType === 'Custom' && canEditTarget ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step={cfg.smallestUnit}
                          aria-label={`Target for ${m.username}`}
                          value={targetDrafts[m.id] ?? String(m.effectiveTarget)}
                          onChange={(e) =>
                            setTargetDrafts((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="penny-input w-28 px-2.5 py-1.5 font-money text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveMemberTarget(m.id)}
                          className="penny-btn penny-btn-cream px-3 py-1.5 text-xs"
                        >
                          Set
                        </button>
                      </div>
                    ) : (
                      <span className="font-money text-xs text-[#5D5878] mr-2">
                        Target: {fmt(m.effectiveTarget)}
                      </span>
                    )}

                    {isOwner && !m.isGuest && m.role !== 'owner' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleAdmin(m.id, m.role)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#12102B]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#12102B] hover:bg-[#FFF8F0]"
                      >
                        <Shield className="h-3.5 w-3.5" />
                        <span>{m.role === 'admin' ? 'Remove admin' : 'Make admin'}</span>
                      </button>
                    ) : null}

                    {isPrivileged && m.role !== 'owner' && m.userId !== currentUser.id ? (
                      <button
                        type="button"
                        aria-label={`Remove ${m.username}`}
                        onClick={() => handleRemoveMember(m.id)}
                        className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FEECEE] hover:text-[#B4232C]"
                      >
                        <UserMinus className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {isPrivileged ? (
            <div className="mt-6 border-t border-[#12102B]/10 pt-5">
              <form onSubmit={handleInviteEmail} className="flex flex-wrap gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D5878]" />
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="Invite friend by email address"
                    className="penny-input w-full py-2 pl-10 pr-3 text-sm"
                  />
                </div>
                <button type="submit" disabled={busy} className="penny-btn penny-btn-ink px-5 py-2 text-sm whitespace-nowrap">
                  Send invite
                </button>
              </form>

              {group.invitations.length > 0 ? (
                <ul className="mt-3 space-y-1 text-xs text-[#5D5878]">
                  {group.invitations.map((inv) => (
                    <li key={inv.id}>
                      {inv.invitedEmail} · <span className="capitalize">{inv.status}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="penny-card bg-white p-6">
        <h2 className="font-display text-base font-bold text-[#12102B]">Activity log</h2>
        <ul className="mt-4 divide-y divide-[#12102B]/8">
          {group.activityLogs.map((log) => (
            <li key={log.id} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm">
              <span className="text-[#363254]">{log.action}</span>
              <span className="font-money text-xs text-[#5D5878]">
                {log.createdAt.slice(0, 16).replace('T', ' ')}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-[#E5484D]/25 bg-[#FEECEE]/55 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#B4232C]">
            {isOwner
              ? isPersonal
                ? 'Delete personal goal'
                : 'Delete savings group'
              : 'Leave savings group'}
          </h2>
          <p className="mt-0.5 text-xs text-[#B4232C]/80">
            {isOwner
              ? 'This permanently removes the goal and its recorded history.'
              : 'Past contributions stay in the ledger and remaining shares update.'}
          </p>
        </div>

        {isOwner ? (
          confirmDelete ? (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} className="penny-btn penny-btn-cream px-3.5 py-2 text-xs">
                Cancel
              </button>
              <button type="button" disabled={busy} onClick={handleDeleteGroup} className="penny-btn bg-[#E5484D] text-white inline-flex items-center gap-1 px-4 py-2 text-xs">
                <Trash2 className="h-3.5 w-3.5" />
                <span>Confirm delete</span>
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="penny-btn penny-btn-coral px-4 py-2 text-sm">
              {isPersonal ? 'Delete goal' : 'Delete group'}
            </button>
          )
        ) : confirmLeave ? (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setConfirmLeave(false)} className="penny-btn penny-btn-cream px-3.5 py-2 text-xs">
              Cancel
            </button>
            <button type="button" onClick={() => myMember && handleRemoveMember(myMember.id)} className="penny-btn bg-[#E5484D] text-white px-4 py-2 text-xs">
              Confirm leave
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmLeave(true)} className="penny-btn penny-btn-coral px-4 py-2 text-sm">
            Leave group
          </button>
        )}
      </section>
    </div>
  );
}
