import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  contributions,
  goals,
  groupInvitations,
  groupMembers,
  groups,
  notifications,
  users,
} from './schema.ts';
import { getCurrencyConfig, roundToCurrencyUnit, type CurrencyCode } from '../shared/currencies.ts';
import type {
  ActivityLogView,
  ContributionFrequency,
  ContributionStatus,
  ContributionType,
  ContributionView,
  GoalCategory,
  GoalStatus,
  GroupDetail,
  GroupInvitationView,
  GroupMemberView,
  GroupSummary,
  MemberRole,
  NotificationItem,
  NotificationPrefs,
  NotificationType,
} from '../shared/types.ts';
import { calculateSmartGoal, distributeEqualTargets } from '../utils/calculator.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error [${context}]:`, error);
  throw new Error('Unable to complete database operation right now. Please try again.', {
    cause: error,
  });
}

export async function logGroupActivity(
  groupId: number,
  userId: number | null,
  action: string,
): Promise<void> {
  try {
    await db.insert(activityLogs).values({ groupId, userId, action });
  } catch (error) {
    console.error('Failed to log group activity:', error);
  }
}

export async function notifyGroupMembers(
  groupId: number,
  excludeUserId: number | null,
  type: NotificationType,
  message: string,
  prefKey?: keyof NotificationPrefs,
): Promise<void> {
  try {
    const memberRows = await db
      .select({
        userId: groupMembers.userId,
        prefs: users.notificationPrefs,
      })
      .from(groupMembers)
      .innerJoin(users, eq(groupMembers.userId, users.id))
      .where(eq(groupMembers.groupId, groupId));

    const recipients = memberRows.filter((row) => {
      if (row.userId === null) return false;
      if (excludeUserId !== null && row.userId === excludeUserId) return false;
      if (prefKey && row.prefs && row.prefs[prefKey] === false) return false;
      return true;
    });

    if (recipients.length === 0) return;

    await db.insert(notifications).values(
      recipients.map((r) => ({
        userId: r.userId!,
        groupId,
        type,
        message,
        readStatus: false,
      })),
    );
  } catch (error) {
    console.error('Failed to dispatch notifications:', error);
  }
}

export async function notifyUser(
  userId: number,
  groupId: number | null,
  type: NotificationType,
  message: string,
  prefKey?: keyof NotificationPrefs,
): Promise<void> {
  try {
    if (prefKey) {
      const [u] = await db
        .select({ prefs: users.notificationPrefs })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (u?.prefs && u.prefs[prefKey] === false) return;
    }
    await db.insert(notifications).values({
      userId,
      groupId,
      type,
      message,
      readStatus: false,
    });
  } catch (error) {
    console.error('Failed to dispatch user notification:', error);
  }
}

export async function getMembership(groupId: number, userId: number) {
  try {
    const [row] = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)))
      .limit(1);
    return row ?? null;
  } catch (error) {
    wrapDbError('getMembership', error);
  }
}

export async function getUserGroupSummaries(userId: number): Promise<GroupSummary[]> {
  try {
    const memberships = await db
      .select({
        id: groupMembers.id,
        groupId: groupMembers.groupId,
        role: groupMembers.role,
        individualTarget: groupMembers.individualTarget,
      })
      .from(groupMembers)
      .where(eq(groupMembers.userId, userId));

    if (memberships.length === 0) return [];

    const groupIds = memberships.map((m) => m.groupId);
    const membershipByGroup = new Map(memberships.map((m) => [m.groupId, m]));

    const groupRows = await db
      .select({
        id: groups.id,
        name: groups.name,
        description: groups.description,
        creatorId: groups.creatorId,
        invitationCode: groups.invitationCode,
        coverImage: groups.coverImage,
        coverAttribution: groups.coverAttribution,
        createdAt: groups.createdAt,
        goalId: goals.id,
        targetAmount: goals.targetAmount,
        currency: goals.currency,
        deadline: goals.deadline,
        category: goals.category,
        contributionType: goals.contributionType,
        frequency: goals.frequency,
        expectedMembers: goals.expectedMembers,
        status: goals.status,
        isPersonal: goals.isPersonal,
      })
      .from(groups)
      .innerJoin(goals, eq(goals.groupId, groups.id))
      .where(inArray(groups.id, groupIds))
      .orderBy(desc(groups.createdAt));

    const allMembers = await db
      .select({
        id: groupMembers.id,
        groupId: groupMembers.groupId,
        userId: groupMembers.userId,
        displayName: groupMembers.displayName,
        memberAvatar: groupMembers.avatar,
        userUsername: users.username,
        userAvatar: users.avatar,
        individualTarget: groupMembers.individualTarget,
      })
      .from(groupMembers)
      .leftJoin(users, eq(groupMembers.userId, users.id))
      .where(inArray(groupMembers.groupId, groupIds));

    const contribRows = await db
      .select({
        groupId: contributions.groupId,
        memberId: contributions.memberId,
        userId: contributions.userId,
        amount: contributions.amount,
        status: contributions.status,
      })
      .from(contributions)
      .where(inArray(contributions.groupId, groupIds));

    const anyContribCountByGroup = new Map<number, number>();
    const contribByGroupMemberKey = new Map<string, number>();

    // Index member id lookup by groupId:userId so legacy rows without memberId still map cleanly
    const memberIdByGroupAndUser = new Map<string, number>();
    for (const m of allMembers) {
      if (m.userId !== null) {
        memberIdByGroupAndUser.set(`${m.groupId}:${m.userId}`, m.id);
      }
    }

    for (const row of contribRows) {
      anyContribCountByGroup.set(row.groupId, (anyContribCountByGroup.get(row.groupId) ?? 0) + 1);
      if (row.status === 'cancelled') continue;
      const resolvedMemberId =
        row.memberId ??
        (row.userId !== null ? memberIdByGroupAndUser.get(`${row.groupId}:${row.userId}`) : undefined);
      const amt = Number(row.amount) || 0;
      if (resolvedMemberId !== undefined) {
        const key = `${row.groupId}:m:${resolvedMemberId}`;
        contribByGroupMemberKey.set(key, (contribByGroupMemberKey.get(key) ?? 0) + amt);
      }
      if (row.userId !== null) {
        const uKey = `${row.groupId}:u:${row.userId}`;
        contribByGroupMemberKey.set(uKey, (contribByGroupMemberKey.get(uKey) ?? 0) + amt);
      }
    }

    const membersByGroup = new Map<number, typeof allMembers>();
    for (const m of allMembers) {
      const arr = membersByGroup.get(m.groupId) ?? [];
      arr.push(m);
      membersByGroup.set(m.groupId, arr);
    }

    return groupRows.map((g) => {
      const currency: CurrencyCode = getCurrencyConfig(g.currency).code;
      const myMem = membershipByGroup.get(g.id)!;
      const gMembers = membersByGroup.get(g.id) ?? [];
      const memberCount = gMembers.length;
      const myContributed = roundToCurrencyUnit(
        contribByGroupMemberKey.get(`${g.id}:m:${myMem.id}`) ??
          contribByGroupMemberKey.get(`${g.id}:u:${userId}`) ??
          0,
        currency,
      );

      const calc = calculateSmartGoal({
        currency,
        targetAmount: Number(g.targetAmount) || 0,
        deadline: g.deadline,
        createdAt: g.createdAt.toISOString().slice(0, 10),
        contributionType: g.contributionType as ContributionType,
        expectedMembers: g.expectedMembers,
        members: gMembers.map((m) => ({
          userId: m.id,
          username: '',
          individualTarget: Number(m.individualTarget) || 0,
          contributed: contribByGroupMemberKey.get(`${g.id}:m:${m.id}`) ?? 0,
        })),
      });

      const myCalc = calc.members.find((m) => m.userId === myMem.id);

      return {
        id: g.id,
        name: g.name,
        description: g.description,
        creatorId: g.creatorId,
        invitationCode: g.invitationCode,
        coverImage: g.coverImage,
        coverAttribution: g.coverAttribution ?? null,
        createdAt: g.createdAt.toISOString(),
        goal: {
          id: g.goalId,
          targetAmount: roundToCurrencyUnit(Number(g.targetAmount) || 0, currency),
          currency,
          currencyLocked: (anyContribCountByGroup.get(g.id) ?? 0) > 0,
          deadline: g.deadline,
          category: g.category as GoalCategory,
          contributionType: g.contributionType as ContributionType,
          frequency: g.frequency as ContributionFrequency,
          expectedMembers: g.expectedMembers,
          status: g.status as GoalStatus,
          isPersonal: g.isPersonal,
        },
        myRole: myMem.role as MemberRole,
        memberCount,
        memberPreviews: gMembers.slice(0, 4).map((m) => ({
          id: m.id,
          name: m.userId === null ? m.displayName || 'Friend' : m.userUsername || m.displayName || 'Member',
          avatar: m.memberAvatar || m.userAvatar || 'slate',
          isGuest: m.userId === null,
        })),
        totalCollected: calc.totalCollected,
        myContributed,
        myTarget: myCalc ? myCalc.effectiveTarget : calc.equalMemberTarget,
        percentComplete: calc.percentComplete,
        remainingAmount: calc.remainingAmount,
        daysRemaining: calc.daysRemaining,
        isExpired: calc.isExpired,
      };
    });
  } catch (error) {
    wrapDbError('getUserGroupSummaries', error);
  }
}

export async function getGroupDetail(groupId: number, currentUserId: number): Promise<GroupDetail | null> {
  try {
    const [row] = await db
      .select({
        id: groups.id,
        name: groups.name,
        description: groups.description,
        creatorId: groups.creatorId,
        invitationCode: groups.invitationCode,
        coverImage: groups.coverImage,
        coverAttribution: groups.coverAttribution,
        createdAt: groups.createdAt,
        goalId: goals.id,
        targetAmount: goals.targetAmount,
        currency: goals.currency,
        deadline: goals.deadline,
        category: goals.category,
        contributionType: goals.contributionType,
        frequency: goals.frequency,
        expectedMembers: goals.expectedMembers,
        status: goals.status,
        isPersonal: goals.isPersonal,
      })
      .from(groups)
      .innerJoin(goals, eq(goals.groupId, groups.id))
      .where(eq(groups.id, groupId))
      .limit(1);

    if (!row) return null;

    const currency: CurrencyCode = getCurrencyConfig(row.currency).code;

    const memberRows = await db
      .select({
        id: groupMembers.id,
        groupId: groupMembers.groupId,
        userId: groupMembers.userId,
        displayName: groupMembers.displayName,
        memberEmail: groupMembers.memberEmail,
        memberAvatar: groupMembers.avatar,
        role: groupMembers.role,
        individualTarget: groupMembers.individualTarget,
        joinedAt: groupMembers.joinedAt,
        userUsername: users.username,
        userEmail: users.email,
        userAvatar: users.avatar,
      })
      .from(groupMembers)
      .leftJoin(users, eq(groupMembers.userId, users.id))
      .where(eq(groupMembers.groupId, groupId))
      .orderBy(groupMembers.joinedAt, groupMembers.id);

    const myMembership = memberRows.find((m) => m.userId === currentUserId);
    if (!myMembership) return null;
    if (row.isPersonal && row.creatorId !== currentUserId) return null;

    const contribRows = await db
      .select({
        id: contributions.id,
        groupId: contributions.groupId,
        memberId: contributions.memberId,
        userId: contributions.userId,
        amount: contributions.amount,
        description: contributions.description,
        recordedDate: contributions.recordedDate,
        status: contributions.status,
        paymentRef: contributions.paymentRef,
        createdAt: contributions.createdAt,
        updatedAt: contributions.updatedAt,
        userUsername: users.username,
        userAvatar: users.avatar,
        memDisplayName: groupMembers.displayName,
        memAvatar: groupMembers.avatar,
      })
      .from(contributions)
      .leftJoin(users, eq(contributions.userId, users.id))
      .leftJoin(groupMembers, eq(contributions.memberId, groupMembers.id))
      .where(eq(contributions.groupId, groupId))
      .orderBy(desc(contributions.recordedDate), desc(contributions.createdAt));

    const memberIdByUserId = new Map<number, number>();
    for (const m of memberRows) {
      if (m.userId !== null) {
        memberIdByUserId.set(m.userId, m.id);
      }
    }

    const contributedByMemberId = new Map<number, number>();
    for (const c of contribRows) {
      if (c.status === 'cancelled') continue;
      const mid =
        c.memberId ?? (c.userId !== null ? memberIdByUserId.get(c.userId) : undefined);
      if (mid !== undefined) {
        contributedByMemberId.set(mid, (contributedByMemberId.get(mid) ?? 0) + Number(c.amount));
      }
    }

    const safeTarget = roundToCurrencyUnit(Number(row.targetAmount) || 0, currency);
    const equalShares = distributeEqualTargets(
      safeTarget,
      Math.max(1, memberRows.length),
      currency,
    );

    const calc = calculateSmartGoal({
      currency,
      targetAmount: safeTarget,
      deadline: row.deadline,
      createdAt: row.createdAt.toISOString().slice(0, 10),
      contributionType: row.contributionType as ContributionType,
      expectedMembers: row.expectedMembers,
      members: memberRows.map((m, idx) => ({
        userId: m.id,
        username: m.userUsername ?? m.displayName ?? 'Friend',
        individualTarget:
          row.contributionType === 'Custom'
            ? Number(m.individualTarget) || 0
            : equalShares[idx],
        contributed: contributedByMemberId.get(m.id) ?? 0,
      })),
    });

    const members: GroupMemberView[] = memberRows.map((m, idx) => {
      const mCalc = calc.members[idx];
      const isGuest = m.userId === null;
      return {
        id: m.id,
        groupId: m.groupId,
        userId: m.userId,
        isGuest,
        username: isGuest
          ? m.displayName || 'Friend'
          : m.userUsername || m.displayName || 'Member',
        email: isGuest ? m.memberEmail || '' : m.userEmail || '',
        avatar: m.memberAvatar || m.userAvatar || 'slate',
        role: m.role as MemberRole,
        individualTarget: roundToCurrencyUnit(Number(m.individualTarget) || 0, currency),
        effectiveTarget: mCalc ? mCalc.effectiveTarget : equalShares[idx],
        contributed: mCalc ? mCalc.contributed : 0,
        remaining: mCalc ? mCalc.remaining : equalShares[idx],
        percentComplete: mCalc ? mCalc.percentComplete : 0,
        joinedAt: m.joinedAt.toISOString(),
      };
    });

    const activityRows = await db
      .select({
        id: activityLogs.id,
        groupId: activityLogs.groupId,
        userId: activityLogs.userId,
        action: activityLogs.action,
        createdAt: activityLogs.createdAt,
        username: users.username,
      })
      .from(activityLogs)
      .leftJoin(users, eq(activityLogs.userId, users.id))
      .where(eq(activityLogs.groupId, groupId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(40);

    const invitationRows = await db
      .select()
      .from(groupInvitations)
      .where(eq(groupInvitations.groupId, groupId))
      .orderBy(desc(groupInvitations.createdAt));

    const myCalc = calc.members.find((m) => m.userId === myMembership.id);

    const mappedContributions: ContributionView[] = contribRows.map((c) => ({
      id: c.id,
      groupId: c.groupId,
      groupName: row.name,
      currency,
      memberId: c.memberId ?? (c.userId !== null ? memberIdByUserId.get(c.userId) ?? null : null),
      userId: c.userId,
      username: c.userUsername || c.memDisplayName || 'Friend',
      userAvatar: c.userAvatar || c.memAvatar || 'slate',
      amount: roundToCurrencyUnit(Number(c.amount) || 0, currency),
      description: c.description,
      recordedDate: c.recordedDate,
      status: c.status as ContributionStatus,
      paymentRef: c.paymentRef,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    }));

    const mappedActivity: ActivityLogView[] = activityRows.map((a) => ({
      id: a.id,
      groupId: a.groupId,
      userId: a.userId,
      username: a.username ?? 'System',
      action: a.action,
      createdAt: a.createdAt.toISOString(),
    }));

    const mappedInvitations: GroupInvitationView[] = invitationRows.map((i) => ({
      id: i.id,
      groupId: i.groupId,
      invitedEmail: i.invitedEmail,
      status: i.status as 'pending' | 'accepted',
      createdAt: i.createdAt.toISOString(),
    }));

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      creatorId: row.creatorId,
      invitationCode: row.invitationCode,
      coverImage: row.coverImage,
      coverAttribution: row.coverAttribution ?? null,
      createdAt: row.createdAt.toISOString(),
      goal: {
        id: row.goalId,
        targetAmount: safeTarget,
        currency,
        currencyLocked: contribRows.length > 0,
        deadline: row.deadline,
        category: row.category as GoalCategory,
        contributionType: row.contributionType as ContributionType,
        frequency: row.frequency as ContributionFrequency,
        expectedMembers: row.expectedMembers,
        status: row.status as GoalStatus,
        isPersonal: row.isPersonal,
      },
      myRole: myMembership.role as MemberRole,
      memberCount: members.length,
      totalCollected: calc.totalCollected,
      myContributed: myCalc ? myCalc.contributed : 0,
      myTarget: myCalc ? myCalc.effectiveTarget : calc.equalMemberTarget,
      percentComplete: calc.percentComplete,
      remainingAmount: calc.remainingAmount,
      daysRemaining: calc.daysRemaining,
      isExpired: calc.isExpired,
      members,
      contributions: mappedContributions,
      activityLogs: mappedActivity,
      invitations: mappedInvitations,
    };
  } catch (error) {
    wrapDbError('getGroupDetail', error);
  }
}

export async function getUserContributions(
  userId: number,
  limitCount = 50,
  groupFilterId?: number,
): Promise<ContributionView[]> {
  try {
    const memberships = await db
      .select({ groupId: groupMembers.groupId })
      .from(groupMembers)
      .where(eq(groupMembers.userId, userId));

    const allowedGroupIds = memberships.map((m) => m.groupId);
    if (allowedGroupIds.length === 0) return [];

    if (groupFilterId !== undefined && !allowedGroupIds.includes(groupFilterId)) {
      return [];
    }

    const targetIds = groupFilterId !== undefined ? [groupFilterId] : allowedGroupIds;

    const rows = await db
      .select({
        id: contributions.id,
        groupId: contributions.groupId,
        groupName: groups.name,
        currency: goals.currency,
        memberId: contributions.memberId,
        userId: contributions.userId,
        userUsername: users.username,
        userAvatar: users.avatar,
        memDisplayName: groupMembers.displayName,
        memAvatar: groupMembers.avatar,
        amount: contributions.amount,
        description: contributions.description,
        recordedDate: contributions.recordedDate,
        status: contributions.status,
        paymentRef: contributions.paymentRef,
        createdAt: contributions.createdAt,
        updatedAt: contributions.updatedAt,
      })
      .from(contributions)
      .innerJoin(groups, eq(contributions.groupId, groups.id))
      .innerJoin(goals, eq(goals.groupId, groups.id))
      .leftJoin(users, eq(contributions.userId, users.id))
      .leftJoin(groupMembers, eq(contributions.memberId, groupMembers.id))
      .where(inArray(contributions.groupId, targetIds))
      .orderBy(desc(contributions.recordedDate), desc(contributions.createdAt))
      .limit(limitCount);

    return rows.map((c) => {
      const currency: CurrencyCode = getCurrencyConfig(c.currency).code;
      return {
        id: c.id,
        groupId: c.groupId,
        groupName: c.groupName,
        currency,
        memberId: c.memberId,
        userId: c.userId,
        username: c.userUsername || c.memDisplayName || 'Friend',
        userAvatar: c.userAvatar || c.memAvatar || 'slate',
        amount: roundToCurrencyUnit(Number(c.amount) || 0, currency),
        description: c.description,
        recordedDate: c.recordedDate,
        status: c.status as ContributionStatus,
        paymentRef: c.paymentRef,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };
    });
  } catch (error) {
    wrapDbError('getUserContributions', error);
  }
}

export async function getUserNotifications(userId: number): Promise<NotificationItem[]> {
  try {
    const rows = await db
      .select({
        id: notifications.id,
        userId: notifications.userId,
        groupId: notifications.groupId,
        groupName: groups.name,
        type: notifications.type,
        message: notifications.message,
        readStatus: notifications.readStatus,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .leftJoin(groups, eq(notifications.groupId, groups.id))
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(60);

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      groupId: r.groupId,
      groupName: r.groupName ?? null,
      type: r.type as NotificationType,
      message: r.message,
      readStatus: r.readStatus,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (error) {
    wrapDbError('getUserNotifications', error);
  }
}

export async function recalculateGroupCompletionStatus(groupId: number): Promise<{
  totalCollected: number;
  targetAmount: number;
  percent: number;
  currency: CurrencyCode;
}> {
  const [goalRow] = await db.select().from(goals).where(eq(goals.groupId, groupId)).limit(1);
  if (!goalRow) return { totalCollected: 0, targetAmount: 0, percent: 0, currency: 'INR' };

  const currency: CurrencyCode = getCurrencyConfig(goalRow.currency).code;

  const [sumRow] = await db
    .select({ total: sql<number>`COALESCE(SUM(${contributions.amount}), 0)::double precision` })
    .from(contributions)
    .where(and(eq(contributions.groupId, groupId), sql`${contributions.status} != 'cancelled'`));

  const totalCollected = roundToCurrencyUnit(Number(sumRow?.total) || 0, currency);
  const targetAmount = roundToCurrencyUnit(Number(goalRow.targetAmount) || 0, currency);
  const percent = targetAmount > 0 ? Math.round((totalCollected / targetAmount) * 100) : 0;

  if (goalRow.status !== 'Archived') {
    const nextStatus: GoalStatus = totalCollected + 1e-6 >= targetAmount ? 'Completed' : 'Active';
    if (nextStatus !== goalRow.status) {
      await db.update(goals).set({ status: nextStatus }).where(eq(goals.id, goalRow.id));
    }
  }

  return { totalCollected, targetAmount, percent, currency };
}
