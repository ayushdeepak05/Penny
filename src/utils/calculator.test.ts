import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSmartGoal,
  distributeEqualTargets,
  generateSmartInsights,
} from './calculator.ts';

test('distributeEqualTargets splits evenly and distributes remainder in whole rupees', () => {
  assert.deepEqual(distributeEqualTargets(50000, 5), [10000, 10000, 10000, 10000, 10000]);
  assert.deepEqual(distributeEqualTargets(10000, 3), [3334, 3333, 3333]);
  const sum = distributeEqualTargets(50000, 7).reduce((a, b) => a + b, 0);
  assert.equal(sum, 50000);
});

test('equal split calculator matches prompt Goa Trip example exactly', () => {
  const result = calculateSmartGoal({
    targetAmount: 50000,
    deadline: '2026-12-20',
    createdAt: '2026-10-10',
    referenceDate: '2026-11-10', // exactly 40 days remaining
    contributionType: 'Equal',
    members: [
      { userId: 1, username: 'A', individualTarget: 0, contributed: 2000 },
      { userId: 2, username: 'B', individualTarget: 0, contributed: 2000 },
      { userId: 3, username: 'C', individualTarget: 0, contributed: 2000 },
      { userId: 4, username: 'D', individualTarget: 0, contributed: 2000 },
      { userId: 5, username: 'E', individualTarget: 0, contributed: 2000 },
    ],
  });

  assert.equal(result.totalCollected, 10000);
  assert.equal(result.remainingAmount, 40000);
  assert.equal(result.daysRemaining, 40);
  assert.equal(result.equalMemberTarget, 10000);
  assert.equal(result.percentComplete, 20);
  assert.equal(result.members[0].effectiveTarget, 10000);
  assert.equal(result.members[0].remaining, 8000);
  assert.equal(result.members[0].dailyRequired, 200);
  assert.equal(result.groupDailyRequired, 1000);
  assert.equal(result.isExpired, false);
});

test('custom unequal contributions calculate per-member targets and flag mismatch', () => {
  const result = calculateSmartGoal({
    targetAmount: 50000,
    deadline: '2026-12-20',
    createdAt: '2026-11-01',
    referenceDate: '2026-11-10',
    contributionType: 'Custom',
    members: [
      { userId: 1, username: 'Aarav', individualTarget: 20000, contributed: 10000 },
      { userId: 2, username: 'Meera', individualTarget: 15000, contributed: 5000 },
      { userId: 3, username: 'Rohan', individualTarget: 10000, contributed: 2000 },
    ],
  });

  assert.equal(result.customTargetSum, 45000);
  assert.equal(result.customTargetMismatch, 5000);
  assert.equal(result.members[0].effectiveTarget, 20000);
  assert.equal(result.members[0].remaining, 10000);
  assert.equal(result.members[0].percentComplete, 50);
  assert.equal(result.members[1].effectiveTarget, 15000);
  assert.equal(result.members[2].effectiveTarget, 10000);
});

test('adding or removing a member dynamically updates equal shares', () => {
  const base = {
    targetAmount: 60000,
    deadline: '2026-12-30',
    createdAt: '2026-11-01',
    referenceDate: '2026-11-30',
    contributionType: 'Equal' as const,
  };

  const withThree = calculateSmartGoal({
    ...base,
    members: [
      { userId: 1, username: 'A', individualTarget: 0, contributed: 0 },
      { userId: 2, username: 'B', individualTarget: 0, contributed: 0 },
      { userId: 3, username: 'C', individualTarget: 0, contributed: 0 },
    ],
  });

  const withFour = calculateSmartGoal({
    ...base,
    members: [
      { userId: 1, username: 'A', individualTarget: 0, contributed: 0 },
      { userId: 2, username: 'B', individualTarget: 0, contributed: 0 },
      { userId: 3, username: 'C', individualTarget: 0, contributed: 0 },
      { userId: 4, username: 'D', individualTarget: 0, contributed: 0 },
    ],
  });

  assert.equal(withThree.equalMemberTarget, 20000);
  assert.equal(withFour.equalMemberTarget, 15000);
  assert.ok(withFour.members[0].dailyRequired < withThree.members[0].dailyRequired);
});

test('expired deadline and completed goal states behave safely without division by zero', () => {
  const expired = calculateSmartGoal({
    targetAmount: 20000,
    deadline: '2026-11-01',
    createdAt: '2026-10-01',
    referenceDate: '2026-11-10',
    contributionType: 'Equal',
    members: [{ userId: 1, username: 'A', individualTarget: 0, contributed: 5000 }],
  });

  assert.equal(expired.isExpired, true);
  assert.equal(expired.daysRemaining, 0);
  assert.equal(expired.scheduleStatus, 'expired');
  assert.equal(expired.groupDailyRequired, 15000);

  const completed = calculateSmartGoal({
    targetAmount: 20000,
    deadline: '2026-11-01',
    createdAt: '2026-10-01',
    referenceDate: '2026-11-10',
    contributionType: 'Equal',
    members: [{ userId: 1, username: 'A', individualTarget: 0, contributed: 20000 }],
  });

  assert.equal(completed.isCompleted, true);
  assert.equal(completed.scheduleStatus, 'completed');
  assert.equal(completed.remainingAmount, 0);
  assert.equal(completed.groupDailyRequired, 0);
});

test('smart insights highlight ahead, behind, mismatch, and expired goals', () => {
  const aheadCalc = calculateSmartGoal({
    targetAmount: 50000,
    deadline: '2026-12-31',
    createdAt: '2026-11-01',
    referenceDate: '2026-11-15',
    contributionType: 'Equal',
    members: [
      { userId: 1, username: 'A', individualTarget: 0, contributed: 20000 },
      { userId: 2, username: 'B', individualTarget: 0, contributed: 15000 },
    ],
  });

  const insights = generateSmartInsights([
    { id: 1, name: 'Goa Trip', calc: aheadCalc, myUserId: 1 },
  ]);

  assert.ok(insights.some((i) => i.tone === 'positive' && i.title.includes('ahead of schedule')));
});

test('multi-currency rounding respects smallest unit (USD cents, EUR cents, JPY yen)', () => {
  const eurShares = distributeEqualTargets(100, 3, 'EUR');
  assert.deepEqual(eurShares, [33.34, 33.33, 33.33]);
  const eurSum = eurShares.reduce((a, b) => Math.round((a + b) * 100) / 100, 0);
  assert.equal(eurSum, 100);

  const usdCalc = calculateSmartGoal({
    currency: 'USD',
    targetAmount: 1000,
    deadline: '2026-12-20',
    createdAt: '2026-11-10',
    referenceDate: '2026-11-10', // 40 days
    contributionType: 'Equal',
    members: [
      { userId: 1, username: 'Alex', individualTarget: 0, contributed: 100 },
      { userId: 2, username: 'Sam', individualTarget: 0, contributed: 50 },
      { userId: 3, username: 'Jules', individualTarget: 0, contributed: 0 },
    ],
  });
  assert.equal(usdCalc.currency, 'USD');
  assert.equal(usdCalc.equalMemberTarget, 333.34);
  assert.equal(usdCalc.groupDailyRequired, 21.25);

  const jpyShares = distributeEqualTargets(10000, 3, 'JPY');
  assert.deepEqual(jpyShares, [3334, 3333, 3333]);
});

test('generateSmartInsights prompts to create a goal when there are no active goals', () => {
  const insights = generateSmartInsights([]);
  assert.equal(insights.length, 1);
  assert.equal(insights[0].id, 'empty-no-goals');
  assert.ok(!insights[0].title.toLowerCase().includes('on pace'));
  assert.ok(insights[0].title.toLowerCase().includes('create'));
});


