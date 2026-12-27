import { calculateSmartGoal, formatDateUTC } from './calculator.ts';
import {
  ceilToCurrencyUnit,
  getCurrencyConfig,
  roundToCurrencyUnit,
  type CurrencyCode,
} from '../shared/currencies.ts';
import type { GoalCategory } from '../shared/types.ts';

export type PiggyMood = 'chill' | 'focused' | 'sweating';

export interface PlaygroundGoalPreset {
  id: 'trip' | 'phone' | 'concert' | 'gift' | 'custom';
  label: string;
  defaultName: string;
  suggestedAmount: number;
  category: GoalCategory;
}

export const PLAYGROUND_PRESETS: PlaygroundGoalPreset[] = [
  { id: 'trip', label: 'Trip', defaultName: 'Weekend Getaway', suggestedAmount: 35000, category: 'Travel' },
  { id: 'phone', label: 'Phone', defaultName: 'New Smartphone', suggestedAmount: 60000, category: 'Gadgets' },
  { id: 'concert', label: 'Concert', defaultName: 'Festival Passes', suggestedAmount: 15000, category: 'Events' },
  { id: 'gift', label: 'Gift', defaultName: 'Group Gift Box', suggestedAmount: 10000, category: 'Gifts' },
  { id: 'custom', label: 'Custom', defaultName: 'Shared Savings Goal', suggestedAmount: 25000, category: 'Other' },
];

export interface PlaygroundFriend {
  id: string;
  name: string;
  email?: string;
  avatar: string;
  customShare?: number;
}

export interface PlaygroundReceipt {
  currency: CurrencyCode;
  targetAmount: number;
  savedAmount: number;
  friends: number;
  daysLeft: number;
  deadlineDate: string;
  percentComplete: number;
  perPersonTotal: number;
  perPersonLeft: number;
  dailyEach: number;
  weeklyEach: number;
  monthlyEach: number;
  mood: PiggyMood;
  moodLabel: string;
}

export function getPiggyMood(
  dailyEach: number,
  currency: CurrencyCode = 'INR',
): { mood: PiggyMood; moodLabel: string } {
  const cfg = getCurrencyConfig(currency);
  if (dailyEach <= cfg.moodChillMaxDaily) {
    return { mood: 'chill', moodLabel: 'Comfortable pace' };
  }
  if (dailyEach <= cfg.moodFocusedMaxDaily) {
    return { mood: 'focused', moodLabel: 'Focused pace' };
  }
  return { mood: 'sweating', moodLabel: 'Stretch pace — add time or friends' };
}

/**
 * Pure multi-currency calculator backing the interactive Playground.
 * Rounds pace figures UP to the currency's smallest unit (₹1, ¥1, $0.01, €0.01, etc.).
 * INR check: target ₹35,000, 5 friends, ₹10,000 saved, 40 days -> ₹5,000 left each & ₹125/day each.
 */
export function computePlaygroundReceipt(input: {
  currency?: CurrencyCode;
  targetAmount: number;
  savedAmount: number;
  friends: number;
  daysLeft: number;
  referenceDate?: string;
}): PlaygroundReceipt {
  const cfg = getCurrencyConfig(input.currency);
  const currency = cfg.code;
  const target = Math.max(cfg.minTarget, roundToCurrencyUnit(input.targetAmount, currency));
  const friends = Math.max(1, Math.min(20, Math.round(input.friends)));
  const saved = Math.max(0, Math.min(target, roundToCurrencyUnit(input.savedAmount, currency)));
  const days = Math.max(1, Math.min(365, Math.round(input.daysLeft)));

  const base = input.referenceDate ? new Date(`${input.referenceDate}T00:00:00Z`) : new Date();
  const baseUtc = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  const deadlineObj = new Date(baseUtc.getTime() + days * 24 * 60 * 60 * 1000);
  const deadlineDate = formatDateUTC(deadlineObj);

  const perMemberSaved = roundToCurrencyUnit(saved / friends, currency);
  const calc = calculateSmartGoal({
    currency,
    targetAmount: target,
    deadline: deadlineDate,
    contributionType: 'Equal',
    referenceDate: formatDateUTC(baseUtc),
    members: Array.from({ length: friends }, (_, i) => ({
      userId: i + 1,
      username: `Friend ${i + 1}`,
      individualTarget: 0,
      contributed:
        i === friends - 1
          ? Math.max(0, roundToCurrencyUnit(saved - perMemberSaved * (friends - 1), currency))
          : perMemberSaved,
    })),
  });

  const remainingTotal = Math.max(0, roundToCurrencyUnit(target - saved, currency));
  const perPersonTotal = ceilToCurrencyUnit(target / friends, currency);
  const perPersonLeft = ceilToCurrencyUnit(remainingTotal / friends, currency);
  const dailyEach = remainingTotal === 0 ? 0 : ceilToCurrencyUnit(perPersonLeft / days, currency);
  const weeklyEach =
    remainingTotal === 0
      ? 0
      : days <= 7
        ? perPersonLeft
        : ceilToCurrencyUnit((perPersonLeft / days) * 7, currency);
  const monthlyEach =
    remainingTotal === 0
      ? 0
      : days <= 30
        ? perPersonLeft
        : ceilToCurrencyUnit((perPersonLeft / days) * 30, currency);

  const { mood, moodLabel } = getPiggyMood(dailyEach, currency);

  return {
    currency,
    targetAmount: target,
    savedAmount: saved,
    friends,
    daysLeft: days,
    deadlineDate,
    percentComplete: calc.percentComplete,
    perPersonTotal,
    perPersonLeft,
    dailyEach,
    weeklyEach,
    monthlyEach,
    mood,
    moodLabel,
  };
}

export interface GoalDraftPrefill {
  name: string;
  category: GoalCategory;
  currency: CurrencyCode;
  targetAmount: number;
  expectedMembers: number;
  deadline: string;
  friends?: PlaygroundFriend[];
}
