import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { CoverAttribution, NotificationPrefs } from '../shared/types.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  avatar: text('avatar').notNull().default('navy'),
  defaultCurrency: text('default_currency').notNull().default('INR'),
  hasSelectedCurrency: boolean('has_selected_currency').notNull().default(false),
  notificationPrefs: jsonb('notification_prefs')
    .$type<NotificationPrefs>()
    .notNull()
    .default({
      memberJoined: true,
      newContribution: true,
      milestones: true,
      weeklyReminder: true,
      deadlineAlerts: true,
      targetChanges: true,
    }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResets = pgTable(
  'password_resets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('password_resets_user_idx').on(table.userId)],
);

export const groups = pgTable(
  'groups',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    creatorId: integer('creator_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    invitationCode: text('invitation_code').notNull().unique(),
    coverImage: text('cover_image').notNull().default(''),
    coverAttribution: jsonb('cover_attribution').$type<CoverAttribution | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('groups_creator_idx').on(table.creatorId)],
);

export const goals = pgTable(
  'goals',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    targetAmount: doublePrecision('target_amount').notNull(),
    currency: text('currency').notNull().default('INR'),
    deadline: text('deadline').notNull(),
    category: text('category').notNull().default('Travel'),
    contributionType: text('contribution_type').notNull().default('Equal'),
    frequency: text('frequency').notNull().default('Weekly'),
    expectedMembers: integer('expected_members').notNull().default(2),
    status: text('status').notNull().default('Active'),
    isPersonal: boolean('is_personal').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('goals_status_idx').on(table.status)],
);

export const groupMembers = pgTable(
  'group_members',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    // Nullable so owners/admins can add friends by name before they have an account
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    displayName: text('display_name'),
    memberEmail: text('member_email'),
    avatar: text('avatar'),
    role: text('role').notNull().default('member'),
    individualTarget: doublePrecision('individual_target').notNull().default(0),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [
    index('group_members_group_idx').on(table.groupId),
    index('group_members_user_idx').on(table.userId),
  ],
);

export const groupInvitations = pgTable(
  'group_invitations',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    invitedEmail: text('invited_email').notNull(),
    invitedById: integer('invited_by_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('pending'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('group_invitations_group_idx').on(table.groupId)],
);

export const contributions = pgTable(
  'contributions',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    // Linked to group_members.id so contributions by guest friends survive account linking seamlessly
    memberId: integer('member_id').references(() => groupMembers.id, { onDelete: 'set null' }),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    amount: doublePrecision('amount').notNull(),
    description: text('description').notNull().default(''),
    recordedDate: text('recorded_date').notNull(),
    status: text('status').notNull().default('recorded'),
    paymentRef: text('payment_ref'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('contributions_group_idx').on(table.groupId),
    index('contributions_user_idx').on(table.userId),
    index('contributions_member_idx').on(table.memberId),
    index('contributions_date_idx').on(table.recordedDate),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    groupId: integer('group_id').references(() => groups.id, { onDelete: 'set null' }),
    type: text('type').notNull().default('info'),
    message: text('message').notNull(),
    readStatus: boolean('read_status').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)],
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    groupId: integer('group_id')
      .references(() => groups.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('activity_logs_group_idx').on(table.groupId)],
);

export const uploadedImages = pgTable(
  'uploaded_images',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    mimeType: text('mime_type').notNull(),
    dataBase64: text('data_base64').notNull(),
    byteSize: integer('byte_size').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('uploaded_images_user_idx').on(table.userId)],
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  createdGroups: many(groups),
  memberships: many(groupMembers),
  contributions: many(contributions),
  notifications: many(notifications),
  activityLogs: many(activityLogs),
}));

export const groupsRelations = relations(groups, ({ one, many }) => ({
  creator: one(users, { fields: [groups.creatorId], references: [users.id] }),
  goal: one(goals, { fields: [groups.id], references: [goals.groupId] }),
  members: many(groupMembers),
  contributions: many(contributions),
  invitations: many(groupInvitations),
  activityLogs: many(activityLogs),
}));

export const goalsRelations = relations(goals, ({ one }) => ({
  group: one(groups, { fields: [goals.groupId], references: [groups.id] }),
}));

export const groupMembersRelations = relations(groupMembers, ({ one }) => ({
  group: one(groups, { fields: [groupMembers.groupId], references: [groups.id] }),
  user: one(users, { fields: [groupMembers.userId], references: [users.id] }),
}));

export const contributionsRelations = relations(contributions, ({ one }) => ({
  group: one(groups, { fields: [contributions.groupId], references: [groups.id] }),
  member: one(groupMembers, { fields: [contributions.memberId], references: [groupMembers.id] }),
  user: one(users, { fields: [contributions.userId], references: [users.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
  group: one(groups, { fields: [notifications.groupId], references: [groups.id] }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  group: one(groups, { fields: [activityLogs.groupId], references: [groups.id] }),
  user: one(users, { fields: [activityLogs.userId], references: [users.id] }),
}));
