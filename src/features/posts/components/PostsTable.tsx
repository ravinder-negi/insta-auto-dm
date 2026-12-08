"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  BoltIcon,
  CalendarIcon,
  ClockIcon,
  GridIcon,
  ImageIcon,
  LayersIcon,
  PencilIcon,
  PlayIcon,
  SendIcon,
  TrashIcon,
  VideoCameraIcon,
} from "@/components/icons";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { secondaryButtonClass } from "@/components/ui/styles";
import { deleteScheduledPost, publishPostNow } from "@/features/posts/actions";
import { NewPostButton } from "./NewPostButton";
import {
  PostComposerModal,
  type PostAccountOption,
} from "./PostComposerModal";
import type { PostMediaItem, PostStatus, PostType, PostUserTag } from "@/types";

export interface ScheduledPostRow {
  id: string;
  instagram_account_id: string;
  accountHandle: string;
  post_type: PostType;
  caption: string | null;
  media_items: PostMediaItem[];
  cover_url: string | null;
  share_to_feed: boolean;
  alt_text: string | null;
  collaborators: string[];
  user_tags: PostUserTag[];
  status: PostStatus;
  scheduled_at: string | null;
  published_at: string | null;
  ig_media_id: string | null;
  error_message: string | null;
  created_at: string;
}

const STATUS_STYLE: Record<
  PostStatus,
  { label: string; bg: string; color: string }
> = {
  published: {
    label: "Published",
    bg: "var(--success-tint)",
    color: "var(--success-text)",
  },
  scheduled: {
    label: "Scheduled",
    bg: "var(--tint2)",
    color: "var(--violet)",
  },
  publishing: {
    label: "Publishing",
    bg: "var(--warning-tint)",
    color: "var(--warning-text)",
  },
  draft: {
    label: "Draft",
    bg: "var(--tint2)",
    color: "var(--muted)",
  },
  failed: {
    label: "Failed",
    bg: "var(--danger-tint)",
    color: "var(--danger-strong)",
  },
};

const TYPE_META: Record<
  PostType,
  { label: string; icon: typeof ImageIcon }
> = {
  image: { label: "Image", icon: ImageIcon },
  reel: { label: "Reel", icon: PlayIcon },
  video: { label: "Video", icon: VideoCameraIcon },
  story: { label: "Story", icon: ClockIcon },
  carousel: { label: "Carousel", icon: LayersIcon },
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDayHeading(iso: string | null): string {
  if (!iso) return "Unscheduled";
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

type StatusFilter = "all" | PostStatus;

const FILTER_TABS: Array<{ id: StatusFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "scheduled", label: "Scheduled" },
  { id: "published", label: "Published" },
  { id: "draft", label: "Drafts" },
  { id: "failed", label: "Failed" },
];

export function PostsTable({
  posts,
  accounts,
}: {
  posts: ScheduledPostRow[];
  accounts: PostAccountOption[];
}) {
  const toast = useToast();
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<ScheduledPostRow | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [viewMode, setViewMode] = useState<"list" | "queue">("list");

  const counts = useMemo(() => {
    const map: Record<StatusFilter, number> = {
      all: posts.length,
      scheduled: 0,
      published: 0,
      publishing: 0,
      draft: 0,
      failed: 0,
    };
    for (const post of posts) {
      map[post.status] += 1;
    }
    return map;
  }, [posts]);

  const filteredPosts = useMemo(() => {
    if (viewMode === "queue") {
      return posts
        .filter((p) => p.status === "scheduled")
        .sort((a, b) => {
          const aTime = new Date(a.scheduled_at ?? a.created_at).getTime();
          const bTime = new Date(b.scheduled_at ?? b.created_at).getTime();
          return aTime - bTime;
        });
    }
    return statusFilter === "all"
      ? posts
      : posts.filter((p) => p.status === statusFilter);
  }, [posts, statusFilter, viewMode]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, ScheduledPostRow[]>();
    for (const post of filteredPosts) {
      const key = formatDayHeading(post.scheduled_at ?? post.created_at);
      const existing = groups.get(key) ?? [];
      existing.push(post);
      groups.set(key, existing);
    }
    return Array.from(groups.entries());
  }, [filteredPosts]);

  async function handlePublishNow(postId: string) {
    setPublishingId(postId);
    try {
      const res = await publishPostNow(postId);
      if ("error" in res) {
        toast.error(res.error);
      } else {
        toast.success("Post published to Instagram.");
      }
    } finally {
      setPublishingId(null);
    }
  }

  function renderPostRow(post: ScheduledPostRow) {
    const firstMedia = post.media_items[0];
    const typeMeta = TYPE_META[post.post_type];
    const TypeIcon = typeMeta.icon;
    const statusStyle = STATUS_STYLE[post.status];
    const canPublishNow =
      post.status === "draft" ||
      post.status === "scheduled" ||
      post.status === "failed";
    const isPublishing = publishingId === post.id;

    return (
      <div
        key={post.id}
        className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 items-start gap-4">
          <div
            className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border bg-black/5"
            style={{ borderColor: "var(--line)" }}
          >
            {firstMedia ? (
              firstMedia.media_type === "video" ? (
                <video
                  src={firstMedia.url}
                  className="h-full w-full object-cover"
                  muted
                  playsInline
                />
              ) : (
                <img
                  src={firstMedia.url}
                  alt={post.caption?.slice(0, 40) ?? "Scheduled post"}
                  className="h-full w-full object-cover"
                />
              )
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--muted)]">
                <TypeIcon className="h-5 w-5" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[var(--ink)]">
                @{post.accountHandle}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: "var(--tint2)",
                  color: "var(--violet)",
                }}
              >
                <TypeIcon className="h-3 w-3" />
                {typeMeta.label}
                {post.post_type === "carousel"
                  ? ` (${post.media_items.length})`
                  : ""}
              </span>
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: statusStyle.bg,
                  color: statusStyle.color,
                }}
              >
                {statusStyle.label}
              </span>
            </div>

            <p className="mt-1 line-clamp-2 text-sm text-[var(--muted)]">
              {post.post_type === "story"
                ? "Story media (captions not supported on stories)"
                : post.caption || "No caption"}
            </p>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
              {post.status === "published" && post.published_at ? (
                <span>Published {formatDateTime(post.published_at)}</span>
              ) : post.scheduled_at ? (
                <span>Scheduled for {formatDateTime(post.scheduled_at)}</span>
              ) : (
                <span>Created {formatDateTime(post.created_at)}</span>
              )}
              {post.ig_media_id && (
                <span className="font-mono text-[11px]">
                  IG ID: {post.ig_media_id}
                </span>
              )}
            </div>

            {post.error_message && (
              <p className="mt-1.5 text-xs font-semibold text-[var(--danger-strong)]">
                {post.error_message}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {post.status === "published" &&
            post.ig_media_id &&
            post.post_type !== "story" && (
              <Link href="/dashboard/rules?new=1" className={secondaryButtonClass}>
                <BoltIcon className="h-3.5 w-3.5 text-[var(--violet)]" />
                Create AutoDM
              </Link>
            )}

          {canPublishNow && (
            <>
              <button
                type="button"
                onClick={() => setEditingPost(post)}
                className={secondaryButtonClass}
                aria-label="Edit post"
              >
                <PencilIcon className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => handlePublishNow(post.id)}
                disabled={isPublishing}
                className={secondaryButtonClass}
              >
                {isPublishing ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : (
                  <SendIcon className="h-3.5 w-3.5" />
                )}
                {isPublishing ? "Publishing..." : "Publish now"}
              </button>
            </>
          )}

          <ConfirmAction
            title="Delete post?"
            description="This removes the scheduled post record and its uploaded media from DMLink. Already-published posts on Instagram are not deleted."
            confirmLabel="Delete"
            action={async () => {
              const res = await deleteScheduledPost(post.id);
              if ("error" in res) {
                toast.error(res.error);
                return false;
              }
              toast.success("Post deleted.");
            }}
            trigger={
              <button
                type="button"
                className={secondaryButtonClass}
                aria-label="Delete post"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Filter tabs (List view) + View switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {viewMode === "list" ? (
            FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.id;
              const count = counts[tab.id];
              if (tab.id !== "all" && count === 0 && !active) return null;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-[var(--violet)] bg-[var(--tint2)] text-[var(--violet)]"
                      : "border-[var(--line)] bg-white text-[var(--muted)] hover:text-[var(--ink)] dark:bg-zinc-900"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="opacity-70 tabular-nums">{count}</span>
                </button>
              );
            })
          ) : (
            <span className="text-xs font-semibold text-[var(--muted)]">
              Upcoming scheduled posts ({filteredPosts.length})
            </span>
          )}
        </div>

        <div
          className="inline-flex items-center rounded-xl border bg-white p-1 dark:bg-zinc-900"
          style={{ borderColor: "var(--line)" }}
        >
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
              viewMode === "list"
                ? "bg-[var(--tint2)] text-[var(--violet)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            <GridIcon className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode("queue")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
              viewMode === "queue"
                ? "bg-[var(--tint2)] text-[var(--violet)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            Schedule queue
          </button>
        </div>
      </div>

      {filteredPosts.length === 0 ? (
        viewMode === "queue" ? (
          <EmptyState
            icon={<CalendarIcon className="h-7 w-7" />}
            title="Your schedule queue is empty"
            description="Schedule an image, reel, video, story, or carousel post and it will appear here grouped by date."
            action={<NewPostButton accounts={accounts} label="Schedule a post" />}
          />
        ) : (
          <EmptyState
            icon={<GridIcon className="h-7 w-7" />}
            title="No posts match this filter"
            description="Try switching to another status tab or create a new post."
            action={
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className={secondaryButtonClass}
              >
                Show all posts
              </button>
            }
          />
        )
      ) : viewMode === "queue" ? (
        <div className="flex flex-col gap-5">
          {groupedByDay.map(([dayLabel, dayPosts]) => (
            <div key={dayLabel} className="flex flex-col gap-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                {dayLabel}
              </h3>
              <div
                className="overflow-hidden rounded-3xl border bg-white dark:border-white/10 dark:bg-zinc-900"
                style={{ borderColor: "var(--line)" }}
              >
                <div className="divide-y divide-[var(--line)]">
                  {dayPosts.map(renderPostRow)}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          className="overflow-hidden rounded-3xl border bg-white dark:border-white/10 dark:bg-zinc-900"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="divide-y divide-[var(--line)]">
            {filteredPosts.map(renderPostRow)}
          </div>
        </div>
      )}

      {editingPost && (
        <PostComposerModal
          key={editingPost.id}
          open={true}
          onClose={() => setEditingPost(null)}
          accounts={accounts}
          initialPost={editingPost}
        />
      )}
    </div>
  );
}
