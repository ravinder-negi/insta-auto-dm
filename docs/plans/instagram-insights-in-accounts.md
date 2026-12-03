# Implementation Plan: Instagram Insights & Post Analytics in the Accounts Module

> **Branch / Git Policy:** This plan is stored locally in `docs/plans/instagram-insights-in-accounts.md` and is **not** pushed to `main`.
> **Constraint:** Zero new sidebar navigation items. All functionality lives inside the existing `/dashboard/accounts` module. Zero Supabase schema, migration, RPC, or Edge Function changes.

---

## 1. Codebase Audit Summary (Step 1 Findings)

### Existing Accounts Module
- **`src/app/dashboard/accounts/page.tsx`**: Server Component that queries `instagram_accounts`, `automation_executions`, `automation_rules`, and `dm_flows`, resolves tokens via `getOwnAccountTokens()`, fetches live profile stats via `fetchInstagramProfileStats()`, and renders `<AccountsHero />` + `<AccountsList accounts={accounts} now={currentTimestamp()} />`.
- **`src/features/accounts/components/AccountsList.tsx`**: Client Component implementing a master-detail layout:
  - **Left column**: Account selector list with search (`SearchField`), refresh (`router.refresh()`), status pills (`active`, `paused`, `expired`), and `ConnectAccountButton`.
  - **Right column**: Detail panel for the `selected` account (`@handle` banner, `StatusPill`, copy account ID, "Open on Instagram", Auto-replies toggle, Followers/Following/Posts tiles, Automations summary, Recent activity, and Disconnect action).
- **`src/features/accounts/actions.ts`**: Server actions `toggleAccountActive` and `disconnectAccount`.
- **`src/components/layout/DashboardShell.tsx`**: Sidebar navigation (`NAV_GROUPS`) — must remain untouched.

### Existing Instagram API Routes & Libraries
- **`src/lib/instagram/config.ts`**: Uses `graph.facebook.com` (`INSTAGRAM_GRAPH_BASE_URL`) and `INSTAGRAM_API_VERSION` (defaults to `v27.0`) with Unified Login System User tokens.
- **`src/lib/instagram/tokens.ts`**: `getOwnAccountTokens(accountIds?)` verifies `supabase.auth.getUser()` and reads `access_token` server-side via `createAdminClient()` scoped to `profile_id = user.id`. Never exposes tokens to the client.
- **`src/lib/instagram/scopes.ts`**: Currently defines `INSTAGRAM_SCOPES = ["instagram_basic", "instagram_manage_messages", "instagram_manage_comments"]`. **Gap:** `instagram_manage_insights` is not yet listed here (and must also be enabled in the Meta App Dashboard Unified Login configuration `META_CONFIG_ID` for insights endpoints to succeed).
- **`src/app/api/instagram/media/route.ts`**:
  - Validates `account_id`, checks `supabase.auth.getUser()`, and resolves ownership via `getOwnAccountTokens([accountId])`.
  - **Gaps:** Hardcoded `limit=25` with no `after` cursor pagination; does not request `children{id,media_type,media_url,thumbnail_url}` for `CAROUSEL_ALBUM` items; does not classify Meta error codes (expired token `190`, rate limit `4/17/32/613`, missing permission `10/200`).
  - **Compatibility note:** `src/lib/hooks/useInstagramMedia.ts` calls `GET /api/instagram/media?account_id=...` and expects `{ items }`. All enhancements must remain backwards-compatible.
- **`src/app/api/instagram/insights/route.ts`**:
  - Currently only supports single-media insights (`media_id` required).
  - **Gaps:**
    1. Does not support account-level insights (`/{instagram_user_id}/insights`).
    2. Does not explicitly return `401` when `supabase.auth.getUser()` has no session (relies on `getOwnAccountTokens` returning empty map -> `404`).
    3. Requests all metrics in a single comma-separated `metric=...` call; if Meta rejects one metric as unsupported for a media type/version, the entire request fails.
    4. Coerces missing values to `0` (`metric.value ?? metric.values?.[0]?.value ?? 0`), violating the requirement to distinguish unavailable/unsupported metrics from zero.
    5. Does not request or normalize newer/video/reel metrics (`plays`, `video_views`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `skip_rate`, `follows`, `profile_visits`, `profile_activity`, `reposts`, `crossposted_views`, `facebook_views`, or `breakdowns`).

### Reusable UI & Charting Primitives
- **Charting**: `recharts` (`^3.10.1`) is already installed and used in `src/features/analytics/components/PerformanceTrendChart.tsx` and `TopRulesChart.tsx`.
- **Analytics UI primitives** (`src/features/analytics/components/chart-primitives.tsx` & `BarList.tsx`): `StatTile`, `ChartCard`, `ChartTooltip`, `ChartEmpty`, `BarList`, `AXIS_TICK`, `AXIS_STROKE`, `GRID_STROKE`, `SURFACE`.
- **Shared UI**: `PillSelect`, `EmptyState`, `Avatar`, `Spinner`, `useToast`, `ConfirmAction`, and icons in `src/components/icons/index.tsx`.
- **Styling**: Tailwind CSS v4 with CSS custom properties in `src/app/globals.css` (`--primary`, `--violet`, `--tint`, `--tint2`, `--line`, `--ink`, `--muted`, `--viz-*`).

---

## 2. UX & Navigation Architecture (Step 2)

Retain the existing master-detail layout in `src/features/accounts/components/AccountsList.tsx`:
- **Left Column (Unchanged)**: Existing account selector (`SearchField`, account cards, status pills, refresh, `ConnectAccountButton`). Clicking an account updates `selectedId` and drives all sub-views in the right panel.
- **Right Column (Enhanced)**: Keep the existing `@handle` header banner, `StatusPill`, copy ID, "Open on Instagram", and Auto-replies toggle at the top of the detail card. Directly below the banner, add an **internal segmented tab bar** with three tabs:
  1. **Account** (default or preserved via URL search param `?tab=account|overview|posts`): Existing account profile stats (Followers, Following, Posts), Automations summary, Recent activity, and Disconnect footer.
  2. **Overview**: Account-level Insights Dashboard (Date range filter, KPI cards, Time-series & Comparison charts, Top Performing Content, Content Performance Intelligence).
  3. **Posts**: Responsive Instagram Posts Grid (3 columns on mobile/tablet, 4 columns on wide desktop) with media-type filter, refresh, pagination/load-more, and click-to-open Individual Post Insights Drawer/Modal.
- **Account Switching Consistency**:
  - Maintain `selectedId` in `AccountsList` (optionally synced with `?account=<id>&tab=<tab>` search params without full page reload).
  - All client-side data hooks use `AbortController` and key state by `accountId` so switching accounts immediately cancels in-flight requests and never renders stale data from a previous account.
  - If `selected.tokenExpired` is true, display the existing reconnect banner and prevent unnecessary Insights API calls until reconnected.

---

## 3. Backend, API & Normalization Plan (Steps 7 & 8)

### 3.1 Shared Meta Graph API Error & Scope Handling
- Create **`src/lib/instagram/apiErrors.ts`**:
  - Parse Meta Graph API error payloads (`code`, `error_subcode`, `type`, `message`).
  - Classify errors into structured types:
    - `TOKEN_EXPIRED` (`code === 190`) → HTTP `401` with actionable reconnect message.
    - `MISSING_PERMISSION` (`code === 10 || code === 200`) → HTTP `403` explaining `instagram_manage_insights` permission is required (reconnect with permissions enabled).
    - `RATE_LIMITED` (`code === 4 || code === 17 || code === 32 || code === 613`) → HTTP `429` with retry guidance.
    - `UNSUPPORTED_METRIC` (`code === 100` / metric-specific invalid parameter) → handled per-metric without failing the whole response.
    - `UPSTREAM_ERROR` → HTTP `502`.
- Update **`src/lib/instagram/scopes.ts`**:
  - Add `"instagram_manage_insights"` to `INSTAGRAM_SCOPES` with label `"view account and post insights"` (note: Meta App Dashboard `META_CONFIG_ID` must also include `instagram_manage_insights`).

### 3.2 Normalization & Types
- Create **`src/lib/instagram/insightsTypes.ts`** and **`src/lib/instagram/normalizeInsights.ts`**:
  - **Media types**: Normalize `IMAGE`, `VIDEO`, `REEL` / `REELS`, `CAROUSEL_ALBUM` into a clean union (`"image" | "reel" | "video" | "carousel"`), preserving raw `media_type` and `media_product_type`.
  - **Metric state**: Represent each metric as `number | null` (where `null` = unavailable/unsupported, never coerced to `0`), plus a `metricStatus` map (`"available" | "unsupported" | "unavailable"`).
  - **Normalized Post Insights**:
    - Core: `views`, `reach`, `likes`, `comments`, `shares`, `saves`, `impressions`.
    - Advanced: `totalInteractions`, `plays`, `videoViews`, `avgWatchTimeMs`, `totalWatchTimeMs`, `skipRate`, `follows`, `profileVisits`, `profileActivity`, `reposts`, `crosspostedViews`, `facebookViews`.
    - `breakdowns`: Optional array of `{ dimension: string; values: Array<{ label: string; value: number }> }`.
  - **Normalized Account Insights**:
    - Summary KPIs (`views`, `reach`, `interactions`, `likes`, `comments`, `shares`, `saves`) with `value: number | null`, `previousValue: number | null`, `changePercent: number | null`.
    - `series`: Daily time-series points `{ date: string; label: string; views: number | null; reach: number | null; interactions: number | null }`.
    - `unavailableMetrics`: List of metrics Meta did not return for the selected account/period.

### 3.3 `GET /api/instagram/media` Enhancements
- File: **`src/app/api/instagram/media/route.ts`**
- Keep existing `account_id` and `type=story` contract intact.
- Add optional query params:
  - `after`: Cursor string for Graph API pagination.
  - `limit`: Clamped `1..50` (default `25`).
  - `include_children=1`: When set, include `children{id,media_type,media_url,thumbnail_url}` in `fields` for `CAROUSEL_ALBUM` items.
- Return `{ items, paging: { nextCursor: string | null, hasMore: boolean } }`.
- Handle Meta error codes via `apiErrors.ts` (401/403/429/502).

### 3.4 `GET /api/instagram/insights` Enhancements
- File: **`src/app/api/instagram/insights/route.ts`**
- Enforce explicit `supabase.auth.getUser()` check (`401` if unauthenticated) before `getOwnAccountTokens([accountId])` (`404` if not owned).
- Support two modes via query parameter `scope=account | media` (default `media` if `media_id` is present for backwards compatibility):
  1. **Media mode (`scope=media&account_id=...&media_id=...&media_product_type=...&media_type=...`)**:
     - Select candidate metrics by media type (Reel vs Video vs Image/Carousel).
     - Attempt batch fetch first; if Meta returns an unsupported-metric error (`code === 100`), fall back to **concurrency-limited per-metric fetching** (e.g., max 4 concurrent requests) so one unsupported metric never breaks the rest.
     - Normalize all values without coercing missing metrics to `0`.
  2. **Account mode (`scope=account&account_id=...&since=...&until=...`)**:
     - Validate `since` and `until` UNIX timestamps / ISO dates (supporting 7d, 14d, 30d, 90d, and custom ranges).
     - Note Meta Graph API window constraint: `time_series` account insights accept up to 30 days per request; for >30-day ranges (e.g. 90d), chunk into ≤30-day windows sequentially/with concurrency limit `2` and merge chronologically, or gracefully mark out-of-retention windows as unavailable.
     - Fetch `time_series` metrics (`reach`, `views` where supported) and `total_value` metrics (`likes`, `comments`, `shares`, `saves`, `total_interactions`, `views`, `reach`) with per-metric fallback.
     - Fetch previous-period totals only when the date window is valid and comparable historical data is returned by Meta; otherwise return `previousValue: null`.
- Add short-lived server-side in-memory TTL cache (e.g., 5 minutes keyed by `userId:accountId:scope:params`) to protect against Meta rate limits while supporting a `refresh=1` bypass param.

---

## 4. Frontend Feature Plan (Steps 3, 4, 5, 6 & 9)

### 4.1 Client Caching & Data Hooks (Step 9)
- Create **`src/features/accounts/hooks/useAccountInsights.ts`** and **`src/features/accounts/hooks/useAccountPosts.ts`**:
  - In-memory client cache keyed by `accountId` (and date range for insights).
  - `AbortController` cleanup on `accountId` / range change or unmount to prevent stale data and race conditions.
  - Explicit `refresh()` / `retry()` actions and structured error state (`expired`, `missing_permission`, `rate_limited`, `generic`).
  - **Progressive loading**: Load posts grid first (`useAccountPosts`) without eagerly fetching `/insights` for every post; fetch individual post insights on demand when the user opens a post drawer, or only for the bounded subset needed for top-performing rankings/intelligence when requested.

### 4.2 Account-Level Insights Overview (Step 3)
- Create **`src/features/accounts/components/insights/AccountInsightsOverview.tsx`**:
  - **Date Filter Bar**: Reusable `PillSelect` with `7 days`, `14 days`, `30 days`, `90 days`, and `Custom` (inline start/end date inputs). Refresh button with spinner.
  - **KPI Cards Grid** (`Views`, `Reach`, `Interactions`, `Likes`, `Comments`, `Shares`, `Saves`):
    - Reuse `StatTile` pattern with metric icon, formatted value (or `"Unavailable"` badge when `null`, never `0`), previous-period delta pill only when `previousValue !== null`, and an info tooltip (`InfoIcon` + accessible hover/focus popover) explaining each metric.
  - **Charts** (using `recharts` + `ChartCard` + `ChartTooltip` + `ChartEmpty`):
    1. **Views over time** (LineChart / AreaChart)
    2. **Reach over time** (LineChart)
    3. **Interactions over time** (LineChart)
    4. **Content performance comparison** (BarChart comparing format averages/totals: Reels vs Images vs Carousels vs Videos based on loaded posts).
    - Include loading skeletons and clear empty/unavailable states when Meta does not return historical time-series data.
  - **Top Performing Content**:
    - Segmented/tabbed or 2x2 grid for: **Top posts by views**, **Top posts by reach**, **Top posts by interactions**, **Top Reels**.
    - Each row/card displays thumbnail (with fallback icon), caption preview, post type badge, published date, and relevant metrics. Clicking any item opens the Post Insights Drawer/Modal.

### 4.3 Instagram Posts Grid (Step 4)
- Create **`src/features/accounts/components/insights/AccountPostsGrid.tsx`**:
  - **Toolbar**: Media type filter (`All`, `Images`, `Reels`, `Videos`, `Carousels`), sort indicator (`Newest first`), and Refresh button.
  - **Responsive Grid**: `grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4`.
  - **Post Tile**:
    - Aspect-square thumbnail with `onError` fallback (handles expiring Instagram CDN URLs gracefully).
    - Top-right media type indicator badge (Reel, Video, Carousel, Image).
    - Bottom hover/overlay showing available likes/comments/views/reach.
  - **Pagination & States**:
    - "Load more" button using `paging.nextCursor` from `/api/instagram/media`.
    - Loading skeletons (grid of pulsing `aspect-square` placeholders), `EmptyState` for accounts with 0 posts, and retryable error banner.

### 4.4 Individual Post Insights Drawer/Modal (Step 5)
- Create **`src/features/accounts/components/insights/PostInsightsModal.tsx`**:
  - Portal-based responsive drawer/modal (matching `BroadcastComposeModal.tsx` pattern, `Escape` to close, backdrop click to close).
  - **Header**: Account `Avatar`, `@username`, post type badge, formatted published timestamp, "Open on Instagram" external link, and close button.
  - **Media Preview**:
    - Image (`<img>` with fallback), Video/Reel (`<video controls poster={thumbnail}>` with fallback to thumbnail if stream URL expires), Carousel (previous/next buttons + slide dots cycling through `children`).
  - **Main Metrics**: `Views`, `Reach`, `Likes`, `Comments`, `Shares`, `Saves`, `Impressions` (if supported).
  - **Advanced Metrics**: `Total interactions`, `Plays`, `Video views`, `Average watch time` (formatted as `mm:ss` or `Xs`), `Total watch time`, `Skip rate`, `Follows`, `Profile visits`, `Profile activity`, `Reposts`, `Crossposted views`, `Facebook views`, and `Metric breakdowns` (rendered via `BarList` when present).
  - **Distinguishing States**: Show skeleton while loading; show `"Not supported for this post type"` or `"Unavailable"` for `null` metrics — never `0`.
  - **Caption Section**: Full caption (preserving line breaks), published timestamp, Copy Caption button (with copied feedback), and Open on Instagram action.

### 4.5 Content Performance Intelligence (Step 6)
- Create **`src/lib/instagram/contentIntelligence.ts`** and **`src/features/accounts/components/insights/ContentIntelligenceCard.tsx`**:
  - Pure deterministic analyzer operating strictly on actual fetched posts + normalized insights:
    1. Best-performing post by views.
    2. Best-performing post by reach.
    3. Most engaging content (by total interactions).
    4. Best-performing content format (comparing average interactions/views/reach across Reels, Carousels, Images, Videos when ≥2 posts exist).
    5. Content receiving the most shares & saves.
    6. Reels performance comparison (Reels vs non-Reels averages when both exist).
  - Generates grounded, data-backed takeaway sentences (e.g., *"Your Reel content averaged 2.4x more views than your image posts in the loaded set."*) without ever inventing demographics, posting-time advice, follower growth, or unverified engagement rates.

---

## 5. Supabase & Security Checklist (Step 10)

- **No database changes**: No new tables, columns, migrations, RPC functions, or Edge Functions.
- **No token leakage**: `access_token` stays strictly in server-side Route Handlers via `getOwnAccountTokens()`.
- **Ownership enforcement**: Both `/api/instagram/media` and `/api/instagram/insights` verify `supabase.auth.getUser()` and scope queries to `profile_id = user.id`.

---

## 6. Verification & Testing Matrix (Step 11)

1. **Multi-account & Switching**: Switch rapidly between 2+ connected accounts; verify in-flight requests abort and no stale account data flashes.
2. **Media Types**: Verify Image, Carousel (prev/next navigation), Reel, and Video posts render previews and type-specific metrics.
3. **Missing & Unsupported Metrics**: Verify `null` metrics render as unavailable/unsupported rather than `0`, and one unsupported metric does not fail the entire post insights load.
4. **Auth & Error States**: Test expired token (`code 190` → reconnect prompt), missing `instagram_manage_insights` permission, rate limit (`429`), empty account (0 posts), and network/API failure with retry.
5. **Pagination**: Verify "Load more" fetches beyond the first 25 posts without duplicates.
6. **Responsive & Regression**: Verify Desktop (4-col grid, side-by-side layout), Tablet (3-col grid), and Mobile (3-col grid, stacked drawer) layouts, and confirm existing AutoDMs, DM Flows, Broadcasts, and Account toggle/disconnect still work.
7. **Lint & Build**: Run `npm run lint` and `npm run build` with zero errors.

---

## 7. Implementation Progress

### Chunk 1: Backend, API & Normalization — **Completed (Ready for Review)**
- [x] `src/lib/instagram/scopes.ts`: Added `instagram_manage_insights` scope and label (`"view account and post insights"`).
- [x] `src/lib/instagram/apiErrors.ts`: Added Meta Graph API error parser & classifier (`TOKEN_EXPIRED` `190` → `401`, `MISSING_PERMISSION` `10`/`200` → `403`, `RATE_LIMITED` `4`/`17`/`32`/`613`/`429` → `429`, `UNSUPPORTED_METRIC` `100` → `400`, `UPSTREAM_ERROR` → `502`).
- [x] `src/lib/instagram/insightsTypes.ts` & `src/lib/instagram/normalizeInsights.ts`: Added normalized media types, `number | null` metric states (never coerced to `0`), `metricStatus`, breakdowns, and account-level KPI + daily `time_series` normalization.
- [x] `src/app/api/instagram/media/route.ts`: Added `after` cursor pagination, clamped `limit` (`1..50`), `include_children=1` for carousel children, `normalized_type`, `paging: { nextCursor, hasMore }`, and structured Meta error responses (backwards-compatible with `{ items }`).
- [x] `src/app/api/instagram/insights/route.ts`: Added explicit `401` auth check, `scope=account | media`, per-metric fallback on `code === 100` (max 4 concurrent), ≤30-day chunking for account `time_series` (max 2 concurrent), previous-period comparison, and 5-minute server-side TTL cache with `refresh=1` bypass.
- [x] Verified with `npx eslint` (0 errors) and `npx tsc --noEmit` (0 errors in `src/`).

### Upcoming Chunks (Pending Approval)
- [x] **Chunk 2: Client Data Hooks & Accounts Tab Navigation — Completed (Ready for Review)**
  - `src/features/accounts/hooks/useAccountInsights.ts`: Added `useAccountInsights()`, `usePostInsights()`, `computeDateRange()`, `mapApiError()`, 3-minute client-side TTL cache, and `AbortController` cancellation on account/range changes.
  - `src/features/accounts/hooks/useAccountPosts.ts`: Added `useAccountPosts()` with 3-minute client-side TTL cache, `AbortController` cleanup, `loadMore()` cursor pagination with deduplication, and `refresh()`/`retry()`.
  - `src/features/accounts/components/AccountsList.tsx`: Added internal segmented tab bar (`Account` | `Overview` | `Posts`) below the `@handle` banner, synced `?account=<id>&tab=<tab>` URL search params, preserved existing `Account` view and `tokenExpired` reconnect guard, and added Chunk 3/4 placeholders for `Overview` and `Posts`.
  - Verified with `npx eslint` (0 errors).
- [x] **Chunk 3: Account-Level Insights Overview & Content Performance Intelligence — Completed (Ready for Review)**
  - `src/lib/instagram/contentIntelligence.ts`: Added pure deterministic analyzer `analyzeContentPerformance()` computing best-performing posts, format breakdown, Reels vs non-Reels comparison, shares/saves leader, and grounded takeaway sentences.
  - `src/features/accounts/components/insights/ContentIntelligenceCard.tsx`: Added Content Performance Intelligence card displaying grounded takeaways and clickable highlight tiles.
  - `src/features/accounts/components/insights/AccountInsightsOverview.tsx`: Added Date Filter Bar (`7d`, `14d`, `30d`, `90d`, `custom`), KPI cards grid (`Views`, `Reach`, `Interactions`, `Likes`, `Comments`, `Shares`, `Saves`) reusing `StatTile` with info tooltips and `"Unavailable"` handling for `null`, 4 Recharts charts (`Views over time`, `Reach over time`, `Interactions over time`, `Content performance comparison`), bounded progressive post enrichment (max 8 posts), and Top Performing Content rankings (`By views`, `By reach`, `By interactions`, `Top Reels`).
  - `src/features/accounts/components/AccountsList.tsx`: Wired `AccountInsightsOverview` into the `Overview` tab.
  - Verified with `npx eslint` (0 errors, 1 expected `@next/next/no-img-element` warning for Instagram CDN thumbnails).
- [x] **Chunk 4: Instagram Posts Grid & Individual Post Insights Modal/Drawer — Completed (Ready for Review)**
  - `src/features/accounts/components/insights/AccountPostsGrid.tsx`: Added responsive 3-column / 4-column posts grid (`grid-cols-3 lg:grid-cols-4`), media type filter pills (`All`, `Images`, `Reels`, `Videos`, `Carousels`), sort indicator (`Newest first`), refresh button, `onError` thumbnail fallback, cursor pagination (`Load more posts`), loading skeletons, `EmptyState`, and retryable error banner.
  - `src/features/accounts/components/insights/PostInsightsModal.tsx`: Added portal-based responsive modal (`Escape` & backdrop close), media preview (Image, `<video controls>` for Video/Reel, Carousel prev/next + slide dots for `children`), Main Metrics (`Views`, `Reach`, `Likes`, `Comments`, `Shares`, `Saves`, `Impressions`), Advanced Metrics (`Total interactions`, `Plays`, `Video views`, `Average watch time`, `Total watch time`, `Skip rate`, `Follows`, `Profile visits`, `Profile activity`, `Reposts`, `Crossposted views`, `Facebook views`), `BarList` metric breakdowns, `"Not supported"` / `"Unavailable"` state distinction (never `0`), and Caption section with Copy button & Open on Instagram link.
  - `src/features/accounts/components/AccountsList.tsx`: Wired `AccountPostsGrid` into the `Posts` tab and `PostInsightsModal` for both `Overview` and `Posts` post clicks (clearing `selectedPost` when switching accounts).
  - Verified with `npx eslint` (0 errors, 2 expected `@next/next/no-img-element` warnings for Instagram CDN thumbnails).
- [x] **Chunk 5: Final Verification, Lint & Build — Completed**
  - Fixed 4 TypeScript issues caught during production build (`AlertIcon` `style` wrapper in `AccountInsightsOverview.tsx`, `AccountPostsGrid.tsx`, `PostInsightsModal.tsx`, and `highlights` type narrowing in `ContentIntelligenceCard.tsx`).
  - `npm run lint`: Passed with **0 errors** (11 warnings, 3 expected `@next/next/no-img-element` warnings for Instagram CDN thumbnails).
  - `npx next build --webpack`: Exited with **code 0** (TypeScript check passed, all 41 routes compiled and generated cleanly). *(Note: default `npm run build` Turbopack hit a pre-existing Next.js 16.3.5 Turbopack panic on `src/features/auth/components/auth-animations.css`.)*
