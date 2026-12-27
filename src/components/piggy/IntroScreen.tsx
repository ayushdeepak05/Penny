import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import {
  ensureAudioUnlocked,
  isSoundMuted,
  playCoinDropAndClink,
  setSoundMuted,
} from '../../lib/coinAudio.ts';
import { PiggyBankSvg } from './PiggyIllustration.tsx';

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

const PROGRESS_DURATION_MS = 4400;
const WIPE_DURATION_MS = 600;
const TOTAL_DURATION_MS = PROGRESS_DURATION_MS + WIPE_DURATION_MS; // 5000ms
const SAFETY_FALLBACK_MS = 7000;
const REDUCED_MOTION_FADE_MS = 320;
const WORD_INTERVAL_MS = 580;

const COIN_DROPS = [
  { id: 0, startMs: 320, impactMs: 740, pitch: 0.94 },
  { id: 1, startMs: 1100, impactMs: 1520, pitch: 1.02 },
  { id: 2, startMs: 1880, impactMs: 2300, pitch: 1.1 },
  { id: 3, startMs: 2660, impactMs: 3080, pitch: 1.18 },
  { id: 4, startMs: 3440, impactMs: 3860, pitch: 1.26 },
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
 * 5-second Penny intro loading screen.
 * - Timer runs purely off performance.now() + setTimeout/rAF — never awaits audio, images, or data.
 * - Independent 7-second safety fallback guarantees Home always opens.
 * - Uses the glossy illustrated PiggyBankSvg (penny-loader.html was not attached to this workspace).
 */
export function IntroScreen({ onComplete }: IntroScreenProps) {
  const [reducedMotion] = useState(() => {
    try {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  });
  const [wordList] = useState(() => shuffleArray(CURRENCY_TOKENS));
  const [wordIdx, setWordIdx] = useState(0);
  const [activeDrop, setActiveDrop] = useState(-1);
  const [happyBounce, setHappyBounce] = useState(false);
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [audioBlocked, setAudioBlocked] = useState(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  // Lock page scrolling while the loading screen is visible
  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, []);

  // Main mount-only sequence (empty deps so re-renders never restart the timer)
  useEffect(() => {
    let cancelled = false;
    doneRef.current = false;

    const clearAll = () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    const finishOnce = () => {
      if (doneRef.current) return;
      doneRef.current = true;
      clearAll();
      onCompleteRef.current();
    };

    // Absolute 7-second safety fallback so Home always opens
    const safetyTimer = window.setTimeout(finishOnce, SAFETY_FALLBACK_MS);
    timersRef.current.push(safetyTimer);

    if (reducedMotion) {
      timersRef.current.push(
        window.setTimeout(() => setExiting(true), 40),
        window.setTimeout(finishOnce, REDUCED_MOTION_FADE_MS),
      );
      return () => {
        cancelled = true;
        clearAll();
      };
    }

    // Fire-and-forget audio unlock — NEVER awaited, NEVER blocks the timer
    if (!isSoundMuted()) {
      ensureAudioUnlocked(900)
        .then((unlocked) => {
          if (!cancelled && !isSoundMuted()) {
            setAudioBlocked(!unlocked);
          }
        })
        .catch(() => {
          if (!cancelled && !isSoundMuted()) {
            setAudioBlocked(true);
          }
        });
    }

    // Smooth 0 → 100% progress over 4.4s driven purely by elapsed time
    const startTime = performance.now();
    const updateProgress = () => {
      if (cancelled || doneRef.current) return;
      const elapsed = performance.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / PROGRESS_DURATION_MS) * 100));
      setProgress(pct);
      if (elapsed < PROGRESS_DURATION_MS) {
        rafRef.current = requestAnimationFrame(updateProgress);
      } else {
        setProgress(100);
      }
    };
    rafRef.current = requestAnimationFrame(updateProgress);

    // Fallback interval keeps progress advancing even if rAF is throttled in a background tab
    intervalRef.current = window.setInterval(() => {
      if (cancelled || doneRef.current) return;
      const elapsed = performance.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / PROGRESS_DURATION_MS) * 100));
      setProgress(pct);
      if (pct >= 100 && intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }, 120);

    // Cycle randomized currency words smoothly across the 4.4s window
    const wordSwaps = Math.floor(PROGRESS_DURATION_MS / WORD_INTERVAL_MS);
    for (let i = 1; i <= wordSwaps; i += 1) {
      timersRef.current.push(
        window.setTimeout(() => {
          if (!cancelled) setWordIdx(i % wordList.length);
        }, i * WORD_INTERVAL_MS),
      );
    }

    // Drop 5 pennies one by one with optional Web Audio clinks
    COIN_DROPS.forEach((drop, idx) => {
      timersRef.current.push(
        window.setTimeout(() => {
          if (cancelled) return;
          setActiveDrop(idx);
          if (!isSoundMuted()) {
            try {
              const played = playCoinDropAndClink(0, drop.pitch);
              if (!played) {
                setAudioBlocked(true);
              }
            } catch {
              setAudioBlocked(true);
            }
          }
        }, drop.startMs),
      );

      timersRef.current.push(
        window.setTimeout(() => {
          if (cancelled) return;
          setHappyBounce(true);
        }, drop.impactMs),
      );

      timersRef.current.push(
        window.setTimeout(() => {
          if (cancelled) return;
          setHappyBounce(false);
        }, drop.impactMs + 340),
      );
    });

    // Trigger curved wipe at 4.4s and complete at 5.0s
    timersRef.current.push(
      window.setTimeout(() => {
        if (!cancelled) {
          setProgress(100);
          setExiting(true);
        }
      }, PROGRESS_DURATION_MS),
      window.setTimeout(finishOnce, TOTAL_DURATION_MS),
    );

    return () => {
      cancelled = true;
      clearAll();
    };
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) {
      void ensureAudioUnlocked(900)
        .then((ok) => setAudioBlocked(!ok))
        .catch(() => setAudioBlocked(true));
    } else {
      setAudioBlocked(false);
    }
  };

  const handleTapForSound = () => {
    setMuted(false);
    setSoundMuted(false);
    void ensureAudioUnlocked(900)
      .then((ok) => {
        setAudioBlocked(!ok);
        if (ok) {
          try {
            playCoinDropAndClink(0, 1.05);
          } catch {
            // Audio failure must never interrupt loading
          }
        }
      })
      .catch(() => setAudioBlocked(true));
  };

  const currentToken = wordList[wordIdx] ?? CURRENCY_TOKENS[0];

  if (reducedMotion) {
    return (
      <motion.div
        data-testid="intro-screen"
        data-reduced-motion="true"
        role="status"
        aria-live="polite"
        aria-label="Loading Penny"
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#12102B] text-[#FFF8F0]"
        initial={{ opacity: 1 }}
        animate={{ opacity: exiting ? 0 : 1 }}
        transition={{ duration: 0.26, ease: 'easeOut' }}
      >
        <p className="font-display text-2xl font-extrabold tracking-tight text-[#FFF8F0]">
          Penny<span className="text-[#FF7AAE]">.</span>
        </p>
      </motion.div>
    );
  }

  return (
    <motion.div
      data-testid="intro-screen"
      role="status"
      aria-live="polite"
      aria-label="Loading Penny"
      className="fixed inset-0 z-50 overflow-visible select-none pointer-events-auto"
      initial={false}
      animate={exiting ? { y: 'calc(-100% - 140px)' } : { y: '0%' }}
      transition={{ duration: WIPE_DURATION_MS / 1000, ease: [0.76, 0, 0.24, 1] }}
    >
      {/* Ink navy background panel */}
      <div className="absolute inset-0 bg-[#12102B]" />

      {/* Soft ambient glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(255, 122, 174, 0.26) 0%, rgba(123, 92, 255, 0.14) 36%, rgba(18, 16, 43, 0) 70%)',
        }}
        aria-hidden="true"
      />

      {/* Curved bottom edge creates the curved wipe reveal */}
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -bottom-[118px] left-0 h-[120px] w-full"
        aria-hidden="true"
      >
        <path d="M0,0 L1440,0 L1440,18 Q720,120 0,18 Z" fill="#12102B" />
      </svg>

      {/* Mute control (Skip button removed) */}
      <div className="absolute right-5 top-5 z-20 flex items-center gap-2">
        {audioBlocked && !muted ? (
          <button
            type="button"
            onClick={handleTapForSound}
            data-testid="intro-sound-prompt"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF7AAE]/55 bg-[#FF7AAE]/15 px-3 py-1.5 text-xs font-semibold text-[#FF7AAE] transition-colors hover:bg-[#FF7AAE] hover:text-[#12102B]"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Tap for sound</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={handleToggleMute}
          data-testid="intro-mute-btn"
          aria-label={muted ? 'Unmute coin sounds' : 'Mute coin sounds'}
          aria-pressed={muted}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#FFF8F0]/22 bg-[#12102B]/55 text-[#FFF8F0]/85 transition-colors hover:border-[#FFF8F0]/55 hover:text-[#FFF8F0]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Center stage */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-6 text-[#FFF8F0]">
        <p className="mb-4 font-display text-sm font-bold tracking-[0.22em] uppercase text-[#FFF8F0]/60">
          Penny
        </p>

        {/* Dropping pennies + glossy illustrated piggy bank */}
        <div className="relative mt-6 w-56 sm:w-64">
          <div className="pointer-events-none absolute inset-x-0 -top-16 bottom-[68%] z-10 overflow-visible">
            <AnimatePresence>
              {COIN_DROPS.map((drop, idx) =>
                activeDrop === idx ? (
                  <motion.div
                    key={drop.id}
                    initial={{ y: -10, opacity: 0, scale: 0.85, rotate: -14 }}
                    animate={{
                      y: [0, 54, 108],
                      opacity: [0, 1, 1, 0],
                      scale: [0.85, 1.04, 0.86, 0.6],
                      rotate: [-14, 6, 18],
                    }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.44, ease: [0.5, 0, 0.78, 0.35] }}
                    className="absolute left-[44.375%] top-0 -translate-x-1/2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#12102B] bg-gradient-to-br from-[#FFE07A] via-[#FFC83D] to-[#E5A00D] font-money text-xs font-extrabold text-[#12102B] shadow-[0_6px_16px_rgba(255,200,61,0.4)]"
                  >
                    {currentToken.symbol.slice(0, 2)}
                  </motion.div>
                ) : null,
              )}
            </AnimatePresence>
          </div>

          <PiggyBankSvg
            className="h-auto w-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.42)]"
            happy={happyBounce}
            bounce={happyBounce}
            fillPercent={progress}
            showCoinSlotHighlight={activeDrop >= 0}
          />
        </div>

        {/* Randomized currency words */}
        <div className="mt-5 flex h-9 items-center justify-center overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.p
              key={`${wordIdx}-${currentToken.word}`}
              data-testid="intro-currency-word"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="flex items-center gap-2 font-display text-xl font-bold text-[#FFF8F0]"
            >
              <span className="font-money text-[#FFC83D]">{currentToken.symbol}</span>
              <span className="text-[#FFF8F0]/88">Every {currentToken.word} counts</span>
            </motion.p>
          </AnimatePresence>
        </div>

        {/* Progress bar & percentage */}
        <div className="mt-5 w-56">
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            className="h-1.5 w-full overflow-hidden rounded-full bg-[#FFF8F0]/15"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF7AAE] via-[#FFC83D] to-[#2EE6A6]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p
            data-testid="intro-progress"
            className="mt-2 text-center font-money text-xs font-semibold text-[#FFF8F0]/65 tabular-nums"
          >
            {progress}%
          </p>
        </div>
      </div>
    </motion.div>
  );
}
