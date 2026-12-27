import type { GoalCategory } from './types.ts';

export interface CategoryAccent {
  label: string;
  hex: string;
  softBg: string;
  darkText: string;
  badgeClass: string;
  ringColor: string;
  barClass: string;
  dotClass: string;
}

/**
 * Distinct accent mapping per goal category.
 * Core palette roles:
 *  - Pink (#FF7AAE): Primary brand actions & active goal highlights
 *  - Gold (#F5B921): Milestones, streaks, rewards & upcoming deadlines
 *  - Mint (#1BC98E): Progress, on-pace health & completed goals
 *  - Grape (#6E52E8): Analytics, insights & solo/tech accents
 */
export const CATEGORY_ACCENTS: Record<GoalCategory, CategoryAccent> = {
  Travel: {
    label: 'Travel',
    hex: '#1BC98E',
    softBg: '#E7FBF4',
    darkText: '#0E5F44',
    badgeClass: 'bg-[#E7FBF4] text-[#0E5F44] border-[#1BC98E]/35 dark:bg-[#1BC98E]/18 dark:text-[#6EE7C0] dark:border-[#1BC98E]/30',
    ringColor: '#1BC98E',
    barClass: 'bg-[#1BC98E]',
    dotClass: 'bg-[#1BC98E]',
  },
  Gadgets: {
    label: 'Gadgets',
    hex: '#6E52E8',
    softBg: '#F0ECFE',
    darkText: '#3E279F',
    badgeClass: 'bg-[#F0ECFE] text-[#3E279F] border-[#6E52E8]/30 dark:bg-[#6E52E8]/22 dark:text-[#C4B5FD] dark:border-[#6E52E8]/35',
    ringColor: '#6E52E8',
    barClass: 'bg-[#6E52E8]',
    dotClass: 'bg-[#6E52E8]',
  },
  Events: {
    label: 'Events',
    hex: '#FF7AAE',
    softBg: '#FFF0F6',
    darkText: '#A8265C',
    badgeClass: 'bg-[#FFF0F6] text-[#A8265C] border-[#FF7AAE]/40 dark:bg-[#FF7AAE]/18 dark:text-[#FFB3D1] dark:border-[#FF7AAE]/35',
    ringColor: '#FF7AAE',
    barClass: 'bg-[#FF7AAE]',
    dotClass: 'bg-[#FF7AAE]',
  },
  Gifts: {
    label: 'Gifts',
    hex: '#F5B921',
    softBg: '#FEF6DF',
    darkText: '#855C00',
    badgeClass: 'bg-[#FEF6DF] text-[#855C00] border-[#F5B921]/45 dark:bg-[#F5B921]/18 dark:text-[#FDE08D] dark:border-[#F5B921]/30',
    ringColor: '#F5B921',
    barClass: 'bg-[#F5B921]',
    dotClass: 'bg-[#F5B921]',
  },
  Education: {
    label: 'Education',
    hex: '#4F46E5',
    softBg: '#EEF2FF',
    darkText: '#312E81',
    badgeClass: 'bg-[#EEF2FF] text-[#312E81] border-[#4F46E5]/30 dark:bg-[#4F46E5]/22 dark:text-[#A5B4FC] dark:border-[#4F46E5]/35',
    ringColor: '#4F46E5',
    barClass: 'bg-[#4F46E5]',
    dotClass: 'bg-[#4F46E5]',
  },
  Other: {
    label: 'Other',
    hex: '#6E52E8',
    softBg: '#F4EFE8',
    darkText: '#363254',
    badgeClass: 'bg-[#F4EFE8] text-[#363254] border-[#12102B]/15 dark:bg-white/10 dark:text-[#E5E0F5] dark:border-white/15',
    ringColor: '#FF7AAE',
    barClass: 'bg-[#FF7AAE]',
    dotClass: 'bg-[#6E52E8]',
  },
};

const EMERGENCY_ACCENT: CategoryAccent = {
  label: 'Emergency',
  hex: '#E5484D',
  softBg: '#FEECEE',
  darkText: '#9E1F24',
  badgeClass: 'bg-[#FEECEE] text-[#9E1F24] border-[#E5484D]/30 dark:bg-[#E5484D]/20 dark:text-[#FCA5A5] dark:border-[#E5484D]/35',
  ringColor: '#E5484D',
  barClass: 'bg-[#E5484D]',
  dotClass: 'bg-[#E5484D]',
};

export function getCategoryAccent(category: GoalCategory | string): CategoryAccent {
  if (category === 'Emergency') return EMERGENCY_ACCENT;
  return CATEGORY_ACCENTS[category as GoalCategory] ?? CATEGORY_ACCENTS.Other;
}
