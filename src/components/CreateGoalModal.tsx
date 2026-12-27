import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  CONTRIBUTION_FREQUENCIES,
  COVER_IMAGES,
  getCoverForCategory,
  GOAL_CATEGORIES,
  type ContributionFrequency,
  type ContributionType,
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
import type { GoalDraftPrefill, PlaygroundFriend } from '../utils/playgroundMath.ts';
import { AnimatedMoney } from './skiper/skiper37.tsx';
import { CurrencyPicker } from './ui/CurrencyPicker.tsx';
import { GoalPhotoPicker } from './ui/GoalPhotoPicker.tsx';
import { AddFriendForm } from './ui/AddFriendForm.tsx';
import { AvatarBadge } from './ui/Primitives.tsx';

interface CreateGoalModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (group: GroupDetail) => void;
  prefill?: GoalDraftPrefill | null;
  defaultCurrency?: CurrencyCode;
}

function defaultDeadlineISO(daysAhead = 60): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return formatDateUTC(d);
}

const GOAL_DRAFT_KEY = 'penny_draft_goal_v1';

const STEP_META = [
  { num: 1, title: 'Goal details', sub: 'Name your goal, pick a category and currency' },
  { num: 2, title: 'Split & timeline', sub: 'Live pace updates in your chosen currency' },
  { num: 3, title: 'Photo & friends', sub: 'Pick a cover image and add friends by name or email' },
] as const;

export function CreateGoalModal({
  open,
  onClose,
  onCreated,
  prefill,
  defaultCurrency = 'INR',
}: CreateGoalModalProps) {
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GoalCategory>('Travel');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [targetAmount, setTargetAmount] = useState(() =>
    String(getCurrencyConfig(defaultCurrency).defaultTarget),
  );
  const [deadline, setDeadline] = useState(() => defaultDeadlineISO(60));
  const [expectedMembers, setExpectedMembers] = useState('5');
  const [contributionType, setContributionType] = useState<ContributionType>('Equal');
  const [frequency, setFrequency] = useState<ContributionFrequency>('Weekly');
  const [coverImage, setCoverImage] = useState<string>(COVER_IMAGES[0].url);
  const [coverAttribution, setCoverAttribution] = useState<CoverAttribution | null>({ source: 'preset' });
  const [inviteEmailInput, setInviteEmailInput] = useState('');
  const [invitedEmails, setInvitedEmails] = useState<string[]>([]);
  const [guestFriends, setGuestFriends] = useState<PlaygroundFriend[]>([]);
  const [showFriendForm, setShowFriendForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cfg = getCurrencyConfig(currency);

  useEffect(() => {
    if (!open) return;
    if (prefill) {
      setStep(1);
      setDirection(1);
      setError(null);
      setName(prefill.name);
      setCategory(prefill.category);
      setCurrency(prefill.currency || defaultCurrency);
      setTargetAmount(String(prefill.targetAmount));
      setExpectedMembers(String(prefill.expectedMembers));
      setDeadline(prefill.deadline);
      setCoverImage(getCoverForCategory(prefill.category));
      setCoverAttribution({ source: 'preset' });
      if (prefill.friends && prefill.friends.length > 0) {
        // Skip index 0 ("Me") so we don't duplicate the creator account
        setGuestFriends(prefill.friends.slice(1));
      }
      return;
    }

    try {
      const raw = localStorage.getItem(GOAL_DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<{
          name: string;
          description: string;
          category: GoalCategory;
          currency: CurrencyCode;
          targetAmount: string;
          deadline: string;
          expectedMembers: string;
          contributionType: ContributionType;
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
        if (draft.expectedMembers) setExpectedMembers(draft.expectedMembers);
        if (draft.contributionType) setContributionType(draft.contributionType);
        if (draft.frequency) setFrequency(draft.frequency);
        return;
      }
    } catch {
      // Ignore corrupt draft
    }

    setCurrency(defaultCurrency);
    setTargetAmount(String(getCurrencyConfig(defaultCurrency).defaultTarget));
  }, [open, prefill, defaultCurrency]);

  useEffect(() => {
    if (!open || prefill) return;
    if (!name.trim() && !description.trim()) return;
    try {
      localStorage.setItem(
        GOAL_DRAFT_KEY,
        JSON.stringify({
          name,
          description,
          category,
          currency,
          targetAmount,
          deadline,
          expectedMembers,
          contributionType,
          frequency,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    open,
    prefill,
    name,
    description,
    category,
    currency,
    targetAmount,
    deadline,
    expectedMembers,
    contributionType,
    frequency,
  ]);

  const numericTarget = Math.max(0, Number(targetAmount) || 0);
  const numericMembers = Math.max(1, Math.min(100, Math.round(Number(expectedMembers) || 1)));

  const liveCalc = useMemo(
    () =>
      calculateSmartGoal({
        currency,
        targetAmount: numericTarget,
        deadline,
        contributionType,
        expectedMembers: numericMembers,
        members: Array.from({ length: Math.min(numericMembers, 20) }, (_, i) => ({
          userId: i + 1,
          username: `Member ${i + 1}`,
          individualTarget: 0,
          contributed: 0,
        })),
      }),
    [currency, numericTarget, deadline, contributionType, numericMembers],
  );

  const resetAndClose = () => {
    setStep(1);
    setDirection(1);
    setError(null);
    setName('');
    setDescription('');
    setInvitedEmails([]);
    setInviteEmailInput('');
    setGuestFriends([]);
    setShowFriendForm(false);
    onClose();
  };

  const addInviteEmail = () => {
    const trimmed = inviteEmailInput.trim().toLowerCase();
    if (!trimmed) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Enter a valid email address before adding.');
      return;
    }
    if (invitedEmails.includes(trimmed)) {
      setError('That email is already on the invite list.');
      return;
    }
    setError(null);
    setInvitedEmails((prev) => [...prev, trimmed]);
    setInviteEmailInput('');
  };

  const goNext = () => {
    setError(null);
    if (step === 1 && name.trim().length < 2) {
      setError('Enter a goal name (at least 2 characters).');
      return;
    }
    if (step === 2) {
      if (numericTarget < cfg.minTarget) {
        setError(`Target amount must be at least ${formatMoney(cfg.minTarget, currency)}.`);
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
        setError('Choose a valid target deadline date.');
        return;
      }
    }
    setDirection(1);
    setStep((s) => Math.min(3, s + 1));
  };

  const goBack = () => {
    setError(null);
    setDirection(-1);
    setStep((s) => Math.max(1, s - 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter a goal name.');
      return;
    }
    if (numericTarget < cfg.minTarget) {
      setError(`Target amount must be at least ${formatMoney(cfg.minTarget, currency)}.`);
      return;
    }

    setBusy(true);
    try {
      const pendingEmail = inviteEmailInput.trim().toLowerCase();
      const emailsToSend =
        pendingEmail &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pendingEmail) &&
        !invitedEmails.includes(pendingEmail)
          ? [...invitedEmails, pendingEmail]
          : invitedEmails;

      const res = await api.createGroup({
        name: name.trim(),
        description: description.trim(),
        targetAmount: numericTarget,
        currency,
        deadline,
        category,
        contributionType,
        frequency,
        expectedMembers: Math.max(numericMembers, 1 + guestFriends.length),
        coverImage: coverImage || getCoverForCategory(category),
        coverAttribution: coverAttribution ?? { source: 'preset' },
        invitedEmails: emailsToSend,
        friends: guestFriends.map((f) => ({
          name: f.name,
          email: f.email,
          avatar: f.avatar,
          individualTarget: f.customShare,
        })),
      });
      try {
        localStorage.removeItem(GOAL_DRAFT_KEY);
      } catch {
        // Ignore storage errors
      }
      setStep(1);
      setDirection(1);
      setName('');
      setDescription('');
      setInvitedEmails([]);
      setInviteEmailInput('');
      setGuestFriends([]);
      setShowFriendForm(false);
      onCreated(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create savings goal.');
    } finally {
      setBusy(false);
    }
  };

  const meta = STEP_META[step - 1];
  const progressPct = (step / 3) * 100;

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#12102B]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-goal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#12102B]/15 bg-white shadow-2xl"
          >
            {/* Header + progress */}
            <div className="sticky top-0 z-10 border-b border-[#12102B]/10 bg-white px-6 pt-5 pb-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D94682]">
                    Step {step} of 3
                  </span>
                  <h2
                    id="create-goal-title"
                    className="mt-1 font-display text-xl font-bold tracking-tight text-[#12102B]"
                  >
                    {meta.title}
                  </h2>
                  <p className="text-xs text-[#5D5878]">{meta.sub}</p>
                </div>
                <button
                  type="button"
                  onClick={resetAndClose}
                  aria-label="Close modal"
                  className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FFF8F0] hover:text-[#12102B]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#F4ECE1]">
                <motion.div
                  className="h-full rounded-full bg-[#FF7AAE]"
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-6">
              {error ? (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-[#E5484D]/25 bg-[#FEECEE] px-4 py-3 text-sm font-medium text-[#B4232C]"
                >
                  {error}
                </div>
              ) : null}

              <AnimatePresence mode="wait" initial={false}>
                {step === 1 && (
                  <motion.div
                    key="step-1"
                    initial={{ opacity: 0, x: direction * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -24 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="goal-name" className="block text-xs font-semibold text-[#363254]">
                          Goal name
                        </label>
                        <input
                          id="goal-name"
                          type="text"
                          required
                          autoFocus
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Kyoto Autumn Trip"
                          className="penny-input mt-1.5 w-full px-3.5 py-2.5 text-sm font-medium"
                        />
                      </div>

                      <CurrencyPicker
                        id="goal-currency"
                        label="Goal currency"
                        value={currency}
                        onChange={(nextCur) => {
                          setCurrency(nextCur);
                          if (!prefill) {
                            setTargetAmount(String(getCurrencyConfig(nextCur).defaultTarget));
                          }
                        }}
                      />
                    </div>

                    <div>
                      <label htmlFor="goal-desc" className="block text-xs font-semibold text-[#363254]">
                        Description (optional)
                      </label>
                      <textarea
                        id="goal-desc"
                        rows={3}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Flights, accommodation, and shared budget notes..."
                        className="penny-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-[#363254] mb-2">
                        Category
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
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
                            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                              category === cat
                                ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                                : 'border-[#12102B]/15 bg-white text-[#363254] hover:border-[#12102B]/35 hover:bg-[#FFF8F0]'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    <p className="text-[11px] text-[#5D5878]">
                      Everyone in this goal saves in {currency}. Currency locks automatically after the first contribution is recorded.
                    </p>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step-2"
                    initial={{ opacity: 0, x: direction * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -24 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="goal-target" className="block text-xs font-semibold text-[#363254]">
                          Target amount ({cfg.symbol} · {currency})
                        </label>
                        <input
                          id="goal-target"
                          type="number"
                          min={cfg.minTarget}
                          step={cfg.smallestUnit}
                          required
                          value={targetAmount}
                          onChange={(e) => setTargetAmount(e.target.value)}
                          className="penny-input mt-1.5 w-full px-3.5 py-2.5 font-money text-sm font-semibold"
                        />
                      </div>
                      <div>
                        <label htmlFor="goal-deadline" className="block text-xs font-semibold text-[#363254]">
                          Target deadline
                        </label>
                        <input
                          id="goal-deadline"
                          type="date"
                          required
                          value={deadline}
                          onChange={(e) => setDeadline(e.target.value)}
                          className="penny-input mt-1.5 w-full px-3.5 py-2.5 font-money text-sm font-semibold"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="goal-members" className="block text-xs font-semibold text-[#363254]">
                          Planned participants
                        </label>
                        <input
                          id="goal-members"
                          type="number"
                          min={1}
                          max={100}
                          value={expectedMembers}
                          onChange={(e) => setExpectedMembers(e.target.value)}
                          className="penny-input mt-1.5 w-full px-3.5 py-2.5 font-money text-sm font-semibold"
                        />
                      </div>

                      <div>
                        <label htmlFor="goal-frequency" className="block text-xs font-semibold text-[#363254]">
                          Contribution frequency
                        </label>
                        <select
                          id="goal-frequency"
                          value={frequency}
                          onChange={(e) => setFrequency(e.target.value as ContributionFrequency)}
                          className="penny-input mt-1.5 w-full px-3.5 py-2.5 text-sm font-medium"
                        >
                          {CONTRIBUTION_FREQUENCIES.map((freq) => (
                            <option key={freq} value={freq}>
                              {freq}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-[#363254] mb-2">
                        Contribution split
                      </span>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setContributionType('Equal')}
                          className={`rounded-xl border p-3.5 text-left transition-colors ${
                            contributionType === 'Equal'
                              ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                              : 'border-[#12102B]/15 bg-white text-[#12102B] hover:border-[#12102B]/35'
                          }`}
                        >
                          <p className="font-display text-sm font-bold">Equal split</p>
                          <p className={`mt-0.5 text-xs ${contributionType === 'Equal' ? 'text-[#FFF8F0]/70' : 'text-[#5D5878]'}`}>
                            Divided evenly across members.
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setContributionType('Custom')}
                          className={`rounded-xl border p-3.5 text-left transition-colors ${
                            contributionType === 'Custom'
                              ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                              : 'border-[#12102B]/15 bg-white text-[#12102B] hover:border-[#12102B]/35'
                          }`}
                        >
                          <p className="font-display text-sm font-bold">Custom shares</p>
                          <p className={`mt-0.5 text-xs ${contributionType === 'Custom' ? 'text-[#FFF8F0]/70' : 'text-[#5D5878]'}`}>
                            Set individual share amounts.
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* Live calculation preview */}
                    <div className="rounded-xl bg-[#12102B] p-4 text-[#FFF8F0]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#FFF8F0]/70">
                        <span>Estimated pace ({liveCalc.daysRemaining} days left)</span>
                        <span className="font-money">{numericMembers} people · {currency}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-3">
                        <div>
                          <p className="text-base sm:text-lg font-bold text-[#FFF8F0]">
                            <AnimatedMoney value={liveCalc.equalMemberTarget} currency={currency} />
                          </p>
                          <p className="text-[11px] text-[#FFF8F0]/60">per member</p>
                        </div>
                        <div>
                          <p className="text-base sm:text-lg font-bold text-[#1BC98E]">
                            <AnimatedMoney
                              value={liveCalc.members[0]?.dailyRequired ?? liveCalc.groupDailyRequired}
                              currency={currency}
                            />
                          </p>
                          <p className="text-[11px] text-[#FFF8F0]/60">per day each</p>
                        </div>
                        <div>
                          <p className="text-base sm:text-lg font-bold text-[#FF7AAE]">
                            <AnimatedMoney
                              value={liveCalc.members[0]?.weeklyRequired ?? liveCalc.groupWeeklyRequired}
                              currency={currency}
                            />
                          </p>
                          <p className="text-[11px] text-[#FFF8F0]/60">per week each</p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step-3"
                    initial={{ opacity: 0, x: direction * 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -24 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-5"
                  >
                    {/* Goal Picture Picker (Unsplash + Upload & Crop + Presets) */}
                    <div>
                      <span className="block text-xs font-semibold text-[#363254] mb-2">
                        Goal picture
                      </span>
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

                    {/* Add Friends by Name (no account needed) */}
                    <div className="border-t border-[#12102B]/10 pt-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-[#363254]">
                            Add friends by name ({guestFriends.length})
                          </p>
                          <p className="text-[11px] text-[#5D5878]">
                            No account needed. You can link them later when they join.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowFriendForm((v) => !v)}
                          className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Add friend
                        </button>
                      </div>

                      {showFriendForm ? (
                        <div className="rounded-xl border border-[#12102B]/12 bg-[#FFF8F0]/70 p-3.5">
                          <AddFriendForm
                            currency={currency}
                            showShareAmount={contributionType === 'Custom'}
                            compact
                            onCancel={() => setShowFriendForm(false)}
                            onSubmit={(f) => {
                              setGuestFriends((prev) => [
                                ...prev,
                                {
                                  id: `gf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                  name: f.name,
                                  email: f.email,
                                  avatar: f.avatar,
                                  customShare: f.individualTarget,
                                },
                              ]);
                              setShowFriendForm(false);
                            }}
                          />
                        </div>
                      ) : null}

                      {guestFriends.length > 0 ? (
                        <ul className="space-y-1.5">
                          {guestFriends.map((f) => (
                            <li
                              key={f.id}
                              className="flex items-center justify-between rounded-xl border border-[#12102B]/10 bg-[#FFF8F0]/50 px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <AvatarBadge name={f.name} avatar={f.avatar} size="xs" />
                                <span className="font-semibold text-[#12102B] truncate">{f.name}</span>
                                {f.email ? <span className="text-[#5D5878] truncate">({f.email})</span> : null}
                                {f.customShare ? (
                                  <span className="font-money text-[#5D5878]">
                                    · {formatMoney(f.customShare, currency)}
                                  </span>
                                ) : null}
                              </div>
                              <button
                                type="button"
                                aria-label={`Remove ${f.name}`}
                                onClick={() => setGuestFriends((prev) => prev.filter((x) => x.id !== f.id))}
                                className="rounded p-1 text-[#5D5878] hover:text-[#B4232C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    {/* Optional Email Invites */}
                    <div className="border-t border-[#12102B]/10 pt-4">
                      <label htmlFor="invite-email" className="block text-xs font-semibold text-[#363254]">
                        Send email invitations (optional)
                      </label>
                      <div className="mt-2 flex gap-2">
                        <input
                          id="invite-email"
                          type="email"
                          value={inviteEmailInput}
                          onChange={(e) => setInviteEmailInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addInviteEmail();
                            }
                          }}
                          placeholder="friend@example.com"
                          className="penny-input flex-1 px-3.5 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={addInviteEmail}
                          className="penny-btn penny-btn-cream inline-flex items-center gap-1 px-3.5 py-2 text-xs"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                      {invitedEmails.length > 0 ? (
                        <ul className="mt-2.5 divide-y divide-[#12102B]/10 rounded-xl border border-[#12102B]/10 bg-white">
                          {invitedEmails.map((em) => (
                            <li
                              key={em}
                              className="flex items-center justify-between px-3.5 py-2 text-xs font-medium"
                            >
                              <span className="text-[#12102B] truncate">{em}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${em}`}
                                onClick={() => setInvitedEmails((prev) => prev.filter((x) => x !== em))}
                                className="rounded p-1 text-[#5D5878] hover:text-[#B4232C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    {/* Compact Summary */}
                    <div className="rounded-xl border border-[#12102B]/10 bg-[#FFF8F0] p-4 text-xs text-[#363254] space-y-1.5">
                      <div className="flex justify-between gap-2">
                        <span className="text-[#5D5878]">Goal</span>
                        <span className="font-semibold text-[#12102B]">{name || 'Untitled goal'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#5D5878]">Target &amp; split</span>
                        <span className="font-money font-semibold text-[#12102B]">
                          {formatMoney(numericTarget, currency)} · {contributionType} · {frequency}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#5D5878]">Deadline</span>
                        <span className="font-money font-semibold text-[#12102B]">{deadline}</span>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Footer buttons */}
              <div className="mt-6 flex items-center justify-between border-t border-[#12102B]/10 pt-5">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={goBack}
                    className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resetAndClose}
                    className="rounded-lg px-3 py-2 text-sm font-medium text-[#5D5878] hover:text-[#12102B]"
                  >
                    Cancel
                  </button>
                )}

                {step < 3 ? (
                  <button
                    key="wizard-continue-btn"
                    type="button"
                    onClick={goNext}
                    className="penny-btn penny-btn-ink inline-flex items-center gap-1.5 px-5 py-2.5 text-sm"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    key="wizard-submit-btn"
                    type="submit"
                    disabled={busy}
                    className="penny-btn penny-btn-pink inline-flex items-center gap-1.5 px-5 py-2.5 text-sm"
                  >
                    <span>{busy ? 'Creating...' : 'Create savings goal'}</span>
                  </button>
                )}
              </div>
            </form>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
