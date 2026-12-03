"use client";

import { useMemo, useState } from "react";
import {
  AlertIcon,
  ChatIcon,
  HeartIcon,
  ImageIcon,
  LayersIcon,
  PlayIcon,
  RefreshIcon,
  VideoCameraIcon,
} from "@/components/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { ConnectAccountButton } from "@/features/accounts/components/ConnectAccountButton";
import { useAccountPosts } from "@/features/accounts/hooks/useAccountPosts";
import { compactNumber } from "@/features/analytics/lib/metrics";
import type {
  NormalizedMediaItem,
  NormalizedMediaType,
} from "@/lib/instagram/insightsTypes";

type MediaTypeFilter = "all" | NormalizedMediaType;

const FILTER_OPTIONS: Array<{ id: MediaTypeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "reel", label: "Reels" },
  { id: "video", label: "Videos" },
  { id: "carousel", label: "Carousels" },
];

const TYPE_META: Record<
  NormalizedMediaType,
  { label: string; icon: typeof ImageIcon }
> = {
  reel: { label: "Reel", icon: PlayIcon },
  video: { label: "Video", icon: VideoCameraIcon },
  carousel: { label: "Carousel", icon: LayersIcon },
  image: { label: "Image", icon: ImageIcon },
};

function PostTile({
  post,
  onSelect,
}: {
  post: NormalizedMediaItem;
  onSelect: (post: NormalizedMediaItem) => void;
}) {
  const [imgError, setImgError] = useState(false);
  const thumb = post.thumbnail_url ?? post.media_url;
  const meta = TYPE_META[post.normalized_type];
  const TypeIcon = meta.icon;

  return (
    <button
      type="button"
      onClick={() => onSelect(post)}
      className="group relative aspect-square w-full overflow-hidden rounded-2xl border bg-black/5 text-left transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
      style={{ borderColor: "var(--line)" }}
      aria-label={`Inspect ${meta.label.toLowerCase()} posted on ${new Date(post.timestamp).toLocaleDateString("en-US")}`}
    >
      {thumb && !imgError ? (
        <img
          src={thumb}
          alt={post.caption?.slice(0, 60) ?? "Instagram post"}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-3 text-center"
          style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
        >
          <TypeIcon className="h-6 w-6" />
          <span className="text-[11px] font-bold">{meta.label}</span>
        </div>
      )}

      {/* Top-right media type indicator */}
      <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
        <TypeIcon className="h-3 w-3" />
        <span className="hidden sm:inline">{meta.label}</span>
      </span>

      {/* Bottom hover/focus overlay */}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-2.5 pt-6 pb-2 text-xs font-bold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <HeartIcon className="h-3.5 w-3.5" />
          {post.like_count !== null ? compactNumber(post.like_count) : "—"}
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <ChatIcon className="h-3.5 w-3.5" />
          {post.comments_count !== null ? compactNumber(post.comments_count) : "—"}
        </span>
      </div>
    </button>
  );
}

export function AccountPostsGrid({
  accountId,
  handle,
  onSelectPost,
}: {
  accountId: string;
  handle: string;
  onSelectPost: (post: NormalizedMediaItem) => void;
}) {
  const [filter, setFilter] = useState<MediaTypeFilter>("all");
  const {
    items,
    paging,
    loading,
    loadingMore,
    refreshing,
    error,
    loadMore,
    refresh,
    retry,
  } = useAccountPosts({
    accountId,
    enabled: true,
    limit: 24,
  });

  const filteredItems = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((item) => item.normalized_type === filter);
  }, [items, filter]);

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter posts by type">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[var(--ink)] text-white"
                    : "bg-black/4 text-[var(--muted)] hover:bg-black/8 hover:text-[var(--ink)]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
            Newest first
          </span>
          <button
            type="button"
            onClick={refresh}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--ink)] transition-colors hover:bg-black/3 disabled:opacity-60"
          >
            {refreshing ? (
              <Spinner className="h-3.5 w-3.5 border-current/30 border-t-current" />
            ) : (
              <RefreshIcon className="h-3.5 w-3.5" />
            )}
            Refresh
          </button>
        </div>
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
                {error.kind === "expired"
                  ? `Instagram connection expired for @${handle}`
                  : error.kind === "missing_permission"
                    ? "Missing Instagram permissions"
                    : "Could not load posts"}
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
                className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-white px-5 text-xs font-bold text-[var(--danger-deep)] shadow-sm transition-colors hover:bg-black/5"
              >
                Retry
              </button>
            )
          )}
        </div>
      )}

      {/* Grid / Loading / Empty */}
      {loading ? (
        <div className="grid grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-square animate-pulse rounded-2xl bg-black/5"
            />
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <EmptyState
          icon={<ImageIcon className="h-6 w-6" />}
          title="No posts found"
          description={`@${handle} doesn't have any published Instagram posts yet.`}
        />
      ) : filteredItems.length === 0 ? (
        <div
          className="rounded-3xl border border-dashed p-8 text-center text-sm"
          style={{ borderColor: "var(--line)", color: "var(--muted)" }}
        >
          No {filter === "all" ? "posts" : `${filter}s`} in the loaded set.
          {paging.hasMore && " Try loading more posts below."}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-4">
          {filteredItems.map((post) => (
            <PostTile key={post.id} post={post} onSelect={onSelectPost} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {paging.hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-[var(--line)] bg-white px-6 text-sm font-bold text-[var(--ink)] transition-colors hover:bg-black/3 disabled:opacity-60"
          >
            {loadingMore && (
              <Spinner className="h-4 w-4 border-current/30 border-t-current" />
            )}
            {loadingMore ? "Loading more…" : "Load more posts"}
          </button>
        </div>
      )}
    </div>
  );
}
