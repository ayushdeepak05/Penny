import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Download,
  Gift,
  Minus,
  Music,
  Pencil,
  Plane,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
  Undo2,
  UserPlus,
} from 'lucide-react';
import {
  formatMoney,
  getCurrencyConfig,
  roundToCurrencyUnit,
  type CurrencyCode,
} from '../../shared/currencies.ts';
import {
  computePlaygroundReceipt,
  PLAYGROUND_PRESETS,
  type GoalDraftPrefill,
  type PlaygroundFriend,
  type PlaygroundGoalPreset,
} from '../../utils/playgroundMath.ts';
import { AnimatedMoney } from '../skiper/skiper37.tsx';
import { CurrencyPicker } from '../ui/CurrencyPicker.tsx';
import { AddFriendForm } from '../ui/AddFriendForm.tsx';
import { AvatarBadge } from '../ui/Primitives.tsx';
import { downloadReceiptImage } from '../../lib/receiptImage.ts';

interface PiggyPlaygroundProps {
  onStartGoal: (draft: GoalDraftPrefill) => void;
  defaultCurrency?: CurrencyCode;
}

const PRESET_ICONS: Record<PlaygroundGoalPreset['id'], typeof Plane> = {
  trip: Plane,
  phone: Smartphone,
  concert: Music,
  gift: Gift,
  custom: Sparkles,
};

const INITIAL_FRIENDS: PlaygroundFriend[] = [
  { id: 'f-1', name: 'Me', avatar: 'navy' },
  { id: 'f-2', name: 'Dev', avatar: 'slate' },
  { id: 'f-3', name: 'Maya', avatar: 'mint' },
  { id: 'f-4', name: 'Kabir', avatar: 'violet' },
  { id: 'f-5', name: 'Rhea', avatar: 'teal' },
];

export function PiggyPlayground({ onStartGoal, defaultCurrency = 'INR' }: PiggyPlaygroundProps) {
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const cfg = getCurrencyConfig(currency);

  const [presetId, setPresetId] = useState<PlaygroundGoalPreset['id']>('trip');
  const [goalName, setGoalName] = useState('Weekend Getaway');
  const [targetAmount, setTargetAmount] = useState(() => getCurrencyConfig(defaultCurrency).presetTargets.trip);
  const [targetHistory, setTargetHistory] = useState<number[]>([]);
  const [savedAmount, setSavedAmount] = useState(() =>
    defaultCurrency === 'INR'
      ? 10000
      : roundToCurrencyUnit(getCurrencyConfig(defaultCurrency).presetTargets.trip * 0.25, defaultCurrency),
  );
  const [friends, setFriends] = useState<PlaygroundFriend[]>(INITIAL_FRIENDS);
  const [daysLeft, setDaysLeft] = useState(40);
  const [receiptFlash, setReceiptFlash] = useState(0);
  const [sharedOk, setSharedOk] = useState(false);

  const [showAddFriend, setShowAddFriend] = useState(false);
  const [editingFriendId, setEditingFriendId] = useState<string | null>(null);

  const activePreset =
    PLAYGROUND_PRESETS.find((p) => p.id === presetId) ?? PLAYGROUND_PRESETS[0];

  const receipt = useMemo(
    () =>
      computePlaygroundReceipt({
        currency,
        targetAmount,
        savedAmount,
        friends: Math.max(1, friends.length),
        daysLeft,
      }),
    [currency, targetAmount, savedAmount, friends.length, daysLeft],
  );

  const bumpReceipt = () => setReceiptFlash((k) => k + 1);

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    const nextCfg = getCurrencyConfig(nextCurrency);
    const nextTarget = nextCfg.presetTargets[presetId];
    setCurrency(nextCurrency);
    setTargetHistory([]);
    setTargetAmount(nextTarget);
    setSavedAmount(
      nextCurrency === 'INR' && presetId === 'trip'
        ? 10000
        : roundToCurrencyUnit(nextTarget * 0.25, nextCurrency),
    );
    // Clear custom shares because currency unit changed
    setFriends((prev) => prev.map((f) => ({ ...f, customShare: undefined })));
    bumpReceipt();
  };

  const selectPreset = (p: PlaygroundGoalPreset) => {
    const suggested = cfg.presetTargets[p.id];
    setPresetId(p.id);
    setGoalName(p.defaultName);
    setTargetHistory((h) => [...h.slice(-15), targetAmount]);
    setTargetAmount(suggested);
    if (savedAmount > suggested) setSavedAmount(suggested);
    bumpReceipt();
  };

  const addMoney = (amount: number, _idx: number) => {
    const maxCap = cfg.presetTargets.phone * 20;
    setTargetHistory((h) => [...h.slice(-15), targetAmount]);
    setTargetAmount((prev) => roundToCurrencyUnit(Math.min(maxCap, prev + amount), currency));
    bumpReceipt();
  };

  const handleUndo = () => {
    if (targetHistory.length === 0) return;
    const previous = targetHistory[targetHistory.length - 1];
    setTargetHistory((h) => h.slice(0, -1));
    setTargetAmount(previous);
    if (savedAmount > previous) setSavedAmount(previous);
    bumpReceipt();
  };

  const handleRemoveFriend = (id: string) => {
    if (friends.length <= 1) return;
    setFriends((prev) => prev.filter((f) => f.id !== id));
    if (editingFriendId === id) setEditingFriendId(null);
    bumpReceipt();
  };

  const handleShareReceipt = () => {
    downloadReceiptImage(goalName, receipt, friends);
    setSharedOk(true);
    window.setTimeout(() => setSharedOk(false), 2200);
  };

  const handleStartThisGoal = () => {
    onStartGoal({
      name: goalName.trim() || activePreset.defaultName,
      category: activePreset.category,
      currency,
      targetAmount: receipt.targetAmount,
      expectedMembers: Math.max(1, friends.length),
      deadline: receipt.deadlineDate,
      friends,
    });
  };

  const customTotal = friends.reduce((sum, f) => sum + (f.customShare && f.customShare > 0 ? f.customShare : 0), 0);
  const hasCustomShares = friends.some((f) => f.customShare && f.customShare > 0);
  const fillPct = receipt.targetAmount > 0 ? Math.min(100, (receipt.savedAmount / receipt.targetAmount) * 100) : 0;

  const moodMeta = {
    chill: { cls: 'bg-[#E7FBF4] text-[#0E7A55]', label: 'Comfortable' },
    focused: { cls: 'bg-[#FFF0F6] text-[#B32963]', label: 'Focused' },
    sweating: { cls: 'bg-[#FEECEE] text-[#B4232C]', label: 'Stretch' },
  }[receipt.mood];

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col justify-center py-4">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D94682]">
            Split calculator
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#12102B] sm:text-4xl">
            Plan your shared target
          </h1>
          <p className="mt-1 text-sm text-[#5D5878]">
            Choose a currency, add friends by name, and see exact daily, weekly, and monthly amounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-48">
            <CurrencyPicker value={currency} onChange={handleCurrencyChange} compact />
          </div>
          <span className={`inline-flex items-center rounded-lg px-3 py-2 text-xs font-semibold ${moodMeta.cls}`}>
            Pace: {moodMeta.label}
          </span>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* LEFT & CENTRE: Configuration */}
        <div className="min-w-0 space-y-5 lg:col-span-7">
          {/* Goal & Target Card */}
          <div className="penny-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5D5878]">Goal template</span>
              <div className="flex flex-wrap gap-1.5">
                {PLAYGROUND_PRESETS.map((p) => {
                  const Icon = PRESET_ICONS[p.id];
                  const active = presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => selectPreset(p)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                          : 'border-[#12102B]/12 bg-white text-[#363254] hover:border-[#12102B]/30 hover:bg-[#FFF8F0]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pg-goal-name" className="mb-1.5 block text-xs font-semibold text-[#363254]">
                  Goal name
                </label>
                <input
                  id="pg-goal-name"
                  type="text"
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  className="penny-input w-full px-3.5 py-2 text-sm font-medium"
                />
              </div>

              <div>
                <label htmlFor="pg-target-input" className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#363254]">
                  <span>Target amount ({cfg.symbol})</span>
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={targetHistory.length === 0}
                    title="Undo target change"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5D5878] hover:text-[#12102B] disabled:opacity-35"
                  >
                    <Undo2 className="h-3 w-3" />
                    Undo
                  </button>
                </label>
                <input
                  id="pg-target-input"
                  type="number"
                  min={cfg.minTarget}
                  step={cfg.smallestUnit}
                  value={targetAmount}
                  onChange={(e) => {
                    const val = Math.max(cfg.minTarget, Number(e.target.value) || 0);
                    setTargetHistory((h) => [...h.slice(-15), targetAmount]);
                    setTargetAmount(val);
                    if (savedAmount > val) setSavedAmount(val);
                    bumpReceipt();
                  }}
                  className="penny-input w-full px-3.5 py-2 font-money text-sm font-semibold"
                />
              </div>
            </div>

            {/* Currency-aware quick add buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#5D5878]">Quick add:</span>
              {cfg.coinPresets.map((amt, idx) => (
                <button
                  key={`${currency}-${amt}`}
                  type="button"
                  onClick={() => addMoney(amt, idx)}
                  className="rounded-lg border border-[#12102B]/15 bg-[#FFF8F0] px-3 py-1.5 font-money text-xs font-semibold text-[#12102B] transition-colors hover:border-[#12102B]/35 hover:bg-[#FFF0F6]"
                >
                  +{formatMoney(amt, currency)}
                </button>
              ))}
            </div>

            {/* Already saved & Deadline */}
            <div className="grid gap-4 border-t border-[#12102B]/10 pt-4 sm:grid-cols-2">
              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#363254]">
                  <label htmlFor="pg-saved-input">Already saved ({cfg.symbol})</label>
                  <span className="font-money text-[#5D5878]">{Math.round(fillPct)}%</span>
                </div>
                <input
                  id="pg-saved-input"
                  type="number"
                  min={0}
                  max={targetAmount}
                  step={cfg.smallestUnit}
                  value={savedAmount}
                  onChange={(e) => {
                    const val = Math.max(0, Math.min(targetAmount, Number(e.target.value) || 0));
                    setSavedAmount(val);
                    bumpReceipt();
                  }}
                  className="penny-input mb-2.5 w-full px-3.5 py-2 font-money text-sm font-semibold"
                />
                <input
                  type="range"
                  min={0}
                  max={targetAmount}
                  step={Math.max(cfg.smallestUnit, Math.round(targetAmount / 100))}
                  value={savedAmount}
                  onChange={(e) => {
                    setSavedAmount(Number(e.target.value));
                    bumpReceipt();
                  }}
                  className="coin-slider"
                  aria-label="Already saved slider"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#363254]">
                  <label htmlFor="pg-days-input">Timeline (days)</label>
                  <span className="font-money text-[#5D5878]">{receipt.deadlineDate}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease days by 5"
                    onClick={() => {
                      setDaysLeft((d) => Math.max(1, d - 5));
                      bumpReceipt();
                    }}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#12102B]/15 bg-white text-[#12102B] hover:bg-[#FFF8F0]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="pg-days-input"
                    type="number"
                    min={1}
                    max={365}
                    value={daysLeft}
                    onChange={(e) => {
                      setDaysLeft(Math.max(1, Math.min(365, Math.round(Number(e.target.value) || 1))));
                      bumpReceipt();
                    }}
                    className="penny-input w-full py-2 text-center font-money text-sm font-semibold"
                  />
                  <button
                    type="button"
                    aria-label="Increase days by 5"
                    onClick={() => {
                      setDaysLeft((d) => Math.min(365, d + 5));
                      bumpReceipt();
                    }}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#12102B]/15 bg-white text-[#12102B] hover:bg-[#FFF8F0]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  {[30, 40, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDaysLeft(d);
                        bumpReceipt();
                      }}
                      className={`flex-1 rounded-lg border py-1 font-money text-xs font-medium transition-colors ${
                        daysLeft === d
                          ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                          : 'border-[#12102B]/12 bg-white text-[#5D5878] hover:border-[#12102B]/30'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Friends by Name Card */}
          <div className="penny-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#12102B]">
                  People splitting ({friends.length})
                </h2>
                <p className="text-xs text-[#5D5878]">
                  Add friends by name now—no account required.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingFriendId(null);
                  setShowAddFriend((v) => !v);
                }}
                disabled={friends.length >= 20}
                className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add friend
              </button>
            </div>

            {showAddFriend ? (
              <div className="rounded-xl border border-[#12102B]/12 bg-[#FFF8F0]/70 p-4">
                <AddFriendForm
                  currency={currency}
                  showShareAmount
                  compact
                  submitLabel="Add to plan"
                  onCancel={() => setShowAddFriend(false)}
                  onSubmit={(input) => {
                    setFriends((prev) => [
                      ...prev,
                      {
                        id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        name: input.name,
                        email: input.email,
                        avatar: input.avatar,
                        customShare: input.individualTarget,
                      },
                    ]);
                    setShowAddFriend(false);
                    bumpReceipt();
                  }}
                />
              </div>
            ) : null}

            <ul className="grid gap-2 sm:grid-cols-2">
              {friends.map((friend) => {
                const isEditing = editingFriendId === friend.id;
                const displayShare =
                  friend.customShare && friend.customShare > 0
                    ? friend.customShare
                    : receipt.perPersonTotal;

                if (isEditing) {
                  return (
                    <li
                      key={friend.id}
                      className="col-span-full rounded-xl border border-[#12102B]/15 bg-[#FFF8F0]/70 p-4"
                    >
                      <AddFriendForm
                        currency={currency}
                        showShareAmount
                        compact
                        initial={{
                          name: friend.name,
                          email: friend.email,
                          avatar: friend.avatar,
                          individualTarget: friend.customShare,
                        }}
                        submitLabel="Save"
                        onCancel={() => setEditingFriendId(null)}
                        onSubmit={(input) => {
                          setFriends((prev) =>
                            prev.map((f) =>
                              f.id === friend.id
                                ? {
                                    ...f,
                                    name: input.name,
                                    email: input.email,
                                    avatar: input.avatar,
                                    customShare: input.individualTarget,
                                  }
                                : f,
                            ),
                          );
                          setEditingFriendId(null);
                          bumpReceipt();
                        }}
                      />
                    </li>
                  );
                }

                return (
                  <li
                    key={friend.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-[#12102B]/10 bg-white px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarBadge name={friend.name} avatar={friend.avatar} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#12102B]">{friend.name}</p>
                        <p className="truncate font-money text-[11px] text-[#5D5878]">
                          {formatMoney(displayShare, currency)}
                          {friend.customShare && friend.customShare > 0 ? ' custom' : ' share'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddFriend(false);
                          setEditingFriendId(friend.id);
                        }}
                        aria-label={`Edit ${friend.name}`}
                        className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#F4ECE1] hover:text-[#12102B]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={friends.length <= 1}
                        onClick={() => handleRemoveFriend(friend.id)}
                        aria-label={`Remove ${friend.name}`}
                        className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FEECEE] hover:text-[#B4232C] disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {hasCustomShares ? (
              <p className="text-xs text-[#5D5878]">
                Custom shares specified total{' '}
                <span className="font-money font-semibold text-[#12102B]">
                  {formatMoney(customTotal, currency)}
                </span>{' '}
                (receipt pace below shows equal split reference).
              </p>
            ) : null}
          </div>
        </div>

        {/* RIGHT: Clean Savings Receipt */}
        <div className="min-w-0 lg:col-span-5 lg:sticky lg:top-20">
          <motion.div
            key={receiptFlash}
            initial={{ y: -2 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.16 }}
            className="penny-card overflow-hidden"
          >
            <div className="border-b border-[#12102B]/10 bg-[#12102B] px-5 py-4 text-[#FFF8F0]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFF8F0]/60">
                  Savings plan · {currency}
                </p>
                <span className="font-money text-xs font-semibold text-[#FF7AAE]">
                  {Math.round(receipt.percentComplete)}% saved
                </span>
              </div>
              <h2 className="mt-1 truncate font-display text-xl font-bold">
                {goalName || activePreset.defaultName}
              </h2>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#FFF8F0]/15">
                <motion.div
                  className="h-full rounded-full bg-[#FF7AAE]"
                  initial={false}
                  animate={{ width: `${fillPct}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between text-[#5D5878]">
                  <span>Total target</span>
                  <AnimatedMoney
                    value={receipt.targetAmount}
                    currency={currency}
                    className="font-semibold text-[#12102B]"
                  />
                </div>
                <div className="flex items-center justify-between text-[#5D5878]">
                  <span>Already saved</span>
                  <AnimatedMoney
                    value={receipt.savedAmount}
                    currency={currency}
                    className="font-semibold text-[#12102B]"
                  />
                </div>
                <div className="flex items-center justify-between text-[#5D5878]">
                  <span>Each person&apos;s share</span>
                  <AnimatedMoney
                    value={receipt.perPersonTotal}
                    currency={currency}
                    className="font-semibold text-[#12102B]"
                  />
                </div>
                <div className="flex items-center justify-between border-t border-[#12102B]/10 pt-2.5 text-base font-bold text-[#12102B]">
                  <span>Left per person</span>
                  <AnimatedMoney
                    value={receipt.perPersonLeft}
                    currency={currency}
                    className="text-lg font-bold text-[#12102B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#FFF8F0] p-3 text-center border border-[#12102B]/10">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5D5878]">
                    Per day
                  </p>
                  <AnimatedMoney
                    value={receipt.dailyEach}
                    currency={currency}
                    className="mt-1 text-sm sm:text-base font-bold text-[#12102B]"
                  />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5D5878]">
                    Per week
                  </p>
                  <AnimatedMoney
                    value={receipt.weeklyEach}
                    currency={currency}
                    className="mt-1 text-sm sm:text-base font-bold text-[#12102B]"
                  />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5D5878]">
                    Per month
                  </p>
                  <AnimatedMoney
                    value={receipt.monthlyEach}
                    currency={currency}
                    className="mt-1 text-sm sm:text-base font-bold text-[#12102B]"
                  />
                </div>
              </div>

              <p className="text-center text-xs text-[#5D5878]">{receipt.moodLabel}</p>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleStartThisGoal}
                  className="penny-btn penny-btn-pink flex w-full items-center justify-center gap-2 py-2.5 text-sm"
                >
                  <span>Start this goal</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleShareReceipt}
                  className="penny-btn penny-btn-cream flex w-full items-center justify-center gap-2 py-2 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{sharedOk ? 'Receipt saved' : 'Download receipt'}</span>
                </button>
              </div>
            </div>
          </motion.div>

          <p className="mt-2.5 text-center font-money text-[11px] text-[#5D5878]">
            Rounded up to {formatMoney(cfg.smallestUnit, currency)} ·{' '}
            {formatMoney(Math.max(0, receipt.targetAmount - receipt.savedAmount), currency)} left total
          </p>
        </div>
      </div>
    </div>
  );
}
