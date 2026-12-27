# Penny

Penny is a collaborative group and personal savings web app. Friends, families, and solo savers can set targets in nine currencies, split shares equally or custom, add friends by name before they sign up, log contributions, and track progress together.

**Live demo:** https://penny-app-demo.ai.studio/

## Screenshots

Add screenshots at the placeholder paths below to showcase the app in your repository:

| View | Preview |
| --- | --- |
| Marketing Home | `![Penny Home](docs/screenshots/home.png)` |
| Dashboard (Light) | `![Dashboard Light](docs/screenshots/dashboard-light.png)` |
| Dashboard (Dark) | `![Dashboard Dark](docs/screenshots/dashboard-dark.png)` |
| Group Savings Room | `![Group Room](docs/screenshots/group-room.png)` |
| Mobile Layout (360px) | `![Mobile View](docs/screenshots/mobile.png)` |

## Key Features

- **Group & personal goals** — Shared rooms with invite codes (`PNY-*`) and private solo piggy banks (`SOLO-*`).
- **Multi-currency math** — Supports `INR`, `USD`, `EUR`, `GBP`, `JPY`, `AED`, `SGD`, `AUD`, and `CAD` (`src/shared/currencies.ts`) with smallest-unit rounding. Currency locks automatically after a goal's first contribution, and dashboard totals are kept separate per currency (never mixed or converted).
- **Friends by name & invite linking** — Owners and admins can add guest friends without an account and later link their guest record and contribution history to a registered member in a single database transaction.
- **Quick Add, WhatsApp & nudges** — Floating `+ Add money` button with quick amounts and Undo, WhatsApp invite sharing, behind-pace friendly reminders (`POST /api/groups/:groupId/nudge`), weekly saving streaks (`src/utils/streaks.ts`), and downloadable completion share cards.
- **Goal cover photos** — Server-proxied Unsplash search (when `UNSPLASH_ACCESS_KEY` is set), validated JPG/PNG/WebP uploads up to 5 MB (magic-byte checked and stored in PostgreSQL), and category fallbacks.
- **Design & accessibility** — Light/dark theme, reduced-motion-aware animations (with motion inspired by [Skiper UI](https://skiper-ui.com)), shimmer skeleton loaders, saved form drafts in `localStorage`, and a remembered mute toggle for coin sounds.
- **Installable PWA** — Web app manifest, Workbox service worker caching, install prompt, and offline status banner (`vite-plugin-pwa`).

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, Recharts, Lucide React, `@number-flow/react`
- **Backend**: Express 4 (`server.ts`, run via `tsx`)
- **Database**: PostgreSQL (Cloud SQL) with Drizzle ORM (`src/db/schema.ts`) and `pg`
- **Auth**: Custom email/password sessions + Firebase Authentication (`firebase` client SDK & `firebase-admin` server verifier)
- **Validation & Testing**: Zod 4, Node's built-in test runner (`node:test`) via `tsx`

## Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env` and fill in your values (never commit `.env`):

   ```bash
   cp .env.example .env
   ```

   See the [Environment Variables](#environment-variables) table below for details.

3. **Push the database schema**

   See [Database Setup](#database-setup).

4. **Start the server**

   ```bash
   npm run dev
   ```

   In development, `server.ts` mounts Vite middleware and listens on `http://0.0.0.0:3000` (or `PORT`). In production (`NODE_ENV=production`), build the frontend first and run the server:

   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

## Database Setup

The active schema lives in **`src/db/schema.ts`** and is managed by Drizzle Kit (`src/db/drizzle.config.ts`). It defines: `users`, `password_resets`, `groups`, `goals`, `group_members`, `group_invitations`, `contributions`, `notifications`, `activity_logs`, and `uploaded_images`.

- **Runtime pool (`src/db/index.ts`)** reads `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME`.
- **Drizzle Kit (`src/db/drizzle.config.ts`)** reads `SQL_HOST`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, and `SQL_ADMIN_PASSWORD` (and throws if any of those four are missing). Note that `drizzle.config.ts` sets `ssl: false` for local/Cloud SQL Auth Proxy connections.

Push the schema to PostgreSQL:

```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

Optional migration inspection/generation:

```bash
npx drizzle-kit generate --config=src/db/drizzle.config.ts
```

### Seed / Demo Data

There is no standalone CLI seed command. Demo accounts and sample groups are created automatically by `ensureSeedData()` (`src/db/seed.ts`) the first time an auth route (`/api/auth/signup`, `/api/auth/login`, `/api/auth/demo`, or `/api/auth/forgot-password`) runs against an empty `groups` table.

> **Note on `database/schema_and_rls.sql`**: That file is an earlier PostgreSQL/Supabase reference snapshot and does **not** include later Drizzle columns/tables such as `goals.currency`, guest member columns on `group_members`, `contributions.member_id`, `groups.cover_attribution`, or `uploaded_images`. Always use `src/db/schema.ts` with `drizzle-kit push`.

## How Authentication Works

All protected API routes use the `requireAuth` middleware (`src/middleware/auth.ts`), which first runs `isAllowedCsrfOrigin(req)` (allowing safe `GET`/`HEAD`/`OPTIONS`, requests with `Authorization: Bearer`, requests with `X-Requested-With: PennyApp`, or same-host `Origin`).

### 1. Email / Password Sessions

- **Password storage (`src/lib/security.ts`)**: Passwords are hashed with `crypto.scryptSync` using a random 16-byte salt (64-byte derived key, stored as `salt:hash`) and verified with `crypto.timingSafeEqual`.
- **Session tokens**: Signing in or registering creates a 2-part token (`base64url(payload).hmacSig`) signed with HMAC-SHA256 and a **7-day TTL** (`SESSION_TTL_MS`). Payloads contain `{ userId, uid, email, exp }`.
- **Delivery**: On signup/login/demo login, the server returns the token in JSON (held only in memory on the client in `src/lib/api.ts` as an `Authorization: Bearer` header) **and** sets an `HttpOnly; Secure; SameSite=None; Partitioned` cookie named `penny_session`.
- **Verification**: `requireAuth` checks a 2-part `Authorization: Bearer` token first, then falls back to the `penny_session` cookie. Both are verified with `crypto.timingSafeEqual` against the HMAC signature, checked for expiry, and resolved to the current row in PostgreSQL `users`.
- **Password reset note**: `POST /api/auth/forgot-password` hashes a 30-minute one-time code with SHA-256 and avoids leaking whether an email exists. Because outbound email delivery is not configured, the route currently returns `previewResetCode` in the response for preview testing.

### 2. Firebase Authentication (Google Sign-In)

- **Client (`src/lib/firebase.ts`)**: Uses the Firebase web SDK (`signInWithPopup` with `GoogleAuthProvider`) configured by `firebase-applet-config.json` (which contains public web client identifiers, not an admin service-account key).
- **Server (`src/lib/firebase-admin.ts`, `src/middleware/auth.ts`)**: Sends the 3-part Firebase ID token in `Authorization: Bearer`. `requireAuth` verifies it with `adminAuth.verifyIdToken(token)` (`firebase-admin` initialized with `firebaseConfig.projectId`).
- **Account sync**: Requires an email on the decoded token. If a PostgreSQL user with that email already exists, it reuses that row (upgrading a `local:` UID to the Firebase UID); otherwise it inserts a new `users` row and attaches `req.dbUser` with `authProvider: 'firebase'`.

### How `SESSION_SECRET` Behaves When Missing

`src/lib/security.ts` **never falls back to a hardcoded string** in development or production:

- If `SESSION_SECRET` is set and at least 16 characters long (after trimming), that value signs and verifies email/password session tokens.
- If `SESSION_SECRET` is missing or shorter than 16 characters, the server generates a cryptographically random 32-byte key (`crypto.randomBytes(32).toString('hex')`) in memory at module load.
- When `NODE_ENV=production` and `SESSION_SECRET` is missing or too short, the server logs a one-time warning (`[auth] SESSION_SECRET is missing or shorter than 16 characters in production...`). Because an ephemeral per-process key changes on restart and is not shared across instances, **always set a strong `SESSION_SECRET` (16+ random characters) in production**.

## Group Membership & Role Authorization

Authorization is enforced on the server inside every route handler in `server.ts` and scoped in `src/db/repository.ts`:

| Endpoint | Access Rule |
| --- | --- |
| `GET /api/dashboard`, `GET /api/analytics` | Authenticated; scoped strictly to groups where the caller is a member |
| `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` | Authenticated; scoped strictly to `notifications.user_id = caller.id` |
| `PATCH /api/profile`, `POST /api/profile/password` | Authenticated; updates only `caller.id` |
| `GET /api/groups` | Authenticated; returns only groups containing `caller.id` |
| `POST /api/groups` | Authenticated; caller becomes `owner` |
| `POST /api/groups/join` | Authenticated; rejects personal (`isPersonal`) piggy banks |
| `GET /api/groups/:groupId` | Member only (`getGroupDetail` returns `null` → `404` otherwise, and enforces `creatorId === caller.id` for personal banks) |
| `PATCH /api/groups/:groupId` | `owner` or `admin` only (`403` otherwise); currency locked (`409`) after first deposit |
| `DELETE /api/groups/:groupId` | `owner` only (`403` otherwise) |
| `POST /api/groups/:groupId/invitations` | `owner` or `admin` only (`403` otherwise); rejects personal banks |
| `POST /api/groups/:groupId/guests` | `owner` or `admin` only (`403` otherwise); rejects personal banks |
| `PATCH /api/groups/:groupId/members/:memberUserId` | Member required; changing `role` requires `owner` (cannot change `owner`); changing `individualTarget` requires self, `owner`, or `admin` |
| `DELETE /api/groups/:groupId/members/:memberUserId` | Member required; removing others requires `owner` or `admin`; non-owners cannot remove `owner` (`403`); sole-owner rule prevents leaving while other members remain (`400`) |
| `PATCH /api/groups/:groupId/members-by-id/:memberId` | Member required; editing guests requires `owner` or `admin`; changing `role` requires `owner`; changing `individualTarget` requires self, `owner`, or `admin` |
| `DELETE /api/groups/:groupId/members-by-id/:memberId` | Member required; removing others requires `owner` or `admin`; non-owners cannot remove `owner` (`403`); sole-owner rule applies |
| `POST /api/groups/:groupId/members-by-id/:memberId/link` | `owner` or `admin` only (`403`); transfers guest contributions atomically inside a DB transaction |
| `GET /api/contributions` | Authenticated; filtered strictly to caller's groups (non-member `?groupId=` returns `[]`) |
| `POST /api/groups/:groupId/contributions` | Member only (`403`); recording on behalf of another member requires `owner` or `admin` |
| `POST /api/groups/:groupId/nudge` | Member only (`403`); target must belong to the group and cannot be self |
| `PATCH /api/contributions/:contributionId` | Member required; edit/cancel requires entry creator, `owner`, or `admin`; marking `verified` requires `owner` or `admin` |
| `GET /api/unsplash/search`, `POST /api/unsplash/download`, `POST /api/uploads/goal-cover` | Authenticated; upload validates JPG/PNG/WebP magic bytes and 5 MB limit |
| `GET /api/uploads/:id` | Public read by random 16-byte opaque ID with `X-Content-Type-Options: nosniff` |

## Environment Variables

Matches `.env.example` exactly:

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | Server port (defaults to `3000`) |
| `NODE_ENV` | No | Set to `production` to serve the built `dist/` bundle and warn if `SESSION_SECRET` is unset/short |
| `APP_URL` | No | Base application URL for preview/deployment metadata |
| `GEMINI_API_KEY` | No | Optional server-side key (unused in core savings routes) |
| `SQL_HOST` | Yes | PostgreSQL host |
| `SQL_USER` | Yes | Runtime PostgreSQL user |
| `SQL_PASSWORD` | Yes | Runtime PostgreSQL password |
| `SQL_DB_NAME` | Yes | PostgreSQL database name |
| `SQL_ADMIN_USER` | For migrations | Admin user used by `drizzle-kit push` |
| `SQL_ADMIN_PASSWORD` | For migrations | Admin password used by `drizzle-kit push` |
| `SESSION_SECRET` | Recommended in prod | Secret (16+ chars) for HMAC-SHA256 email/password session tokens |
| `UNSPLASH_ACCESS_KEY` | No | Enables server-proxied Unsplash goal photo search |
| `DISABLE_HMR` | No | Set to `true` to disable Vite HMR and file watching in dev |

*(In dev mode, `server.ts` also checks `ENABLE_HMR=true` to opt into HMR; otherwise it disables WebSockets and serves a minimal `/@vite/client` shim so HTTPS preview proxies stay error-free.)*

## Usage Guide

1. **Create an account or sign in** — Use email/password, Google Sign-In, or one of the demo accounts on the Sign In screen.
2. **Pick your default currency** — Choose from 9 currencies on sign-up (or first sign-in); you can update it later in Profile.
3. **Create a group goal or personal piggy bank** — Set target amount, deadline, category, cover photo (search, upload, or fallback), and equal or custom split. Add friends by name right away even if they do not have an account yet.
4. **Invite & link friends** — Share the group's invite code or WhatsApp invite message. When a guest friend later joins with an account, an owner/admin can link their guest profile to preserve all past contributions.
5. **Log deposits & keep your streak** — Use the floating `+ Add money` button (with quick amounts and instant Undo) or log deposits inside a goal room. Owners/admins can verify deposits and record deposits for guest friends.
6. **Track pace & celebrate** — Use Insights for pace breakdowns, send friendly nudges to members who are behind, and generate a downloadable share card once a goal hits 100%.
7. **Install as an app** — Use the install prompt (or browser menu) to add Penny as a standalone PWA.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Express + Vite development server (`tsx server.ts`) |
| `npm run start` | Start the server entry point (`tsx server.ts`) |
| `npm run build` | Build the production frontend bundle (`vite build`) |
| `npm run preview` | Preview the built frontend (`vite preview`) |
| `npm run lint` | Type-check the codebase (`tsc --noEmit`) |
| `npm test` | Run unit tests for split math, playground calculations, and saving streaks (`tsx --test`) |
| `npm run clean` | Remove `dist/` and `server.js` |

## Author

- **Ayush Deepak** — replace with your profile links (e.g. GitHub: `https://github.com/your-username`).

## Credits & Security Notes

- Motion components are inspired by [Skiper UI](https://skiper-ui.com).
- Never commit `.env` files, private keys, or service-account credentials.
- `UNSPLASH_ACCESS_KEY`, database credentials, and `SESSION_SECRET` remain strictly server-side.
