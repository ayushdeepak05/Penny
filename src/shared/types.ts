import {
  formatCurrencyAmountCompact,
  formatMoney,
  type CurrencyCode,
} from './currencies.ts';

export type { CurrencyCode };

export type GoalCategory =
  | 'Travel'
  | 'Gadgets'
  | 'Education'
  | 'Events'
  | 'Gifts'
  | 'Other';

export type ContributionType = 'Equal' | 'Custom';

export type ContributionFrequency = 'Daily' | 'Weekly' | 'Monthly' | 'Flexible';

export type GoalStatus = 'Active' | 'Completed' | 'Archived';

export type MemberRole = 'owner' | 'admin' | 'member';

export type ContributionStatus = 'recorded' | 'verified' | 'cancelled';

export type NotificationType =
  | 'join'
  | 'contribution'
  | 'milestone'
  | 'reminder'
  | 'deadline'
  | 'target_change'
  | 'info';

export interface NotificationPrefs {
  memberJoined: boolean;
  newContribution: boolean;
  milestones: boolean;
  weeklyReminder: boolean;
  deadlineAlerts: boolean;
  targetChanges: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  memberJoined: true,
  newContribution: true,
  milestones: true,
  weeklyReminder: true,
  deadlineAlerts: true,
  targetChanges: true,
};

export interface CoverAttribution {
  source: 'unsplash' | 'upload' | 'preset';
  photographerName?: string;
  photographerUrl?: string;
  unsplashUrl?: string;
  downloadLocation?: string;
}

export interface UnsplashPhotoOption {
  id: string;
  thumbUrl: string;
  regularUrl: string;
  alt: string;
  photographerName: string;
  photographerUrl: string;
  unsplashUrl: string;
  downloadLocation: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  username: string;
  email: string;
  avatar: string;
  defaultCurrency: CurrencyCode;
  hasSelectedCurrency?: boolean;
  hasPassword?: boolean;
  authProvider: 'firebase' | 'email';
  notificationPrefs: NotificationPrefs;
  createdAt: string;
}

export interface GroupMemberView {
  id: number; // group_members.id — stable unique key for both registered and guest members
  groupId: number;
  userId: number | null;
  isGuest: boolean;
  username: string;
  email: string;
  avatar: string;
  role: MemberRole;
  individualTarget: number;
  effectiveTarget: number;
  contributed: number;
  remaining: number;
  percentComplete: number;
  joinedAt: string;
}

export interface ContributionView {
  id: number;
  groupId: number;
  groupName?: string;
  currency?: CurrencyCode;
  memberId?: number | null;
  userId: number | null;
  username: string;
  userAvatar: string;
  amount: number;
  description: string;
  recordedDate: string;
  status: ContributionStatus;
  paymentRef: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogView {
  id: number;
  groupId: number;
  userId: number | null;
  username: string;
  action: string;
  createdAt: string;
}

export interface GroupInvitationView {
  id: number;
  groupId: number;
  invitedEmail: string;
  status: 'pending' | 'accepted';
  createdAt: string;
}

export interface GroupSummary {
  id: number;
  name: string;
  description: string;
  creatorId: number;
  invitationCode: string;
  coverImage: string;
  coverAttribution?: CoverAttribution | null;
  createdAt: string;
  goal: {
    id: number;
    targetAmount: number;
    currency: CurrencyCode;
    currencyLocked: boolean;
    deadline: string;
    category: GoalCategory;
    contributionType: ContributionType;
    frequency: ContributionFrequency;
    expectedMembers: number;
    status: GoalStatus;
    isPersonal: boolean;
  };
  myRole: MemberRole;
  memberCount: number;
  memberPreviews?: { id: number; name: string; avatar: string; isGuest: boolean }[];
  totalCollected: number;
  myContributed: number;
  myTarget: number;
  percentComplete: number;
  remainingAmount: number;
  daysRemaining: number;
  isExpired: boolean;
}

export interface GroupDetail extends GroupSummary {
  members: GroupMemberView[];
  contributions: ContributionView[];
  activityLogs: ActivityLogView[];
  invitations: GroupInvitationView[];
}

export interface NotificationItem {
  id: number;
  userId: number;
  groupId: number | null;
  groupName: string | null;
  type: NotificationType;
  message: string;
  readStatus: boolean;
  createdAt: string;
}

export interface DashboardInsightItem {
  id: string;
  tone: 'positive' | 'neutral' | 'warning' | 'urgent';
  title: string;
  detail: string;
  groupId?: number;
  groupName?: string;
}

export interface CurrencyTotalSummary {
  currency: CurrencyCode;
  totalSaved: number;
  totalTarget: number;
  totalMyContributed: number;
  goalCount: number;
  progressPercent: number;
}

export interface DashboardPayload {
  user: UserProfile;
  groups: GroupSummary[];
  recentContributions: ContributionView[];
  unreadNotifications: number;
  smartInsights: DashboardInsightItem[];
  stats: {
    totalGroupSavings: number;
    totalTargetAmount: number;
    totalMyContributed: number;
    activeGoalsCount: number;
    completedGoalsCount: number;
    overallProgressPercent: number;
    primaryCurrency: CurrencyCode;
    currencyTotals: CurrencyTotalSummary[];
  };
}

export const GOAL_CATEGORIES: GoalCategory[] = [
  'Travel',
  'Gadgets',
  'Education',
  'Events',
  'Gifts',
  'Other',
];

export const CONTRIBUTION_FREQUENCIES: ContributionFrequency[] = [
  'Daily',
  'Weekly',
  'Monthly',
  'Flexible',
];

export const COVER_IMAGES: { id: string; label: string; category: GoalCategory; url: string }[] = [
  {
    id: 'travel',
    label: 'Coastal getaway',
    category: 'Travel',
    url: '/src/assets/images/cover_goa_trip_1798303754919.jpg',
  },
  {
    id: 'camera',
    label: 'Camera & gear',
    category: 'Gadgets',
    url: '/src/assets/images/cover_camera_gear_1798303754844.jpg',
  },
  {
    id: 'desk',
    label: 'Studio desk',
    category: 'Education',
    url: '/src/assets/images/cover_home_setup_1798303754796.jpg',
  },
  {
    id: 'dinner',
    label: 'Evening gathering',
    category: 'Events',
    url: '/src/assets/images/cover_weekend_event_1798303756245.jpg',
  },
  {
    id: 'gift',
    label: 'Wrapped gift',
    category: 'Gifts',
    url: '/src/assets/images/cover_gift_box_1798303755153.jpg',
  },
];

export const HERO_IMAGE_URL = '/src/assets/images/hero_penny_group_1798303754122.jpg';

export const AVATAR_PRESETS: { id: string; label: string; bg: string; text: string }[] = [
  { id: 'slate', label: 'Blush', bg: 'bg-[#FDE2ED]', text: 'text-[#12102B]' },
  { id: 'navy', label: 'Ink Navy', bg: 'bg-[#12102B]', text: 'text-[#FFF8F0]' },
  { id: 'mint', label: 'Sage Mint', bg: 'bg-[#D6F5EA]', text: 'text-[#0E513A]' },
  { id: 'violet', label: 'Iris', bg: 'bg-[#E6E0FF]', text: 'text-[#312466]' },
  { id: 'teal', label: 'Amber', bg: 'bg-[#FEF3C7]', text: 'text-[#7A4A06]' },
  { id: 'indigo', label: 'Rose', bg: 'bg-[#FEE2E2]', text: 'text-[#7F1D1D]' },
];

export function getCoverForCategory(category: GoalCategory): string {
  const match = COVER_IMAGES.find((img) => img.category === category);
  return match ? match.url : COVER_IMAGES[0].url;
}

export function formatINR(amount: number, currency: CurrencyCode = 'INR'): string {
  return formatMoney(amount, currency);
}

export function formatCompactINR(amount: number, currency: CurrencyCode = 'INR'): string {
  return formatCurrencyAmountCompact(amount, currency);
}
