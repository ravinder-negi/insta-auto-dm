"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  CopyIcon,
  ExternalLinkIcon,
  ImageIcon,
  LayersIcon,
  PlayIcon,
  RefreshIcon,
  VideoCameraIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { ConnectAccountButton } from "@/features/accounts/components/ConnectAccountButton";
import { usePostInsights } from "@/features/accounts/hooks/useAccountInsights";
import { BarList } from "@/features/analytics/components/BarList";
import type {
  NormalizedMediaItem,
  NormalizedMediaType,
} from "@/lib/instagram/insightsTypes";

const TYPE_LABELS: Record<NormalizedMediaType, string> = {
  reel: "Reel",
  video: "Video",
  carousel: "Carousel",
  image: "Image",
};

function formatDurationMs(ms: number | null): string {
  if (ms === null) return "—";
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function MetricRow({
  label,
  value,
  formatter,
  loading,
  variant = "row",
}: {
  label: string;
  value: number | null;
  formatter?: (val: number) => string;
  loading: boolean;
  variant?: "kpi" | "row";
}) {
  if (!loading && value === null) {
    return null;
  }

  const display =
    value !== null
      ? formatter
        ? formatter(value)
        : value.toLocaleString("en-US")
      : "—";

  if (variant === "kpi") {
    return (
      <div
        className="flex flex-col justify-between gap-1.5 rounded-2xl border px-3.5 py-3"
        style={{ borderColor: "var(--line)", backgroundColor: "var(--bg)" }}
      >
        <span className="text-[11px] font-semibold" style={{ color: "var(--muted)" }}>
          {label}
        </span>
        {loading ? (
          <span className="h-6 w-14 animate-pulse rounded bg-black/10" />
        ) : (
          <span
            className="text-lg font-extrabold leading-tight tabular-nums"
            style={{ color: "var(--ink)" }}
          >
            {display}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3"
      style={{ borderColor: "var(--line)", backgroundColor: "var(--bg)" }}
    >
      <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
        {label}
      </span>
      {loading ? (
        <span className="h-4 w-16 animate-pulse rounded bg-black/10" />
      ) : (
        <span
          className="text-sm font-extrabold tabular-nums"
          style={{ color: "var(--ink)" }}
        >
          {display}
        </span>
      )}
    </div>
  );
}

function MediaPreview({ post }: { post: NormalizedMediaItem }) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [mediaFailed, setMediaFailed] = useState(false);

  const slides =
    post.normalized_type === "carousel" && post.children && post.children.length > 0
      ? post.children.map((c) => ({
          id: c.id,
          type: c.media_type,
          url: c.media_url ?? c.thumbnail_url,
          poster: c.thumbnail_url ?? c.media_url,
        }))
      : [
          {
            id: post.id,
            type: post.media_type,
            url: post.media_url ?? post.thumbnail_url,
            poster: post.thumbnail_url ?? post.media_url,
          },
        ];

  const safeIndex = Math.min(slideIndex, Math.max(0, slides.length - 1));
  const current = slides[safeIndex];
  const isVideo =
    current?.type.toUpperCase() === "VIDEO" ||
    post.normalized_type === "reel" ||
    post.normalized_type === "video";

  const FallbackIcon =
    post.normalized_type === "reel"
      ? PlayIcon
      : post.normalized_type === "video"
        ? VideoCameraIcon
        : post.normalized_type === "carousel"
          ? LayersIcon
          : ImageIcon;

  return (
    <div className="relative overflow-hidden rounded-3xl border bg-black/5" style={{ borderColor: "var(--line)" }}>
      <div
        className={`relative flex max-h-[440px] w-full items-center justify-center bg-black/90 ${
          isVideo ? "aspect-[4/5]" : "aspect-square"
        }`}
      >
        {current?.url && !mediaFailed ? (
          isVideo && post.media_url ? (
            <video
              key={current.id}
              src={`/api/instagram/media-proxy?url=${encodeURIComponent(current.url)}`}
              poster={current.poster ?? undefined}
              controls
              playsInline
              onError={() => setMediaFailed(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <img
              key={current.id}
              src={current.url}
              alt={post.caption?.slice(0, 60) ?? "Instagram post"}
              referrerPolicy="no-referrer"
              onError={() => setMediaFailed(true)}
              className="h-full w-full object-contain"
            />
          )
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 p-6 text-white/70">
            <FallbackIcon className="h-10 w-10" />
            <span className="text-xs font-semibold">
              Preview unavailable (media URL expired)
            </span>
          </div>
        )}

        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => {
                setMediaFailed(false);
                setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
              }}
              aria-label="Previous slide"
              className="absolute top-1/2 left-3 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-black/80"
            >
              <ArrowLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMediaFailed(false);
                setSlideIndex((prev) => (prev + 1) % slides.length);
              }}
              aria-label="Next slide"
              className="absolute top-1/2 right-3 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition-colors hover:bg-black/80"
            >
              <ArrowRightIcon className="h-4 w-4" />
            </button>
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setMediaFailed(false);
                    setSlideIndex(idx);
                  }}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIndex ? "w-4 bg-white" : "w-1.5 bg-white/50"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function PostInsightsModal({
  accountId,
  handle,
  profilePictureUrl,
  post,
  onClose,
}: {
  accountId: string;
  handle: string;
  profilePictureUrl: string | null;
  post: NormalizedMediaItem;
  onClose: () => void;
}) {
  const [copiedCaption, setCopiedCaption] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    data: insights,
    error,
    loading,
    refresh,
    retry,
  } = usePostInsights({
    accountId,
    post,
    enabled: true,
  });

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    []
  );

  if (typeof document === "undefined") return null;

  const publishedAt = new Date(post.timestamp).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  const mainMetrics = [
    { key: "views", label: "Views", value: insights?.views ?? null },
    { key: "reach", label: "Reach", value: insights?.reach ?? null },
    {
      key: "likes",
      label: "Likes",
      value: insights?.likes ?? post.like_count ?? null,
    },
    {
      key: "comments",
      label: "Comments",
      value: insights?.comments ?? post.comments_count ?? null,
    },
    { key: "shares", label: "Shares", value: insights?.shares ?? null },
    { key: "saves", label: "Saves", value: insights?.saves ?? null },
  ];

  const advancedMetrics: Array<{
    key: string;
    label: string;
    value: number | null;
    formatter?: (val: number) => string;
    hideWhileLoadingIfNull?: boolean;
  }> = [
    {
      key: "totalInteractions",
      label: "Total interactions",
      value: insights?.totalInteractions ?? null,
    },
    {
      key: "videoViews",
      label: "Video views",
      value: insights?.videoViews ?? null,
      hideWhileLoadingIfNull: true,
    },
    {
      key: "avgWatchTimeMs",
      label: "Average watch time",
      value: insights?.avgWatchTimeMs ?? null,
      formatter: (v: number) => formatDurationMs(v),
    },
    {
      key: "totalWatchTimeMs",
      label: "Total watch time",
      value: insights?.totalWatchTimeMs ?? null,
      formatter: (v: number) => formatDurationMs(v),
    },
    { key: "reposts", label: "Reposts", value: insights?.reposts ?? null },
  ];

  const visibleMainMetrics = mainMetrics.filter(
    (m) => loading || m.value !== null
  );
  const visibleAdvancedMetrics = advancedMetrics.filter((m) =>
    loading ? !m.hideWhileLoadingIfNull || m.value !== null : m.value !== null
  );

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Post insights for @${handle}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[32px] border bg-white shadow-2xl"
        style={{ borderColor: "var(--line)" }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4"
          style={{ borderColor: "var(--line)", backgroundColor: "var(--bg)" }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={handle} src={profilePictureUrl} size="md" ring />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-extrabold" style={{ color: "var(--ink)" }}>
                  @{handle}
                </span>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
                >
                  {TYPE_LABELS[post.normalized_type]}
                </span>
              </div>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                {publishedAt}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              aria-label="Refresh post insights"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-white text-[var(--ink)] transition-colors hover:bg-black/5 disabled:opacity-50"
            >
              <RefreshIcon className="h-4 w-4" />
            </button>
            {post.permalink && (
              <a
                href={post.permalink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--ink)] transition-colors hover:bg-black/5"
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Open on Instagram</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close post insights"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-white text-[var(--ink)] transition-colors hover:bg-black/5"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          {/* Left: Media */}
          <div className="md:col-span-5">
            <div className="md:sticky md:top-0">
              <MediaPreview post={post} />
            </div>
          </div>

          {/* Right: Metrics, Breakdowns & Caption */}
          <div className="flex flex-col gap-5 md:col-span-7">
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
                style={{
                  borderColor: "var(--danger-border)",
                  backgroundColor: "var(--danger-tint-faint)",
                }}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 shrink-0" style={{ color: "var(--danger-strong)" }}>
                    <AlertIcon className="h-4 w-4" />
                  </span>
                  <p className="text-xs font-semibold" style={{ color: "var(--danger-deep)" }}>
                    {error.message}
                  </p>
                </div>
                {error.kind === "expired" || error.kind === "missing_permission" ? (
                  <ConnectAccountButton
                    reconnect
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white"
                    style={{ backgroundColor: "var(--danger-strong)" }}
                  >
                    Reconnect
                  </ConnectAccountButton>
                ) : (
                  error.retryable && (
                    <button
                      type="button"
                      onClick={retry}
                      className="rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--danger-deep)]"
                    >
                      Retry
                    </button>
                  )
                )}
              </div>
            )}

            {visibleMainMetrics.length > 0 && (
              <div>
                <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  Main Metrics
                </h4>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {visibleMainMetrics.map((m) => (
                    <MetricRow
                      key={m.key}
                      label={m.label}
                      value={m.value}
                      loading={loading}
                      variant="kpi"
                    />
                  ))}
                </div>
              </div>
            )}

            {visibleAdvancedMetrics.length > 0 && (
              <div>
                <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  Advanced Metrics
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visibleAdvancedMetrics.map((m) => (
                    <MetricRow
                      key={m.key}
                      label={m.label}
                      value={m.value}
                      formatter={m.formatter}
                      loading={loading}
                    />
                  ))}
                </div>
              </div>
            )}

            {insights && insights.breakdowns.length > 0 && (
              <div className="flex flex-col gap-3">
                <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  Metric Breakdowns
                </h4>
                {insights.breakdowns.map((bd) => (
                  <div
                    key={bd.dimension}
                    className="rounded-2xl border p-4"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <p className="mb-3 text-xs font-bold" style={{ color: "var(--ink)" }}>
                      {bd.dimension}
                    </p>
                    <BarList
                      rows={bd.values.map((v) => ({
                        key: v.label,
                        label: v.label,
                        value: v.value,
                      }))}
                      emptyMessage="No breakdown values returned."
                    />
                  </div>
                ))}
              </div>
            )}

            <div
              className="flex flex-1 flex-col rounded-2xl border p-4"
              style={{ borderColor: "var(--line)", backgroundColor: "var(--bg)" }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  Caption
                </span>
                {post.caption && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        navigator.clipboard?.writeText(post.caption ?? "");
                      } catch {
                        // Clipboard unavailable
                      }
                      setCopiedCaption(true);
                      if (copyTimer.current) clearTimeout(copyTimer.current);
                      copyTimer.current = setTimeout(() => setCopiedCaption(false), 1600);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[var(--ink)] shadow-2xs transition-colors hover:bg-black/5"
                  >
                    {copiedCaption ? (
                      <>
                        <CheckIcon className="h-3 w-3 text-[var(--success)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <CopyIcon className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                )}
              </div>
              <p
                className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed"
                style={{ color: post.caption ? "var(--ink)" : "var(--muted)" }}
              >
                {post.caption?.trim() || "No caption on this post."}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
