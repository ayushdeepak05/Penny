import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, count, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  contributions,
  goals,
  groupInvitations,
  groupMembers,
  groups,
  notifications,
  passwordResets,
  uploadedImages,
  users,
} from './src/db/schema.ts';
import {
  getGroupDetail,
  getMembership,
  getUserContributions,
  getUserGroupSummaries,
  getUserNotifications,
  logGroupActivity,
  notifyGroupMembers,
  notifyUser,
  recalculateGroupCompletionStatus,
} from './src/db/repository.ts';
import { DEMO_PASSWORD, DEMO_USERS, ensureSeedData } from './src/db/seed.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  clearSessionCookie,
  generateInviteCode,
  generateRandomToken,
  hashPassword,
  hashToken,
  isAllowedCsrfOrigin,
  isSafeAvatarValue,
  isSafeImageUrl,
  sanitizeText,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from './src/lib/security.ts';
import {
  CURRENCY_CODES,
  formatMoney,
  getCurrencyConfig,
  roundToCurrencyUnit,
  type CurrencyCode,
} from './src/shared/currencies.ts';
import {
  DEFAULT_NOTIFICATION_PREFS,
  getCoverForCategory,
  type CoverAttribution,
  type CurrencyTotalSummary,
  type DashboardPayload,
  type GoalCategory,
  type UnsplashPhotoOption,
  type UserProfile,
} from './src/shared/types.ts';
import { calculateSmartGoal, generateSmartInsights } from './src/utils/calculator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const defaultJsonParser = express.json({ limit: '1mb' });
app.use((req, res, next) => {
  if (req.path === '/api/uploads/goal-cover') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

function serializeUser(u: {
  id: number;
  uid: string;
  username: string;
  email: string;
  avatar: string;
  defaultCurrency?: string | null;
  hasSelectedCurrency?: boolean | null;
  hasPassword?: boolean;
  passwordHash?: string | null;
  authProvider?: 'firebase' | 'email';
  notificationPrefs: typeof DEFAULT_NOTIFICATION_PREFS;
  createdAt: Date;
}): UserProfile {
  return {
    id: u.id,
    uid: u.uid,
    username: u.username,
    email: u.email,
    avatar: u.avatar || 'navy',
    defaultCurrency: getCurrencyConfig(u.defaultCurrency).code,
    hasSelectedCurrency: Boolean(u.hasSelectedCurrency),
    hasPassword: u.hasPassword ?? Boolean(u.passwordHash),
    authProvider: u.authProvider ?? (u.uid.startsWith('local:') ? 'email' : 'firebase'),
    notificationPrefs: u.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS,
    createdAt: u.createdAt.toISOString(),
  };
}

const currencySchema = z.enum(CURRENCY_CODES as [CurrencyCode, ...CurrencyCode[]]);

const coverAttributionSchema = z
  .object({
    source: z.enum(['unsplash', 'upload', 'preset']),
    photographerName: z.string().max(120).optional(),
    photographerUrl: z.string().max(400).optional(),
    unsplashUrl: z.string().max(400).optional(),
    downloadLocation: z.string().max(500).optional(),
  })
  .nullable()
  .optional();

const friendInputSchema = z.object({
  name: z.string().trim().min(1, 'Friend name is required').max(60),
  email: z.string().trim().email('Enter a valid email').max(120).optional().or(z.literal('')),
  avatar: z.string().max(300).optional(),
  individualTarget: z.coerce.number().min(0).max(100_000_000).optional(),
});

// Validation schemas
const signupSchema = z.object({
  username: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().email('Enter a valid email address').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  avatar: z.string().max(300).optional(),
  defaultCurrency: currencySchema.optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const demoLoginSchema = z.object({
  email: z.string().trim().email().optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(6, 'Reset code is required'),
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

const updateProfileSchema = z.object({
  username: z.string().trim().min(2).max(60).optional(),
  avatar: z.string().max(300).optional(),
  defaultCurrency: currencySchema.optional(),
  hasSelectedCurrency: z.boolean().optional(),
  notificationPrefs: z
    .object({
      memberJoined: z.boolean(),
      newContribution: z.boolean(),
      milestones: z.boolean(),
      weeklyReminder: z.boolean(),
      deadlineAlerts: z.boolean(),
      targetChanges: z.boolean(),
    })
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Goal name is required').max(80),
  description: z.string().trim().max(400).optional().default(''),
  targetAmount: z.coerce.number().min(1, 'Enter a positive target amount').max(100_000_000),
  currency: currencySchema.optional().default('INR'),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD deadline format'),
  category: z.enum(['Travel', 'Gadgets', 'Education', 'Events', 'Gifts', 'Other']),
  contributionType: z.enum(['Equal', 'Custom']),
  frequency: z.enum(['Daily', 'Weekly', 'Monthly', 'Flexible']),
  expectedMembers: z.coerce.number().int().min(1).max(100).default(2),
  coverImage: z.string().max(500).optional(),
  coverAttribution: coverAttributionSchema,
  invitedEmails: z.array(z.string().trim().email()).max(20).optional().default([]),
  friends: z.array(friendInputSchema).max(30).optional().default([]),
  isPersonal: z.boolean().optional().default(false),
});

const updateGroupSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  coverImage: z.string().max(500).optional(),
  coverAttribution: coverAttributionSchema,
  targetAmount: z.coerce.number().min(1).max(100_000_000).optional(),
  currency: currencySchema.optional(),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  category: z.enum(['Travel', 'Gadgets', 'Education', 'Events', 'Gifts', 'Other']).optional(),
  contributionType: z.enum(['Equal', 'Custom']).optional(),
  frequency: z.enum(['Daily', 'Weekly', 'Monthly', 'Flexible']).optional(),
  expectedMembers: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(['Active', 'Completed', 'Archived']).optional(),
});

const createContributionSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than zero').max(50_000_000),
  description: z.string().trim().max(240).optional().default(''),
  recordedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  memberId: z.coerce.number().int().positive().optional(),
});

const updateContributionSchema = z.object({
  amount: z.coerce.number().positive().max(50_000_000).optional(),
  description: z.string().trim().max(240).optional(),
  recordedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(['recorded', 'verified', 'cancelled']).optional(),
});

const joinGroupSchema = z.object({
  invitationCode: z.string().trim().min(4, 'Enter a valid invitation code').max(32),
});

const inviteEmailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

const updateMemberSchema = z.object({
  role: z.enum(['admin', 'member']).optional(),
  individualTarget: z.coerce.number().min(0).max(100_000_000).optional(),
  displayName: z.string().trim().min(1).max(60).optional(),
  memberEmail: z.string().trim().email().max(120).optional().or(z.literal('')),
  avatar: z.string().max(300).optional(),
});

const linkGuestSchema = z.object({
  targetMemberId: z.coerce.number().int().positive('Select a registered member to link'),
});

// Helper to parse numeric route param safely
function parseId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// ---------------------------------------------------------------------------
// Demo Accounts Public Metadata (no passwords returned)
// ---------------------------------------------------------------------------
app.get('/api/auth/demo-accounts', (_req: Request, res: Response) => {
  res.json({
    accounts: DEMO_USERS.map((u) => ({ email: u.email, username: u.username, avatar: u.avatar })),
  });
});

// ---------------------------------------------------------------------------
// Authentication Routes
// ---------------------------------------------------------------------------
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: serializeUser(req.dbUser!) });
});

app.get('/api/auth/session', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const rawCookies = req.headers.cookie ?? '';
    const hasCookie = rawCookies.includes('penny_session=');
    const hasBearer = Boolean(authHeader?.startsWith('Bearer '));
    if (!hasCookie && !hasBearer) {
      res.json({ user: null });
      return;
    }

    const authReq = req as AuthRequest;
    let passed = false;
    await requireAuth(authReq, res, () => {
      passed = true;
    });
    if (passed && authReq.dbUser && !res.headersSent) {
      res.json({ user: serializeUser(authReq.dbUser) });
    }
  } catch {
    if (!res.headersSent) res.json({ user: null });
  }
});

app.post('/api/auth/google-sync', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: serializeUser(req.dbUser!) });
});

app.post('/api/auth/signup', async (req: Request, res: Response) => {
  if (!isAllowedCsrfOrigin(req)) {
    res.status(403).json({ error: 'Forbidden request origin.' });
    return;
  }
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid signup input.' });
    return;
  }

  try {
    await ensureSeedData();
    const email = parsed.data.email.toLowerCase();
    const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
      return;
    }

    const avatarVal = parsed.data.avatar && isSafeAvatarValue(parsed.data.avatar) ? parsed.data.avatar : 'mint';
    const uid = `local:${generateRandomToken(12)}`;
    const passwordHash = hashPassword(parsed.data.password);

    const chosenCurrency = parsed.data.defaultCurrency ?? 'INR';
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        username: sanitizeText(parsed.data.username, 60),
        passwordHash,
        avatar: avatarVal,
        defaultCurrency: chosenCurrency,
        hasSelectedCurrency: true,
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      })
      .returning();

    // Auto-check if there are pending invitations for this email
    const pendingInvites = await db
      .select()
      .from(groupInvitations)
      .where(and(eq(groupInvitations.invitedEmail, email), eq(groupInvitations.status, 'pending')));

    if (pendingInvites.length > 0) {
      await db.insert(notifications).values(
        pendingInvites.map((inv) => ({
          userId: created.id,
          groupId: inv.groupId,
          type: 'join',
          message: 'You have a pending group savings invitation. Enter the invite code to join.',
          readStatus: false,
        })),
      );
    }

    const token = signSessionToken({ userId: created.id, uid: created.uid, email: created.email });
    setSessionCookie(res, token);
    res.status(201).json({ user: serializeUser(created), token });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Unable to create account right now. Please try again.' });
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  if (!isAllowedCsrfOrigin(req)) {
    res.status(403).json({ error: 'Forbidden request origin.' });
    return;
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login input.' });
    return;
  }

  try {
    await ensureSeedData();
    const email = parsed.data.email.toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken({ userId: user.id, uid: user.uid, email: user.email });
    setSessionCookie(res, token);
    res.json({ user: serializeUser(user), token });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

app.post('/api/auth/demo', async (req: Request, res: Response) => {
  if (!isAllowedCsrfOrigin(req)) {
    res.status(403).json({ error: 'Forbidden request origin.' });
    return;
  }
  const parsed = demoLoginSchema.safeParse(req.body ?? {});
  const requestedEmail = (parsed.success && parsed.data.email ? parsed.data.email : DEMO_USERS[0].email).toLowerCase();
  const allowedDemo = DEMO_USERS.find((d) => d.email === requestedEmail);
  if (!allowedDemo) {
    res.status(400).json({ error: 'Unknown demo account.' });
    return;
  }

  try {
    await ensureSeedData();
    const [user] = await db.select().from(users).where(eq(users.email, allowedDemo.email)).limit(1);
    if (!user) {
      // Edge case: seed ran partially — retry hash check or report unavailable
      const [created] = await db
        .insert(users)
        .values({
          uid: `local:demo-${allowedDemo.email.split('@')[0]}`,
          username: allowedDemo.username,
          email: allowedDemo.email,
          passwordHash: hashPassword(DEMO_PASSWORD),
          avatar: allowedDemo.avatar,
          notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        })
        .onConflictDoNothing()
        .returning();
      const targetUser = created ?? (await db.select().from(users).where(eq(users.email, allowedDemo.email)).limit(1))[0];
      const token = signSessionToken({ userId: targetUser.id, uid: targetUser.uid, email: targetUser.email });
      setSessionCookie(res, token);
      res.json({ user: serializeUser(targetUser), token });
      return;
    }

    const token = signSessionToken({ userId: user.id, uid: user.uid, email: user.email });
    setSessionCookie(res, token);
    res.json({ user: serializeUser(user), token });
  } catch (error) {
    console.error('Demo login error:', error);
    res.status(500).json({ error: 'Unable to open demo session right now.' });
  }
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter a valid email.' });
    return;
  }

  try {
    await ensureSeedData();
    const email = parsed.data.email.toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user) {
      // Do not leak account existence
      res.json({
        message: 'If an account matches that email, a reset code has been prepared.',
      });
      return;
    }

    const rawCode = generateInviteCode('RST').replace('-', '');
    const tokenHash = hashToken(rawCode);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await db.insert(passwordResets).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    res.json({
      message:
        'A one-time password reset code has been created (valid for 30 minutes). Email delivery is not configured in preview mode.',
      previewResetCode: rawCode,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid reset input.' });
    return;
  }

  try {
    const cleanCode = parsed.data.token.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const tokenHash = hashToken(cleanCode);
    const now = new Date();

    const [resetRow] = await db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.tokenHash, tokenHash),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, now),
        ),
      )
      .limit(1);

    if (!resetRow) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword) })
      .where(eq(users.id, resetRow.userId));

    await db
      .update(passwordResets)
      .set({ usedAt: now })
      .where(eq(passwordResets.id, resetRow.id));

    res.json({ message: 'Your password has been updated. You can now sign in.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Unable to reset password right now.' });
  }
});

// ---------------------------------------------------------------------------
// Profile & Preferences
// ---------------------------------------------------------------------------
app.patch('/api/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const updates: Partial<typeof users.$inferInsert> = {};
    if (parsed.data.username !== undefined) {
      updates.username = sanitizeText(parsed.data.username, 60);
    }
    if (parsed.data.avatar !== undefined) {
      if (!isSafeAvatarValue(parsed.data.avatar)) {
        res.status(400).json({ error: 'Avatar must be a preset colour or an http/https URL.' });
        return;
      }
      updates.avatar = parsed.data.avatar;
    }
    if (parsed.data.notificationPrefs !== undefined) {
      updates.notificationPrefs = parsed.data.notificationPrefs;
    }
    if (parsed.data.defaultCurrency !== undefined) {
      updates.defaultCurrency = parsed.data.defaultCurrency;
      updates.hasSelectedCurrency = true;
    }
    if (parsed.data.hasSelectedCurrency !== undefined) {
      updates.hasSelectedCurrency = parsed.data.hasSelectedCurrency;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();

    res.json({ user: serializeUser(updated) });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

app.post('/api/profile/password', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!row) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    if (row.passwordHash) {
      if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, row.passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword) })
      .where(eq(users.id, userId));

    res.json({ message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

// ---------------------------------------------------------------------------
// Dashboard & Analytics
// ---------------------------------------------------------------------------
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.dbUser!;
    const [groupList, recentContributions, unreadRows] = await Promise.all([
      getUserGroupSummaries(user.id),
      getUserContributions(user.id, 10),
      db
        .select({ value: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, user.id), eq(notifications.readStatus, false))),
    ]);

    const nonArchived = groupList.filter((g) => g.goal.status !== 'Archived');
    const detailRows = (
      await Promise.all(nonArchived.map((g) => getGroupDetail(g.id, user.id)))
    ).filter((d): d is NonNullable<typeof d> => d !== null);

    const smartInsights = generateSmartInsights(
      detailRows.map((d) => {
        const myMember = d.members.find((m) => m.userId === user.id);
        return {
          id: d.id,
          name: d.name,
          myUserId: myMember?.id ?? user.id,
          currency: d.goal.currency,
          calc: calculateSmartGoal({
            targetAmount: d.goal.targetAmount,
            deadline: d.goal.deadline,
            createdAt: d.createdAt.slice(0, 10),
            contributionType: d.goal.contributionType,
            expectedMembers: d.goal.expectedMembers,
            currency: d.goal.currency,
            members: d.members.map((m) => ({
              userId: m.id,
              username: m.username,
              individualTarget: m.individualTarget,
              contributed: m.contributed,
            })),
          }),
        };
      }),
    ).slice(0, 3);

    // Aggregate totals STRICTLY per currency — never sum or convert across currencies.
    const byCurrency = new Map<CurrencyCode, CurrencyTotalSummary>();
    for (const g of nonArchived) {
      const code = g.goal.currency;
      const existing = byCurrency.get(code) ?? {
        currency: code,
        totalSaved: 0,
        totalTarget: 0,
        totalMyContributed: 0,
        goalCount: 0,
        progressPercent: 0,
      };
      existing.totalSaved = roundToCurrencyUnit(existing.totalSaved + g.totalCollected, code);
      existing.totalTarget = roundToCurrencyUnit(existing.totalTarget + g.goal.targetAmount, code);
      existing.totalMyContributed = roundToCurrencyUnit(existing.totalMyContributed + g.myContributed, code);
      existing.goalCount += 1;
      byCurrency.set(code, existing);
    }

    const currencyTotals: CurrencyTotalSummary[] = Array.from(byCurrency.values())
      .map((entry) => ({
        ...entry,
        progressPercent:
          entry.totalTarget > 0
            ? Math.min(100, Math.round((entry.totalSaved / entry.totalTarget) * 1000) / 10)
            : 0,
      }))
      .sort((a, b) => b.totalTarget - a.totalTarget);

    const userDefaultCurrency = (
      CURRENCY_CODES.includes((user.defaultCurrency ?? 'INR') as CurrencyCode)
        ? user.defaultCurrency
        : 'INR'
    ) as CurrencyCode;

    const primaryEntry =
      currencyTotals.find((c) => c.currency === userDefaultCurrency) ?? currencyTotals[0];

    const primaryCurrency: CurrencyCode = primaryEntry?.currency ?? userDefaultCurrency;
    const totalGroupSavings = primaryEntry?.totalSaved ?? 0;
    const totalTargetAmount = primaryEntry?.totalTarget ?? 0;
    const totalMyContributed = primaryEntry?.totalMyContributed ?? 0;
    const activeGoalsCount = nonArchived.filter((g) => g.goal.status === 'Active').length;
    const completedGoalsCount = nonArchived.filter((g) => g.goal.status === 'Completed').length;
    const overallProgressPercent = primaryEntry?.progressPercent ?? 0;

    const payload: DashboardPayload = {
      user: serializeUser(user),
      groups: groupList,
      recentContributions,
      unreadNotifications: Number(unreadRows[0]?.value ?? 0),
      smartInsights,
      stats: {
        primaryCurrency,
        totalGroupSavings,
        totalTargetAmount,
        totalMyContributed,
        activeGoalsCount,
        completedGoalsCount,
        overallProgressPercent,
        currencyTotals,
      },
    };

    res.json(payload);
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Unable to load dashboard data.' });
  }
});

app.get('/api/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.dbUser!;
    const summaries = await getUserGroupSummaries(user.id);
    const activeGroups = summaries.filter((g) => g.goal.status !== 'Archived');
    const details = (
      await Promise.all(activeGroups.map((g) => getGroupDetail(g.id, user.id)))
    ).filter((d): d is NonNullable<typeof d> => d !== null);

    res.json({ groups: details });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Unable to load analytics.' });
  }
});

// ---------------------------------------------------------------------------
// Groups & Goals
// ---------------------------------------------------------------------------
app.get('/api/groups', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const list = await getUserGroupSummaries(req.dbUser!.id);
    res.json({ groups: list });
  } catch (error) {
    console.error('Groups list error:', error);
    res.status(500).json({ error: 'Unable to load groups.' });
  }
});

app.post('/api/groups', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid goal data.' });
    return;
  }

  try {
    const user = req.dbUser!;
    const data = parsed.data;
    const coverImage =
      data.coverImage && isSafeImageUrl(data.coverImage)
        ? data.coverImage
        : getCoverForCategory(data.category as GoalCategory);

    const currency: CurrencyCode = getCurrencyConfig(data.currency).code;
    const roundedTarget = roundToCurrencyUnit(data.targetAmount, currency);
    const minTarget = getCurrencyConfig(currency).minTarget;
    if (roundedTarget < minTarget) {
      res.status(400).json({ error: `Minimum goal target is ${formatMoney(minTarget, currency)}.` });
      return;
    }

    const coverAttribution: CoverAttribution | null = data.coverAttribution
      ? {
          source: data.coverAttribution.source,
          photographerName: data.coverAttribution.photographerName
            ? sanitizeText(data.coverAttribution.photographerName, 120)
            : undefined,
          photographerUrl: data.coverAttribution.photographerUrl,
          unsplashUrl: data.coverAttribution.unsplashUrl,
          downloadLocation: data.coverAttribution.downloadLocation,
        }
      : null;

    const isPersonal = Boolean(data.isPersonal);
    const friendList = isPersonal ? [] : data.friends ?? [];
    const totalMemberCount = Math.max(
      1,
      isPersonal ? 1 : Math.max(data.expectedMembers, 1 + friendList.length),
    );
    const effectiveType = isPersonal ? 'Equal' : data.contributionType;
    const prefix = isPersonal ? 'SOLO' : 'PNY';

    // Ensure unique invite code
    let inviteCode = generateInviteCode(prefix);
    for (let attempt = 0; attempt < 5; attempt++) {
      const [dup] = await db
        .select({ id: groups.id })
        .from(groups)
        .where(eq(groups.invitationCode, inviteCode))
        .limit(1);
      if (!dup) break;
      inviteCode = generateInviteCode(prefix);
    }

    const [createdGroup] = await db
      .insert(groups)
      .values({
        name: sanitizeText(data.name, 80),
        description: sanitizeText(data.description, 400),
        creatorId: user.id,
        invitationCode: inviteCode,
        coverImage,
        coverAttribution,
      })
      .returning();

    await db.insert(goals).values({
      groupId: createdGroup.id,
      targetAmount: roundedTarget,
      currency,
      deadline: data.deadline,
      category: data.category,
      contributionType: effectiveType,
      frequency: data.frequency,
      expectedMembers: totalMemberCount,
      status: 'Active',
      isPersonal,
    });

    const initialTarget =
      isPersonal || effectiveType === 'Equal'
        ? roundToCurrencyUnit(roundedTarget / totalMemberCount, currency)
        : roundedTarget;

    await db.insert(groupMembers).values({
      groupId: createdGroup.id,
      userId: user.id,
      role: 'owner',
      individualTarget: initialTarget,
    });

    // Add guest friends created by name during setup
    if (!isPersonal && friendList.length > 0) {
      await db.insert(groupMembers).values(
        friendList.map((f) => ({
          groupId: createdGroup.id,
          userId: null,
          displayName: sanitizeText(f.name, 60),
          memberEmail: f.email ? f.email.toLowerCase() : null,
          avatar: f.avatar && isSafeAvatarValue(f.avatar) ? f.avatar : 'slate',
          role: 'member',
          individualTarget:
            effectiveType === 'Custom'
              ? roundToCurrencyUnit(f.individualTarget ?? 0, currency)
              : initialTarget,
        })),
      );
    }

    if (!isPersonal) {
      const cleanEmails = Array.from(new Set(data.invitedEmails.map((e) => e.toLowerCase())));
      if (cleanEmails.length > 0) {
        await db.insert(groupInvitations).values(
          cleanEmails.map((email) => ({
            groupId: createdGroup.id,
            invitedEmail: email,
            invitedById: user.id,
            status: 'pending',
          })),
        );
      }
    }

    await logGroupActivity(
      createdGroup.id,
      user.id,
      isPersonal
        ? `Created personal piggy bank "${createdGroup.name}" with target ${formatMoney(roundedTarget, currency)}`
        : `Created savings goal "${createdGroup.name}" with target ${formatMoney(roundedTarget, currency)} (${effectiveType} split)`,
    );

    const detail = await getGroupDetail(createdGroup.id, user.id);
    res.status(201).json({ group: detail });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ error: 'Unable to create savings goal.' });
  }
});

app.post('/api/groups/join', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = joinGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid invitation code.' });
    return;
  }

  try {
    const user = req.dbUser!;
    const code = parsed.data.invitationCode.toUpperCase().trim();
    const [groupRow] = await db
      .select()
      .from(groups)
      .where(sql`UPPER(${groups.invitationCode}) = ${code}`)
      .limit(1);

    if (!groupRow) {
      res.status(404).json({ error: 'No savings group found with that invitation code.' });
      return;
    }

    const existing = await getMembership(groupRow.id, user.id);
    if (existing) {
      const detail = await getGroupDetail(groupRow.id, user.id);
      res.json({ group: detail, alreadyMember: true });
      return;
    }

    const [goalRow] = await db
      .select()
      .from(goals)
      .where(eq(goals.groupId, groupRow.id))
      .limit(1);

    if (goalRow?.isPersonal) {
      res.status(404).json({ error: 'No savings group found with that invitation code.' });
      return;
    }

    const [{ value: memberCount }] = await db
      .select({ value: count() })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, groupRow.id));

    const defaultTarget =
      goalRow && goalRow.contributionType === 'Equal'
        ? Math.round(goalRow.targetAmount / (Number(memberCount) + 1))
        : 0;

    await db.insert(groupMembers).values({
      groupId: groupRow.id,
      userId: user.id,
      role: 'member',
      individualTarget: defaultTarget,
    });

    // Update pending email invitation if matching
    await db
      .update(groupInvitations)
      .set({ status: 'accepted' })
      .where(
        and(
          eq(groupInvitations.groupId, groupRow.id),
          eq(groupInvitations.invitedEmail, user.email.toLowerCase()),
        ),
      );

    await logGroupActivity(groupRow.id, user.id, `${user.username} joined the group using code ${code}`);
    await notifyGroupMembers(
      groupRow.id,
      user.id,
      'join',
      `${user.username} joined ${groupRow.name}.`,
      'memberJoined',
    );

    const detail = await getGroupDetail(groupRow.id, user.id);
    res.status(201).json({ group: detail });
  } catch (error) {
    console.error('Join group error:', error);
    res.status(500).json({ error: 'Unable to join savings group.' });
  }
});

app.get('/api/groups/:groupId', requireAuth, async (req: AuthRequest, res: Response) => {
  const groupId = parseId(String(req.params.groupId));
  if (!groupId) {
    res.status(400).json({ error: 'Invalid group ID.' });
    return;
  }

  try {
    const detail = await getGroupDetail(groupId, req.dbUser!.id);
    if (!detail) {
      res.status(404).json({ error: 'Savings group not found or access denied.' });
      return;
    }
    res.json({ group: detail });
  } catch (error) {
    console.error('Get group detail error:', error);
    res.status(500).json({ error: 'Unable to load group details.' });
  }
});

app.patch('/api/groups/:groupId', requireAuth, async (req: AuthRequest, res: Response) => {
  const groupId = parseId(String(req.params.groupId));
  if (!groupId) {
    res.status(400).json({ error: 'Invalid group ID.' });
    return;
  }

  const parsed = updateGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
    return;
  }

  try {
    const user = req.dbUser!;
    const membership = await getMembership(groupId, user.id);
    if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
      res.status(403).json({ error: 'Only group owners or admins can update goal settings.' });
      return;
    }

    const [existingGoal] = await db.select().from(goals).where(eq(goals.groupId, groupId)).limit(1);
    const activeCurrency: CurrencyCode = getCurrencyConfig(existingGoal?.currency).code;

    const data = parsed.data;
    const groupUpdates: Partial<typeof groups.$inferInsert> = {};
    const goalUpdates: Partial<typeof goals.$inferInsert> = {};
    const changes: string[] = [];

    if (data.currency !== undefined && existingGoal && data.currency !== activeCurrency) {
      const [{ value: contribCount }] = await db
        .select({ value: count() })
        .from(contributions)
        .where(eq(contributions.groupId, groupId));
      if (Number(contribCount) > 0) {
        res.status(409).json({
          error: 'Goal currency is locked after the first contribution has been recorded.',
        });
        return;
      }
      goalUpdates.currency = data.currency;
      changes.push(`changed currency to ${data.currency}`);
    }

    const nextCurrency: CurrencyCode = (goalUpdates.currency as CurrencyCode) ?? activeCurrency;

    if (data.name !== undefined) {
      groupUpdates.name = sanitizeText(data.name, 80);
      changes.push(`renamed goal to "${groupUpdates.name}"`);
    }
    if (data.description !== undefined) {
      groupUpdates.description = sanitizeText(data.description, 400);
    }
    if (data.coverImage !== undefined && isSafeImageUrl(data.coverImage)) {
      groupUpdates.coverImage = data.coverImage;
    }
    if (data.coverAttribution !== undefined) {
      groupUpdates.coverAttribution = data.coverAttribution
        ? {
            source: data.coverAttribution.source,
            photographerName: data.coverAttribution.photographerName
              ? sanitizeText(data.coverAttribution.photographerName, 120)
              : undefined,
            photographerUrl: data.coverAttribution.photographerUrl,
            unsplashUrl: data.coverAttribution.unsplashUrl,
            downloadLocation: data.coverAttribution.downloadLocation,
          }
        : null;
    }

    if (data.targetAmount !== undefined) {
      const rounded = roundToCurrencyUnit(data.targetAmount, nextCurrency);
      goalUpdates.targetAmount = rounded;
      changes.push(`updated target to ${formatMoney(rounded, nextCurrency)}`);
    }
    if (data.deadline !== undefined) {
      goalUpdates.deadline = data.deadline;
      changes.push(`changed deadline to ${data.deadline}`);
    }
    if (data.category !== undefined) {
      goalUpdates.category = data.category;
    }
    if (data.contributionType !== undefined) {
      goalUpdates.contributionType = data.contributionType;
      changes.push(`switched split mode to ${data.contributionType}`);
    }
    if (data.frequency !== undefined) {
      goalUpdates.frequency = data.frequency;
    }
    if (data.expectedMembers !== undefined) {
      goalUpdates.expectedMembers = data.expectedMembers;
    }
    if (data.status !== undefined) {
      goalUpdates.status = data.status;
      changes.push(`set status to ${data.status}`);
    }

    if (Object.keys(groupUpdates).length > 0) {
      await db.update(groups).set(groupUpdates).where(eq(groups.id, groupId));
    }
    if (Object.keys(goalUpdates).length > 0) {
      await db.update(goals).set(goalUpdates).where(eq(goals.groupId, groupId));
    }

    if (changes.length > 0) {
      await logGroupActivity(groupId, user.id, `${user.username} ${changes.join(', ')}`);
      if (data.targetAmount !== undefined || data.deadline !== undefined || data.contributionType !== undefined) {
        await notifyGroupMembers(
          groupId,
          user.id,
          'target_change',
          `${user.username} ${changes.join(', ')}.`,
          'targetChanges',
        );
      }
    }

    const detail = await getGroupDetail(groupId, user.id);
    res.json({ group: detail });
  } catch (error) {
    console.error('Update group error:', error);
    res.status(500).json({ error: 'Unable to update group settings.' });
  }
});

app.post('/api/groups/:groupId/invitations', requireAuth, async (req: AuthRequest, res: Response) => {
  const groupId = parseId(String(req.params.groupId));
  if (!groupId) {
    res.status(400).json({ error: 'Invalid group ID.' });
    return;
  }
  const parsed = inviteEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid email.' });
    return;
  }

  try {
    const user = req.dbUser!;
    const membership = await getMembership(groupId, user.id);
    if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
      res.status(403).json({ error: 'Only owners or admins can send invitations.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const [groupRow] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    if (!groupRow) {
      res.status(404).json({ error: 'Group not found.' });
      return;
    }
    const [goalRow] = await db.select().from(goals).where(eq(goals.groupId, groupId)).limit(1);
    if (goalRow?.isPersonal) {
      res.status(400).json({ error: 'Personal piggy banks are private and cannot invite members.' });
      return;
    }

    await db.insert(groupInvitations).values({
      groupId,
      invitedEmail: email,
      invitedById: user.id,
      status: 'pending',
    });

    // If invitee already has a Penny account, notify them in-app
    const [existingUser] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existingUser) {
      await notifyUser(
        existingUser.id,
        groupId,
        'join',
        `${user.username} invited you to join "${groupRow.name}". Use code ${groupRow.invitationCode} to join.`,
        'memberJoined',
      );
    }

    await logGroupActivity(groupId, user.id, `${user.username} invited ${email} to join`);

    const detail = await getGroupDetail(groupId, user.id);
    res.status(201).json({ group: detail });
  } catch (error) {
    console.error('Invite email error:', error);
    res.status(500).json({ error: 'Unable to send invitation.' });
  }
});

app.patch(
  '/api/groups/:groupId/members/:memberUserId',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const groupId = parseId(String(req.params.groupId));
    const memberUserId = parseId(String(req.params.memberUserId));
    if (!groupId || !memberUserId) {
      res.status(400).json({ error: 'Invalid group or member ID.' });
      return;
    }

    const parsed = updateMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid member update.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const myMem = await getMembership(groupId, user.id);
      if (!myMem) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const targetMem = await getMembership(groupId, memberUserId);
      if (!targetMem) {
        res.status(404).json({ error: 'Member not found in this group.' });
        return;
      }

      const isSelf = memberUserId === user.id;
      const isOwner = myMem.role === 'owner';
      const isAdmin = myMem.role === 'admin';

      if (parsed.data.role !== undefined) {
        if (!isOwner) {
          res.status(403).json({ error: 'Only the group owner can assign admin roles.' });
          return;
        }
        if (targetMem.role === 'owner') {
          res.status(400).json({ error: 'Cannot change the owner role.' });
          return;
        }
        await db
          .update(groupMembers)
          .set({ role: parsed.data.role })
          .where(eq(groupMembers.id, targetMem.id));

        const [targetUser] = await db
          .select({ username: users.username })
          .from(users)
          .where(eq(users.id, memberUserId))
          .limit(1);
        await logGroupActivity(
          groupId,
          user.id,
          `${user.username} changed ${targetUser?.username ?? 'member'}'s role to ${parsed.data.role}`,
        );
      }

      if (parsed.data.individualTarget !== undefined) {
        if (!isSelf && !isOwner && !isAdmin) {
          res.status(403).json({ error: 'Only admins or the member can update this target.' });
          return;
        }
        await db
          .update(groupMembers)
          .set({ individualTarget: parsed.data.individualTarget })
          .where(eq(groupMembers.id, targetMem.id));

        const [goalRow] = await db
          .select({ currency: goals.currency })
          .from(goals)
          .where(eq(goals.groupId, groupId))
          .limit(1);
        const goalCur = getCurrencyConfig(goalRow?.currency).code;
        const formattedTarget = formatMoney(parsed.data.individualTarget, goalCur);

        const [targetUser] = await db
          .select({ username: users.username })
          .from(users)
          .where(eq(users.id, memberUserId))
          .limit(1);
        await logGroupActivity(
          groupId,
          user.id,
          `${user.username} set ${targetUser?.username ?? 'member'}'s target to ${formattedTarget}`,
        );
        await notifyGroupMembers(
          groupId,
          user.id,
          'target_change',
          `${user.username} updated ${targetUser?.username ?? 'a member'}'s contribution target to ${formattedTarget}.`,
          'targetChanges',
        );
      }

      const detail = await getGroupDetail(groupId, user.id);
      res.json({ group: detail });
    } catch (error) {
      console.error('Update member error:', error);
      res.status(500).json({ error: 'Unable to update member.' });
    }
  },
);

app.delete(
  '/api/groups/:groupId/members/:memberUserId',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const groupId = parseId(String(req.params.groupId));
    const memberUserId = parseId(String(req.params.memberUserId));
    if (!groupId || !memberUserId) {
      res.status(400).json({ error: 'Invalid group or member ID.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const myMem = await getMembership(groupId, user.id);
      if (!myMem) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const targetMem = await getMembership(groupId, memberUserId);
      if (!targetMem) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }

      const isSelf = memberUserId === user.id;
      const isPrivileged = myMem.role === 'owner' || myMem.role === 'admin';
      if (!isSelf && !isPrivileged) {
        res.status(403).json({ error: 'You do not have permission to remove this member.' });
        return;
      }

      if (targetMem.role === 'owner') {
        if (!isSelf) {
          res.status(403).json({
            error: 'Only the group owner can leave or delete the group.',
          });
          return;
        }
        const [{ value: memberTotal }] = await db
          .select({ value: count() })
          .from(groupMembers)
          .where(eq(groupMembers.groupId, groupId));
        if (Number(memberTotal) > 1) {
          res.status(400).json({
            error: 'Group owner cannot leave while other members remain. Archive or delete the group instead.',
          });
          return;
        }
      }

      const [targetUser] = await db
        .select({ username: users.username })
        .from(users)
        .where(eq(users.id, memberUserId))
        .limit(1);

      await db.delete(groupMembers).where(eq(groupMembers.id, targetMem.id));
      await logGroupActivity(
        groupId,
        user.id,
        isSelf
          ? `${user.username} left the group`
          : `${user.username} removed ${targetUser?.username ?? 'member'} from the group`,
      );

      if (isSelf) {
        res.json({ leftGroup: true });
        return;
      }
      const detail = await getGroupDetail(groupId, user.id);
      res.json({ group: detail });
    } catch (error) {
      console.error('Remove member error:', error);
      res.status(500).json({ error: 'Unable to remove member.' });
    }
  },
);

// Add a friend without an account (owner/admin only)
app.post('/api/groups/:groupId/guests', requireAuth, async (req: AuthRequest, res: Response) => {
  const groupId = parseId(String(req.params.groupId));
  if (!groupId) {
    res.status(400).json({ error: 'Invalid group ID.' });
    return;
  }
  const parsed = friendInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid friend details.' });
    return;
  }

  try {
    const user = req.dbUser!;
    const myMem = await getMembership(groupId, user.id);
    if (!myMem || (myMem.role !== 'owner' && myMem.role !== 'admin')) {
      res.status(403).json({ error: 'Only owners or admins can add friends without an account.' });
      return;
    }

    const [goalRow] = await db.select().from(goals).where(eq(goals.groupId, groupId)).limit(1);
    if (!goalRow || goalRow.isPersonal) {
      res.status(400).json({ error: 'Friends cannot be added to a private personal bank.' });
      return;
    }

    const currency: CurrencyCode = getCurrencyConfig(goalRow.currency).code;
    const targetVal = roundToCurrencyUnit(parsed.data.individualTarget ?? 0, currency);

    await db.insert(groupMembers).values({
      groupId,
      userId: null,
      displayName: sanitizeText(parsed.data.name, 60),
      memberEmail: parsed.data.email ? parsed.data.email.toLowerCase() : null,
      avatar: parsed.data.avatar && isSafeAvatarValue(parsed.data.avatar) ? parsed.data.avatar : 'slate',
      role: 'member',
      individualTarget: targetVal,
    });

    await logGroupActivity(
      groupId,
      user.id,
      `${user.username} added friend "${sanitizeText(parsed.data.name, 60)}" to the group`,
    );

    const detail = await getGroupDetail(groupId, user.id);
    res.status(201).json({ group: detail });
  } catch (error) {
    console.error('Add guest friend error:', error);
    res.status(500).json({ error: 'Unable to add friend right now.' });
  }
});

// Edit any member (guest or registered) by group_members.id
app.patch(
  '/api/groups/:groupId/members-by-id/:memberId',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const groupId = parseId(String(req.params.groupId));
    const memberId = parseId(String(req.params.memberId));
    if (!groupId || !memberId) {
      res.status(400).json({ error: 'Invalid group or member ID.' });
      return;
    }

    const parsed = updateMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid member update.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const myMem = await getMembership(groupId, user.id);
      if (!myMem) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const [targetMem] = await db
        .select()
        .from(groupMembers)
        .where(and(eq(groupMembers.id, memberId), eq(groupMembers.groupId, groupId)))
        .limit(1);

      if (!targetMem) {
        res.status(404).json({ error: 'Member not found in this group.' });
        return;
      }

      const isSelf = targetMem.userId === user.id;
      const isOwner = myMem.role === 'owner';
      const isAdmin = myMem.role === 'admin';
      const isGuest = targetMem.userId === null;

      if (isGuest && !isOwner && !isAdmin) {
        res.status(403).json({ error: 'Only owners or admins can edit guest friends.' });
        return;
      }

      const [goalRow] = await db.select().from(goals).where(eq(goals.groupId, groupId)).limit(1);
      const currency: CurrencyCode = getCurrencyConfig(goalRow?.currency).code;

      const updates: Partial<typeof groupMembers.$inferInsert> = {};

      if (parsed.data.role !== undefined && !isGuest) {
        if (!isOwner) {
          res.status(403).json({ error: 'Only the group owner can assign admin roles.' });
          return;
        }
        if (targetMem.role === 'owner') {
          res.status(400).json({ error: 'Cannot change the owner role.' });
          return;
        }
        updates.role = parsed.data.role;
      }

      if (parsed.data.individualTarget !== undefined) {
        if (!isSelf && !isOwner && !isAdmin) {
          res.status(403).json({ error: 'Only admins or the member can update this share.' });
          return;
        }
        updates.individualTarget = roundToCurrencyUnit(parsed.data.individualTarget, currency);
      }

      if (isGuest) {
        if (parsed.data.displayName !== undefined) {
          updates.displayName = sanitizeText(parsed.data.displayName, 60);
        }
        if (parsed.data.memberEmail !== undefined) {
          updates.memberEmail = parsed.data.memberEmail
            ? parsed.data.memberEmail.toLowerCase()
            : null;
        }
        if (parsed.data.avatar !== undefined && isSafeAvatarValue(parsed.data.avatar)) {
          updates.avatar = parsed.data.avatar;
        }
      }

      if (Object.keys(updates).length > 0) {
        await db.update(groupMembers).set(updates).where(eq(groupMembers.id, memberId));
        await logGroupActivity(
          groupId,
          user.id,
          `${user.username} updated member "${updates.displayName ?? targetMem.displayName ?? 'member'}"`,
        );
      }

      const detail = await getGroupDetail(groupId, user.id);
      res.json({ group: detail });
    } catch (error) {
      console.error('Update member by id error:', error);
      res.status(500).json({ error: 'Unable to update member.' });
    }
  },
);

// Remove guest or registered member by group_members.id
app.delete(
  '/api/groups/:groupId/members-by-id/:memberId',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const groupId = parseId(String(req.params.groupId));
    const memberId = parseId(String(req.params.memberId));
    if (!groupId || !memberId) {
      res.status(400).json({ error: 'Invalid group or member ID.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const myMem = await getMembership(groupId, user.id);
      if (!myMem) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const [targetMem] = await db
        .select()
        .from(groupMembers)
        .where(and(eq(groupMembers.id, memberId), eq(groupMembers.groupId, groupId)))
        .limit(1);

      if (!targetMem) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }

      const isSelf = targetMem.userId === user.id;
      const isPrivileged = myMem.role === 'owner' || myMem.role === 'admin';
      if (!isSelf && !isPrivileged) {
        res.status(403).json({ error: 'Only owners or admins can remove this member.' });
        return;
      }

      if (targetMem.role === 'owner') {
        if (!isSelf) {
          res.status(403).json({
            error: 'Only the group owner can leave or delete the group.',
          });
          return;
        }
        const [{ value: memberTotal }] = await db
          .select({ value: count() })
          .from(groupMembers)
          .where(eq(groupMembers.groupId, groupId));
        if (Number(memberTotal) > 1) {
          res.status(400).json({
            error: 'Group owner cannot leave while other members remain. Delete the group instead.',
          });
          return;
        }
      }

      await db.delete(groupMembers).where(eq(groupMembers.id, memberId));
      await logGroupActivity(
        groupId,
        user.id,
        isSelf
          ? `${user.username} left the group`
          : `${user.username} removed "${targetMem.displayName ?? 'member'}" from the group`,
      );

      if (isSelf) {
        res.json({ leftGroup: true });
        return;
      }
      const detail = await getGroupDetail(groupId, user.id);
      res.json({ group: detail });
    } catch (error) {
      console.error('Remove member by id error:', error);
      res.status(500).json({ error: 'Unable to remove member.' });
    }
  },
);

// Link a guest friend row to a joined account member without losing any contributions
app.post(
  '/api/groups/:groupId/members-by-id/:memberId/link',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const groupId = parseId(String(req.params.groupId));
    const guestMemberId = parseId(String(req.params.memberId));
    if (!groupId || !guestMemberId) {
      res.status(400).json({ error: 'Invalid group or member ID.' });
      return;
    }

    const parsed = linkGuestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Select a valid member.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const myMem = await getMembership(groupId, user.id);
      if (!myMem || (myMem.role !== 'owner' && myMem.role !== 'admin')) {
        res.status(403).json({ error: 'Only owners or admins can link guest friends.' });
        return;
      }

      const [guestMem] = await db
        .select()
        .from(groupMembers)
        .where(and(eq(groupMembers.id, guestMemberId), eq(groupMembers.groupId, groupId)))
        .limit(1);

      if (!guestMem || guestMem.userId !== null) {
        res.status(400).json({ error: 'Only unlinked guest friends can be linked.' });
        return;
      }

      const [targetMem] = await db
        .select()
        .from(groupMembers)
        .where(
          and(
            eq(groupMembers.id, parsed.data.targetMemberId),
            eq(groupMembers.groupId, groupId),
          ),
        )
        .limit(1);

      if (!targetMem || targetMem.userId === null) {
        res.status(400).json({ error: 'Target must be a registered member who joined this group.' });
        return;
      }

      // Atomically transfer all guest contributions, carry over custom target, and remove guest row
      await db.transaction(async (tx) => {
        await tx
          .update(contributions)
          .set({ memberId: targetMem.id, userId: targetMem.userId })
          .where(
            and(eq(contributions.groupId, groupId), eq(contributions.memberId, guestMem.id)),
          );

        if (targetMem.individualTarget === 0 && guestMem.individualTarget > 0) {
          await tx
            .update(groupMembers)
            .set({ individualTarget: guestMem.individualTarget })
            .where(eq(groupMembers.id, targetMem.id));
        }

        await tx.delete(groupMembers).where(eq(groupMembers.id, guestMem.id));
      });

      const [linkedUser] = await db
        .select({ username: users.username })
        .from(users)
        .where(eq(users.id, targetMem.userId))
        .limit(1);

      await logGroupActivity(
        groupId,
        user.id,
        `${user.username} linked guest "${guestMem.displayName ?? 'Friend'}" to ${linkedUser?.username ?? 'member'} (contributions preserved)`,
      );

      const detail = await getGroupDetail(groupId, user.id);
      res.json({ group: detail });
    } catch (error) {
      console.error('Link guest error:', error);
      res.status(500).json({ error: 'Unable to link guest friend right now.' });
    }
  },
);

app.delete('/api/groups/:groupId', requireAuth, async (req: AuthRequest, res: Response) => {
  const groupId = parseId(String(req.params.groupId));
  if (!groupId) {
    res.status(400).json({ error: 'Invalid group ID.' });
    return;
  }

  try {
    const user = req.dbUser!;
    const myMem = await getMembership(groupId, user.id);
    if (!myMem || myMem.role !== 'owner') {
      res.status(403).json({ error: 'Only the group owner can delete this group.' });
      return;
    }

    await db.delete(groups).where(eq(groups.id, groupId));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete group error:', error);
    res.status(500).json({ error: 'Unable to delete group.' });
  }
});

// ---------------------------------------------------------------------------
// Contributions
// ---------------------------------------------------------------------------
app.get('/api/contributions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rawGroupId = req.query.groupId;
    const filterGroupId =
      typeof rawGroupId === 'string' && /^\d+$/.test(rawGroupId) ? Number(rawGroupId) : undefined;
    const rows = await getUserContributions(req.dbUser!.id, 100, filterGroupId);
    res.json({ contributions: rows });
  } catch (error) {
    console.error('Contributions list error:', error);
    res.status(500).json({ error: 'Unable to load contributions.' });
  }
});

app.post(
  '/api/groups/:groupId/contributions',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const groupId = parseId(String(req.params.groupId));
    if (!groupId) {
      res.status(400).json({ error: 'Invalid group ID.' });
      return;
    }

    const parsed = createContributionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid contribution.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const membership = await getMembership(groupId, user.id);
      if (!membership) {
        res.status(403).json({ error: 'Only group members can record contributions.' });
        return;
      }

      const [groupRow] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
      if (!groupRow) {
        res.status(404).json({ error: 'Group not found.' });
        return;
      }

      const [goalRow] = await db.select().from(goals).where(eq(goals.groupId, groupId)).limit(1);
      const currency: CurrencyCode = getCurrencyConfig(goalRow?.currency).code;
      const roundedAmount = roundToCurrencyUnit(parsed.data.amount, currency);
      if (roundedAmount <= 0) {
        res.status(400).json({ error: 'Enter a positive contribution amount.' });
        return;
      }

      // Allow owner/admin to record a deposit on behalf of a guest friend via memberId
      let targetMemberId = membership.id;
      let targetUserId: number | null = user.id;
      let actorLabel = user.username;
      if (parsed.data.memberId && parsed.data.memberId !== membership.id) {
        if (membership.role !== 'owner' && membership.role !== 'admin') {
          res.status(403).json({ error: 'Only owners or admins can record contributions for other members.' });
          return;
        }
        const [onBehalf] = await db
          .select()
          .from(groupMembers)
          .where(and(eq(groupMembers.id, parsed.data.memberId), eq(groupMembers.groupId, groupId)))
          .limit(1);
        if (!onBehalf) {
          res.status(404).json({ error: 'Selected member not found in this group.' });
          return;
        }
        targetMemberId = onBehalf.id;
        targetUserId = onBehalf.userId;
        actorLabel = onBehalf.displayName || user.username;
      }

      const beforeStats = await recalculateGroupCompletionStatus(groupId);
      const refSuffix = Math.floor(1000 + Math.random() * 9000);
      const paymentRef = `SIM-REC-${refSuffix}`;

      const [insertedContrib] = await db
        .insert(contributions)
        .values({
          groupId,
          memberId: targetMemberId,
          userId: targetUserId,
          amount: roundedAmount,
          description: sanitizeText(parsed.data.description || 'Recorded contribution', 240),
          recordedDate: parsed.data.recordedDate,
          status: 'recorded',
          paymentRef,
        })
        .returning({ id: contributions.id });

      const afterStats = await recalculateGroupCompletionStatus(groupId);

      await logGroupActivity(
        groupId,
        user.id,
        `${actorLabel} recorded a contribution of ${formatMoney(roundedAmount, currency)}${parsed.data.description ? ` for ${sanitizeText(parsed.data.description, 80)}` : ''}`,
      );

      await notifyGroupMembers(
        groupId,
        user.id,
        'contribution',
        `${actorLabel} recorded ${formatMoney(roundedAmount, currency)} towards ${groupRow.name}.`,
        'newContribution',
      );

      // Check milestone crossings (25, 50, 75, 100)
      const milestones = [25, 50, 75, 100];
      for (const m of milestones) {
        if (beforeStats.percent < m && afterStats.percent >= m) {
          await logGroupActivity(groupId, null, `${groupRow.name} reached the ${m}% savings milestone!`);
          await notifyGroupMembers(
            groupId,
            null,
            'milestone',
            `${groupRow.name} reached ${m}% of its ${formatMoney(afterStats.targetAmount, currency)} goal!`,
            'milestones',
          );
        }
      }

      const detail = await getGroupDetail(groupId, user.id);
      res.status(201).json({ group: detail, contributionId: insertedContrib?.id ?? null });
    } catch (error) {
      console.error('Create contribution error:', error);
      res.status(500).json({ error: 'Unable to record contribution.' });
    }
  },
);

app.post(
  '/api/groups/:groupId/nudge',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const groupId = parseId(String(req.params.groupId));
    if (!groupId) {
      res.status(400).json({ error: 'Invalid group ID.' });
      return;
    }

    const nudgeSchema = z.object({
      memberId: z.number().int().positive(),
      message: z.string().trim().max(260).optional(),
    });
    const parsed = nudgeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid nudge request.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const membership = await getMembership(groupId, user.id);
      if (!membership) {
        res.status(403).json({ error: 'Only group members can send reminders.' });
        return;
      }

      const [groupRow] = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
      if (!groupRow) {
        res.status(404).json({ error: 'Group not found.' });
        return;
      }

      const [targetMember] = await db
        .select()
        .from(groupMembers)
        .where(and(eq(groupMembers.id, parsed.data.memberId), eq(groupMembers.groupId, groupId)))
        .limit(1);
      if (!targetMember) {
        res.status(404).json({ error: 'Member not found in this group.' });
        return;
      }

      if (targetMember.userId === user.id) {
        res.status(400).json({ error: 'Cannot send a reminder to yourself.' });
        return;
      }

      const targetName = targetMember.displayName || 'your friend';
      const customNote = parsed.data.message ? sanitizeText(parsed.data.message, 240) : '';
      const message =
        customNote ||
        `Friendly nudge from ${user.username}: let's keep the pace going on "${groupRow.name}"!`;

      let deliveredInApp = false;
      if (targetMember.userId) {
        await db.insert(notifications).values({
          userId: targetMember.userId,
          groupId,
          type: 'reminder',
          message,
          readStatus: false,
        });
        deliveredInApp = true;
      }

      await logGroupActivity(groupId, user.id, `${user.username} sent a friendly reminder to ${targetName}`);

      res.json({ ok: true, deliveredInApp });
    } catch (error) {
      console.error('Nudge member error:', error);
      res.status(500).json({ error: 'Unable to send reminder.' });
    }
  },
);

app.patch(
  '/api/contributions/:contributionId',
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const contributionId = parseId(String(req.params.contributionId));
    if (!contributionId) {
      res.status(400).json({ error: 'Invalid contribution ID.' });
      return;
    }

    const parsed = updateContributionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update data.' });
      return;
    }

    try {
      const user = req.dbUser!;
      const [existing] = await db
        .select()
        .from(contributions)
        .where(eq(contributions.id, contributionId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Contribution not found.' });
        return;
      }

      const membership = await getMembership(existing.groupId, user.id);
      if (!membership) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const isOwnerOfEntry = existing.userId === user.id;
      const isPrivileged = membership.role === 'owner' || membership.role === 'admin';

      if (!isOwnerOfEntry && !isPrivileged) {
        res.status(403).json({ error: 'You can only edit or cancel your own contributions.' });
        return;
      }

      if (parsed.data.status === 'verified' && !isPrivileged) {
        res.status(403).json({ error: 'Only group owners or admins can mark entries as verified.' });
        return;
      }

      const updates: Partial<typeof contributions.$inferInsert> = {
        updatedAt: new Date(),
      };
      const changes: string[] = [];

      if (parsed.data.amount !== undefined && parsed.data.amount !== existing.amount) {
        const [goalRow] = await db
          .select({ currency: goals.currency })
          .from(goals)
          .where(eq(goals.groupId, existing.groupId))
          .limit(1);
        const goalCurrency = getCurrencyConfig(goalRow?.currency).code;
        const roundedAmount = roundToCurrencyUnit(parsed.data.amount, goalCurrency);
        updates.amount = roundedAmount;
        changes.push(
          `amount ${formatMoney(existing.amount, goalCurrency)} → ${formatMoney(roundedAmount, goalCurrency)}`,
        );
      }
      if (parsed.data.description !== undefined) {
        updates.description = sanitizeText(parsed.data.description, 240);
      }
      if (parsed.data.recordedDate !== undefined) {
        updates.recordedDate = parsed.data.recordedDate;
      }
      if (parsed.data.status !== undefined && parsed.data.status !== existing.status) {
        updates.status = parsed.data.status;
        changes.push(`status marked ${parsed.data.status}`);
      }

      await db.update(contributions).set(updates).where(eq(contributions.id, contributionId));
      await recalculateGroupCompletionStatus(existing.groupId);

      await logGroupActivity(
        existing.groupId,
        user.id,
        `${user.username} updated a contribution (${changes.length > 0 ? changes.join(', ') : 'notes edited'})`,
      );

      const detail = await getGroupDetail(existing.groupId, user.id);
      res.json({ group: detail });
    } catch (error) {
      console.error('Update contribution error:', error);
      res.status(500).json({ error: 'Unable to update contribution.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const items = await getUserNotifications(req.dbUser!.id);
    res.json({ notifications: items });
  } catch (error) {
    console.error('Notifications fetch error:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  const notifId = parseId(String(req.params.id));
  if (!notifId) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }

  try {
    await db
      .update(notifications)
      .set({ readStatus: true })
      .where(and(eq(notifications.id, notifId), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ readStatus: true })
      .where(eq(notifications.userId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

// ---------------------------------------------------------------------------
// Goal Pictures: Unsplash Server Proxy & Validated Cover Uploads
// ---------------------------------------------------------------------------
app.get('/api/unsplash/search', requireAuth, async (req: AuthRequest, res: Response) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const accessKey = process.env['UNSPLASH_ACCESS_KEY']?.trim();
  if (!accessKey) {
    res.json({ configured: false, photos: [] as UnsplashPhotoOption[] });
    return;
  }
  if (query.length < 2) {
    res.json({ configured: true, photos: [] as UnsplashPhotoOption[] });
    return;
  }

  try {
    const endpoint = new URL('https://api.unsplash.com/search/photos');
    endpoint.searchParams.set('query', query);
    endpoint.searchParams.set('per_page', '6');
    endpoint.searchParams.set('orientation', 'landscape');

    const response = await fetch(endpoint.toString(), {
      headers: {
        Authorization: `Client-ID ${accessKey}`,
        'Accept-Version': 'v1',
      },
    });
    if (!response.ok) {
      res.json({ configured: true, photos: [] as UnsplashPhotoOption[] });
      return;
    }

    const payload = (await response.json()) as {
      results?: {
        id: string;
        alt_description?: string | null;
        urls: { small: string; regular: string };
        links: { html: string; download_location: string };
        user: { name: string; links: { html: string } };
      }[];
    };

    const photos: UnsplashPhotoOption[] = (payload.results ?? []).slice(0, 6).map((item) => ({
      id: item.id,
      thumbUrl: item.urls.small,
      regularUrl: item.urls.regular,
      alt: item.alt_description || `${query} photo`,
      photographerName: item.user.name,
      photographerUrl: `${item.user.links.html}?utm_source=penny_savings&utm_medium=referral`,
      unsplashUrl: `${item.links.html}?utm_source=penny_savings&utm_medium=referral`,
      downloadLocation: item.links.download_location,
    }));

    res.json({ configured: true, photos });
  } catch (error) {
    console.error('Unsplash search error:', error);
    res.json({ configured: true, photos: [] as UnsplashPhotoOption[] });
  }
});

app.post('/api/unsplash/download', requireAuth, async (req: AuthRequest, res: Response) => {
  const accessKey = process.env['UNSPLASH_ACCESS_KEY']?.trim();
  const downloadLocation =
    typeof req.body?.downloadLocation === 'string' ? req.body.downloadLocation.trim() : '';

  if (!accessKey || !downloadLocation.startsWith('https://api.unsplash.com/')) {
    res.json({ ok: false });
    return;
  }

  try {
    await fetch(downloadLocation, {
      headers: {
        Authorization: `Client-ID ${accessKey}`,
        'Accept-Version': 'v1',
      },
    });
    res.json({ ok: true });
  } catch {
    res.json({ ok: false });
  }
});

// Durable goal cover upload (JPG, PNG, WebP, max 5 MB) stored in Cloud SQL
app.post(
  '/api/uploads/goal-cover',
  express.json({ limit: '8mb' }),
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Upload a valid JPG, PNG, or WebP image.' });
      return;
    }

    const mimeType = match[1];
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, 'base64');

    const MAX_BYTES = 5 * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      res.status(400).json({ error: 'Image must be 5 MB or smaller.' });
      return;
    }

    // Magic-byte validation to guard against spoofed MIME types
    const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (
      (mimeType === 'image/jpeg' && !isJpeg) ||
      (mimeType === 'image/png' && !isPng) ||
      (mimeType === 'image/webp' && !isWebp)
    ) {
      res.status(400).json({ error: 'Uploaded file contents do not match its image type.' });
      return;
    }

    try {
      const id = generateRandomToken(16);
      await db.insert(uploadedImages).values({
        id,
        userId: req.dbUser!.id,
        mimeType,
        dataBase64: base64Data,
        byteSize: buffer.length,
      });

      res.status(201).json({ url: `/api/uploads/${id}` });
    } catch (error) {
      console.error('Upload image error:', error);
      res.status(500).json({ error: 'Unable to save image upload.' });
    }
  },
);

app.get('/api/uploads/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    res.status(404).end();
    return;
  }

  try {
    const [img] = await db
      .select()
      .from(uploadedImages)
      .where(eq(uploadedImages.id, id))
      .limit(1);
    if (!img) {
      res.status(404).end();
      return;
    }
    const bytes = Buffer.from(img.dataBase64, 'base64');
    res.setHeader('Content-Type', img.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(bytes);
  } catch {
    res.status(500).end();
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error fallback for unexpected errors
app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware / Production Static Hosting
// ---------------------------------------------------------------------------
const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

async function startServer() {
  if (!isProduction) {
    const enableHmr = process.env['ENABLE_HMR'] === 'true';
    if (!enableHmr) {
      if (!process.env['DISABLE_HMR']) {
        process.env['DISABLE_HMR'] = 'true';
      }
      // Vite 8's /@vite/client still attempts a WebSocket connection on port 24678 even with
      // hmr/ws disabled, which fails behind HTTPS preview proxies where HMR WebSockets are off.
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr,
        ws: enableHmr ? undefined : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Penny server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Penny server:', err);
  process.exit(1);
});
