import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Flame,
  Link2,
  Lock,
  MessageCircle,
  Plus,
  Send,
  Settings,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  type ContributionView,
  type GroupDetail,
  type GroupMemberView,
  type UserProfile,
} from '../shared/types.ts';
import {
  formatCurrencyAmountCompact,
  formatMoney,
  getCurrencyConfig,
  roundToCurrencyUnit,
} from '../shared/currencies.ts';
import { calculateSmartGoal, formatDateUTC } from '../utils/calculator.ts';
import { calculateSavingStreak } from '../utils/streaks.ts';
import { AvatarBadge, CoverImage, EmptyState, ProgressRing } from './ui/Primitives.tsx';
import { AddFriendForm } from './ui/AddFriendForm.tsx';
import { CompletionShareCard } from './ui/CompletionShareCard.tsx';
import { AnimatedMoney } from './skiper/skiper37.tsx';
import { MilestoneTimeline } from './skiper/skiper19.tsx';
import { playContributionCoinSound } from '../lib/coinAudio.ts';
import {
  celebrateContributionSaved,
  CoinDropOverlay,
  useMilestoneWatcher,
} from './piggy/Celebrations.tsx';

interface GroupRoomViewProps {
  group: GroupDetail;
  currentUser: UserProfile;
  onGroupUpdated: (group: GroupDetail) => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

export function GroupRoomView({
  group,
  currentUser,
  onGroupUpdated,
  onBack,
  onOpenSettings,
}: GroupRoomViewProps) {
  const currency = group.goal.currency;
  const cfg = getCurrencyConfig(currency);
  const fmt = (val: number) => formatMoney(val, currency);

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [recordedDate, setRecordedDate] = useState(() => formatDateUTC(new Date()));
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);

  const [coinTrigger, setCoinTrigger] = useState(0);
  const [lastDropLabel, setLastDropLabel] = useState<string | undefined>(undefined);
  const [milestoneBanner, setMilestoneBanner] = useState<number | null>(null);

  const [editingEntry, setEditingEntry] = useState<ContributionView | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // Guest friend management states
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [editingGuest, setEditingGuest] = useState<GroupMemberView | null>(null);
  const [linkingGuest, setLinkingGuest] = useState<GroupMemberView | null>(null);
  const [linkTargetMemberId, setLinkTargetMemberId] = useState<string>('');
  const [nudgingMember, setNudgingMember] = useState<GroupMemberView | null>(null);
  const [nudgeSending, setNudgeSending] = useState(false);
  const [nudgeCopied, setNudgeCopied] = useState(false);

  const isPrivileged = group.myRole === 'owner' || group.myRole === 'admin';
  const isPersonal = Boolean(group.goal.isPersonal);
  const myMember = group.members.find((m) => m.userId === currentUser.id);
  const registeredMembers = group.members.filter((m) => !m.isGuest && m.userId !== null);

  const calc = useMemo(
    () =>
      calculateSmartGoal({
        currency,
        targetAmount: group.goal.targetAmount,
        deadline: group.goal.deadline,
        createdAt: group.createdAt.slice(0, 10),
        contributionType: group.goal.contributionType,
        expectedMembers: group.goal.expectedMembers,
        members: group.members.map((m) => ({
          userId: m.id,
          username: m.username,
          individualTarget: m.individualTarget,
          contributed: m.contributed,
        })),
      }),
    [group, currency],
  );

  const leaderboard = useMemo(
    () => [...group.members].sort((a, b) => b.contributed - a.contributed || b.percentComplete - a.percentComplete),
    [group.members],
  );

  // Cumulative savings trend chart data
  const trendData = useMemo(() => {
    const valid = group.contributions
      .filter((c) => c.status !== 'cancelled')
      .slice()
      .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate) || a.id - b.id);

    if (valid.length === 0) return [];
    const byDate = new Map<string, number>();
    for (const c of valid) {
      byDate.set(c.recordedDate, (byDate.get(c.recordedDate) ?? 0) + c.amount);
    }
    let running = 0;
    return Array.from(byDate.entries()).map(([date, added]) => {
      running = roundToCurrencyUnit(running + added, currency);
      return { date: date.slice(5), saved: running, target: group.goal.targetAmount };
    });
  }, [group.contributions, group.goal.targetAmount, currency]);

  useMilestoneWatcher(group.id, calc.percentComplete, (level) => {
    setMilestoneBanner(level);
    window.setTimeout(() => setMilestoneBanner((curr) => (curr === level ? null : curr)), 5000);
  });

  const myCalc = calc.members.find((m) => m.userId === (myMember?.id ?? -1));
  const shareUrl = `${window.location.origin}/?invite=${group.invitationCode}`;

  const roomStreak = useMemo(
    () => calculateSavingStreak(group.contributions),
    [group.contributions],
  );

  const whatsappInviteUrl = useMemo(() => {
    const shareLines =
      group.goal.contributionType === 'Custom'
        ? group.members.map((m) => `• ${m.username}: ${fmt(m.effectiveTarget)}`)
        : [`• Each person's share: ${fmt(calc.equalMemberTarget)}`];
    const text = [
      `Join our "${group.name}" savings goal on Penny!`,
      `Target: ${fmt(group.goal.targetAmount)} (${currency})`,
      ...shareLines,
      `Invite code: ${group.invitationCode}`,
      `Join link: ${shareUrl}`,
    ].join('\n');
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [group.name, group.goal.targetAmount, group.goal.contributionType, group.members, group.invitationCode, currency, calc.equalMemberTarget, shareUrl]);

  const buildNudgeMessage = (member: GroupMemberView) => {
    const memberWeekly = calc.members.find((mc) => mc.userId === member.id)?.weeklyRequired ?? 0;
    const weeklyPart = memberWeekly > 0 ? ` (~${fmt(memberWeekly)}/week keeps us on pace)` : '';
    return `Hey ${member.username}! Friendly reminder about our "${group.name}" goal on Penny — you're at ${fmt(member.contributed)} of ${fmt(member.effectiveTarget)}${weeklyPart}. No rush, just keeping the momentum going!`;
  };

  const copyText = async (value: string, key: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setNotice(`Share manually: ${value}`);
    }
  };

  const handleRecordContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const num = roundToCurrencyUnit(Number(amount), currency);
    if (!Number.isFinite(num) || num < cfg.minContribution) {
      setError(`Enter a valid amount (at least ${fmt(cfg.minContribution)}).`);
      return;
    }

    setSubmitting(true);
    try {
      const targetMemberId = selectedMemberId ? Number(selectedMemberId) : undefined;
      const res = await api.addContribution(group.id, {
        amount: num,
        description: description.trim() || 'Recorded contribution',
        recordedDate,
        memberId: targetMemberId,
      });

      const newCalc = calculateSmartGoal({
        currency: res.group.goal.currency,
        targetAmount: res.group.goal.targetAmount,
        deadline: res.group.goal.deadline,
        createdAt: res.group.createdAt.slice(0, 10),
        contributionType: res.group.goal.contributionType,
        expectedMembers: res.group.goal.expectedMembers,
        members: res.group.members.map((m) => ({
          userId: m.id,
          username: m.username,
          individualTarget: m.individualTarget,
          contributed: m.contributed,
        })),
      });

      setLastDropLabel(fmt(num));
      setCoinTrigger((k) => k + 1);
      void playContributionCoinSound();
      celebrateContributionSaved(res.group.id, newCalc.percentComplete, (level) => {
        setMilestoneBanner(level);
        window.setTimeout(() => setMilestoneBanner((curr) => (curr === level ? null : curr)), 5000);
      });

      setAmount('');
      setDescription('');
      setNotice(`Recorded ${fmt(num)} successfully.`);
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record contribution.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setError(null);
    const num = roundToCurrencyUnit(Number(editAmount), currency);
    if (!Number.isFinite(num) || num < cfg.minContribution) {
      setError(`Enter a valid amount (at least ${fmt(cfg.minContribution)}).`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.updateContribution(editingEntry.id, {
        amount: num,
        description: editDesc.trim(),
      });
      setEditingEntry(null);
      setNotice('Contribution updated.');
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to edit entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (entry: ContributionView, status: 'verified' | 'cancelled') => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.updateContribution(entry.id, { status });
      setNotice(`Entry marked as ${status}.`);
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update entry status.');
    }
  };

  const handleLinkGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingGuest || !linkTargetMemberId) return;
    setError(null);
    setSubmitting(true);
    try {
      const targetMember = registeredMembers.find((m) => String(m.id) === linkTargetMemberId);
      if (!targetMember || targetMember.userId === null) {
        setError('Please pick a registered member account to link.');
        return;
      }
      const res = await api.linkGuestToMember(group.id, linkingGuest.id, targetMember.id);
      setNotice(`Linked ${linkingGuest.username} to ${targetMember.username} without losing contributions.`);
      setLinkingGuest(null);
      setLinkTargetMemberId('');
      onGroupUpdated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to link guest member.');
    } finally {
      setSubmitting(false);
    }
  };

  const scheduleLabel =
    calc.scheduleStatus === 'completed'
      ? 'Goal reached'
      : calc.scheduleStatus === 'expired'
        ? 'Deadline passed'
        : calc.scheduleStatus === 'ahead'
          ? `${Math.abs(Math.round(calc.scheduleDeltaPercent))}% ahead`
          : calc.scheduleStatus === 'behind'
            ? `${Math.abs(Math.round(calc.scheduleDeltaPercent))}% behind`
            : 'On pace';

  return (
    <div className="space-y-6">
      <CoinDropOverlay triggerKey={coinTrigger} amountLabel={lastDropLabel} />

      {/* Top Navigation Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isPersonal ? 'Personal goals' : 'Dashboard'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap"
        >
          <Settings className="h-4 w-4" />
          <span>{isPersonal ? 'Settings' : isPrivileged ? 'Manage goal' : 'Group info'}</span>
        </button>
      </div>

      {/* Milestone Banner */}
      <AnimatePresence>
        {milestoneBanner !== null ? (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-between gap-3 rounded-xl border border-[#1BC98E]/35 bg-[#E7FBF4] px-4 py-3 text-[#0E7A55]"
          >
            <p className="text-sm font-semibold">
              {milestoneBanner === 100
                ? '100% funded — goal reached.'
                : `Milestone reached: ${milestoneBanner}% saved.`}
            </p>
            <button
              type="button"
              onClick={() => setMilestoneBanner(null)}
              aria-label="Dismiss milestone banner"
              className="rounded p-1 hover:bg-[#1BC98E]/20"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Cover Banner */}
      <CoverImage
        src={group.coverImage}
        alt={group.name}
        attribution={group.coverAttribution}
        className="h-52 w-full rounded-2xl border border-[#12102B]/12 sm:h-60"
      >
        <div className="absolute inset-0 bg-gradient-to-t from-[#12102B]/90 via-[#12102B]/35 to-transparent p-6 flex flex-col justify-end text-[#FFF8F0]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 font-money text-[11px] font-semibold backdrop-blur-xs">
              {group.goal.currencyLocked ? <Lock className="h-3 w-3" /> : null}
              {currency}
            </span>
            <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-medium backdrop-blur-xs">
              {isPersonal ? 'Personal' : `${group.goal.contributionType} split`} · {group.goal.category}
            </span>
            <span className="rounded-md bg-[#FF7AAE] px-2 py-0.5 text-[11px] font-semibold text-[#12102B]">
              {group.goal.status}
            </span>
            {roomStreak.currentWeeks > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#FFC83D]/25 px-2 py-0.5 font-money text-[11px] font-bold text-[#FDE08D] backdrop-blur-xs">
                <Flame className="h-3 w-3" />
                {roomStreak.currentWeeks}w streak
              </span>
            ) : null}
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {group.name}
          </h1>
          {group.description ? (
            <p className="mt-1 max-w-2xl text-xs sm:text-sm text-[#FFF8F0]/80 line-clamp-2">
              {group.description}
            </p>
          ) : null}
        </div>
      </CoverImage>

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

      {calc.percentComplete >= 100 ? (
        <CompletionShareCard
          goalName={group.name}
          totalCollected={calc.totalCollected}
          targetAmount={calc.targetAmount}
          currency={currency}
          memberCount={group.members.length}
          isPersonal={isPersonal}
          completedDate={group.contributions[0]?.recordedDate ?? formatDateUTC(new Date())}
        />
      ) : null}

      {/* Summary Row */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="min-w-0 penny-card bg-white p-6 lg:col-span-7 flex flex-col sm:flex-row items-center gap-6">
          <ProgressRing
            percent={calc.percentComplete}
            size={132}
            strokeWidth={10}
            color="#FF7AAE"
            trackColor="rgba(18,16,43,0.08)"
            sublabel="funded"
          />
          <div className="flex-1 w-full min-w-0 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5D5878]">
                  Collected ({currency})
                </p>
                <p className="mt-0.5 text-3xl font-bold text-[#12102B]">
                  <AnimatedMoney value={calc.totalCollected} currency={currency} />
                </p>
              </div>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  calc.scheduleStatus === 'expired'
                    ? 'bg-[#FEECEE] text-[#B4232C]'
                    : calc.scheduleStatus === 'behind'
                      ? 'bg-[#FEF6DF] text-[#9A6700]'
                      : 'bg-[#E7FBF4] text-[#0E7A55]'
                }`}
              >
                {scheduleLabel}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4ECE1]">
              <motion.div
                className="h-full rounded-full bg-[#12102B]"
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, calc.percentComplete)}%` }}
                transition={{ duration: 0.55 }}
              />
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-[#12102B]/10 pt-3.5 text-xs">
              <div>
                <p className="text-[#5D5878]">Target</p>
                <p className="mt-0.5 font-money text-sm font-bold text-[#12102B]">
                  {fmt(calc.targetAmount)}
                </p>
              </div>
              <div>
                <p className="text-[#5D5878]">Remaining</p>
                <p className="mt-0.5 font-money text-sm font-bold text-[#12102B]">
                  {fmt(calc.remainingAmount)}
                </p>
              </div>
              <div>
                <p className="text-[#5D5878]">Deadline</p>
                <p className={`mt-0.5 font-money text-sm font-bold ${calc.isExpired ? 'text-[#B4232C]' : 'text-[#12102B]'}`}>
                  {calc.isCompleted ? 'Done' : calc.isExpired ? 'Expired' : `${calc.daysRemaining}d left`}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-[#12102B] p-6 text-[#FFF8F0] lg:col-span-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#FFF8F0]/60">Pace to finish by {group.goal.deadline}</p>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#FFF8F0]/8 p-3">
                <p className="text-base sm:text-lg font-bold text-[#1BC98E]">
                  <AnimatedMoney
                    value={myCalc ? myCalc.dailyRequired : calc.groupDailyRequired}
                    currency={currency}
                  />
                </p>
                <p className="mt-0.5 text-[11px] text-[#FFF8F0]/60">per day</p>
              </div>
              <div className="rounded-xl bg-[#FFF8F0]/8 p-3">
                <p className="text-base sm:text-lg font-bold text-[#F5B921]">
                  <AnimatedMoney
                    value={myCalc ? myCalc.weeklyRequired : calc.groupWeeklyRequired}
                    currency={currency}
                  />
                </p>
                <p className="mt-0.5 text-[11px] text-[#FFF8F0]/60">per week</p>
              </div>
              <div className="rounded-xl bg-[#FFF8F0]/8 p-3">
                <p className="text-base sm:text-lg font-bold text-[#FF7AAE]">
                  <AnimatedMoney
                    value={myCalc ? myCalc.monthlyRequired : calc.groupMonthlyRequired}
                    currency={currency}
                  />
                </p>
                <p className="mt-0.5 text-[11px] text-[#FFF8F0]/60">per month</p>
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-[#FFF8F0]/12 pt-3.5 text-xs text-[#FFF8F0]/70 space-y-1">
            <div className="flex justify-between gap-2">
              <span>{isPersonal ? 'Remaining' : 'Your share remaining'}</span>
              <span className="font-money font-semibold text-[#FFF8F0]">
                {fmt(myCalc ? myCalc.remaining : 0)} / {fmt(myCalc ? myCalc.effectiveTarget : calc.equalMemberTarget)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Projected finish</span>
              <span className="font-money text-[#1BC98E]">{calc.estimatedCompletionDate ?? 'Needs deposits'}</span>
            </div>
            {!isPersonal && calc.customTargetMismatch !== 0 ? (
              <p className="pt-1 text-[#F5B921]">
                Custom shares differ from target by {fmt(Math.abs(calc.customTargetMismatch))}.
              </p>
            ) : null}
          </div>
        </section>
      </div>

      {/* Main Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {/* Savings Trend Chart */}
          {trendData.length > 0 ? (
            <section className="penny-card bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-[#12102B]">Savings trend</h2>
                  <p className="text-xs text-[#5D5878]">Cumulative collected ({currency})</p>
                </div>
                <span className="font-money text-xs text-[#5D5878]">Target {fmt(group.goal.targetAmount)}</span>
              </div>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="roomTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#FF7AAE" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#FF7AAE" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(18,16,43,0.07)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: '#5D5878', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tickFormatter={(v) => formatCurrencyAmountCompact(Number(v), currency)}
                      tick={{ fill: '#5D5878', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={56}
                    />
                    <Tooltip
                      formatter={(v: unknown) => [fmt(Number(v)), 'Collected']}
                      contentStyle={{
                        backgroundColor: '#12102B',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#FFF8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="saved"
                      stroke="#12102B"
                      strokeWidth={2.2}
                      fill="url(#roomTrendFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          ) : null}

          {/* Member Leaderboard + Add Friend by Name */}
          {!isPersonal ? (
            <section className="penny-card bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-[#12102B]">
                    Member leaderboard ({group.members.length})
                  </h2>
                  <p className="text-xs text-[#5D5878]">
                    {group.goal.contributionType === 'Equal' ? 'Equal split' : 'Custom shares'} · ranked by contributed
                  </p>
                </div>
                {isPrivileged ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGuest(null);
                      setShowAddFriend((v) => !v);
                    }}
                    className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add friend
                  </button>
                ) : null}
              </div>

              {showAddFriend && isPrivileged ? (
                <div className="rounded-xl border border-[#12102B]/12 bg-[#FFF8F0]/70 p-4">
                  <AddFriendForm
                    currency={currency}
                    showShareAmount={group.goal.contributionType === 'Custom'}
                    compact
                    submitLabel="Add to group"
                    onCancel={() => setShowAddFriend(false)}
                    onSubmit={async (input) => {
                      setError(null);
                      setSubmitting(true);
                      try {
                        const res = await api.addGuestFriend(group.id, {
                          name: input.name,
                          email: input.email,
                          avatar: input.avatar,
                          individualTarget: input.individualTarget,
                        });
                        setShowAddFriend(false);
                        setNotice(`Added ${input.name} to the group.`);
                        onGroupUpdated(res.group);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to add friend.');
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                  />
                </div>
              ) : null}

              {editingGuest && isPrivileged ? (
                <div className="rounded-xl border border-[#12102B]/12 bg-[#FFF8F0]/70 p-4">
                  <p className="mb-2 text-xs font-semibold text-[#12102B]">
                    Edit {editingGuest.username}
                  </p>
                  <AddFriendForm
                    currency={currency}
                    showShareAmount={group.goal.contributionType === 'Custom'}
                    compact
                    initial={{
                      name: editingGuest.username,
                      email: editingGuest.email,
                      avatar: editingGuest.avatar,
                      individualTarget: editingGuest.effectiveTarget,
                    }}
                    submitLabel="Save friend"
                    onCancel={() => setEditingGuest(null)}
                    onSubmit={async (input) => {
                      setError(null);
                      setSubmitting(true);
                      try {
                        const res = await api.updateMemberById(group.id, editingGuest.id, {
                          displayName: input.name,
                          memberEmail: input.email ?? '',
                          avatar: input.avatar,
                          individualTarget: input.individualTarget,
                        });
                        setEditingGuest(null);
                        setNotice(`Updated ${input.name}.`);
                        onGroupUpdated(res.group);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Unable to update friend.');
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                  />
                </div>
              ) : null}

              <div className="divide-y divide-[#12102B]/10">
                {leaderboard.map((m, idx) => {
                  const mCalc = calc.members.find((cm) => cm.userId === m.id);
                  const canNudge =
                    !isPersonal &&
                    m.userId !== currentUser.id &&
                    m.remaining > 0 &&
                    Boolean(mCalc?.isBehindWeekly);
                  const showNudgeCard = nudgingMember?.id === m.id;
                  return (
                  <div key={m.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 shrink-0 font-money text-xs font-semibold text-[#5D5878]">
                          {idx + 1}
                        </span>
                        <AvatarBadge name={m.username} avatar={m.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-semibold text-[#12102B] truncate">
                              {m.username}
                              {m.userId === currentUser.id ? ' (You)' : ''}
                            </p>
                            {m.isGuest ? (
                              <span className="rounded bg-[#F4ECE1] px-1.5 py-0.5 text-[10px] font-medium text-[#5D5878]">
                                Guest
                              </span>
                            ) : null}
                            {canNudge ? (
                              <span className="rounded bg-[#FEF6DF] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A6700]">
                                Behind pace
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-[#5D5878] capitalize">
                            {m.isGuest ? (m.email || 'Added by name') : m.role} · {m.percentComplete}%
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right font-money tabular-nums">
                          <p className="text-sm font-semibold text-[#12102B]">
                            {fmt(m.contributed)}{' '}
                            <span className="text-xs font-normal text-[#5D5878]">
                              / {fmt(m.effectiveTarget)}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#5D5878]">
                            {m.remaining > 0 ? `${fmt(m.remaining)} left` : 'Share met'}
                          </p>
                        </div>

                        {canNudge ? (
                          <button
                            type="button"
                            onClick={() => {
                              setNudgeCopied(false);
                              setNudgingMember(showNudgeCard ? null : m);
                            }}
                            aria-label={`Nudge ${m.username}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#F5B921]/45 bg-[#FEF6DF] px-2 py-1 text-[11px] font-semibold text-[#855C00] hover:bg-[#FCEEC2]"
                          >
                            <Send className="h-3 w-3" />
                            <span>Nudge</span>
                          </button>
                        ) : null}

                        {isPrivileged && m.isGuest ? (
                          <div className="flex items-center gap-1">
                            {registeredMembers.length > 0 ? (
                              <button
                                type="button"
                                title="Link to joined account"
                                aria-label={`Link ${m.username} to account`}
                                onClick={() => {
                                  setLinkingGuest(m);
                                  setLinkTargetMemberId(String(registeredMembers[0]?.id ?? ''));
                                }}
                                className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FFF0F6] hover:text-[#12102B]"
                              >
                                <Link2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              title="Edit friend"
                              aria-label={`Edit ${m.username}`}
                              onClick={() => {
                                setShowAddFriend(false);
                                setEditingGuest(m);
                              }}
                              className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#F4ECE1] hover:text-[#12102B]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Remove friend"
                              aria-label={`Remove ${m.username}`}
                              onClick={async () => {
                                setError(null);
                                try {
                                  const res = await api.removeMemberById(group.id, m.id);
                                  if (res.group) {
                                    setNotice(`Removed ${m.username}.`);
                                    onGroupUpdated(res.group);
                                  }
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Unable to remove friend.');
                                }
                              }}
                              className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FEECEE] hover:text-[#B4232C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {showNudgeCard ? (
                      <div className="mt-3 rounded-xl border border-[#F5B921]/35 bg-[#FEF6DF]/55 p-3 space-y-2.5">
                        <p className="text-xs leading-relaxed text-[#363254]">
                          {buildNudgeMessage(m)}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={`https://wa.me/?text=${encodeURIComponent(buildNudgeMessage(m))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1BC98E] px-2.5 py-1 text-[11px] font-bold text-[#0E0D1D]"
                          >
                            <MessageCircle className="h-3 w-3" />
                            WhatsApp
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(buildNudgeMessage(m));
                                setNudgeCopied(true);
                                window.setTimeout(() => setNudgeCopied(false), 2000);
                              } catch {
                                setNotice(buildNudgeMessage(m));
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#12102B]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#12102B]"
                          >
                            {nudgeCopied ? <Check className="h-3 w-3 text-[#0E7A55]" /> : <Copy className="h-3 w-3" />}
                            {nudgeCopied ? 'Copied' : 'Copy'}
                          </button>
                          {!m.isGuest && m.userId !== null ? (
                            <button
                              type="button"
                              disabled={nudgeSending}
                              onClick={async () => {
                                setNudgeSending(true);
                                setError(null);
                                try {
                                  await api.nudgeMember(group.id, {
                                    memberId: m.id,
                                    message: buildNudgeMessage(m),
                                  });
                                  setNudgingMember(null);
                                  setNotice(`Sent a friendly reminder to ${m.username}.`);
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Unable to send reminder.');
                                } finally {
                                  setNudgeSending(false);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#12102B] px-2.5 py-1 text-[11px] font-semibold text-[#FFF8F0]"
                            >
                              <Send className="h-3 w-3" />
                              {nudgeSending ? 'Sending...' : 'Send in-app'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setNudgingMember(null)}
                            className="ml-auto text-[11px] font-medium text-[#5D5878] hover:text-[#12102B]"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F4ECE1]">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          m.percentComplete >= 100 ? 'bg-[#1BC98E]' : 'bg-[#FF7AAE]'
                        }`}
                        style={{ width: `${Math.min(100, m.percentComplete)}%` }}
                      />
                    </div>
                  </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Contribution Ledger */}
          <section className="penny-card bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#12102B]/10 px-6 py-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#12102B]">
                  {isPersonal ? 'Deposit history' : 'Contribution history'}
                </h2>
                <p className="text-xs text-[#5D5878]">
                  Recorded in {currency}
                </p>
              </div>
              <span className="font-money text-xs text-[#5D5878] tabular-nums">
                {group.contributions.length} {group.contributions.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>

            {group.contributions.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No entries yet"
                  description="Record the first contribution using the form on the right."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#12102B]/10 bg-[#FFF8F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                    <tr>
                      <th className="px-5 py-3">{isPersonal ? 'Note' : 'Member & note'}</th>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#12102B]/8">
                    {group.contributions.map((c) => {
                      const canEdit = c.userId === currentUser.id || isPrivileged;
                      return (
                        <tr key={c.id} className="hover:bg-[#FFF8F0]/50 transition-colors">
                          <td className="px-5 py-3.5">
                            {isPersonal ? (
                              <p className="font-medium text-[#12102B]">{c.description}</p>
                            ) : (
                              <>
                                <p className="font-semibold text-[#12102B]">{c.username}</p>
                                <p className="text-xs text-[#5D5878]">{c.description}</p>
                              </>
                            )}
                          </td>
                          <td className="px-5 py-3.5 font-money text-xs text-[#5D5878] whitespace-nowrap">
                            {c.recordedDate}
                          </td>
                          <td className="px-5 py-3.5 text-xs font-medium capitalize whitespace-nowrap">
                            <span
                              className={`inline-block rounded-md px-2 py-0.5 ${
                                c.status === 'verified'
                                  ? 'bg-[#E7FBF4] text-[#0E7A55]'
                                  : c.status === 'cancelled'
                                    ? 'bg-[#FEECEE] text-[#B4232C]'
                                    : 'bg-[#F4ECE1] text-[#5D5878]'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td
                            className={`px-5 py-3.5 text-right font-money font-semibold whitespace-nowrap ${
                              c.status === 'cancelled' ? 'text-[#5D5878]/60 line-through' : 'text-[#12102B]'
                            }`}
                          >
                            {fmt(c.amount)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            {canEdit && c.status !== 'cancelled' ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Edit contribution ${c.id}`}
                                  onClick={() => {
                                    setEditingEntry(c);
                                    setEditAmount(String(c.amount));
                                    setEditDesc(c.description);
                                  }}
                                  className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#F4ECE1] hover:text-[#12102B]"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                {isPrivileged && c.status === 'recorded' ? (
                                  <button
                                    type="button"
                                    title="Mark verified"
                                    aria-label={`Verify contribution ${c.id}`}
                                    onClick={() => handleStatusChange(c, 'verified')}
                                    className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#E7FBF4] hover:text-[#0E7A55]"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  title="Cancel entry"
                                  aria-label={`Cancel contribution ${c.id}`}
                                  onClick={() => handleStatusChange(c, 'cancelled')}
                                  className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FEECEE] hover:text-[#B4232C]"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-[#5D5878]/50">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right Column */}
        <div className="min-w-0 space-y-6 lg:col-span-4">
          {/* Record Contribution Form */}
          <section className="penny-card bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#12102B]">
              {isPersonal ? 'Add deposit' : 'Record contribution'}
            </h2>
            <p className="mt-1 text-xs text-[#5D5878]">
              Amounts recorded in {currency}.
            </p>

            <form onSubmit={handleRecordContribution} className="mt-4 space-y-3.5">
              {!isPersonal && isPrivileged && group.members.some((m) => m.isGuest) ? (
                <div>
                  <label htmlFor="contrib-member" className="block text-xs font-semibold text-[#363254]">
                    Member
                  </label>
                  <select
                    id="contrib-member"
                    value={selectedMemberId}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    className="penny-input mt-1 w-full px-3 py-2 text-xs font-medium"
                  >
                    <option value="">{currentUser.username} (You)</option>
                    {group.members
                      .filter((m) => m.id !== myMember?.id)
                      .map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          {m.username}
                          {m.isGuest ? ' (Guest)' : ''}
                        </option>
                      ))}
                  </select>
                </div>
              ) : null}

              <div>
                <label htmlFor="contrib-amount" className="block text-xs font-semibold text-[#363254]">
                  Amount ({cfg.symbol})
                </label>
                <input
                  id="contrib-amount"
                  type="number"
                  min={cfg.minContribution}
                  step={cfg.smallestUnit}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={String(cfg.coinPresets[0])}
                  className="penny-input mt-1 w-full px-3.5 py-2 font-money text-sm font-semibold"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {cfg.coinPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(String(preset))}
                      className="rounded-lg border border-[#12102B]/15 bg-[#FFF8F0] px-2.5 py-1 font-money text-[11px] font-semibold text-[#12102B] hover:border-[#12102B]/35 hover:bg-[#FFF0F6]"
                    >
                      +{fmt(preset)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="contrib-date" className="block text-xs font-semibold text-[#363254]">
                  Date
                </label>
                <input
                  id="contrib-date"
                  type="date"
                  required
                  value={recordedDate}
                  onChange={(e) => setRecordedDate(e.target.value)}
                  className="penny-input mt-1 w-full px-3.5 py-2 font-money text-sm"
                />
              </div>

              <div>
                <label htmlFor="contrib-desc" className="block text-xs font-semibold text-[#363254]">
                  Note (optional)
                </label>
                <input
                  id="contrib-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Weekly deposit"
                  className="penny-input mt-1 w-full px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="penny-btn penny-btn-pink flex w-full items-center justify-center gap-1.5 px-4 py-2.5 text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>{submitting ? 'Saving...' : isPersonal ? 'Add deposit' : 'Add contribution'}</span>
              </button>
            </form>
          </section>

          {/* Milestone Timeline (skiper19 scroll-drawn line) */}
          <section className="penny-card bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#12102B] mb-4">
              Milestone timeline
            </h2>
            <MilestoneTimeline
              totalCollected={calc.totalCollected}
              targetAmount={calc.targetAmount}
              currency={currency}
            />
          </section>

          {/* Invite Panel */}
          {!isPersonal ? (
            <section className="penny-card bg-[#FFF8F0] p-5">
              <h2 className="font-display text-base font-bold text-[#12102B]">Invite friends</h2>
              <p className="mt-1 text-xs text-[#5D5878]">
                Share this code so friends can join with an account.
              </p>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-[#12102B]/15 bg-white px-3.5 py-2.5">
                <span className="font-money text-sm font-bold tracking-wider text-[#12102B]">
                  {group.invitationCode}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(group.invitationCode, 'code')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#12102B] px-2.5 py-1 text-xs font-medium text-[#FFF8F0]"
                >
                  {copiedKey === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedKey === 'code' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'link')}
                className="penny-btn penny-btn-cream mt-2.5 w-full py-2 text-xs"
              >
                {copiedKey === 'link' ? 'Link copied' : 'Copy invite link'}
              </button>
              <a
                href={whatsappInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1BC98E] px-3.5 py-2 text-xs font-bold text-[#0E0D1D] transition-opacity hover:opacity-90"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Invite on WhatsApp
              </a>
            </section>
          ) : null}

          {/* Activity Feed */}
          <section className="penny-card bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#12102B]">Activity feed</h2>
            <ul className="mt-3 space-y-3">
              {group.activityLogs.slice(0, 8).map((log) => (
                <li key={log.id} className="border-b border-[#12102B]/8 pb-2.5 last:border-0 last:pb-0">
                  <p className="text-xs leading-relaxed text-[#363254]">{log.action}</p>
                  <p className="mt-0.5 text-[11px] font-money text-[#5D5878]">
                    {log.createdAt.slice(0, 10)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* Edit Contribution Modal */}
      <AnimatePresence>
        {editingEntry ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#12102B]/55 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="w-full max-w-md rounded-2xl border border-[#12102B]/15 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-lg font-bold text-[#12102B]">
                  Edit {isPersonal ? 'deposit' : 'contribution'}
                </h3>
                <button type="button" onClick={() => setEditingEntry(null)} aria-label="Close" className="rounded-lg p-1 text-[#5D5878] hover:bg-[#FFF8F0]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div>
                  <label htmlFor="edit-contrib-amount" className="block text-xs font-semibold text-[#363254]">
                    Amount ({cfg.symbol})
                  </label>
                  <input
                    id="edit-contrib-amount"
                    type="number"
                    min={cfg.minContribution}
                    step={cfg.smallestUnit}
                    required
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="penny-input mt-1 w-full px-3.5 py-2 font-money text-sm font-semibold"
                  />
                </div>
                <div>
                  <label htmlFor="edit-contrib-desc" className="block text-xs font-semibold text-[#363254]">
                    Note
                  </label>
                  <input
                    id="edit-contrib-desc"
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="penny-input mt-1 w-full px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditingEntry(null)} className="penny-btn penny-btn-cream px-4 py-2 text-xs">
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="penny-btn penny-btn-ink px-4 py-2 text-xs">
                    {submitting ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Link Guest to Joined Account Modal */}
      <AnimatePresence>
        {linkingGuest ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#12102B]/55 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="w-full max-w-md rounded-2xl border border-[#12102B]/15 bg-white p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#12102B]">
                  Link {linkingGuest.username}
                </h3>
                <button type="button" onClick={() => setLinkingGuest(null)} aria-label="Close" className="rounded-lg p-1 text-[#5D5878] hover:bg-[#FFF8F0]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-[#5D5878]">
                Transfer all of {linkingGuest.username}&apos;s recorded contributions to a registered member who joined this group.
              </p>
              <form onSubmit={handleLinkGuest} className="space-y-4">
                <div>
                  <label htmlFor="link-target-member" className="block text-xs font-semibold text-[#363254]">
                    Registered member account
                  </label>
                  <select
                    id="link-target-member"
                    value={linkTargetMemberId}
                    onChange={(e) => setLinkTargetMemberId(e.target.value)}
                    className="penny-input mt-1 w-full px-3 py-2 text-sm"
                  >
                    {registeredMembers.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.username} ({m.email})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setLinkingGuest(null)} className="penny-btn penny-btn-cream px-4 py-2 text-xs">
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="penny-btn penny-btn-ink px-4 py-2 text-xs">
                    {submitting ? 'Linking...' : 'Link & merge history'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
