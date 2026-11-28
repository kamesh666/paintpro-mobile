# PaintPro Mobile

Android + iOS app for PaintPro, on the same Supabase project as PaintPro Web.
Plan: `docs/MOBILE_APP_DEVELOPMENT.md`. Screen designs: the "PaintPro Mobile Screens" canvas.

**Status: Phase 1 (foundation).** Sign-in, contractor sign-up, supervisor join, business setup,
role-aware tabs, More grid, Settings with the sync queue, the offline outbox and sync engine,
and the shared calculators. Feature screens arrive in Phase 2 onwards.

## Run it

```bash
npm install
cp .env.example .env.local       # already filled with the project URL and publishable key
npx expo start                   # press a for Android
```

This app uses native modules (SQLite, SecureStore), so use a **development build**, not Expo Go:

```bash
npx eas-cli@latest build --profile development --platform android
```

## Checks

```bash
npm run typecheck
npm test
```

## Layout

```
src/app/            routes (expo-router): (auth), setup, (app) tabs, more/*
src/auth/           AuthProvider, workspace resolution, role rules (permissions.ts)
src/data/           supabase client, SQLite db, outbox/ (engine, stores, transport), SyncProvider, pull.ts, repositories/
src/components/     UI kit matching the canvas (Button, Field, Card, ListRow, Chip, FigureGrid, TabBar, SyncBadge…)
src/theme/          Monsoon Blue tokens (light + dark), ThemeProvider
src/shared/         copied from PaintPro-Web unchanged: types, calculators, algorithms, textures, shades, dateUtils
src/shared/schemas/ zod schemas for every offline-capable table
supabase/migrations Phase 0 database changes — NOT yet applied, review first
```

## Rules (guide §4)

1. Screens never call Supabase directly: feature hooks → repositories.
2. `src/shared` has no React or Supabase imports.
3. Every write is validated by a zod schema before it is queued or sent.
4. Money (payroll, client payments, reimbursement) is online-only: show "Needs internet" when offline.

## Database migrations (not applied)

| File | What | Safe for the web app? |
|---|---|---|
| `20261127100000_mobile_sync_columns.sql` | `updated_at` + triggers on every table, `deleted_rows` log | Yes, additive |
| `20261127100100_mobile_phase0_schema.sql` | `site_photos` columns, indexes, unique attendance index, RPCs `save_attendance_for_date`, `mark_materials_reimbursed`, equipment transfer pair | Yes, checked: no duplicate attendance today, web keeps one row per painter per day |
| `20261127100200_mobile_storage_and_rls.sql` | Private buckets + storage RLS, supervisors can see/add photos | Changes access, review. Lists 3 open security items |

Until the first one is applied, `pull.ts` reports `unsupported` and screens do full queries.
