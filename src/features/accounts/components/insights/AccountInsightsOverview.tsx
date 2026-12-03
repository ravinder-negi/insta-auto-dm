"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertIcon,
  BookmarkIcon,
  CalendarIcon,
  ChatIcon,
  EyeIcon,
  HeartIcon,
  ImageIcon,
  InfoIcon,
  LayersIcon,
  PlayIcon,
  RefreshIcon,
  ShareIcon,
  SparkleIcon,
  UsersIcon,
  VideoCameraIcon,
} from "@/components/icons";
import { PillSelect } from "@/components/ui/PillSelect";
import { Spinner } from "@/components/ui/Spinner";
import { ConnectAccountButton } from "@/features/accounts/components/ConnectAccountButton";
import {
  computeDateRange,
  type DateRangePreset,
  useAccountInsights,
} from "@/features/accounts/hooks/useAccountInsights";
import { useAccountPosts } from "@/features/accounts/hooks/useAccountPosts";
import {
  AXIS_STROKE,
  AXIS_TICK,
  ChartCard,
  ChartEmpty,
  ChartTooltip,
  GRID_STROKE,
  StatTile,
  SURFACE,
} from "@/features/analytics/components/chart-primitives";
import { compactNumber } from "@/features/analytics/lib/metrics";
import { analyzeContentPerformance } from "@/lib/instagram/contentIntelligence";
import type {
  AccountKpiValue,
  NormalizedMediaItem,
  NormalizedMediaType,
  NormalizedPostInsights,
} from "@/lib/instagram/insightsTypes";
import { ContentIntelligenceCard } from "./ContentIntelligenceCard";

const KPI_DESCRIPTIONS: Record<string, string> = {
  views: "Total number of times your content was played or displayed during the selected period.",
  reach: "Unique Instagram accounts that saw any of your content at least once.",
  interactions: "Combined likes, comments, shares, and saves across your content.",
  likes: "Total likes received on your posts and Reels in the selected period.",
  comments: "Total comments left on your posts and Reels in the selected period.",
  shares: "Times your posts or Reels were shared via DMs or Stories.",
  saves: "Times your posts or Reels were bookmarked by viewers.",
};

const TYPE_BADGE: Record<NormalizedMediaType, { label: string; icon: typeof ImageIcon }> = {
  reel: { label: "Reel", icon: PlayIcon },
  video: { label: "Video", icon: VideoCameraIcon },
  carousel: { label: "Carousel", icon: LayersIcon },
  image: { label: "Image", icon: ImageIcon },
};

type TopFilter = "views" | "reach" | "interactions" | "reels";

function formatKpiValue(val: number | null): string {
  if (val === null) return "Unavailable";
  return compactNumber(val);
}

function formatTrend(kpi: AccountKpiValue) {
  if (kpi.value === null || kpi.previousValue === null || kpi.changePercent === null) {
    return undefined;
  }
  const sign = kpi.changePercent > 0 ? "+" : "";
  return {
    label: `${sign}${kpi.changePercent}%`,
    tone:
      kpi.changePercent > 0
        ? ("up" as const)
        : kpi.changePercent < 0
          ? ("down" as const)
          : ("flat" as const),
  };
}

function MetricInfoBadge({ label, description }: { label: string; description: string }) {
  return (
    <span className="group relative inline-flex items-center">
      <button
        type="button"
        aria-label={`About ${label}`}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
      >
        <InfoIcon className="h-3.5 w-3.5" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-56 -translate-x-1/2 rounded-xl bg-[var(--ink)] px-3 py-2 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {description}
      </span>
    </span>
  );
}

function PostThumbnail({ post }: { post: NormalizedMediaItem }) {
  const [failed, setFailed] = useState(false);
  const src = post.thumbnail_url ?? post.media_url;
  const BadgeIcon = TYPE_BADGE[post.normalized_type].icon;

  if (!src || failed) {
    return (
      <div
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl"
        style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
      >
        <BadgeIcon className="h-5 w-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={post.caption?.slice(0, 40) ?? "Instagram post"}
      onError={() => setFailed(true)}
      className="h-14 w-14 shrink-0 rounded-2xl object-cover bg-black/5"
    />
  );
}

function SimpleTimeSeriesChart({
  title,
  description,
  data,
  dataKey,
  seriesName,
  color,
  variant = "line",
  loading,
}: {
  title: string;
  description: string;
  data: Array<{ label: string; views: number | null; reach: number | null; interactions: number | null }>;
  dataKey: "views" | "reach" | "interactions";
  seriesName: string;
  color: string;
  variant?: "area" | "line";
  loading: boolean;
}) {
  const hasPoints = data.some((d) => d[dataKey] !== null);

  return (
    <ChartCard title={title} description={description}>
      {loading ? (
        <div className="h-60 w-full animate-pulse rounded-2xl bg-black/5" />
      ) : !hasPoints ? (
        <ChartEmpty message={`No ${seriesName.toLowerCase()} time-series data returned for this range.`} />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {variant === "area" ? (
              <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeWidth={1} />
                <XAxis
                  dataKey="label"
                  interval="preserveStartEnd"
                  minTickGap={28}
                  tickLine={false}
                  axisLine={{ stroke: AXIS_STROKE }}
                  tick={AXIS_TICK}
                  tickMargin={8}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={AXIS_TICK}
                  width={48}
                  tickFormatter={compactNumber}
                />
                <Tooltip
                  cursor={{ stroke: AXIS_STROKE, strokeWidth: 1 }}
                  content={<ChartTooltip keyShape="line" />}
                />
                <Area
                  type="monotone"
                  dataKey={dataKey}
                  name={seriesName}
                  stroke={color}
                  fill={color}
                  fillOpacity={0.14}
                  strokeWidth={2}
                  connectNulls
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: SURFACE }}
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : (
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeWidth={1} />
                <XAxis
                  dataKey="label"
                  interval="preserveStartEnd"
                  minTickGap={28}
                  tickLine={false}
                  axisLine={{ stroke: AXIS_STROKE }}
                  tick={AXIS_TICK}
                  tickMargin={8}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={AXIS_TICK}
                  width={48}
                  tickFormatter={compactNumber}
                />
                <Tooltip
                  cursor={{ stroke: AXIS_STROKE, strokeWidth: 1 }}
                  content={<ChartTooltip keyShape="line" />}
                />
                <Line
                  type="monotone"
                  dataKey={dataKey}
                  name={seriesName}
                  stroke={color}
                  strokeWidth={2}
                  connectNulls
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: SURFACE }}
                  isAnimationActive={false}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function AccountInsightsOverview({
  accountId,
  handle,
  onSelectPost,
}: {
  accountId: string;
  handle: string;
  onSelectPost?: (post: NormalizedMediaItem) => void;
}) {
  const [preset, setPreset] = useState<DateRangePreset>("30d");
  const initialRange = useMemo(() => computeDateRange("30d"), []);
  const [customSince, setCustomSince] = useState(initialRange.since);
  const [customUntil, setCustomUntil] = useState(initialRange.until);
  const [topFilter, setTopFilter] = useState<TopFilter>("views");

  const range = useMemo(
    () => computeDateRange(preset, customSince, customUntil),
    [preset, customSince, customUntil]
  );

  const {
    data: accountInsights,
    error,
    loading,
    refreshing,
    refresh,
    retry,
  } = useAccountInsights({
    accountId,
    since: range.since,
    until: range.until,
    enabled: true,
  });

  const {
    items: recentPosts,
    loading: postsLoading,
    refresh: refreshPosts,
  } = useAccountPosts({
    accountId,
    enabled: true,
    limit: 12,
  });

  // Bounded progressive enrichment for top-performing content & intelligence (max 8 posts)
  const [postInsightsByKey, setPostInsightsByKey] = useState<{
    accountId: string;
    map: Record<string, NormalizedPostInsights>;
    loading: boolean;
  }>({ accountId, map: {}, loading: false });

  const enrichAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const subset = recentPosts.slice(0, 8);
    if (subset.length === 0) {
      setPostInsightsByKey({ accountId, map: {}, loading: false });
      return;
    }

    enrichAbortRef.current?.abort();
    const controller = new AbortController();
    enrichAbortRef.current = controller;

    setPostInsightsByKey((prev) => ({
      accountId,
      map: prev.accountId === accountId ? prev.map : {},
      loading: true,
    }));

    let cursor = 0;
    const collected: Record<string, NormalizedPostInsights> = {};

    async function worker() {
      while (cursor < subset.length) {
        if (controller.signal.aborted) return;
        const post = subset[cursor];
        cursor += 1;

        try {
          const url = new URL("/api/instagram/insights", window.location.origin);
          url.searchParams.set("scope", "media");
          url.searchParams.set("account_id", accountId);
          url.searchParams.set("media_id", post.id);
          url.searchParams.set("media_type", post.media_type);
          if (post.media_product_type) {
            url.searchParams.set("media_product_type", post.media_product_type);
          }

          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) continue;
          const body = await res.json().catch(() => null);
          if (body?.insights) {
            collected[post.id] = body.insights as NormalizedPostInsights;
          }
        } catch {
          if (controller.signal.aborted) return;
        }
      }
    }

    Promise.all(Array.from({ length: Math.min(3, subset.length) }, () => worker())).then(
      () => {
        if (controller.signal.aborted) return;
        setPostInsightsByKey({
          accountId,
          map: collected,
          loading: false,
        });
      }
    );

    return () => {
      controller.abort();
    };
  }, [accountId, recentPosts]);

  const enrichedPosts = useMemo(() => {
    const activeMap =
      postInsightsByKey.accountId === accountId ? postInsightsByKey.map : {};
    return recentPosts.map((post) => ({
      post,
      insights: activeMap[post.id] ?? null,
    }));
  }, [accountId, postInsightsByKey, recentPosts]);

  const intelligence = useMemo(
    () => analyzeContentPerformance(enrichedPosts),
    [enrichedPosts]
  );

  const formatChartData = useMemo(
    () =>
      intelligence.formatBreakdown.map((item) => ({
        label: item.label,
        avgViews: item.avgViews ?? 0,
        avgReach: item.avgReach ?? 0,
        avgInteractions: item.avgInteractions ?? 0,
      })),
    [intelligence.formatBreakdown]
  );

  const rankedTopPosts = useMemo(() => {
    const getScore = (entry: (typeof enrichedPosts)[number]): number => {
      if (topFilter === "views") return entry.insights?.views ?? -1;
      if (topFilter === "reach") return entry.insights?.reach ?? -1;
      if (topFilter === "reels") {
        return entry.post.normalized_type === "reel"
          ? (entry.insights?.views ??
              entry.insights?.totalInteractions ??
              (entry.post.like_count ?? 0) + (entry.post.comments_count ?? 0))
          : -1;
      }
      return (
        entry.insights?.totalInteractions ??
        (entry.post.like_count ?? 0) + (entry.post.comments_count ?? 0)
      );
    };

    return enrichedPosts
      .filter((entry) => (topFilter === "reels" ? entry.post.normalized_type === "reel" : true))
      .sort((a, b) => getScore(b) - getScore(a))
      .slice(0, 5);
  }, [enrichedPosts, topFilter]);

  const kpiCards = [
    {
      key: "views",
      label: "Views",
      tone: "pink" as const,
      icon: <EyeIcon className="h-5 w-5" />,
      kpi: accountInsights?.kpis.views ?? null,
    },
    {
      key: "reach",
      label: "Reach",
      tone: "violet" as const,
      icon: <UsersIcon className="h-5 w-5" />,
      kpi: accountInsights?.kpis.reach ?? null,
    },
    {
      key: "interactions",
      label: "Interactions",
      tone: "green" as const,
      icon: <SparkleIcon className="h-5 w-5" />,
      kpi: accountInsights?.kpis.interactions ?? null,
    },
    {
      key: "likes",
      label: "Likes",
      tone: "pink" as const,
      icon: <HeartIcon className="h-5 w-5" />,
      kpi: accountInsights?.kpis.likes ?? null,
    },
    {
      key: "comments",
      label: "Comments",
      tone: "amber" as const,
      icon: <ChatIcon className="h-5 w-5" />,
      kpi: accountInsights?.kpis.comments ?? null,
    },
    {
      key: "shares",
      label: "Shares",
      tone: "violet" as const,
      icon: <ShareIcon className="h-5 w-5" />,
      kpi: accountInsights?.kpis.shares ?? null,
    },
    {
      key: "saves",
      label: "Saves",
      tone: "green" as const,
      icon: <BookmarkIcon className="h-5 w-5" />,
      kpi: accountInsights?.kpis.saves ?? null,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <PillSelect
            value={preset}
            onChange={(val) => setPreset(val as DateRangePreset)}
            icon={<CalendarIcon className="h-4 w-4" />}
            ariaLabel="Insights date range"
          >
            <option value="7d">Last 7 days</option>
            <option value="14d">Last 14 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="custom">Custom range</option>
          </PillSelect>

          {preset === "custom" && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={customSince}
                max={customUntil}
                onChange={(e) => setCustomSince(e.target.value)}
                aria-label="Start date"
                className="rounded-full border border-[var(--line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
              <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                to
              </span>
              <input
                type="date"
                value={customUntil}
                min={customSince}
                onChange={(e) => setCustomUntil(e.target.value)}
                aria-label="End date"
                className="rounded-full border border-[var(--line)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] outline-none focus:border-[var(--primary)]"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            refresh();
            refreshPosts();
          }}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white px-4 py-2 text-xs font-bold text-[var(--ink)] transition-colors hover:bg-black/3 disabled:opacity-60"
        >
          {refreshing ? (
            <Spinner className="h-3.5 w-3.5 border-current/30 border-t-current" />
          ) : (
            <RefreshIcon className="h-3.5 w-3.5" />
          )}
          Refresh insights
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-[22px] border p-5"
          style={{
            borderColor: "var(--danger-border)",
            backgroundColor: "var(--danger-tint-faint)",
          }}
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="mt-0.5 shrink-0" style={{ color: "var(--danger-strong)" }}>
              <AlertIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold" style={{ color: "var(--danger-deep)" }}>
                {error.kind === "missing_permission"
                  ? "Insights permission required"
                  : error.kind === "expired"
                    ? `Instagram connection expired for @${handle}`
                    : error.kind === "rate_limited"
                      ? "Instagram rate limit reached"
                      : "Could not load account insights"}
              </p>
              <p className="mt-1 text-sm" style={{ color: "var(--danger-deep)" }}>
                {error.message}
              </p>
            </div>
          </div>
          {error.kind === "expired" || error.kind === "missing_permission" ? (
            <ConnectAccountButton
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full px-5 text-xs font-bold text-white"
              style={{ backgroundColor: "var(--danger-strong)" }}
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Reconnect @{handle}
            </ConnectAccountButton>
          ) : (
            error.retryable && (
              <button
                type="button"
                onClick={retry}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-white px-5 text-xs font-bold text-[var(--danger-deep)] shadow-sm transition-colors hover:bg-black/5"
              >
                Retry
              </button>
            )
          )}
        </div>
      )}

      {/* KPI Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-[26px] bg-black/5"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-4">
          {kpiCards.map((card) => {
            const val = card.kpi?.value ?? null;
            const trend = card.kpi ? formatTrend(card.kpi) : undefined;
            return (
              <div key={card.key} className="relative">
                <StatTile
                  label={card.label}
                  value={formatKpiValue(val)}
                  icon={card.icon}
                  tone={card.tone}
                  trend={trend}
                  corner={val === null ? "No data" : undefined}
                />
                <div className="absolute right-3 bottom-3">
                  <MetricInfoBadge
                    label={card.label}
                    description={KPI_DESCRIPTIONS[card.key]}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SimpleTimeSeriesChart
          title="Views over time"
          description="Daily total views across your account"
          data={accountInsights?.series ?? []}
          dataKey="views"
          seriesName="Views"
          color="var(--viz-series-1)"
          variant="area"
          loading={loading}
        />
        <SimpleTimeSeriesChart
          title="Reach over time"
          description="Daily unique accounts reached"
          data={accountInsights?.series ?? []}
          dataKey="reach"
          seriesName="Reach"
          color="var(--viz-series-2)"
          loading={loading}
        />
        <SimpleTimeSeriesChart
          title="Interactions over time"
          description="Daily likes, comments, shares, and saves"
          data={accountInsights?.series ?? []}
          dataKey="interactions"
          seriesName="Interactions"
          color="var(--viz-series-3)"
          loading={loading}
        />
        <ChartCard
          title="Content performance comparison"
          description="Average views & interactions by format (loaded posts)"
        >
          {postsLoading || postInsightsByKey.loading ? (
            <div className="h-60 w-full animate-pulse rounded-2xl bg-black/5" />
          ) : formatChartData.length === 0 ? (
            <ChartEmpty message="No posts available to compare content formats yet." />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={formatChartData}
                  margin={{ top: 8, right: 12, bottom: 0, left: -12 }}
                >
                  <CartesianGrid vertical={false} stroke={GRID_STROKE} strokeWidth={1} />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={{ stroke: AXIS_STROKE }}
                    tick={AXIS_TICK}
                    tickMargin={8}
                  />
                  <YAxis
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    tick={AXIS_TICK}
                    width={48}
                    tickFormatter={compactNumber}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar
                    dataKey="avgViews"
                    name="Avg views"
                    fill="var(--viz-series-1)"
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="avgInteractions"
                    name="Avg interactions"
                    fill="var(--viz-series-2)"
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>
      </div>

      {/* Content Performance Intelligence */}
      <ContentIntelligenceCard
        summary={intelligence}
        loading={postsLoading || postInsightsByKey.loading}
        onSelectPost={onSelectPost}
      />

      {/* Top Performing Content */}
      <section
        className="rounded-[28px] border-[1.5px] bg-white p-6"
        style={{ borderColor: "var(--line)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight" style={{ color: "var(--ink)" }}>
              Top Performing Content
            </h3>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Click any item to inspect detailed post metrics
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "views", label: "By views" },
                { id: "reach", label: "By reach" },
                { id: "interactions", label: "By interactions" },
                { id: "reels", label: "Top Reels" },
              ] as const
            ).map((pill) => {
              const active = topFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTopFilter(pill.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-[var(--ink)] text-white"
                      : "bg-black/4 text-[var(--muted)] hover:bg-black/8 hover:text-[var(--ink)]"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {postsLoading ? (
          <div className="mt-4 flex flex-col gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-black/5" />
            ))}
          </div>
        ) : rankedTopPosts.length === 0 ? (
          <p className="mt-4 text-sm" style={{ color: "var(--muted)" }}>
            No matching posts found for this filter.
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-2.5">
            {rankedTopPosts.map(({ post, insights }) => {
              const badge = TYPE_BADGE[post.normalized_type];
              const viewsLabel =
                insights?.views !== null && insights?.views !== undefined
                  ? `${compactNumber(insights.views)} views`
                  : "Views unavailable";
              const reachLabel =
                insights?.reach !== null && insights?.reach !== undefined
                  ? `${compactNumber(insights.reach)} reach`
                  : null;
              const interactionsVal =
                insights?.totalInteractions ??
                (post.like_count !== null || post.comments_count !== null
                  ? (post.like_count ?? 0) + (post.comments_count ?? 0)
                  : null);

              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => onSelectPost?.(post)}
                  className="flex items-center gap-3.5 rounded-2xl border p-3 text-left transition-colors hover:bg-black/3"
                  style={{ borderColor: "var(--line)" }}
                >
                  <PostThumbnail post={post} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
                      >
                        {badge.label}
                      </span>
                      <span className="text-xs" style={{ color: "var(--muted)" }}>
                        {new Date(post.timestamp).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-semibold" style={{ color: "var(--ink)" }}>
                      {post.caption?.trim() || "Untitled post"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-extrabold tabular-nums" style={{ color: "var(--ink)" }}>
                      {viewsLabel}
                    </p>
                    <p className="text-xs tabular-nums" style={{ color: "var(--muted)" }}>
                      {reachLabel ?? (interactionsVal !== null ? `${compactNumber(interactionsVal)} interactions` : "—")}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
