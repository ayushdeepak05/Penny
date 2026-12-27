import assert from 'node:assert/strict';
import test from 'node:test';
import { computePlaygroundReceipt, getPiggyMood } from './playgroundMath.ts';

test('default playground scenario returns ₹5,000 left each and ₹125/day each', () => {
  const res = computePlaygroundReceipt({
    targetAmount: 35000,
    friends: 5,
    savedAmount: 10000,
    daysLeft: 40,
    referenceDate: '2026-12-26',
  });
  assert.equal(res.perPersonTotal, 7000);
  assert.equal(res.perPersonLeft, 5000);
  assert.equal(res.dailyEach, 125);
  assert.equal(res.weeklyEach, 875);
  assert.equal(res.monthlyEach, 3750);
  assert.equal(res.mood, 'chill');
});

test('rounds up to whole rupees and clamps saved amount cleanly', () => {
  const res = computePlaygroundReceipt({
    targetAmount: 10000,
    friends: 3,
    savedAmount: 12000,
    daysLeft: 10,
    referenceDate: '2026-12-26',
  });
  assert.equal(res.savedAmount, 10000);
  assert.equal(res.perPersonLeft, 0);
  assert.equal(res.dailyEach, 0);
  assert.equal(res.mood, 'chill');
});

test('mood shifts across chill, focused, and sweating daily thresholds', () => {
  assert.equal(getPiggyMood(125).mood, 'chill');
  assert.equal(getPiggyMood(300).mood, 'focused');
  assert.equal(getPiggyMood(750).mood, 'sweating');
});

test('computes multi-currency playground receipts accurately', () => {
  const usd = computePlaygroundReceipt({
    currency: 'USD',
    targetAmount: 1000,
    savedAmount: 100,
    friends: 3,
    daysLeft: 30,
    referenceDate: '2026-12-26',
  });
  assert.equal(usd.currency, 'USD');
  assert.equal(usd.perPersonTotal, 333.34);
  assert.equal(usd.perPersonLeft, 300);
  assert.equal(usd.dailyEach, 10);
  assert.equal(usd.mood, 'chill');

  const jpy = computePlaygroundReceipt({
    currency: 'JPY',
    targetAmount: 100000,
    savedAmount: 0,
    friends: 3,
    daysLeft: 30,
    referenceDate: '2026-12-26',
  });
  assert.equal(jpy.currency, 'JPY');
  assert.equal(jpy.perPersonTotal, 33334);
  assert.equal(jpy.dailyEach, 1112);
});

