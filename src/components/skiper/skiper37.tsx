import NumberFlow from '@number-flow/react';
import { cn } from '../../lib/utils.ts';
import { getCurrencyConfig, type CurrencyCode } from '../../shared/currencies.ts';

interface AnimatedNumberProps {
  value: number;
  className?: string;
  prefix?: string;
  suffix?: string;
  maximumFractionDigits?: number;
}

/**
 * Adapted from Skiper UI (skiper37 — animated number) using @number-flow/react.
 * Formats any supported currency with rolling tabular numerals.
 * Attribution: Skiper UI (https://skiper-ui.com).
 */
export function AnimatedMoney({
  value,
  currency = 'INR',
  className,
  suffix,
  showDecimals,
}: {
  value: number;
  currency?: CurrencyCode;
  className?: string;
  suffix?: string;
  showDecimals?: boolean;
}) {
  const cfg = getCurrencyConfig(currency);
  const safe = Number.isFinite(value) ? value : 0;
  const hasCents = cfg.decimals > 0 && Math.abs(safe % 1) > 0.0001;
  const minFrac = showDecimals === true ? cfg.decimals : showDecimals === false ? 0 : hasCents ? cfg.decimals : 0;
  const maxFrac = showDecimals === false ? 0 : cfg.decimals;

  return (
    <span className={cn('inline-flex items-baseline font-money tabular-nums', className)}>
      <NumberFlow
        value={safe}
        locales={cfg.locale}
        respectMotionPreference
        format={{
          style: 'currency',
          currency: cfg.code,
          minimumFractionDigits: minFrac,
          maximumFractionDigits: maxFrac,
        }}
        transformTiming={{ duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
        spinTiming={{ duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
        opacityTiming={{ duration: 180, easing: 'ease-out' }}
      />
      {suffix ? <span className="ml-0.5">{suffix}</span> : null}
    </span>
  );
}

export function AnimatedINR({
  value,
  currency = 'INR',
  className,
  suffix,
}: {
  value: number;
  currency?: CurrencyCode;
  className?: string;
  suffix?: string;
}) {
  return <AnimatedMoney value={value} currency={currency} className={className} suffix={suffix} />;
}

export function AnimatedPercent({
  value,
  className,
  decimals = 0,
}: {
  value: number;
  className?: string;
  decimals?: number;
}) {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <span className={cn('inline-flex items-baseline font-money tabular-nums', className)}>
      <NumberFlow
        value={decimals > 0 ? Number(safe.toFixed(decimals)) : Math.round(safe)}
        locales="en-US"
        respectMotionPreference
        format={{
          minimumFractionDigits: 0,
          maximumFractionDigits: decimals,
        }}
        suffix="%"
        transformTiming={{ duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
        spinTiming={{ duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
    </span>
  );
}

export function AnimatedNumber({
  value,
  className,
  prefix,
  suffix,
  maximumFractionDigits = 0,
}: AnimatedNumberProps) {
  const safe = Number.isFinite(value) ? value : 0;
  return (
    <span className={cn('inline-flex items-baseline font-money tabular-nums', className)}>
      <NumberFlow
        value={safe}
        locales="en-US"
        respectMotionPreference
        prefix={prefix}
        suffix={suffix}
        format={{ maximumFractionDigits }}
        transformTiming={{ duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
        spinTiming={{ duration: 320, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
    </span>
  );
}
