# Penny

Penny is a collaborative group and personal savings web app. Friends, families, and solo savers can set shared targets in nine currencies, split contributions equally or custom, add friends by name before they sign up, log deposits, and track progress together.

## Key Features

- **Group & personal goals** — Shared rooms with invite codes/links and private solo piggy banks.
- **Multi-currency math** — Supports INR, USD, EUR, GBP, JPY, AED, SGD, AUD, and CAD with smallest-unit rounding, locked after the first deposit, and no cross-currency mixing.
- **Friends by name & invite linking** — Add guest members without an account and link their history once they join via invite.
- **Quick Add, WhatsApp & nudges** — Floating `+ Add money` button with quick amounts and instant Undo, WhatsApp invite sharing with per-person shares, friendly behind-pace reminders, weekly saving streaks, and downloadable 100% completion cards.
- **Visual design & accessibility** — Bento dashboard, per-category accents, dark/light mode, subtle reduced-motion-aware animations (motion inspired by [Skiper UI](https://skiper-ui.com)), shimmer skeleton loaders, saved form drafts, and remembered mute toggle for coin sounds.
- **Installable PWA** — Web app manifest, service worker caching, install prompt, and offline status banner.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, Recharts, Lucide React, `@number-flow/react`
- **Backend**: Express (`server.ts`)
- **Database**: PostgreSQL (Cloud SQL) via Drizzle ORM (`src/db/`)
- **Auth**: Email/password sessions plus Firebase Authentication (client config in `firebase-applet-config.json`)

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
   Required for database persistence: `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`.
   Required for Drizzle schema pushes: `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`.
   Optional: `SESSION_SECRET`, `UNSPLASH_ACCESS_KEY` (enables goal photo search), `GEMINI_API_KEY`, `APP_URL`, `PORT`.

3. **Run in development**
   ```bash
   npm run dev
   ```
   The Express + Vite server listens on port `3000` by default.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server (`tsx server.ts`) |
| `npm run build` | Build the production frontend bundle (`vite build`) |
| `npm run start` | Run the server entry point (`tsx server.ts`) |
| `npm run lint` | Type-check the project (`tsc --noEmit`) |
| `npx tsx --test src/utils/calculator.test.ts src/utils/playgroundMath.test.ts src/utils/streaks.test.ts` | Run unit tests for split math, playground calculations, and saving streaks |

## Security Notes

- Never commit `.env` files, private keys, or service-account credentials.
- `UNSPLASH_ACCESS_KEY`, database credentials, and `SESSION_SECRET` are strictly server-side.
- `firebase-applet-config.json` contains public Firebase web client identifiers (not an admin service-account key); enforce access control via Firebase security settings and authorized domains.
