import { useMemo, useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { formatMoney, roundToCurrencyUnit, type CurrencyCode } from '../shared/currencies.ts';
import type { GroupSummary } from '../shared/types.ts';
import { calculateSmartGoal } from '../utils/calculator.ts';
import {
  AnimatedRupeeCounter,
  CoverImage,
  EmptyState,
  ProgressRing,
} from './ui/Primitives.tsx';
import { AnimatedPercent } from './skiper/skiper37.tsx';

interface PersonalBanksViewProps {
  banks: GroupSummary[];
  onOpenBank: (bankId: number) => void;
  onOpenCreatePersonal: () => void;
}

interface CurrencyBucket {
  currency: CurrencyCode;
  totalSaved: number;
  totalTarget: number;
  remaining: number;
  count: number;
  pct: number;
}

export function PersonalBanksView({
  banks,
  onOpenBank,
  onOpenCreatePersonal,
}: PersonalBanksViewProps) {
  const activeBanks = useMemo(
    () => banks.filter((b) => b.goal.status !== 'Archived'),
    [banks],
  );

  // Separate totals strictly per currency — never sum or convert across currencies.
  const currencyBuckets = useMemo<CurrencyBucket[]>(() => {
    const map = new Map<CurrencyCode, { saved: number; target: number; count: number }>();
    for (const b of activeBanks) {
      const cur: CurrencyCode = b.goal.currency ?? 'INR';
      const prev = map.get(cur) ?? { saved: 0, target: 0, count: 0 };
      prev.saved += b.totalCollected;
      prev.target += b.goal.targetAmount;
      prev.count += 1;
      map.set(cur, prev);
    }
    return Array.from(map.entries()).map(([currency, v]) => {
      const totalSaved = roundToCurrencyUnit(v.saved, currency);
      const totalTarget = roundToCurrencyUnit(v.target, currency);
      const remaining = Math.max(0, roundToCurrencyUnit(totalTarget - totalSaved, currency));
      const pct =
        totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 1000) / 10) : 0;
      return { currency, totalSaved, totalTarget, remaining, count: v.count, pct };
    });
  }, [activeBanks]);

  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode | null>(null);
  const activeBucket =
    currencyBuckets.find((b) => b.currency === selectedCurrency) ?? currencyBuckets[0] ?? null;

  const activeCount = activeBanks.filter((b) => b.goal.status === 'Active').length;
  const completedCount = activeBanks.filter((b) => b.goal.status === 'Completed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FFF0F6] px-2.5 py-1 text-xs font-semibold text-[#B42F68]">
            <Lock className="h-3.5 w-3.5" strokeWidth={2} />
            Private solo goals
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#12102B] sm:text-3xl">
            Personal piggy banks
          </h1>
          <p className="mt-1 text-sm text-[#5D5878]">
            Solo savings goals visible only to you. Track deposits, pace, and deadlines at your own rhythm.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCreatePersonal}
          className="penny-btn penny-btn-pink inline-flex items-center gap-1.5 px-4 py-2.5 text-sm whitespace-nowrap"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          <span>New personal bank</span>
        </button>
      </div>

      {/* Per-Currency Summary KPIs */}
      {currencyBuckets.length > 0 ? (
        <section className="space-y-3">
          {currencyBuckets.map((bucket) => (
            <div
              key={bucket.currency}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="penny-card bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                    Total saved
                  </p>
                  <span className="rounded-md bg-[#FFF0F6] px-2 py-0.5 font-money text-[10px] font-semibold text-[#B42F68]">
                    {bucket.currency}
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-[#12102B]">
                  <AnimatedRupeeCounter value={bucket.totalSaved} currency={bucket.currency} />
                </p>
                <p className="mt-1 font-money text-xs text-[#5D5878] tabular-nums">
                  of {formatMoney(bucket.totalTarget, bucket.currency)} target
                </p>
              </div>

              <div className="penny-card bg-white p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                  Remaining
                </p>
                <p className="mt-2 text-2xl font-bold text-[#12102B]">
                  <AnimatedRupeeCounter value={bucket.remaining} currency={bucket.currency} />
                </p>
                <p className="mt-1 text-xs text-[#5D5878]">
                  Across {bucket.count} {bucket.count === 1 ? 'bank' : 'banks'}
                </p>
              </div>

              <div className="penny-card bg-white p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                  Status overview
                </p>
                <p className="mt-2 font-money text-2xl font-bold text-[#12102B] tabular-nums">
                  {activeCount}
                </p>
                <p className="mt-1 text-xs text-[#5D5878]">
                  active · {completedCount} completed
                </p>
              </div>

              <div className="penny-card bg-white p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                  Overall progress
                </p>
                <p className="mt-2 text-2xl font-bold text-[#12102B]">
                  <AnimatedPercent value={bucket.pct} decimals={1} />
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#EFE8DE]">
                  <div
                    className="h-full rounded-full bg-[#FF7AAE] transition-all duration-500"
                    style={{ width: `${Math.min(100, bucket.pct)}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {banks.length === 0 ? (
        <EmptyState
          title="No personal piggy banks yet"
          description="Set aside money for an emergency fund, new phone, course, or solo trip inside a private piggy bank."
          actionLabel="Create your first personal bank"
          onAction={onOpenCreatePersonal}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="min-w-0 grid gap-5 sm:grid-cols-2 lg:col-span-8 self-start">
            {banks.map((b) => {
              const cur: CurrencyCode = b.goal.currency ?? 'INR';
              const calc = calculateSmartGoal({
                currency: cur,
                targetAmount: b.goal.targetAmount,
                deadline: b.goal.deadline,
                createdAt: b.createdAt.slice(0, 10),
                contributionType: 'Equal',
                expectedMembers: 1,
                members: [
                  {
                    userId: 1,
                    username: 'You',
                    individualTarget: b.goal.targetAmount,
                    contributed: b.totalCollected,
                  },
                ],
              });

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onOpenBank(b.id)}
                  className="group penny-card overflow-hidden bg-white text-left transition-shadow hover:shadow-md flex flex-col"
                >
                  <CoverImage
                    src={b.coverImage}
                    alt={b.name}
                    attribution={b.coverAttribution}
                    className="h-40 w-full"
                  >
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#12102B]/90 via-[#12102B]/45 to-transparent px-4 pt-10 pb-3 text-[#FFF8F0]">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#FFF8F0]/95">
                        <Lock className="h-3 w-3 text-[#FF7AAE]" />
                        <span>
                          {cur} · {b.goal.category} · {b.goal.status}
                        </span>
                      </p>
                    </div>
                  </CoverImage>

                  <div className="p-5 flex-1 flex flex-col w-full gap-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-bold text-[#12102B] group-hover:text-[#D94682] transition-colors truncate">
                          {b.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#5D5878]">
                          {b.goal.status === 'Completed'
                            ? 'Goal reached'
                            : b.isExpired
                              ? 'Deadline passed'
                              : `${b.daysRemaining}d left · ${formatMoney(calc.groupDailyRequired, cur)}/day`}
                        </p>
                      </div>
                      <ProgressRing
                        percent={b.percentComplete}
                        size={54}
                        strokeWidth={5}
                        color="#FF7AAE"
                        trackColor="#EFE8DE"
                        label={`${Math.round(b.percentComplete)}%`}
                      />
                    </div>

                    <div className="mt-auto">
                      <div className="flex items-baseline justify-between font-money text-sm tabular-nums">
                        <span className="font-semibold text-[#12102B]">
                          {formatMoney(b.totalCollected, cur)}
                        </span>
                        <span className="text-xs text-[#5D5878]">
                          of {formatMoney(b.goal.targetAmount, cur)}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFE8DE]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            b.percentComplete >= 100 ? 'bg-[#1BC98E]' : 'bg-[#FF7AAE]'
                          }`}
                          style={{ width: `${Math.min(100, b.percentComplete)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Summary Column */}
          <aside className="min-w-0 space-y-5 lg:col-span-4">
            {activeBucket ? (
              <section className="rounded-2xl bg-[#12102B] p-6 text-center text-[#FFF8F0]">
                {currencyBuckets.length > 1 ? (
                  <div className="mb-4 inline-flex items-center gap-1 rounded-lg bg-[#FFF8F0]/8 p-1">
                    {currencyBuckets.map((cb) => (
                      <button
                        key={cb.currency}
                        type="button"
                        onClick={() => setSelectedCurrency(cb.currency)}
                        className={`rounded-md px-2.5 py-1 font-money text-[11px] font-semibold transition-colors ${
                          cb.currency === activeBucket.currency
                            ? 'bg-[#FF7AAE] text-[#12102B]'
                            : 'text-[#FFF8F0]/70 hover:text-[#FFF8F0]'
                        }`}
                      >
                        {cb.currency}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="flex justify-center">
                  <ProgressRing
                    percent={activeBucket.pct}
                    size={132}
                    strokeWidth={10}
                    color="#FF7AAE"
                    trackColor="rgba(255,248,240,0.12)"
                    sublabel={`${activeBucket.currency} saved`}
                    dark
                  />
                </div>
                <p className="mt-4 font-display text-base font-bold">Solo savings health</p>
                <p className="mt-1 text-xs text-[#FFF8F0]/65">
                  Only you can view, deposit into, or edit your personal piggy banks.
                </p>
              </section>
            ) : null}

            <section className="penny-card bg-white p-5">
              <h2 className="font-display text-base font-bold text-[#12102B]">
                Personal deadlines
              </h2>
              <ul className="mt-3 divide-y divide-[#12102B]/8">
                {activeBanks
                  .filter((b) => b.goal.status === 'Active')
                  .sort((a, b) => a.goal.deadline.localeCompare(b.goal.deadline))
                  .map((b) => (
                    <li
                      key={b.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenBank(b.id)}
                        className="min-w-0 text-left hover:text-[#D94682] transition-colors"
                      >
                        <p className="text-sm font-semibold text-[#12102B] truncate">{b.name}</p>
                        <p className="text-xs font-money text-[#5D5878] tabular-nums">
                          {b.goal.deadline}
                        </p>
                      </button>
                      <span
                        className={`rounded-md px-2 py-0.5 font-money text-[11px] font-semibold tabular-nums shrink-0 ${
                          b.isExpired
                            ? 'bg-[#FEECEC] text-[#A42626]'
                            : b.daysRemaining <= 14
                              ? 'bg-[#FFF5DA] text-[#805B00]'
                              : 'bg-[#E7FBF4] text-[#0B6B4B]'
                        }`}
                      >
                        {b.isExpired ? 'Overdue' : `${b.daysRemaining}d left`}
                      </span>
                    </li>
                  ))}
              </ul>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
