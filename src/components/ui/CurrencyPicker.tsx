import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Lock, Search } from 'lucide-react';
import {
  SUPPORTED_CURRENCIES,
  getCurrencyConfig,
  type CurrencyCode,
} from '../../shared/currencies.ts';

interface CurrencyPickerProps {
  value: CurrencyCode;
  onChange: (currency: CurrencyCode) => void;
  disabled?: boolean;
  lockedReason?: string;
  label?: string;
  compact?: boolean;
  className?: string;
  id?: string;
}

export function CurrencyPicker({
  value,
  onChange,
  disabled = false,
  lockedReason,
  label,
  compact = false,
  className = '',
  id,
}: CurrencyPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = getCurrencyConfig(value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORTED_CURRENCIES;
    return SUPPORTED_CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      {label ? (
        <label
          htmlFor={id}
          className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#363254]"
        >
          <span>{label}</span>
          {disabled && lockedReason ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5D5878]">
              <Lock className="h-3 w-3" />
              Locked
            </span>
          ) : null}
        </label>
      ) : null}

      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={disabled ? lockedReason : undefined}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border bg-white text-left transition-colors ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-sm'
        } ${
          disabled
            ? 'cursor-not-allowed border-[#12102B]/10 bg-[#F4ECE1]/60 text-[#5D5878]'
            : 'border-[#12102B]/20 text-[#12102B] hover:border-[#12102B]/40 focus:border-[#12102B] focus:outline-none focus:ring-2 focus:ring-[#FF7AAE]/25'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded-md bg-[#FFF0F6] px-1.5 font-money text-xs font-bold text-[#12102B]">
            {selected.symbol}
          </span>
          <span className="truncate font-semibold">{selected.code}</span>
          {!compact ? (
            <span className="truncate text-xs font-normal text-[#5D5878]">{selected.name}</span>
          ) : null}
        </span>
        {disabled ? (
          <Lock className="h-3.5 w-3.5 shrink-0 text-[#5D5878]" />
        ) : (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#5D5878] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>

      {disabled && lockedReason && !label ? (
        <p className="mt-1 text-[11px] text-[#5D5878]">{lockedReason}</p>
      ) : null}

      {open && !disabled ? (
        <div
          role="listbox"
          aria-label="Choose currency"
          className="absolute left-0 right-0 z-50 mt-1.5 min-w-[220px] overflow-hidden rounded-xl border border-[#12102B]/15 bg-white shadow-[0_12px_32px_rgba(18,16,43,0.12)]"
        >
          <div className="border-b border-[#12102B]/10 p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#5D5878]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search currency..."
                className="w-full rounded-lg border border-[#12102B]/12 bg-[#FFF8F0]/50 py-1.5 pl-8 pr-2.5 text-xs text-[#12102B] placeholder:text-[#5D5878]/70 focus:border-[#12102B]/40 focus:outline-none"
              />
            </div>
          </div>
          <ul className="max-h-56 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-center text-xs text-[#5D5878]">No matching currency</li>
            ) : (
              filtered.map((item) => {
                const active = item.code === value;
                return (
                  <li key={item.code}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onChange(item.code);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-[#FFF0F6] font-semibold text-[#12102B]'
                          : 'text-[#363254] hover:bg-[#FFF8F0]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded-md bg-[#F4ECE1] px-1 font-money text-[11px] font-bold text-[#12102B]">
                          {item.symbol}
                        </span>
                        <span className="font-semibold text-[#12102B]">{item.code}</span>
                        <span className="truncate text-[#5D5878]">{item.name}</span>
                      </span>
                      {active ? <Check className="h-3.5 w-3.5 shrink-0 text-[#D94682]" /> : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
