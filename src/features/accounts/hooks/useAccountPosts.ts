"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  MediaPagingInfo,
  NormalizedMediaItem,
} from "@/lib/instagram/insightsTypes";
import { mapApiError, type InsightsHookError } from "./useAccountInsights";

interface CachedPosts {
  expiresAt: number;
  items: NormalizedMediaItem[];
  paging: MediaPagingInfo;
}

const POSTS_CACHE_TTL_MS = 3 * 60 * 1000;
const postsCache = new Map<string, CachedPosts>();

function mergeUniquePosts(
  existing: NormalizedMediaItem[],
  incoming: NormalizedMediaItem[]
): NormalizedMediaItem[] {
  const seen = new Set(existing.map((p) => p.id));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export function useAccountPosts(params: {
  accountId: string | null;
  enabled?: boolean;
  limit?: number;
}) {
  const { accountId, enabled = true, limit = 24 } = params;
  const key = accountId ?? "";

  const [state, setState] = useState<{
    key: string;
    items: NormalizedMediaItem[];
    paging: MediaPagingInfo;
    loading: boolean;
    loadingMore: boolean;
    refreshing: boolean;
    error: InsightsHookError | null;
  }>({
    key,
    items: [],
    paging: { nextCursor: null, hasMore: false },
    loading: false,
    loadingMore: false,
    refreshing: false,
    error: null,
  });

  const abortRef = useRef<AbortController | null>(null);

  const loadFirstPage = useCallback(
    async (bypassCache: boolean) => {
      if (!accountId || !enabled) return;

      if (!bypassCache) {
        const cached = postsCache.get(accountId);
        if (cached && Date.now() <= cached.expiresAt) {
          setState({
            key: accountId,
            items: cached.items,
            paging: cached.paging,
            loading: false,
            loadingMore: false,
            refreshing: false,
            error: null,
          });
          return;
        }
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState((prev) => ({
        key: accountId,
        items: prev.key === accountId ? prev.items : [],
        paging:
          prev.key === accountId
            ? prev.paging
            : { nextCursor: null, hasMore: false },
        loading: prev.key !== accountId || prev.items.length === 0,
        loadingMore: false,
        refreshing:
          bypassCache && prev.key === accountId && prev.items.length > 0,
        error: null,
      }));

      try {
        const url = new URL("/api/instagram/media", window.location.origin);
        url.searchParams.set("account_id", accountId);
        url.searchParams.set("limit", String(limit));
        url.searchParams.set("include_children", "1");

        const res = await fetch(url, { signal: controller.signal });
        const body = await res.json().catch(() => null);

        if (controller.signal.aborted) return;

        if (!res.ok) {
          setState((prev) => ({
            key: accountId,
            items: prev.key === accountId ? prev.items : [],
            paging: { nextCursor: null, hasMore: false },
            loading: false,
            loadingMore: false,
            refreshing: false,
            error: mapApiError(body, "Failed to load Instagram posts"),
          }));
          return;
        }

        const items = (body.items ?? []) as NormalizedMediaItem[];
        const paging: MediaPagingInfo = body.paging ?? {
          nextCursor: null,
          hasMore: false,
        };

        postsCache.set(accountId, {
          expiresAt: Date.now() + POSTS_CACHE_TTL_MS,
          items,
          paging,
        });

        setState({
          key: accountId,
          items,
          paging,
          loading: false,
          loadingMore: false,
          refreshing: false,
          error: null,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          key: accountId,
          items: prev.key === accountId ? prev.items : [],
          paging: { nextCursor: null, hasMore: false },
          loading: false,
          loadingMore: false,
          refreshing: false,
          error: {
            kind: "generic",
            message:
              err instanceof Error
                ? err.message
                : "Failed to load Instagram posts",
            retryable: true,
          },
        }));
      }
    },
    [accountId, enabled, limit]
  );

  const loadMore = useCallback(async () => {
    if (!accountId || !enabled) return;
    if (state.key !== accountId || !state.paging.nextCursor || state.loadingMore) {
      return;
    }

    const cursor = state.paging.nextCursor;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState((prev) => ({ ...prev, loadingMore: true, error: null }));

    try {
      const url = new URL("/api/instagram/media", window.location.origin);
      url.searchParams.set("account_id", accountId);
      url.searchParams.set("limit", String(limit));
      url.searchParams.set("include_children", "1");
      url.searchParams.set("after", cursor);

      const res = await fetch(url, { signal: controller.signal });
      const body = await res.json().catch(() => null);

      if (controller.signal.aborted) return;

      if (!res.ok) {
        setState((prev) => ({
          ...prev,
          loadingMore: false,
          error: mapApiError(body, "Failed to load more posts"),
        }));
        return;
      }

      const nextItems = (body.items ?? []) as NormalizedMediaItem[];
      const nextPaging: MediaPagingInfo = body.paging ?? {
        nextCursor: null,
        hasMore: false,
      };

      setState((prev) => {
        if (prev.key !== accountId) return prev;
        const merged = mergeUniquePosts(prev.items, nextItems);
        postsCache.set(accountId, {
          expiresAt: Date.now() + POSTS_CACHE_TTL_MS,
          items: merged,
          paging: nextPaging,
        });
        return {
          ...prev,
          items: merged,
          paging: nextPaging,
          loadingMore: false,
          error: null,
        };
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      setState((prev) => ({
        ...prev,
        loadingMore: false,
        error: {
          kind: "generic",
          message:
            err instanceof Error ? err.message : "Failed to load more posts",
          retryable: true,
        },
      }));
    }
  }, [accountId, enabled, limit, state.key, state.loadingMore, state.paging.nextCursor]);

  useEffect(() => {
    loadFirstPage(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadFirstPage]);

  const active = state.key === key;

  return {
    items: active ? state.items : [],
    paging: active ? state.paging : { nextCursor: null, hasMore: false },
    loading: Boolean(accountId && enabled) && (!active || state.loading),
    loadingMore: active && state.loadingMore,
    refreshing: active && state.refreshing,
    error: active ? state.error : null,
    loadMore,
    refresh: () => loadFirstPage(true),
    retry: () => loadFirstPage(true),
  };
}
