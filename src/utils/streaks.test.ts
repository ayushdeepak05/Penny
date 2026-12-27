import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSavingStreak, getIsoWeekStartKey } from './streaks.ts';

test('getIsoWeekStartKey maps Sunday to the preceding Monday', () => {
  // 2026-05-10 is Sunday; Monday is 2026-05-04
  assert.equal(getIsoWeekStartKey('2026-05-10'), '2026-05-04');
  assert.equal(getIsoWeekStartKey('2026-05-04'), '2026-05-04');
});

test('calculateSavingStreak handles empty and cancelled-only entries', () => {
  assert.deepEqual(calculateSavingStreak([], '2026-05-12'), {
    currentWeeks: 0,
    longestWeeks: 0,
    savedThisWeek: false,
    activeDays: 0,
  });

  assert.deepEqual(
    calculateSavingStreak([{ recordedDate: '2026-05-12', status: 'cancelled' }], '2026-05-12'),
    {
      currentWeeks: 0,
      longestWeeks: 0,
      savedThisWeek: false,
      activeDays: 0,
    },
  );
});

test('calculateSavingStreak counts consecutive weekly streaks ending this week', () => {
  const result = calculateSavingStreak(
    [
      { recordedDate: '2026-04-20' }, // week of 2026-04-20
      { recordedDate: '2026-04-22' }, // same week
      { recordedDate: '2026-04-28' }, // week of 2026-04-27
      { recordedDate: '2026-05-06' }, // week of 2026-05-04
      { recordedDate: '2026-05-12' }, // week of 2026-05-11 (today)
    ],
    '2026-05-12',
  );
  assert.equal(result.currentWeeks, 4);
  assert.equal(result.longestWeeks, 4);
  assert.equal(result.savedThisWeek, true);
  assert.equal(result.activeDays, 5);
});

test('calculateSavingStreak keeps streak alive if last deposit was last week', () => {
  const result = calculateSavingStreak(
    [
      { recordedDate: '2026-04-28' },
      { recordedDate: '2026-05-06' },
      { recordedDate: '2026-01-05' },
    ],
    '2026-05-12',
  );
  assert.equal(result.currentWeeks, 2);
  assert.equal(result.longestWeeks, 2);
  assert.equal(result.savedThisWeek, false);
  assert.equal(result.activeDays, 3);
});

test('calculateSavingStreak resets currentWeeks after missing a full week', () => {
  const result = calculateSavingStreak(
    [
      { recordedDate: '2026-04-06' },
      { recordedDate: '2026-04-13' },
      { recordedDate: '2026-04-20' },
    ],
    '2026-05-12',
  );
  assert.equal(result.currentWeeks, 0);
  assert.equal(result.longestWeeks, 3);
  assert.equal(result.savedThisWeek, false);
});
