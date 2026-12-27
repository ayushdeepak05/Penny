import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';

const MILESTONES = [25, 50, 75, 100] as const;

export function getMilestoneStorageKey(groupId: number): string {
  return `penny_milestones_seen_${groupId}`;
}

export function getSeenMilestones(groupId: number): number[] {
  try {
    const raw = localStorage.getItem(getMilestoneStorageKey(groupId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

export function markMilestonesSeen(groupId: number, reached: number[]): void {
  try {
    localStorage.setItem(getMilestoneStorageKey(groupId), JSON.stringify(reached));
  } catch {
    // Ignore storage quota errors
  }
}

export function fireMilestoneConfetti(level: number) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  const palette = ['#FF7AAE', '#FFC83D', '#2EE6A6', '#7B5CFF', '#FFF8F0'];
  const intensity = level === 100 ? 110 : level >= 75 ? 80 : 55;

  void confetti({
    particleCount: intensity,
    spread: level === 100 ? 95 : 70,
    origin: { y: 0.62 },
    colors: palette,
    disableForReducedMotion: true,
  });

  if (level === 100) {
    setTimeout(() => {
      void confetti({
        particleCount: 65,
        angle: 60,
        spread: 60,
        origin: { x: 0.1, y: 0.7 },
        colors: palette,
        disableForReducedMotion: true,
      });
      void confetti({
        particleCount: 65,
        angle: 120,
        spread: 60,
        origin: { x: 0.9, y: 0.7 },
        colors: palette,
        disableForReducedMotion: true,
      });
    }, 220);
  }
}

/**
 * Checks if a group has crossed a new 25/50/75/100% milestone.
 * On first visit, marks already-reached milestones as seen so it doesn't spam on load;
 * only celebrates newly crossed milestones when `celebrateIfNew` is true (e.g. after a save).
 */
export function useMilestoneWatcher(
  groupId: number,
  percentComplete: number,
  onMilestone?: (level: number) => void,
) {
  useEffect(() => {
    const reachedNow = MILESTONES.filter((m) => percentComplete >= m);
    const seen = getSeenMilestones(groupId);
    const unseen = reachedNow.filter((m) => !seen.includes(m));

    if (unseen.length > 0 && seen.length > 0) {
      const highest = Math.max(...unseen);
      fireMilestoneConfetti(highest);
      onMilestone?.(highest);
      markMilestonesSeen(groupId, Array.from(new Set([...seen, ...reachedNow])));
    } else if (seen.length === 0 && reachedNow.length > 0) {
      // Baseline existing milestones quietly on first load
      markMilestonesSeen(groupId, reachedNow);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, Math.floor(percentComplete)]);
}

/**
 * Trigger a coin drop celebration burst explicitly after a save succeeds.
 */
export function celebrateContributionSaved(
  groupId: number,
  newPercent: number,
  onMilestone?: (level: number) => void,
) {
  const seen = getSeenMilestones(groupId);
  const reachedNow = MILESTONES.filter((m) => newPercent >= m);
  const unseen = reachedNow.filter((m) => !seen.includes(m));
  if (unseen.length > 0) {
    const highest = Math.max(...unseen);
    fireMilestoneConfetti(highest);
    markMilestonesSeen(groupId, Array.from(new Set([...seen, ...reachedNow])));
    onMilestone?.(highest);
  }
}

/**
 * Animated spinning gold coin overlay that drops into the group's piggy when a deposit succeeds.
 */
export function CoinDropOverlay({
  triggerKey,
  amountLabel,
}: {
  triggerKey: number;
  amountLabel?: string;
}) {
  return (
    <AnimatePresence>
      {triggerKey > 0 ? (
        <motion.div
          key={triggerKey}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-20 z-50 flex flex-col items-center"
        >
          <motion.div
            initial={{ y: -70, scale: 0.85, opacity: 1 }}
            animate={{ y: [0, 56, 96], scale: [1, 0.96, 0.6], opacity: [1, 1, 0] }}
            transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-[#12102B]/15 bg-[#FF7AAE] text-[#12102B] shadow-md"
          >
            <span className="font-display text-lg font-bold">+</span>
          </motion.div>
          {amountLabel ? (
            <motion.span
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: [0, 1, 1, 0], y: [6, 0, -8, -18], scale: 1 }}
              transition={{ duration: 0.95, ease: 'easeOut' }}
              className="mt-2 rounded-lg border border-[#12102B]/10 bg-[#12102B] px-3.5 py-1.5 font-money text-xs font-semibold text-[#FFF8F0] shadow-md tabular-nums"
            >
              +{amountLabel} recorded
            </motion.span>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
