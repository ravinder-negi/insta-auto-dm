"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  NormalizedAccountInsights,
  NormalizedMediaItem,
  NormalizedPostInsights,
} from "@/lib/instagram/insightsTypes";

export type InsightsErrorKind =
  | "expired"
  | "missing_permission"
  | "rate_limited"
  | "generic";

export interface InsightsHookError {
  kind: InsightsErrorKind;
  message: string;
  retryable: boolean;
}

export type DateRangePreset = "7d" | "14d" | "30d" | "90d" | "custom";

export function computeDateRange(
  preset: DateRangePreset,
  customSince?: string,
  customUntil?: string
): { since: string; until: string } {
  const now = new Date();
  const todayIso = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  )
    .toISOString()
    .slice(0, 10);

  if (preset === "custom" && customSince && customUntil) {
    return customSince <= customUntil
      ? { since: customSince, until: customUntil }
      : { since: customUntil, until: customSince };
  }

  const days =
    preset === "7d" ? 7 : preset === "14d" ? 14 : preset === "90d" ? 90 : 30;
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  start.setUTCDate(start.getUTCDate() - (days - 1));

  return {
    since: start.toISOString().slice(0, 10),
    until: todayIso,
  };
}

export function mapApiError(
  body: unknown,
  fallbackMessage: string
): InsightsHookError {
  const obj =
    body && typeof body === "object"
      ? (body as {
          error?: unknown;
          errorCode?: unknown;
          retryable?: unknown;
        })
      : {};

  const message =
    typeof obj.error === "string" && obj.error.trim()
      ? obj.error
      : fallbackMessage;

  let kind: InsightsErrorKind = "generic";
  if (obj.errorCode === "TOKEN_EXPIRED") kind = "expired";
  else if (obj.errorCode === "MISSING_PERMISSION") kind = "missing_permission";
  else if (obj.errorCode === "RATE_LIMITED") kind = "rate_limited";

  return {
    kind,
    message,
    retryable: typeof obj.retryable === "boolean" ? obj.retryable : kind !== "expired" && kind !== "missing_permission",
  };
}

const CLIENT_CACHE_TTL_MS = 3 * 60 * 1000;

interface CachedEntry<T> {
  expiresAt: number;
  data: T;
}

const accountInsightsCache = new Map<string, CachedEntry<NormalizedAccountInsights>>();
const postInsightsCache = new Map<string, CachedEntry<NormalizedPostInsights>>();

function readCache<T>(
  cache: Map<string, CachedEntry<T>>,
  key: string
): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function writeCache<T>(
  cache: Map<string, CachedEntry<T>>,
  key: string,
  data: T
): void {
  cache.set(key, {
    expiresAt: Date.now() + CLIENT_CACHE_TTL_MS,
    data,
  });
}

export function useAccountInsights(params: {
  accountId: string | null;
  since: string;
  until: string;
  enabled?: boolean;
}) {
  const { accountId, since, until, enabled = true } = params;
  const cacheKey = accountId ? `${accountId}:${since}:${until}` : "";

  const [state, setState] = useState<{
    key: string;
    data: NormalizedAccountInsights | null;
    error: InsightsHookError | null;
    loading: boolean;
    refreshing: boolean;
  }>({
    key: cacheKey,
    data: null,
    error: null,
    loading: false,
    refreshing: false,
  });

  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (bypassCache: boolean) => {
      if (!accountId || !enabled) return;

      const targetKey = `${accountId}:${since}:${until}`;
      if (!bypassCache) {
        const cached = readCache(accountInsightsCache, targetKey);
        if (cached) {
          setState({
            key: targetKey,
            data: cached,
            error: null,
            loading: false,
            refreshing: false,
          });
          return;
        }
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState((prev) => ({
        key: targetKey,
        data: prev.key === targetKey ? prev.data : null,
        error: null,
        loading: prev.key !== targetKey || prev.data === null,
        refreshing: bypassCache && prev.key === targetKey && prev.data !== null,
      }));

      try {
        const url = new URL("/api/instagram/insights", window.location.origin);
        url.searchParams.set("scope", "account");
        url.searchParams.set("account_id", accountId);
        url.searchParams.set("since", since);
        url.searchParams.set("until", until);
        if (bypassCache) url.searchParams.set("refresh", "1");

        const res = await fetch(url, { signal: controller.signal });
        const body = await res.json().catch(() => null);

        if (controller.signal.aborted) return;

        if (!res.ok) {
          setState({
            key: targetKey,
            data: null,
            error: mapApiError(body, "Failed to load account insights"),
            loading: false,
            refreshing: false,
          });
          return;
        }

        const insights = body.insights as NormalizedAccountInsights;
        writeCache(accountInsightsCache, targetKey, insights);
        setState({
          key: targetKey,
          data: insights,
          error: null,
          loading: false,
          refreshing: false,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setState({
          key: targetKey,
          data: null,
          error: {
            kind: "generic",
            message:
              err instanceof Error
                ? err.message
                : "Failed to load account insights",
            retryable: true,
          },
          loading: false,
          refreshing: false,
        });
      }
    },
    [accountId, since, until, enabled]
  );

  useEffect(() => {
    load(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [load]);

  const active = state.key === cacheKey;

  return {
    data: active ? state.data : null,
    error: active ? state.error : null,
    loading: Boolean(accountId && enabled) && (!active || state.loading),
    refreshing: active && state.refreshing,
    refresh: () => load(true),
    retry: () => load(true),
  };
}

export function usePostInsights(params: {
  accountId: string | null;
  post: NormalizedMediaItem | null;
  enabled?: boolean;
}) {
  const { accountId, post, enabled = true } = params;
  const cacheKey = accountId && post ? `${accountId}:${post.id}` : "";

  const [state, setState] = useState<{
    key: string;
    data: NormalizedPostInsights | null;
    error: InsightsHookError | null;
    loading: boolean;
  }>({
    key: cacheKey,
    data: null,
    error: null,
    loading: false,
  });

  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (bypassCache: boolean) => {
      if (!accountId || !post || !enabled) return;

      const targetKey = `${accountId}:${post.id}`;
      if (!bypassCache) {
        const cached = readCache(postInsightsCache, targetKey);
        if (cached) {
          setState({
            key: targetKey,
            data: cached,
            error: null,
            loading: false,
          });
          return;
        }
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState({
        key: targetKey,
        data: null,
        error: null,
        loading: true,
      });

      try {
        const url = new URL("/api/instagram/insights", window.location.origin);
        url.searchParams.set("scope", "media");
        url.searchParams.set("account_id", accountId);
        url.searchParams.set("media_id", post.id);
        url.searchParams.set("media_type", post.media_type);
        if (post.media_product_type) {
          url.searchParams.set("media_product_type", post.media_product_type);
        }
        if (bypassCache) url.searchParams.set("refresh", "1");

        const res = await fetch(url, { signal: controller.signal });
        const body = await res.json().catch(() => null);

        if (controller.signal.aborted) return;

        if (!res.ok) {
          setState({
            key: targetKey,
            data: null,
            error: mapApiError(body, "Failed to load post insights"),
            loading: false,
          });
          return;
        }

        const insights = body.insights as NormalizedPostInsights;
        writeCache(postInsightsCache, targetKey, insights);
        setState({
          key: targetKey,
          data: insights,
          error: null,
          loading: false,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setState({
          key: targetKey,
          data: null,
          error: {
            kind: "generic",
            message:
              err instanceof Error ? err.message : "Failed to load post insights",
            retryable: true,
          },
          loading: false,
        });
      }
    },
    [accountId, post, enabled]
  );

  useEffect(() => {
    load(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [load]);

  const active = state.key === cacheKey;

  return {
    data: active ? state.data : null,
    error: active ? state.error : null,
    loading: Boolean(accountId && post && enabled) && (!active || state.loading),
    refresh: () => load(true),
    retry: () => load(true),
  };
}
