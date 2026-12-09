import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { checkPageFeatureAccess } from "@/lib/billing/pageGate";
import { AutomationHero } from "@/components/ui/AutomationHero";
import { EmptyState } from "@/components/ui/EmptyState";
import { primaryButtonClass } from "@/components/ui/styles";
import { ImageIcon } from "@/components/icons";
import { NewPostButton } from "@/features/posts/components/NewPostButton";
import {
  PostsTable,
  type ScheduledPostRow,
} from "@/features/posts/components/PostsTable";
import type { PostMediaItem, PostStatus, PostType, PostUserTag } from "@/types";

export default async function PostsPage() {
  const { gate } = await checkPageFeatureAccess("allow_posts", {
    featureName: "Instagram Posts",
    description:
      "Publish and schedule Instagram posts, reels, stories, and carousels.",
  });
  if (gate) return gate;

  const supabase = await createClient();

  const [{ data: postsData }, { data: accountsData }] = await Promise.all([
    supabase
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
        status,
        scheduled_at,
        published_at,
        ig_media_id,
        error_message,
        created_at,
        instagram_account_id,
        instagram_accounts(username, instagram_user_id)
      `)
      .order("created_at", { ascending: false }),
    supabase
      .from("instagram_accounts")
      .select("id, username, instagram_user_id")
      .eq("is_active", true)
      .eq("token_status", "active")
      .order("created_at", { ascending: true }),
  ]);

  type RawPost = {
    id: string;
    instagram_account_id: string;
    post_type: PostType;
    caption: string | null;
    media_items: PostMediaItem[] | null;
    cover_url: string | null;
    share_to_feed: boolean;
    alt_text: string | null;
    collaborators: string[] | null;
    user_tags: PostUserTag[] | null;
    status: PostStatus;
    scheduled_at: string | null;
    published_at: string | null;
    ig_media_id: string | null;
    error_message: string | null;
    created_at: string;
    instagram_accounts: {
      username: string | null;
      instagram_user_id: string;
    } | null;
  };

  const posts: ScheduledPostRow[] = ((postsData as unknown as RawPost[]) ?? []).map(
    (p) => ({
      id: p.id,
      instagram_account_id: p.instagram_account_id,
      accountHandle:
        p.instagram_accounts?.username ??
        p.instagram_accounts?.instagram_user_id ??
        "unknown",
      post_type: p.post_type,
      caption: p.caption,
      media_items: p.media_items ?? [],
      cover_url: p.cover_url,
      share_to_feed: p.share_to_feed ?? true,
      alt_text: p.alt_text,
      collaborators: p.collaborators ?? [],
      user_tags: p.user_tags ?? [],
      status: p.status,
      scheduled_at: p.scheduled_at,
      published_at: p.published_at,
      ig_media_id: p.ig_media_id,
      error_message: p.error_message,
      created_at: p.created_at,
    })
  );

  const accounts = (accountsData ?? []).map((a) => ({
    id: a.id,
    handle: a.username ?? a.instagram_user_id,
  }));

  return (
    <div className="flex flex-col gap-8">
      <AutomationHero
        eyebrow="Publishing"
        titlePlain="Schedule and publish "
        titleAccent="Instagram posts."
        description="Create and schedule image posts, reels, videos, stories, and carousels directly to your connected Instagram accounts."
        actions={<NewPostButton accounts={accounts} />}
      />

      {posts.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="h-7 w-7" />}
          title="No posts yet"
          description={
            accounts.length === 0
              ? "Connect an Instagram account first to publish or schedule content."
              : "Create your first image, reel, video, story, or carousel post."
          }
          action={
            accounts.length === 0 ? (
              <Link href="/dashboard/accounts" className={primaryButtonClass}>
                Connect Instagram account
              </Link>
            ) : (
              <NewPostButton accounts={accounts} label="Create first post" />
            )
          }
        />
      ) : (
        <PostsTable posts={posts} accounts={accounts} />
      )}
    </div>
  );
}
