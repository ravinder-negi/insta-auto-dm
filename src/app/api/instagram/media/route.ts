import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  INSTAGRAM_API_VERSION as API_VERSION,
  INSTAGRAM_GRAPH_BASE_URL,
} from "@/lib/instagram/config";
import { getOwnAccountTokens } from "@/lib/instagram/tokens";
import { classifyMetaError, metaErrorResponse } from "@/lib/instagram/apiErrors";
import { normalizeMediaType } from "@/lib/instagram/normalizeInsights";
import type { MediaItemChild, NormalizedMediaItem } from "@/lib/instagram/insightsTypes";

interface RawInstagramMediaChild {
  id: string;
  media_type: string;
  media_url?: string;
  thumbnail_url?: string;
}

interface RawInstagramMediaItem {
  id: string;
  caption?: string;
  media_type: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
  media_product_type?: string;
  shortcode?: string;
  children?: {
    data?: RawInstagramMediaChild[];
  };
}

export async function GET(request: NextRequest) {
  const accountId = request.nextUrl.searchParams.get("account_id");
  // Stories are a separate Graph API node from posts/reels, and only expose
  // a subset of fields (no caption, no permalink) — they're ephemeral, so
  // this only ever returns whatever's currently live on the account.
  const isStory = request.nextUrl.searchParams.get("type") === "story";
  const after = request.nextUrl.searchParams.get("after");
  const includeChildren =
    request.nextUrl.searchParams.get("include_children") === "1";

  const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "25");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(50, Math.max(1, Math.trunc(rawLimit)))
    : 25;

  if (!accountId) {
    return NextResponse.json({ error: "account_id is required" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  // Scoped to the signed-in user's own accounts.
  const account = (await getOwnAccountTokens([accountId]).catch(() => null))?.get(accountId);

  if (!account) {
    return NextResponse.json({ error: "Instagram account not found" }, { status: 404 });
  }

  const mediaUrl = new URL(
    `${INSTAGRAM_GRAPH_BASE_URL}/${API_VERSION}/${account.instagramUserId}/${
      isStory ? "stories" : "media"
    }`
  );

  const postFields = [
    "id",
    "caption",
    "media_type",
    "media_url",
    "thumbnail_url",
    "permalink",
    "timestamp",
    "like_count",
    "comments_count",
    "media_product_type",
    "shortcode",
    ...(includeChildren ? ["children{id,media_type,media_url,thumbnail_url}"] : []),
  ].join(",");

  mediaUrl.searchParams.set(
    "fields",
    isStory ? "id,media_type,media_url,thumbnail_url,timestamp" : postFields
  );
  mediaUrl.searchParams.set("limit", String(limit));
  if (after) {
    mediaUrl.searchParams.set("after", after);
  }

  const mediaResponse = await fetch(mediaUrl, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${account.accessToken}` },
  });
  const mediaBody = await mediaResponse.json().catch(() => null);

  if (!mediaResponse.ok) {
    const classified = classifyMetaError(
      mediaBody,
      mediaResponse.status,
      `Failed to load ${isStory ? "stories" : "posts"} from Instagram`
    );
    return metaErrorResponse(classified);
  }

  const items: NormalizedMediaItem[] = (
    (mediaBody?.data ?? []) as RawInstagramMediaItem[]
  ).map((item) => {
    const children: MediaItemChild[] | undefined = Array.isArray(
      item.children?.data
    )
      ? item.children.data.map((child) => ({
          id: child.id,
          media_type: child.media_type,
          media_url: child.media_url ?? null,
          thumbnail_url: child.thumbnail_url ?? child.media_url ?? null,
        }))
      : undefined;

    return {
      id: item.id,
      caption: item.caption ?? null,
      media_type: item.media_type,
      normalized_type: normalizeMediaType(item.media_type, item.media_product_type),
      media_url: item.media_url ?? null,
      thumbnail_url: item.thumbnail_url ?? item.media_url ?? null,
      permalink: item.permalink ?? null,
      timestamp: item.timestamp,
      like_count: item.like_count ?? null,
      comments_count: item.comments_count ?? null,
      media_product_type: item.media_product_type ?? null,
      shortcode: item.shortcode ?? null,
      ...(children ? { children } : {}),
    };
  });

  const nextCursor =
    mediaBody?.paging?.next && typeof mediaBody?.paging?.cursors?.after === "string"
      ? (mediaBody.paging.cursors.after as string)
      : null;

  return NextResponse.json({
    items,
    paging: {
      nextCursor,
      hasMore: nextCursor !== null,
    },
  });
}
