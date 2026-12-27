import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '../../lib/utils.ts';

interface HeadlineScrollRevealProps {
  text: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3';
  delay?: number;
  immediate?: boolean;
}

/**
 * Adapted from Skiper UI (skiper31 — text scroll animation) for Vite + React.
 * Crisp editorial vertical reveal with no tilt or bounce.
 * Attribution: Skiper UI (https://skiper-ui.com).
 */
export function HeadlineScrollReveal({
  text,
  className,
  as = 'h2',
  delay = 0,
  immediate = false,
}: HeadlineScrollRevealProps) {
  const prefersReduced = useReducedMotion();
  const words = text.split(' ');
  const Tag = as;

  if (prefersReduced) {
    return (
      <Tag className={cn('font-display font-bold tracking-[-0.03em] leading-[1.06]', className)}>
        {text}
      </Tag>
    );
  }

  return (
    <Tag className={cn('font-display font-bold tracking-[-0.03em] leading-[1.06]', className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex flex-wrap gap-x-[0.26em] gap-y-[0.04em]">
        {words.map((word, wIdx) => (
          <motion.span
            key={`${word}-${wIdx}`}
            initial={{ opacity: immediate ? 1 : 0, y: immediate ? 8 : 14 }}
            animate={immediate ? { opacity: 1, y: 0 } : undefined}
            whileInView={!immediate ? { opacity: 1, y: 0 } : undefined}
            viewport={{ once: true, amount: 0.3 }}
            transition={{
              duration: 0.38,
              delay: delay + wIdx * 0.04,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="inline-block will-change-transform"
          >
            {word}
          </motion.span>
        ))}
      </span>
    </Tag>
  );
}
