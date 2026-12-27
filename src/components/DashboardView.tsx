import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Flame,
  Gift,
  Lock,
  Plane,
  Plus,
  Smartphone,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import {
  type DashboardPayload,
  type GroupSummary,
} from '../shared/types.ts';
import {
  formatCurrencyAmountCompact,
  formatMoney,
  getCurrencyConfig,
  type CurrencyCode,
} from '../shared/currencies.ts';
import { getCategoryAccent } from '../shared/categoryAccents.ts';
import { formatDateUTC } from '../utils/calculator.ts';
import { calculateSavingStreak } from '../utils/streaks.ts';
import type { GoalDraftPrefill } from '../utils/playgroundMath.ts';
import {
  AvatarBadge,
  CoverImage,
  EmptyState,
  ProgressRing,
} from './ui/Primitives.tsx';
import { AnimatedMoney, AnimatedNumber } from './skiper/skiper37.tsx';

interface DashboardViewProps {
  data: DashboardPayload;
  onOpenGroup: (groupId: number) => void;
  onOpenCreate: () => void;
  onStartTemplate?: (draft: GoalDraftPrefill) => void;
  onOpenJoin: () => void;
  onOpenContributions: () => void;
  onOpenAnalytics: () => void;
  onOpenPersonalBanks: () => void;
  onOpenCreatePersonal: () => void;
}

function EmptyVaultIllustration() {
  return (
    <svg
      viewBox="0 0 220 140"
      className="h-28 w-44 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="vaultGrad" x1="0" y1="0" x2="220" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7AAE" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#6E52E8" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#1BC98E" stopOpacity="0.22" />
        </linearGradient>
      </defs>
      <rect x="14" y="18" width="192" height="106" rx="22" fill="url(#vaultGrad)" />
      <rect x="34" y="34" width="112" height="74" rx="14" fill="#12102B" />
      <rect x="46" y="50" width="54" height="6" rx="3" fill="#FF7AAE" />
      <rect x="46" y="64" width="84" height="6" rx="3" fill="#FFF8F0" fillOpacity="0.22" />
      <rect x="46" y="64" width="52" height="6" rx="3" fill="#1BC98E" />
      <circle cx="152" cy="52" r="18" fill="#F5B921" />
      <circle cx="152" cy="52" r="12" stroke="#12102B" strokeWidth="1.5" strokeOpacity="0.25" />
      <circle cx="174" cy="82" r="14" fill="#FF7AAE" />
      <circle cx="164" cy="96" r="10" fill="#1BC98E" />
      <circle cx="60" cy="88" r="8" fill="#FFF8F0" fillOpacity="0.16" />
      <circle cx="72" cy="88" r="8" fill="#6E52E8" />
    </svg>
  );
}

export function DashboardView({
  data,
  onOpenGroup,
  onOpenCreate,
  onStartTemplate,
  onOpenJoin,
  onOpenContributions,
  onOpenAnalytics,
  onOpenPersonalBanks,
  onOpenCreatePersonal,
}: DashboardViewProps) {
  const { stats, groups, recentContributions } = data;
  const activeGroups = groups.filter((g) => g.goal.status !== 'Archived');
  const sharedGroups = groups.filter((g) => !g.goal.isPersonal);
  const personalBanks = groups.filter((g) => g.goal.isPersonal);

  const currencySummaries = stats.currencyTotals ?? [];
  const defaultCurrency = data.user.defaultCurrency ?? 'INR';
  const defaultCfg = getCurrencyConfig(defaultCurrency);

  const [chartCurrency, setChartCurrency] = useState<CurrencyCode>(
    currencySummaries[0]?.currency ?? stats.primaryCurrency ?? defaultCurrency,
  );

  const effectiveChartCurrency: CurrencyCode = currencySummaries.some(
    (c) => c.currency === chartCurrency,
  )
    ? chartCurrency
    : (currencySummaries[0]?.currency ?? stats.primaryCurrency ?? defaultCurrency);

  const upcomingDeadlines = useMemo(
    () =>
      activeGroups
        .filter((g) => g.goal.status === 'Active')
        .sort((a, b) => a.goal.deadline.localeCompare(b.goal.deadline))
        .slice(0, 4),
    [activeGroups],
  );

  const insights = data.smartInsights;

  const starterTemplates: {
    id: 'trip' | 'gadget' | 'gift';
    title: string;
    subtitle: string;
    category: 'Travel' | 'Gadgets' | 'Gifts';
    icon: typeof Plane;
    amount: number;
    members: number;
    daysOut: number;
  }[] = useMemo(
    () => [
      {
        id: 'trip',
        title: 'Weekend Trip',
        subtitle: 'Split stays, flights & food equally',
        category: 'Travel',
        icon: Plane,
        amount: defaultCfg.presetTargets.trip,
        members: 4,
        daysOut: 90,
      },
      {
        id: 'gadget',
        title: 'New Gadget',
        subtitle: 'Save steadily toward a phone or laptop',
        category: 'Gadgets',
        icon: Smartphone,
        amount: defaultCfg.presetTargets.phone,
        members: 2,
        daysOut: 120,
      },
      {
        id: 'gift',
        title: 'Group Gift',
        subtitle: 'Pool together for a birthday or celebration',
        category: 'Gifts',
        icon: Gift,
        amount: defaultCfg.presetTargets.gift,
        members: 5,
        daysOut: 45,
      },
    ],
    [defaultCfg],
  );

  const launchTemplate = (tpl: (typeof starterTemplates)[number]) => {
    const target = new Date();
    target.setUTCDate(target.getUTCDate() + tpl.daysOut);
    if (onStartTemplate) {
      onStartTemplate({
        name: tpl.title,
        category: tpl.category,
        currency: defaultCurrency,
        targetAmount: tpl.amount,
        expectedMembers: tpl.members,
        deadline: formatDateUTC(target),
      });
    } else {
      onOpenCreate();
    }
  };

  // Single-currency comparison chart — never mix currencies on one chart.
  const chartData = activeGroups
    .filter((g) => g.goal.currency === effectiveChartCurrency)
    .slice(0, 6)
    .map((g) => ({
      name: g.name.length > 14 ? `${g.name.slice(0, 13)}…` : g.name,
      Collected: g.totalCollected,
      Remaining: g.remainingAmount,
    }));

  const checklist = [
    { label: `Choose your default currency (${defaultCurrency})`, done: Boolean(data.user.hasSelectedCurrency) },
    { label: 'Create or join your first savings goal', done: groups.length > 0 },
    { label: 'Record your first contribution', done: recentContributions.length > 0 },
  ];

  const streak = useMemo(
    () => calculateSavingStreak(recentContributions),
    [recentContributions],
  );

  const isBrandNewDashboard = activeGroups.length === 0;

  return (
    <div className="space-y-8">
      {/* Greeting Header with Soft Gradient Mesh */}
      <div className="bg-gradient-mesh relative overflow-hidden rounded-3xl border border-[#12102B]/10 p-6 sm:p-7">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#D94682]">
                <Sparkles className="h-3.5 w-3.5 text-[#F5B921]" />
                Overview
              </p>
              {streak.currentWeeks > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B921]/40 bg-[#FEF6DF] px-2.5 py-0.5 font-money text-[11px] font-bold text-[#855C00] dark:bg-[#F5B921]/20 dark:text-[#FDE08D]">
                  <Flame className="h-3 w-3" />
                  {streak.currentWeeks}-week streak
                </span>
              ) : null}
            </div>
            <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#12102B] sm:text-[2.1rem]">
              Welcome back, {data.user.username.split(' ')[0]}
            </h1>
            <p className="mt-1 text-sm text-[#5D5878]">
              <span className="font-semibold text-[#12102B]">{stats.activeGoalsCount}</span> active{' '}
              {stats.activeGoalsCount === 1 ? 'goal' : 'goals'}
              {' · '}
              <span className="font-semibold text-[#0E7A55] dark:text-[#6EE7C0]">
                {stats.completedGoalsCount} completed
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenJoin}
              className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-4 py-2 text-sm whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4 text-[#6E52E8]" />
              <span>Join with code</span>
            </button>
            <button
              type="button"
              onClick={onOpenCreate}
              className="penny-btn penny-btn-pink inline-flex items-center gap-1.5 px-4 py-2 text-sm whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Create goal</span>
            </button>
          </div>
        </div>
      </div>

      {/* Rich Empty Dashboard with Illustration, 3 Starter Templates & 3-Step Checklist */}
      {isBrandNewDashboard ? (
        <section className="space-y-6">
          <div className="penny-card overflow-hidden p-6 sm:p-7">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-lg space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF6DF] px-3 py-1 text-xs font-semibold text-[#855C00] dark:bg-[#F5B921]/20 dark:text-[#FDE08D]">
                  Ready to save together
                </span>
                <h2 className="font-display text-2xl font-bold text-[#12102B]">
                  Start your first piggy bank in under a minute
                </h2>
                <p className="text-sm text-[#5D5878]">
                  Pick a starter template below, create a private solo bank, or join a friend&apos;s room using an invite code.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={onOpenCreate}
                    className="penny-btn penny-btn-ink inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    Custom goal
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCreatePersonal}
                    className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-4 py-2 text-sm"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#6E52E8]" />
                    Personal bank
                  </button>
                </div>
              </div>
              <EmptyVaultIllustration />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* 3 Starter Templates */}
            <div className="lg:col-span-8 space-y-3">
              <h3 className="font-display text-base font-bold text-[#12102B]">Starter templates</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                {starterTemplates.map((tpl) => {
                  const accent = getCategoryAccent(tpl.category);
                  const Icon = tpl.icon;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => launchTemplate(tpl)}
                      className="group penny-card flex flex-col justify-between p-5 text-left transition-all hover:-translate-y-0.5 hover:border-[#FF7AAE]/60 hover:shadow-md"
                    >
                      <div>
                        <span
                          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${accent.badgeClass}`}
                        >
                          <Icon className="h-5 w-5" strokeWidth={1.9} />
                        </span>
                        <h4 className="mt-3 font-display text-base font-bold text-[#12102B] group-hover:text-[#D94682] transition-colors">
                          {tpl.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[#5D5878]">
                          {tpl.subtitle}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-[#12102B]/8 pt-3 text-xs">
                        <span className="font-money font-bold text-[#12102B]">
                          {formatMoney(tpl.amount, defaultCurrency)}
                        </span>
                        <span className="font-semibold text-[#5D5878]">{tpl.members} ppl</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3-Step Checklist */}
            <div className="lg:col-span-4 penny-card p-5">
              <h3 className="font-display text-base font-bold text-[#12102B]">Getting started</h3>
              <p className="mt-0.5 text-xs text-[#5D5878]">3 quick steps to unlock pacing insights</p>
              <ul className="mt-4 space-y-3">
                {checklist.map((step) => (
                  <li key={step.label} className="flex items-start gap-2.5 text-sm">
                    {step.done ? (
                      <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#1BC98E]" />
                    ) : (
                      <Circle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#5D5878]/50" />
                    )}
                    <span className={step.done ? 'text-[#5D5878] line-through' : 'font-medium text-[#12102B]'}>
                      {step.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {/* Bento KPI Strip — STRICTLY separate per currency, never summed or converted */}
      {currencySummaries.length > 0 ? (
        <section className="space-y-3">
          {currencySummaries.length > 1 ? (
            <p className="text-xs text-[#5D5878]">
              Totals are shown separately by currency and are never combined or converted.
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
            {currencySummaries.map((cs, idx) => {
              const cfg = getCurrencyConfig(cs.currency);
              const isHero = idx === 0;
              return (
                <div
                  key={cs.currency}
                  className={`penny-card p-5 flex flex-col justify-between ${
                    isHero
                      ? 'keep-light bg-[#12102B] text-[#FFF8F0] sm:col-span-2 lg:col-span-6 relative overflow-hidden border-[#12102B]'
                      : idx === 1
                        ? 'lg:col-span-3'
                        : 'lg:col-span-3'
                  }`}
                >
                  {isHero ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-[#FF7AAE]/25 blur-2xl"
                    />
                  ) : null}
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-semibold uppercase tracking-wider ${
                          isHero ? 'text-[#FFF8F0]/65' : 'text-[#5D5878]'
                        }`}
                      >
                        {cs.currency} · {cfg.name}
                      </p>
                      <p className={`mt-2 font-bold ${isHero ? 'text-3xl sm:text-4xl text-[#FFF8F0]' : 'text-2xl text-[#12102B]'}`}>
                        <AnimatedMoney value={cs.totalSaved} currency={cs.currency} />
                      </p>
                      <p
                        className={`mt-1 font-money text-xs tabular-nums ${
                          isHero ? 'text-[#FFF8F0]/65' : 'text-[#5D5878]'
                        }`}
                      >
                        of {formatMoney(cs.totalTarget, cs.currency)} target
                      </p>
                    </div>
                    <ProgressRing
                      percent={cs.progressPercent}
                      size={isHero ? 72 : 56}
                      strokeWidth={isHero ? 6 : 5}
                      color={isHero ? '#FF7AAE' : idx % 2 === 1 ? '#6E52E8' : '#1BC98E'}
                      trackColor={isHero ? 'rgba(255,248,240,0.16)' : 'rgba(18,16,43,0.08)'}
                      dark={isHero}
                      label={`${Math.round(cs.progressPercent)}%`}
                    />
                  </div>
                  <div
                    className={`relative z-10 mt-4 flex items-center justify-between border-t pt-3 text-xs ${
                      isHero ? 'border-[#FFF8F0]/14 text-[#FFF8F0]/75' : 'border-[#12102B]/10 text-[#5D5878]'
                    }`}
                  >
                    <span>
                      Your share:{' '}
                      <span className={`font-money font-semibold ${isHero ? 'text-[#F5B921]' : 'text-[#12102B]'}`}>
                        {formatMoney(cs.totalMyContributed, cs.currency)}
                      </span>
                    </span>
                    <span className="font-money">
                      {cs.goalCount} {cs.goalCount === 1 ? 'goal' : 'goals'}
                    </span>
                  </div>
                </div>
              );
            })}

            {currencySummaries.length === 1 ? (
              <>
                <div className="penny-card p-5 lg:col-span-3 flex flex-col justify-between bg-[#FEF6DF]/60 dark:bg-[#F5B921]/12 dark:border-[#F5B921]/25">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#855C00] dark:text-[#FDE08D]">
                      Next deadline
                    </p>
                    <CalendarClock className="h-4 w-4 text-[#F5B921]" />
                  </div>
                  {upcomingDeadlines[0] ? (
                    <button
                      type="button"
                      onClick={() => onOpenGroup(upcomingDeadlines[0].id)}
                      className="mt-2 text-left"
                    >
                      <p className="font-money text-2xl font-bold text-[#12102B]">
                        {upcomingDeadlines[0].isExpired
                          ? 'Overdue'
                          : `${upcomingDeadlines[0].daysRemaining}d`}
                      </p>
                      <p className="mt-1 truncate text-xs text-[#5D5878]">
                        {upcomingDeadlines[0].name}
                      </p>
                    </button>
                  ) : (
                    <p className="mt-2 text-sm text-[#5D5878]">No upcoming deadlines</p>
                  )}
                </div>

                <div className="penny-card p-5 lg:col-span-3 flex flex-col justify-between bg-[#E7FBF4]/60 dark:bg-[#1BC98E]/12 dark:border-[#1BC98E]/25">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#0E5F44] dark:text-[#6EE7C0]">
                      Goals completed
                    </p>
                    <CheckCircle2 className="h-4 w-4 text-[#1BC98E]" />
                  </div>
                  <div>
                    <p className="mt-2 text-2xl font-bold text-[#12102B]">
                      <AnimatedNumber value={stats.completedGoalsCount} />
                    </p>
                    <p className="mt-1 text-xs text-[#5D5878]">
                      {stats.activeGoalsCount} currently in progress
                    </p>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Main Content Split */}
      {!isBrandNewDashboard ? (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="min-w-0 space-y-8 lg:col-span-8">
            {/* Shared Savings Groups — Large Photo Goal Cards with Bento Span */}
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#12102B]">Shared groups</h2>
                <span className="font-money text-xs text-[#5D5878] tabular-nums">
                  {sharedGroups.length} total
                </span>
              </div>

              {sharedGroups.length === 0 ? (
                <EmptyState
                  title="No shared groups yet"
                  description="Create your first group goal or join friends with an invite code."
                  actionLabel="Create group goal"
                  onAction={onOpenCreate}
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {sharedGroups.map((g: GroupSummary, idx: number) => {
                    const accent = getCategoryAccent(g.goal.category);
                    const isFeatured = idx === 0 && sharedGroups.length >= 3;
                    const previews = g.memberPreviews ?? [];
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onOpenGroup(g.id)}
                        className={`group penny-card overflow-hidden text-left transition-all hover:-translate-y-0.5 hover:border-[#FF7AAE]/50 hover:shadow-[0_12px_30px_rgba(18,16,43,0.1)] flex flex-col ${
                          isFeatured ? 'sm:col-span-2' : ''
                        }`}
                      >
                        <CoverImage
                          src={g.coverImage}
                          alt={g.name}
                          attribution={g.coverAttribution}
                          className={`${isFeatured ? 'h-52' : 'h-44'} w-full border-b border-[#12102B]/10`}
                        >
                          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
                            <span className="rounded-md bg-[#12102B]/75 px-2 py-0.5 font-money text-[10px] font-semibold text-[#FFF8F0] backdrop-blur-xs">
                              {g.goal.currency} · {g.goal.category}
                            </span>
                            <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-xs ${accent.badgeClass}`}>
                              {g.goal.status}
                            </span>
                          </div>
                        </CoverImage>

                        <div className="p-5 flex-1 flex flex-col w-full gap-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-display text-lg font-bold text-[#12102B] group-hover:text-[#D94682] transition-colors truncate">
                                {g.name}
                              </h3>
                              <p className="mt-0.5 text-xs text-[#5D5878]">
                                {g.goal.status === 'Completed'
                                  ? 'Goal reached'
                                  : g.isExpired
                                    ? 'Deadline passed'
                                    : `${g.daysRemaining}d left`}
                                {' · '}
                                {g.memberCount} {g.memberCount === 1 ? 'member' : 'members'}
                              </p>
                            </div>
                            <ProgressRing
                              percent={g.percentComplete}
                              size={56}
                              strokeWidth={5}
                              color={g.percentComplete >= 100 ? '#1BC98E' : accent.ringColor}
                              trackColor="rgba(18,16,43,0.08)"
                              label={`${Math.round(g.percentComplete)}%`}
                            />
                          </div>

                          <div className="mt-auto flex items-center justify-between gap-3 pt-2 border-t border-[#12102B]/8">
                            <div className="font-money text-xs tabular-nums">
                              <span className="text-sm font-bold text-[#12102B]">
                                {formatMoney(g.totalCollected, g.goal.currency)}
                              </span>{' '}
                              <span className="text-[#5D5878]">
                                of {formatMoney(g.goal.targetAmount, g.goal.currency)}
                              </span>
                            </div>

                            {previews.length > 0 ? (
                              <div className="flex items-center -space-x-1.5 shrink-0">
                                {previews.slice(0, 4).map((m) => (
                                  <span key={m.id} className="inline-flex ring-2 ring-white dark:ring-[#16132d] rounded-full overflow-hidden">
                                    <AvatarBadge name={m.name} avatar={m.avatar} size="xs" />
                                  </span>
                                ))}
                                {g.memberCount > 4 ? (
                                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#12102B]/15 bg-[#F4ECE1] text-[10px] font-bold text-[#12102B] ring-2 ring-white dark:ring-[#16132d]">
                                    +{g.memberCount - 4}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Personal Goals */}
            <section>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#12102B]">Personal goals</h2>
                  <p className="text-xs text-[#5D5878]">Private savings visible only to you</p>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={onOpenCreatePersonal}
                    className="text-xs font-semibold text-[#6E52E8] hover:text-[#D94682] whitespace-nowrap"
                  >
                    + New personal goal
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPersonalBanks}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5D5878] hover:text-[#12102B] whitespace-nowrap"
                  >
                    <span>View all</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {personalBanks.length === 0 ? (
                <EmptyState
                  title="No personal goals yet"
                  description="Start a private fund for a phone, trip, or emergency cushion."
                  actionLabel="Create personal goal"
                  onAction={onOpenCreatePersonal}
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {personalBanks.slice(0, 4).map((b) => {
                    const accent = getCategoryAccent(b.goal.category);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onOpenGroup(b.id)}
                        className="group penny-card overflow-hidden p-4 text-left transition-all hover:border-[#6E52E8]/40 flex flex-col"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${accent.badgeClass}`}>
                              <Lock className="h-2.5 w-2.5" />
                              <span>
                                {b.goal.currency} · {b.goal.category}
                              </span>
                            </span>
                            <h3 className="mt-2 font-display text-base font-bold text-[#12102B] group-hover:text-[#6E52E8] truncate">
                              {b.name}
                            </h3>
                          </div>
                          <ProgressRing
                            percent={b.percentComplete}
                            size={56}
                            strokeWidth={5}
                            color={accent.ringColor}
                            trackColor="rgba(18,16,43,0.08)"
                            label={`${Math.round(b.percentComplete)}%`}
                          />
                        </div>

                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F4ECE1]">
                          <div
                            className={`h-full rounded-full ${accent.barClass}`}
                            style={{ width: `${Math.min(100, b.percentComplete)}%` }}
                          />
                        </div>

                        <div className="mt-3 w-full flex items-baseline justify-between font-money text-xs tabular-nums">
                          <span className="font-bold text-[#12102B]">
                            {formatMoney(b.totalCollected, b.goal.currency)}
                          </span>
                          <span className="text-[#5D5878]">
                            of {formatMoney(b.goal.targetAmount, b.goal.currency)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Single-Currency Progress Comparison Chart */}
            {currencySummaries.length > 0 && chartData.length > 0 ? (
              <section className="penny-card p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#12102B]">
                      Goal progress ({effectiveChartCurrency})
                    </h2>
                    <p className="text-xs text-[#5D5878]">Collected vs. remaining in {effectiveChartCurrency}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {currencySummaries.length > 1 ? (
                      <div className="flex items-center gap-1 rounded-lg bg-[#F4ECE1] p-0.5">
                        {currencySummaries.map((cs) => (
                          <button
                            key={cs.currency}
                            type="button"
                            onClick={() => setChartCurrency(cs.currency)}
                            className={`rounded-md px-2 py-1 font-money text-[11px] font-semibold transition-colors ${
                              effectiveChartCurrency === cs.currency
                                ? 'bg-white text-[#12102B] shadow-xs'
                                : 'text-[#5D5878] hover:text-[#12102B]'
                            }`}
                          >
                            {cs.currency}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={onOpenAnalytics}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#6E52E8] hover:underline whitespace-nowrap"
                    >
                      <span>Analytics</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,122,160,0.18)" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#8B85A8', fontSize: 11, fontWeight: 500 }} axisLine={false} tickLine={false} />
                      <YAxis
                        tickFormatter={(v) => formatCurrencyAmountCompact(Number(v), effectiveChartCurrency)}
                        tick={{ fill: '#8B85A8', fontSize: 11, fontWeight: 500 }}
                        axisLine={false}
                        tickLine={false}
                        width={60}
                      />
                      <Tooltip
                        formatter={(val: unknown) => formatMoney(Number(val), effectiveChartCurrency)}
                        contentStyle={{
                          backgroundColor: '#12102B',
                          border: '1px solid rgba(255,248,240,0.14)',
                          borderRadius: '12px',
                          color: '#FFF8F0',
                          fontSize: '12px',
                          fontWeight: 600,
                        }}
                      />
                      <Bar dataKey="Collected" stackId="a" fill="#1BC98E" radius={[0, 0, 4, 4]} />
                      <Bar dataKey="Remaining" stackId="a" fill="rgba(110,82,232,0.2)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            ) : null}
          </div>

          {/* Right Column: Insights (Grape) & Deadlines (Gold) */}
          <div className="min-w-0 space-y-6 lg:col-span-4">
            <section className="penny-card bg-[#F0ECFE]/65 dark:bg-[#6E52E8]/15 p-5 border-[#6E52E8]/20 dark:border-[#6E52E8]/30">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#12102B]">Savings insights</h2>
                <span className="h-2 w-2 rounded-full bg-[#6E52E8]" aria-hidden="true" />
              </div>
              <ul className="mt-4 divide-y divide-[#12102B]/10">
                {insights.map((ins) => (
                  <li key={ins.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-[#12102B]">{ins.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#5D5878]">{ins.detail}</p>
                    {ins.groupId ? (
                      <button
                        type="button"
                        onClick={() => onOpenGroup(ins.groupId!)}
                        className="mt-1.5 text-xs font-semibold text-[#6E52E8] hover:underline"
                      >
                        Open {ins.groupName}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>

            <section className="penny-card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#12102B]">Upcoming deadlines</h2>
                <span className="h-2 w-2 rounded-full bg-[#F5B921]" aria-hidden="true" />
              </div>
              {upcomingDeadlines.length === 0 ? (
                <p className="mt-3 text-xs text-[#5D5878]">No active deadlines coming up.</p>
              ) : (
                <ul className="mt-4 divide-y divide-[#12102B]/10">
                  {upcomingDeadlines.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() => onOpenGroup(g.id)}
                        className="min-w-0 text-left hover:text-[#D94682]"
                      >
                        <p className="text-sm font-semibold text-[#12102B] truncate">{g.name}</p>
                        <p className="text-xs text-[#5D5878] font-money tabular-nums">
                          {g.goal.deadline} · {g.goal.currency}
                        </p>
                      </button>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-money font-semibold tabular-nums shrink-0 ${
                          g.isExpired
                            ? 'bg-[#FEECEE] text-[#B4232C]'
                            : g.daysRemaining <= 14
                              ? 'bg-[#FEF6DF] text-[#855C00]'
                              : 'bg-[#E7FBF4] text-[#0E5F44]'
                        }`}
                      >
                        {g.isExpired ? 'Overdue' : `${g.daysRemaining}d left`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      ) : null}

      {/* Recent Contributions Table */}
      {!isBrandNewDashboard ? (
        <section className="penny-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#12102B]/10 px-6 py-4">
            <h2 className="font-display text-base font-bold text-[#12102B]">Recent activity</h2>
            <button
              type="button"
              onClick={onOpenContributions}
              className="text-xs font-semibold text-[#D94682] hover:underline whitespace-nowrap"
            >
              View ledger
            </button>
          </div>

          {recentContributions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No deposits yet"
                description="Open any savings room to record your first contribution."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#12102B]/10 bg-[#FFF8F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                  <tr>
                    <th className="px-6 py-3">Member</th>
                    <th className="px-6 py-3">Goal</th>
                    <th className="px-6 py-3">Note</th>
                    <th className="px-6 py-3">Date</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#12102B]/8">
                  {recentContributions.slice(0, 6).map((c) => {
                    const rowCurrency = c.currency ?? 'INR';
                    return (
                      <tr key={c.id} className="hover:bg-[#FFF8F0]/60 transition-colors">
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2.5">
                            <AvatarBadge name={c.username} avatar={c.userAvatar} size="xs" />
                            <span className="font-medium text-[#12102B] whitespace-nowrap">{c.username}</span>
                          </div>
                        </td>
                        <td className="px-6 py-3 text-[#363254] whitespace-nowrap">{c.groupName}</td>
                        <td className="px-6 py-3 text-[#5D5878] max-w-[200px] truncate">{c.description}</td>
                        <td className="px-6 py-3 font-money text-xs text-[#5D5878] tabular-nums whitespace-nowrap">
                          {c.recordedDate}
                        </td>
                        <td className="px-6 py-3 text-xs font-medium capitalize whitespace-nowrap">
                          <span
                            className={
                              c.status === 'verified'
                                ? 'text-[#0E7A55] dark:text-[#6EE7C0]'
                                : c.status === 'cancelled'
                                  ? 'text-[#B4232C] dark:text-[#FCA5A5]'
                                  : 'text-[#5D5878]'
                            }
                          >
                            {c.status}
                          </span>
                        </td>
                        <td
                          className={`px-6 py-3 text-right font-money font-semibold tabular-nums whitespace-nowrap ${
                            c.status === 'cancelled' ? 'text-[#5D5878] line-through' : 'text-[#12102B]'
                          }`}
                        >
                          {formatMoney(c.amount, rowCurrency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
