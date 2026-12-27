import {
  ceilToCurrencyUnit,
  formatMoney,
  getCurrencyConfig,
  roundToCurrencyUnit,
  type CurrencyCode,
} from '../shared/currencies.ts';
import type { ContributionType } from '../shared/types.ts';

export interface MemberCalcInput {
  userId: number; // May represent group_members.id for guest members
  username: string;
  individualTarget: number;
  contributed: number;
}

export interface GoalCalcInput {
  targetAmount: number;
  currency?: CurrencyCode;
  deadline: string; // YYYY-MM-DD
  createdAt?: string; // ISO date or YYYY-MM-DD
  contributionType: ContributionType;
  members: MemberCalcInput[];
  expectedMembers?: number;
  referenceDate?: string; // YYYY-MM-DD override for deterministic testing
}

export interface MemberCalcResult {
  userId: number;
  username: string;
  effectiveTarget: number;
  contributed: number;
  remaining: number;
  percentComplete: number;
  dailyRequired: number;
  weeklyRequired: number;
  monthlyRequired: number;
  isBehindWeekly: boolean;
}

export type ScheduleStatus = 'ahead' | 'on_track' | 'behind' | 'completed' | 'expired';

export interface SmartGoalCalculation {
  currency: CurrencyCode;
  targetAmount: number;
  totalCollected: number;
  remainingAmount: number;
  percentComplete: number;
  activeMemberCount: number;
  effectiveSplitCount: number;
  daysRemaining: number;
  totalDurationDays: number;
  elapsedDays: number;
  expectedPercentByNow: number;
  scheduleDeltaPercent: number;
  scheduleStatus: ScheduleStatus;
  isExpired: boolean;
  isCompleted: boolean;
  groupDailyRequired: number;
  groupWeeklyRequired: number;
  groupMonthlyRequired: number;
  equalMemberTarget: number;
  estimatedCompletionDate: string | null;
  customTargetSum: number;
  customTargetMismatch: number;
  members: MemberCalcResult[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseDateUTC(dateStr: string): Date {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (isoMatch) {
    return new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])));
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

export function formatDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayUTC(referenceDate?: string): Date {
  if (referenceDate) return parseDateUTC(referenceDate);
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function calculateDaysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/**
 * Distributes equal shares in the currency's smallest unit (1 for INR/JPY, 0.01 for USD/EUR/etc.)
 * so the sum of member targets matches targetAmount exactly.
 */
export function distributeEqualTargets(
  targetAmount: number,
  memberCount: number,
  currency: CurrencyCode = 'INR',
): number[] {
  const cfg = getCurrencyConfig(currency);
  const factor = Math.pow(10, cfg.decimals);
  const safeMinor = Math.max(0, Math.round(targetAmount * factor));
  const count = Math.max(1, Math.floor(memberCount));
  const baseMinor = Math.floor(safeMinor / count);
  const remainderMinor = safeMinor - baseMinor * count;
  return Array.from({ length: count }, (_, idx) => {
    const minor = idx < remainderMinor ? baseMinor + 1 : baseMinor;
    return minor / factor;
  });
}

export function calculateSmartGoal(input: GoalCalcInput): SmartGoalCalculation {
  const currency: CurrencyCode = getCurrencyConfig(input.currency).code;
  const targetAmount = Math.max(0, roundToCurrencyUnit(input.targetAmount, currency));
  const today = getTodayUTC(input.referenceDate);
  const deadlineDate = parseDateUTC(input.deadline);
  const createdDate = input.createdAt ? parseDateUTC(input.createdAt) : today;

  const rawDaysRemaining = calculateDaysBetween(today, deadlineDate);
  const isExpired = rawDaysRemaining < 0;
  const daysRemaining = Math.max(0, rawDaysRemaining);

  const rawDuration = calculateDaysBetween(createdDate, deadlineDate);
  const totalDurationDays = Math.max(1, rawDuration);
  const elapsedDays = Math.max(0, Math.min(totalDurationDays, calculateDaysBetween(createdDate, today)));

  const totalCollected = Math.max(
    0,
    roundToCurrencyUnit(
      input.members.reduce((sum, m) => sum + Math.max(0, m.contributed), 0),
      currency,
    ),
  );
  const remainingAmount = Math.max(0, roundToCurrencyUnit(targetAmount - totalCollected, currency));
  const percentComplete =
    targetAmount > 0 ? Math.min(100, Math.round((totalCollected / targetAmount) * 1000) / 10) : 0;
  const isCompleted = targetAmount > 0 && totalCollected + 1e-6 >= targetAmount;

  const activeMemberCount = input.members.length;
  const effectiveSplitCount = Math.max(1, activeMemberCount || input.expectedMembers || 1);
  const equalMemberTarget = ceilToCurrencyUnit(targetAmount / effectiveSplitCount, currency);

  const equalShares = distributeEqualTargets(targetAmount, Math.max(1, activeMemberCount), currency);
  const customTargetSum = roundToCurrencyUnit(
    input.members.reduce((sum, m) => sum + Math.max(0, m.individualTarget), 0),
    currency,
  );
  const customTargetMismatch =
    input.contributionType === 'Custom'
      ? roundToCurrencyUnit(targetAmount - customTargetSum, currency)
      : 0;

  const paceDays = daysRemaining > 0 ? daysRemaining : 1;

  const groupDailyRequired = isCompleted ? 0 : ceilToCurrencyUnit(remainingAmount / paceDays, currency);
  const groupWeeklyRequired = isCompleted
    ? 0
    : daysRemaining <= 7
      ? remainingAmount
      : ceilToCurrencyUnit((remainingAmount / paceDays) * 7, currency);
  const groupMonthlyRequired = isCompleted
    ? 0
    : daysRemaining <= 30
      ? remainingAmount
      : ceilToCurrencyUnit((remainingAmount / paceDays) * 30, currency);

  const expectedPercentByNow =
    totalDurationDays > 0
      ? Math.min(100, Math.round((elapsedDays / totalDurationDays) * 1000) / 10)
      : 0;
  const scheduleDeltaPercent = Math.round((percentComplete - expectedPercentByNow) * 10) / 10;

  let scheduleStatus: ScheduleStatus = 'on_track';
  if (isCompleted) {
    scheduleStatus = 'completed';
  } else if (isExpired) {
    scheduleStatus = 'expired';
  } else if (scheduleDeltaPercent >= 5) {
    scheduleStatus = 'ahead';
  } else if (scheduleDeltaPercent <= -5) {
    scheduleStatus = 'behind';
  } else {
    scheduleStatus = 'on_track';
  }

  let estimatedCompletionDate: string | null = null;
  if (isCompleted) {
    estimatedCompletionDate = formatDateUTC(today);
  } else if (totalCollected > 0 && elapsedDays >= 1) {
    const dailyVelocity = totalCollected / elapsedDays;
    if (dailyVelocity > 0) {
      const daysNeeded = Math.ceil(remainingAmount / dailyVelocity);
      const cappedDays = Math.min(daysNeeded, 3650);
      const projected = new Date(today.getTime() + cappedDays * MS_PER_DAY);
      estimatedCompletionDate = formatDateUTC(projected);
    }
  } else if (!isExpired) {
    estimatedCompletionDate = formatDateUTC(deadlineDate);
  }

  const members: MemberCalcResult[] = input.members.map((m, idx) => {
    const effectiveTarget =
      input.contributionType === 'Custom'
        ? Math.max(0, roundToCurrencyUnit(m.individualTarget, currency))
        : equalShares[idx];

    const contributed = Math.max(0, roundToCurrencyUnit(m.contributed, currency));
    const remaining = Math.max(0, roundToCurrencyUnit(effectiveTarget - contributed, currency));
    const memberPct =
      effectiveTarget > 0
        ? Math.min(100, Math.round((contributed / effectiveTarget) * 1000) / 10)
        : contributed > 0
          ? 100
          : 0;

    const dailyRequired = remaining > 0 ? ceilToCurrencyUnit(remaining / paceDays, currency) : 0;
    const weeklyRequired =
      remaining > 0
        ? daysRemaining <= 7
          ? remaining
          : ceilToCurrencyUnit((remaining / paceDays) * 7, currency)
        : 0;
    const monthlyRequired =
      remaining > 0
        ? daysRemaining <= 30
          ? remaining
          : ceilToCurrencyUnit((remaining / paceDays) * 30, currency)
        : 0;

    const isBehindWeekly =
      !isCompleted && effectiveTarget > 0 && memberPct < expectedPercentByNow - 5;

    return {
      userId: m.userId,
      username: m.username,
      effectiveTarget,
      contributed,
      remaining,
      percentComplete: memberPct,
      dailyRequired,
      weeklyRequired,
      monthlyRequired,
      isBehindWeekly,
    };
  });

  return {
    currency,
    targetAmount,
    totalCollected,
    remainingAmount,
    percentComplete,
    activeMemberCount,
    effectiveSplitCount,
    daysRemaining,
    totalDurationDays,
    elapsedDays,
    expectedPercentByNow,
    scheduleDeltaPercent,
    scheduleStatus,
    isExpired,
    isCompleted,
    groupDailyRequired,
    groupWeeklyRequired,
    groupMonthlyRequired,
    equalMemberTarget,
    estimatedCompletionDate,
    customTargetSum,
    customTargetMismatch,
    members,
  };
}

export interface SmartInsight {
  id: string;
  tone: 'positive' | 'neutral' | 'warning' | 'urgent';
  title: string;
  detail: string;
  groupId?: number;
  groupName?: string;
}

export function generateSmartInsights(
  groups: {
    id: number;
    name: string;
    currency?: CurrencyCode;
    calc: SmartGoalCalculation;
    myUserId?: number;
  }[],
): SmartInsight[] {
  const insights: SmartInsight[] = [];

  for (const g of groups) {
    const c = g.calc;
    const cur: CurrencyCode = g.currency ?? c.currency ?? 'INR';
    const fmt = (val: number) => formatMoney(val, cur);

    if (c.isCompleted) {
      insights.push({
        id: `done-${g.id}`,
        tone: 'positive',
        title: `${g.name} reached 100%`,
        detail: `Collected ${fmt(c.totalCollected)} across ${c.activeMemberCount} members.`,
        groupId: g.id,
        groupName: g.name,
      });
      continue;
    }

    if (c.isExpired) {
      insights.push({
        id: `expired-${g.id}`,
        tone: 'urgent',
        title: `${g.name} deadline has passed`,
        detail: `${fmt(c.remainingAmount)} still remains. Extend the deadline in Group Settings to recalibrate.`,
        groupId: g.id,
        groupName: g.name,
      });
      continue;
    }

    if (c.scheduleStatus === 'ahead') {
      insights.push({
        id: `ahead-${g.id}`,
        tone: 'positive',
        title: `${g.name} is ${Math.abs(Math.round(c.scheduleDeltaPercent))}% ahead of schedule`,
        detail: c.estimatedCompletionDate
          ? `At the current pace, your group can finish by ${c.estimatedCompletionDate}.`
          : `Group savings are tracking comfortably above the target line.`,
        groupId: g.id,
        groupName: g.name,
      });
    } else if (c.scheduleStatus === 'behind') {
      const me = g.myUserId ? c.members.find((m) => m.userId === g.myUserId) : undefined;
      const dailyText =
        me && me.dailyRequired > 0
          ? `Save ${fmt(me.dailyRequired)}/day to hit your share.`
          : `The group needs ${fmt(c.groupDailyRequired)}/day combined.`;
      insights.push({
        id: `behind-${g.id}`,
        tone: 'warning',
        title: `${g.name} is ${Math.abs(Math.round(c.scheduleDeltaPercent))}% behind schedule`,
        detail: dailyText,
        groupId: g.id,
        groupName: g.name,
      });
    }

    const laggingMembers = c.members.filter((m) => m.isBehindWeekly);
    if (laggingMembers.length > 0 && c.daysRemaining > 0) {
      insights.push({
        id: `lag-${g.id}`,
        tone: laggingMembers.length >= 2 ? 'warning' : 'neutral',
        title: `${laggingMembers.length} ${laggingMembers.length === 1 ? 'member is' : 'members are'} behind pace on ${g.name}`,
        detail: `Reminder: weekly pace is ${fmt(ceilToCurrencyUnit(c.groupWeeklyRequired / Math.max(1, c.activeMemberCount), cur))} per person.`,
        groupId: g.id,
        groupName: g.name,
      });
    }

    if (Math.abs(c.customTargetMismatch) > 0.001) {
      insights.push({
        id: `mismatch-${g.id}`,
        tone: 'warning',
        title: `Custom split on ${g.name} has an imbalance`,
        detail:
          c.customTargetMismatch > 0
            ? `${fmt(c.customTargetMismatch)} is unassigned across member targets.`
            : `Assigned member targets exceed the goal by ${fmt(Math.abs(c.customTargetMismatch))}.`,
        groupId: g.id,
        groupName: g.name,
      });
    }

    if (c.daysRemaining <= 14 && c.daysRemaining > 0 && !c.isCompleted) {
      insights.push({
        id: `deadline-${g.id}`,
        tone: 'urgent',
        title: `${g.name} deadline in ${c.daysRemaining} ${c.daysRemaining === 1 ? 'day' : 'days'}`,
        detail: `${fmt(c.remainingAmount)} remaining to reach ${fmt(c.targetAmount)}.`,
        groupId: g.id,
        groupName: g.name,
      });
    }
  }

  if (groups.length === 0) {
    return [
      {
        id: 'empty-no-goals',
        tone: 'neutral',
        title: 'Create your first savings goal',
        detail:
          'Start a shared or personal piggy bank to track milestones, deadlines, and pacing insights.',
      },
    ];
  }

  if (insights.length === 0) {
    const hasActiveGoal = groups.some((g) => !g.calc.isCompleted && !g.calc.isExpired);
    insights.push(
      hasActiveGoal
        ? {
            id: 'default-steady',
            tone: 'neutral',
            title: 'All active goals are right on pace',
            detail: 'Keep recording regular contributions to stay ahead of upcoming deadlines.',
          }
        : {
            id: 'empty-no-active-goals',
            tone: 'neutral',
            title: 'Start your next savings goal',
            detail: 'You have no active goals right now. Create one to keep your savings moving.',
          },
    );
  }

  const order = { urgent: 0, warning: 1, positive: 2, neutral: 3 };
  return insights.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, 6);
}
