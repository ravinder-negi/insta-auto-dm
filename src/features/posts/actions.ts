"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getOwnAccountTokens } from "@/lib/instagram/tokens";
import { publishInstagramPost } from "@/lib/instagram/publish";
import { POST_MEDIA_BUCKET } from "@/lib/storage/uploadRules";
import { checkPlanLimit } from "@/lib/billing/limits";
import type { PostMediaItem, PostType, PostUserTag } from "@/types";

export type PostActionState =
  | { error: string; code?: "PLAN_LIMIT_REACHED" }
  | { ok: true; status: "published" | "scheduled" | "draft" }
  | undefined;

const VALID_POST_TYPES = new Set<PostType>([
  "image",
  "video",
  "reel",
  "story",
  "carousel",
]);

const CAPTION_MAX_LENGTH = 2200;

function parseCollaborators(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/^@/, ""))
    .filter(Boolean)
    .slice(0, 3);
}

function parseUserTags(raw: string): PostUserTag[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => ({
        username: String((entry as PostUserTag)?.username ?? "")
          .trim()
          .replace(/^@/, ""),
        x: Math.min(1, Math.max(0, Number((entry as PostUserTag)?.x ?? 0.5) || 0.5)),
        y: Math.min(1, Math.max(0, Number((entry as PostUserTag)?.y ?? 0.5) || 0.5)),
      }))
      .filter((t) => Boolean(t.username))
      .slice(0, 20);
  } catch {
    return [];
  }
}

function parseMediaItems(raw: string): PostMediaItem[] | { error: string } {
  if (!raw) return { error: "Upload at least one media file." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Media list could not be read. Please re-upload." };
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: "Upload at least one media file." };
  }

  const items: PostMediaItem[] = [];
  for (const entry of parsed) {
    const url = String((entry as PostMediaItem)?.url ?? "").trim();
    const media_type = (entry as PostMediaItem)?.media_type;
    const storage_path = (entry as PostMediaItem)?.storage_path;
    if (!/^https:\/\/\S+$/.test(url)) {
      return { error: "All media URLs must be valid https:// URLs." };
    }
    if (media_type !== "image" && media_type !== "video") {
      return { error: "Media type must be image or video." };
    }
    items.push({
      url,
      media_type,
      ...(typeof storage_path === "string" && storage_path ? { storage_path } : {}),
    });
  }

  return items;
}

export async function createOrPublishPost(
  _prev: PostActionState,
  formData: FormData
): Promise<PostActionState> {
  const postId = String(formData.get("post_id") ?? "").trim() || null;
  const accountId = String(formData.get("instagram_account_id") ?? "").trim();
  const postTypeRaw = String(formData.get("post_type") ?? "image").trim() as PostType;
  const captionRaw = String(formData.get("caption") ?? "").trim();
  const publishMode = String(formData.get("publish_mode") ?? "now").trim();
  const scheduledAtRaw = String(formData.get("scheduled_at") ?? "").trim();
  const coverUrl = String(formData.get("cover_url") ?? "").trim() || null;
  const shareToFeed = formData.get("share_to_feed") !== "false";
  const altText =
    postTypeRaw === "story"
      ? null
      : String(formData.get("alt_text") ?? "").trim() || null;
  const collaborators =
    postTypeRaw === "story"
      ? []
      : parseCollaborators(String(formData.get("collaborators") ?? ""));
  const userTags =
    postTypeRaw === "story" || postTypeRaw === "carousel"
      ? []
      : parseUserTags(String(formData.get("user_tags") ?? "").trim());

  if (!accountId) return { error: "Select an Instagram account." };
  if (!VALID_POST_TYPES.has(postTypeRaw)) {
    return { error: "Invalid post type selected." };
  }

  const mediaItems = parseMediaItems(String(formData.get("media_items") ?? "").trim());
  if ("error" in mediaItems) return { error: mediaItems.error };

  if (postTypeRaw === "carousel" && (mediaItems.length < 2 || mediaItems.length > 10)) {
    return { error: "Carousel posts require 2 to 10 images or videos." };
  }
  if (postTypeRaw !== "carousel" && mediaItems.length > 1) {
    return { error: "Only carousel posts support multiple media items." };
  }
  if (postTypeRaw === "image" && mediaItems[0].media_type !== "image") {
    return { error: "Image posts require an image file." };
  }
  if (
    (postTypeRaw === "video" || postTypeRaw === "reel") &&
    mediaItems[0].media_type !== "video"
  ) {
    return { error: "Video and reel posts require a video file." };
  }

  const caption = postTypeRaw === "story" ? null : captionRaw || null;
  if (caption && caption.length > CAPTION_MAX_LENGTH) {
    return {
      error: `Caption must be ${CAPTION_MAX_LENGTH} characters or fewer.`,
    };
  }

  let scheduledAt: string | null = null;
  if (publishMode === "schedule") {
    if (!scheduledAtRaw) {
      return { error: "Choose a date and time to schedule this post." };
    }
    const parsedDate = new Date(scheduledAtRaw);
    if (Number.isNaN(parsedDate.getTime())) {
      return { error: "Invalid schedule date/time." };
    }
    if (parsedDate.getTime() <= Date.now() - 60_000) {
      return { error: "Scheduled time must be in the future." };
    }
    scheduledAt = parsedDate.toISOString();
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "posts", {
    featureOnly: Boolean(postId),
  });
  if (!limitCheck.allowed) {
    return { error: limitCheck.error, code: limitCheck.code };
  }

  const initialStatus =
    publishMode === "now"
      ? "publishing"
      : publishMode === "schedule"
        ? "scheduled"
        : "draft";

  let targetPostId: string;

  if (postId) {
    const { data: existing } = await supabase
      .from("scheduled_posts")
      .select("id, status")
      .eq("id", postId)
      .single();

    if (!existing) {
      return { error: "Post not found." };
    }
    if (existing.status === "published") {
      return { error: "Published posts cannot be edited." };
    }

    const { error: updateError } = await supabase
      .from("scheduled_posts")
      .update({
        instagram_account_id: accountId,
        post_type: postTypeRaw,
        caption,
        media_items: mediaItems,
        cover_url: coverUrl,
        share_to_feed: shareToFeed,
        alt_text: altText,
        collaborators,
        user_tags: userTags,
        status: initialStatus,
        scheduled_at: scheduledAt,
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", postId);

    if (updateError) {
      return { error: updateError.message };
    }
    targetPostId = postId;
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("scheduled_posts")
      .insert({
        instagram_account_id: accountId,
        post_type: postTypeRaw,
        caption,
        media_items: mediaItems,
        cover_url: coverUrl,
        share_to_feed: shareToFeed,
        alt_text: altText,
        collaborators,
        user_tags: userTags,
        status: initialStatus,
        scheduled_at: scheduledAt,
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      return { error: insertError?.message ?? "Failed to save post." };
    }
    targetPostId = inserted.id;
  }

  if (publishMode !== "now") {
    revalidatePath("/dashboard/posts");
    return {
      ok: true,
      status: publishMode === "schedule" ? "scheduled" : "draft",
    };
  }

  const tokens = await getOwnAccountTokens([accountId]).catch(() => null);
  const account = tokens?.get(accountId);
  if (!account) {
    await supabase
      .from("scheduled_posts")
      .update({
        status: "failed",
        error_message: "Instagram account token not found or expired.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetPostId);
    revalidatePath("/dashboard/posts");
    return { error: "Instagram account not found or needs reconnection." };
  }

  const result = await publishInstagramPost({
    instagramUserId: account.instagramUserId,
    accessToken: account.accessToken,
    postType: postTypeRaw,
    caption,
    mediaItems,
    coverUrl,
    shareToFeed,
    altText,
    collaborators,
    userTags,
  });

  if (!result.ok) {
    await supabase
      .from("scheduled_posts")
      .update({
        status: "failed",
        ig_container_id: result.containerId ?? null,
        error_message: result.error,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetPostId);
    revalidatePath("/dashboard/posts");
    return { error: result.error };
  }

  await supabase
    .from("scheduled_posts")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
      ig_container_id: result.containerId,
      ig_media_id: result.mediaId,
      error_message: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", targetPostId);

  revalidatePath("/dashboard/posts");
  return { ok: true, status: "published" };
}

export async function publishPostNow(
  postId: string
): Promise<{ ok: true } | { error: string; code?: "PLAN_LIMIT_REACHED" }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const limitCheck = await checkPlanLimit(user.id, "posts", {
    featureOnly: Boolean(postId),
  });
  if (!limitCheck.allowed) {
    return { error: limitCheck.error, code: limitCheck.code };
  }

  const { data: post, error: fetchError } = await supabase
    .from("scheduled_posts")
    .select("*")
    .eq("id", postId)
    .single();

  if (fetchError || !post) {
    return { error: "Post not found." };
  }
  if (post.status === "published") {
    return { error: "This post is already published." };
  }

  await supabase
    .from("scheduled_posts")
    .update({ status: "publishing", error_message: null, updated_at: new Date().toISOString() })
    .eq("id", postId);

  const tokens = await getOwnAccountTokens([post.instagram_account_id]).catch(() => null);
  const account = tokens?.get(post.instagram_account_id);
  if (!account) {
    await supabase
      .from("scheduled_posts")
      .update({
        status: "failed",
        error_message: "Instagram account token not found or expired.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", postId);
    revalidatePath("/dashboard/posts");
    return { error: "Instagram account not found or needs reconnection." };
  }

  const result = await publishInstagramPost({
    instagramUserId: account.instagramUserId,
    accessToken: account.accessToken,
    postType: post.post_type as PostType,
    caption: post.caption,
    mediaItems: (post.media_items ?? []) as PostMediaItem[],
    coverUrl: post.cover_url,
    shareToFeed: post.share_to_feed ?? true,
    altText: post.alt_text,
    collaborators: (post.collaborators ?? []) as string[],
    userTags: (post.user_tags ?? []) as PostUserTag[],
  });

  if (!result.ok) {
    await supabase
      .from("scheduled_posts")
      .update({
        status: "failed",
        ig_container_id: result.containerId ?? null,
        error_message: result.error,
        updated_at: new Date().toISOString(),
      })
      .eq("id", postId);
    revalidatePath("/dashboard/posts");
    return { error: result.error };
  }

  await supabase
    .from("scheduled_posts")
    .update({
      status: "published",
      published_at: new Date().toISOString(),
      ig_container_id: result.containerId,
      ig_media_id: result.mediaId,
      error_message: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", postId);

  revalidatePath("/dashboard/posts");
  return { ok: true };
}

export async function deleteScheduledPost(
  postId: string
): Promise<{ ok: true } | { error: string; code?: "PLAN_LIMIT_REACHED" }> {
  const supabase = await createClient();
  const { data: post } = await supabase
    .from("scheduled_posts")
    .select("media_items")
    .eq("id", postId)
    .single();

  const { error } = await supabase.from("scheduled_posts").delete().eq("id", postId);
  if (error) return { error: error.message };

  const storagePaths = ((post?.media_items ?? []) as PostMediaItem[])
    .map((m) => m.storage_path)
    .filter((p): p is string => typeof p === "string" && p.length > 0);
  if (storagePaths.length > 0) {
    await supabase.storage.from(POST_MEDIA_BUCKET).remove(storagePaths).catch(() => {});
  }

  revalidatePath("/dashboard/posts");
  return { ok: true };
}
