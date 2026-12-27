import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import {
  ensureAudioUnlocked,
  isSoundMuted,
  playCoinDropAndClink,
  setSoundMuted,
} from '../../lib/coinAudio.ts';

interface IntroScreenProps {
  onComplete: () => void;
}

const CURRENCY_TOKENS = [
  { symbol: '₹', word: 'rupee' },
  { symbol: '$', word: 'dollar' },
  { symbol: '€', word: 'euro' },
  { symbol: '£', word: 'pound' },
  { symbol: '¥', word: 'yen' },
  { symbol: 'AED', word: 'dirham' },
  { symbol: 'S$', word: 'singapore dollar' },
  { symbol: 'A$', word: 'australian dollar' },
  { symbol: 'C$', word: 'canadian dollar' },
];

const COIN_DROPS = [
  { id: 0, startMs: 420, impactMs: 780, pitch: 0.96 },
  { id: 1, startMs: 920, impactMs: 1280, pitch: 1.08 },
  { id: 2, startMs: 1420, impactMs: 1780, pitch: 1.2 },
];

function shuffleArray<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Penny loading screen (~3s) built as a React component.
 * Note: The referenced `penny-loader.html` file was not attached or present in the workspace,
 * so this implements the matching sequence directly: sleek minimal piggy silhouette,
 * 3 pennies dropping one by one with Web Audio clinks, reshuffled currency words,
 * curved wipe reveal into Home, mute toggle, Tap for sound fallback, Skip, and reduced-motion support.
 */
export function IntroScreen({ onComplete }: IntroScreenProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeDrop, setActiveDrop] = useState(-1);
  const [bounceTick, setBounceTick] = useState(0);
  const [wordList] = useState(() => shuffleArray(CURRENCY_TOKENS));
  const [wordIdx, setWordIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [sequenceKey, setSequenceKey] = useState(0);

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  const clearScheduled = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const finishNow = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearScheduled();
    onComplete();
  }, [clearScheduled, onComplete]);

  const startSequence = useCallback(
    async (attemptAudioUnlock: boolean) => {
      clearScheduled();
      setActiveDrop(-1);
      setBounceTick(0);
      setProgress(0);
      setExiting(false);

      const isReduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      setReducedMotion(isReduced);

      if (isReduced) {
        finishNow();
        return;
      }

      const unlocked = await ensureAudioUnlocked();
      if (attemptAudioUnlock) {
        setAudioBlocked(!unlocked && !isSoundMuted());
      } else {
        setAudioBlocked(!unlocked && !isSoundMuted());
      }

      // Cycle reshuffled currency words smoothly across the ~2.5s active window
      for (let i = 1; i <= 5; i += 1) {
        timersRef.current.push(
          window.setTimeout(() => {
            setWordIdx(i % wordList.length);
          }, i * 420),
        );
      }

      // 3 pennies drop one by one with Web Audio clink
      COIN_DROPS.forEach((drop, idx) => {
        timersRef.current.push(
          window.setTimeout(() => {
            setActiveDrop(idx);
            if (!isSoundMuted()) {
              playCoinDropAndClink(0.14, drop.pitch);
            }
          }, drop.startMs),
        );

        timersRef.current.push(
          window.setTimeout(() => {
            setBounceTick((t) => t + 1);
          }, drop.impactMs),
        );
      });

      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const pct = Math.min(100, Math.round((elapsed / 2400) * 100));
        setProgress(pct);
        if (elapsed < 2400) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          setProgress(100);
        }
      };
      rafRef.current = requestAnimationFrame(tick);

      // Curved wipe reveal into Home
      timersRef.current.push(
        window.setTimeout(() => setExiting(true), 2450),
        window.setTimeout(() => finishNow(), 3050),
      );
    },
    [clearScheduled, finishNow, wordList.length],
  );

  useEffect(() => {
    void startSequence(false);
    return () => clearScheduled();
  }, [sequenceKey, startSequence, clearScheduled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishNow();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finishNow]);

  const handleToggleMute = async () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) {
      const ok = await ensureAudioUnlocked();
      setAudioBlocked(!ok);
    } else {
      setAudioBlocked(false);
    }
  };

  const handleTapForSound = async () => {
    setMuted(false);
    setSoundMuted(false);
    const ok = await ensureAudioUnlocked();
    setAudioBlocked(!ok);
    setSequenceKey((k) => k + 1);
  };

  const currentToken = wordList[wordIdx] ?? CURRENCY_TOKENS[0];

  if (reducedMotion) return null;

  return (
    <motion.div
      className="fixed inset-0 z-50 overflow-hidden select-none pointer-events-auto"
      role="status"
      aria-live="polite"
      aria-label="Loading Penny"
      initial={false}
      animate={exiting ? { y: '-100%' } : { y: '0%' }}
      transition={{ duration: 0.6, ease: [0.76, 0, 0.24, 1] }}
    >
      {/* Ink navy background panel */}
      <div className="absolute inset-0 bg-[#12102B]" />

      {/* Curved bottom edge creates the smooth curved wipe reveal */}
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -bottom-[118px] left-0 h-[120px] w-full"
        aria-hidden="true"
      >
        <path d="M0,0 L1440,0 L1440,20 Q720,120 0,20 Z" fill="#12102B" />
      </svg>

      {/* Utility controls */}
      <div className="absolute right-5 top-5 z-20 flex items-center gap-2">
        {audioBlocked && !muted ? (
          <button
            type="button"
            onClick={() => void handleTapForSound()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF7AAE]/50 bg-[#FF7AAE]/12 px-3 py-1.5 text-xs font-semibold text-[#FF7AAE] transition-colors hover:bg-[#FF7AAE] hover:text-[#12102B]"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Tap for sound</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => void handleToggleMute()}
          aria-label={muted ? 'Unmute coin sounds' : 'Mute coin sounds'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#FFF8F0]/20 text-[#FFF8F0]/80 transition-colors hover:border-[#FFF8F0]/50 hover:text-[#FFF8F0]"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={finishNow}
          className="rounded-xl border border-[#FFF8F0]/20 px-3 py-1.5 text-xs font-medium text-[#FFF8F0]/85 transition-colors hover:border-[#FFF8F0]/50 hover:text-[#FFF8F0]"
        >
          Skip
        </button>
      </div>

      {/* Center minimal stage */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-6 text-[#FFF8F0]">
        {/* Brand eyebrow */}
        <p className="mb-8 font-display text-sm font-semibold tracking-[0.18em] uppercase text-[#FFF8F0]/55">
          Penny
        </p>

        {/* Minimal piggy silhouette + dropping coins */}
        <div className="relative flex flex-col items-center">
          <div className="relative h-20 w-24 pointer-events-none">
            <AnimatePresence>
              {COIN_DROPS.map((drop, idx) =>
                activeDrop === idx ? (
                  <motion.div
                    key={`${sequenceKey}-${drop.id}`}
                    initial={{ y: -12, opacity: 0, scale: 0.9 }}
                    animate={{ y: 74, opacity: [0, 1, 1, 0], scale: [0.9, 1, 0.85, 0.7] }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.36, ease: [0.5, 0, 0.75, 0.35] }}
                    className="absolute left-1/2 -ml-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#12102B]/30 bg-[#F5B921] font-money text-[11px] font-bold text-[#12102B]"
                  >
                    {currentToken.symbol.slice(0, 2)}
                  </motion.div>
                ) : null,
              )}
            </AnimatePresence>
          </div>

          <motion.svg
            key={bounceTick}
            viewBox="0 0 220 150"
            className="h-auto w-44 sm:w-52"
            initial={false}
            animate={bounceTick > 0 ? { scaleY: [1, 0.94, 1.02, 1], scaleX: [1, 1.03, 0.99, 1] } : { scale: 1 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            aria-hidden="true"
          >
            {/* Subtle coin slot highlight */}
            <rect x="86" y="24" width="38" height="5" rx="2.5" fill="#FFF8F0" fillOpacity="0.22" />
            {/* Sleek minimal piggy silhouette */}
            <path
              d="M46 78 C 36 76, 30 66, 38 62 M68 112 L68 128 C68 132 74 134 80 134 C86 134 90 130 90 124 L90 116 C100 118 114 118 126 116 L126 124 C126 130 130 134 136 134 C142 134 148 132 148 128 L148 112 C164 106 174 96 176 86 L186 86 C192 86 196 81 196 74 C196 67 192 62 186 62 L176 62 C172 46 158 34 138 30 C138 22 132 18 124 22 L116 28 C108 27 98 27 88 29 C64 34 46 54 46 78 Z"
              fill="#FF7AAE"
            />
            {/* Minimal coin slot cutout */}
            <rect x="88" y="34" width="34" height="5" rx="2.5" fill="#12102B" />
            {/* Simple eye dot */}
            <circle cx="152" cy="64" r="3.5" fill="#12102B" />
            {/* Subtle nostril dots */}
            <circle cx="185" cy="72" r="1.8" fill="#12102B" opacity="0.6" />
            <circle cx="185" cy="77" r="1.8" fill="#12102B" opacity="0.6" />
            {/* Crisp tail curl */}
            <path
              d="M46 74 C 34 74, 30 62, 40 58 C 46 56, 48 64, 42 66"
              stroke="#FF7AAE"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />
          </motion.svg>
        </div>

        {/* Reshuffled currency words */}
        <div className="mt-6 h-8 flex items-center justify-center overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.p
              key={currentToken.word}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2 font-display text-lg font-semibold text-[#FFF8F0]"
            >
              <span className="font-money text-[#FF7AAE]">{currentToken.symbol}</span>
              <span className="text-[#FFF8F0]/80">Every {currentToken.word} counts</span>
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Clean thin progress bar */}
        <div className="mt-5 w-48">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-[#FFF8F0]/14">
            <motion.div
              className="h-full rounded-full bg-[#FF7AAE]"
              initial={false}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.12, ease: 'easeOut' }}
            />
          </div>
          <p className="mt-2 text-center font-money text-[11px] font-medium text-[#FFF8F0]/50 tabular-nums">
            {progress}%
          </p>
        </div>
      </div>
    </motion.div>
  );
}
