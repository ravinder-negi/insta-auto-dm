import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publishInstagramPost } from "@/lib/instagram/publish";
import type { PostMediaItem, PostType, PostUserTag } from "@/types";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured" },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: duePosts, error: fetchError } = await admin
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
      instagram_account_id,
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
    .limit(10);

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  type DuePostRow = {
    id: string;
    post_type: PostType;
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
  };

  const rows = (duePosts ?? []) as unknown as DuePostRow[];
  let publishedCount = 0;
  let failedCount = 0;

  for (const post of rows) {
    // Claim row so overlapping cron invocations don't double-publish.
    const { data: claimed } = await admin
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
      await admin
        .from("scheduled_posts")
        .update({
          status: "failed",
          error_message: "Instagram account is paused or needs reconnection.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      failedCount += 1;
      continue;
    }

    const res = await publishInstagramPost({
      instagramUserId: post.instagram_accounts.instagram_user_id,
      accessToken: post.instagram_accounts.access_token,
      postType: post.post_type,
      caption: post.caption,
      mediaItems: post.media_items ?? [],
      coverUrl: post.cover_url,
      shareToFeed: post.share_to_feed ?? true,
      altText: post.alt_text,
      collaborators: post.collaborators ?? [],
      userTags: post.user_tags ?? [],
    });

    if (!res.ok) {
      await admin
        .from("scheduled_posts")
        .update({
          status: "failed",
          ig_container_id: res.containerId ?? null,
          error_message: res.error,
          updated_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      failedCount += 1;
      continue;
    }

    await admin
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
    publishedCount += 1;
  }

  return NextResponse.json({
    processed: rows.length,
    published: publishedCount,
    failed: failedCount,
  });
}
