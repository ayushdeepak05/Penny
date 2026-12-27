import { motion, AnimatePresence } from 'framer-motion';

interface CoinSweepTransitionProps {
  sweepKey: number;
  active: boolean;
}

/**
 * Calm ink-navy and pink curved wipe transition (< 0.6s)
 * when switching between public marketing routes.
 */
export function CoinSweepTransition({ sweepKey, active }: CoinSweepTransitionProps) {
  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key={sweepKey}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
        >
          <motion.div
            initial={{ x: '-102%' }}
            animate={{ x: ['-102%', '0%', '102%'] }}
            transition={{ duration: 0.56, times: [0, 0.48, 1], ease: [0.72, 0, 0.28, 1] }}
            className="absolute inset-0 bg-[#12102B]"
          />
          <motion.div
            initial={{ x: '-102%', opacity: 0.9 }}
            animate={{ x: ['-102%', '0%', '102%'], opacity: [0.9, 1, 0.9] }}
            transition={{ duration: 0.56, times: [0, 0.48, 1], ease: [0.72, 0, 0.28, 1], delay: 0.03 }}
            className="absolute inset-y-0 left-0 w-1.5 bg-[#FF7AAE]"
          />
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
