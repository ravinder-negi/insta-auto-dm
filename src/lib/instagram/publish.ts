import {
  INSTAGRAM_API_VERSION as API_VERSION,
  INSTAGRAM_GRAPH_BASE_URL,
} from "@/lib/instagram/config";
import { classifyMetaError } from "@/lib/instagram/apiErrors";
import type { PostMediaItem, PostType, PostUserTag } from "@/types";

export interface PublishPostInput {
  instagramUserId: string;
  accessToken: string;
  postType: PostType;
  caption?: string | null;
  mediaItems: PostMediaItem[];
  coverUrl?: string | null;
  shareToFeed?: boolean;
  altText?: string | null;
  collaborators?: string[];
  userTags?: PostUserTag[];
}

export interface PublishPostResult {
  ok: true;
  containerId: string;
  mediaId: string;
}

export interface PublishPostError {
  ok: false;
  error: string;
  containerId?: string;
}

const CONTAINER_POLL_INTERVAL_MS = 2500;
const CONTAINER_MAX_ATTEMPTS = 24; // ~60s max wait for video/reel processing

function graphUrl(path: string): string {
  return `${INSTAGRAM_GRAPH_BASE_URL}/${API_VERSION}/${path}`;
}

type GraphPayloadValue =
  | string
  | boolean
  | number
  | unknown[]
  | Record<string, unknown>
  | undefined;

async function graphPost(
  path: string,
  accessToken: string,
  payload: Record<string, GraphPayloadValue>
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const body: Record<string, Exclude<GraphPayloadValue, undefined>> = {};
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
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });

  const data = (await response.json().catch(() => null)) as
    | { id?: string; error?: { code?: number; message?: string } }
    | null;

  if (!response.ok || !data?.id) {
    const classified = classifyMetaError(
      data,
      response.status,
      "Instagram rejected the media publish request."
    );
    if (classified.kind === "MISSING_PERMISSION") {
      return {
        ok: false,
        error:
          "Missing publishing permission (instagram_content_publish). Please reconnect your Instagram account and grant publishing access.",
      };
    }
    return {
      ok: false,
      error: classified.message || classified.userMessage,
    };
  }

  return { ok: true, id: data.id };
}

async function waitForContainer(
  containerId: string,
  accessToken: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  for (let attempt = 0; attempt < CONTAINER_MAX_ATTEMPTS; attempt++) {
    const url = new URL(graphUrl(containerId));
    url.searchParams.set("fields", "status_code,status");

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const data = (await response.json().catch(() => null)) as {
      status_code?: string;
      status?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      return {
        ok: false,
        error: data?.error?.message ?? "Failed to check Instagram media container status.",
      };
    }

    const code = (data?.status_code ?? "").toUpperCase();
    if (code === "FINISHED" || code === "PUBLISHED") {
      return { ok: true };
    }
    if (code === "ERROR" || code === "EXPIRED") {
      return {
        ok: false,
        error: data?.status || `Instagram media processing failed (${code}).`,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, CONTAINER_POLL_INTERVAL_MS));
  }

  return {
    ok: false,
    error: "Instagram is still processing the video. Please try publishing again in a moment.",
  };
}

/**
 * Publishes an image, video, reel, story, or carousel post to an Instagram
 * professional account via Meta Graph API (2-step container + media_publish).
 */
export async function publishInstagramPost(
  input: PublishPostInput
): Promise<PublishPostResult | PublishPostError> {
  const {
    instagramUserId,
    accessToken,
    postType,
    caption,
    mediaItems,
    coverUrl,
    shareToFeed = true,
    altText,
    collaborators = [],
    userTags = [],
  } = input;

  const cleanCollaborators = collaborators
    .map((u) => u.trim().replace(/^@/, ""))
    .filter(Boolean)
    .slice(0, 3);
  const cleanUserTags = userTags
    .map((t) => ({
      username: t.username.trim().replace(/^@/, ""),
      x: Math.min(1, Math.max(0, Number(t.x) || 0.5)),
      y: Math.min(1, Math.max(0, Number(t.y) || 0.5)),
    }))
    .filter((t) => Boolean(t.username))
    .slice(0, 20);
  const cleanAltText = altText?.trim() || undefined;

  if (mediaItems.length === 0) {
    return { ok: false, error: "At least one media item is required." };
  }

  let rootContainerId: string;

  if (postType === "carousel") {
    if (mediaItems.length < 2 || mediaItems.length > 10) {
      return {
        ok: false,
        error: "Carousel posts require between 2 and 10 media items.",
      };
    }

    const childIds: string[] = [];
    for (const item of mediaItems) {
      const childPayload: Record<string, GraphPayloadValue> = {
        is_carousel_item: true,
        ...(item.media_type === "video"
          ? { media_type: "VIDEO", video_url: item.url }
          : { image_url: item.url, alt_text: cleanAltText }),
      };

      const childRes = await graphPost(
        `${instagramUserId}/media`,
        accessToken,
        childPayload
      );
      if (!childRes.ok) {
        return { ok: false, error: childRes.error };
      }

      const ready = await waitForContainer(childRes.id, accessToken);
      if (!ready.ok) {
        return { ok: false, error: ready.error, containerId: childRes.id };
      }
      childIds.push(childRes.id);
    }

    const parentRes = await graphPost(`${instagramUserId}/media`, accessToken, {
      media_type: "CAROUSEL",
      children: childIds.join(","),
      caption: caption?.trim() || undefined,
      collaborators: cleanCollaborators,
    });
    if (!parentRes.ok) {
      return { ok: false, error: parentRes.error };
    }
    rootContainerId = parentRes.id;
  } else {
    const item = mediaItems[0];
    let payload: Record<string, GraphPayloadValue>;

    if (postType === "story") {
      payload = {
        media_type: "STORIES",
        ...(item.media_type === "video"
          ? { video_url: item.url }
          : { image_url: item.url }),
      };
    } else if (postType === "video" || postType === "reel") {
      if (item.media_type !== "video") {
        return { ok: false, error: "Reels and video posts require a video file." };
      }
      payload = {
        media_type: "REELS",
        video_url: item.url,
        caption: caption?.trim() || undefined,
        share_to_feed: shareToFeed,
        cover_url: coverUrl?.trim() || undefined,
        collaborators: cleanCollaborators,
        user_tags: cleanUserTags,
      };
    } else {
      if (item.media_type !== "image") {
        return { ok: false, error: "Image posts require an image file." };
      }
      payload = {
        image_url: item.url,
        caption: caption?.trim() || undefined,
        alt_text: cleanAltText,
        collaborators: cleanCollaborators,
        user_tags: cleanUserTags,
      };
    }

    const containerRes = await graphPost(
      `${instagramUserId}/media`,
      accessToken,
      payload
    );
    if (!containerRes.ok) {
      return { ok: false, error: containerRes.error };
    }
    rootContainerId = containerRes.id;
  }

  const ready = await waitForContainer(rootContainerId, accessToken);
  if (!ready.ok) {
    return { ok: false, error: ready.error, containerId: rootContainerId };
  }

  const publishRes = await graphPost(
    `${instagramUserId}/media_publish`,
    accessToken,
    { creation_id: rootContainerId }
  );

  if (!publishRes.ok) {
    return { ok: false, error: publishRes.error, containerId: rootContainerId };
  }

  return {
    ok: true,
    containerId: rootContainerId,
    mediaId: publishRes.id,
  };
}
