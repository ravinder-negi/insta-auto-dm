# Admin Setup, Plans & Feature-Gating Guide

This document explains how the **Admin Plans & Billing** system and per-plan feature/quota controls work across DMLink. Follow these patterns whenever adding new admin controls, subscription limits, or plan-gated product features.

---

## 1. Core Architecture & Principles

DMLink uses a **3-layer plan enforcement architecture** backed by a single `PlanLimits` schema:

1. **Single Schema & Safe Defaults (`PlanLimits`)**
   - All numeric quotas (`number | null`, where `null` = unlimited) and boolean feature flags live on [`PlanLimits`](../src/types/index.ts).
   - [`DEFAULT_PLAN_LIMITS`](../src/lib/plans/limits.ts) defines the defaults for **both** newly created plans in the admin panel and legacy/fallback normalization via [`normalizePlanLimits()`](../src/lib/plans/limits.ts).
   - [`FALLBACK_PLANS`](../src/lib/billing/plans.ts) uses `{ ...DEFAULT_PLAN_LIMITS }` directly for the fallback `free` plan so fallback and admin defaults stay aligned.

2. **Server-Resolved Billing Context**
   - [`getUserBillingContext(userId)`](../src/lib/billing/plans.ts) fetches active plans (`plans.is_active = true`) and the user's row from `subscriptions`.
   - **Entitlement rule:** A user receives a plan from `subscriptions` **only** when `status` is `'active'` or `'trialing'` (including grandfathered archived plans). Otherwise (no row, `'past_due'`, or `'canceled'`), the user falls back to the `'free'` plan (`slug = 'free'`, or first active plan).
   - [`DashboardLayout`](../src/app/dashboard/layout.tsx) loads billing context once per request and passes `plans`, `currentPlan`, and `currentPlanId` into [`DashboardShell`](../src/components/layout/DashboardShell.tsx) and [`BillingProvider`](../src/components/billing/BillingProvider.tsx).

3. **Defense in Depth (Never UI-Only)**
   - **Sidebar & Pages:** Hide/lock nav items in `DashboardShell` and gate server routes with [`checkPageFeatureAccess()`](../src/lib/billing/pageGate.tsx).
   - **Client Components:** Read `currentPlan` and `openPlanModal()` from `useBilling()`, display `ProFeatureBadge` / `PlanLimitNotice` / `PlanLimitModalCard`, and open the upgrade modal on locked actions.
   - **Server Enforcement (Mandatory):** Every create/update/toggle server action, API route, and Edge Function must enforce limits independently on the server via [`src/lib/billing/limits.ts`](../src/lib/billing/limits.ts) or SQL RPCs.

---

## 2. Admin Access Control & Routes

### Authorization Helpers ([`src/lib/auth/admin.ts`](../src/lib/auth/admin.ts))
Admin privileges are allowlisted in `public.admin_users`:
- `isCurrentUserAdmin()`: Returns boolean for UI navigation visibility.
- `requireAdminPage()`: Server Component guard — redirects to `/login` if signed out, or `/dashboard` if not in `admin_users`.
- `requireAdminUser()`: Server Action / API guard — throws `"Unauthorized"` / `"Forbidden"` if not an admin.

**Rule:** Always call `requireAdminPage()` on every `/dashboard/admin/**` page and `requireAdminUser()` at the top of every admin server action.

### Admin Routes & Components
| Route / File | Purpose |
| --- | --- |
| [`/dashboard/admin/plans`](../src/app/dashboard/admin/plans/page.tsx) | Lists plans (with active user counts) and paginated users (`search`, `plan` filter, inline plan/cycle/status assignment). |
| [`/dashboard/admin/plans/new`](../src/app/dashboard/admin/plans/new/page.tsx) | Dedicated page to create a new plan using `AdminPlanForm`. |
| [`/dashboard/admin/plans/[id]`](../src/app/dashboard/admin/plans/%5Bid%5D/page.tsx) | Dedicated page to edit an existing plan using `AdminPlanForm`. |
| [`AdminPlansClient.tsx`](../src/features/admin/plans/components/AdminPlansClient.tsx) | Plans grid (`X users` badge links directly to Users tab filtered by plan, Archive/Activate/Delete actions) + Users table (plan filter pills, search, pagination, assign plan). |
| [`AdminPlanForm.tsx`](../src/features/admin/plans/components/AdminPlanForm.tsx) | Full-width 2-column editor: **6 horizontal section tabs** (`Plan details`, `Accounts`, `AutoDMs`, `DM Flows`, `Broadcasts`, `Link-in-Bio`) + sticky `370px` live preview card, bullet generator, and billing provider IDs. |
| [`actions.ts`](../src/features/admin/plans/actions.ts) | Server actions (`createPlan`, `updatePlan`, `togglePlanStatus`, `deletePlan`, `assignUserPlan`) using `createAdminClient()` and calling `revalidatePlanPaths()`. |

### Important Admin Form Behaviors (`AdminPlanForm.tsx`)
- **6-Tab Organization:** Controls are grouped into tabs matching the product (`Plan details`, `Accounts`, `AutoDMs`, `DM Flows`, `Broadcasts`, `Link-in-Bio`). Keep `Monthly DM sending limit` and `CSV lead export` in `Plan details`, and `Full analytics` + `Remove DMLink branding` in `Link-in-Bio` under **Analytics & Branding**.
- **Hidden Tab Validation:** Because inactive tab panels unmount from the DOM, the form uses `noValidate` and validates required fields (`name`, `slug`, non-negative prices) in `handleSubmit`, automatically switching back to the `basics` tab and showing the inline error if validation fails.
- **Reset to New-Plan Defaults:** When editing an existing plan, the **`Reset to new-plan defaults`** button populates `limits` with `{ ...DEFAULT_PLAN_LIMITS }`.
- **Save Revalidation:** `revalidatePlanPaths()` revalidates `/dashboard/admin/plans`, `/dashboard/settings`, and `/dashboard` layout so sidebar locks and billing context update immediately.

---

## 3. Database Tables, RPCs & Migration Rules

### Core Tables ([`20261203020000_create_plans_and_subscriptions.sql`](../supabase/migrations/20261203020000_create_plans_and_subscriptions.sql))
- `public.admin_users`: Admin allowlist (`id uuid primary key references auth.users`).
- `public.plans`: Plan metadata (`slug` unique, `name`, `tagline`, `monthly_price_cents`, `yearly_price_cents`, `currency`, `features` jsonb, **`limits` jsonb**, `is_popular`, `is_active`, `sort_order`, `provider_monthly_id`, `provider_yearly_id`). Trigger ensures single `is_popular` plan.
- `public.subscriptions`: One row per user (`user_id unique references public.profiles(id) on delete cascade`), `plan_id`, `billing_cycle` (`'monthly' | 'yearly'`), `status` (`'active' | 'trialing' | 'past_due' | 'canceled'`).

### Security-Definer SQL RPCs
- `check_monthly_dm_quota(p_instagram_account_id uuid, p_needed integer)` ([migration](../supabase/migrations/20261204020000_monthly_dm_quota.sql)):
  - Resolves owning user's active/trialing plan (or Free fallback) and counts sent DMs in the current UTC month across `automation_executions` and broadcast `scheduled_dms`.
  - Called by the Supabase Edge Function [`instagram-webhook`](../supabase/functions/instagram-webhook/index.ts).
- `admin_plan_usage_summary()` ([migration](../supabase/migrations/20261204080000_admin_plan_user_breakdown.sql)):
  - Returns `active_users`, `trialing_users`, `sub_rows`, and `total_users` per plan, counting implicit Free users (no subscription row or non-entitled status) under the Free plan.
- `admin_list_users(search_query text, page_num integer, page_size integer, filter_plan_id uuid)` ([migration](../supabase/migrations/20261204080000_admin_plan_user_breakdown.sql)):
  - Server-side paginated user search + optional effective-plan filtering for the Users tab.

All three RPCs revoke public access and grant `execute` to `service_role` only.

### Migration Naming & Idempotency Rules
- **Unique timestamps required:** Supabase tracks migrations by the `YYYYMMDDHHMMSS` prefix in `supabase_migrations.schema_migrations`. Never reuse a timestamp prefix on two files.
- **Backfilling `limits` JSONB:**
  - To add new flags/quotas **without** overwriting existing customized plan values:
    `set limits = jsonb_build_object(...) || coalesce(limits, '{}'::jsonb)`
  - Notice `||` gives precedence to the **right-hand** operand (`limits`), so existing saved keys remain intact while missing keys receive defaults.
  - Only overwrite existing keys intentionally (as in [`20261204070000_sync_free_plan_limits_to_defaults.sql`](../supabase/migrations/20261204070000_sync_free_plan_limits_to_defaults.sql) targeting `where slug = 'free'`).

---

## 4. Current `PlanLimits` Key Reference

### Workspace & Quotas
| Key | Type | New/Free Default | Where Enforced |
| --- | --- | --- | --- |
| `max_monthly_dms` | `number \| null` | `500` | `checkPlanLimit(..., "monthly_dms")` in Broadcasts; `check_monthly_dm_quota` RPC in Edge Function |
| `allow_csv_export` | `boolean` | `false` | `LeadsTable.tsx` (Rules, Flows & Lead Magnet leads) |
| `full_analytics` | `boolean` | `false` | `/dashboard/analytics` (Link-in-Bio analytics beyond 7 days) |
| `remove_branding` | `boolean` | `false` | Public `[username]` templates (`Original`, `Centered`, `Noir`) & dashboard previews |

### Automation Modules
- **Accounts:**
  - `allow_accounts` (`true`), `max_accounts` (`1`) — sidebar, `/dashboard/accounts`, OAuth `/api/instagram/connect` & `/api/instagram/callback`
  - `allow_post_insights` (`false`) — `AccountsList.tsx` Posts tab & `/api/instagram/insights` (403)
- **AutoDMs (`rules`):**
  - `allow_rules` (`true`), `max_rules` (`3`) — sidebar, `/dashboard/rules/**`, `rules/actions.ts`
  - `max_rule_keywords` (`1`), `max_rule_excluded_keywords` (`5`), `max_rule_public_replies` (`1`, clamped `1..20`)
  - Inner toggles: `allow_rule_story_reply` (`false`), `allow_rule_post_share` (`false`), `allow_rule_dm_keyword` (`false`), `allow_rule_live_comment` (`false`), `allow_rule_any_media` (`false`), `allow_rule_any_keyword` (`false`), `allow_rule_excluded_keywords` (`false`), `allow_rule_public_reply` (`true`), `allow_rule_follow_gate` (`false`), `allow_rule_email_capture` (`false`), `allow_rule_buttons` (`true`), `allow_rule_card` (`false`), `allow_rule_attachments` (`false`), `allow_rule_followups` (`false`)
  - Enforced via `checkRulePlanFeatures()` in [`src/lib/billing/limits.ts`](../src/lib/billing/limits.ts) and wizard steps (`TriggerStep`, `PostStep`, `KeywordStep`, `MessageStep`). When `allow_rule_email_capture` is `false`, the leads mail icon in `RulesTable.tsx` is hidden and `/dashboard/rules/[id]/leads` is gated.
- **DM Flows (`flows`):**
  - `allow_flows` (`true`), `max_flows` (`1`) — sidebar, `/dashboard/flows/**`, `flows/actions.ts`
  - `max_flow_keywords` (`1`), `max_flow_excluded_keywords` (`5`), `max_flow_steps` (`2`), `max_flow_public_replies` (`1`, clamped `1..20`)
  - Inner toggles: `allow_flow_any_media` (`false`), `allow_flow_any_keyword` (`false`), `allow_flow_excluded_keywords` (`false`), `allow_flow_branching` (`true`), `allow_flow_options` (`true`), `allow_flow_email_capture` (`false`), `allow_flow_buttons` (`true`), `allow_flow_attachments` (`false`), `allow_flow_followups` (`false`), `allow_flow_public_reply` (`true`)
  - Enforced via `checkFlowPlanFeatures()` in [`src/lib/billing/limits.ts`](../src/lib/billing/limits.ts) and DM Flow wizard steps. When `allow_flow_email_capture` is `false`, the leads mail icon in `FlowsTable.tsx` is hidden and `/dashboard/flows/[id]/leads` is gated.
- **Broadcasts:**
  - `allow_broadcasts` (`false`) — sidebar, `/dashboard/broadcasts`, `broadcasts/actions.ts`

### Link-in-Bio Modules
- **Creator profile:** `allow_profile` (`true`) — no inner locks
- **Links:** `allow_links` (`true`), `max_links` (`3`), `allow_link_custom_icon` (`false`) — `checkLinkPlanFeatures()`, `LinkForm.tsx`, `LinkFormModal.tsx`
- **Social accounts:** `allow_socials` (`true`), `max_socials` (`3`, UI input max `7`) — `checkPlanLimit(..., "socials", { needed })`, `socials/actions.ts`, `SocialsForm.tsx`
- **Lead magnets:** `allow_lead_magnets` (`false`), `max_lead_magnets` (`1`) — `lead-magnets/actions.ts`, `LeadMagnetFormModal.tsx`
- **Products:** `allow_products` (`false`), `max_products` (`3`), `allow_product_featured` (`false`) — `checkProductPlanFeatures()`, `products/actions.ts`, `ProductForm.tsx`, `ProductFormModal.tsx`, `ProductsList.tsx`
- **Design & theme:** `allow_theme` (`true`), `allow_theme_templates` (`false` — `original` always allowed, locks `centered` & `noir`), `allow_custom_brand_color` (`false` — `THEME_COLOR_PRESETS` always allowed), `allow_theme_fonts` (`false` — `sans` always allowed, locks `serif` & `mono`) — `checkThemePlanFeatures()`, `theme/actions.ts`, `ThemeForm.tsx`

---

## 5. Conventions When Adding Gating to Existing Domains

### Creating vs. Editing Quota Rule
Always differentiate **creating new items** from **editing/toggling/reordering existing items**:
- On **create** (`createRule`, `createFlow`, `createLink`, `createLeadMagnet`, `createProduct`, `get*FormData()` with no `id`): call `checkPlanLimit(userId, resource)` so count limits are checked (`PLAN_LIMIT_REACHED`).
- On **edit / toggle / reorder** (`update*`, `toggle*`, `reorder*`, `get*FormData(id)` with an `id`): pass **`{ featureOnly: true }`** to `checkPlanLimit(userId, resource, { featureOnly: true })` so users at their quota can still edit or disable existing items, then run the inner-feature checker (`checkLinkPlanFeatures`, `checkProductPlanFeatures`, etc.).

### Consistent UI Components
Use these shared billing components instead of custom ad-hoc UI:
- **Route gate (Server Components):** `checkPageFeatureAccess(featureKey, { featureName, description })` returning `<PlanFeatureGate />`.
- **Inline error banner (Forms):** `<PlanLimitNotice error={state.error} code={state.code} />` — automatically renders the **Upgrade plan** button when `code === "PLAN_LIMIT_REACHED"`.
- **Create/Edit Modal blocker:** `<PlanLimitModalCard message={...} code={...} limitTitle="..." onClose={onClose} />` inside `LinkFormModal`, `RuleFormModal`, `FlowFormModal`, `LeadMagnetFormModal`, `ProductFormModal`.
- **Inline Pro badge on controls:** `<ProFeatureBadge />` next to locked options, triggering `openPlanModal()` on click.

---

## 6. Checklist: Adding a New Plan-Gated Feature

Whenever building a new feature or gating an existing one in the future, follow every step in order:

1. **Types & Normalization**
   - Add the quota or boolean flag to `PlanLimits` in [`src/types/index.ts`](../src/types/index.ts).
   - Add its default value, `PlanFeatureKey` union member (if boolean), and fallback handling inside `normalizePlanLimits()` in [`src/lib/plans/limits.ts`](../src/lib/plans/limits.ts).
   - Update paid tiers (`pro`, `business`) in `FALLBACK_PLANS` in [`src/lib/billing/plans.ts`](../src/lib/billing/plans.ts) (`free` inherits `DEFAULT_PLAN_LIMITS`).
2. **Database Migration**
   - Create a new migration in `supabase/migrations/` with a unique `YYYYMMDDHHMMSS` timestamp backfilling the new key onto existing `plans.limits` rows (`Free` vs paid tiers).
   - Also update `DEFAULT_PLAN_LIMITS` / sync if needed.
3. **Admin Plan Builder (`AdminPlanForm.tsx`)**
   - Add the toggle/quota inside the matching tab (`AUTOMATION_SECTIONS`, `LINK_IN_BIO_SECTIONS`, or `LINK_IN_BIO_EXTRAS` / `Plan details`) so it fits inside `SectionModuleCard` cleanly.
   - Update `QuotaKey` and `buildSuggestedBullets()` if relevant.
4. **Server & API/Webhook Enforcement**
   - Update `checkPlanLimit()` or add/extend the domain's `check*PlanFeatures()` helper in [`src/lib/billing/limits.ts`](../src/lib/billing/limits.ts).
   - Return `{ error, code: "PLAN_LIMIT_REACHED" }` from server actions (remember `{ featureOnly: true }` on edits/toggles/reorders) and HTTP `403` from API routes.
   - If runtime execution happens inside `supabase/functions/instagram-webhook`, check plan limits via SQL RPC or Supabase query there as well.
5. **Client UI Gating**
   - Read limits via `useBilling()`, show `<ProFeatureBadge />` on locked controls, open `openPlanModal()` on click, and use `<PlanLimitNotice />` / `<PlanLimitModalCard />` for errors.
   - If adding a top-level dashboard route, register its `featureKey` in `DashboardShell.tsx` (`NAV_GROUPS`) and gate the page with `checkPageFeatureAccess()`.
6. **Verify & Deploy**
   - Run `npx tsc --noEmit` and `npm run lint` (0 errors).
   - Run `npx next build --webpack` (`BypassSandbox: true` if `browserslist` fails walking parent directories in sandbox).
   - Push DB migrations (`npx supabase db push --yes`) and redeploy Edge Functions (`npx supabase functions deploy instagram-webhook --no-verify-jwt`) if changed.
