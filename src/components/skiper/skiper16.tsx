import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { cn } from '../../lib/utils.ts';

export interface StackCardItem {
  id: string;
  step: string;
  title: string;
  body: string;
  note?: string;
  accentBg: string;
  icon: React.ReactNode;
}

interface StickyCardProps {
  i: number;
  item: StackCardItem;
  progress: MotionValue<number>;
  range: [number, number];
  targetScale: number;
}

/**
 * Adapted from Skiper UI (skiper16 — card stack scroll) for Vite + React.
 * Refined with calm fintech thin borders and subtle scale depth.
 * Attribution: Skiper UI (https://skiper-ui.com).
 */
function StickyStackCard({ i, item, progress, range, targetScale }: StickyCardProps) {
  const prefersReduced = useReducedMotion();
  const scale = useTransform(progress, range, [1, targetScale]);

  return (
    <div className="sticky flex items-center justify-center" style={{ top: `${76 + i * 14}px` }}>
      <motion.article
        style={{
          scale: prefersReduced ? 1 : scale,
          transformOrigin: 'top center',
        }}
        className={cn(
          'w-full max-w-3xl rounded-2xl border border-[#12102B]/12 px-5 py-4 sm:px-6 sm:py-5 shadow-[0_2px_6px_rgba(18,16,43,0.04),0_10px_28px_rgba(18,16,43,0.06)]',
          item.accentBg,
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#12102B]/12 bg-[#FFF8F0] text-[#12102B]">
              {item.icon}
            </span>
            <div>
              <p className="font-money text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5D5878]">
                {item.step}
              </p>
              <h3 className="font-display text-lg font-bold text-[#12102B] sm:text-xl leading-tight">
                {item.title}
              </h3>
            </div>
          </div>
          {item.note ? (
            <span className="hidden sm:inline-block rounded-lg border border-[#12102B]/10 bg-[#FFF8F0] px-2.5 py-1 text-xs font-medium text-[#5D5878] shrink-0">
              {item.note}
            </span>
          ) : null}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[#363254] max-w-2xl">
          {item.body}
        </p>
      </motion.article>
    </div>
  );
}

interface CardStackScrollProps {
  items: StackCardItem[];
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  className?: string;
}

export function CardStackScroll({ items, scrollContainerRef, className }: CardStackScrollProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    container: scrollContainerRef,
    offset: ['start center', 'end end'],
  });

  return (
    <div ref={containerRef} className={cn('relative w-full space-y-3', className)}>
      {items.map((item, i) => {
        const targetScale = Math.max(0.92, 1 - (items.length - i - 1) * 0.025);
        return (
          <StickyStackCard
            key={item.id}
            i={i}
            item={item}
            progress={scrollYProgress}
            range={[i * (1 / items.length), 1]}
            targetScale={targetScale}
          />
        );
      })}
    </div>
  );
}
