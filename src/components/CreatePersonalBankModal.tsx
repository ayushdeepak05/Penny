import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  CONTRIBUTION_FREQUENCIES,
  COVER_IMAGES,
  getCoverForCategory,
  GOAL_CATEGORIES,
  type ContributionFrequency,
  type CoverAttribution,
  type GoalCategory,
  type GroupDetail,
} from '../shared/types.ts';
import {
  formatMoney,
  getCurrencyConfig,
  type CurrencyCode,
} from '../shared/currencies.ts';
import { calculateSmartGoal, formatDateUTC } from '../utils/calculator.ts';
import { AnimatedMoney } from './skiper/skiper37.tsx';
import { CurrencyPicker } from './ui/CurrencyPicker.tsx';
import { GoalPhotoPicker } from './ui/GoalPhotoPicker.tsx';

interface CreatePersonalBankModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (bank: GroupDetail) => void;
  defaultCurrency?: CurrencyCode;
}

const PERSONAL_DRAFT_KEY = 'penny_draft_personal_v1';

function defaultDeadlineISO(daysAhead = 60): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return formatDateUTC(d);
}

export function CreatePersonalBankModal({
  open,
  onClose,
  onCreated,
  defaultCurrency = 'INR',
}: CreatePersonalBankModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GoalCategory>('Other');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [targetAmount, setTargetAmount] = useState(() =>
    String(getCurrencyConfig(defaultCurrency).defaultTarget),
  );
  const [deadline, setDeadline] = useState(() => defaultDeadlineISO(60));
  const [frequency, setFrequency] = useState<ContributionFrequency>('Weekly');
  const [coverImage, setCoverImage] = useState<string>(COVER_IMAGES[2].url);
  const [coverAttribution, setCoverAttribution] = useState<CoverAttribution | null>({ source: 'preset' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cfg = getCurrencyConfig(currency);

  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(PERSONAL_DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<{
          name: string;
          description: string;
          category: GoalCategory;
          currency: CurrencyCode;
          targetAmount: string;
          deadline: string;
          frequency: ContributionFrequency;
        }>;
        if (draft.name) setName(draft.name);
        if (draft.description) setDescription(draft.description);
        if (draft.category) setCategory(draft.category);
        if (draft.currency) setCurrency(draft.currency);
        else setCurrency(defaultCurrency);
        if (draft.targetAmount) setTargetAmount(draft.targetAmount);
        else setTargetAmount(String(getCurrencyConfig(defaultCurrency).defaultTarget));
        if (draft.deadline) setDeadline(draft.deadline);
        if (draft.frequency) setFrequency(draft.frequency);
        return;
      }
    } catch {
      // Ignore corrupt draft
    }
    setCurrency(defaultCurrency);
    setTargetAmount(String(getCurrencyConfig(defaultCurrency).defaultTarget));
  }, [open, defaultCurrency]);

  useEffect(() => {
    if (!open) return;
    if (!name.trim() && !description.trim()) return;
    try {
      localStorage.setItem(
        PERSONAL_DRAFT_KEY,
        JSON.stringify({ name, description, category, currency, targetAmount, deadline, frequency }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [open, name, description, category, currency, targetAmount, deadline, frequency]);

  const numericTarget = Math.max(0, Number(targetAmount) || 0);

  const liveCalc = useMemo(
    () =>
      calculateSmartGoal({
        currency,
        targetAmount: numericTarget,
        deadline,
        contributionType: 'Equal',
        expectedMembers: 1,
        members: [
          {
            userId: 1,
            username: 'You',
            individualTarget: numericTarget,
            contributed: 0,
          },
        ],
      }),
    [currency, numericTarget, deadline],
  );

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter a name for your goal (at least 2 characters).');
      return;
    }
    if (numericTarget < cfg.minTarget) {
      setError(`Target amount must be at least ${formatMoney(cfg.minTarget, currency)}.`);
      return;
    }

    setBusy(true);
    try {
      const res = await api.createGroup({
        name: name.trim(),
        description: description.trim(),
        targetAmount: numericTarget,
        currency,
        deadline,
        category,
        contributionType: 'Equal',
        frequency,
        expectedMembers: 1,
        coverImage: coverImage || getCoverForCategory(category),
        coverAttribution: coverAttribution ?? { source: 'preset' },
        invitedEmails: [],
        isPersonal: true,
      });
      try {
        localStorage.removeItem(PERSONAL_DRAFT_KEY);
      } catch {
        // Ignore storage errors
      }
      setName('');
      setDescription('');
      onCreated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create personal goal.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#12102B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-personal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#12102B]/15 bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#12102B]/10 bg-white px-6 py-4">
              <div>
                <h2
                  id="create-personal-title"
                  className="font-display text-xl font-bold text-[#12102B]"
                >
                  New personal goal
                </h2>
                <p className="inline-flex items-center gap-1 text-xs text-[#5D5878]">
                  <Lock className="h-3 w-3 text-[#D94682]" />
                  <span>Private goal visible only to you</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FFF8F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#E5484D]/25 bg-[#FEECEE] px-4 py-3 text-sm font-medium text-[#B4232C]"
                >
                  {error}
                </div>
              ) : null}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="personal-name" className="block text-xs font-semibold text-[#363254]">
                    Goal name
                  </label>
                  <input
                    id="personal-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Japan Solo Fund"
                    className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm font-medium"
                  />
                </div>

                <CurrencyPicker
                  id="personal-currency"
                  label="Currency"
                  value={currency}
                  onChange={(nextCur) => {
                    setCurrency(nextCur);
                    setTargetAmount(String(getCurrencyConfig(nextCur).defaultTarget));
                  }}
                />
              </div>

              <div>
                <label htmlFor="personal-desc" className="block text-xs font-semibold text-[#363254]">
                  Note (optional)
                </label>
                <textarea
                  id="personal-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Flights, rail pass, and stays..."
                  className="penny-input mt-1.5 w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3.5 sm:grid-cols-3">
                <div>
                  <label htmlFor="personal-target" className="block text-xs font-semibold text-[#363254]">
                    Target ({cfg.symbol})
                  </label>
                  <input
                    id="personal-target"
                    type="number"
                    min={cfg.minTarget}
                    step={cfg.smallestUnit}
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="penny-input mt-1.5 w-full px-3 py-2 font-money text-sm font-semibold"
                  />
                </div>
                <div>
                  <label htmlFor="personal-deadline" className="block text-xs font-semibold text-[#363254]">
                    Target date
                  </label>
                  <input
                    id="personal-deadline"
                    type="date"
                    required
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="penny-input mt-1.5 w-full px-3 py-2 font-money text-sm font-semibold"
                  />
                </div>
                <div>
                  <label htmlFor="personal-frequency" className="block text-xs font-semibold text-[#363254]">
                    Cadence
                  </label>
                  <select
                    id="personal-frequency"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as ContributionFrequency)}
                    className="penny-input mt-1.5 w-full px-3 py-2 text-sm font-medium"
                  >
                    {CONTRIBUTION_FREQUENCIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#363254] mb-2">Category</span>
                <div className="grid grid-cols-3 gap-2">
                  {GOAL_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        if (!coverAttribution || coverAttribution.source === 'preset') {
                          setCoverImage(getCoverForCategory(cat));
                        }
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        category === cat
                          ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                          : 'border-[#12102B]/15 bg-white text-[#363254] hover:border-[#12102B]/35'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#363254] mb-2">Goal picture</span>
                <GoalPhotoPicker
                  goalName={name}
                  category={category}
                  value={coverImage}
                  attribution={coverAttribution}
                  onChange={(url, attr) => {
                    setCoverImage(url);
                    setCoverAttribution(attr);
                  }}
                />
              </div>

              <div className="rounded-xl bg-[#12102B] p-4 text-[#FFF8F0]">
                <p className="text-xs text-[#FFF8F0]/65">
                  Your pace ({liveCalc.daysRemaining} days left · {currency})
                </p>
                <div className="mt-2.5 grid grid-cols-3 gap-3">
                  <div>
                    <p className="text-base sm:text-lg font-bold text-[#1BC98E]">
                      <AnimatedMoney value={liveCalc.groupDailyRequired} currency={currency} />
                    </p>
                    <p className="text-[11px] text-[#FFF8F0]/60">per day</p>
                  </div>
                  <div>
                    <p className="text-base sm:text-lg font-bold text-[#F5B921]">
                      <AnimatedMoney value={liveCalc.groupWeeklyRequired} currency={currency} />
                    </p>
                    <p className="text-[11px] text-[#FFF8F0]/60">per week</p>
                  </div>
                  <div>
                    <p className="text-base sm:text-lg font-bold text-[#FF7AAE]">
                      <AnimatedMoney value={liveCalc.groupMonthlyRequired} currency={currency} />
                    </p>
                    <p className="text-[11px] text-[#FFF8F0]/60">per month</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#12102B]/10 pt-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="penny-btn penny-btn-cream px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="penny-btn penny-btn-ink px-5 py-2 text-sm"
                >
                  {busy ? 'Creating...' : 'Create personal goal'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
