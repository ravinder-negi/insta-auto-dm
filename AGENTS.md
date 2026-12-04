<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# DMLink Project Rules & Architecture

- **Admin, Plans & Feature Gating:** Before creating or modifying any admin screen, subscription plan control, quota, or plan-gated feature, read and follow [docs/admin-plans-architecture.md](docs/admin-plans-architecture.md).
- Keep `src/types/index.ts` (`PlanLimits`), `src/lib/plans/limits.ts` (`DEFAULT_PLAN_LIMITS` & `normalizePlanLimits`), `src/lib/billing/plans.ts` (`FALLBACK_PLANS`), `src/lib/billing/limits.ts`, `src/features/admin/plans/components/AdminPlanForm.tsx`, and Supabase migrations (`supabase/migrations/` with unique `YYYYMMDDHHMMSS` timestamps) in sync whenever changing plan limits.
- Always enforce plan limits on both client UI (`useBilling()`, `ProFeatureBadge`, `PlanLimitNotice`, `PlanLimitModalCard`) AND server/API/Edge Functions (differentiating creation vs. `{ featureOnly: true }` on edits/toggles/reorders).
- Follow repo folder conventions documented in [README.md](README.md) (`src/app/` routing-only, `src/features/<domain>/` domain code & server actions, `@/` imports).

