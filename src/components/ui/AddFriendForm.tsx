import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { AVATAR_PRESETS } from '../../shared/types.ts';
import { getCurrencyConfig, type CurrencyCode } from '../../shared/currencies.ts';

export interface NewFriendInput {
  name: string;
  email?: string;
  avatar: string;
  individualTarget?: number;
}

interface AddFriendFormProps {
  currency?: CurrencyCode;
  showShareAmount?: boolean;
  shareRequired?: boolean;
  initial?: Partial<NewFriendInput>;
  submitLabel?: string;
  submitting?: boolean;
  onCancel?: () => void;
  onSubmit: (friend: NewFriendInput) => void | Promise<void>;
  compact?: boolean;
}

export function AddFriendForm({
  currency = 'INR',
  showShareAmount = false,
  shareRequired = false,
  initial,
  submitLabel = 'Add friend',
  submitting = false,
  onCancel,
  onSubmit,
  compact = false,
}: AddFriendFormProps) {
  const cfg = getCurrencyConfig(currency);
  const [name, setName] = useState(initial?.name ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [avatar, setAvatar] = useState(initial?.avatar ?? AVATAR_PRESETS[0].id);
  const [share, setShare] = useState(
    initial?.individualTarget !== undefined && initial.individualTarget > 0
      ? String(initial.individualTarget)
      : '',
  );
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Friend name is required.');
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }

    let parsedShare: number | undefined;
    if (showShareAmount && share.trim() !== '') {
      const n = Number(share);
      if (!Number.isFinite(n) || n < 0) {
        setError('Share amount must be a valid non-negative number.');
        return;
      }
      parsedShare = n;
    } else if (showShareAmount && shareRequired) {
      setError('Please enter a share amount for this friend.');
      return;
    }

    await onSubmit({
      name: trimmedName,
      email: trimmedEmail || undefined,
      avatar,
      individualTarget: parsedShare,
    });

    if (!initial) {
      setName('');
      setEmail('');
      setShare('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className={`space-y-3 ${compact ? 'text-xs' : 'text-sm'}`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#363254]">
            Name <span className="text-[#D94682]">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rohan Mehta"
            maxLength={60}
            className="penny-input w-full px-3 py-2 text-xs sm:text-sm"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#363254]">
            Email <span className="font-normal text-[#5D5878]">(optional)</span>
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="rohan@example.com"
            maxLength={120}
            className="penny-input w-full px-3 py-2 text-xs sm:text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-[#363254]">Avatar colour</span>
          <div className="flex items-center gap-1.5">
            {AVATAR_PRESETS.map((preset) => {
              const active = avatar === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setAvatar(preset.id)}
                  title={preset.label}
                  aria-label={`Choose ${preset.label} colour`}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border text-[10px] font-bold transition-transform ${
                    preset.bg
                  } ${preset.text} ${
                    active ? 'scale-110 border-[#12102B] ring-2 ring-[#FF7AAE]/50' : 'border-[#12102B]/20'
                  }`}
                >
                  {(name.trim()[0] || 'F').toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>

        {showShareAmount ? (
          <div className="w-full sm:w-44">
            <label className="mb-1 block text-xs font-semibold text-[#363254]">
              Share ({cfg.symbol})
              {!shareRequired ? (
                <span className="font-normal text-[#5D5878]"> (optional)</span>
              ) : null}
            </label>
            <input
              type="number"
              min={0}
              step={cfg.smallestUnit}
              value={share}
              onChange={(e) => setShare(e.target.value)}
              placeholder={cfg.decimals > 0 ? '0.00' : '0'}
              className="penny-input w-full px-3 py-2 font-money text-xs sm:text-sm"
            />
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-[#E5484D]/25 bg-[#FEECEE] px-3 py-1.5 text-xs text-[#B4232C]">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="penny-btn penny-btn-cream px-3.5 py-1.5 text-xs"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={submitting}
          className="penny-btn penny-btn-ink inline-flex items-center gap-1.5 px-4 py-1.5 text-xs"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
