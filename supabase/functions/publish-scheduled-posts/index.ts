import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const API_VERSION = Deno.env.get("INSTAGRAM_API_VERSION") || "v27.0";
const GRAPH_BASE_URL = "https://graph.facebook.com";
const CONTAINER_POLL_INTERVAL_MS = 2500;
const CONTAINER_MAX_ATTEMPTS = 24;

interface PostMediaItem {
  url: string;
  media_type: "image" | "video";
}

interface PostUserTag {
  username: string;
  x: number;
  y: number;
}

interface DuePostRow {
  id: string;
  post_type: "image" | "video" | "reel" | "story" | "carousel";
  caption: string | null;
  media_items: PostMediaItem[];
  cover_url: string | null;
  share_to_feed: boolean;
  alt_text: string | null;
  collaborators: string[] | null;
  user_tags: PostUserTag[] | null;
  instagram_accounts: {
    instagram_user_id: string;
    access_token: string;
    is_active: boolean;
    token_status: string;
  };
}

function graphUrl(path: string): string {
  return `${GRAPH_BASE_URL}/${API_VERSION}/${path}`;
}

async function graphPost(
  path: string,
  accessToken: string,
  payload: Record<string, unknown>
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const body: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value) && value.length === 0) continue;
    body[key] = value;
  }

  const response = await fetch(graphUrl(path), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id) {
    return {
      ok: false,
      error: data?.error?.message ?? "Instagram rejected the media publish request.",
    };
  }
  return { ok: true, id: data.id };
}

async function waitForContainer(
  containerId: string,
  accessToken: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  for (let i = 0; i < CONTAINER_MAX_ATTEMPTS; i++) {
    const url = new URL(graphUrl(containerId));
    url.searchParams.set("fields", "status_code,status");

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        error: data?.error?.message ?? "Failed to check Instagram media container status.",
      };
    }

    const code = String(data?.status_code ?? "").toUpperCase();
    if (code === "FINISHED" || code === "PUBLISHED") return { ok: true };
    if (code === "ERROR" || code === "EXPIRED") {
      return {
        ok: false,
        error: data?.status || `Instagram media processing failed (${code}).`,
      };
    }

    await new Promise((r) => setTimeout(r, CONTAINER_POLL_INTERVAL_MS));
  }

  return {
    ok: false,
    error: "Instagram is still processing the media. Please retry publishing.",
  };
}

async function publishPost(post: DuePostRow): Promise<
  | { ok: true; containerId: string; mediaId: string }
  | { ok: false; error: string; containerId?: string }
> {
  const { instagram_user_id: igUserId, access_token: accessToken } =
    post.instagram_accounts;
  const mediaItems = post.media_items ?? [];
  if (mediaItems.length === 0) {
    return { ok: false, error: "At least one media item is required." };
  }

  const cleanCollaborators = (post.collaborators ?? [])
    .map((u) => u.trim().replace(/^@/, ""))
    .filter(Boolean)
    .slice(0, 3);
  const cleanUserTags = (post.user_tags ?? [])
    .map((t) => ({
      username: t.username.trim().replace(/^@/, ""),
      x: Math.min(1, Math.max(0, Number(t.x) || 0.5)),
      y: Math.min(1, Math.max(0, Number(t.y) || 0.5)),
    }))
    .filter((t) => Boolean(t.username))
    .slice(0, 20);
  const cleanAltText = post.alt_text?.trim() || undefined;

  let rootContainerId: string;

  if (post.post_type === "carousel") {
    if (mediaItems.length < 2 || mediaItems.length > 10) {
      return { ok: false, error: "Carousel posts require 2 to 10 media items." };
    }
    const childIds: string[] = [];
    for (const item of mediaItems) {
      const childRes = await graphPost(`${igUserId}/media`, accessToken, {
        is_carousel_item: true,
        ...(item.media_type === "video"
          ? { media_type: "VIDEO", video_url: item.url }
          : { image_url: item.url, alt_text: cleanAltText }),
      });
      if (!childRes.ok) return { ok: false, error: childRes.error };

      const ready = await waitForContainer(childRes.id, accessToken);
      if (!ready.ok) {
        return { ok: false, error: ready.error, containerId: childRes.id };
      }
      childIds.push(childRes.id);
    }

    const parentRes = await graphPost(`${igUserId}/media`, accessToken, {
      media_type: "CAROUSEL",
      children: childIds.join(","),
      caption: post.caption?.trim() || undefined,
      collaborators: cleanCollaborators,
    });
    if (!parentRes.ok) return { ok: false, error: parentRes.error };
    rootContainerId = parentRes.id;
  } else {
    const item = mediaItems[0];
    let payload: Record<string, unknown>;

    if (post.post_type === "story") {
      payload = {
        media_type: "STORIES",
        ...(item.media_type === "video"
          ? { video_url: item.url }
          : { image_url: item.url }),
      };
    } else if (post.post_type === "video" || post.post_type === "reel") {
      payload = {
        media_type: "REELS",
        video_url: item.url,
        caption: post.caption?.trim() || undefined,
        share_to_feed: post.share_to_feed ?? true,
        cover_url: post.cover_url?.trim() || undefined,
        collaborators: cleanCollaborators,
        user_tags: cleanUserTags,
      };
    } else {
      payload = {
        image_url: item.url,
        caption: post.caption?.trim() || undefined,
        alt_text: cleanAltText,
        collaborators: cleanCollaborators,
        user_tags: cleanUserTags,
      };
    }

    const res = await graphPost(`${igUserId}/media`, accessToken, payload);
    if (!res.ok) return { ok: false, error: res.error };
    rootContainerId = res.id;
  }

  const ready = await waitForContainer(rootContainerId, accessToken);
  if (!ready.ok) {
    return { ok: false, error: ready.error, containerId: rootContainerId };
  }

  const pubRes = await graphPost(`${igUserId}/media_publish`, accessToken, {
    creation_id: rootContainerId,
  });
  if (!pubRes.ok) {
    return { ok: false, error: pubRes.error, containerId: rootContainerId };
  }

  return { ok: true, containerId: rootContainerId, mediaId: pubRes.id };
}

Deno.serve(async (req) => {
  const expectedSecret =
    Deno.env.get("PUBLISH_POSTS_CRON_SECRET") ||
    Deno.env.get("TOKEN_REFRESH_CRON_SECRET");
  const providedSecret = req.headers.get("x-cron-secret");

  if (!expectedSecret || providedSecret !== expectedSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const nowIso = new Date().toISOString();
  const { data: duePosts, error } = await supabase
    .from("scheduled_posts")
    .select(`
      id,
      post_type,
      caption,
      media_items,
      cover_url,
      share_to_feed,
      alt_text,
      collaborators,
      user_tags,
      instagram_accounts!inner(
        instagram_user_id,
        access_token,
        is_active,
        token_status
      )
    `)
    .eq("status", "scheduled")
    .lte("scheduled_at", nowIso)
    .order("scheduled_at", { ascending: true })
    .limit(5);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rows = (duePosts ?? []) as unknown as DuePostRow[];
  let published = 0;
  let failed = 0;

  for (const post of rows) {
    const { data: claimed } = await supabase
      .from("scheduled_posts")
      .update({ status: "publishing", updated_at: new Date().toISOString() })
      .eq("id", post.id)
      .eq("status", "scheduled")
      .select("id")
      .maybeSingle();

    if (!claimed) continue;

    if (
      !post.instagram_accounts.is_active ||
      post.instagram_accounts.token_status !== "active"
    ) {
      await supabase
        .from("scheduled_posts")
        .update({
          status: "failed",
          error_message: "Instagram account is paused or needs reconnection.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      failed += 1;
      continue;
    }

    const res = await publishPost(post);
    if (!res.ok) {
      await supabase
        .from("scheduled_posts")
        .update({
          status: "failed",
          ig_container_id: res.containerId ?? null,
          error_message: res.error,
          updated_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      failed += 1;
      continue;
    }

    await supabase
      .from("scheduled_posts")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
        ig_container_id: res.containerId,
        ig_media_id: res.mediaId,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", post.id);
    published += 1;
  }

  return new Response(
    JSON.stringify({ processed: rows.length, published, failed }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
