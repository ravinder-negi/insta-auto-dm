import type {
  AccountKpiValue,
  AccountTimeSeriesPoint,
  MetricAvailability,
  MetricBreakdown,
  MetricBreakdownValue,
  NormalizedAccountInsights,
  NormalizedMediaType,
  NormalizedPostInsights,
} from "./insightsTypes";

export interface RawMetaInsightValue {
  value?: unknown;
  end_time?: string;
}

export interface RawMetaBreakdownResult {
  dimension_values?: unknown[];
  value?: unknown;
}

export interface RawMetaBreakdown {
  dimension_keys?: unknown[];
  results?: RawMetaBreakdownResult[];
}

export interface RawMetaMetric {
  name: string;
  period?: string;
  values?: RawMetaInsightValue[];
  value?: unknown;
  total_value?: {
    value?: unknown;
    breakdowns?: RawMetaBreakdown[];
  };
}

/**
 * Normalizes Instagram `media_type` + `media_product_type` into a clean union.
 */
export function normalizeMediaType(
  mediaType?: string | null,
  mediaProductType?: string | null
): NormalizedMediaType {
  const product = (mediaProductType ?? "").toUpperCase();
  const type = (mediaType ?? "").toUpperCase();

  if (product === "REELS" || type === "REEL" || type === "REELS") {
    return "reel";
  }
  if (type === "CAROUSEL_ALBUM") {
    return "carousel";
  }
  if (type === "VIDEO") {
    return "video";
  }
  return "image";
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Extracts a single numeric value from a Meta metric object without
 * ever coercing missing/unavailable values to 0.
 */
export function extractMetricNumericValue(metric: RawMetaMetric): number | null {
  const totalVal = toFiniteNumber(metric.total_value?.value);
  if (totalVal !== null) return totalVal;

  const directVal = toFiniteNumber(metric.value);
  if (directVal !== null) return directVal;

  if (Array.isArray(metric.values) && metric.values.length > 0) {
    // For single-value or lifetime metrics, Meta puts the number in values[0].value.
    if (metric.values.length === 1) {
      return toFiniteNumber(metric.values[0]?.value);
    }
    // If multiple time-series points exist, sum only if at least one is numeric.
    let sum = 0;
    let hasAny = false;
    for (const point of metric.values) {
      const n = toFiniteNumber(point?.value);
      if (n !== null) {
        sum += n;
        hasAny = true;
      }
    }
    return hasAny ? sum : null;
  }

  return null;
}

/**
 * Extracts any Meta Graph API `total_value.breakdowns` into normalized groups.
 */
export function extractMetricBreakdowns(
  metric: RawMetaMetric
): MetricBreakdown[] {
  const rawBreakdowns = metric.total_value?.breakdowns;
  if (!Array.isArray(rawBreakdowns) || rawBreakdowns.length === 0) return [];

  const result: MetricBreakdown[] = [];
  for (const bd of rawBreakdowns) {
    const keys = Array.isArray(bd.dimension_keys)
      ? bd.dimension_keys.map(String)
      : [];
    const dimension = keys.length > 0 ? `${metric.name} (${keys.join(", ")})` : metric.name;
    const values: MetricBreakdownValue[] = [];

    if (Array.isArray(bd.results)) {
      for (const row of bd.results) {
        const numeric = toFiniteNumber(row.value);
        if (numeric === null) continue;
        const label =
          Array.isArray(row.dimension_values) && row.dimension_values.length > 0
            ? row.dimension_values.map((v) => String(v ?? "Unknown")).join(" / ")
            : "Total";
        values.push({ label, value: numeric });
      }
    }

    if (values.length > 0) {
      result.push({ dimension, values });
    }
  }

  return result;
}

const POST_METRIC_FIELD_MAP: Record<
  string,
  keyof Omit<NormalizedPostInsights, "metricStatus" | "breakdowns">
> = {
  views: "views",
  reach: "reach",
  likes: "likes",
  comments: "comments",
  shares: "shares",
  saved: "saves",
  impressions: "impressions",
  total_interactions: "totalInteractions",
  plays: "plays",
  video_views: "videoViews",
  ig_reels_avg_watch_time: "avgWatchTimeMs",
  ig_reels_video_view_total_time: "totalWatchTimeMs",
  skip_rate: "skipRate",
  follows: "follows",
  profile_visits: "profileVisits",
  profile_activity: "profileActivity",
  reposts: "reposts",
  crossposted_views: "crosspostedViews",
  facebook_views: "facebookViews",
};

/**
 * Normalizes raw Meta post insight metrics into a structured object where
 * missing/unsupported metrics remain `null` and are tracked in `metricStatus`.
 */
export function normalizePostInsights(
  rawMetrics: RawMetaMetric[],
  requestedMetrics: string[],
  unsupportedMetrics: Set<string> = new Set()
): NormalizedPostInsights {
  const normalized: NormalizedPostInsights = {
    views: null,
    reach: null,
    likes: null,
    comments: null,
    shares: null,
    saves: null,
    impressions: null,
    totalInteractions: null,
    plays: null,
    videoViews: null,
    avgWatchTimeMs: null,
    totalWatchTimeMs: null,
    skipRate: null,
    follows: null,
    profileVisits: null,
    profileActivity: null,
    reposts: null,
    crosspostedViews: null,
    facebookViews: null,
    metricStatus: {},
    breakdowns: [],
  };

  const byName = new Map<string, RawMetaMetric>();
  for (const m of rawMetrics) {
    byName.set(m.name, m);
  }

  for (const metricName of requestedMetrics) {
    const fieldKey = POST_METRIC_FIELD_MAP[metricName] ?? metricName;
    if (unsupportedMetrics.has(metricName)) {
      normalized.metricStatus[fieldKey] = "unsupported";
      continue;
    }

    const raw = byName.get(metricName);
    if (!raw) {
      normalized.metricStatus[fieldKey] = "unavailable";
      continue;
    }

    const value = extractMetricNumericValue(raw);
    if (value === null) {
      normalized.metricStatus[fieldKey] = "unavailable";
    } else {
      normalized.metricStatus[fieldKey] = "available";
      const mappedKey = POST_METRIC_FIELD_MAP[metricName];
      if (mappedKey) {
        normalized[mappedKey] = value;
      }
    }

    const breakdowns = extractMetricBreakdowns(raw);
    if (breakdowns.length > 0) {
      normalized.breakdowns.push(...breakdowns);
    }
  }

  return normalized;
}

/**
 * Computes percentage change between current and previous values.
 * Returns null if either value is missing or previous is 0.
 */
export function computeChangePercent(
  current: number | null,
  previous: number | null
): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function buildAccountKpi(
  value: number | null,
  previousValue: number | null
): AccountKpiValue {
  return {
    value,
    previousValue,
    changePercent: computeChangePercent(value, previousValue),
  };
}

function formatShortDateLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Normalizes account-level `total_value` KPIs and `time_series` daily points.
 */
export function normalizeAccountInsights(params: {
  since: string;
  until: string;
  currentTotals: Map<string, number | null>;
  previousTotals: Map<string, number | null>;
  dailySeriesByMetric: Map<string, Map<string, number | null>>;
  unavailableMetrics: string[];
}): NormalizedAccountInsights {
  const {
    since,
    until,
    currentTotals,
    previousTotals,
    dailySeriesByMetric,
    unavailableMetrics,
  } = params;

  const getKpi = (metricName: string): AccountKpiValue =>
    buildAccountKpi(
      currentTotals.get(metricName) ?? null,
      previousTotals.get(metricName) ?? null
    );

  // Collect all unique YYYY-MM-DD dates from dailySeriesByMetric and sort chronologically
  const dateSet = new Set<string>();
  for (const metricMap of dailySeriesByMetric.values()) {
    for (const dateKey of metricMap.keys()) {
      dateSet.add(dateKey);
    }
  }

  const sortedDates = Array.from(dateSet).sort();
  const series: AccountTimeSeriesPoint[] = sortedDates.map((date) => ({
    date,
    label: formatShortDateLabel(date),
    views: dailySeriesByMetric.get("views")?.get(date) ?? null,
    reach: dailySeriesByMetric.get("reach")?.get(date) ?? null,
    interactions:
      dailySeriesByMetric.get("total_interactions")?.get(date) ?? null,
  }));

  return {
    since,
    until,
    kpis: {
      views: getKpi("views"),
      reach: getKpi("reach"),
      interactions: getKpi("total_interactions"),
      likes: getKpi("likes"),
      comments: getKpi("comments"),
      shares: getKpi("shares"),
      saves: getKpi("saves"),
    },
    series,
    unavailableMetrics: Array.from(new Set(unavailableMetrics)),
  };
}

export type { MetricAvailability };
