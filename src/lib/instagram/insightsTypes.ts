export type NormalizedMediaType = "image" | "reel" | "video" | "carousel";

export type MetricAvailability = "available" | "unsupported" | "unavailable";

export interface MetricBreakdownValue {
  label: string;
  value: number;
}

export interface MetricBreakdown {
  dimension: string;
  values: MetricBreakdownValue[];
}

export interface NormalizedPostInsights {
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  impressions: number | null;
  totalInteractions: number | null;
  plays: number | null;
  videoViews: number | null;
  avgWatchTimeMs: number | null;
  totalWatchTimeMs: number | null;
  skipRate: number | null;
  follows: number | null;
  profileVisits: number | null;
  profileActivity: number | null;
  reposts: number | null;
  crosspostedViews: number | null;
  facebookViews: number | null;
  metricStatus: Record<string, MetricAvailability>;
  breakdowns: MetricBreakdown[];
}

export interface AccountKpiValue {
  value: number | null;
  previousValue: number | null;
  changePercent: number | null;
}

export interface AccountTimeSeriesPoint {
  date: string;
  label: string;
  views: number | null;
  reach: number | null;
  interactions: number | null;
}

export interface NormalizedAccountInsights {
  since: string;
  until: string;
  kpis: {
    views: AccountKpiValue;
    reach: AccountKpiValue;
    interactions: AccountKpiValue;
    likes: AccountKpiValue;
    comments: AccountKpiValue;
    shares: AccountKpiValue;
    saves: AccountKpiValue;
  };
  series: AccountTimeSeriesPoint[];
  unavailableMetrics: string[];
}

export interface MediaItemChild {
  id: string;
  media_type: string;
  media_url: string | null;
  thumbnail_url: string | null;
}

export interface NormalizedMediaItem {
  id: string;
  caption: string | null;
  media_type: string;
  normalized_type: NormalizedMediaType;
  media_url: string | null;
  thumbnail_url: string | null;
  permalink: string | null;
  timestamp: string;
  like_count: number | null;
  comments_count: number | null;
  media_product_type: string | null;
  shortcode: string | null;
  children?: MediaItemChild[];
}

export interface MediaPagingInfo {
  nextCursor: string | null;
  hasMore: boolean;
}
