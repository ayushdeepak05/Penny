import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { playContributionCoinSound } from '../../lib/coinAudio.ts';
import type { GroupDetail, GroupSummary } from '../../shared/types.ts';
import { formatMoney, getCurrencyConfig, roundToCurrencyUnit, type CurrencyCode } from '../../shared/currencies.ts';
import { formatDateUTC } from '../../utils/calculator.ts';

export interface QuickAddSavedResult {
  group: GroupDetail;
  contributionId: number | null;
  amount: number;
  currency: CurrencyCode;
  groupName: string;
}

interface QuickAddFabProps {
  groups: GroupSummary[];
  activeGroupId?: number | null;
  onSaved: (result: QuickAddSavedResult) => void;
  onError: (message: string) => void;
}

export function QuickAddFab({ groups, activeGroupId, onSaved, onError }: QuickAddFabProps) {
  const activeGoals = groups.filter((g) => g.goal.status !== 'Archived');
  const [open, setOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<number>(() =>
    activeGroupId && activeGoals.some((g) => g.id === activeGroupId)
      ? activeGroupId
      : (activeGoals[0]?.id ?? 0),
  );
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const preferred =
        activeGroupId && activeGoals.some((g) => g.id === activeGroupId)
          ? activeGroupId
          : (activeGoals.find((g) => g.id === selectedGroupId)?.id ?? activeGoals[0]?.id ?? 0);
      setSelectedGroupId(preferred);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeGroupId]);

  if (activeGoals.length === 0) return null;

  const targetGroup = activeGoals.find((g) => g.id === selectedGroupId) ?? activeGoals[0];
  const currency = targetGroup.goal.currency;
  const cfg = getCurrencyConfig(currency);

  const handleSave = async (rawAmount: number, customNote?: string) => {
    const rounded = roundToCurrencyUnit(rawAmount, currency);
    if (!Number.isFinite(rounded) || rounded < cfg.minContribution) {
      onError(`Enter at least ${formatMoney(cfg.minContribution, currency)}.`);
      return;
    }

    setSaving(true);
    try {
      const res = await api.addContribution(targetGroup.id, {
        amount: rounded,
        description: (customNote ?? note).trim() || 'Quick deposit',
        recordedDate: formatDateUTC(new Date()),
      });
      void playContributionCoinSound();
      setAmount('');
      setNote('');
      setOpen(false);
      onSaved({
        group: res.group,
        contributionId: res.contributionId ?? null,
        amount: rounded,
        currency,
        groupName: targetGroup.name,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save quick deposit.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* Floating Action Button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Add money"
        className="fixed right-4 bottom-20 z-30 inline-flex items-center gap-2 rounded-2xl border border-[#12102B]/15 bg-[#FF7AAE] px-4 py-3 text-sm font-bold text-[#12102B] shadow-[0_8px_28px_rgba(255,122,174,0.38),0_2px_8px_rgba(18,16,43,0.16)] transition-transform hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#12102B] lg:right-8 lg:bottom-8"
      >
        <Plus className="h-4.5 w-4.5" strokeWidth={2.4} />
        <span>Add money</span>
      </button>

      {/* Quick Deposit Sheet */}
      <AnimatePresence>
        {open ? (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#12102B]/50 p-3 backdrop-blur-xs sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Quick add money"
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-sm rounded-2xl border border-[#12102B]/12 bg-white p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#12102B]">Add money</h2>
                  <p className="text-xs text-[#5D5878]">Quick deposit with instant Undo</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close quick add"
                  className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FFF8F0] hover:text-[#12102B]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label htmlFor="quick-add-goal" className="block text-xs font-semibold text-[#363254]">
                  Goal
                </label>
                <select
                  id="quick-add-goal"
                  value={targetGroup.id}
                  onChange={(e) => {
                    setSelectedGroupId(Number(e.target.value));
                    setAmount('');
                  }}
                  className="penny-input mt-1 w-full px-3 py-2 text-sm font-medium"
                >
                  {activeGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.goal.currency}) · {Math.round(g.percentComplete)}%
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#363254]">Quick amounts</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {cfg.coinPresets.slice(0, 4).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave(preset, 'Quick deposit')}
                      className="rounded-xl border border-[#12102B]/14 bg-[#FFF8F0] px-3 py-2 font-money text-xs font-bold text-[#12102B] transition-colors hover:border-[#FF7AAE] hover:bg-[#FFF0F6] disabled:opacity-50"
                    >
                      +{formatMoney(preset, currency)}
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSave(Number(amount));
                }}
                className="space-y-3 border-t border-[#12102B]/10 pt-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="quick-add-amt" className="block text-[11px] font-semibold text-[#5D5878]">
                      Custom ({cfg.symbol})
                    </label>
                    <input
                      id="quick-add-amt"
                      type="number"
                      min={cfg.minContribution}
                      step={cfg.smallestUnit}
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder={String(cfg.coinPresets[0])}
                      className="penny-input mt-1 w-full px-3 py-2 font-money text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label htmlFor="quick-add-note" className="block text-[11px] font-semibold text-[#5D5878]">
                      Note
                    </label>
                    <input
                      id="quick-add-note"
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Coffee savings"
                      className="penny-input mt-1 w-full px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="penny-btn penny-btn-ink w-full py-2.5 text-sm disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save deposit'}
                </button>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
