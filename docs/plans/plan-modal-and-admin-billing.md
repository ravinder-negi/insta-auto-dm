# Plan Modal, Admin Plans Panel & Billing Implementation Plan

Branch: `feat/plan-modal`

## Completed (UI Foundation)
- [x] `src/components/billing/PlanModal.tsx` — Portal-based plan comparison modal with Monthly / Yearly toggle (`Save 20%`), Free / Pro / Business tiers, and toast feedback.
- [x] `src/components/billing/ManagePlanButton.tsx` — Client trigger for server-rendered pages.
- [x] Wired triggers into:
  - `src/components/layout/DashboardShell.tsx` (desktop sidebar dock & mobile drawer)
  - `src/components/layout/UserMenu.tsx` ("Plan & billing" menu item)
  - `src/app/dashboard/settings/page.tsx` ("Plan" settings card)

---

## Phase 1: Database Schema & RLS (Supabase) — Done
Migration: `supabase/migrations/20261203020000_create_plans_and_subscriptions.sql` + types in `src/types/index.ts`.
- [x] Reuse existing `public.admin_users` allowlist table (instead of adding `is_admin` to `profiles`, which users can update).
- [x] `public.plans` table (`slug`, `name`, `tagline`, `monthly_price_cents`, `yearly_price_cents`, `currency`, `features`, `limits`, `is_popular`, `is_active`, `sort_order`, `provider_monthly_id`, `provider_yearly_id`) with RLS + Data API grants.
- [x] `public.subscriptions` table (`user_id`, `plan_id`, `billing_cycle`, `status`, `provider_*`, `current_period_*`, `cancel_at_period_end`) with RLS + Data API grants.
- [x] Seeded **Free**, **Pro**, and **Business** rows.

### Feature & Limit Matrix (`limits` JSONB)
| Key | Free | Pro | Business |
|---|---|---|---|
| `max_accounts` | `1` | `3` | `10` |
| `max_rules` | `3` | `null` (unlimited) | `null` (unlimited) |
| `max_monthly_dms` | `500` | `10000` | `null` (unlimited) |
| `max_flows` | `1` | `null` (unlimited) | `null` (unlimited) |
| `allow_broadcasts` | `false` | `true` | `true` |
| `allow_lead_magnets` | `false` | `true` | `true` |
| `allow_products` | `false` | `true` | `true` |
| `allow_csv_export` | `false` | `true` | `true` |
| `full_analytics` | `false` (7 days) | `true` | `true` |
| `remove_branding` | `false` | `false` | `true` |

---

## Phase 2: Admin Panel (`/dashboard/admin/plans`) — Done
- [x] **Admin Auth Guard (`src/lib/auth/admin.ts`):** `isCurrentUserAdmin`, `requireAdminPage`, `requireAdminUser` backed by `public.admin_users`.
- [x] **Admin Nav Link:** `DashboardShell` shows an **Admin** link (`/dashboard/admin/plans`) when `isAdmin` is `true`.
- [x] **Plans Management UI (`src/app/dashboard/admin/plans/page.tsx` + `AdminPlansClient.tsx` + `AdminPlanFormModal.tsx`):** Create, edit, archive/activate, delete (if 0 subscribers), edit structured quotas/feature flags, and assign plans to users.
- [x] **Server Actions (`src/features/admin/plans/actions.ts`):** `createPlan`, `updatePlan`, `togglePlanStatus`, `deletePlan`, `assignUserPlan` guarded by `requireAdminUser()`.

---

## Phase 3: Dynamic `PlanModal` & Usage Overview — Done
- [x] **Billing Data Helper (`src/lib/billing/plans.ts`):** `getUserBillingContext(userId)` fetches active `plans` and the user's `subscription` (with graceful fallback to default tiers before migration).
- [x] **Shared `BillingProvider` (`src/components/billing/BillingProvider.tsx`):** Provides live `plans`, `currentPlanId`, and `openPlanModal()` to `DashboardShell`, `UserMenu`, and `ManagePlanButton`.
- [x] **Dynamic `PlanModal` (`src/components/billing/PlanModal.tsx`):** Renders plans from Supabase and marks the user's active plan.
- [x] **Settings Plan Card (`src/app/dashboard/settings/page.tsx`):** Displays active plan name, billing cycle, and live usage (`accountCount` / `ruleCount` vs. plan limits).

---

## Phase 4: Usage Limit Enforcement — Done
- [x] **Limit Helper (`src/lib/billing/limits.ts`):** `checkPlanLimit(userId, resource)` checks `accounts`, `rules`, `flows`, `broadcasts`, `lead_magnets`, and `products` against the user's active plan `limits`.
- [x] **Server Action Enforcement:** Wired `checkPlanLimit` into `createRule`, `createFlow`, `createBroadcast`, `createLeadMagnet`, and `createProduct`.

---

## Phase 5: Payment Gateway (Stripe / Razorpay) — Done
1. [x] `POST /api/billing/checkout` — Create checkout session for selected `plan_id` + `billing_cycle` (routes existing Stripe subscribers to Portal to avoid double-billing).
2. [x] `POST /api/billing/portal` — Redirect users to manage payment methods or cancel (Stripe Billing Portal + Razorpay subscription management/cancellation).
3. [x] `POST /api/webhooks/billing` — Verify webhook signature (`stripe-signature` / `x-razorpay-signature`) and update `subscriptions` via `createAdminClient()` with idempotency tracking.

---

## Phase 6: Verification
- Verify RLS blocks non-admins from reading/modifying admin data.
- Test creating/editing a plan in `/dashboard/admin/plans` and confirm `PlanModal` updates live.
- Run `npm run lint`, `npx tsc --noEmit`, and `npx next build --webpack`.
