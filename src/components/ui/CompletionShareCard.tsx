import { useState } from 'react';
import { Check, Copy, Download, Share2, Sparkles, Trophy } from 'lucide-react';
import { formatMoney, type CurrencyCode } from '../../shared/currencies.ts';

interface CompletionShareCardProps {
  goalName: string;
  totalCollected: number;
  targetAmount: number;
  currency: CurrencyCode;
  memberCount: number;
  isPersonal?: boolean;
  completedDate?: string;
}

export function CompletionShareCard({
  goalName,
  totalCollected,
  targetAmount,
  currency,
  memberCount,
  isPersonal = false,
  completedDate = new Date().toISOString().slice(0, 10),
}: CompletionShareCardProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const shareText = isPersonal
    ? `I reached my "${goalName}" savings goal on Penny — ${formatMoney(totalCollected, currency)} saved!`
    : `We reached our "${goalName}" savings goal on Penny — ${formatMoney(totalCollected, currency)} saved together by ${memberCount} ${memberCount === 1 ? 'saver' : 'savers'}!`;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadPng = () => {
    setDownloading(true);
    try {
      const width = 1080;
      const height = 1080;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Rich ink-navy background with subtle pink/gold/mint radial glow
      ctx.fillStyle = '#12102B';
      ctx.fillRect(0, 0, width, height);

      const g1 = ctx.createRadialGradient(200, 180, 20, 200, 180, 520);
      g1.addColorStop(0, 'rgba(255, 122, 174, 0.30)');
      g1.addColorStop(1, 'rgba(255, 122, 174, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const g2 = ctx.createRadialGradient(900, 880, 20, 900, 880, 480);
      g2.addColorStop(0, 'rgba(27, 201, 142, 0.25)');
      g2.addColorStop(1, 'rgba(27, 201, 142, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // Inner card border
      ctx.strokeStyle = 'rgba(255, 248, 240, 0.16)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(72, 72, width - 144, height - 144, 44);
      ctx.stroke();

      // Badge
      ctx.fillStyle = 'rgba(255, 200, 61, 0.18)';
      ctx.beginPath();
      ctx.roundRect(128, 148, 290, 58, 18);
      ctx.fill();
      ctx.fillStyle = '#FFC83D';
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.fillText('GOAL 100% FUNDED', 156, 186);

      // Goal name
      ctx.fillStyle = '#FFF8F0';
      ctx.font = '800 68px system-ui, -apple-system, sans-serif';
      const title = goalName.length > 26 ? `${goalName.slice(0, 25)}…` : goalName;
      ctx.fillText(title, 128, 330);

      // Amount hero
      ctx.fillStyle = '#1BC98E';
      ctx.font = '800 104px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatMoney(totalCollected, currency), 128, 500);

      ctx.fillStyle = 'rgba(255, 248, 240, 0.65)';
      ctx.font = '500 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Target: ${formatMoney(targetAmount, currency)} · ${currency}`, 128, 565);

      // Progress bar
      ctx.fillStyle = 'rgba(255, 248, 240, 0.15)';
      ctx.beginPath();
      ctx.roundRect(128, 636, width - 256, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#FF7AAE';
      ctx.beginPath();
      ctx.roundRect(128, 636, width - 256, 26, 13);
      ctx.fill();

      // Metadata footer
      ctx.fillStyle = 'rgba(255, 248, 240, 0.72)';
      ctx.font = '600 30px system-ui, -apple-system, sans-serif';
      const saverText = isPersonal
        ? 'Personal savings goal'
        : `Saved together by ${memberCount} ${memberCount === 1 ? 'member' : 'members'}`;
      ctx.fillText(saverText, 128, 760);
      ctx.fillText(`Completed ${completedDate}`, 128, 810);

      // Wordmark
      ctx.fillStyle = '#FF7AAE';
      ctx.font = '800 42px system-ui, -apple-system, sans-serif';
      ctx.fillText('Penny', 128, 938);
      ctx.fillStyle = 'rgba(255, 248, 240, 0.5)';
      ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('Collaborative & personal savings', 265, 934);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = goalName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'goal';
      link.download = `penny-${safeName}-completed.png`;
      link.href = url;
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section
      aria-label="Goal completed celebration card"
      className="relative overflow-hidden rounded-2xl border border-[#1BC98E]/40 bg-[#12102B] p-6 text-[#FFF8F0] shadow-[0_12px_36px_rgba(18,16,43,0.18)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-[#1BC98E]/20 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-[#FF7AAE]/20 blur-2xl"
      />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFC83D]/20 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FFC83D]">
            <Trophy className="h-3.5 w-3.5" />
            Goal 100% funded
          </div>
          <h2 className="font-display text-2xl font-bold leading-tight">
            {goalName} is fully funded!
          </h2>
          <p className="text-sm text-[#FFF8F0]/75">
            {isPersonal
              ? `You hit ${formatMoney(totalCollected, currency)} of your ${formatMoney(targetAmount, currency)} target.`
              : `Your group saved ${formatMoney(totalCollected, currency)} across ${memberCount} ${memberCount === 1 ? 'member' : 'members'}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1BC98E] px-3.5 py-2 text-xs font-bold text-[#0E0D1D] transition-opacity hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Preparing...' : 'Download card'}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF8F0]/12 px-3.5 py-2 text-xs font-semibold text-[#FFF8F0] hover:bg-[#FFF8F0]/20"
          >
            <Share2 className="h-3.5 w-3.5" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFF8F0]/20 px-3 py-2 text-xs font-semibold text-[#FFF8F0] hover:bg-[#FFF8F0]/10"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#1BC98E]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <p className="relative mt-4 flex items-center gap-1.5 text-[11px] text-[#FFF8F0]/50">
        <Sparkles className="h-3 w-3 text-[#FFC83D]" />
        Save the PNG card to share your milestone on Instagram Stories or group chats.
      </p>
    </section>
  );
}
