import type {
  ContributionFrequency,
  ContributionType,
  ContributionView,
  CoverAttribution,
  CurrencyCode,
  DashboardPayload,
  GoalCategory,
  GoalStatus,
  GroupDetail,
  GroupSummary,
  MemberRole,
  NotificationItem,
  NotificationPrefs,
  UnsplashPhotoOption,
  UserProfile,
} from '../shared/types.ts';

let inMemoryAuthToken: string | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'PennyApp');
  if (inMemoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return data as T;
}

export const api = {
  getDemoAccounts: () =>
    apiRequest<{ accounts: { email: string; username: string; avatar: string }[] }>('/api/auth/demo-accounts'),

  me: () => apiRequest<{ user: UserProfile }>('/api/auth/me'),

  getSession: () => apiRequest<{ user: UserProfile | null }>('/api/auth/session'),

  googleSync: (firebaseIdToken: string) =>
    apiRequest<{ user: UserProfile }>('/api/auth/google-sync', {
      method: 'POST',
      headers: { Authorization: `Bearer ${firebaseIdToken}` },
    }),

  signup: (payload: {
    username: string;
    email: string;
    password: string;
    avatar?: string;
    defaultCurrency?: CurrencyCode;
  }) =>
    apiRequest<{ user: UserProfile; token: string }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{ user: UserProfile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  demoLogin: (email?: string) =>
    apiRequest<{ user: UserProfile; token: string }>('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify(email ? { email } : {}),
    }),

  logout: () => apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  forgotPassword: (email: string) =>
    apiRequest<{ message: string; previewResetCode?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (payload: { token: string; newPassword: string }) =>
    apiRequest<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProfile: (payload: {
    username?: string;
    avatar?: string;
    defaultCurrency?: CurrencyCode;
    hasSelectedCurrency?: boolean;
    notificationPrefs?: NotificationPrefs;
  }) =>
    apiRequest<{ user: UserProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { currentPassword?: string; newPassword: string }) =>
    apiRequest<{ message: string }>('/api/profile/password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDashboard: () => apiRequest<DashboardPayload>('/api/dashboard'),

  getAnalytics: () => apiRequest<{ groups: GroupDetail[] }>('/api/analytics'),

  getGroups: () => apiRequest<{ groups: GroupSummary[] }>('/api/groups'),

  getGroupDetail: (groupId: number) => apiRequest<{ group: GroupDetail }>(`/api/groups/${groupId}`),

  createGroup: (payload: {
    name: string;
    description?: string;
    targetAmount: number;
    currency?: CurrencyCode;
    deadline: string;
    category: GoalCategory;
    contributionType: ContributionType;
    frequency: ContributionFrequency;
    expectedMembers: number;
    coverImage?: string;
    coverAttribution?: CoverAttribution | null;
    invitedEmails?: string[];
    friends?: { name: string; email?: string; avatar?: string; individualTarget?: number }[];
    isPersonal?: boolean;
  }) =>
    apiRequest<{ group: GroupDetail }>('/api/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinGroup: (invitationCode: string) =>
    apiRequest<{ group: GroupDetail; alreadyMember?: boolean }>('/api/groups/join', {
      method: 'POST',
      body: JSON.stringify({ invitationCode }),
    }),

  updateGroup: (
    groupId: number,
    payload: {
      name?: string;
      description?: string;
      coverImage?: string;
      coverAttribution?: CoverAttribution | null;
      targetAmount?: number;
      currency?: CurrencyCode;
      deadline?: string;
      category?: GoalCategory;
      contributionType?: ContributionType;
      frequency?: ContributionFrequency;
      expectedMembers?: number;
      status?: GoalStatus;
    },
  ) =>
    apiRequest<{ group: GroupDetail }>(`/api/groups/${groupId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteGroup: (groupId: number) =>
    apiRequest<{ deleted: boolean }>(`/api/groups/${groupId}`, { method: 'DELETE' }),

  inviteByEmail: (groupId: number, email: string) =>
    apiRequest<{ group: GroupDetail }>(`/api/groups/${groupId}/invitations`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  addGuestFriend: (
    groupId: number,
    payload: { name: string; email?: string; avatar?: string; individualTarget?: number },
  ) =>
    apiRequest<{ group: GroupDetail }>(`/api/groups/${groupId}/guests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMemberById: (
    groupId: number,
    memberId: number,
    payload: {
      role?: Exclude<MemberRole, 'owner'>;
      individualTarget?: number;
      displayName?: string;
      memberEmail?: string;
      avatar?: string;
    },
  ) =>
    apiRequest<{ group: GroupDetail }>(`/api/groups/${groupId}/members-by-id/${memberId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  removeMemberById: (groupId: number, memberId: number) =>
    apiRequest<{ group?: GroupDetail; leftGroup?: boolean }>(
      `/api/groups/${groupId}/members-by-id/${memberId}`,
      { method: 'DELETE' },
    ),

  linkGuestToMember: (groupId: number, guestMemberId: number, targetMemberId: number) =>
    apiRequest<{ group: GroupDetail }>(
      `/api/groups/${groupId}/members-by-id/${guestMemberId}/link`,
      {
        method: 'POST',
        body: JSON.stringify({ targetMemberId }),
      },
    ),

  updateMember: (
    groupId: number,
    memberUserId: number,
    payload: { role?: Exclude<MemberRole, 'owner'>; individualTarget?: number },
  ) =>
    apiRequest<{ group: GroupDetail }>(`/api/groups/${groupId}/members/${memberUserId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  removeMember: (groupId: number, memberUserId: number) =>
    apiRequest<{ group?: GroupDetail; leftGroup?: boolean }>(
      `/api/groups/${groupId}/members/${memberUserId}`,
      { method: 'DELETE' },
    ),

  getContributions: (groupId?: number) =>
    apiRequest<{ contributions: ContributionView[] }>(
      groupId ? `/api/contributions?groupId=${groupId}` : '/api/contributions',
    ),

  addContribution: (
    groupId: number,
    payload: { amount: number; description: string; recordedDate: string; memberId?: number },
  ) =>
    apiRequest<{ group: GroupDetail; contributionId?: number | null }>(`/api/groups/${groupId}/contributions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  nudgeMember: (groupId: number, payload: { memberId: number; message?: string }) =>
    apiRequest<{ ok: boolean; deliveredInApp: boolean }>(`/api/groups/${groupId}/nudge`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateContribution: (
    contributionId: number,
    payload: {
      amount?: number;
      description?: string;
      recordedDate?: string;
      status?: 'recorded' | 'verified' | 'cancelled';
    },
  ) =>
    apiRequest<{ group: GroupDetail }>(`/api/contributions/${contributionId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getNotifications: () => apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),

  markNotificationRead: (id: number) =>
    apiRequest<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: () =>
    apiRequest<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  searchUnsplash: (query: string) =>
    apiRequest<{ configured: boolean; photos: UnsplashPhotoOption[] }>(
      `/api/unsplash/search?q=${encodeURIComponent(query)}`,
    ),

  trackUnsplashDownload: (downloadLocation: string) =>
    apiRequest<{ ok: boolean }>('/api/unsplash/download', {
      method: 'POST',
      body: JSON.stringify({ downloadLocation }),
    }),

  uploadGoalCover: (dataUrl: string) =>
    apiRequest<{ url: string }>('/api/uploads/goal-cover', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),
};
