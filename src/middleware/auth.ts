import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import {
  isAllowedCsrfOrigin,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '../lib/security.ts';
import { DEFAULT_NOTIFICATION_PREFS, type NotificationPrefs } from '../shared/types.ts';
import { getCurrencyConfig, type CurrencyCode } from '../shared/currencies.ts';

export interface AuthenticatedDbUser {
  id: number;
  uid: string;
  username: string;
  email: string;
  avatar: string;
  defaultCurrency: CurrencyCode;
  hasSelectedCurrency: boolean;
  hasPassword: boolean;
  authProvider: 'firebase' | 'email';
  notificationPrefs: NotificationPrefs;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  dbUser?: AuthenticatedDbUser;
  authSource?: 'firebase' | 'session';
}

function toAuthenticatedUser(row: typeof users.$inferSelect, provider: 'firebase' | 'email'): AuthenticatedDbUser {
  return {
    id: row.id,
    uid: row.uid,
    username: row.username,
    email: row.email,
    avatar: row.avatar || 'mint',
    defaultCurrency: getCurrencyConfig(row.defaultCurrency).code,
    hasSelectedCurrency: Boolean(row.hasSelectedCurrency),
    hasPassword: Boolean(row.passwordHash),
    authProvider: provider,
    notificationPrefs: row.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS,
    createdAt: row.createdAt,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  if (!isAllowedCsrfOrigin(req)) {
    res.status(403).json({ error: 'Forbidden: Cross-origin request rejected.' });
    return;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Unauthorized: Empty token.' });
      return;
    }

    // 1. Check if token is our signed session token first (3-part JWTs belong to Firebase)
    if (token.split('.').length === 2) {
      const session = verifySessionToken(token);
      if (session) {
        try {
          const [row] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
          if (row) {
            req.dbUser = toAuthenticatedUser(row, 'email');
            req.authSource = 'session';
            next();
            return;
          }
        } catch (error) {
          console.error('Database session lookup error:', error);
          res.status(500).json({ error: 'Database query failed. Please try again.' });
          return;
        }
      }
      res.status(401).json({ error: 'Unauthorized: Session expired or invalid.' });
      return;
    }

    // 2. Verify Firebase ID Token via Firebase Admin SDK
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      const email = (decoded.email ?? '').toLowerCase();
      if (!email) {
        res.status(401).json({ error: 'Unauthorized: Account email is required.' });
        return;
      }

      const displayName = decoded.name || email.split('@')[0] || 'Member';
      const avatar = decoded.picture || 'mint';

      const [existingByEmail] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existingByEmail) {
        const [updated] = await db
          .update(users)
          .set({
            uid: existingByEmail.uid.startsWith('local:') ? decoded.uid : existingByEmail.uid,
            avatar: existingByEmail.avatar || avatar,
          })
          .where(eq(users.id, existingByEmail.id))
          .returning();
        req.dbUser = toAuthenticatedUser(updated ?? existingByEmail, 'firebase');
      } else {
        const [upserted] = await db
          .insert(users)
          .values({
            uid: decoded.uid,
            email,
            username: displayName.slice(0, 60),
            avatar,
            notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: { email },
          })
          .returning();
        req.dbUser = toAuthenticatedUser(upserted, 'firebase');
      }

      req.authSource = 'firebase';
      next();
      return;
    } catch (error) {
      console.error('Firebase token verification failed:', error);
      res.status(401).json({ error: 'Unauthorized: Invalid authentication token.' });
      return;
    }
  }

  // 3. Fallback to HttpOnly signed session cookie
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const session = verifySessionToken(cookieToken);
    if (session) {
      try {
        const [row] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
        if (row) {
          req.dbUser = toAuthenticatedUser(row, 'email');
          req.authSource = 'session';
          next();
          return;
        }
      } catch (error) {
        console.error('Database cookie session lookup error:', error);
        res.status(500).json({ error: 'Database query failed. Please try again.' });
        return;
      }
    }
  }

  res.status(401).json({ error: 'Unauthorized: Please sign in to continue.' });
};
