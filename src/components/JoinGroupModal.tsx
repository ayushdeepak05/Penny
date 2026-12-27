import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { GroupDetail } from '../shared/types.ts';

interface JoinGroupModalProps {
  open: boolean;
  onClose: () => void;
  onJoined: (group: GroupDetail) => void;
}

export function JoinGroupModal({ open, onClose, onJoined }: JoinGroupModalProps) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = code.trim();
    if (trimmed.length < 4) {
      setError('Enter a valid invitation code (for example PNY-TRIP26).');
      return;
    }

    setBusy(true);
    try {
      const res = await api.joinGroup(trimmed);
      setCode('');
      onJoined(res.group);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join group.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#12102B]/55 p-4 backdrop-blur-[3px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-group-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl border border-[#12102B]/12 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2
                id="join-group-title"
                className="font-display text-xl font-bold text-[#12102B]"
              >
                Join a savings group
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close join dialog"
                className="rounded-lg p-1.5 text-[#5D5878] hover:bg-[#FFF0F6] hover:text-[#12102B] transition-colors"
              >
                <X className="h-5 w-5" strokeWidth={1.9} />
              </button>
            </div>

            <p className="mt-1.5 text-sm text-[#5D5878]">
              Enter the unique invite code shared by your group owner.
            </p>

            {error ? (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[#FF5D5D]/35 bg-[#FF5D5D]/8 px-3.5 py-2.5 text-sm font-medium text-[#991B1B]"
              >
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="join-invite-code"
                  className="block text-xs font-semibold text-[#12102B]"
                >
                  Invitation code
                </label>
                <input
                  id="join-invite-code"
                  type="text"
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="PNY-TRIP26"
                  className="penny-input mt-1.5 w-full bg-white px-3.5 py-2.5 font-money text-base font-semibold uppercase tracking-wider text-[#12102B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="penny-btn penny-btn-cream px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="penny-btn penny-btn-pink px-5 py-2 text-sm disabled:opacity-60"
                >
                  {busy ? 'Joining...' : 'Join group'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
