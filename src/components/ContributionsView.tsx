import { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  formatMoney,
  getCurrencyConfig,
  roundToCurrencyUnit,
  type CurrencyCode,
} from '../shared/currencies.ts';
import type { ContributionView, GroupSummary } from '../shared/types.ts';
import { formatDateUTC } from '../utils/calculator.ts';
import { AvatarBadge, EmptyState } from './ui/Primitives.tsx';
import { CoinDropOverlay } from './piggy/Celebrations.tsx';
import { playContributionCoinSound } from '../lib/coinAudio.ts';

interface ContributionsViewProps {
  groups: GroupSummary[];
  onOpenGroup: (groupId: number) => void;
  onRefreshDashboard: () => void;
}

export function ContributionsView({
  groups,
  onOpenGroup,
  onRefreshDashboard,
}: ContributionsViewProps) {
  const [entries, setEntries] = useState<ContributionView[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  const [selectedGroupId, setSelectedGroupId] = useState<string>(() =>
    groups[0] ? String(groups[0].id) : '',
  );
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [recordedDate, setRecordedDate] = useState(() => formatDateUTC(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [coinTrigger, setCoinTrigger] = useState(0);
  const [lastDropLabel, setLastDropLabel] = useState<string | undefined>(undefined);

  const groupCurrencyMap = useMemo(() => {
    const map = new Map<number, CurrencyCode>();
    for (const g of groups) {
      map.set(g.id, g.goal.currency ?? 'INR');
    }
    return map;
  }, [groups]);

  const activeCurrency: CurrencyCode = useMemo(() => {
    const gid = Number(selectedGroupId);
    return groupCurrencyMap.get(gid) ?? 'INR';
  }, [groupCurrencyMap, selectedGroupId]);

  const activeCfg = getCurrencyConfig(activeCurrency);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getContributions();
      setEntries(res.contributions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load contribution ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!selectedGroupId && groups[0]) {
      setSelectedGroupId(String(groups[0].id));
    }
  }, [groups, selectedGroupId]);

  const filtered = useMemo(
    () =>
      entries.filter((c) => {
        if (filterGroup !== 'all' && String(c.groupId) !== filterGroup) return false;
        if (filterStatus !== 'all' && c.status !== filterStatus) return false;
        return true;
      }),
    [entries, filterGroup, filterStatus],
  );

  // Sum strictly per currency — never add or convert across currencies.
  const totalsByCurrency = useMemo(() => {
    const sums = new Map<CurrencyCode, number>();
    for (const c of filtered) {
      if (c.status === 'cancelled') continue;
      const cur: CurrencyCode = c.currency ?? groupCurrencyMap.get(c.groupId) ?? 'INR';
      sums.set(cur, (sums.get(cur) ?? 0) + c.amount);
    }
    return Array.from(sums.entries()).map(([currency, total]) => ({
      currency,
      total: roundToCurrencyUnit(total, currency),
    }));
  }, [filtered, groupCurrencyMap]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const gid = Number(selectedGroupId);
    const amt = roundToCurrencyUnit(Number(amount), activeCurrency);
    if (!gid) {
      setError('Select a savings goal.');
      return;
    }
    if (!Number.isFinite(amt) || amt < activeCfg.minContribution) {
      setError(
        `Enter an amount of at least ${formatMoney(activeCfg.minContribution, activeCurrency)}.`,
      );
      return;
    }

    setBusy(true);
    try {
      await api.addContribution(gid, {
        amount: amt,
        description: description.trim() || 'Recorded contribution',
        recordedDate,
      });
      const formatted = formatMoney(amt, activeCurrency);
      setLastDropLabel(formatted);
      setCoinTrigger((k) => k + 1);
      void playContributionCoinSound();
      setAmount('');
      setDescription('');
      setNotice(`Recorded ${formatted} to your ledger.`);
      await load();
      onRefreshDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record contribution.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <CoinDropOverlay triggerKey={coinTrigger} amountLabel={lastDropLabel} />

      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#12102B] sm:text-3xl">
          Contributions ledger
        </h1>
        <p className="mt-1 text-sm text-[#5D5878]">
          Record new deposits and review entries across all goals. Totals are shown separately per currency.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#FF5D5D]/35 bg-[#FF5D5D]/8 px-4 py-3 text-sm font-medium text-[#991B1B]"
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-xl border border-[#1BC98E]/40 bg-[#E7FBF4] px-4 py-3 text-sm font-medium text-[#0B5B40]">
          {notice}
        </div>
      ) : null}

      {/* Quick Add Contribution Bar */}
      {groups.length > 0 ? (
        <section className="penny-card bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-base font-bold text-[#12102B]">
              Quick contribution
            </h2>
            <span className="rounded-md bg-[#FFF0F6] px-2 py-0.5 font-money text-[11px] font-semibold text-[#B42F68]">
              {activeCurrency}
            </span>
          </div>
          <form
            onSubmit={handleSubmit}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
          >
            <div>
              <label
                htmlFor="quick-group"
                className="block text-xs font-semibold text-[#12102B]"
              >
                Goal
              </label>
              <select
                id="quick-group"
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="penny-input mt-1 w-full bg-white px-3 py-2 text-sm font-medium"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.goal.currency ?? 'INR'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="quick-amount"
                className="block text-xs font-semibold text-[#12102B]"
              >
                Amount ({activeCurrency})
              </label>
              <input
                id="quick-amount"
                type="number"
                min={activeCfg.minContribution}
                step={activeCfg.smallestUnit}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={activeCfg.decimals > 0 ? '50.00' : '1500'}
                className="penny-input mt-1 w-full bg-white px-3 py-2 font-money text-sm font-semibold tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="quick-note"
                className="block text-xs font-semibold text-[#12102B]"
              >
                Note
              </label>
              <input
                id="quick-note"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Weekly deposit"
                className="penny-input mt-1 w-full bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="quick-date"
                className="block text-xs font-semibold text-[#12102B]"
              >
                Date
              </label>
              <input
                id="quick-date"
                type="date"
                required
                value={recordedDate}
                onChange={(e) => setRecordedDate(e.target.value)}
                className="penny-input mt-1 w-full bg-white px-3 py-2 font-money text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="penny-btn penny-btn-pink inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm disabled:opacity-60"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
              <span>{busy ? 'Saving...' : 'Record'}</span>
            </button>
          </form>
        </section>
      ) : null}

      {/* Filters & Table */}
      <section className="penny-card bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#12102B]/8 bg-[#FFFBF5] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by group"
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="penny-input bg-white px-3 py-1.5 text-xs font-medium text-[#12102B]"
            >
              <option value="all">All goals</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.goal.currency ?? 'INR'})
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1 rounded-lg border border-[#12102B]/12 bg-white p-0.5">
              {['all', 'recorded', 'verified', 'cancelled'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                    filterStatus === st
                      ? 'bg-[#12102B] text-[#FFF8F0]'
                      : 'text-[#5D5878] hover:text-[#12102B]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {totalsByCurrency.length === 0 ? (
              <span className="rounded-lg border border-[#12102B]/10 bg-white px-2.5 py-1 font-money text-xs font-semibold text-[#5D5878] tabular-nums">
                Active sum: —
              </span>
            ) : (
              totalsByCurrency.map(({ currency, total }) => (
                <span
                  key={currency}
                  className="rounded-lg border border-[#12102B]/10 bg-[#FFF0F6] px-2.5 py-1 font-money text-xs font-semibold text-[#12102B] tabular-nums"
                >
                  {currency}: {formatMoney(total, currency)}
                </span>
              ))
            )}
          </div>
        </div>

        {loading ? (
          <p className="px-6 py-10 text-center text-sm text-[#5D5878]">Loading ledger...</p>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching contributions"
              description="Adjust the filters above or record a new deposit using the quick bar."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#12102B]/8 bg-[#FFFBF5]/60 text-[11px] font-semibold uppercase tracking-wider text-[#5D5878]">
                <tr>
                  <th className="px-5 py-3">Member</th>
                  <th className="px-5 py-3">Goal</th>
                  <th className="px-5 py-3">Description &amp; ref</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12102B]/6">
                {filtered.map((c) => {
                  const rowCurrency: CurrencyCode =
                    c.currency ?? groupCurrencyMap.get(c.groupId) ?? 'INR';
                  return (
                    <tr key={c.id} className="hover:bg-[#FFF8F0]/60 transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge name={c.username} avatar={c.userAvatar} size="xs" />
                          <span className="font-medium text-[#12102B] whitespace-nowrap">
                            {c.username}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenGroup(c.groupId)}
                          className="font-semibold text-[#12102B] hover:text-[#D94682] transition-colors"
                        >
                          {c.groupName}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-[#5D5878]">
                        <span>{c.description}</span>
                        {c.paymentRef ? (
                          <span className="ml-2 font-money text-[11px] text-[#5D5878]/75">
                            {c.paymentRef}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 font-money text-xs text-[#5D5878] tabular-nums whitespace-nowrap">
                        {c.recordedDate}
                      </td>
                      <td className="px-5 py-3 text-xs font-medium capitalize whitespace-nowrap">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 ${
                            c.status === 'verified'
                              ? 'bg-[#E7FBF4] text-[#0B6B4B]'
                              : c.status === 'cancelled'
                                ? 'bg-[#FEECEC] text-[#A42626]'
                                : 'bg-[#FFF5DA] text-[#805B00]'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-money font-semibold tabular-nums whitespace-nowrap ${
                          c.status === 'cancelled'
                            ? 'text-[#5D5878]/50 line-through'
                            : 'text-[#12102B]'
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
    </div>
  );
}
