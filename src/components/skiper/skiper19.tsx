import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils.ts';
import { formatMoney, type CurrencyCode } from '../../shared/currencies.ts';

export interface MilestoneStep {
  percent: number;
  label: string;
  description: string;
  amount: number;
  reached: boolean;
}

interface MilestoneTimelineProps {
  totalCollected: number;
  targetAmount: number;
  currency: CurrencyCode;
  className?: string;
}

/**
 * Adapted from Skiper UI (skiper19 — SVG follow scroll) for Vite + React.
 * Draws a crisp vertical milestone progress line as the user scrolls the timeline.
 * Attribution: Skiper UI (https://skiper-ui.com).
 */
export function MilestoneTimeline({
  totalCollected,
  targetAmount,
  currency,
  className,
}: MilestoneTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 85%', 'end 65%'],
  });

  const drawnLength = useTransform(scrollYProgress, [0, 1], [0.08, 1]);
  const pct = targetAmount > 0 ? Math.min(100, (totalCollected / targetAmount) * 100) : 0;

  const milestones: MilestoneStep[] = [
    {
      percent: 25,
      label: 'First quarter',
      description: 'Momentum is built and the goal is underway.',
      amount: targetAmount * 0.25,
      reached: pct >= 25,
    },
    {
      percent: 50,
      label: 'Halfway mark',
      description: 'Over the hump—half of the goal is saved.',
      amount: targetAmount * 0.5,
      reached: pct >= 50,
    },
    {
      percent: 75,
      label: 'Final stretch',
      description: 'Time to lock in plans and finish strong.',
      amount: targetAmount * 0.75,
      reached: pct >= 75,
    },
    {
      percent: 100,
      label: 'Goal funded',
      description: 'Every contribution adds up to the full target.',
      amount: targetAmount,
      reached: pct >= 100,
    },
  ];

  return (
    <div ref={containerRef} className={cn('relative pl-9', className)}>
      {/* Scroll-drawn SVG progress rail */}
      <svg
        className="pointer-events-none absolute left-[11px] top-3 bottom-3 h-[calc(100%-24px)] w-[3px]"
        viewBox="0 0 3 240"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <line x1="1.5" y1="0" x2="1.5" y2="240" stroke="currentColor" strokeOpacity="0.14" strokeWidth="2.5" strokeLinecap="round" />
        <motion.line
          x1="1.5"
          y1="0"
          x2="1.5"
          y2="240"
          stroke="#FF7AAE"
          strokeWidth="2.5"
          strokeLinecap="round"
          style={{ pathLength: prefersReduced ? Math.max(0.08, pct / 100) : drawnLength }}
        />
      </svg>

      <ol className="space-y-4">
        {milestones.map((m) => (
          <li key={m.percent} className="relative flex items-start justify-between gap-4">
            <span
              className={cn(
                'absolute -left-9 top-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-bold transition-colors',
                m.reached
                  ? 'border-[#12102B] bg-[#12102B] text-[#FFF8F0]'
                  : 'border-[#12102B]/20 bg-white text-[#5D5878]',
              )}
              aria-hidden="true"
            >
              {m.reached ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : ''}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-display text-sm font-bold text-[#12102B]">{m.label}</p>
                <span
                  className={cn(
                    'rounded-md px-1.5 py-0.5 font-money text-[11px] font-semibold',
                    m.reached ? 'bg-[#E7FBF4] text-[#0E7A55]' : 'bg-[#F4ECE1] text-[#5D5878]',
                  )}
                >
                  {m.percent}%
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#5D5878]">{m.description}</p>
            </div>
            <p
              className={cn(
                'shrink-0 font-money text-sm font-semibold tabular-nums',
                m.reached ? 'text-[#12102B]' : 'text-[#5D5878]',
              )}
            >
              {formatMoney(m.amount, currency)}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Legacy export kept for compatibility if referenced elsewhere.
 */
export function CoinTrailSvg({
  scrollContainerRef,
  className,
}: {
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  className?: string;
}) {
  const { scrollYProgress } = useScroll({
    container: scrollContainerRef,
  });
  const pathLength = useTransform(scrollYProgress, [0, 0.96], [0.02, 1]);

  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none fixed inset-y-0 left-3 z-10 hidden xl:flex items-center', className)}
    >
      <svg width="16" height="420" viewBox="0 0 16 420" fill="none" className="h-[60vh] w-4 opacity-70">
        <line x1="8" y1="8" x2="8" y2="412" stroke="rgba(18,16,43,0.12)" strokeWidth="2" strokeLinecap="round" />
        <motion.line
          x1="8"
          y1="8"
          x2="8"
          y2="412"
          stroke="#FF7AAE"
          strokeWidth="2.5"
          strokeLinecap="round"
          style={{ pathLength }}
        />
      </svg>
    </div>
  );
}
