import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award } from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  formatCurrencyAmountCompact,
  formatMoney,
  type CurrencyCode,
} from '../shared/currencies.ts';
import type { GroupDetail, UserProfile } from '../shared/types.ts';
import { calculateSmartGoal, generateSmartInsights } from '../utils/calculator.ts';
import { EmptyState } from './ui/Primitives.tsx';

interface AnalyticsViewProps {
  currentUser: UserProfile;
  onOpenGroup: (groupId: number) => void;
  onOpenCreate: () => void;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#12102B',
  border: '1px solid rgba(255,248,240,0.14)',
  borderRadius: 10,
  color: '#FFF8F0',
  fontSize: 12,
  fontWeight: 500,
};

export function AnalyticsView({ currentUser, onOpenGroup, onOpenCreate }: AnalyticsViewProps) {
  const [groups, setGroups] = useState<GroupDetail[]>([]);
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getAnalytics()
      .then((res) => {
        if (active) setGroups(res.groups);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>();
    for (const g of groups) {
      set.add(g.goal.currency ?? 'INR');
    }
    return Array.from(set);
  }, [groups]);

  const activeCurrency: CurrencyCode =
    selectedCurrency && availableCurrencies.includes(selectedCurrency)
      ? selectedCurrency
      : availableCurrencies[0] ?? 'INR';

  const groupCalculations = useMemo(
    () =>
      groups.map((g) => {
        const cur: CurrencyCode = g.goal.currency ?? 'INR';
        const myMember = g.members.find((m) => m.userId === currentUser.id);
        return {
          group: g,
          currency: cur,
          myMemberId: myMember?.id,
          calc: calculateSmartGoal({
            currency: cur,
            targetAmount: g.goal.targetAmount,
            deadline: g.goal.deadline,
            createdAt: g.createdAt.slice(0, 10),
            contributionType: g.goal.contributionType,
            expectedMembers: g.goal.expectedMembers,
            members: g.members.map((m) => ({
              userId: m.id,
              username: m.username,
              individualTarget: m.individualTarget,
              contributed: m.contributed,
            })),
          }),
        };
      }),
    [groups, currentUser.id],
  );

  const insights = useMemo(
    () =>
      generateSmartInsights(
        groupCalculations.map((gc) => ({
          id: gc.group.id,
          name: gc.group.name,
          currency: gc.currency,
          calc: gc.calc,
          myUserId: gc.myMemberId,
        })),
      ),
    [groupCalculations],
  );

  // Charts strictly filter to a single currency so totals are never mixed or converted.
  const currencyGroups = useMemo(
    () => groups.filter((g) => (g.goal.currency ?? 'INR') === activeCurrency),
    [groups, activeCurrency],
  );

  const { cumulativeSeries, monthlySeries, categorySeries, memberContributions } = useMemo(() => {
    const allEntries = currencyGroups.flatMap((g) =>
      g.contributions
        .filter((c) => c.status !== 'cancelled')
        .map((c) => ({ ...c, category: g.goal.category })),
    );

    allEntries.sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));

    let running = 0;
    const byDate = new Map<string, number>();
    const byMonth = new Map<string, number>();
    const byCategory = new Map<string, number>();
    const byMember = new Map<string, number>();

    for (const c of allEntries) {
      running += c.amount;
      byDate.set(c.recordedDate, running);

      const month = c.recordedDate.slice(0, 7);
      byMonth.set(month, (byMonth.get(month) ?? 0) + c.amount);

      byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + c.amount);
      byMember.set(c.username, (byMember.get(c.username) ?? 0) + c.amount);
    }

    return {
      cumulativeSeries: Array.from(byDate.entries()).map(([date, total]) => ({
        date: date.slice(5),
        Total: total,
      })),
      monthlySeries: Array.from(byMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, amount]) => ({ month, Amount: amount })),
      categorySeries: Array.from(byCategory.entries()).map(([category, amount]) => ({
        category,
        Amount: amount,
      })),
      memberContributions: Array.from(byMember.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, amount]) => ({ name, Amount: amount })),
    };
  }, [currencyGroups]);

  if (loading) {
    return (
      <p className="py-12 text-center text-sm text-[#5D5878]">Loading analytics...</p>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[#FF5D5D]/35 bg-[#FF5D5D]/8 px-4 py-3 text-sm font-medium text-[#991B1B]"
      >
        {error}
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <EmptyState
        title="No analytics yet"
        description="Create a savings goal and record contributions to unlock progress curves and pacing insights."
        actionLabel="Create new goal"
        onAction={onOpenCreate}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#12102B] sm:text-3xl">
            Analytics &amp; insights
          </h1>
          <p className="mt-1 text-sm text-[#5D5878]">
            Savings curves, schedule health, and pacing forecasts separated by currency.
          </p>
        </div>

        {availableCurrencies.length > 1 ? (
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#12102B]/12 bg-white p-1">
            {availableCurrencies.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setSelectedCurrency(code)}
                className={`rounded-lg px-3 py-1.5 font-money text-xs font-semibold transition-colors ${
                  activeCurrency === code
                    ? 'bg-[#12102B] text-[#FFF8F0]'
                    : 'text-[#5D5878] hover:text-[#12102B]'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        ) : (
          <span className="rounded-lg border border-[#12102B]/10 bg-white px-3 py-1.5 font-money text-xs font-semibold text-[#12102B]">
            Showing {activeCurrency}
          </span>
        )}
      </div>

      {/* Actionable Pacing Insights */}
      <section className="rounded-2xl bg-[#12102B] p-6 text-[#FFF8F0]">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-[#FF7AAE]">
          Pacing summary
        </p>
        <h2 className="mt-1 font-display text-xl font-bold">
          Actionable recommendations
        </h2>
        <div className="mt-5 grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {insights.map((ins) => {
            const barClass =
              ins.tone === 'urgent'
                ? 'bg-[#FF5D5D]'
                : ins.tone === 'warning'
                  ? 'bg-[#FFC83D]'
                  : ins.tone === 'positive'
                    ? 'bg-[#2EE6A6]'
                    : 'bg-[#FF7AAE]';
            return (
              <div
                key={ins.id}
                className="rounded-xl border border-[#FFF8F0]/10 bg-[#FFF8F0]/5 p-4 flex flex-col justify-between"
              >
                <div>
                  <span className={`inline-block h-1 w-8 rounded-full ${barClass}`} />
                  <p className="mt-2.5 font-display text-sm font-bold text-[#FFF8F0]">
                    {ins.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#FFF8F0]/70">{ins.detail}</p>
                </div>
                {ins.groupId ? (
                  <button
                    type="button"
                    onClick={() => onOpenGroup(ins.groupId!)}
                    className="mt-3 w-fit text-xs font-semibold text-[#FF7AAE] hover:underline"
                  >
                    Open {ins.groupName} →
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Primary Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="penny-card bg-white p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#12102B]">
                Cumulative savings trend
              </h2>
              <p className="text-xs text-[#5D5878]">
                Growth across {activeCurrency} goals over time
              </p>
            </div>
            <span className="rounded-md bg-[#FFF0F6] px-2 py-0.5 font-money text-[11px] font-semibold text-[#B42F68]">
              {activeCurrency}
            </span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cumulativeSeries}>
                <defs>
                  <linearGradient id="pennyPinkArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF7AAE" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#FF7AAE" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DE" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#5D5878', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCurrencyAmountCompact(Number(v), activeCurrency)}
                  tick={{ fill: '#5D5878', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={58}
                />
                <Tooltip
                  formatter={(val: unknown) => formatMoney(Number(val), activeCurrency)}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Area
                  type="monotone"
                  dataKey="Total"
                  stroke="#D94682"
                  strokeWidth={2.2}
                  fill="url(#pennyPinkArea)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="penny-card bg-white p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#12102B]">
                Monthly savings volume
              </h2>
              <p className="text-xs text-[#5D5878]">
                {activeCurrency} deposits grouped by month
              </p>
            </div>
            <span className="rounded-md bg-[#FFF0F6] px-2 py-0.5 font-money text-[11px] font-semibold text-[#B42F68]">
              {activeCurrency}
            </span>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DE" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#5D5878', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatCurrencyAmountCompact(Number(v), activeCurrency)}
                  tick={{ fill: '#5D5878', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={58}
                />
                <Tooltip
                  formatter={(val: unknown) => formatMoney(Number(val), activeCurrency)}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Bar dataKey="Amount" fill="#12102B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Category & Member Breakdown */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="penny-card bg-white p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-base font-bold text-[#12102B]">
              Savings by category
            </h2>
            <span className="font-money text-[11px] font-semibold text-[#5D5878]">
              {activeCurrency}
            </span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categorySeries} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DE" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatCurrencyAmountCompact(Number(v), activeCurrency)}
                  tick={{ fill: '#5D5878', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  tick={{ fill: '#12102B', fontSize: 12, fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  width={84}
                />
                <Tooltip
                  formatter={(val: unknown) => formatMoney(Number(val), activeCurrency)}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Bar dataKey="Amount" fill="#FF7AAE" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="penny-card bg-white p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#12102B]">
                Member leaderboard
              </h2>
              <p className="text-xs text-[#5D5878]">
                Cumulative across {activeCurrency} rooms
              </p>
            </div>
            <span className="rounded-md bg-[#FFF0F6] px-2 py-0.5 font-money text-[11px] font-semibold text-[#B42F68]">
              {activeCurrency}
            </span>
          </div>
          {memberContributions.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#5D5878]">
              No {activeCurrency} contributions recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#12102B]/8">
              {memberContributions.map((m, idx) => (
                <li
                  key={m.name}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
                >
                  <span className="inline-flex items-center gap-2.5 font-medium text-[#12102B] min-w-0">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-money text-[11px] font-semibold ${
                        idx === 0
                          ? 'bg-[#FFF0F6] text-[#B42F68]'
                          : 'bg-[#F4EFE8] text-[#5D5878]'
                      }`}
                    >
                      {idx === 0 ? <Award className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <span className="truncate">{m.name}</span>
                  </span>
                  <span className="font-money font-semibold text-[#12102B] tabular-nums shrink-0">
                    {formatMoney(m.Amount, activeCurrency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Projected Completion Table */}
      <section className="penny-card bg-white overflow-hidden">
        <div className="border-b border-[#12102B]/8 bg-[#FFFBF5] px-5 py-3.5">
          <h2 className="font-display text-base font-bold text-[#12102B]">
            Goal pacing forecast
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#12102B]/8 bg-[#FFFBF5]/60 text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
              <tr>
                <th className="px-5 py-3">Goal</th>
                <th className="px-5 py-3">Currency</th>
                <th className="px-5 py-3">Progress</th>
                <th className="px-5 py-3">Schedule</th>
                <th className="px-5 py-3">Daily pace needed</th>
                <th className="px-5 py-3">Deadline</th>
                <th className="px-5 py-3">Projected finish</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12102B]/6">
              {groupCalculations.map(({ group, currency, calc }) => (
                <tr key={group.id} className="hover:bg-[#FFF8F0]/60 transition-colors">
                  <td className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenGroup(group.id)}
                      className="font-semibold text-[#12102B] hover:text-[#D94682] transition-colors"
                    >
                      {group.name}
                    </button>
                  </td>
                  <td className="px-5 py-3 font-money text-xs font-semibold text-[#5D5878]">
                    {currency}
                  </td>
                  <td className="px-5 py-3 font-money text-xs font-semibold tabular-nums">
                    {calc.percentComplete}%
                  </td>
                  <td className="px-5 py-3 text-xs font-medium capitalize">
                    <span
                      className={`inline-block rounded-md px-2 py-0.5 ${
                        calc.scheduleStatus === 'ahead' || calc.scheduleStatus === 'completed'
                          ? 'bg-[#E7FBF4] text-[#0B6B4B]'
                          : calc.scheduleStatus === 'expired'
                            ? 'bg-[#FEECEC] text-[#A42626]'
                            : calc.scheduleStatus === 'behind'
                              ? 'bg-[#FFF5DA] text-[#805B00]'
                              : 'bg-[#F1EFFB] text-[#43328E]'
                      }`}
                    >
                      {calc.scheduleStatus.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-money text-xs font-semibold tabular-nums whitespace-nowrap">
                    {formatMoney(calc.groupDailyRequired, currency)}/day
                  </td>
                  <td className="px-5 py-3 font-money text-xs text-[#5D5878] tabular-nums whitespace-nowrap">
                    {group.goal.deadline}
                  </td>
                  <td className="px-5 py-3 font-money text-xs font-medium text-[#12102B] tabular-nums whitespace-nowrap">
                    {calc.estimatedCompletionDate ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
