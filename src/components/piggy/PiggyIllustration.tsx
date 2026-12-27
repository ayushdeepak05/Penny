import { useEffect, useId, useState } from 'react';
import { motion } from 'framer-motion';

interface PiggyBankSvgProps {
  className?: string;
  followCursor?: boolean;
  happy?: boolean;
  bounce?: boolean;
  fillPercent?: number; // 0-100 optional liquid fill inside belly
  showCoinSlotHighlight?: boolean;
  size?: number;
}

/**
 * Original glossy pink piggy bank SVG with chunky ink outlines,
 * optional cursor-following eyes, happy blink expression, and belly fill meter.
 */
export function PiggyBankSvg({
  className = '',
  followCursor = false,
  happy = false,
  bounce = false,
  fillPercent,
  showCoinSlotHighlight = false,
}: PiggyBankSvgProps) {
  const uid = useId().replace(/:/g, '');
  const bodyClipId = `piggy-clip-${uid}`;
  const bodyGradId = `piggy-grad-${uid}`;
  const sheenGradId = `piggy-sheen-${uid}`;
  const coinGradId = `piggy-fill-${uid}`;

  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!followCursor) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const handleMove = (e: MouseEvent) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const dx = (e.clientX - cx) / Math.max(1, cx);
      const dy = (e.clientY - cy) / Math.max(1, cy);
      setEyeOffset({
        x: Math.max(-4.2, Math.min(4.2, dx * 4.5)),
        y: Math.max(-3.2, Math.min(3.2, dy * 3.5)),
      });
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMove);
  }, [followCursor]);

  const safeFill =
    typeof fillPercent === 'number' ? Math.max(0, Math.min(100, fillPercent)) : null;
  // Belly Y spans roughly 78 (top) to 214 (bottom) inside the 320x260 viewBox
  const fillY = safeFill !== null ? 214 - (safeFill / 100) * 136 : 214;

  return (
    <motion.svg
      viewBox="0 0 320 260"
      fill="none"
      role="img"
      aria-label="Penny pink piggy bank"
      className={className}
      animate={
        bounce
          ? {
              scaleX: [1, 1.12, 0.93, 1.05, 1],
              scaleY: [1, 0.86, 1.12, 0.96, 1],
              y: [0, 8, -16, 4, 0],
            }
          : { scaleX: 1, scaleY: 1, y: 0 }
      }
      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
    >
      <defs>
        <radialGradient id={bodyGradId} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFB0D1" />
          <stop offset="48%" stopColor="#FF7AAE" />
          <stop offset="100%" stopColor="#EC4E92" />
        </radialGradient>
        <linearGradient id={sheenGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={coinGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2EE6A6" />
          <stop offset="65%" stopColor="#1FD195" />
          <stop offset="100%" stopColor="#FFC83D" />
        </linearGradient>
        <clipPath id={bodyClipId}>
          <ellipse cx="162" cy="146" rx="98" ry="74" />
        </clipPath>
      </defs>

      {/* Soft ground shadow */}
      <ellipse cx="162" cy="236" rx="90" ry="13" fill="#12102B" opacity="0.18" />

      {/* Curly tail */}
      <path
        d="M64 134 C 42 132, 34 114, 48 106 C 60 100, 62 118, 48 122 C 34 126, 28 112, 32 100"
        stroke="#12102B"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M64 134 C 42 132, 34 114, 48 106 C 60 100, 62 118, 48 122 C 34 126, 28 112, 32 100"
        stroke="#FF7AAE"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />

      {/* Back legs */}
      <rect x="96" y="196" width="28" height="36" rx="12" fill="#E94E91" stroke="#12102B" strokeWidth="5" />
      <rect x="196" y="196" width="28" height="36" rx="12" fill="#E94E91" stroke="#12102B" strokeWidth="5" />

      {/* Back ear */}
      <path
        d="M196 86 C 204 54, 228 50, 236 74 C 240 88, 226 100, 212 96 Z"
        fill="#EC4E92"
        stroke="#12102B"
        strokeWidth="5"
        strokeLinejoin="round"
      />

      {/* Main glossy body */}
      <ellipse
        cx="162"
        cy="146"
        rx="98"
        ry="74"
        fill={`url(#${bodyGradId})`}
        stroke="#12102B"
        strokeWidth="5.5"
      />

      {/* Optional inner belly savings fill */}
      {safeFill !== null ? (
        <g clipPath={`url(#${bodyClipId})`}>
          <motion.rect
            x="60"
            width="206"
            height="150"
            fill={`url(#${coinGradId})`}
            opacity="0.72"
            initial={false}
            animate={{ y: fillY }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          />
          {/* Subtle meniscus line */}
          <motion.line
            x1="60"
            x2="266"
            stroke="#12102B"
            strokeOpacity="0.22"
            strokeWidth="2"
            initial={false}
            animate={{ y1: fillY, y2: fillY }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          />
          {/* Little floating coins inside the filled area */}
          {safeFill > 18 ? (
            <circle cx="118" cy="196" r="10" fill="#FFC83D" stroke="#12102B" strokeWidth="2.5" opacity="0.9" />
          ) : null}
          {safeFill > 42 ? (
            <circle cx="152" cy="186" r="11" fill="#FFC83D" stroke="#12102B" strokeWidth="2.5" opacity="0.92" />
          ) : null}
          {safeFill > 66 ? (
            <circle cx="188" cy="176" r="9.5" fill="#FFC83D" stroke="#12102B" strokeWidth="2.5" opacity="0.92" />
          ) : null}
        </g>
      ) : null}

      {/* Re-stroke body outline cleanly over fill */}
      <ellipse
        cx="162"
        cy="146"
        rx="98"
        ry="74"
        fill="none"
        stroke="#12102B"
        strokeWidth="5.5"
      />

      {/* Glossy top-left sheen */}
      <ellipse
        cx="124"
        cy="106"
        rx="34"
        ry="15"
        transform="rotate(-22 124 106)"
        fill={`url(#${sheenGradId})`}
      />
      <circle cx="96" cy="126" r="6" fill="#FFFFFF" opacity="0.55" />

      {/* Front legs */}
      <rect x="114" y="200" width="30" height="36" rx="13" fill="#FF7AAE" stroke="#12102B" strokeWidth="5" />
      <rect x="180" y="200" width="30" height="36" rx="13" fill="#FF7AAE" stroke="#12102B" strokeWidth="5" />

      {/* Front ear */}
      <path
        d="M164 84 C 168 46, 198 40, 208 68 C 212 82, 196 98, 178 96 Z"
        fill="#FF7AAE"
        stroke="#12102B"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M175 82 C 178 60, 194 58, 198 72 C 199 80, 190 88, 180 86 Z"
        fill="#FFB4D3"
      />

      {/* Coin slot */}
      <g>
        {showCoinSlotHighlight ? (
          <rect
            x="116"
            y="72"
            width="52"
            height="14"
            rx="7"
            fill="#FFC83D"
            opacity="0.35"
          />
        ) : null}
        <rect
          x="120"
          y="74"
          width="44"
          height="10"
          rx="5"
          fill="#12102B"
        />
        <rect
          x="124"
          y="76.5"
          width="36"
          height="3"
          rx="1.5"
          fill="#3A3468"
        />
      </g>

      {/* Cute rosy cheeks */}
      <ellipse cx="206" cy="160" rx="11" ry="7" fill="#FF4B91" opacity="0.48" />

      {/* Eyes: happy curved blink vs. cursor-tracking shiny eyes */}
      {happy ? (
        <g stroke="#12102B" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M198 134 Q 208 122 218 134" />
          <path d="M234 132 Q 242 121 250 132" />
        </g>
      ) : (
        <g>
          {/* Left eye */}
          <circle cx="208" cy="134" r="10.5" fill="#FFFFFF" stroke="#12102B" strokeWidth="3.5" />
          <circle
            cx={209 + eyeOffset.x}
            cy={134 + eyeOffset.y}
            r="5.5"
            fill="#12102B"
          />
          <circle
            cx={207.5 + eyeOffset.x * 0.7}
            cy={131.5 + eyeOffset.y * 0.7}
            r="2.2"
            fill="#FFFFFF"
          />

          {/* Right eye */}
          <circle cx="241" cy="132" r="9.5" fill="#FFFFFF" stroke="#12102B" strokeWidth="3.5" />
          <circle
            cx={242 + eyeOffset.x}
            cy={132 + eyeOffset.y}
            r="5"
            fill="#12102B"
          />
          <circle
            cx={240.5 + eyeOffset.x * 0.7}
            cy={129.8 + eyeOffset.y * 0.7}
            r="2"
            fill="#FFFFFF"
          />
        </g>
      )}

      {/* Happy smile */}
      <path
        d={happy ? 'M216 170 Q 228 182 242 169' : 'M218 169 Q 226 175 235 168'}
        stroke="#12102B"
        strokeWidth="3.8"
        strokeLinecap="round"
        fill="none"
      />

      {/* Snout */}
      <ellipse
        cx="260"
        cy="148"
        rx="24"
        ry="19"
        fill="#FFA3CA"
        stroke="#12102B"
        strokeWidth="5"
      />
      <ellipse cx="253" cy="147" rx="4" ry="6.2" fill="#12102B" />
      <ellipse cx="268" cy="147" rx="4" ry="6.2" fill="#12102B" />
    </motion.svg>
  );
}

/**
 * Sleeping piggy SVG for friendly empty states inside the app.
 */
export function SleepingPiggySvg({ className = 'w-44 h-36' }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 180" fill="none" role="img" aria-label="Sleeping piggy bank" className={className}>
      {/* Ground shadow */}
      <ellipse cx="116" cy="156" rx="74" ry="11" fill="#12102B" opacity="0.14" />

      {/* Body resting low */}
      <ellipse cx="116" cy="118" rx="68" ry="40" fill="#FF7AAE" stroke="#12102B" strokeWidth="4.5" />
      {/* Sheen */}
      <ellipse cx="88" cy="96" rx="22" ry="8" transform="rotate(-16 88 96)" fill="#FFFFFF" opacity="0.5" />
      {/* Ear */}
      <path d="M136 88 C 142 66, 162 64, 168 82 Z" fill="#FFA3CA" stroke="#12102B" strokeWidth="4" strokeLinejoin="round" />
      {/* Closed sleepy eye */}
      <path d="M142 114 Q 150 122 158 114" stroke="#12102B" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      {/* Blush */}
      <ellipse cx="148" cy="126" rx="8" ry="4.5" fill="#FF4B91" opacity="0.45" />
      {/* Snout */}
      <ellipse cx="182" cy="120" rx="18" ry="14" fill="#FFB0D1" stroke="#12102B" strokeWidth="4" />
      <circle cx="177" cy="120" r="2.8" fill="#12102B" />
      <circle cx="187" cy="120" r="2.8" fill="#12102B" />
      {/* Curly tail */}
      <path d="M48 114 C 32 112, 28 98, 40 96" stroke="#12102B" strokeWidth="4" strokeLinecap="round" fill="none" />
      {/* Little feet tucked */}
      <rect x="78" y="148" width="24" height="12" rx="6" fill="#EC4E92" stroke="#12102B" strokeWidth="3.5" />
      <rect x="134" y="148" width="24" height="12" rx="6" fill="#EC4E92" stroke="#12102B" strokeWidth="3.5" />
      {/* Floating Zzz */}
      <motion.text
        x="170"
        y="74"
        fill="#7B5CFF"
        fontFamily="Caveat, Plus Jakarta Sans, cursive"
        fontWeight="700"
        fontSize="24"
        animate={{ y: [0, -6, 0], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        z
      </motion.text>
      <motion.text
        x="186"
        y="54"
        fill="#FF7AAE"
        fontFamily="Caveat, Plus Jakarta Sans, cursive"
        fontWeight="700"
        fontSize="30"
        animate={{ y: [0, -8, 0], opacity: [0.5, 1, 0.5] }}
        transition={{ duration: 2.6, delay: 0.45, repeat: Infinity, ease: 'easeInOut' }}
      >
        Z
      </motion.text>
    </svg>
  );
}

/**
 * Playful animated savings jar for the landing page live calculator.
 */
export function SavingsJarSvg({ percent }: { percent: number }) {
  const uid = useId().replace(/:/g, '');
  const jarClipId = `jar-clip-${uid}`;
  const safe = Math.max(0, Math.min(100, percent));
  // Jar interior y ranges from 56 (full) to 216 (empty)
  const fillY = 216 - (safe / 100) * 158;

  return (
    <svg viewBox="0 0 180 240" fill="none" role="img" aria-label={`Savings jar ${Math.round(safe)}% full`} className="h-56 w-auto">
      <defs>
        <clipPath id={jarClipId}>
          <rect x="28" y="56" width="124" height="162" rx="34" />
        </clipPath>
      </defs>

      {/* Soft jar shadow */}
      <ellipse cx="90" cy="228" rx="56" ry="8" fill="#12102B" opacity="0.22" />

      {/* Jar lid */}
      <rect x="44" y="18" width="92" height="22" rx="8" fill="#FFC83D" stroke="#12102B" strokeWidth="4.5" />
      <rect x="64" y="25" width="52" height="7" rx="3.5" fill="#12102B" />

      {/* Neck */}
      <rect x="52" y="40" width="76" height="18" rx="5" fill="#FFF8F0" stroke="#12102B" strokeWidth="4.5" />

      {/* Glass body background */}
      <rect x="28" y="56" width="124" height="162" rx="34" fill="#FFF8F0" stroke="#12102B" strokeWidth="4.5" />

      {/* Rising mint + gold savings fill */}
      <g clipPath={`url(#${jarClipId})`}>
        <motion.rect
          x="24"
          width="132"
          height="180"
          fill="#2EE6A6"
          initial={false}
          animate={{ y: fillY }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.rect
          x="24"
          width="132"
          height="12"
          fill="#8BF5D0"
          initial={false}
          animate={{ y: fillY }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        />
        {/* Coins floating near the bottom */}
        {safe >= 12 ? (
          <circle cx="60" cy="196" r="11" fill="#FFC83D" stroke="#12102B" strokeWidth="3" />
        ) : null}
        {safe >= 25 ? (
          <circle cx="96" cy="198" r="12" fill="#FFC83D" stroke="#12102B" strokeWidth="3" />
        ) : null}
        {safe >= 45 ? (
          <circle cx="122" cy="182" r="10.5" fill="#FFC83D" stroke="#12102B" strokeWidth="3" />
        ) : null}
        {safe >= 65 ? (
          <circle cx="72" cy="166" r="11" fill="#FFC83D" stroke="#12102B" strokeWidth="3" />
        ) : null}
        {safe >= 85 ? (
          <circle cx="106" cy="142" r="11.5" fill="#FFC83D" stroke="#12102B" strokeWidth="3" />
        ) : null}
      </g>

      {/* Glass outline & sheen */}
      <rect x="28" y="56" width="124" height="162" rx="34" fill="none" stroke="#12102B" strokeWidth="4.5" />
      <rect x="44" y="76" width="12" height="58" rx="6" fill="#FFFFFF" opacity="0.65" />
      <circle cx="50" cy="148" r="5" fill="#FFFFFF" opacity="0.55" />

      {/* Handwritten percent badge on jar */}
      <rect x="52" y="106" width="76" height="40" rx="14" fill="#12102B" />
      <text
        x="90"
        y="133"
        textAnchor="middle"
        fill="#FFF8F0"
        fontFamily="Space Grotesk, Plus Jakarta Sans, sans-serif"
        fontWeight="700"
        fontSize="20"
      >
        {Math.round(safe)}%
      </text>
    </svg>
  );
}
