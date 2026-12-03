import type {
  NormalizedMediaItem,
  NormalizedMediaType,
  NormalizedPostInsights,
} from "./insightsTypes";

export interface PostWithInsights {
  post: NormalizedMediaItem;
  insights: NormalizedPostInsights | null;
}

export interface FormatPerformanceSummary {
  format: NormalizedMediaType;
  label: string;
  count: number;
  avgViews: number | null;
  avgReach: number | null;
  avgInteractions: number | null;
}

export interface ContentIntelligenceSummary {
  bestByViews: { post: NormalizedMediaItem; value: number } | null;
  bestByReach: { post: NormalizedMediaItem; value: number } | null;
  mostEngaging: { post: NormalizedMediaItem; value: number } | null;
  mostSharesSaves: {
    post: NormalizedMediaItem;
    shares: number;
    saves: number;
    combined: number;
  } | null;
  formatBreakdown: FormatPerformanceSummary[];
  bestFormat: {
    format: NormalizedMediaType;
    label: string;
    metric: "views" | "reach" | "interactions";
    average: number;
  } | null;
  reelsComparison: {
    reelsCount: number;
    nonReelsCount: number;
    reelsAvgViews: number | null;
    nonReelsAvgViews: number | null;
    multiplier: number | null;
  } | null;
  takeaways: string[];
}

const FORMAT_LABELS: Record<NormalizedMediaType, string> = {
  reel: "Reels",
  carousel: "Carousels",
  image: "Images",
  video: "Videos",
};

function getInteractions(entry: PostWithInsights): number | null {
  if (entry.insights?.totalInteractions !== null && entry.insights?.totalInteractions !== undefined) {
    return entry.insights.totalInteractions;
  }
  const likes = entry.insights?.likes ?? entry.post.like_count;
  const comments = entry.insights?.comments ?? entry.post.comments_count;
  const shares = entry.insights?.shares ?? 0;
  const saves = entry.insights?.saves ?? 0;
  if (likes === null && comments === null) return null;
  return (likes ?? 0) + (comments ?? 0) + shares + saves;
}

function avgOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}

function pickTopBy(
  items: PostWithInsights[],
  getter: (entry: PostWithInsights) => number | null
): { post: NormalizedMediaItem; value: number } | null {
  let best: { post: NormalizedMediaItem; value: number } | null = null;
  for (const entry of items) {
    const val = getter(entry);
    if (val === null) continue;
    if (!best || val > best.value) {
      best = { post: entry.post, value: val };
    }
  }
  return best;
}

/**
 * Deterministic analyzer that computes grounded content performance insights
 * strictly from loaded posts and their normalized insights.
 */
export function analyzeContentPerformance(
  items: PostWithInsights[]
): ContentIntelligenceSummary {
  const bestByViews = pickTopBy(items, (e) => e.insights?.views ?? null);
  const bestByReach = pickTopBy(items, (e) => e.insights?.reach ?? null);
  const mostEngaging = pickTopBy(items, getInteractions);

  let mostSharesSaves: ContentIntelligenceSummary["mostSharesSaves"] = null;
  for (const entry of items) {
    const shares = entry.insights?.shares;
    const saves = entry.insights?.saves;
    if (shares === null && saves === null) continue;
    if (shares === undefined && saves === undefined) continue;
    const s = shares ?? 0;
    const sv = saves ?? 0;
    const combined = s + sv;
    if (!mostSharesSaves || combined > mostSharesSaves.combined) {
      mostSharesSaves = {
        post: entry.post,
        shares: s,
        saves: sv,
        combined,
      };
    }
  }

  const formats: NormalizedMediaType[] = ["reel", "carousel", "image", "video"];
  const formatBreakdown: FormatPerformanceSummary[] = [];

  for (const fmt of formats) {
    const group = items.filter((e) => e.post.normalized_type === fmt);
    if (group.length === 0) continue;

    const views = group
      .map((e) => e.insights?.views ?? null)
      .filter((v): v is number => v !== null);
    const reach = group
      .map((e) => e.insights?.reach ?? null)
      .filter((v): v is number => v !== null);
    const interactions = group
      .map(getInteractions)
      .filter((v): v is number => v !== null);

    formatBreakdown.push({
      format: fmt,
      label: FORMAT_LABELS[fmt],
      count: group.length,
      avgViews: avgOrNull(views),
      avgReach: avgOrNull(reach),
      avgInteractions: avgOrNull(interactions),
    });
  }

  let bestFormat: ContentIntelligenceSummary["bestFormat"] = null;
  const eligibleFormats = formatBreakdown.filter((f) => f.count >= 1);
  if (eligibleFormats.length >= 2) {
    const byViews = eligibleFormats
      .filter((f) => f.avgViews !== null)
      .sort((a, b) => (b.avgViews ?? 0) - (a.avgViews ?? 0));
    if (byViews.length >= 2 && byViews[0].avgViews !== null) {
      bestFormat = {
        format: byViews[0].format,
        label: byViews[0].label,
        metric: "views",
        average: byViews[0].avgViews,
      };
    } else {
      const byInteractions = eligibleFormats
        .filter((f) => f.avgInteractions !== null)
        .sort((a, b) => (b.avgInteractions ?? 0) - (a.avgInteractions ?? 0));
      if (byInteractions.length >= 2 && byInteractions[0].avgInteractions !== null) {
        bestFormat = {
          format: byInteractions[0].format,
          label: byInteractions[0].label,
          metric: "interactions",
          average: byInteractions[0].avgInteractions,
        };
      }
    }
  }

  const reels = items.filter((e) => e.post.normalized_type === "reel");
  const nonReels = items.filter((e) => e.post.normalized_type !== "reel");
  let reelsComparison: ContentIntelligenceSummary["reelsComparison"] = null;

  if (reels.length > 0 && nonReels.length > 0) {
    const reelsViews = reels
      .map((e) => e.insights?.views ?? null)
      .filter((v): v is number => v !== null);
    const nonReelsViews = nonReels
      .map((e) => e.insights?.views ?? null)
      .filter((v): v is number => v !== null);

    const reelsAvgViews = avgOrNull(reelsViews);
    const nonReelsAvgViews = avgOrNull(nonReelsViews);
    const multiplier =
      reelsAvgViews !== null &&
      nonReelsAvgViews !== null &&
      nonReelsAvgViews > 0
        ? Number((reelsAvgViews / nonReelsAvgViews).toFixed(1))
        : null;

    reelsComparison = {
      reelsCount: reels.length,
      nonReelsCount: nonReels.length,
      reelsAvgViews,
      nonReelsAvgViews,
      multiplier,
    };
  }

  const takeaways: string[] = [];

  if (
    reelsComparison &&
    reelsComparison.multiplier !== null &&
    reelsComparison.reelsAvgViews !== null &&
    reelsComparison.nonReelsAvgViews !== null
  ) {
    if (reelsComparison.multiplier >= 1.1) {
      takeaways.push(
        `Your Reels averaged ${reelsComparison.multiplier}x more views than your non-Reel posts in the loaded set (${reelsComparison.reelsAvgViews.toLocaleString("en-US")} vs ${reelsComparison.nonReelsAvgViews.toLocaleString("en-US")} avg views).`
      );
    } else if (reelsComparison.multiplier <= 0.9) {
      takeaways.push(
        `Your non-Reel posts averaged more views than Reels in the loaded set (${reelsComparison.nonReelsAvgViews.toLocaleString("en-US")} vs ${reelsComparison.reelsAvgViews.toLocaleString("en-US")} avg views).`
      );
    } else {
      takeaways.push(
        `Reels and non-Reel posts performed similarly in average views (${reelsComparison.reelsAvgViews.toLocaleString("en-US")} vs ${reelsComparison.nonReelsAvgViews.toLocaleString("en-US")}).`
      );
    }
  }

  if (bestFormat) {
    takeaways.push(
      `${bestFormat.label} led all formats in the loaded posts with an average of ${bestFormat.average.toLocaleString("en-US")} ${bestFormat.metric} per post.`
    );
  }

  if (mostSharesSaves && mostSharesSaves.combined > 0) {
    takeaways.push(
      `Your top shared & saved post earned ${mostSharesSaves.shares.toLocaleString("en-US")} shares and ${mostSharesSaves.saves.toLocaleString("en-US")} saves.`
    );
  }

  if (takeaways.length === 0 && items.length > 0) {
    takeaways.push(
      `Analyzed ${items.length} loaded ${items.length === 1 ? "post" : "posts"}. Load additional post insights to unlock format and view comparisons.`
    );
  }

  return {
    bestByViews,
    bestByReach,
    mostEngaging,
    mostSharesSaves,
    formatBreakdown,
    bestFormat,
    reelsComparison,
    takeaways,
  };
}
