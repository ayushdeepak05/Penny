import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  BarChart3,
  Bell,
  CheckCircle2,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  RotateCcw,
  Sun,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, setInMemoryAuthToken } from './lib/api.ts';
import { isSoundMuted, setSoundMuted } from './lib/coinAudio.ts';
import { useTheme } from './lib/theme.ts';
import { logOutFirebase } from './lib/firebase.ts';
import type { DashboardPayload, GroupDetail, UserProfile } from './shared/types.ts';
import { formatMoney, type CurrencyCode } from './shared/currencies.ts';
import { IntroScreen } from './components/piggy/IntroScreen.tsx';
import { MarketingSite } from './components/marketing/MarketingSite.tsx';
import type { GoalDraftPrefill } from './utils/playgroundMath.ts';
import { AuthView } from './components/AuthView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { PersonalBanksView } from './components/PersonalBanksView.tsx';
import { GroupRoomView } from './components/GroupRoomView.tsx';
import { GroupSettingsView } from './components/GroupSettingsView.tsx';
import { CreateGoalModal } from './components/CreateGoalModal.tsx';
import { CreatePersonalBankModal } from './components/CreatePersonalBankModal.tsx';
import { JoinGroupModal } from './components/JoinGroupModal.tsx';
import { ContributionsView } from './components/ContributionsView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { NotificationsView } from './components/NotificationsView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { AvatarBadge, PennyWordmark } from './components/ui/Primitives.tsx';
import { CurrencyPicker } from './components/ui/CurrencyPicker.tsx';
import { QuickAddFab, type QuickAddSavedResult } from './components/ui/QuickAddFab.tsx';
import { DashboardSkeleton, GroupRoomSkeleton } from './components/ui/Skeletons.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/ui/PWAInstallButton.tsx';

type AppRoute =
  | { view: 'dashboard' }
  | { view: 'personal' }
  | { view: 'group'; groupId: number }
  | { view: 'group-settings'; groupId: number }
  | { view: 'contributions' }
  | { view: 'analytics' }
  | { view: 'notifications' }
  | { view: 'profile' };

const INTRO_SESSION_KEY = 'penny_intro_seen_v2';
const GOAL_PREFILL_KEY = 'penny_goal_prefill_v1';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null);
  const [goalPrefill, setGoalPrefill] = useState<GoalDraftPrefill | null>(() => {
    try {
      const raw = sessionStorage.getItem(GOAL_PREFILL_KEY);
      return raw ? (JSON.parse(raw) as GoalDraftPrefill) : null;
    } catch {
      return null;
    }
  });

  const [showIntro, setShowIntro] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' || params.get('skipIntro') === '1') return false;
      return sessionStorage.getItem(INTRO_SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const [route, setRoute] = useState<AppRoute>({ view: 'dashboard' });
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [activeGroup, setActiveGroup] = useState<GroupDetail | null>(null);
  const [groupLoading, setGroupLoading] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createPersonalOpen, setCreatePersonalOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // First-time currency onboarding (e.g. Google sign-in users who haven't chosen a currency yet)
  const [onboardingCurrency, setOnboardingCurrency] = useState<CurrencyCode>('INR');
  const [savingCurrency, setSavingCurrency] = useState(false);

  const [muted, setMuted] = useState(() => isSoundMuted());
  const { isDark, toggleTheme } = useTheme();
  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'error';
    undoContributionId?: number | null;
    undoGroupId?: number;
  } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.undoContributionId ? 7000 : 4000;
    const id = window.setTimeout(() => setToast(null), ms);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleQuickAddSaved = (res: QuickAddSavedResult) => {
    if (activeGroup && activeGroup.id === res.group.id) {
      setActiveGroup(res.group);
    }
    void refreshDashboard();
    setToast({
      message: `Added ${formatMoney(res.amount, res.currency)} to ${res.groupName}.`,
      tone: 'success',
      undoContributionId: res.contributionId,
      undoGroupId: res.group.id,
    });
  };

  const handleUndoToast = async () => {
    if (!toast?.undoContributionId) return;
    setUndoBusy(true);
    try {
      const updated = await api.updateContribution(toast.undoContributionId, { status: 'cancelled' });
      if (activeGroup && activeGroup.id === updated.group.id) {
        setActiveGroup(updated.group);
      }
      void refreshDashboard();
      setToast({ message: 'Deposit undone.', tone: 'success' });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Unable to undo deposit.',
        tone: 'error',
      });
    } finally {
      setUndoBusy(false);
    }
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const finishIntro = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setShowIntro(false);
  }, []);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await api.getDashboard();
      setDashboard(data);
      setUser(data.user);
      setAppError(null);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Unable to refresh dashboard.');
    }
  }, []);

  const openGroupRoom = useCallback(async (groupId: number, settings = false) => {
    setMobileNavOpen(false);
    setGroupLoading(true);
    setAppError(null);
    setRoute(settings ? { view: 'group-settings', groupId } : { view: 'group', groupId });
    try {
      const res = await api.getGroupDetail(groupId);
      setActiveGroup(res.group);
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Unable to load savings group.');
      setRoute({ view: 'dashboard' });
    } finally {
      setGroupLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const inviteParam = params.get('invite');
    const autostart = params.get('autostart') === '1';

    if (inviteParam) {
      setPendingInviteCode(inviteParam.toUpperCase().trim());
    }

    api
      .getSession()
      .then(async (res) => {
        if (!active) return;
        if (!res.user) {
          if (autostart) {
            try {
              const demo = await api.demoLogin('aarav@penny.demo');
              setInMemoryAuthToken(demo.token);
              setUser(demo.user);
              setOnboardingCurrency(demo.user.defaultCurrency || 'INR');
              const dash = await api.getDashboard();
              if (!active) return;
              setDashboard(dash);
            } catch {
              // Ignore autostart fallback error
            }
          }
          return;
        }
        setUser(res.user);
        setOnboardingCurrency(res.user.defaultCurrency || 'INR');
        setShowIntro(false);
        const dash = await api.getDashboard();
        if (!active) return;
        setDashboard(dash);

        if (inviteParam) {
          try {
            const joined = await api.joinGroup(inviteParam);
            if (!active) return;
            setActiveGroup(joined.group);
            setRoute({ view: 'group', groupId: joined.group.id });
            setPendingInviteCode(null);
            void refreshDashboard();
          } catch {
            // Leave dashboard open if invite code invalid
          }
        }
      })
      .catch(() => {
        // Silent boot error fallback
      })
      .finally(() => {
        if (active) setBooting(false);
      });

    return () => {
      active = false;
    };
  }, [refreshDashboard]);

  const handleStartGoalFromPlayground = (draft: GoalDraftPrefill) => {
    setGoalPrefill(draft);
    try {
      sessionStorage.setItem(GOAL_PREFILL_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage errors
    }
    setAuthMode('signup');
  };

  const handleAuthenticated = async (authedUser: UserProfile, inviteCode?: string | null) => {
    setUser(authedUser);
    setOnboardingCurrency(authedUser.defaultCurrency || 'INR');
    setAuthMode(null);
    const dash = await api.getDashboard();
    setDashboard(dash);

    if (inviteCode) {
      try {
        const joined = await api.joinGroup(inviteCode);
        setActiveGroup(joined.group);
        setRoute({ view: 'group', groupId: joined.group.id });
        setPendingInviteCode(null);
        await refreshDashboard();
        return;
      } catch {
        setAppError(`Could not join invite code "${inviteCode}". You can try again from the dashboard.`);
        setPendingInviteCode(null);
      }
    }
    setRoute({ view: 'dashboard' });
    if (goalPrefill) {
      setCreateModalOpen(true);
    }
  };

  const handleConfirmOnboardingCurrency = async () => {
    setSavingCurrency(true);
    try {
      const res = await api.updateProfile({ defaultCurrency: onboardingCurrency });
      setUser(res.user);
      setDashboard((prev) => (prev ? { ...prev, user: res.user } : prev));
      void refreshDashboard();
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Unable to save default currency.');
    } finally {
      setSavingCurrency(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      await logOutFirebase().catch(() => undefined);
    } finally {
      setInMemoryAuthToken(null);
      setUser(null);
      setDashboard(null);
      setActiveGroup(null);
      setAuthMode(null);
      setRoute({ view: 'dashboard' });
    }
  };

  const handleGroupCreated = (group: GroupDetail) => {
    setCreateModalOpen(false);
    setCreatePersonalOpen(false);
    setGoalPrefill(null);
    try {
      sessionStorage.removeItem(GOAL_PREFILL_KEY);
    } catch {
      // Ignore storage errors
    }
    setActiveGroup(group);
    setRoute({ view: 'group', groupId: group.id });
    void refreshDashboard();
  };

  const handleGroupJoined = (group: GroupDetail) => {
    setJoinModalOpen(false);
    setActiveGroup(group);
    setRoute({ view: 'group', groupId: group.id });
    void refreshDashboard();
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFF8F0]">
        <div className="text-center space-y-2.5">
          <PennyWordmark />
          <p className="text-xs font-medium text-[#5D5878]">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (authMode) {
      return (
        <AuthView
          initialMode={authMode}
          pendingInviteCode={pendingInviteCode}
          onAuthenticated={handleAuthenticated}
          onBack={() => setAuthMode(null)}
        />
      );
    }
    return (
      <>
        <AnimatePresence>
          {showIntro ? <IntroScreen key="penny-intro" onComplete={finishIntro} /> : null}
        </AnimatePresence>
        <MarketingSite
          onSignIn={(mode = 'login') => setAuthMode(mode)}
          onStartGoal={handleStartGoalFromPlayground}
        />
      </>
    );
  }

  const sharedGroups = (dashboard?.groups ?? []).filter((g) => !g.goal.isPersonal);
  const personalBanks = (dashboard?.groups ?? []).filter((g) => g.goal.isPersonal);

  const navItems: {
    id: AppRoute['view'];
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'personal', label: 'Personal', icon: PiggyBank },
    { id: 'contributions', label: 'Ledger', icon: Receipt },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    {
      id: 'notifications',
      label: 'Alerts',
      icon: Bell,
      badge: dashboard?.unreadNotifications ?? 0,
    },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const isNavActive = (id: AppRoute['view']) => {
    if (route.view === 'group' || route.view === 'group-settings') {
      return activeGroup?.goal.isPersonal ? id === 'personal' : id === 'dashboard';
    }
    return route.view === id;
  };

  const pageTitle =
    route.view === 'dashboard'
      ? 'Dashboard'
      : route.view === 'personal'
        ? 'Personal goals'
        : route.view === 'group'
          ? activeGroup?.name ?? 'Savings room'
          : route.view === 'group-settings'
            ? `${activeGroup?.name ?? 'Goal'} / Settings`
            : route.view === 'contributions'
              ? 'Ledger'
              : route.view === 'analytics'
                ? 'Analytics'
                : route.view === 'notifications'
                  ? 'Notifications'
                  : 'Profile';

  return (
    <div className="min-h-screen bg-[#FFF8F0] bg-grain text-[#12102B] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#12102B]/10 bg-white z-20">
        <div className="flex h-16 items-center px-6 border-b border-[#12102B]/10">
          <button
            type="button"
            onClick={() => {
              setRoute({ view: 'dashboard' });
              void refreshDashboard();
            }}
          >
            <PennyWordmark />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRoute({ view: item.id } as AppRoute);
                  if (item.id === 'dashboard') void refreshDashboard();
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#12102B] text-[#FFF8F0]'
                    : 'text-[#5D5878] hover:bg-[#FFF8F0] hover:text-[#12102B]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" strokeWidth={1.9} />
                  <span>{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span
                    className={`font-money text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                      active ? 'bg-[#FF7AAE] text-[#12102B]' : 'bg-[#FFF0F6] text-[#D94682]'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          {personalBanks.length > 0 ? (
            <div className="pt-6">
              <div className="flex items-center justify-between px-3 mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                  Personal
                </span>
                <button
                  type="button"
                  onClick={() => setCreatePersonalOpen(true)}
                  className="text-[11px] font-semibold text-[#D94682] hover:underline"
                >
                  + New
                </button>
              </div>
              <div className="space-y-0.5">
                {personalBanks.map((b) => {
                  const selected =
                    (route.view === 'group' || route.view === 'group-settings') &&
                    route.groupId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => void openGroupRoom(b.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[#FFF0F6] text-[#12102B] font-semibold'
                          : 'text-[#5D5878] hover:bg-[#FFF8F0] hover:text-[#12102B]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Lock className="h-3 w-3 shrink-0 opacity-65" />
                        <span className="truncate">{b.name}</span>
                      </span>
                      <span className="font-money tabular-nums shrink-0 ml-2 text-[11px]">
                        {Math.round(b.percentComplete)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {sharedGroups.length > 0 ? (
            <div className="pt-6">
              <div className="flex items-center justify-between px-3 mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                  Groups
                </span>
                <button
                  type="button"
                  onClick={() => setJoinModalOpen(true)}
                  className="text-[11px] font-semibold text-[#D94682] hover:underline"
                >
                  Join
                </button>
              </div>
              <div className="space-y-0.5">
                {sharedGroups.map((g) => {
                  const selected =
                    (route.view === 'group' || route.view === 'group-settings') &&
                    route.groupId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => void openGroupRoom(g.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[#FFF0F6] text-[#12102B] font-semibold'
                          : 'text-[#5D5878] hover:bg-[#FFF8F0] hover:text-[#12102B]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Users className="h-3 w-3 shrink-0 opacity-65" />
                        <span className="truncate">{g.name}</span>
                      </span>
                      <span className="font-money tabular-nums shrink-0 ml-2 text-[11px]">
                        {Math.round(g.percentComplete)}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </nav>

        <div className="border-t border-[#12102B]/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setRoute({ view: 'profile' })}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <AvatarBadge name={user.username} avatar={user.avatar} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#12102B] truncate">{user.username}</p>
                <p className="text-[11px] text-[#5D5878] truncate">
                  {user.defaultCurrency} · {user.email}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg border border-[#12102B]/15 bg-white p-1.5 text-[#5D5878] hover:border-[#E5484D]/40 hover:text-[#B4232C] transition-colors shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2.5">
            <PWAInstallButton compact />
          </div>
          <p className="mt-2.5 text-[10px] text-[#5D5878]/80">
            Motion inspired by{' '}
            <a
              href="https://skiper-ui.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-[#FF7AAE]/60 hover:text-[#12102B]"
            >
              Skiper UI
            </a>
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#12102B]/45 backdrop-blur-xs" onClick={() => setMobileNavOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 border-r border-[#12102B]/12 bg-white shadow-xl flex flex-col">
            <div className="flex h-14 items-center justify-between px-5 border-b border-[#12102B]/10">
              <PennyWordmark />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FFF8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setRoute({ view: item.id } as AppRoute);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active ? 'bg-[#12102B] text-[#FFF8F0]' : 'text-[#5D5878]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="font-money text-xs font-semibold">{item.badge}</span>
                    ) : null}
                  </button>
                );
              })}

              {personalBanks.length > 0 ? (
                <div className="pt-5">
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#5D5878] mb-2">
                    Personal
                  </p>
                  {personalBanks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => void openGroupRoom(b.id)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#363254] hover:bg-[#FFF8F0]"
                    >
                      <span className="truncate">{b.name}</span>
                      <span className="font-money">{Math.round(b.percentComplete)}%</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {sharedGroups.length > 0 ? (
                <div className="pt-5">
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#5D5878] mb-2">
                    Groups
                  </p>
                  {sharedGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => void openGroupRoom(g.id)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#363254] hover:bg-[#FFF8F0]"
                    >
                      <span className="truncate">{g.name}</span>
                      <span className="font-money">{Math.round(g.percentComplete)}%</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </nav>
            <div className="border-t border-[#12102B]/10 p-4 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#12102B] truncate">{user.username}</span>
              <button type="button" onClick={handleLogout} className="text-xs font-semibold text-[#B4232C]">
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b border-[#12102B]/10 bg-[#FFF8F0]/92 px-4 backdrop-blur-md sm:px-6 lg:h-16 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-[#12102B]/15 bg-white p-1.5 text-[#12102B] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <p className="font-display text-base font-bold text-[#12102B] truncate">{pageTitle}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#12102B]/12 bg-white text-[#12102B] hover:border-[#FF7AAE] transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4 text-[#FFC83D]" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={muted ? 'Unmute coin sound' : 'Mute coin sound'}
              title={muted ? 'Unmute coin sound' : 'Mute coin sound'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#12102B]/12 bg-white text-[#12102B] hover:border-[#FF7AAE] transition-colors"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            {route.view !== 'dashboard' && route.view !== 'personal' ? (
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="penny-btn penny-btn-ink inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>New goal</span>
              </button>
            ) : null}
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
          {appError ? (
            <div role="alert" className="mb-6 rounded-xl border border-[#E5484D]/25 bg-[#FEECEE] px-4 py-3 text-sm font-medium text-[#B4232C]">
              {appError}
            </div>
          ) : null}

          {route.view === 'dashboard' && dashboard ? (
            <DashboardView
              data={dashboard}
              onOpenGroup={(gid) => void openGroupRoom(gid)}
              onOpenCreate={() => setCreateModalOpen(true)}
              onStartTemplate={(draft) => {
                setGoalPrefill(draft);
                setCreateModalOpen(true);
              }}
              onOpenJoin={() => setJoinModalOpen(true)}
              onOpenContributions={() => setRoute({ view: 'contributions' })}
              onOpenAnalytics={() => setRoute({ view: 'analytics' })}
              onOpenPersonalBanks={() => setRoute({ view: 'personal' })}
              onOpenCreatePersonal={() => setCreatePersonalOpen(true)}
            />
          ) : null}

          {route.view === 'dashboard' && !dashboard ? (
            <DashboardSkeleton />
          ) : null}

          {route.view === 'personal' ? (
            <PersonalBanksView
              banks={personalBanks}
              onOpenBank={(bid) => void openGroupRoom(bid)}
              onOpenCreatePersonal={() => setCreatePersonalOpen(true)}
            />
          ) : null}

          {route.view === 'group' ? (
            groupLoading || !activeGroup ? (
              <GroupRoomSkeleton />
            ) : (
              <GroupRoomView
                group={activeGroup}
                currentUser={user}
                onGroupUpdated={(g) => {
                  setActiveGroup(g);
                  void refreshDashboard();
                }}
                onBack={() => {
                  setRoute(activeGroup.goal.isPersonal ? { view: 'personal' } : { view: 'dashboard' });
                  void refreshDashboard();
                }}
                onOpenSettings={() => setRoute({ view: 'group-settings', groupId: activeGroup.id })}
              />
            )
          ) : null}

          {route.view === 'group-settings' && activeGroup ? (
            <GroupSettingsView
              group={activeGroup}
              currentUser={user}
              onBack={() => setRoute({ view: 'group', groupId: activeGroup.id })}
              onGroupUpdated={(g) => {
                setActiveGroup(g);
                void refreshDashboard();
              }}
              onGroupLeftOrDeleted={() => {
                const wasPersonal = Boolean(activeGroup.goal.isPersonal);
                setActiveGroup(null);
                setRoute(wasPersonal ? { view: 'personal' } : { view: 'dashboard' });
                void refreshDashboard();
              }}
            />
          ) : null}

          {route.view === 'contributions' ? (
            <ContributionsView
              groups={dashboard?.groups ?? []}
              onOpenGroup={(gid) => void openGroupRoom(gid)}
              onRefreshDashboard={() => void refreshDashboard()}
            />
          ) : null}

          {route.view === 'analytics' ? (
            <AnalyticsView
              currentUser={user}
              onOpenGroup={(gid) => void openGroupRoom(gid)}
              onOpenCreate={() => setCreateModalOpen(true)}
            />
          ) : null}

          {route.view === 'notifications' ? (
            <NotificationsView
              onOpenGroup={(gid) => void openGroupRoom(gid)}
              onUpdatedCount={(unread) =>
                setDashboard((prev) => (prev ? { ...prev, unreadNotifications: unread } : prev))
              }
            />
          ) : null}

          {route.view === 'profile' ? (
            <ProfileView
              user={user}
              onUserUpdated={(updated) => {
                setUser(updated);
                setDashboard((prev) => (prev ? { ...prev, user: updated } : prev));
              }}
              onSwitchAccount={(switched) => {
                setUser(switched);
                setOnboardingCurrency(switched.defaultCurrency || 'INR');
                setActiveGroup(null);
                setRoute({ view: 'dashboard' });
                void refreshDashboard();
              }}
            />
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[#12102B]/10 bg-white/95 px-2 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
      >
        {[
          { id: 'dashboard' as const, label: 'Home', icon: LayoutDashboard },
          { id: 'personal' as const, label: 'Solo', icon: PiggyBank },
          { id: 'contributions' as const, label: 'Ledger', icon: Receipt },
          { id: 'analytics' as const, label: 'Stats', icon: BarChart3 },
          { id: 'profile' as const, label: 'You', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = isNavActive(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRoute({ view: tab.id });
                if (tab.id === 'dashboard') void refreshDashboard();
              }}
              className={`flex flex-col items-center justify-center rounded-xl px-3 py-1.5 text-[11px] font-medium transition-colors min-w-[56px] ${
                active ? 'bg-[#FFF0F6] text-[#12102B] font-semibold' : 'text-[#5D5878]'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.8} />
              <span className="mt-0.5">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* First-sign-up currency selection modal (for users who haven't picked one yet) */}
      {user.hasSelectedCurrency === false ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select your default currency"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#12102B]/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#12102B]/15 bg-white p-6 shadow-2xl space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#12102B]">
                Choose your currency
              </h2>
              <p className="mt-1 text-xs text-[#5D5878]">
                Which currency do you mainly save in? You can always change this in Profile or pick a
                different currency per goal.
              </p>
            </div>
            <CurrencyPicker
              value={onboardingCurrency}
              onChange={setOnboardingCurrency}
              label="Primary currency"
            />
            <button
              type="button"
              disabled={savingCurrency}
              onClick={() => void handleConfirmOnboardingCurrency()}
              className="penny-btn penny-btn-ink w-full py-2.5 text-sm"
            >
              {savingCurrency ? 'Saving...' : 'Continue to Penny'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Modals */}
      <CreateGoalModal
        open={createModalOpen}
        defaultCurrency={user.defaultCurrency || 'INR'}
        onClose={() => {
          setCreateModalOpen(false);
          setGoalPrefill(null);
          try {
            sessionStorage.removeItem(GOAL_PREFILL_KEY);
          } catch {
            // Ignore storage errors
          }
        }}
        onCreated={handleGroupCreated}
        prefill={goalPrefill}
      />
      <CreatePersonalBankModal
        open={createPersonalOpen}
        defaultCurrency={user.defaultCurrency || 'INR'}
        onClose={() => setCreatePersonalOpen(false)}
        onCreated={handleGroupCreated}
      />
      <JoinGroupModal
        open={joinModalOpen}
        onClose={() => setJoinModalOpen(false)}
        onJoined={handleGroupJoined}
      />

      {/* Floating Add Money Button */}
      {dashboard && dashboard.groups.length > 0 ? (
        <QuickAddFab
          groups={dashboard.groups}
          activeGroupId={route.view === 'group' ? route.groupId : null}
          onSaved={handleQuickAddSaved}
          onError={(msg) => setToast({ message: msg, tone: 'error' })}
        />
      ) : null}

      {/* Accessible Toast Notification with Undo */}
      {toast ? (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
          className={`fixed bottom-20 left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-2xl lg:bottom-6 ${
            toast.tone === 'error'
              ? 'border-[#E5484D]/35 bg-[#FEECEE] text-[#B4232C]'
              : 'border-[#FFF8F0]/15 bg-[#12102B] text-[#FFF8F0]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 text-xs sm:text-sm font-medium">
            {toast.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1BC98E]" />
            ) : null}
            <span className="truncate">{toast.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {toast.undoContributionId ? (
              <button
                type="button"
                disabled={undoBusy}
                onClick={() => void handleUndoToast()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FF7AAE] px-2.5 py-1 text-xs font-bold text-[#12102B] hover:opacity-90 disabled:opacity-60"
              >
                <RotateCcw className="h-3 w-3" />
                {undoBusy ? 'Undoing...' : 'Undo'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="rounded-lg p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      <OfflineIndicator />
    </div>
  );
}
