export interface StreakSummary {
  /** Consecutive weeks with at least one non-cancelled deposit ending this week or last week. */
  currentWeeks: number;
  /** Best consecutive weekly run recorded. */
  longestWeeks: number;
  /** Whether a deposit has been logged during the current ISO week. */
  savedThisWeek: boolean;
  /** Total distinct calendar days with at least one deposit. */
  activeDays: number;
}

/**
 * Returns a UTC Monday-anchored week key (YYYY-MM-DD of that Monday).
 */
export function getIsoWeekStartKey(dateStr: string): string | null {
  const clean = dateStr.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(dt.getTime())) return null;
  const weekday = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

function addDaysUtc(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function diffWeeksUtc(earlierWeekKey: string, laterWeekKey: string): number {
  const [ey, em, ed] = earlierWeekKey.split('-').map(Number);
  const [ly, lm, ld] = laterWeekKey.split('-').map(Number);
  const ms = Date.UTC(ly, lm - 1, ld) - Date.UTC(ey, em - 1, ed);
  return Math.round(ms / (7 * 24 * 60 * 60 * 1000));
}

/**
 * Pure helper calculating weekly saving streaks from contribution dates.
 * Cancelled deposits should be filtered out before calling (or pass entries with status).
 */
export function calculateSavingStreak(
  entries: { recordedDate: string; status?: string }[],
  todayIso: string = new Date().toISOString().slice(0, 10),
): StreakSummary {
  const daySet = new Set<string>();
  const weekSet = new Set<string>();

  for (const entry of entries) {
    if (entry.status === 'cancelled') continue;
    const dayKey = entry.recordedDate.slice(0, 10);
    const weekKey = getIsoWeekStartKey(dayKey);
    if (!weekKey) continue;
    daySet.add(dayKey);
    weekSet.add(weekKey);
  }

  if (weekSet.size === 0) {
    return { currentWeeks: 0, longestWeeks: 0, savedThisWeek: false, activeDays: 0 };
  }

  const sortedWeeks = Array.from(weekSet).sort();
  let longestWeeks = 1;
  let run = 1;
  for (let i = 1; i < sortedWeeks.length; i++) {
    if (diffWeeksUtc(sortedWeeks[i - 1], sortedWeeks[i]) === 1) {
      run += 1;
      if (run > longestWeeks) longestWeeks = run;
    } else {
      run = 1;
    }
  }

  const thisWeek = getIsoWeekStartKey(todayIso) ?? sortedWeeks[sortedWeeks.length - 1];
  const lastWeek = addDaysUtc(thisWeek, -7);
  const savedThisWeek = weekSet.has(thisWeek);

  let currentWeeks = 0;
  let cursor: string | null = savedThisWeek ? thisWeek : weekSet.has(lastWeek) ? lastWeek : null;
  while (cursor && weekSet.has(cursor)) {
    currentWeeks += 1;
    cursor = addDaysUtc(cursor, -7);
  }

  return {
    currentWeeks,
    longestWeeks,
    savedThisWeek,
    activeDays: daySet.size,
  };
}
