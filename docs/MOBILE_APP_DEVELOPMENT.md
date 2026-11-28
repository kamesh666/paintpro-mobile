# PaintPro Mobile — Development Guide

**What this is:** the complete plan for building the PaintPro mobile app (Android + iOS) on the same Supabase database as the PaintPro web app, with every web feature available on the phone.

**Who it's for:** whoever builds the app (you, or a developer you hand it to).

**Based on:** the web app at `E:\Projects\PaintPro-Web` and the live Supabase project `ozlropfbwmzgyilzlldp` (ap-south-1), as checked on 27 Nov 2026.

---

## Contents

1. [Key decisions](#1-key-decisions)
2. [Tech stack](#2-tech-stack)
3. [Before you write mobile code: fix the database side](#3-before-you-write-mobile-code-fix-the-database-side)
4. [Architecture](#4-architecture)
5. [Project structure](#5-project-structure)
6. [What to reuse from the web app](#6-what-to-reuse-from-the-web-app)
7. [Database reference](#7-database-reference)
8. [Auth, roles and permissions](#8-auth-roles-and-permissions)
9. [Data layer and offline sync](#9-data-layer-and-offline-sync)
10. [Navigation and screen map](#10-navigation-and-screen-map)
11. [Module specs](#11-module-specs)
12. [Design system (Monsoon Blue on mobile)](#12-design-system-monsoon-blue-on-mobile)
13. [Phone features](#13-phone-features)
14. [AI features](#14-ai-features)
15. [PDF, Excel and sharing](#15-pdf-excel-and-sharing)
16. [Notifications](#16-notifications)
17. [Testing](#17-testing)
18. [Build, release and environments](#18-build-release-and-environments)
19. [Roadmap and milestones](#19-roadmap-and-milestones)
20. [Risks and how to handle them](#20-risks-and-how-to-handle-them)
21. [Checklists](#21-checklists)

---

## 1. Key decisions

| Decision | Choice | Why |
|---|---|---|
| Framework | **React Native with Expo**, in TypeScript | The web app is React + TypeScript. Its business logic (payroll, stage allocation, budgets, trade planner, texture estimates) is pure TypeScript and can be copied over unchanged. One codebase covers Android and iOS. |
| Backend | **The same Supabase project** as the web app | Web and mobile see the same data in real time, with no second backend. |
| Source of truth | **Supabase Postgres**, not the phone | The web app keeps data in `localStorage` and syncs to Supabase in the background (`storage.ts`, about 9,000 lines). Don't port that. On mobile the database is the truth and the phone holds a cache. |
| Offline | **Offline-first for field work** (attendance, expenses, photos, material entries, equipment check-ins); online-only for admin and money (payroll disbursement, client payments, team management) | Supervisors often work at sites with poor signal. Payroll has to be correct and atomic, so it must not be queued offline. |
| IDs | Keep the **text IDs** the web app already uses, generated on the phone | Every table uses `id text`, so the phone can create a record offline and sync it later without ID clashes. |
| AI | Move the two Gemini endpoints from `server.ts` into **Supabase Edge Functions** | The phone then depends on Supabase alone, not on the Express server being deployed. |
| Colour visualiser | **Phase 4.** Start by embedding the web visualiser in a WebView, and go native later only if needed | The SAM segmentation worker and canvas pipeline are browser-specific and take the most porting work. |

> **Alternative considered:** native Kotlin + Jetpack Compose (Room + Postgrest sync). It gives the best Android performance, but it means no iOS and rewriting all the TypeScript calculators in Kotlin. Choose it only if the app will be Android-only for the long term.

---

## 2. Tech stack

Use the latest stable Expo SDK when you start, and check that each library supports that SDK.

| Area | Library | Notes |
|---|---|---|
| App framework | `expo` + `expo-router` | File-based routing, typed routes |
| Language | TypeScript (strict) | Same `tsconfig` strictness as web |
| Database client | `@supabase/supabase-js` | Session persisted with `expo-secure-store` (see §8) |
| Server state | `@tanstack/react-query` + `@tanstack/query-async-storage-persister` | Already used on web; the persisted cache gives instant screens offline |
| Local DB / outbox | `expo-sqlite` (with `drizzle-orm` optional) | Holds the offline write queue and cached tables (§9) |
| Network status | `@react-native-community/netinfo` | Triggers outbox flush |
| Forms | `react-hook-form` + `zod` | zod schemas double as payload validators before upload |
| UI styling | `nativewind` (Tailwind for RN) **or** a small `StyleSheet` theme module | NativeWind lets you reuse the web's class vocabulary (`bg-acc`, `text-ink-2`); see §12 |
| Icons | `lucide-react-native` | Same icon set as web (`lucide-react`) |
| Fonts | `expo-font` loading Archivo static weights | Copy the woff2 files from the web repo, or use TTFs from Google Fonts |
| Lists | `@shopify/flash-list` | Labour, attendance, materials and photo lists can be long |
| Bottom sheets | `@gorhom/bottom-sheet` | Replaces the web's drawers and modals |
| Charts | `victory-native` (Skia) or `react-native-gifted-charts` | Replaces Recharts |
| Dates | `date-fns` | Monday–Sunday weeks, same as `utils/dateUtils.ts` |
| Camera / images | `expo-camera`, `expo-image-picker`, `expo-image-manipulator`, `expo-image` | Site photos, receipts, equipment photos |
| Files / share | `expo-print`, `expo-sharing`, `expo-file-system` | PDFs, salary slips, quotations |
| Excel | `exceljs` (already used on web) or `xlsx` | Generate in JS, write with `expo-file-system`, share |
| Notifications | `expo-notifications` | Reminders, payroll day alerts |
| Biometrics | `expo-local-authentication` | Optional app lock |
| Location | `expo-location` | Optional: geo-tag attendance and photos |
| Errors / crashes | `sentry-expo` / `@sentry/react-native` | Production crash reporting |
| Builds | EAS Build + EAS Submit + EAS Update | Store builds and over-the-air JS fixes |
| Tests | `jest` (`jest-expo`), `@testing-library/react-native`, Maestro for end-to-end flows | Calculator tests can be copied from the web's Vitest files with minimal changes |

---

## 3. Before you write mobile code: fix the database side

The mobile app only sees what is in Supabase, so these have to be done first.

### 3.1 Get all data into Supabase

On 27 Nov 2026 the live database held:

| Table | Rows |
|---|---|
| `sites` | 3 |
| `attendance` | 43 |
| `weekly_payments` | 20 |
| `advances` | 7 |
| `client_payments` | 3 |
| `labours` | **0** |
| `materials`, `equipment_*`, `site_stages`, `site_photos`, `site_measurements` | 0 |

Attendance and payments point to labour IDs that are not in `labours`, which means the painter list still lives only in the web browser's `localStorage`.

**Action:** in the web app, run the existing push (`StorageService.pushAllToSupabase`, or Settings → sync), then check row counts in Supabase. Mobile development should not start until `labours` and the other tables are populated.

### 3.2 Remove duplicate and legacy tables

| Keep | Retire | Notes |
|---|---|---|
| `profiles` | `user_profiles` (0 rows) | `profiles` has the full business columns (GSTIN, PAN, logo, etc.) |
| `advances` (7 rows) | `salary_advances` (0 rows) | The web app (`storage.ts`) reads and writes `advances` only |
| `site_trade_stage_plans` | `legacy_site_profit_plans_archive` | Archive only; mobile ignores it |

### 3.3 Storage buckets

Only `site-expense-receipts` exists, and it is **public**. Create these and make them all **private**, read through signed URLs:

| Bucket | Used for | Path pattern |
|---|---|---|
| `site-photos` | Before / During / After photos | `{org_id}/{site_id}/{photo_id}.jpg` |
| `site-expense-receipts` | Expense receipts (switch to private) | `{org_id}/{site_id}/{expense_id}.jpg` |
| `equipment-photos` | Equipment, dispatch and receipt photos | `{org_id}/{equipment_id}/{event_id}.jpg` |
| `contractor-branding` | Logo and avatar (the web code calls this bucket but it doesn't exist yet) | `{org_id}/logo.png` |

Add storage RLS so a user can only read or write under their own `{org_id}/` prefix. If `site_photos.photo_url` currently holds base64 data URLs, migrate those to the bucket first.

### 3.4 Tighten RLS

- Every `INSERT` policy shows an empty `USING` clause. That's normal for inserts, but **check that each one has a `WITH CHECK`** forcing `org_id = get_user_org_id()` or `user_id = auth.uid()`. Otherwise a user can insert rows into another organisation.
- Make sure the security-hardening migration `supabase/migrations/20261003000000_security_hardening.sql` has been applied. The project analysis flagged it as written but not yet applied, and the "Allow all" policies would make every organisation's data public.
- `org_id` is nullable on most tables. Back-fill it and set it to `NOT NULL`. Mobile should always send `org_id`.

### 3.5 Server-side business actions (RPCs)

Mobile should call Postgres functions for anything that changes several rows at once, so a dropped connection can't leave data half-written.

| Function | Status | Use |
|---|---|---|
| `disburse_weekly_payroll(...)` | **Exists** | Records the weekly payment and settles the listed advances in one transaction. Mobile should always use this, never separate inserts. |
| `get_user_org_id()`, `is_org_contractor()` | Exist | Used by RLS |
| `sync_trade_stage_shift_burn()` | Exists (trigger) | Updates trade stage consumption from attendance |
| `save_attendance_for_date(p_date, p_site_id, p_rows jsonb)` | **Add** | Replaces a day's attendance for a site in one call (the web's `saveAttendanceForDate`) |
| `record_equipment_transfer(...)` / `complete_equipment_transfer(...)` | **Add** | Writes the transfer row and updates the item's location together |
| `mark_materials_reimbursed(p_ids text[], p_date, p_ref)` | **Add** | Bulk reimbursement |
| `dashboard_summary(p_from date, p_to date)` | **Add** (optional) | One round-trip for the Today screen instead of 8 queries |

### 3.6 Indexes for mobile queries

```sql
create index if not exists attendance_org_date_idx on attendance (org_id, date);
create index if not exists attendance_labour_date_idx on attendance (labour_id, date);
create index if not exists weekly_payments_labour_week_idx on weekly_payments (labour_id, week_start_date);
create index if not exists materials_site_idx on materials (site_id, dispatch_date);
create index if not exists site_expenses_site_idx on site_expenses (site_id, date);
create index if not exists site_photos_site_idx on site_photos (site_id, taken_at);
create index if not exists crew_assignments_date_idx on crew_assignments (org_id, date);
```

### 3.7 Add `updated_at` everywhere

Delta sync (§9) needs an `updated_at` on every table, kept current by a trigger. Many tables have only `created_at` (`attendance`, `advances`, `client_payments`, `materials`, `site_photos`, `weekly_payments`, `equipment_transfers`, `equipment_check_events`).

```sql
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- repeat for each table
alter table attendance add column if not exists updated_at timestamptz not null default now();
create trigger attendance_updated_at before update on attendance
  for each row execute function set_updated_at();
```

For deletes, either add a `deleted_at` column (soft delete; `labours` already does this) or keep a `deleted_rows(table_name, row_id, org_id, deleted_at)` log written by a trigger, so phones can drop rows deleted elsewhere.

---

## 4. Architecture

```
┌─────────────────────────── Phone (Expo app) ───────────────────────────┐
│                                                                        │
│  Screens (expo-router)                                                 │
│     │  use hooks: useSites(), useAttendance(date), useWeeklyPayroll()  │
│     ▼                                                                  │
│  Feature hooks (React Query)  ◄────── shared/ calculators (pure TS)    │
│     │ read                    │ write                                  │
│     ▼                         ▼                                        │
│  Query cache (persisted)   Repository layer                            │
│     ▲                         │  online? → Supabase directly           │
│     │                         │  offline-capable entity? → Outbox      │
│     │                         ▼                                        │
│     │                  SQLite: outbox + cached tables                  │
│     │                         │                                        │
│     └──── Sync engine ◄───────┘  (flush on reconnect / foreground,    │
│              │                    pull deltas by updated_at)           │
└──────────────┼─────────────────────────────────────────────────────────┘
               ▼
┌──────────────────────────── Supabase ──────────────────────────────────┐
│  Auth (email + password; phone OTP later)                              │
│  Postgres + RLS (org-scoped)  ── RPCs: disburse_weekly_payroll, …      │
│  Storage (private buckets, signed URLs)                                │
│  Edge Functions: manage-supervisor, ai-estimate-measurements,          │
│                  ai-suggest-room-texture                               │
│  Realtime (optional: live attendance / payroll updates)                │
└────────────────────────────────────────────────────────────────────────┘
               ▲
       PaintPro Web (same DB, same RLS)
```

**Rules:**

1. Screens never call Supabase directly. They use feature hooks, which use repositories.
2. Calculators (payroll, budget, stage, trade planner) are pure functions in `shared/` with no React or Supabase imports.
3. Every write goes through a zod schema, so a bad payload fails on the phone and not in Postgres.
4. Money operations (payroll disbursement, client payments, reimbursement) are **online-only**. When offline the button is disabled with the message "Needs internet".

---

## 5. Project structure

Use a monorepo so web and mobile share one copy of the business logic:

```
paintpro/
├── apps/
│   ├── web/                     # existing PaintPro-Web (moved here later; optional)
│   └── mobile/                  # new Expo app
│       ├── app/                 # expo-router routes
│       │   ├── _layout.tsx      # providers: QueryClient, Auth, Theme, Sync
│       │   ├── (auth)/
│       │   │   ├── sign-in.tsx
│       │   │   ├── sign-up.tsx
│       │   │   └── join-team.tsx        # supervisor joins with org code / invite
│       │   └── (app)/
│       │       ├── _layout.tsx          # bottom tabs
│       │       ├── today/index.tsx
│       │       ├── attendance/index.tsx
│       │       ├── sites/index.tsx
│       │       ├── sites/[id]/_layout.tsx   # top tabs inside a site
│       │       ├── sites/[id]/overview.tsx
│       │       ├── sites/[id]/materials.tsx
│       │       ├── sites/[id]/expenses.tsx
│       │       ├── sites/[id]/photos.tsx
│       │       ├── sites/[id]/stages.tsx
│       │       ├── sites/[id]/estimate.tsx
│       │       ├── sites/[id]/billing.tsx
│       │       ├── pay/index.tsx            # weekly payroll
│       │       ├── pay/[labourId].tsx       # worker statement
│       │       ├── more/index.tsx           # everything else
│       │       ├── more/painters/…
│       │       ├── more/advances/…
│       │       ├── more/crew/…
│       │       ├── more/equipment/…
│       │       ├── more/engineers/…
│       │       ├── more/reports/…
│       │       ├── more/shades/…
│       │       ├── more/studio/…
│       │       ├── more/visualiser/…
│       │       └── more/settings/…
│       ├── src/
│       │   ├── components/      # Button, Field, Sheet, FigureRow, FilterTabs, ListRow…
│       │   ├── features/        # one folder per module: hooks + small components
│       │   │   ├── attendance/
│       │   │   ├── payroll/
│       │   │   └── …
│       │   ├── data/
│       │   │   ├── supabase.ts      # client with SecureStore session
│       │   │   ├── repositories/    # sitesRepo.ts, attendanceRepo.ts, …
│       │   │   ├── outbox.ts        # SQLite write queue
│       │   │   ├── sync.ts          # flush + pull
│       │   │   └── db.ts            # expo-sqlite schema
│       │   ├── theme/               # tokens.ts (Monsoon Blue), fonts
│       │   ├── auth/                # AuthProvider, useRole(), <Can/>
│       │   └── utils/
│       ├── app.config.ts
│       └── eas.json
├── packages/
│   └── shared/                  # copied from web src/ and used by both apps
│       ├── types/               # ← web src/types/*
│       ├── calculators/         # ← web src/lib/calculators/*
│       ├── algorithms/          # ← web src/lib/algorithms/*
│       ├── textures/            # ← web src/lib/textures/*
│       ├── shades/              # ← web src/data/shades + brandColourCatalogue
│       ├── schemas/             # zod schemas per table (new)
│       └── utils/dateUtils.ts   # ← web src/utils/dateUtils.ts
├── supabase/                    # migrations, functions (moved from web repo)
└── package.json                 # npm / bun workspaces
```

If you don't want a monorepo yet, create `paintpro-mobile` as its own repo and copy `packages/shared` into `src/shared`. Merge into a monorepo later.

---

## 6. What to reuse from the web app

### Copy as-is (pure TypeScript, no browser APIs; checked)

| Web file | What it does | Mobile use |
|---|---|---|
| `src/types/index.ts`, `payroll.ts`, `engineer.ts`, `trade-planner.ts`, `texture.ts`, `masterShade.ts` | All domain types | Everywhere |
| `src/lib/calculators/payroll-calculator.ts` (+ tests) | Week range, worker ledger, opening/pending balance, weekly statement, overview, duplicate-payment grouping | Pay tab |
| `src/lib/calculators/stage-allocator.ts` (+ tests) | Stage weights, condition adjustment, allocation, burn-down | Site → Stages |
| `src/lib/calculators/trade-shift-planner.ts` | Trade categories, labour pool, blended wage, stage calibration, risk | Site → Planner |
| `src/lib/algorithms/site-budget-calculator.ts` | Budget decomposition, category shift allocation, `formatINR` | Site overview, estimate |
| `src/lib/calculators/textureCalculator.ts` | Texture estimates | Studio |
| `src/lib/textures/textureCatalog.ts` | Texture presets | Studio |
| `src/services/brandColourCatalogue.ts`, `src/data/shades/*` | Real paint shade data | Shade book. **Copy exactly; never edit the hex values.** |
| `src/utils/dateUtils.ts` | Monday–Sunday week helpers | Everywhere |

### Port the logic, rewrite the I/O

| Web file | Take | Leave behind |
|---|---|---|
| `src/services/storage.ts` | The `sanitize*ForSupabase` mappers (which columns each table takes), `calculateMeasurementTotals`, `getSiteMaterialSummary`, `calculateSiteProfitability`, `calculateContractSiteCashFlow`, `getSiteWeeklyBilling`, `getLabourSiteCumulativeBalance`, `getLabourWeeklyCrossSiteReport`, `getEquipmentSummary`, `getEngineerPortfolioSummary` → move these into `shared/` as pure functions that take arrays | All `localStorage` reads and writes, demo data, `safeSupabaseUpsert` column-dropping, `pushAllToSupabase` |
| `src/hooks/useWeeklyPayroll.ts`, `useDashboardSummary.ts`, `useSiteStages.ts`, `useSitePhotos.ts`, `useEngineerDetails.ts`, `useTradeShiftPlanner.ts` | The derived calculations | The `StorageService` calls; replace them with React Query hooks |
| `src/context/AuthContext.tsx` | Role resolution (Contractor vs Supervisor, `assigned_site_ids`, invite handling) | Demo login, local password hashing, role switcher |
| `src/services/teamService.ts` | `manage-supervisor` edge function calls | — |
| `src/services/crewPlanService.ts`, `labourBankService.ts` | Query logic | — |
| `src/utils/pdfExportEngine.ts` | Layouts and content of salary slips, quotations and invoices | jsPDF; rebuild as HTML templates for `expo-print` |

### Don't port

- `storage.ts` demo data (about 2,000 lines), `resetToDefaultData`, JSON import/export (replace it with a server-side backup if needed)
- `dark-compat.css`, html2canvas, html-to-image
- The Express `server.ts` (moves to Edge Functions; see §14)

---

## 7. Database reference

All tables are in `public`, all IDs are `text`, all have RLS enabled, and all are scoped by `org_id` (with `user_id` as a fallback for single-user accounts). `!` marks NOT NULL columns.

### Organisation and people

| Table | Key columns | Notes |
|---|---|---|
| `organizations` | id!, name!, org_code!, owner_id!, currency!, phone_number, address | One per contractor business. `org_code` is how supervisors join. |
| `profiles` | id! (= auth uid), full_name!, role!, org_id, business_name, phone_number, currency, org_name, org_code, avatar_url, logo_url, address, depot_address, trade_specialization, primary_operating_hub, gstin, gst_number, contractor_license, pan_number, tagline | `role` is `Contractor` or `Supervisor` |
| `organization_members` | id!, org_id!, user_id!, name!, email!, role!, phone_number, assigned_site_ids text[], is_active! | Supervisors and which sites they may see |
| `labours` | id!, name!, phone_number!, role!, daily_wage!, is_active!, is_deleted!, deleted_at, joined_date!, notes | `role`: Painter, Helper, Supervisor, Master Painter, Polisher, Spray Specialist. Soft delete. |
| `labour_bank_accounts` | labour_id! (PK), account_holder, account_number, ifsc, bank_name, branch, upi_id | Contractor-only (RLS). Mask account numbers in the UI. |
| `engineers_builders` | id!, entity_type!, name!, company_name, phone_number!, email, address, total_projects_referred!, commission_rate_percent!, notes | Referral partners |

### Sites

| Table | Key columns | Notes |
|---|---|---|
| `sites` | id!, site_name!, client_name!, address, site_type!, client_rate_per_shift, total_budget!, start_date!, end_date, status!, notes | `site_type`: Contract or Labour-Based. `status`: Ongoing, Completed, On Hold |
| `site_measurements` | id!, site_id!, categories jsonb!, total_area_sqft!, gross_amount!, discount_amount!, tax_percent!, tax_amount!, final_estimate_total!, synced_to_budget_amount, synced_at, last_updated! | One estimate per site. `categories` holds rooms, surfaces and rates. |
| `site_stages` | id!, site_id!, order_index!, name!, description, site_condition!, standard_weight_pct!, adjusted_weight_pct!, target_shifts!, target_labor_budget!, status!, completion_date, notes | `status`: Pending, In Progress, Completed |
| `site_trade_stage_plans` | id!, site_id!, estimation_section_id, trade_category!, site_condition!, stage_name!, stage_order!, total_area_sqft!, stage_weight_pct!, planned_sqft_per_shift!, allocated_stage_budget!, target_shift_ceiling!, consumed_shifts!, consumed_wage!, progress_pct!, status! | `consumed_*` updated by the trigger from attendance |
| `site_expenses` | id!, org_id!, site_id!, date!, category!, item_description!, amount!, payment_mode!, receipt_photo_url, notes | |
| `site_photos` | id!, site_id!, photo_url!, caption, taken_at! | The web type also has `stage_category` (Before, During, After) and a star flag. **Add these columns if they're missing.** |
| `client_payments` | id!, site_id!, payment_date!, amount!, payment_mode!, transaction_ref, notes | Contractor-only (RLS) |

### Work and pay

| Table | Key columns | Notes |
|---|---|---|
| `attendance` | id!, labour_id!, date!, site_id, shift_count!, wage_for_day!, is_casual_work!, notes, stage_id, work_stage_id, work_stage_name | `shift_count` is 0.5, 1, 1.5 or 2. `wage_for_day` is stored at entry time (it does not change if the daily wage changes later). |
| `crew_assignments` | id!, labour_id!, site_id!, date!, shift_count!, notes, updated_at! | The plan; attendance is what actually happened |
| `advances` | id!, labour_id!, date!, amount!, reason, payment_mode!, is_settled!, settled_in_payment_id | Deducted in payroll |
| `weekly_payments` | id!, labour_id!, week_start_date!, week_end_date!, total_days_worked!, total_shifts_worked!, gross_salary!, advances_deducted!, previous_pending_balance!, total_payable_amount!, amount_paid!, remaining_pending_balance!, net_salary_paid!, payment_mode!, payment_status!, paid_date, notes | Arrears carry forward between weeks. Write only through `disburse_weekly_payroll`. |

`payment_mode` is Cash, PhonePe or GPay. Weeks run Monday to Sunday.

### Stock

| Table | Key columns | Notes |
|---|---|---|
| `materials` | id!, site_id!, item_name!, category!, brand!, quantity!, unit!, color_type!, shade_name, color_code, formula_base, unit_price!, total_cost!, billing_status!, is_reimbursed!, reimbursement_date, reimbursement_ref, dispatch_date!, vendor_store_name, invoice_bill_number, application_area, notes | |
| `equipment_items` | id!, equipment_code!, name!, category!, brand!, serial_number!, purchase_cost!, current_location_type!, current_site_id/name, assigned_to_labour_id/name, condition_status!, status!, photo_url, service_due_date, … | `status`: Available, Deployed, … |
| `equipment_transfers` | id!, equipment_id!, transfer_date!, transfer_type!, from_*, to_*, dispatched_by_*, transported_by_*, condition_on_dispatch!, status!, received_at, received_by_*, condition_on_receipt, dispatch/receipt photo URLs | Two-step: dispatch, then receive |
| `equipment_check_events` | id!, equipment_id!, date!, event_type!, condition!, is_cleaned_and_secured!, issues_reported, photo_url, operating_hours | Daily check-in / check-out |

### Generate types

Use generated types so the mobile app breaks at compile time when the schema changes:

```bash
npx supabase gen types typescript --project-id ozlropfbwmzgyilzlldp > packages/shared/types/database.ts
```

---

## 8. Auth, roles and permissions

### Supabase client on mobile

```ts
// src/data/supabase.ts
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import type { Database } from '@paintpro/shared/types/database';

const secureStorage = {
  getItem: (k: string) => SecureStore.getItemAsync(k),
  setItem: (k: string, v: string) => SecureStore.setItemAsync(k, v),
  removeItem: (k: string) => SecureStore.deleteItemAsync(k),
};

export const supabase = createClient<Database>(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

// Refresh tokens only while the app is in the foreground
AppState.addEventListener('change', state => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
```

> SecureStore values have a size limit of about 2 KB on some platforms. If the session JSON is larger, store an AES key in SecureStore and the encrypted session in AsyncStorage. The Supabase Expo guide shows this pattern.

### Sign-in flows

| Flow | How |
|---|---|
| Contractor sign-up | Email + password → create `organizations` row (generate `org_code`) → create `profiles` row with `role = 'Contractor'` and `org_id` |
| Contractor sign-in | Email + password → load `profiles` → load `organizations` |
| Supervisor invite | The contractor invites from Settings → Team, which calls the `manage-supervisor` edge function (already deployed). The supervisor signs in with the invited email, and their `organization_members` row gives `org_id` and `assigned_site_ids`. |
| Phone OTP (later) | Supabase phone auth with an Indian SMS provider (e.g. MSG91 or Twilio). Many painters and supervisors prefer phone numbers to email. |
| App lock (optional) | `expo-local-authentication` on resume after 5+ minutes in the background |

### Role rules (match the web app and RLS)

| Capability | Contractor | Supervisor |
|---|---|---|
| See all sites | ✅ | Only `assigned_site_ids` |
| Mark attendance, crew plan | ✅ | ✅ (assigned sites) |
| Add materials, expenses, photos, equipment events | ✅ | ✅ |
| Painters list (view) | ✅ | ✅ |
| Add / edit / delete painters, wages | ✅ | ❌ |
| Advances | ✅ | View only (decide with the business) |
| Weekly payroll, disburse salary | ✅ | ❌ |
| Client payments, invoices, profitability | ✅ | ❌ (RLS blocks these) |
| Bank details | ✅ | ❌ (RLS blocks these) |
| Engineers & builders | ✅ | ❌ (RLS blocks these) |
| Team, business settings, branding | ✅ | ❌ |

RLS enforces these rules. The UI hides what a role can't use with a small helper:

```tsx
const { can } = useRole();
{can('payroll.disburse') && <Button onPress={openDisburse}>Pay</Button>}
```

---

## 9. Data layer and offline sync

### Reads

- Each module has a repository (`attendanceRepo.listByDate(orgId, date)`) and a React Query hook (`useAttendance(date)`).
- The React Query cache is persisted with AsyncStorage (or MMKV), so every screen opens instantly with the last-known data, even offline.
- Query keys are scoped by org: `['attendance', orgId, date]`.
- Supervisors' site queries filter by `assigned_site_ids`. RLS also enforces this.

### Writes: two kinds

**Online-only** (money and admin): `disburse_weekly_payroll`, client payments, material reimbursement, painter wage changes, team and settings. These call Supabase directly. If offline, the action is disabled and shows "Needs internet".

**Offline-capable** (field work): attendance, crew plan, site expenses, materials, site photos, equipment check-ins and transfers, site stage status. These go through the **outbox**.

### Outbox (SQLite)

```sql
create table outbox (
  id            text primary key,     -- uuid
  entity        text not null,        -- 'attendance', 'site_expenses', …
  op            text not null,        -- 'upsert' | 'delete' | 'rpc'
  payload       text not null,        -- JSON
  file_uri      text,                 -- local photo to upload first (optional)
  created_at    integer not null,
  attempts      integer not null default 0,
  last_error    text,
  status        text not null default 'pending'   -- pending | failed | done
);
```

Write path:

1. Validate the payload with zod.
2. Generate the `id` on the phone. Use the same `prefix-timestamp-random` format as the web app, or a UUID; both fit `text`.
3. Insert into the outbox **and** optimistically update the React Query cache, so the UI changes at once.
4. The sync engine flushes the outbox when the app starts, when it returns to the foreground, when connectivity comes back (NetInfo), and every 60 seconds while online.

Flush rules:

- Process items in `created_at` order, one entity group at a time.
- Use **upsert on `id`**. Replaying the same item twice is then harmless (idempotent).
- For photos: upload the file to Storage first, put the returned path into the payload, then upsert the row.
- On a 4xx error (validation or RLS): mark the item `failed`, keep it, and show it in a "Couldn't sync" list in Settings with Retry / Discard.
- On a 5xx or network error: retry with exponential backoff (2 s, 4 s, 8 s … capped at 5 minutes).
- Show a small sync badge in the header: ✓ synced · ↻ 3 waiting · ⚠ 1 failed.

### Pull (delta sync)

For the offline-capable tables, keep a `last_pulled_at` per table and fetch `where updated_at > last_pulled_at and org_id = :org`, plus the deleted-rows log from §3.7. Merge the results into the React Query cache (and SQLite if you cache tables there).

### Conflicts

- **Last write wins** on `updated_at` for most entities. It's simple, and conflicts are rare because each supervisor usually owns one site's entries.
- **Attendance for one painter on one date at one site** is the classic conflict. Today the table has no unique constraint. Clean up any existing duplicates, then add a unique index on `(labour_id, date, site_id)` and upsert on it, so two phones marking the same painter don't create duplicates.
- **Payroll** can't conflict because it's online-only, and the RPC checks the week isn't already paid.

### Ready-made alternative

If writing the sync engine is too much, **PowerSync** (or ElectricSQL) gives SQLite-on-device synced with Supabase Postgres, with an offline queue built in. It costs a monthly fee after the free tier. Decide at the start of Phase 1. Use the custom outbox if you want no extra vendor, PowerSync if you want to ship faster.

### Realtime (optional)

Subscribe to `attendance` and `weekly_payments` changes for the current org while the Today or Pay screen is open, so the contractor's phone updates when a supervisor marks attendance at the site.

---

## 10. Navigation and screen map

### Bottom tabs (5)

| Tab | Icon | Contents | Web equivalent |
|---|---|---|---|
| **Today** | home | Today's figures, sites running, who's working, pending recoveries, quick actions | `DashboardView` |
| **Attendance** | calendar-check | Date strip, site picker, register list with shift chips (½, 1, 1½, 2), "Copy yesterday", save | `AttendanceView` |
| **Sites** | building | Site list with filters (Ongoing / On Hold / Completed), site detail with top tabs | `SiteListView`, `GoogleSiteDetailView` |
| **Pay** | wallet | Week picker, payroll summary, worker list, worker statement, disburse | `WeeklyPayrollDashboard`, `WorkerPayrollTable` |
| **More** | grid | Painters, Advances, Crew plan, Materials, Equipment, Engineers & builders, Reports, Shade book, Texture studio, Colour visualiser, Settings | Sidebar items |

For supervisors, the Pay tab is replaced with **Crew** (the crew plan), because supervisors can't see payroll.

### Site detail: top tabs (scrollable)

Overview · Attendance · Materials · Expenses · Photos · Stages · Planner · Estimate · Billing (contractor) · Payments (contractor)

### Floating "+" button per screen

| Screen | "+" opens |
|---|---|
| Today | Action sheet: Mark attendance · Add expense · Add material · Take site photo · Give advance |
| Sites | New site |
| Site → Materials | Add material (bottom sheet) |
| Site → Expenses | Add expense with receipt photo |
| Site → Photos | Camera (Before / During / After) |
| Painters | New painter |
| Advances | New advance |
| Equipment | New item, or scan its QR code (see §13) |

### Web → mobile pattern mapping

| Web pattern | Mobile pattern |
|---|---|
| Sidebar | Bottom tabs + More grid |
| `PageHeader` with actions on the right | Large title header + header buttons, or the "+" button |
| `FigureRow` (figures separated by hairlines) | Horizontal scroll of figure tiles, or a 2-column grid |
| `FilterTabs` | Segmented chips under the header |
| Tables (labour, payroll) | List rows with name, key figure and a status chip, tap for detail |
| Drawers / modals | Bottom sheets (`@gorhom/bottom-sheet`) or full-screen stack screens for long forms |
| Hover states | Pressed states (opacity 0.7 or a wash background) |
| Escape to close | Android back button / swipe down |

---

## 11. Module specs

Each module lists the screens, data, logic to reuse, and the acceptance criteria to test against.

### 11.1 Today

- **Data:** sites (Ongoing), today's attendance, this week's payroll overview, unsettled advances, material budget alerts.
- **Logic:** port `useDashboardSummary.ts` (427 lines) into a pure `computeDashboardSummary(input)` in `shared/`.
- **UI:** greeting with date; figure tiles (Working today, Wage today, Due this week, Advances outstanding); list "Sites running" with the runway bar (`ActiveSitesRunwayCard`); "Pending recoveries" list.
- **Done when:** the figures match the web dashboard for the same date and org.

### 11.2 Attendance (most important screen; offline-capable)

- **Data:** active labours, sites (filtered for supervisors), attendance for the selected date, crew assignments for the date.
- **UI:**
  - Date strip (swipe between days) and site picker.
  - One row per painter: name, role, daily wage, and shift chips **Absent · ½ · 1 · 1½ · 2**.
  - "Casual work" toggle per row; optional work stage picker (links to `site_stages`); notes.
  - "Copy from crew plan" and "Copy yesterday" buttons.
  - Sticky footer: "12 present · 13.5 shifts · ₹10,800" and a **Save** button.
- **Write:** offline → outbox; online → `save_attendance_for_date` RPC (add it, §3.5). `wage_for_day = daily_wage × shift_count` is calculated when the entry is saved.
- **Done when:**
  - Marking 20 painters takes under 30 seconds.
  - Saving offline and then reconnecting produces exactly one row per painter per site per date.
  - The web app shows the same entries.

### 11.3 Painters (labours)

- List with search and role filter; tap for a detail screen with profile, wage, phone (tap to call / WhatsApp), last 4 weeks of attendance, balance due, advances, and bank details (contractor only, masked).
- Add / edit form: name, phone, role, daily wage, joined date, notes.
- Soft delete and restore (`is_deleted`, `deleted_at`).
- **Done when:** a wage change applies only to future attendance; past `wage_for_day` values stay the same.

### 11.4 Pay (weekly payroll; contractor only, online-only for paying)

- **Logic:** reuse `payroll-calculator.ts` as-is: `calculateWeekRange`, `computeWorkerWeeklyStatement`, `computeWeeklyPayrollOverview`, `calculateWorkerPreviousPendingBalance`, `dedupeWeeklyPayments`. Copy the existing tests (`payroll-calculator.test.ts`, 231 lines) and keep them passing.
- **UI:**
  - Week picker (Mon–Sun), with the sum row: Gross − Advances + Previous pending = Payable · Paid · Remaining.
  - Worker list: name, shifts, payable, status chip (Paid / Partly paid / Pending).
  - Worker statement: day-by-day shifts per site, advances being deducted (select which ones), previous balance.
  - **Disburse** sheet: amount paying now (default = payable), mode (Cash / PhonePe / GPay), notes → calls `disburse_weekly_payroll` with `p_advance_ids`.
  - Salary slip: generate a PDF and share it on WhatsApp (§15).
  - Bank sheet: printable bank transfer list (from `PrintableBankPayrollSheet`).
- **Guardrails:**
  - Disable Pay while a request is in flight.
  - Use the RPC's duplicate protection, plus a client-side idempotency key: a payment ID generated when the sheet opens.
- **Done when:**
  - Paying part of a week carries the remainder forward to next week, exactly as on the web.
  - The selected advances are marked settled.
  - Double-tapping Pay creates one payment.

### 11.5 Advances

- List grouped by painter with an outstanding total; filter Settled / Unsettled.
- Add: painter, date, amount, reason, mode. Offline-capable (it's a cash handout at site).
- Settlement happens only through payroll disbursement.

### 11.6 Crew plan

- Calendar week view: rows = painters, columns = days, cells = site + shift count (`crew_assignments`).
- Drag or tap to assign; "Copy last week".
- Attendance can be pre-filled from the plan.

### 11.7 Sites

- **List:** cards with site name, client, type chip, status, budget used % bar, last activity.
- **New / edit site:** name, client, address, type (Contract / Labour-Based), client rate per shift, total budget, start / end, status, notes. Option to generate default stages with `generateAllocatedStages`.
- **Detail → Overview:** budget vs spent (labour + material + expenses), profitability (`calculateSiteProfitability`, contractor only), cash flow (`calculateContractSiteCashFlow`), burn-up chart, quick actions.
- **Materials:** list by dispatch date, budget chart (`SiteMaterialBudgetChart`), add material, mark reimbursed (online), share list on WhatsApp.
- **Expenses:** list and add, with a receipt photo from the camera (upload to `site-expense-receipts`).
- **Photos:** grid with filter Before / During / After, star, caption, full-screen viewer, before/after slider.
- **Stages:** ordered list with status, progress, target vs used shifts (`calculateStageBurnDownMetrics`); tap to change status.
- **Planner:** trade stage plans (`trade-shift-planner.ts`): per trade, the stages, sqft per shift, budget, consumed vs ceiling, risk chip (`evaluateStageRisk`).
- **Estimate:** the measurement estimator. Rooms → surfaces → area × rate. `calculateMeasurementTotals` handles discount, tax and total. "Sync to budget" button. Quotation PDF. Optional AI estimate from a photo (§14).
- **Billing (contractor):** weekly billing grid (`getSiteWeeklyBilling`): shifts × client rate per week. Invoice PDF.
- **Payments (contractor):** client payment ledger; add a payment (online).
- **Done when:** every figure on each tab matches the web site detail for the same site.

### 11.8 Materials (all sites)

- Cross-site inventory with filters: site, category, billing status, reimbursed.
- Overrun alerts (material cost vs budget per site: `MaterialCostOverrunTab` logic).

### 11.9 Equipment

- List with status chips (Available / Deployed / Under repair …), location and assignee.
- Item detail: photo, specs, service due, history (transfers + check events).
- **Transfer:** dispatch (from, to, who's carrying it, condition, photo), then **receive** at the other end (condition, photo). Offline-capable.
- **Daily check:** check-out / check-in with condition, cleaned & secured, issues, photo, hours.
- **QR labels:** generate a QR per `equipment_code` for printing; scanning one opens the item (§13).
- Summary figures (`getEquipmentSummary`).

### 11.10 Engineers & builders (contractor only)

- Directory with type filter (Engineer / Builder); detail with referred sites and commission (`getEngineerPortfolioSummary`).
- **Fix first:** the web shows ₹0 totals here (known bug). Fix the summary logic in `shared/` before porting.

### 11.11 Reports

Start with the reports that matter most on a phone. Each one is shown as a list or chart, with Share PDF / Excel:

1. Labour cross-site weekly report (`getLabourWeeklyCrossSiteReport`)
2. Labour reconciliation (`getLabourReconciliation`)
3. Payment mode breakdown (`getPaymentModeBreakdown`)
4. Casual work summary
5. Material cost overrun by site
6. Site profitability (contractor)

All reports are scoped to the fiscal year (April–March), matching `FiscalYearSelector`.

### 11.12 Shade book

- Search brand shades by name or code; filter by brand; save favourites per site.
- Touch-up recipe (`TouchUpRecipeModal`), add custom shade, bulk upload (CSV via the document picker).
- Data: `brandColourCatalogue.ts` + `data/shades`, copied **unchanged**.

### 11.13 Texture studio

- Texture catalogue (`textureCatalog.ts`), estimate calculator (`textureCalculator.ts`), proposal PDF, attach an estimate to a site.
- The 2D room preview can use `@shopify/react-native-skia` for tiling, or a WebView initially.

### 11.14 Colour visualiser (Phase 4)

- **v1:** a WebView that opens the web visualiser route, passing the session token so it runs as the same user. Camera or gallery photo is passed in.
- **v2 (native):** `react-native-skia` for compositing; port `recolour.ts`, `masks.ts`, `floodFill.ts`, `guidedFilter.ts` (pure pixel maths, portable); segmentation with `onnxruntime-react-native` running the same SAM model, or a server-side segmentation edge function.

### 11.15 Settings

- Business profile (name, GSTIN, PAN, address, tagline, logo upload to `contractor-branding`)
- Team: invite or deactivate supervisors, assign sites (`manage-supervisor` function)
- Theme: Light / Dark / System
- Sync status: last synced, waiting items, failed items with Retry / Discard
- App lock toggle, notifications, sign out, app version

---

## 12. Design system (Monsoon Blue on mobile)

Use the same tokens as the web (`src/index.css`). Put them in `src/theme/tokens.ts`:

```ts
export const light = {
  canvas: '#E9EEF4', surface: '#FFFFFF',
  wash: '#F4F7FA', wash2: '#EBF0F6', wash3: '#DFE6EF',
  line: '#D5DEE8', line2: '#B9C6D6',
  ink: '#142033', ink2: '#45536A', ink3: '#5F6C84',
  inverse: '#142033',
  acc: '#2F5F98', accInk: '#2F5F98',
  ok: '#2D7340', warn: '#A0600C', bad: '#B3362B',
};

export const dark = {
  canvas: '#0F1520', surface: '#161E2B',
  wash: '#1A2331', wash2: '#1F2938', wash3: '#263244',
  line: '#253042', line2: '#344157',
  ink: '#E4EAF2', ink2: '#B4C0D0', ink3: '#8E9BB0',
  inverse: '#22304A',
  acc: '#3A6FAD', accInk: '#8DB4E6',
  ok: '#2D7340', warn: '#A0600C', bad: '#B3362B',
};

// Module chips (decorative only: tab icons, section markers, charts)
export const moduleChip = {
  overview: '#56627D', people: '#D6A03A', sites: '#4F84B8',
  money: '#6A6FC4', stock: '#4C9A97', colour: '#9C5A96',
};
```

**Tints.** The web derives wash and line tints with `color-mix()`. React Native has no `color-mix`, so precompute them with a small helper at build time (e.g. `mix(acc, surface, 0.12)` using `culori` or `chroma-js`) and store them as tokens: `accWash`, `accWash2`, `accLine`, `okWash`, `okInk`, …

**Type.** Archivo. Variable fonts are uneven on Android, so load static instances: Archivo Regular 400, Medium 500, SemiBold 600, Bold 700, plus SemiCondensed for headings (matching the web's `font-stretch: 88%`). Use `fontVariant: ['tabular-nums']` on all money and figure text.

| Style | Size / line height | Weight |
|---|---|---|
| Large title | 28 / 34 | SemiBold, semi-condensed |
| Title | 20 / 26 | SemiBold |
| Body | 15 / 22 | Regular |
| Label | 13 / 18 | Medium |
| Figure | 22 / 28 | SemiBold, tabular |
| Caption | 12 / 16 | Regular, `ink3` |

**Shape.** Radius 6 for buttons and inputs, 10 for cards, 12 for sheets. No drop shadows; separate with `line` hairlines and `wash` backgrounds, as on the web.

**Components to build first:** `Button` (primary = `acc` fill + white text; secondary = surface + `line2` border; destructive = `bad`), `Field`, `Select` (bottom-sheet list), `Chip`, `FigureTile`, `FilterTabs`, `ListRow`, `Sheet`, `EmptyState`, `SyncBadge`, `MoneyText` (₹ with Indian grouping, `formatINR`).

**Accessibility.**
- Touch targets ≥ 44 pt.
- Contrast: text on `acc` is white. `ink3` on `canvas` passes AA for small text; keep it that way when adding tints.
- Support the system font scale up to 1.3× without clipping.
- Label icons for screen readers.

**Language.** Plan for English and Tamil from the start: put all strings in `i18n/en.json` / `i18n/ta.json` with `i18next`. Supervisors and painters may prefer Tamil.

---

## 13. Phone features

| Feature | Where | Library |
|---|---|---|
| Camera for site photos and receipts | Photos, Expenses, Equipment | `expo-camera` / `expo-image-picker` |
| Compress before upload (max 1600 px, JPEG 0.7) | All uploads | `expo-image-manipulator` |
| Tap to call / WhatsApp a painter or client | Painter, site detail | `Linking.openURL('tel:…')`, `https://wa.me/91…` |
| Share PDFs and lists to WhatsApp | Payroll, quotations, materials | `expo-sharing` |
| QR scan for equipment | Equipment | `expo-camera` barcode scanning |
| Geo-tag attendance / photos (optional; ask the business first) | Attendance, Photos | `expo-location` |
| Haptics on save / pay | Attendance, Pay | `expo-haptics` |
| Biometric app lock | Settings | `expo-local-authentication` |
| UPI deep link to pay a painter (optional, later) | Pay | `upi://pay?pa=…&am=…` intent. Only opens the UPI app; the payment still has to be recorded in PaintPro. |

---

## 14. AI features

The web has two AI endpoints in `server.ts` (Gemini, guarded by auth and a rate limit):

- `POST /api/ai/estimate-measurements`: photo → wall and area estimate
- `POST /api/ai/suggest-room-texture`: room photo → texture suggestions

**Move both to Supabase Edge Functions** (`ai-estimate-measurements`, `ai-suggest-room-texture`):

- Keep `GEMINI_API_KEY` as an Edge Function secret (`supabase secrets set GEMINI_API_KEY=…`). Never put it in the app.
- `verify_jwt: true`, so only signed-in users can call them.
- Keep the per-user rate limit (e.g. 20 per 10 minutes) with a small `ai_usage(user_id, called_at)` table.
- Mobile calls `supabase.functions.invoke('ai-estimate-measurements', { body: { imageBase64, … } })`, with the image compressed first.
- The web app can switch to the same functions, after which `server.ts` is no longer needed in production.

---

## 15. PDF, Excel and sharing

| Document | Web source | Mobile approach |
|---|---|---|
| Salary slip | `SalarySlipModal`, `pdfExportEngine.ts` | HTML template → `expo-print.printToFileAsync` → `expo-sharing` |
| Bank payroll sheet | `PrintableBankPayrollSheet` | Same |
| Quotation | `SiteMeasurementQuotationModal` | Same, with logo + GSTIN from `profiles` |
| Client invoice | `ClientInvoiceModal` | Same |
| Texture proposal | `TextureProposalModal` | Same |
| Material / attendance report | `SiteMaterialAttendanceReportModal` | Same |
| Payroll Excel export | `PayrollExportModal` (exceljs) | exceljs → base64 → `FileSystem.writeAsStringAsync` → share |

Keep the templates in `src/features/documents/templates/*.ts` as functions `(data) => html`, styled with the Monsoon Blue tokens and Archivo (embed the font as base64 in the HTML so it prints the same on every phone).

---

## 16. Notifications

Local notifications (no server needed):

| When | Message |
|---|---|
| Every day at 6 pm, if today's attendance isn't saved | "Attendance not marked for {site} today" |
| Saturday 5 pm (or the chosen pay day) | "{n} painters to pay this week · ₹{total}" |
| Equipment `service_due_date` within 3 days | "{item} service due on {date}" |
| Outbox has failed items | "3 entries couldn't sync — tap to review" |

Push notifications later (Expo push + an Edge Function + database webhooks): "Suresh marked attendance at Kumar Residence", "Payment recorded".

---

## 17. Testing

| Level | What | Tool |
|---|---|---|
| Unit | All `shared/` calculators. Copy the web's existing tests (payroll-calculator, stage-allocator, brandColourCatalogue, labourBankService, visualiser) and keep them green. | Jest |
| Unit | zod schemas, outbox flush (idempotency, retry, failure) | Jest + mocked Supabase |
| Component | Attendance register, Disburse sheet, forms | React Native Testing Library |
| Integration | Repositories against a **Supabase branch** or local Supabase (`supabase start`) with seed data | Jest |
| RLS | A supervisor can't read `client_payments`, `labour_bank_accounts` or unassigned sites; one org can't read another's rows | SQL tests (pgTAP) or Jest with two test users |
| End-to-end | Sign in → mark attendance offline → reconnect → check web; disburse payroll; add an expense with a photo | Maestro |
| Parity | For one fixed seed org, compare dashboard, payroll and site figures between web and mobile | Script that calls both calculation paths |

Device matrix: a low-end Android (2–3 GB RAM, Android 10), a mid-range Android, an iPhone SE-size screen, and a large iPhone.

---

## 18. Build, release and environments

### Environments

| Env | Supabase | App variant | Use |
|---|---|---|---|
| development | Supabase **branch** or local stack | `com.paintpro.app.dev` | Daily development |
| preview | Staging branch | `com.paintpro.app.preview` | Internal testers (EAS internal distribution) |
| production | `ozlropfbwmzgyilzlldp` | `com.paintpro.app` | Play Store / App Store |

Never develop against the production database. Create a Supabase branch for development and testing.

### `app.config.ts` essentials

```ts
export default {
  name: process.env.APP_VARIANT === 'production' ? 'PaintPro' : `PaintPro (${process.env.APP_VARIANT})`,
  slug: 'paintpro',
  scheme: 'paintpro',
  ios: { bundleIdentifier: bundleIdFor(process.env.APP_VARIANT), supportsTablet: true },
  android: {
    package: bundleIdFor(process.env.APP_VARIANT),
    permissions: ['CAMERA'], // add ACCESS_FINE_LOCATION only if geo-tagging is enabled
  },
  plugins: ['expo-router', 'expo-secure-store', 'expo-camera', 'expo-image-picker', 'expo-notifications', 'expo-font'],
  extra: { eas: { projectId: '…' } },
};
```

`.env` (Expo reads variables that start with `EXPO_PUBLIC_`):

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_SENTRY_DSN=
```

The anon / publishable key is safe to ship in the app because RLS protects the data. The Gemini key and the Supabase service role key never go into the app.

### Release

1. `eas build --profile preview --platform android` → share the link with 2–3 supervisors for a week of real site use.
2. `eas build --profile production` → `eas submit` to the Play Console (internal testing → closed testing → production) and App Store Connect (TestFlight → review).
3. JS-only fixes go out via `eas update --channel production`. Native changes need a new build.
4. Store listing needs: a privacy policy URL (the app collects names, phone numbers, bank details and photos), a data safety form (Play), and app privacy details (Apple). Account deletion must be available inside the app for both stores.

### CI

GitHub Actions on every pull request: `tsc --noEmit`, `jest`, `eslint`. On merge to main: an EAS preview build. The web repo already has `.github/workflows/ci.yml` to copy from.

---

## 19. Roadmap and milestones

Estimates assume one developer working full-time. Adjust them to your pace.

| Phase | Scope | Est. | Exit criteria |
|---|---|---|---|
| **0. Prep** | §3 database fixes: push local data, retire duplicate tables, buckets, RLS checks, `updated_at` triggers, indexes, new RPCs; generate types; set up a Supabase dev branch | 1 week | Row counts correct, RLS tests pass, types generated |
| **1. Foundation** | Expo project, monorepo/shared package, theme + components, Supabase client + auth (contractor + supervisor), role helper, React Query + persistence, outbox + sync engine, navigation shell | 2 weeks | Sign in on Android and iOS; empty tabs; offline write of a test entity round-trips |
| **2. Field MVP** (supervisors can use it daily) | Today, Attendance (offline), Painters, Sites list + detail (Overview, Materials, Expenses, Photos, Stages), Advances (offline), Crew plan | 3–4 weeks | Pilot with 2–3 supervisors for a week at real sites; zero duplicate attendance |
| **3. Money + admin** (contractor) | Pay (statement, disburse via RPC, salary slip PDF, bank sheet, Excel), client payments, billing grid, invoices, estimate + quotation PDF, Planner, Equipment (transfers, checks, QR), Engineers & builders, Settings + Team | 3–4 weeks | Payroll figures match the web for 4 past weeks; contractor runs a real pay week from the phone |
| **4. Colour + AI** | Shade book, Texture studio, AI estimate (Edge Function), Colour visualiser (WebView v1), Reports | 2–3 weeks | All web modules available on mobile |
| **5. Polish + launch** | Tamil, notifications, app lock, performance on low-end Android, crash-free sessions ≥ 99.5%, store listings, privacy policy, account deletion | 1–2 weeks | Live on the Play Store (and the App Store if needed) |

**Total: about 12–16 weeks** to full parity. The field MVP (end of Phase 2) is usable after about 6–7 weeks.

---

## 20. Risks and how to handle them

| Risk | Impact | Mitigation |
|---|---|---|
| Web data still in `localStorage`, not in Supabase | Mobile shows empty or partial data | Phase 0 push and verify; long term, make the web read from Supabase too (the same repositories in `shared/`) |
| Duplicate attendance from offline + another device | Wrong wages | Unique `(labour_id, date, site_id)`, upsert, save-day RPC |
| Double payment from a flaky network | Money lost | Online-only, RPC with idempotency key, disabled button while sending |
| RLS gaps (insert without `WITH CHECK`, "Allow all" leftovers) | Data leak across organisations | §3.4 checks + automated RLS tests in CI |
| Schema drift between web and mobile | Crashes, silent column loss | Generated types, zod validation, one migrations folder |
| Low-end Android performance | Slow lists, crashes | FlashList, image compression, avoid heavy charts on first paint, test on a 2 GB device |
| Large photo uploads on mobile data | Slow, costly | Compress, upload on Wi-Fi option, background retry via the outbox |
| Engineers ₹0 bug and other web bugs carried over | Wrong figures on two platforms | Fix in `shared/` once; parity tests |
| `storage.ts` logic is hard to separate | Slower port | Move one pure function at a time into `shared/` with a test before using it on mobile |

---

## 21. Checklists

### Phase 0 database checklist

- [ ] Push all web local data to Supabase; `labours` row count > 0
- [ ] Confirm `security_hardening` migration applied; no "Allow all" policies remain
- [ ] Every INSERT policy has `WITH CHECK` on `org_id`/`user_id`
- [ ] `org_id` back-filled and NOT NULL
- [ ] `user_profiles`, `salary_advances` retired (after checking references)
- [ ] Buckets: `site-photos`, `equipment-photos`, `contractor-branding` created; `site-expense-receipts` made private; storage RLS by `{org_id}/` prefix
- [ ] `site_photos` has `stage_category`, `is_starred`
- [ ] `updated_at` + trigger on every table; deletion log or `deleted_at`
- [ ] Unique `(labour_id, date, site_id)` on `attendance`
- [ ] Indexes from §3.6
- [ ] RPCs: `save_attendance_for_date`, equipment transfer pair, `mark_materials_reimbursed`
- [ ] AI Edge Functions deployed with `GEMINI_API_KEY` secret
- [ ] Types generated into `shared/types/database.ts`
- [ ] Supabase dev branch created with seed data

### Definition of done for each screen

- [ ] Works in light and dark
- [ ] Works offline (cached read; queued write or a clear "Needs internet")
- [ ] Role rules applied (supervisor view checked)
- [ ] Loading, empty and error states
- [ ] Figures match the web for the same data
- [ ] Touch targets ≥ 44 pt; font scale 1.3× OK
- [ ] Strings in i18n files
- [ ] Unit tests for any new logic in `shared/`

### Launch checklist

- [ ] Crash reporting live; no P1 crashes in the pilot
- [ ] Privacy policy URL, Play data safety form, Apple privacy labels
- [ ] In-app account deletion
- [ ] Production build signed; OTA update channel set
- [ ] Support contact (WhatsApp number) in Settings
- [ ] Backup / restore plan for Supabase (Point-in-time recovery on a paid plan)

---

*Keep this guide in the repo (`docs/MOBILE_APP_DEVELOPMENT.md`) and update it as decisions change.*
