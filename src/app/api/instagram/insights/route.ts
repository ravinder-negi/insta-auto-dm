import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkPlanLimit } from "@/lib/billing/limits";
import {
  INSTAGRAM_API_VERSION as API_VERSION,
  INSTAGRAM_GRAPH_BASE_URL,
} from "@/lib/instagram/config";
import { getOwnAccountTokens } from "@/lib/instagram/tokens";
import {
  classifyMetaError,
  metaErrorResponse,
  type ClassifiedMetaError,
} from "@/lib/instagram/apiErrors";
import {
  extractMetricNumericValue,
  normalizeAccountInsights,
  normalizeMediaType,
  normalizePostInsights,
  type RawMetaMetric,
} from "@/lib/instagram/normalizeInsights";

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const MAX_CONCURRENT_METRIC_REQUESTS = 4;
const MAX_CONCURRENT_WINDOW_REQUESTS = 2;
const MAX_TIME_SERIES_WINDOW_DAYS = 30;
const SECONDS_PER_DAY = 86_400;

interface CacheEntry {
  expiresAt: number;
  payload: unknown;
}

const insightsCache = new Map<string, CacheEntry>();

function getCached(key: string): unknown | null {
  const entry = insightsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    insightsCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCached(key: string, payload: unknown): void {
  if (insightsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = insightsCache.keys().next().value;
    if (oldestKey) insightsCache.delete(oldestKey);
  }
  insightsCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    payload,
  });
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current]);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

class FatalMetaError extends Error {
  classified: ClassifiedMetaError;
  constructor(classified: ClassifiedMetaError) {
    super(classified.userMessage);
    this.classified = classified;
  }
}

async function fetchGraphInsights(
  path: string,
  params: Record<string, string>,
  accessToken: string
): Promise<{ ok: true; data: RawMetaMetric[] } | { ok: false; error: ClassifiedMetaError }> {
  const url = new URL(`${INSTAGRAM_GRAPH_BASE_URL}/${API_VERSION}/${path}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set("access_token", accessToken);

  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json().catch(() => null);

  if (!response.ok) {
    return {
      ok: false,
      error: classifyMetaError(
        body,
        response.status,
        "Failed to load insights from Instagram"
      ),
    };
  }

  return {
    ok: true,
    data: Array.isArray(body?.data) ? (body.data as RawMetaMetric[]) : [],
  };
}

function isFatalError(err: ClassifiedMetaError): boolean {
  return (
    err.kind === "TOKEN_EXPIRED" ||
    err.kind === "MISSING_PERMISSION" ||
    err.kind === "RATE_LIMITED"
  );
}

/**
 * Attempts a batch insights fetch; if Meta rejects with `UNSUPPORTED_METRIC` (code 100),
 * falls back to concurrency-limited per-metric fetching so one unsupported metric
 * never breaks the rest.
 */
async function fetchMetricsWithFallback(
  path: string,
  metrics: string[],
  baseParams: Record<string, string>,
  accessToken: string
): Promise<{ data: RawMetaMetric[]; unsupported: Set<string> }> {
  if (metrics.length === 0) {
    return { data: [], unsupported: new Set() };
  }

  const batchResult = await fetchGraphInsights(
    path,
    { ...baseParams, metric: metrics.join(",") },
    accessToken
  );

  if (batchResult.ok) {
    return { data: batchResult.data, unsupported: new Set() };
  }

  if (batchResult.error.kind !== "UNSUPPORTED_METRIC") {
    throw new FatalMetaError(batchResult.error);
  }

  const collected: RawMetaMetric[] = [];
  const unsupported = new Set<string>();

  await mapWithConcurrency(
    metrics,
    MAX_CONCURRENT_METRIC_REQUESTS,
    async (metricName) => {
      const single = await fetchGraphInsights(
        path,
        { ...baseParams, metric: metricName },
        accessToken
      );

      if (single.ok) {
        collected.push(...single.data);
        return;
      }

      if (isFatalError(single.error)) {
        throw new FatalMetaError(single.error);
      }

      unsupported.add(metricName);
    }
  );

  return { data: collected, unsupported };
}

const BASE_POST_METRICS = [
  "views",
  "reach",
  "saved",
  "shares",
  "likes",
  "comments",
  "total_interactions",
  "impressions",
  "follows",
  "profile_visits",
  "profile_activity",
  "reposts",
];

const REEL_EXTRA_METRICS = [
  "plays",
  "ig_reels_avg_watch_time",
  "ig_reels_video_view_total_time",
  "skip_rate",
  "crossposted_views",
  "facebook_views",
];

const VIDEO_EXTRA_METRICS = ["video_views", "plays"];

function selectPostCandidateMetrics(
  mediaType?: string | null,
  mediaProductType?: string | null
): string[] {
  const normalized = normalizeMediaType(mediaType, mediaProductType);
  if (normalized === "reel") {
    return [...BASE_POST_METRICS, ...REEL_EXTRA_METRICS];
  }
  if (normalized === "video") {
    return [...BASE_POST_METRICS, ...VIDEO_EXTRA_METRICS];
  }
  return BASE_POST_METRICS;
}

const ACCOUNT_TOTAL_METRICS = [
  "views",
  "reach",
  "total_interactions",
  "likes",
  "comments",
  "shares",
  "saves",
];

const ACCOUNT_SERIES_METRICS = ["views", "reach", "total_interactions"];

function parseDateParamToUnix(
  raw: string | null,
  isEndOfDay: boolean
): { unix: number; isoDate: string } | null {
  if (!raw) return null;

  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num <= 0) return null;
    const d = new Date(num * 1000);
    return {
      unix: Math.trunc(num),
      isoDate: d.toISOString().slice(0, 10),
    };
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = isEndOfDay ? "T23:59:59Z" : "T00:00:00Z";
    const ms = Date.parse(`${trimmed}${suffix}`);
    if (Number.isNaN(ms)) return null;
    return {
      unix: Math.trunc(ms / 1000),
      isoDate: trimmed,
    };
  }

  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  return {
    unix: Math.trunc(ms / 1000),
    isoDate: d.toISOString().slice(0, 10),
  };
}

function buildDateChunks(
  sinceUnix: number,
  untilUnix: number,
  maxDays: number
): Array<{ since: number; until: number }> {
  const maxSpan = maxDays * SECONDS_PER_DAY - 1;
  const chunks: Array<{ since: number; until: number }> = [];
  let cursor = sinceUnix;

  while (cursor <= untilUnix) {
    const chunkEnd = Math.min(untilUnix, cursor + maxSpan);
    chunks.push({ since: cursor, until: chunkEnd });
    cursor = chunkEnd + 1;
  }

  return chunks;
}

function defaultAccountRange(): {
  sinceUnix: number;
  untilUnix: number;
  sinceIso: string;
  untilIso: string;
} {
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59)
  );
  const startUtc = new Date(todayUtc.getTime() - 29 * SECONDS_PER_DAY * 1000);
  startUtc.setUTCHours(0, 0, 0, 0);

  return {
    sinceUnix: Math.trunc(startUtc.getTime() / 1000),
    untilUnix: Math.trunc(todayUtc.getTime() / 1000),
    sinceIso: startUtc.toISOString().slice(0, 10),
    untilIso: todayUtc.toISOString().slice(0, 10),
  };
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const accountId = searchParams.get("account_id");
  const mediaId = searchParams.get("media_id");
  const rawScope = searchParams.get("scope");
  const scope =
    rawScope === "account" || rawScope === "media"
      ? rawScope
      : mediaId
        ? "media"
        : null;
  const bypassCache = searchParams.get("refresh") === "1";

  if (!accountId) {
    return NextResponse.json(
      { error: "account_id is required" },
      { status: 400 }
    );
  }

  if (!scope) {
    return NextResponse.json(
      { error: "scope=account or media_id is required" },
      { status: 400 }
    );
  }

  if (scope === "media" && !mediaId) {
    return NextResponse.json(
      { error: "media_id is required when scope=media" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const limitCheck = await checkPlanLimit(user.id, "post_insights");
  if (!limitCheck.allowed) {
    return NextResponse.json(
      { error: limitCheck.error, code: limitCheck.code },
      { status: 403 }
    );
  }

  const account = (
    await getOwnAccountTokens([accountId]).catch(() => null)
  )?.get(accountId);

  if (!account) {
    return NextResponse.json(
      { error: "Instagram account not found" },
      { status: 404 }
    );
  }

  try {
    if (scope === "media" && mediaId) {
      const mediaType = searchParams.get("media_type");
      const mediaProductType = searchParams.get("media_product_type") ?? "POST";
      const cacheKey = `${user.id}:${accountId}:media:${mediaId}:${mediaType ?? ""}:${mediaProductType}`;

      if (!bypassCache) {
        const cached = getCached(cacheKey);
        if (cached) {
          return NextResponse.json({
            insights: cached,
            scope: "media",
            cached: true,
          });
        }
      }

      const candidateMetrics = selectPostCandidateMetrics(
        mediaType,
        mediaProductType
      );
      const { data, unsupported } = await fetchMetricsWithFallback(
        `${mediaId}/insights`,
        candidateMetrics,
        {},
        account.accessToken
      );

      const normalized = normalizePostInsights(
        data,
        candidateMetrics,
        unsupported
      );
      setCached(cacheKey, normalized);

      return NextResponse.json({
        insights: normalized,
        scope: "media",
        cached: false,
      });
    }

    // Account-level insights mode
    const defaults = defaultAccountRange();
    const parsedSince = searchParams.get("since")
      ? parseDateParamToUnix(searchParams.get("since"), false)
      : { unix: defaults.sinceUnix, isoDate: defaults.sinceIso };
    const parsedUntil = searchParams.get("until")
      ? parseDateParamToUnix(searchParams.get("until"), true)
      : { unix: defaults.untilUnix, isoDate: defaults.untilIso };

    if (!parsedSince || !parsedUntil || parsedSince.unix > parsedUntil.unix) {
      return NextResponse.json(
        { error: "Invalid since/until date range" },
        { status: 400 }
      );
    }

    const cacheKey = `${user.id}:${accountId}:account:${parsedSince.isoDate}:${parsedUntil.isoDate}`;
    if (!bypassCache) {
      const cached = getCached(cacheKey);
      if (cached) {
        return NextResponse.json({
          insights: cached,
          scope: "account",
          cached: true,
        });
      }
    }

    const igPath = `${account.instagramUserId}/insights`;

    // 1. Current period total_value KPIs
    const { data: currentTotalData, unsupported: totalUnsupported } =
      await fetchMetricsWithFallback(
        igPath,
        ACCOUNT_TOTAL_METRICS,
        {
          period: "day",
          metric_type: "total_value",
          since: String(parsedSince.unix),
          until: String(parsedUntil.unix),
        },
        account.accessToken
      );

    const currentTotals = new Map<string, number | null>();
    for (const m of currentTotalData) {
      currentTotals.set(m.name, extractMetricNumericValue(m));
    }

    // 2. Previous period total_value KPIs (same span immediately preceding since)
    const spanSeconds = parsedUntil.unix - parsedSince.unix + 1;
    const prevUntilUnix = parsedSince.unix - 1;
    const prevSinceUnix = prevUntilUnix - spanSeconds + 1;
    const previousTotals = new Map<string, number | null>();

    if (spanSeconds <= 92 * SECONDS_PER_DAY && prevSinceUnix > 0) {
      try {
        const { data: prevData } = await fetchMetricsWithFallback(
          igPath,
          ACCOUNT_TOTAL_METRICS,
          {
            period: "day",
            metric_type: "total_value",
            since: String(prevSinceUnix),
            until: String(prevUntilUnix),
          },
          account.accessToken
        );
        for (const m of prevData) {
          previousTotals.set(m.name, extractMetricNumericValue(m));
        }
      } catch (err) {
        // Re-throw fatal auth/rate-limit errors; ignore historical window gaps
        if (err instanceof FatalMetaError && isFatalError(err.classified)) {
          throw err;
        }
      }
    }

    // 3. Time-series daily points (chunked into <=30-day windows per Meta API limit)
    const chunks = buildDateChunks(
      parsedSince.unix,
      parsedUntil.unix,
      MAX_TIME_SERIES_WINDOW_DAYS
    );
    const dailySeriesByMetric = new Map<string, Map<string, number | null>>();
    const seriesUnsupported = new Set<string>();

    await mapWithConcurrency(
      chunks,
      MAX_CONCURRENT_WINDOW_REQUESTS,
      async (chunk) => {
        const { data: chunkData, unsupported } =
          await fetchMetricsWithFallback(
            igPath,
            ACCOUNT_SERIES_METRICS,
            {
              period: "day",
              metric_type: "time_series",
              since: String(chunk.since),
              until: String(chunk.until),
            },
            account.accessToken
          );

        for (const u of unsupported) {
          seriesUnsupported.add(u);
        }

        for (const metric of chunkData) {
          let metricMap = dailySeriesByMetric.get(metric.name);
          if (!metricMap) {
            metricMap = new Map<string, number | null>();
            dailySeriesByMetric.set(metric.name, metricMap);
          }
          for (const point of metric.values ?? []) {
            if (!point.end_time) continue;
            const dateKey = point.end_time.slice(0, 10);
            const num =
              typeof point.value === "number" && Number.isFinite(point.value)
                ? point.value
                : null;
            metricMap.set(dateKey, num);
          }
        }
      }
    );

    const unavailableMetrics = [
      ...Array.from(totalUnsupported),
      ...Array.from(seriesUnsupported),
      ...ACCOUNT_TOTAL_METRICS.filter(
        (m) => (currentTotals.get(m) ?? null) === null
      ),
    ];

    const normalized = normalizeAccountInsights({
      since: parsedSince.isoDate,
      until: parsedUntil.isoDate,
      currentTotals,
      previousTotals,
      dailySeriesByMetric,
      unavailableMetrics,
    });

    setCached(cacheKey, normalized);

    return NextResponse.json({
      insights: normalized,
      scope: "account",
      cached: false,
    });
  } catch (err) {
    if (err instanceof FatalMetaError) {
      return metaErrorResponse(err.classified);
    }
    return NextResponse.json(
      { error: "Unexpected error loading Instagram insights" },
      { status: 502 }
    );
  }
}
