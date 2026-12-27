import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
  ArrowRight,
  BellRing,
  CheckCircle2,
  Menu,
  Moon,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PennyWordmark } from '../ui/Primitives.tsx';
import { CoinSweepTransition } from './CoinSweepTransition.tsx';
import { PiggyPlayground } from './PiggyPlayground.tsx';
import { StaticInfoPage, type StaticPageId } from './StaticInfoPages.tsx';
import { CardStackScroll, type StackCardItem } from '../skiper/skiper16.tsx';
import { HeadlineScrollReveal } from '../skiper/skiper31.tsx';
import { isSoundMuted, setSoundMuted } from '../../lib/coinAudio.ts';
import { useTheme } from '../../lib/theme.ts';
import type { GoalDraftPrefill } from '../../utils/playgroundMath.ts';
import { formatMoney } from '../../shared/currencies.ts';

type MarketingPath =
  | '/'
  | '/how-it-works'
  | '/calculator'
  | '/insights'
  | '/about'
  | '/privacy'
  | '/terms'
  | '/contact';

interface MarketingSiteProps {
  onSignIn: (mode?: 'login' | 'signup') => void;
  onStartGoal: (draft: GoalDraftPrefill) => void;
}

const NAV_LINKS: { path: MarketingPath; label: string }[] = [
  { path: '/', label: 'Home' },
  { path: '/how-it-works', label: 'How it works' },
  { path: '/calculator', label: 'Calculator' },
  { path: '/insights', label: 'Insights' },
];

const FOOTER_LINKS: { path: MarketingPath; label: string }[] = [
  { path: '/about', label: 'About' },
  { path: '/privacy', label: 'Privacy' },
  { path: '/terms', label: 'Terms' },
  { path: '/contact', label: 'Contact' },
];

const HOW_IT_WORKS_STACK: StackCardItem[] = [
  {
    id: 'create',
    step: 'Step 01',
    title: 'Set your goal & currency',
    body: 'Choose a name, pick your currency from INR, USD, EUR, GBP, JPY, AED, SGD, AUD, or CAD, and set a cover photo and deadline.',
    note: 'Under 1 min',
    accentBg: 'bg-white',
    icon: <Target className="h-4.5 w-4.5" strokeWidth={1.9} />,
  },
  {
    id: 'invite',
    step: 'Step 02',
    title: 'Add friends by name or invite link',
    body: 'Include friends immediately without requiring an account. Link their guest profile once they join so no contribution history is lost.',
    note: 'Flexible splits',
    accentBg: 'bg-[#FFF8F0]',
    icon: <UserPlus className="h-4.5 w-4.5" strokeWidth={1.9} />,
  },
  {
    id: 'save',
    step: 'Step 03',
    title: 'Record deposits in real time',
    body: 'Track equal or custom shares with automatic rounding to your currency’s smallest unit and a transparent activity feed for every member.',
    note: 'Live ledger',
    accentBg: 'bg-white',
    icon: <PiggyBank className="h-4.5 w-4.5" strokeWidth={1.9} />,
  },
  {
    id: 'celebrate',
    step: 'Step 04',
    title: 'Track milestones to 100%',
    body: 'Follow your room’s milestone timeline from 25% through fully funded, with clear pace insights before the deadline arrives.',
    note: 'Auto tracking',
    accentBg: 'bg-[#FFF0F6]',
    icon: <CheckCircle2 className="h-4.5 w-4.5" strokeWidth={1.9} />,
  },
];

const INSIGHT_SERIES = [
  { week: 'W1', saved: 4200, target: 5000 },
  { week: 'W2', saved: 9100, target: 10000 },
  { week: 'W3', saved: 15200, target: 15000 },
  { week: 'W4', saved: 20400, target: 20000 },
  { week: 'W5', saved: 25900, target: 25000 },
  { week: 'W6', saved: 30800, target: 30000 },
  { week: 'W7', saved: 35000, target: 35000 },
];

const SMART_NUDGES = [
  {
    title: 'Currency-native math',
    body: 'Totals stay strictly separate per currency and never mix or guess exchange rates.',
    icon: ShieldCheck,
  },
  {
    title: 'Pace tracking & nudges',
    body: 'See daily, weekly, and monthly targets adjust automatically after every deposit.',
    icon: BellRing,
  },
  {
    title: 'Shared & personal rooms',
    body: 'Manage group trips alongside private solo savings goals in one calm workspace.',
    icon: Sparkles,
  },
];

function normalizePath(raw: string): MarketingPath {
  const clean = raw.replace(/\/+$/, '') || '/';
  const valid: MarketingPath[] = [
    '/',
    '/how-it-works',
    '/calculator',
    '/insights',
    '/about',
    '/privacy',
    '/terms',
    '/contact',
  ];
  return valid.includes(clean as MarketingPath) ? (clean as MarketingPath) : '/';
}

export function MarketingSite({ onSignIn, onStartGoal }: MarketingSiteProps) {
  const [currentPath, setCurrentPath] = useState<MarketingPath>(() =>
    normalizePath(window.location.pathname),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const { isDark, toggleTheme } = useTheme();
  const [sweepActive, setSweepActive] = useState(false);
  const [sweepKey, setSweepKey] = useState(0);
  const swapTimerRef = useRef<number | null>(null);
  const endTimerRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
      setMobileMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
      if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
    };
  }, []);

  const navigate = useCallback(
    (target: string) => {
      const next = normalizePath(target);
      setMobileMenuOpen(false);
      if (next === currentPath) return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      window.history.pushState({}, '', next);

      if (prefersReduced) {
        setCurrentPath(next);
        mainScrollRef.current?.scrollTo({ top: 0 });
        return;
      }

      if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
      if (endTimerRef.current) window.clearTimeout(endTimerRef.current);

      setSweepKey((k) => k + 1);
      setSweepActive(true);

      swapTimerRef.current = window.setTimeout(() => {
        setCurrentPath(next);
        mainScrollRef.current?.scrollTo({ top: 0 });
      }, 280);

      endTimerRef.current = window.setTimeout(() => {
        setSweepActive(false);
      }, 620);
    },
    [currentPath],
  );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const isStaticPage =
    currentPath === '/about' ||
    currentPath === '/privacy' ||
    currentPath === '/terms' ||
    currentPath === '/contact';

  return (
    <div className="relative flex min-h-[100svh] flex-col justify-between bg-[#FFF8F0] bg-grain text-[#12102B]">
      {/* Subtle soft ambient tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 -right-32 h-[420px] w-[420px] rounded-full bg-[#FF7AAE]/10 blur-3xl"
      />

      <CoinSweepTransition sweepKey={sweepKey} active={sweepActive} />

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-[#12102B]/10 bg-[#FFF8F0]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-4 px-5 sm:px-8">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94682]"
            aria-label="Penny home"
          >
            <PennyWordmark />
          </button>

          {/* Desktop nav links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#12102B] text-[#FFF8F0]'
                      : 'text-[#5D5878] hover:bg-[#12102B]/5 hover:text-[#12102B]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#12102B]/15 bg-white text-[#363254] transition-colors hover:border-[#12102B]/35 hover:text-[#12102B]"
            >
              {isDark ? <Sun className="h-4 w-4 text-[#FFC83D]" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute coin sounds' : 'Mute coin sounds'}
              title={muted ? 'Unmute sound' : 'Mute sound'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#12102B]/15 bg-white text-[#363254] transition-colors hover:border-[#12102B]/35 hover:text-[#12102B]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => onSignIn('login')}
              className="penny-btn penny-btn-pink hidden sm:inline-flex items-center px-4 py-2 text-sm whitespace-nowrap"
            >
              Sign in
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-lg border border-[#12102B]/15 bg-white text-[#12102B]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        <AnimatePresence>
          {mobileMenuOpen ? (
            <motion.nav
              aria-label="Mobile menu"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-[#12102B]/10 bg-[#FFF8F0] md:hidden"
            >
              <div className="mx-auto flex max-w-[1180px] flex-col gap-1 px-5 py-4">
                {NAV_LINKS.map((item) => {
                  const active = currentPath === item.path;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => navigate(item.path)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full rounded-lg px-4 py-2.5 text-left text-sm font-medium ${
                        active ? 'bg-[#12102B] text-[#FFF8F0]' : 'text-[#363254] hover:bg-[#12102B]/5'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignIn('login');
                  }}
                  className="penny-btn penny-btn-pink mt-2 w-full py-2.5 text-sm sm:hidden"
                >
                  Sign in
                </button>
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </header>

      {/* Main Screen Content */}
      <main
        ref={mainScrollRef}
        className={`relative z-10 flex flex-1 flex-col justify-center overflow-x-hidden ${
          currentPath === '/' ? 'bg-gradient-mesh-hero' : ''
        }`}
      >
        {currentPath === '/' ? (
          <div className="relative flex w-full flex-1 items-center">
            <section className="mx-auto grid w-full max-w-[1180px] items-center gap-10 px-5 py-12 sm:px-8 lg:grid-cols-12 lg:gap-12 lg:py-16">
            <div className="lg:col-span-6 text-center lg:text-left">
              <p className="inline-flex items-center gap-2 rounded-lg border border-[#12102B]/10 bg-white px-3 py-1 text-xs font-medium text-[#5D5878]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF7AAE]" aria-hidden="true" />
                Collaborative &amp; personal savings
              </p>

              <HeadlineScrollReveal
                as="h1"
                immediate
                text="Shared savings made clear and calm."
                className="mt-5 text-4xl sm:text-5xl lg:text-[56px] text-[#12102B]"
              />

              <p className="mt-5 max-w-lg mx-auto lg:mx-0 text-base leading-relaxed text-[#5D5878] sm:text-lg">
                Plan group trips, gifts, and shared goals in nine currencies — or track private
                personal piggy banks. Add friends by name and keep every contribution transparent.
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                <button
                  type="button"
                  onClick={() => onSignIn('signup')}
                  className="penny-btn penny-btn-ink inline-flex items-center gap-2 px-6 py-3 text-sm"
                >
                  <span>Start saving</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/calculator')}
                  className="penny-btn penny-btn-cream inline-flex items-center gap-2 px-5 py-3 text-sm"
                >
                  <span>Try split calculator</span>
                </button>
              </div>

              <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-[#12102B]/10 pt-6 text-left">
                <div>
                  <dt className="text-xs text-[#5D5878]">Currencies</dt>
                  <dd className="mt-0.5 font-money text-xl font-bold text-[#12102B]">9</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5D5878]">Splits</dt>
                  <dd className="mt-0.5 font-money text-xl font-bold text-[#12102B]">Equal &amp; Custom</dd>
                </div>
                <div>
                  <dt className="text-xs text-[#5D5878]">Friends</dt>
                  <dd className="mt-0.5 font-money text-xl font-bold text-[#12102B]">No signup needed</dd>
                </div>
              </dl>
            </div>

            {/* Clean Fintech Product Preview Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <div className="penny-card overflow-hidden bg-white">
                <div className="border-b border-[#12102B]/10 bg-[#12102B] px-6 py-5 text-[#FFF8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#FFF8F0]/65">Example room · INR</span>
                    <span className="rounded-md bg-[#FF7AAE]/20 px-2 py-0.5 font-money text-[11px] font-semibold text-[#FF7AAE]">
                      72% funded
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-4">
                    <h2 className="font-display text-xl font-bold">Coastal Weekend Trip</h2>
                    <p className="font-money text-lg font-bold tabular-nums shrink-0 text-right">
                      {formatMoney(25200, 'INR')}{' '}
                      <span className="whitespace-nowrap text-xs font-normal text-[#FFF8F0]/55">
                        / {formatMoney(35000, 'INR')}
                      </span>
                    </p>
                  </div>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#FFF8F0]/15">
                    <div className="h-full w-[72%] rounded-full bg-[#FF7AAE]" />
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#5D5878]">
                    <span>Member progress</span>
                    <span>5 members</span>
                  </div>

                  <ul className="space-y-2.5">
                    {[
                      { name: 'Aarav', contributed: 7000, target: 7000 },
                      { name: 'Meera', contributed: 6200, target: 7000 },
                      { name: 'Rohan', contributed: 5000, target: 7000 },
                      { name: 'Ananya', contributed: 4500, target: 7000 },
                    ].map((m) => {
                      const pct = Math.min(100, Math.round((m.contributed / m.target) * 100));
                      return (
                        <li key={m.name} className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium text-[#12102B]">{m.name}</span>
                            <span className="font-money text-xs text-[#5D5878]">
                              {formatMoney(m.contributed, 'INR')} / {formatMoney(m.target, 'INR')}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F4ECE1]">
                            <div
                              className={`h-full rounded-full ${pct >= 100 ? 'bg-[#1BC98E]' : 'bg-[#12102B]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="flex items-center justify-between border-t border-[#12102B]/10 pt-4 text-xs text-[#5D5878]">
                    <span className="inline-flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5 text-[#1BC98E]" />
                      Ahead of weekly schedule
                    </span>
                    <span className="font-money font-semibold text-[#12102B]">
                      {formatMoney(125, 'INR')}/day each
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
            </section>
          </div>
        ) : null}

        {currentPath === '/how-it-works' ? (
          <section className="mx-auto flex w-full max-w-[1180px] flex-col justify-center px-5 py-12 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D94682]">
                How it works
              </p>
              <HeadlineScrollReveal
                as="h1"
                immediate
                text="Four clear steps from idea to funded."
                className="mt-2 text-4xl sm:text-5xl text-[#12102B]"
              />
              <p className="mt-3 text-base text-[#5D5878] sm:text-lg">
                Replace spreadsheets and awkward reminders with one structured savings room everyone trusts.
              </p>
            </div>

            <div className="mt-10 pb-6">
              <CardStackScroll items={HOW_IT_WORKS_STACK} scrollContainerRef={mainScrollRef} />
            </div>

            <div className="mt-4 flex flex-wrap justify-start gap-3">
              <button
                type="button"
                onClick={() => navigate('/calculator')}
                className="penny-btn penny-btn-ink inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                <span>Open calculator</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onSignIn('signup')}
                className="penny-btn penny-btn-cream inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                <span>Create an account</span>
              </button>
            </div>
          </section>
        ) : null}

        {currentPath === '/calculator' ? (
          <section className="mx-auto flex w-full max-w-[1180px] flex-col justify-center px-5 py-6 sm:px-8">
            <PiggyPlayground onStartGoal={onStartGoal} />
          </section>
        ) : null}

        {currentPath === '/insights' ? (
          <section className="mx-auto flex w-full max-w-[1180px] flex-col justify-center px-5 py-12 sm:px-8">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D94682]">
                  Insights
                </p>
                <HeadlineScrollReveal
                  as="h1"
                  immediate
                  text="See your pace before the deadline."
                  className="mt-2 text-4xl sm:text-5xl text-[#12102B]"
                />
                <p className="mt-3 text-base leading-relaxed text-[#5D5878]">
                  Every room calculates live daily, weekly, and monthly pace targets in the goal’s own currency.
                </p>

                <div className="mt-6 space-y-3">
                  {SMART_NUDGES.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="flex items-start gap-3.5 rounded-2xl border border-[#12102B]/12 bg-white p-4 shadow-[0_1px_2px_rgba(18,16,43,0.04)]"
                      >
                        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0F6] text-[#D94682]">
                          <Icon className="h-4 w-4" strokeWidth={2} />
                        </span>
                        <div>
                          <h2 className="font-display text-sm font-bold text-[#12102B]">
                            {item.title}
                          </h2>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#5D5878]">
                            {item.body}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => onSignIn('signup')}
                    className="penny-btn penny-btn-pink inline-flex items-center gap-2 px-5 py-2.5 text-sm"
                  >
                    <span>Start saving</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="penny-card p-5 sm:p-6">
                  <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#5D5878]">
                        Illustrative trend
                      </p>
                      <p className="mt-0.5 font-display text-2xl font-bold text-[#12102B]">
                        {formatMoney(35000, 'INR')} shared target
                      </p>
                    </div>
                    <span className="rounded-lg bg-[#E7FBF4] px-2.5 py-1 font-money text-xs font-semibold text-[#0E7A55]">
                      7-week runway
                    </span>
                  </div>

                  <div className="h-[260px] w-full sm:h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={INSIGHT_SERIES} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="pennySavedFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#FF7AAE" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#FF7AAE" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#12102B" strokeOpacity={0.07} />
                        <XAxis
                          dataKey="week"
                          tick={{ fill: '#5D5878', fontSize: 12, fontWeight: 500 }}
                          axisLine={{ stroke: '#12102B', strokeOpacity: 0.14 }}
                          tickLine={false}
                        />
                        <YAxis
                          tickFormatter={(v) => formatMoney(Number(v), 'INR', { compact: true })}
                          tick={{ fill: '#5D5878', fontSize: 11, fontWeight: 500 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(value) => [formatMoney(Number(value ?? 0), 'INR'), 'Amount']}
                          contentStyle={{
                            backgroundColor: '#12102B',
                            border: '1px solid rgba(255,248,240,0.14)',
                            borderRadius: '12px',
                            color: '#FFF8F0',
                            fontWeight: 600,
                            fontSize: '12px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="target"
                          stroke="#6E52E8"
                          strokeWidth={1.75}
                          strokeDasharray="4 4"
                          fill="none"
                          name="Target pace"
                          animationDuration={400}
                        />
                        <Area
                          type="monotone"
                          dataKey="saved"
                          stroke="#12102B"
                          strokeWidth={2.5}
                          fill="url(#pennySavedFill)"
                          name="Collected"
                          animationDuration={450}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {isStaticPage ? (
          <StaticInfoPage page={currentPath.slice(1) as StaticPageId} onNavigate={navigate} />
        ) : null}
      </main>

      {/* Slim Footer with Skiper UI Attribution */}
      <footer className="relative z-20 shrink-0 border-t border-[#12102B]/10 bg-[#FFF8F0]">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 text-xs font-medium text-[#5D5878] sm:px-8">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            {FOOTER_LINKS.map((link) => {
              const active = currentPath === link.path;
              return (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => navigate(link.path)}
                  className={`transition-colors hover:text-[#12102B] ${
                    active ? 'text-[#12102B] font-semibold' : ''
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-4">
            <a
              href="https://skiper-ui.com"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#12102B] transition-colors"
            >
              UI motion inspired by Skiper UI
            </a>
            <span className="text-[#5D5878]/70">© {new Date().getFullYear()} Penny</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
