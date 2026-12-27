import { eq, count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  contributions,
  goals,
  groupMembers,
  groups,
  notifications,
  users,
} from './schema.ts';
import { hashPassword } from '../lib/security.ts';
import { DEFAULT_NOTIFICATION_PREFS } from '../shared/types.ts';

function daysFromTodayISO(deltaDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + deltaDays);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEMO_USERS = [
  { email: 'aarav@penny.demo', username: 'Aarav Sharma', avatar: 'mint' },
  { email: 'meera@penny.demo', username: 'Meera Nair', avatar: 'violet' },
  { email: 'rohan@penny.demo', username: 'Rohan Mehta', avatar: 'navy' },
  { email: 'ananya@penny.demo', username: 'Ananya Verma', avatar: 'teal' },
  { email: 'kabir@penny.demo', username: 'Kabir Joshi', avatar: 'indigo' },
];

export const DEMO_PASSWORD = 'PennyDemo2026!';

let seedPromise: Promise<void> | null = null;
let personalSeedChecked = false;

export async function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      console.error('Demo seed check failed:', err);
    });
  }
  await seedPromise;
  if (!personalSeedChecked) {
    await ensureDemoPersonalGoals().catch((err) => {
      console.error('Personal piggy bank demo seed failed:', err);
    });
  }
}

export async function ensureDemoPersonalGoals(): Promise<void> {
  const [{ value: personalCount }] = await db
    .select({ value: count() })
    .from(goals)
    .where(eq(goals.isPersonal, true));
  if (Number(personalCount) > 0) {
    personalSeedChecked = true;
    return;
  }

  const [aarav] = await db
    .select()
    .from(users)
    .where(eq(users.email, 'aarav@penny.demo'))
    .limit(1);
  if (!aarav) return;

  const [emergencyGroup] = await db
    .insert(groups)
    .values({
      name: 'Emergency Cushion',
      description: 'Three months of personal rent, groceries, and essentials kept aside safely.',
      creatorId: aarav.id,
      invitationCode: 'SOLO-EMRG60',
      coverImage: '/src/assets/images/cover_home_setup_1798303754796.jpg',
      createdAt: new Date(Date.now() - 38 * 24 * 60 * 60 * 1000),
    })
    .returning();

  await db.insert(goals).values({
    groupId: emergencyGroup.id,
    targetAmount: 60000,
    deadline: daysFromTodayISO(75),
    category: 'Other',
    contributionType: 'Equal',
    frequency: 'Monthly',
    expectedMembers: 1,
    status: 'Active',
    isPersonal: true,
    createdAt: new Date(Date.now() - 38 * 24 * 60 * 60 * 1000),
  });

  await db.insert(groupMembers).values({
    groupId: emergencyGroup.id,
    userId: aarav.id,
    role: 'owner',
    individualTarget: 60000,
  });

  await db.insert(contributions).values([
    { groupId: emergencyGroup.id, userId: aarav.id, amount: 12000, description: 'Opening deposit', recordedDate: daysFromTodayISO(-35), status: 'verified', paymentRef: 'SOLO-SAV-1001' },
    { groupId: emergencyGroup.id, userId: aarav.id, amount: 10000, description: 'Salary auto-stash', recordedDate: daysFromTodayISO(-18), status: 'verified', paymentRef: 'SOLO-SAV-1002' },
    { groupId: emergencyGroup.id, userId: aarav.id, amount: 6000, description: 'Freelance bonus', recordedDate: daysFromTodayISO(-4), status: 'recorded', paymentRef: 'SOLO-SAV-1003' },
  ]);

  await db.insert(activityLogs).values([
    { groupId: emergencyGroup.id, userId: aarav.id, action: 'Created personal piggy bank "Emergency Cushion" with target ₹60,000' },
    { groupId: emergencyGroup.id, userId: aarav.id, action: 'Aarav Sharma deposited ₹6,000 (Freelance bonus)' },
  ]);

  const [audioGroup] = await db
    .insert(groups)
    .values({
      name: 'Studio Headphones',
      description: 'Wireless noise-cancelling over-ear headphones for focused work and flights.',
      creatorId: aarav.id,
      invitationCode: 'SOLO-HEAD24',
      coverImage: '/src/assets/images/cover_camera_gear_1798303754844.jpg',
      createdAt: new Date(Date.now() - 22 * 24 * 60 * 60 * 1000),
    })
    .returning();

  await db.insert(goals).values({
    groupId: audioGroup.id,
    targetAmount: 24000,
    deadline: daysFromTodayISO(24),
    category: 'Gadgets',
    contributionType: 'Equal',
    frequency: 'Weekly',
    expectedMembers: 1,
    status: 'Active',
    isPersonal: true,
    createdAt: new Date(Date.now() - 22 * 24 * 60 * 60 * 1000),
  });

  await db.insert(groupMembers).values({
    groupId: audioGroup.id,
    userId: aarav.id,
    role: 'owner',
    individualTarget: 24000,
  });

  await db.insert(contributions).values([
    { groupId: audioGroup.id, userId: aarav.id, amount: 7000, description: 'Initial stash', recordedDate: daysFromTodayISO(-19), status: 'recorded', paymentRef: 'SOLO-SAV-2001' },
    { groupId: audioGroup.id, userId: aarav.id, amount: 5500, description: 'Weekend savings', recordedDate: daysFromTodayISO(-7), status: 'recorded', paymentRef: 'SOLO-SAV-2002' },
  ]);

  await db.insert(activityLogs).values([
    { groupId: audioGroup.id, userId: aarav.id, action: 'Created personal piggy bank "Studio Headphones" with target ₹24,000' },
    { groupId: audioGroup.id, userId: aarav.id, action: 'Aarav Sharma deposited ₹5,500 (Weekend savings)' },
  ]);

  personalSeedChecked = true;
}

async function runSeed(): Promise<void> {
  const [{ value: existingGroups }] = await db.select({ value: count() }).from(groups);
  if (Number(existingGroups) > 0) {
    return;
  }

  const passwordHash = hashPassword(DEMO_PASSWORD);
  const userIds: Record<string, number> = {};

  for (const demo of DEMO_USERS) {
    const [existing] = await db.select().from(users).where(eq(users.email, demo.email)).limit(1);
    if (existing) {
      userIds[demo.email] = existing.id;
    } else {
      const [inserted] = await db
        .insert(users)
        .values({
          uid: `local:demo-${demo.email.split('@')[0]}`,
          username: demo.username,
          email: demo.email,
          passwordHash,
          avatar: demo.avatar,
          notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        })
        .returning();
      userIds[demo.email] = inserted.id;
    }
  }

  const aarav = userIds['aarav@penny.demo'];
  const meera = userIds['meera@penny.demo'];
  const rohan = userIds['rohan@penny.demo'];
  const ananya = userIds['ananya@penny.demo'];
  const kabir = userIds['kabir@penny.demo'];

  // Group 1: Goa Trip — matches prompt example (₹50,000 target, ₹32,000 collected, 64%)
  const [goaGroup] = await db
    .insert(groups)
    .values({
      name: 'Goa Trip',
      description: 'Four-day coastal villa, scooter rentals, flights, and seaside dinners in South Goa.',
      creatorId: aarav,
      invitationCode: 'PNY-GOA50K',
      coverImage: '/src/assets/images/cover_goa_trip_1798303754919.jpg',
      createdAt: new Date(Date.now() - 32 * 24 * 60 * 60 * 1000),
    })
    .returning();

  await db.insert(goals).values({
    groupId: goaGroup.id,
    targetAmount: 50000,
    deadline: daysFromTodayISO(28),
    category: 'Travel',
    contributionType: 'Equal',
    frequency: 'Weekly',
    expectedMembers: 5,
    status: 'Active',
    createdAt: new Date(Date.now() - 32 * 24 * 60 * 60 * 1000),
  });

  await db.insert(groupMembers).values([
    { groupId: goaGroup.id, userId: aarav, role: 'owner', individualTarget: 10000 },
    { groupId: goaGroup.id, userId: meera, role: 'admin', individualTarget: 10000 },
    { groupId: goaGroup.id, userId: rohan, role: 'member', individualTarget: 10000 },
    { groupId: goaGroup.id, userId: ananya, role: 'member', individualTarget: 10000 },
    { groupId: goaGroup.id, userId: kabir, role: 'member', individualTarget: 10000 },
  ]);

  await db.insert(contributions).values([
    { groupId: goaGroup.id, userId: aarav, amount: 4000, description: 'Initial villa deposit share', recordedDate: daysFromTodayISO(-28), status: 'verified', paymentRef: 'SIM-UPI-8401' },
    { groupId: goaGroup.id, userId: meera, amount: 4000, description: 'Opening contribution', recordedDate: daysFromTodayISO(-26), status: 'verified', paymentRef: 'SIM-UPI-8402' },
    { groupId: goaGroup.id, userId: rohan, amount: 3000, description: 'Week 1 pool transfer', recordedDate: daysFromTodayISO(-24), status: 'recorded', paymentRef: 'SIM-UPI-8403' },
    { groupId: goaGroup.id, userId: ananya, amount: 3000, description: 'Week 1 pool transfer', recordedDate: daysFromTodayISO(-21), status: 'recorded', paymentRef: 'SIM-UPI-8404' },
    { groupId: goaGroup.id, userId: kabir, amount: 2500, description: 'First tranche', recordedDate: daysFromTodayISO(-18), status: 'recorded', paymentRef: 'SIM-UPI-8405' },
    { groupId: goaGroup.id, userId: aarav, amount: 4000, description: 'Monthly salary top-up', recordedDate: daysFromTodayISO(-14), status: 'verified', paymentRef: 'SIM-UPI-8406' },
    { groupId: goaGroup.id, userId: meera, amount: 3000, description: 'Flight buffer share', recordedDate: daysFromTodayISO(-10), status: 'recorded', paymentRef: 'SIM-UPI-8407' },
    { groupId: goaGroup.id, userId: rohan, amount: 3000, description: 'Week 3 installment', recordedDate: daysFromTodayISO(-7), status: 'recorded', paymentRef: 'SIM-UPI-8408' },
    { groupId: goaGroup.id, userId: ananya, amount: 3000, description: 'Mid-month deposit', recordedDate: daysFromTodayISO(-5), status: 'recorded', paymentRef: 'SIM-UPI-8409' },
    { groupId: goaGroup.id, userId: kabir, amount: 2500, description: 'Scooter rental share', recordedDate: daysFromTodayISO(-2), status: 'recorded', paymentRef: 'SIM-UPI-8410' },
  ]);

  await db.insert(activityLogs).values([
    { groupId: goaGroup.id, userId: aarav, action: 'Created savings goal "Goa Trip" with target ₹50,000 (Equal split)' },
    { groupId: goaGroup.id, userId: meera, action: 'Joined Goa Trip via invitation code PNY-GOA50K' },
    { groupId: goaGroup.id, userId: aarav, action: 'Assigned Meera Nair as group admin' },
    { groupId: goaGroup.id, userId: rohan, action: 'Recorded contribution of ₹3,000 for Week 3 installment' },
    { groupId: goaGroup.id, userId: kabir, action: 'Recorded contribution of ₹2,500 for Scooter rental share' },
  ]);

  // Group 2: Shared Mirrorless Camera Kit — Custom unequal split (₹85,000 target)
  const [camGroup] = await db
    .insert(groups)
    .values({
      name: 'Mirrorless Camera Kit',
      description: 'Shared studio camera body and 35mm prime lens for weekend films and travel shoots.',
      creatorId: meera,
      invitationCode: 'PNY-CAM85K',
      coverImage: '/src/assets/images/cover_camera_gear_1798303754844.jpg',
      createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
    })
    .returning();

  await db.insert(goals).values({
    groupId: camGroup.id,
    targetAmount: 85000,
    deadline: daysFromTodayISO(52),
    category: 'Gadgets',
    contributionType: 'Custom',
    frequency: 'Monthly',
    expectedMembers: 3,
    status: 'Active',
    createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
  });

  await db.insert(groupMembers).values([
    { groupId: camGroup.id, userId: meera, role: 'owner', individualTarget: 35000 },
    { groupId: camGroup.id, userId: aarav, role: 'admin', individualTarget: 30000 },
    { groupId: camGroup.id, userId: rohan, role: 'member', individualTarget: 20000 },
  ]);

  await db.insert(contributions).values([
    { groupId: camGroup.id, userId: meera, amount: 15000, description: 'Camera body booking share', recordedDate: daysFromTodayISO(-35), status: 'verified', paymentRef: 'SIM-UPI-9101' },
    { groupId: camGroup.id, userId: aarav, amount: 12000, description: 'Prime lens tranche', recordedDate: daysFromTodayISO(-22), status: 'verified', paymentRef: 'SIM-UPI-9102' },
    { groupId: camGroup.id, userId: rohan, amount: 6000, description: 'Initial contribution', recordedDate: daysFromTodayISO(-12), status: 'recorded', paymentRef: 'SIM-UPI-9103' },
  ]);

  await db.insert(activityLogs).values([
    { groupId: camGroup.id, userId: meera, action: 'Created savings goal "Mirrorless Camera Kit" with target ₹85,000 (Custom split)' },
    { groupId: camGroup.id, userId: meera, action: 'Set custom targets: Meera ₹35,000 · Aarav ₹30,000 · Rohan ₹20,000' },
    { groupId: camGroup.id, userId: aarav, action: 'Recorded contribution of ₹12,000 for Prime lens tranche' },
  ]);

  // Group 3: Parents Anniversary Dinner & Gift — Events/Gifts (₹40,000 target, nearly done!)
  const [giftGroup] = await db
    .insert(groups)
    .values({
      name: 'Parents 25th Anniversary',
      description: 'Courtyard family dinner, photographer, and custom framed keepsake album.',
      creatorId: aarav,
      invitationCode: 'PNY-ANNV40',
      coverImage: '/src/assets/images/cover_gift_box_1798303755153.jpg',
      createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
    })
    .returning();

  await db.insert(goals).values({
    groupId: giftGroup.id,
    targetAmount: 40000,
    deadline: daysFromTodayISO(11),
    category: 'Gifts',
    contributionType: 'Equal',
    frequency: 'Flexible',
    expectedMembers: 4,
    status: 'Active',
    createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
  });

  await db.insert(groupMembers).values([
    { groupId: giftGroup.id, userId: aarav, role: 'owner', individualTarget: 10000 },
    { groupId: giftGroup.id, userId: ananya, role: 'member', individualTarget: 10000 },
    { groupId: giftGroup.id, userId: meera, role: 'member', individualTarget: 10000 },
    { groupId: giftGroup.id, userId: kabir, role: 'member', individualTarget: 10000 },
  ]);

  await db.insert(contributions).values([
    { groupId: giftGroup.id, userId: aarav, amount: 10000, description: 'Full share for venue advance', recordedDate: daysFromTodayISO(-30), status: 'verified', paymentRef: 'SIM-UPI-9301' },
    { groupId: giftGroup.id, userId: ananya, amount: 8500, description: 'Keepsake album & flowers', recordedDate: daysFromTodayISO(-16), status: 'recorded', paymentRef: 'SIM-UPI-9302' },
    { groupId: giftGroup.id, userId: meera, amount: 9000, description: 'Catering share', recordedDate: daysFromTodayISO(-9), status: 'verified', paymentRef: 'SIM-UPI-9303' },
    { groupId: giftGroup.id, userId: kabir, amount: 7500, description: 'Photographer booking share', recordedDate: daysFromTodayISO(-4), status: 'recorded', paymentRef: 'SIM-UPI-9304' },
  ]);

  await db.insert(activityLogs).values([
    { groupId: giftGroup.id, userId: aarav, action: 'Created savings goal "Parents 25th Anniversary" with target ₹40,000' },
    { groupId: giftGroup.id, userId: kabir, action: 'Recorded contribution of ₹7,500 for Photographer booking share' },
    { groupId: giftGroup.id, userId: aarav, action: 'Group reached 75% milestone (₹35,000 collected)' },
  ]);

  // Notifications for demo users
  await db.insert(notifications).values([
    {
      userId: aarav,
      groupId: goaGroup.id,
      type: 'milestone',
      message: 'Goa Trip crossed 50% of its ₹50,000 goal. Keep the streak going!',
      readStatus: false,
    },
    {
      userId: aarav,
      groupId: goaGroup.id,
      type: 'contribution',
      message: 'Kabir Joshi recorded ₹2,500 towards Goa Trip (Scooter rental share).',
      readStatus: false,
    },
    {
      userId: aarav,
      groupId: giftGroup.id,
      type: 'deadline',
      message: 'Parents 25th Anniversary deadline is in 11 days. Only ₹5,000 remains!',
      readStatus: false,
    },
    {
      userId: aarav,
      groupId: camGroup.id,
      type: 'reminder',
      message: 'Weekly check-in: Mirrorless Camera Kit has ₹52,000 remaining across 3 members.',
      readStatus: true,
    },
    {
      userId: meera,
      groupId: goaGroup.id,
      type: 'join',
      message: 'You were assigned as admin in Goa Trip by Aarav Sharma.',
      readStatus: false,
    },
  ]);
}
