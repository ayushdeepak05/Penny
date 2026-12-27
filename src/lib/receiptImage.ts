import { formatMoney } from '../shared/currencies.ts';
import type { PlaygroundFriend, PlaygroundReceipt } from '../utils/playgroundMath.ts';

/**
 * Draws the Penny savings plan receipt onto an offscreen canvas and downloads a crisp PNG.
 * Uses the selected currency via Intl.NumberFormat and includes named friends when provided.
 */
export function downloadReceiptImage(
  goalName: string,
  receipt: PlaygroundReceipt,
  friendsList?: PlaygroundFriend[],
): void {
  const cur = receipt.currency;
  const fmt = (val: number) => formatMoney(val, cur);
  const named = (friendsList ?? []).slice(0, 6);
  const extraCount = Math.max(0, (friendsList?.length ?? 0) - named.length);

  const width = 760;
  const height = 880 + (named.length > 0 ? 44 * Math.ceil(named.length / 2) + 46 : 0);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Soft cream backdrop
  ctx.fillStyle = '#FFF8F0';
  ctx.fillRect(0, 0, width, height);

  const pad = 44;
  const cardX = pad;
  const cardY = pad;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;

  // Soft ambient shadow
  ctx.save();
  ctx.shadowColor = 'rgba(18, 16, 43, 0.08)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fill();
  ctx.restore();

  // Thin crisp border
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(18, 16, 43, 0.14)';
  roundRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.stroke();

  // Top ink navy band
  ctx.fillStyle = '#12102B';
  ctx.save();
  roundRect(ctx, cardX, cardY, cardW, 134, 24);
  ctx.clip();
  ctx.fillRect(cardX, cardY, cardW, 134);
  ctx.restore();
  ctx.fillRect(cardX, cardY + 100, cardW, 34);

  // Pink accent strip
  ctx.fillStyle = '#FF7AAE';
  ctx.fillRect(cardX, cardY + 131, cardW, 4);

  // Brand & goal title
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 248, 240, 0.68)';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`PENNY · SAVINGS PLAN (${cur})`, cardX + 36, cardY + 52);

  ctx.fillStyle = '#FFF8F0';
  ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(goalName.slice(0, 32) || 'Shared Goal', cardX + 36, cardY + 98);

  let y = cardY + 194;
  const drawRow = (label: string, value: string, bold = false) => {
    ctx.font = bold
      ? '700 22px "Plus Jakarta Sans", system-ui, sans-serif'
      : '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = bold ? '#12102B' : '#5D5878';
    ctx.textAlign = 'left';
    ctx.fillText(label, cardX + 36, y);

    ctx.font = bold
      ? '700 26px "Plus Jakarta Sans", system-ui, sans-serif'
      : '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#12102B';
    ctx.textAlign = 'right';
    ctx.fillText(value, cardX + cardW - 36, y);
    y += 48;
  };

  drawRow('Target goal', fmt(receipt.targetAmount));
  drawRow('Already saved', fmt(receipt.savedAmount));
  drawRow('People splitting', `${receipt.friends} ${receipt.friends === 1 ? 'person' : 'people'}`);
  drawRow('Target date', `${receipt.deadlineDate} (${receipt.daysLeft}d left)`);

  // Thin divider
  ctx.strokeStyle = 'rgba(18, 16, 43, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 36, y - 10);
  ctx.lineTo(cardX + cardW - 36, y - 10);
  ctx.stroke();

  y += 38;
  drawRow('Total share each', fmt(receipt.perPersonTotal));
  drawRow('Left per person', fmt(receipt.perPersonLeft), true);

  // Dark summary block
  y += 12;
  ctx.fillStyle = '#12102B';
  roundRect(ctx, cardX + 32, y, cardW - 64, 152, 18);
  ctx.fill();

  const colW = (cardW - 64) / 3;
  const cols = [
    { label: 'PER DAY', val: fmt(receipt.dailyEach), color: '#1BC98E' },
    { label: 'PER WEEK', val: fmt(receipt.weeklyEach), color: '#F5B921' },
    { label: 'PER MONTH', val: fmt(receipt.monthlyEach), color: '#FF7AAE' },
  ];
  cols.forEach((c, idx) => {
    const cx = cardX + 32 + colW * idx + colW / 2;
    ctx.textAlign = 'center';
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 248, 240, 0.65)';
    ctx.fillText(c.label, cx, y + 52);
    ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = c.color;
    ctx.fillText(c.val, cx, y + 104);
  });

  y += 196;

  // Named friends list
  if (named.length > 0) {
    ctx.textAlign = 'left';
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#5D5878';
    ctx.fillText(
      `GROUP MEMBERS${extraCount > 0 ? ` (+${extraCount} more)` : ''}`,
      cardX + 36,
      y,
    );
    y += 28;
    const half = (cardW - 72) / 2;
    named.forEach((f, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = cardX + 36 + col * half;
      const py = y + row * 40;
      const share = f.customShare && f.customShare > 0 ? f.customShare : receipt.perPersonTotal;
      ctx.textAlign = 'left';
      ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#12102B';
      ctx.fillText(f.name.slice(0, 18), px, py);
      ctx.textAlign = 'right';
      ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#5D5878';
      ctx.fillText(fmt(share), px + half - 18, py);
    });
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#5D5878';
  ctx.fillText(`${receipt.moodLabel} · Created with Penny`, width / 2, cardY + cardH - 34);

  const link = document.createElement('a');
  link.download = `penny-${goalName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'goal'}-${cur.toLowerCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
