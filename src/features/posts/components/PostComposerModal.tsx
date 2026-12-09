"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import {
  acceptForPostMedia,
  POST_MEDIA_BUCKET,
  preparePostMediaUpload,
} from "@/lib/storage/uploadRules";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  ImageIcon,
  LayersIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  SendIcon,
  TrashIcon,
  VideoCameraIcon,
} from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import { DateTimePicker } from "@/components/ui/DateTimePicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { useToast } from "@/components/ui/Toast";
import { PlanLimitNotice } from "@/components/billing/PlanLimitNotice";
import {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import { createOrPublishPost, type PostActionState } from "@/features/posts/actions";
import {
  ImageCropModal,
  type AspectPreset,
  type ImageCropResult,
} from "@/features/posts/components/ImageCropModal";
import type { PostMediaItem, PostType, PostUserTag } from "@/types";

export interface PostAccountOption {
  id: string;
  handle: string;
}

type ComposerMediaItem = PostMediaItem & {
  pendingFile?: File;
};

export interface EditablePost {
  id: string;
  instagram_account_id: string;
  post_type: PostType;
  caption: string | null;
  media_items: PostMediaItem[];
  cover_url: string | null;
  share_to_feed: boolean;
  alt_text: string | null;
  collaborators: string[];
  user_tags: PostUserTag[];
  status: string;
  scheduled_at: string | null;
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const fieldClass =
  "w-full rounded-xl border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] transition-all focus:border-[var(--violet)] focus:outline-none focus:ring-2 focus:ring-[color-mix(in_srgb,var(--violet)_18%,transparent)] dark:bg-zinc-900/60";

const textareaClass = `${fieldClass} resize-y min-h-[104px] leading-relaxed`;

const labelClass =
  "text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]";

const POST_TYPE_OPTIONS: Array<{
  id: PostType;
  label: string;
  hint: string;
  icon: typeof ImageIcon;
}> = [
  { id: "image", label: "Image", hint: "Single photo post", icon: ImageIcon },
  { id: "reel", label: "Reel", hint: "Short vertical video", icon: PlayIcon },
  { id: "video", label: "Video", hint: "Feed video post", icon: VideoCameraIcon },
  { id: "story", label: "Story", hint: "24h story · no caption", icon: ClockIcon },
  { id: "carousel", label: "Carousel", hint: "2–10 photos or videos", icon: LayersIcon },
];

export function PostComposerModal({
  open,
  onClose,
  accounts,
  initialPost = null,
}: {
  open: boolean;
  onClose: () => void;
  accounts: PostAccountOption[];
  initialPost?: EditablePost | null;
}) {
  const toast = useToast();
  const [state, formAction, isPending] = useActionState<PostActionState, FormData>(
    createOrPublishPost,
    undefined
  );

  const [accountId, setAccountId] = useState(
    initialPost?.instagram_account_id ?? accounts[0]?.id ?? ""
  );
  const [postType, setPostType] = useState<PostType>(
    initialPost?.post_type ?? "image"
  );
  const [caption, setCaption] = useState(initialPost?.caption ?? "");
  const [mediaItems, setMediaItems] = useState<ComposerMediaItem[]>(
    initialPost?.media_items ?? []
  );
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [coverUrl, setCoverUrl] = useState(initialPost?.cover_url ?? "");
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [shareToFeed, setShareToFeed] = useState(
    initialPost?.share_to_feed ?? true
  );
  const hasInitialAdvanced = Boolean(
    initialPost?.alt_text ||
      (initialPost?.collaborators?.length ?? 0) > 0 ||
      (initialPost?.user_tags?.length ?? 0) > 0
  );
  const [showAdvanced, setShowAdvanced] = useState(hasInitialAdvanced);
  const [altText, setAltText] = useState(initialPost?.alt_text ?? "");
  const [collaborators, setCollaborators] = useState(
    (initialPost?.collaborators ?? []).map((u) => `@${u}`).join(", ")
  );
  const [userTags, setUserTags] = useState<PostUserTag[]>(
    initialPost?.user_tags ?? []
  );
  const [tagUsernameInput, setTagUsernameInput] = useState("");
  const [publishMode, setPublishMode] = useState<"now" | "schedule" | "draft">(
    initialPost?.status === "scheduled"
      ? "schedule"
      : initialPost?.status === "draft"
        ? "draft"
        : "now"
  );
  const [scheduledAt, setScheduledAt] = useState(
    toLocalDateTimeInput(initialPost?.scheduled_at ?? null)
  );
  const [uploading, setUploading] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [showCoverUrlInput, setShowCoverUrlInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewSlide, setPreviewSlide] = useState(0);
  const [lastAspectPreset, setLastAspectPreset] = useState<AspectPreset>(
    initialPost?.post_type === "story" ? "story" : "square"
  );
  const [mediaAspectRatios, setMediaAspectRatios] = useState<Record<string, number>>({});
  const [cropSession, setCropSession] = useState<
    | {
        mode: "queue";
        files: File[];
        index: number;
        objectUrl: string;
      }
    | {
        mode: "edit";
        mediaIndex: number;
        objectUrl: string;
        fileName: string;
        mimeType: string;
        ownsObjectUrl: boolean;
      }
    | null
  >(null);
  const originalSourcesRef = useRef<
    Map<string, { blobUrl: string; fileName: string; mimeType: string }>
  >(new Map());
  const sessionUploadedPathsRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const handledStateRef = useRef<PostActionState>(undefined);

  function removeStoragePaths(paths: string[]) {
    const owned = paths.filter((p) => sessionUploadedPathsRef.current.has(p));
    if (owned.length === 0) return;
    for (const p of owned) sessionUploadedPathsRef.current.delete(p);
    const supabase = createClient();
    void supabase.storage.from(POST_MEDIA_BUCKET).remove(owned).catch(() => {});
  }

  function handleRequestClose() {
    if (isPending || uploading) return;
    const leftoverPaths = Array.from(sessionUploadedPathsRef.current);
    if (leftoverPaths.length > 0) {
      removeStoragePaths(leftoverPaths);
    }
    onClose();
  }

  useEffect(() => {
    if (!state || state === handledStateRef.current) return;
    handledStateRef.current = state;
    if ("ok" in state && state.ok) {
      // Keep uploaded files since the post was saved/published
      sessionUploadedPathsRef.current.clear();
      const msg =
        state.status === "published"
          ? "Post published to Instagram."
          : state.status === "scheduled"
            ? "Post scheduled."
            : "Post saved as draft.";
      toast.success(msg);
      onClose();
    }
  }, [state, toast, onClose]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isPending && !uploading && !cropSession) {
        const leftoverPaths = Array.from(sessionUploadedPathsRef.current);
        if (leftoverPaths.length > 0) {
          sessionUploadedPathsRef.current.clear();
          const supabase = createClient();
          void supabase.storage.from(POST_MEDIA_BUCKET).remove(leftoverPaths).catch(() => {});
        }
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isPending, uploading, cropSession, onClose]);

  useEffect(() => {
    const sources = originalSourcesRef.current;
    return () => {
      for (const entry of sources.values()) {
        URL.revokeObjectURL(entry.blobUrl);
      }
      sources.clear();
    };
  }, []);

  if (!open) return null;

  const acceptKind: "image" | "video" | "any" =
    postType === "image"
      ? "image"
      : postType === "video" || postType === "reel"
        ? "video"
        : "any";

  const maxItems = postType === "carousel" ? 10 : 1;
  const canAddMore = mediaItems.length < maxItems;

  const advancedCount =
    (altText.trim() ? 1 : 0) +
    (collaborators.trim() ? 1 : 0) +
    (userTags.length > 0 ? 1 : 0);

  function handleTypeChange(nextType: PostType) {
    setPostType(nextType);
    setUploadError(null);
    if (nextType === "story") {
      setLastAspectPreset("story");
    } else if (lastAspectPreset === "story") {
      setLastAspectPreset("square");
    }
    if (nextType === "image") {
      setMediaItems((prev) => prev.filter((m) => m.media_type === "image").slice(0, 1));
    } else if (nextType === "video" || nextType === "reel") {
      setMediaItems((prev) => prev.filter((m) => m.media_type === "video").slice(0, 1));
    } else if (nextType === "story") {
      setMediaItems((prev) => prev.slice(0, 1));
    }
  }

  async function uploadSingleMediaFile(
    file: File,
    kind: "image" | "video" | "any",
    prefix = ""
  ): Promise<PostMediaItem | null> {
    const prep = preparePostMediaUpload(kind, file);
    if (!prep.ok) {
      setUploadError(prep.error);
      return null;
    }

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setUploadError("You must be signed in to upload media.");
      return null;
    }

    const objectPath = `${user.id}/${prefix}${Date.now()}-${crypto.randomUUID()}.${prep.ext}`;
    const { error } = await supabase.storage
      .from(POST_MEDIA_BUCKET)
      .upload(objectPath, file, { contentType: prep.contentType, upsert: false });

    if (error) {
      setUploadError(error.message);
      return null;
    }

    sessionUploadedPathsRef.current.add(objectPath);

    const { data: pub } = supabase.storage
      .from(POST_MEDIA_BUCKET)
      .getPublicUrl(objectPath);

    return {
      url: pub.publicUrl,
      media_type: prep.mediaType,
      storage_path: objectPath,
    };
  }

  function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadError(null);

    const slotsLeft = maxItems - mediaItems.length;
    const selected = Array.from(files).slice(0, Math.max(0, slotsLeft));
    const imageQueue: File[] = [];
    const stagedVideos: ComposerMediaItem[] = [];

    for (const file of selected) {
      const prep = preparePostMediaUpload(acceptKind, file);
      if (!prep.ok) {
        setUploadError(prep.error);
        continue;
      }
      if (prep.mediaType === "image") {
        imageQueue.push(file);
      } else {
        stagedVideos.push({
          url: URL.createObjectURL(file),
          media_type: "video",
          pendingFile: file,
        });
      }
    }

    if (stagedVideos.length > 0) {
      setMediaItems((prev) => [...prev, ...stagedVideos].slice(0, maxItems));
    }

    if (imageQueue.length > 0) {
      const firstUrl = URL.createObjectURL(imageQueue[0]);
      setCropSession({
        mode: "queue",
        files: imageQueue,
        index: 0,
        objectUrl: firstUrl,
      });
    }

    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function advanceCropQueue(session: Extract<NonNullable<typeof cropSession>, { mode: "queue" }>) {
    const nextIndex = session.index + 1;
    if (nextIndex < session.files.length) {
      const nextUrl = URL.createObjectURL(session.files[nextIndex]);
      setCropSession({
        mode: "queue",
        files: session.files,
        index: nextIndex,
        objectUrl: nextUrl,
      });
    } else {
      setCropSession(null);
    }
  }

  function handleCropConfirm(result: ImageCropResult) {
    if (!cropSession) return;
    setLastAspectPreset(result.aspectPreset);
    setUploadError(null);

    const previewUrl = URL.createObjectURL(result.file);
    const stagedItem: ComposerMediaItem = {
      url: previewUrl,
      media_type: "image",
      pendingFile: result.file,
    };

    setMediaAspectRatios((prev) => ({
      ...prev,
      [previewUrl]: result.aspectRatio,
    }));

    if (cropSession.mode === "queue") {
      const origFile = cropSession.files[cropSession.index];
      // Keep original objectUrl in memory so user can re-frame later without quality loss
      originalSourcesRef.current.set(previewUrl, {
        blobUrl: cropSession.objectUrl,
        fileName: origFile.name,
        mimeType: origFile.type,
      });
      setMediaItems((prev) => [...prev, stagedItem].slice(0, maxItems));
      advanceCropQueue(cropSession);
    } else {
      const prevItem = mediaItems[cropSession.mediaIndex];
      if (prevItem) {
        if (prevItem.storage_path) {
          removeStoragePaths([prevItem.storage_path]);
        }
        const existingOrig = originalSourcesRef.current.get(prevItem.url);
        if (existingOrig) {
          originalSourcesRef.current.delete(prevItem.url);
          originalSourcesRef.current.set(previewUrl, existingOrig);
        }
        if (prevItem.url.startsWith("blob:") && prevItem.url !== existingOrig?.blobUrl) {
          URL.revokeObjectURL(prevItem.url);
        }
      }
      setMediaItems((prev) =>
        prev.map((m, i) => (i === cropSession.mediaIndex ? stagedItem : m))
      );
      setCropSession(null);
    }
  }

  function handleCropSkipOriginal() {
    if (!cropSession || cropSession.mode !== "queue") return;
    const origFile = cropSession.files[cropSession.index];
    setUploadError(null);

    const previewUrl = cropSession.objectUrl;
    originalSourcesRef.current.set(previewUrl, {
      blobUrl: previewUrl,
      fileName: origFile.name,
      mimeType: origFile.type,
    });
    setMediaItems((prev) =>
      [
        ...prev,
        {
          url: previewUrl,
          media_type: "image" as const,
          pendingFile: origFile,
        },
      ].slice(0, maxItems)
    );
    advanceCropQueue(cropSession);
  }

  function handleCropCancel() {
    if (!cropSession) return;
    if (cropSession.mode === "queue") {
      URL.revokeObjectURL(cropSession.objectUrl);
    } else if (cropSession.ownsObjectUrl) {
      URL.revokeObjectURL(cropSession.objectUrl);
    }
    setCropSession(null);
  }

  function handleEditMediaCrop(index: number) {
    const item = mediaItems[index];
    if (!item || item.media_type !== "image") return;
    const orig = originalSourcesRef.current.get(item.url);
    setCropSession({
      mode: "edit",
      mediaIndex: index,
      objectUrl: orig?.blobUrl ?? item.url,
      fileName: orig?.fileName ?? "instagram-post.jpg",
      mimeType: orig?.mimeType ?? "image/jpeg",
      ownsObjectUrl: false,
    });
  }

  function handleCoverSelect(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setUploadError(null);
    const prep = preparePostMediaUpload("image", file);
    if (!prep.ok) {
      setUploadError(prep.error);
      return;
    }
    if (coverUrl.startsWith("blob:")) {
      URL.revokeObjectURL(coverUrl);
    }
    setPendingCoverFile(file);
    setCoverUrl(URL.createObjectURL(file));
    setShowCoverUrlInput(false);
    if (coverInputRef.current) coverInputRef.current.value = "";
  }

  function handleAddUrl() {
    const trimmed = urlInput.trim();
    if (!/^https:\/\/\S+$/.test(trimmed)) {
      setUploadError("Enter a valid public https:// media URL.");
      return;
    }
    const looksLikeVideo =
      /\.(mp4|mov|m4v)(\?|$)/i.test(trimmed) ||
      postType === "video" ||
      postType === "reel";

    if (postType === "image" && looksLikeVideo) {
      setUploadError("Image posts require an image URL.");
      return;
    }
    if ((postType === "video" || postType === "reel") && !looksLikeVideo) {
      setUploadError("Video and reel posts require a video URL (.mp4 or .mov).");
      return;
    }

    setUploadError(null);
    setMediaItems((prev) =>
      [
        ...prev,
        {
          url: trimmed,
          media_type: looksLikeVideo ? ("video" as const) : ("image" as const),
        },
      ].slice(0, maxItems)
    );
    setUrlInput("");
    setShowUrlInput(false);
  }

  function removeMediaItem(index: number) {
    const target = mediaItems[index];
    if (target) {
      if (target.storage_path) {
        removeStoragePaths([target.storage_path]);
      }
      const orig = originalSourcesRef.current.get(target.url);
      if (orig) {
        URL.revokeObjectURL(orig.blobUrl);
        originalSourcesRef.current.delete(target.url);
      }
      if (target.url.startsWith("blob:") && target.url !== orig?.blobUrl) {
        URL.revokeObjectURL(target.url);
      }
    }
    setMediaItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      setPreviewSlide((s) => Math.min(s, Math.max(0, next.length - 1)));
      return next;
    });
  }

  async function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    const hasPendingMedia = mediaItems.some((m) => Boolean(m.pendingFile));
    const hasPendingCover = postType === "reel" && Boolean(pendingCoverFile);
    if (!hasPendingMedia && !hasPendingCover) return;

    e.preventDefault();
    const formEl = e.currentTarget;
    setUploadError(null);
    setUploading(true);
    if (hasPendingCover) setUploadingCover(true);

    try {
      const resolvedItems: ComposerMediaItem[] = [];
      for (const item of mediaItems) {
        if (!item.pendingFile) {
          resolvedItems.push(item);
          continue;
        }
        const uploaded = await uploadSingleMediaFile(
          item.pendingFile,
          item.media_type === "video" ? "video" : "image"
        );
        if (!uploaded) return;

        const prevRatio = mediaAspectRatios[item.url];
        if (prevRatio) {
          setMediaAspectRatios((prev) => ({ ...prev, [uploaded.url]: prevRatio }));
        }
        const orig = originalSourcesRef.current.get(item.url);
        if (orig) {
          originalSourcesRef.current.delete(item.url);
          originalSourcesRef.current.set(uploaded.url, orig);
        }
        if (item.url.startsWith("blob:") && item.url !== orig?.blobUrl) {
          URL.revokeObjectURL(item.url);
        }
        resolvedItems.push(uploaded);
      }

      let resolvedCoverUrl = coverUrl;
      if (hasPendingCover && pendingCoverFile) {
        const uploadedCover = await uploadSingleMediaFile(
          pendingCoverFile,
          "image",
          "cover-"
        );
        if (!uploadedCover) return;
        if (coverUrl.startsWith("blob:")) {
          URL.revokeObjectURL(coverUrl);
        }
        resolvedCoverUrl = uploadedCover.url;
        setCoverUrl(resolvedCoverUrl);
        setPendingCoverFile(null);
      }

      setMediaItems(resolvedItems);

      const fd = new FormData(formEl);
      fd.set(
        "media_items",
        JSON.stringify(
          resolvedItems.map((m) => ({
            url: m.url,
            media_type: m.media_type,
            ...(m.storage_path ? { storage_path: m.storage_path } : {}),
          }))
        )
      );
      if (postType === "reel") {
        fd.set("cover_url", resolvedCoverUrl);
      }
      startTransition(() => {
        formAction(fd);
      });
    } finally {
      setUploading(false);
      setUploadingCover(false);
    }
  }

  function moveMediaItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= mediaItems.length) return;
    setMediaItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setPreviewSlide(target);
  }

  function handleAddUserTag() {
    const clean = tagUsernameInput.trim().replace(/^@/, "");
    if (!clean) return;
    if (userTags.some((t) => t.username.toLowerCase() === clean.toLowerCase())) {
      setTagUsernameInput("");
      return;
    }
    setUserTags((prev) => [...prev, { username: clean, x: 0.5, y: 0.5 }].slice(0, 20));
    setTagUsernameInput("");
  }

  function removeUserTag(username: string) {
    setUserTags((prev) => prev.filter((t) => t.username !== username));
  }

  const activeFormatMeta = POST_TYPE_OPTIONS.find((o) => o.id === postType);
  const selectedAccount = accounts.find((a) => a.id === accountId);
  const previewHandle = selectedAccount?.handle ?? "instagram";
  const parsedCollaborators = collaborators
    .split(/[\s,]+/)
    .map((u) => u.trim().replace(/^@/, ""))
    .filter(Boolean)
    .slice(0, 3);
  const safeSlideIndex = Math.min(previewSlide, Math.max(0, mediaItems.length - 1));
  const currentPreviewMedia = mediaItems[safeSlideIndex] ?? null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create Instagram post"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={handleRequestClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-sm"
      />

      <div
        className="animate-fade-in-up relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px] border shadow-2xl"
        style={{ backgroundColor: "var(--background)", borderColor: "var(--line)" }}
      >
        {/* Fixed Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-4 border-b px-6 py-4"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
            >
              <ImageIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-tight" style={{ color: "var(--ink)" }}>
                {initialPost ? "Edit Instagram post" : "Create Instagram post"}
              </h2>
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Publish or schedule posts, reels, videos, stories, and carousels.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close"
            onClick={handleRequestClose}
            disabled={isPending || uploading}
            className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors hover:bg-black/5"
            style={{ color: "var(--muted)" }}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body: Form + Live Preview */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[1fr_320px]">
          <form
            id="post-composer-form"
            action={formAction}
            onSubmit={handleFormSubmit}
            className="space-y-5 px-6 py-5"
          >
          {initialPost && (
            <input type="hidden" name="post_id" value={initialPost.id} />
          )}
          <input type="hidden" name="post_type" value={postType} />
          <input
            type="hidden"
            name="media_items"
            value={JSON.stringify(
              mediaItems.map((m) => ({
                url: m.url,
                media_type: m.media_type,
                ...(m.storage_path ? { storage_path: m.storage_path } : {}),
              }))
            )}
          />
          <input type="hidden" name="publish_mode" value={publishMode} />
          <input type="hidden" name="share_to_feed" value={String(shareToFeed)} />
          <input type="hidden" name="user_tags" value={JSON.stringify(userTags)} />
          <input
            type="hidden"
            name="scheduled_at"
            value={
              publishMode === "schedule" && scheduledAt
                ? new Date(scheduledAt).toISOString()
                : ""
            }
          />

          {/* Account & Format */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="instagram-account-select" className={labelClass}>
                Instagram account
              </label>
              <Select
                name="instagram_account_id"
                value={accountId}
                onValueChange={setAccountId}
                required
              >
                <SelectTrigger id="instagram-account-select">
                  <SelectValue placeholder="Select an Instagram account" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      @{acc.handle}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className={labelClass}>Content format</span>
                {activeFormatMeta && (
                  <span className="text-xs font-medium text-[var(--muted)]">
                    {activeFormatMeta.hint}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {POST_TYPE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = postType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleTypeChange(opt.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-3 text-center transition-all ${
                        active
                          ? "border-[var(--violet)] bg-[var(--tint2)] text-[var(--violet)] shadow-xs"
                          : "border-[var(--line)] bg-white/60 text-[var(--muted)] hover:border-[var(--violet)]/40 hover:text-[var(--ink)] dark:bg-zinc-900/40"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="text-xs font-bold">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Media Uploader */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className={labelClass}>
                Media ({mediaItems.length}/{maxItems})
              </span>
              {canAddMore && (
                <button
                  type="button"
                  onClick={() => setShowUrlInput((v) => !v)}
                  className="text-xs font-semibold text-[var(--violet)] hover:underline"
                >
                  {showUrlInput ? "Hide URL input" : "Or paste media URL"}
                </button>
              )}
            </div>

            {mediaItems.length > 0 && (
              <div
                className={`grid gap-3 ${
                  postType === "carousel"
                    ? "grid-cols-2 sm:grid-cols-3"
                    : "grid-cols-1 sm:grid-cols-2"
                }`}
              >
                {mediaItems.map((item, idx) => (
                  <div
                    key={`${item.url}-${idx}`}
                    className="group relative aspect-square overflow-hidden rounded-2xl border bg-black/5"
                    style={{ borderColor: "var(--line)" }}
                  >
                    {item.media_type === "video" ? (
                      <video
                        src={item.url}
                        className="h-full w-full object-cover"
                        muted
                        playsInline
                        controls
                      />
                    ) : (
                      <img
                        src={item.url}
                        alt={`Media ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="pointer-events-none absolute top-2 left-2 z-10 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white uppercase backdrop-blur-xs">
                      {postType === "carousel" ? `#${idx + 1} · ` : ""}
                      {item.media_type}
                    </span>
                    <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
                      {item.media_type === "image" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditMediaCrop(idx);
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-black/70 px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[var(--violet)]"
                          aria-label="Frame and adjust image"
                          title="Frame & adjust"
                        >
                          <PencilIcon className="h-3 w-3" />
                          <span>Adjust</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeMediaItem(idx);
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-red-600"
                        aria-label="Remove media"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {postType === "carousel" && mediaItems.length > 1 && (
                      <div className="absolute inset-x-2 bottom-2 z-10 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveMediaItem(idx, -1);
                          }}
                          disabled={idx === 0}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white transition-colors hover:bg-black disabled:opacity-35"
                          aria-label="Move slide left"
                        >
                          <ArrowLeftIcon className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveMediaItem(idx, 1);
                          }}
                          disabled={idx === mediaItems.length - 1}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white transition-colors hover:bg-black disabled:opacity-35"
                          aria-label="Move slide right"
                        >
                          <ArrowRightIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canAddMore && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFileSelect(e.dataTransfer.files);
                }}
                className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  isDragging
                    ? "border-[var(--violet)] bg-[var(--tint2)]"
                    : "border-[var(--line)] bg-white/50 hover:border-[var(--violet)]/50 dark:bg-zinc-900/30"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={acceptForPostMedia(acceptKind)}
                  multiple={postType === "carousel"}
                  onChange={(e) => handleFileSelect(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className={secondaryButtonClass}
                >
                  {uploading ? (
                    <Spinner className="h-4 w-4" />
                  ) : (
                    <PlusIcon className="h-4 w-4" />
                  )}
                  {uploading
                    ? "Uploading..."
                    : postType === "carousel"
                      ? "Choose files"
                      : "Upload file"}
                </button>
                <p className="text-xs text-[var(--muted)]">
                  Drag and drop here ·{" "}
                  {acceptKind === "image"
                    ? "PNG, JPG or WebP (max 8MB)"
                    : acceptKind === "video"
                      ? "MP4 or MOV (max 50MB)"
                      : "PNG, JPG, WebP, MP4 or MOV"}
                </p>
              </div>
            )}

            {canAddMore && showUrlInput && (
              <div className="flex gap-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/media.jpg"
                  className={fieldClass}
                />
                <button
                  type="button"
                  onClick={handleAddUrl}
                  className={secondaryButtonClass}
                >
                  Add
                </button>
              </div>
            )}

            {uploadError && (
              <p className="text-xs font-semibold text-[var(--danger-strong)]">
                {uploadError}
              </p>
            )}
          </div>

          {/* Caption */}
          {postType !== "story" && (
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className={labelClass}>Caption</span>
                <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
                  {caption.length} / 2200
                </span>
              </div>
              <textarea
                name="caption"
                maxLength={2200}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write your caption, hashtags, or call to action..."
                className={textareaClass}
              />
            </label>
          )}

          {/* Reel-specific options */}
          {postType === "reel" && (
            <div
              className="flex flex-col gap-3 rounded-2xl border bg-white/60 p-4 dark:bg-zinc-900/40"
              style={{ borderColor: "var(--line)" }}
            >
              <input type="hidden" name="cover_url" value={coverUrl} />
              <label className="flex items-center gap-2.5 text-sm font-semibold text-[var(--ink)]">
                <input
                  type="checkbox"
                  checked={shareToFeed}
                  onChange={(e) => setShareToFeed(e.target.checked)}
                  className="h-4 w-4 accent-[var(--violet)]"
                />
                Also share reel to main profile grid
              </label>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted)]">
                    Cover image (optional)
                  </span>
                  {!coverUrl && (
                    <button
                      type="button"
                      onClick={() => setShowCoverUrlInput((v) => !v)}
                      className="text-xs font-semibold text-[var(--violet)] hover:underline"
                    >
                      {showCoverUrlInput ? "Hide URL input" : "Or paste URL"}
                    </button>
                  )}
                </div>

                {coverUrl ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border bg-white p-2 dark:bg-zinc-900" style={{ borderColor: "var(--line)" }}>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={coverUrl}
                        alt="Reel cover"
                        className="h-12 w-9 shrink-0 rounded-lg object-cover"
                      />
                      <span className="truncate text-xs font-medium text-[var(--ink)]">
                        Custom cover selected
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCoverUrl("")}
                      className="shrink-0 px-2 text-xs font-bold text-[var(--muted)] hover:text-[var(--danger-strong)]"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept={acceptForPostMedia("image")}
                      onChange={(e) => handleCoverSelect(e.target.files)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={uploadingCover}
                      className={secondaryButtonClass}
                    >
                      {uploadingCover ? (
                        <Spinner className="h-4 w-4" />
                      ) : (
                        <ImageIcon className="h-4 w-4" />
                      )}
                      {uploadingCover ? "Uploading cover..." : "Upload cover image"}
                    </button>

                    {showCoverUrlInput && (
                      <input
                        type="url"
                        value={coverUrl}
                        onChange={(e) => setCoverUrl(e.target.value)}
                        placeholder="https://example.com/cover.jpg"
                        className={fieldClass}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* More options (Alt text, Collaborators, Tags) */}
          {postType !== "story" && (
            <div
              className="overflow-hidden rounded-2xl border bg-white/60 dark:bg-zinc-900/40"
              style={{ borderColor: "var(--line)" }}
            >
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-black/[0.02]"
              >
                <div className="flex items-center gap-2">
                  <span className={labelClass}>
                    More options · Alt text, Collaborators, Tags
                  </span>
                  {advancedCount > 0 && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: "var(--tint2)",
                        color: "var(--violet)",
                      }}
                    >
                      {advancedCount} set
                    </span>
                  )}
                </div>
                <ChevronDownIcon
                  className={`h-4 w-4 text-[var(--muted)] transition-transform ${
                    showAdvanced ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showAdvanced && (
                <div
                  className="flex flex-col gap-4 border-t p-4"
                  style={{ borderColor: "var(--line)" }}
                >
                  {(postType === "image" || postType === "carousel") && (
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[var(--ink)]">
                        Alt text{" "}
                        <span className="font-normal text-[var(--muted)]">
                          (accessibility description)
                        </span>
                      </span>
                      <input
                        type="text"
                        name="alt_text"
                        maxLength={500}
                        value={altText}
                        onChange={(e) => setAltText(e.target.value)}
                        placeholder="Describe what's in the image..."
                        className={fieldClass}
                      />
                    </label>
                  )}

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[var(--ink)]">
                      Collaborators{" "}
                      <span className="font-normal text-[var(--muted)]">
                        (up to 3 @usernames, comma-separated)
                      </span>
                    </span>
                    <input
                      type="text"
                      name="collaborators"
                      value={collaborators}
                      onChange={(e) => setCollaborators(e.target.value)}
                      placeholder="@creator1, @creator2"
                      className={fieldClass}
                    />
                  </label>

                  {postType !== "carousel" && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[var(--ink)]">
                        Tag people{" "}
                        <span className="font-normal text-[var(--muted)]">
                          (@username)
                        </span>
                      </span>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={tagUsernameInput}
                          onChange={(e) => setTagUsernameInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddUserTag();
                            }
                          }}
                          placeholder="@username"
                          className={fieldClass}
                        />
                        <button
                          type="button"
                          onClick={handleAddUserTag}
                          className={secondaryButtonClass}
                        >
                          Tag
                        </button>
                      </div>
                      {userTags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {userTags.map((tag) => (
                            <span
                              key={tag.username}
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                              style={{
                                backgroundColor: "var(--tint2)",
                                color: "var(--violet)",
                              }}
                            >
                              @{tag.username}
                              <button
                                type="button"
                                onClick={() => removeUserTag(tag.username)}
                                className="hover:opacity-70"
                                aria-label={`Remove @${tag.username}`}
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Delivery */}
          <div className="flex flex-col gap-2.5">
            <span className={labelClass}>Delivery</span>
            <div className="grid grid-cols-3 gap-2 rounded-2xl border p-1.5" style={{ borderColor: "var(--line)" }}>
              {(
                [
                  { id: "now", label: "Publish now" },
                  { id: "schedule", label: "Schedule" },
                  { id: "draft", label: "Save draft" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPublishMode(mode.id)}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                    publishMode === mode.id
                      ? "bg-[var(--tint2)] text-[var(--violet)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {publishMode === "schedule" && (
              <DateTimePicker
                value={scheduledAt}
                onChange={setScheduledAt}
                minDate={new Date()}
                placeholder="Pick publish date & time"
              />
            )}
          </div>

          {state && "error" in state && (
            <PlanLimitNotice error={state.error} code={state.code} />
          )}
          </form>

          {/* Live Instagram Preview */}
          <aside
            className="hidden border-l bg-black/[0.02] p-5 lg:flex lg:flex-col lg:gap-3"
            style={{ borderColor: "var(--line)" }}
          >
            <span className={labelClass}>Live preview</span>
            <div
              className="overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-zinc-900"
              style={{ borderColor: "var(--line)" }}
            >
              {/* IG Card Header */}
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold uppercase"
                    style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
                  >
                    {previewHandle.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[var(--ink)]">
                      {previewHandle}
                      {postType !== "story" && parsedCollaborators.length > 0
                        ? ` & @${parsedCollaborators[0]}`
                        : ""}
                    </p>
                    <p className="text-[10px] text-[var(--muted)] capitalize">
                      {postType}
                    </p>
                  </div>
                </div>
              </div>

              {/* IG Media Frame */}
              <div
                className={`relative w-full overflow-hidden bg-black/5 ${
                  postType === "story" || postType === "reel"
                    ? "aspect-[9/14]"
                    : currentPreviewMedia && mediaAspectRatios[currentPreviewMedia.url]
                      ? ""
                      : "aspect-square"
                }`}
                style={
                  postType !== "story" &&
                  postType !== "reel" &&
                  currentPreviewMedia &&
                  mediaAspectRatios[currentPreviewMedia.url]
                    ? { aspectRatio: String(mediaAspectRatios[currentPreviewMedia.url]) }
                    : undefined
                }
              >
                {currentPreviewMedia ? (
                  currentPreviewMedia.media_type === "video" ? (
                    <video
                      src={currentPreviewMedia.url}
                      className="h-full w-full object-cover"
                      muted
                      playsInline
                      controls
                    />
                  ) : (
                    <img
                      src={currentPreviewMedia.url}
                      alt="Instagram post preview"
                      className="h-full w-full object-cover"
                    />
                  )
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center text-[var(--muted)]">
                    <ImageIcon className="h-6 w-6 opacity-50" />
                    <span className="text-xs">Upload media to preview</span>
                  </div>
                )}

                {postType === "carousel" && mediaItems.length > 1 && (
                  <>
                    <span className="absolute top-2.5 right-2.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">
                      {safeSlideIndex + 1}/{mediaItems.length}
                    </span>
                    <div className="absolute inset-x-2 top-1/2 flex -translate-y-1/2 justify-between pointer-events-none">
                      <button
                        type="button"
                        onClick={() => setPreviewSlide((s) => Math.max(0, s - 1))}
                        disabled={safeSlideIndex === 0}
                        className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white disabled:opacity-30"
                        aria-label="Previous slide"
                      >
                        <ArrowLeftIcon className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewSlide((s) => Math.min(mediaItems.length - 1, s + 1))
                        }
                        disabled={safeSlideIndex >= mediaItems.length - 1}
                        className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full bg-black/65 text-white disabled:opacity-30"
                        aria-label="Next slide"
                      >
                        <ArrowRightIcon className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* IG Caption & Tags */}
              {postType !== "story" && (
                <div className="space-y-1.5 px-3.5 py-3 text-xs">
                  <p className="line-clamp-4 whitespace-pre-wrap text-[var(--ink)]">
                    <span className="mr-1.5 font-bold">{previewHandle}</span>
                    {caption.trim() || (
                      <span className="text-[var(--muted)]">Your caption will appear here...</span>
                    )}
                  </p>
                  {userTags.length > 0 && (
                    <p className="text-[11px] text-[var(--muted)]">
                      Tagged: {userTags.map((t) => `@${t.username}`).join(", ")}
                    </p>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Fixed Sticky Footer */}
        <div
          className="flex shrink-0 items-center justify-end gap-2.5 border-t px-6 py-4"
          style={{ borderColor: "var(--line)" }}
        >
          <button
            type="button"
            onClick={handleRequestClose}
            className={secondaryButtonClass}
            disabled={isPending || uploading}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="post-composer-form"
            disabled={isPending || uploading || mediaItems.length === 0}
            className={primaryButtonClass}
          >
            {isPending || uploading ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <SendIcon className="h-4 w-4" />
            )}
            {uploading
              ? "Uploading media..."
              : isPending
                ? publishMode === "now"
                  ? "Publishing..."
                  : "Saving..."
                : publishMode === "now"
                  ? "Publish now"
                  : publishMode === "schedule"
                    ? "Schedule post"
                    : "Save draft"}
          </button>
        </div>
      </div>
      <ImageCropModal
        open={Boolean(cropSession)}
        imageSrc={cropSession?.objectUrl ?? null}
        fileName={
          cropSession
            ? cropSession.mode === "queue"
              ? cropSession.files[cropSession.index]?.name ?? "instagram-post.jpg"
              : cropSession.fileName
            : "instagram-post.jpg"
        }
        mimeType={
          cropSession
            ? cropSession.mode === "queue"
              ? cropSession.files[cropSession.index]?.type ?? "image/jpeg"
              : cropSession.mimeType
            : "image/jpeg"
        }
        initialPreset={lastAspectPreset}
        queueLabel={
          cropSession?.mode === "queue" && cropSession.files.length > 1
            ? `${cropSession.index + 1} of ${cropSession.files.length}`
            : undefined
        }
        allowOriginalSkip={cropSession?.mode === "queue"}
        onSkipOriginal={handleCropSkipOriginal}
        onConfirm={handleCropConfirm}
        onCancel={handleCropCancel}
      />
    </div>,
    document.body
  );
}
