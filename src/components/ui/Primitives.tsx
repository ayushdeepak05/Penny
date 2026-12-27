import { useState } from 'react';
import { motion } from 'framer-motion';
import { PiggyBank } from 'lucide-react';
import { AVATAR_PRESETS, type CoverAttribution } from '../../shared/types.ts';
import type { CurrencyCode } from '../../shared/currencies.ts';
import { AnimatedMoney, AnimatedPercent } from '../skiper/skiper37.tsx';

export function PennyWordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 ${
        dark ? 'text-[#FFF8F0]' : 'text-[#12102B]'
      }`}
    >
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF7AAE] text-[#12102B]"
        aria-hidden="true"
      >
        <PiggyBank className="h-4 w-4" strokeWidth={2.2} />
      </span>
      <span>Penny</span>
    </span>
  );
}

export function AvatarBadge({
  name,
  avatar,
  size = 'md',
}: {
  name: string;
  avatar?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [imgError, setImgError] = useState(false);
  const sizeClass = {
    xs: 'h-7 w-7 text-[11px]',
    sm: 'h-9 w-9 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-lg',
  }[size];

  const isUrl =
    avatar &&
    (avatar.startsWith('http://') ||
      avatar.startsWith('https://') ||
      avatar.startsWith('/src/assets/') ||
      avatar.startsWith('/api/uploads/'));

  if (isUrl && !imgError) {
    return (
      <img
        src={avatar}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-[#12102B]/15`}
      />
    );
  }

  const preset = AVATAR_PRESETS.find((p) => p.id === avatar) ?? AVATAR_PRESETS[0];
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('') || 'P';

  return (
    <span
      className={`${sizeClass} ${preset.bg} ${preset.text} inline-flex items-center justify-center rounded-full border border-[#12102B]/12 font-display font-bold shrink-0 select-none`}
      aria-label={name}
    >
      {initials}
    </span>
  );
}

export function CoverImage({
  src,
  alt,
  attribution,
  className = '',
  children,
}: {
  src?: string;
  alt: string;
  attribution?: CoverAttribution | null;
  className?: string;
  children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#191636] via-[#2B2559] to-[#4A2F5B] ${className}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-[#FFF8F0]/60"
          aria-label={alt}
        >
          <PiggyBank className="h-9 w-9" strokeWidth={1.6} />
        </div>
      )}
      {attribution?.source === 'unsplash' && attribution.photographerName ? (
        <span className="absolute bottom-2 right-2 z-10 rounded-md bg-[#12102B]/65 px-2 py-0.5 text-[10px] text-[#FFF8F0]/90 backdrop-blur-xs">
          Photo:{' '}
          <a
            href={attribution.photographerUrl || 'https://unsplash.com'}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="underline hover:text-[#FF7AAE]"
          >
            {attribution.photographerName}
          </a>{' '}
          / Unsplash
        </span>
      ) : null}
      {children}
    </div>
  );
}

export function ProgressRing({
  percent,
  size = 148,
  strokeWidth = 10,
  label,
  sublabel,
  color = '#FF7AAE',
  trackColor = 'rgba(18,16,43,0.08)',
  dark = false,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  color?: string;
  trackColor?: string;
  dark?: boolean;
}) {
  const safe = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safe / 100) * circumference;
  const valueSizeClass =
    size <= 54
      ? 'text-[11px]'
      : size <= 68
        ? 'text-[13px]'
        : size <= 96
          ? 'text-lg'
          : 'text-2xl';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={safe >= 100 ? '#1BC98E' : color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1">
        {label ? (
          <span
            className={`font-money ${valueSizeClass} font-bold leading-none tracking-tight tabular-nums ${
              dark ? 'text-[#FFF8F0]' : 'text-[#12102B]'
            }`}
          >
            {label}
          </span>
        ) : (
          <AnimatedPercent
            value={safe}
            className={`${valueSizeClass} font-bold leading-none tracking-tight ${
              dark ? 'text-[#FFF8F0]' : 'text-[#12102B]'
            }`}
          />
        )}
        {sublabel ? (
          <span
            className={`text-[11px] font-medium mt-0.5 ${
              dark ? 'text-[#FFF8F0]/65' : 'text-[#5D5878]'
            }`}
          >
            {sublabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function AnimatedRupeeCounter({
  value,
  currency = 'INR',
  className = '',
}: {
  value: number;
  currency?: CurrencyCode;
  className?: string;
}) {
  return <AnimatedMoney value={value} currency={currency} className={className} />;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#12102B]/20 bg-[#FFF8F0]/70 px-6 py-10 text-center">
      <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0F6] text-[#D94682]">
        <PiggyBank className="h-6 w-6" strokeWidth={1.8} />
      </div>
      <h3 className="font-display text-lg font-bold text-[#12102B]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-[#5D5878]">{description}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="penny-btn penny-btn-ink mt-5 inline-flex items-center justify-center px-5 py-2.5 text-sm whitespace-nowrap"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
