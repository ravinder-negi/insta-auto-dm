"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { acceptFor, prepareUpload } from "@/lib/storage/uploadRules";
import { compressImageForUpload } from "@/lib/storage/compressImage";
import { useToast } from "@/components/ui/Toast";
import { PlanLimitNotice } from "@/components/billing/PlanLimitNotice";
import { CameraIcon, DocumentIcon, TrashIcon, UploadIcon } from "@/components/icons";
import type { LeadMagnetFormState } from "@/features/lead-magnets/actions";


const thinScrollbarClass =
  "[scrollbar-width:thin] [scrollbar-color:rgba(23,22,29,0.12)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-black/10 hover:[&::-webkit-scrollbar-thumb]:bg-black/25";

const fieldWrapClass =
  "flex items-center gap-2 rounded-[10px] border border-[var(--line)] bg-white px-3.5 transition-colors focus-within:border-[var(--primary)] focus-within:ring-3 focus-within:ring-[var(--primary)]/15";
const fieldInputClass = "h-[40px] w-full border-0 bg-transparent text-sm outline-none";

export interface LeadMagnetFormInitialValues {
  title: string;
  description: string | null;
  cover_url?: string | null;
  badge_label?: string | null;
  cta_label?: string | null;
  file_url: string;
  file_name: string | null;
  is_active: boolean;
}

export function LeadMagnetForm({
  action,
  initialValues,
  submitLabel,
  userId,
  onCancel,
  onSuccess,
}: {
  action: (
    prevState: LeadMagnetFormState,
    formData: FormData
  ) => Promise<LeadMagnetFormState>;
  initialValues?: LeadMagnetFormInitialValues;
  submitLabel: string;
  userId: string;
  /** Renders Cancel as a button instead of a link to "/dashboard/lead-magnets"
   *  — used when the form runs inside a modal. */
  onCancel?: () => void;
  /** Called when `action` reports success without redirecting — used inside
   *  a modal, which closes itself instead of navigating away. */
  onSuccess?: () => void;
}) {
  const toast = useToast();
  const [state, formAction, pending] = useActionState<LeadMagnetFormState, FormData>(
    action,
    undefined
  );

  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const [coverUrl, setCoverUrl] = useState(initialValues?.cover_url ?? "");
  const [coverUploading, setCoverUploading] = useState(false);
  const [fileUrl, setFileUrl] = useState(initialValues?.file_url ?? "");
  const [fileName, setFileName] = useState(initialValues?.file_name ?? "");
  const [uploading, setUploading] = useState(false);
  const [isActive, setIsActive] = useState(initialValues?.is_active ?? true);
  const [titleInput, setTitleInput] = useState(initialValues?.title ?? "");
  const [descInput, setDescInput] = useState(initialValues?.description ?? "");
  const [badgeInput, setBadgeInput] = useState(initialValues?.badge_label ?? "");
  const [ctaInput, setCtaInput] = useState(initialValues?.cta_label ?? "");
  const coverInputRef = useRef<HTMLInputElement>(null);
  const coverInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileInputId = useId();

  async function handleCoverChange(event: React.ChangeEvent<HTMLInputElement>) {
    const rawFile = event.target.files?.[0];
    if (!rawFile) return;

    const rawCheck = prepareUpload("product-images", rawFile, "Cover image");
    if (!rawCheck.ok) {
      toast.error(rawCheck.error);
      return;
    }

    setCoverUploading(true);
    try {
      const file = await compressImageForUpload(rawFile, {
        maxDimension: 800,
        quality: 0.85,
      });
      const prepared = prepareUpload("product-images", file, "Cover image");
      if (!prepared.ok) {
        toast.error(prepared.error);
        return;
      }

      const supabase = createClient();
      const path = `${userId}/lead-magnet-cover-${Date.now()}.${prepared.ext}`;
      const { error } = await supabase.storage
        .from("product-images")
        .upload(path, file, { upsert: true, contentType: prepared.contentType });

      if (error) {
        toast.error(error.message);
        return;
      }

      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      setCoverUrl(data.publicUrl);
    } finally {
      setCoverUploading(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const prepared = prepareUpload("lead-magnets", file, "File");
    if (!prepared.ok) {
      toast.error(prepared.error);
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const path = `${userId}/file-${Date.now()}.${prepared.ext}`;
      const { error } = await supabase.storage
        .from("lead-magnets")
        .upload(path, file, { upsert: true, contentType: prepared.contentType });

      if (error) {
        toast.error(error.message);
        return;
      }

      const { data } = supabase.storage.from("lead-magnets").getPublicUrl(path);
      setFileUrl(data.publicUrl);
      setFileName(file.name);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <form action={formAction} className="flex min-h-0 flex-1 flex-col">
      <div
        className={`grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[1fr_320px] md:overflow-hidden lg:grid-cols-[1fr_360px] ${thinScrollbarClass}`}
      >
        {/* Left pane: form fields */}
        <div
          className={`flex flex-col gap-3 px-5 py-4 sm:px-6 md:overflow-y-auto md:pr-4 lg:px-7 lg:pr-5 ${thinScrollbarClass}`}
        >
          {state && "error" in state && (
            <PlanLimitNotice error={state.error} code={state.code} />
          )}

          {/* Cover image */}
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-[var(--ink)]">Cover image (optional)</span>
            <div className="flex items-center gap-3.5">
              <span className="relative flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[var(--line)] bg-[linear-gradient(135deg,var(--violet)_0%,var(--primary)_100%)] text-white/90">
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
                  <img
                    src={coverUrl}
                    alt="Cover preview"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <CameraIcon className="h-6 w-6" />
                )}
              </span>
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap gap-2">
                  <label
                    htmlFor={coverInputId}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-3.5 text-xs font-semibold transition-colors hover:border-[var(--secondary-border)]"
                  >
                    <CameraIcon className="h-3.5 w-3.5" />
                    {coverUploading ? "Uploading…" : coverUrl ? "Replace cover" : "Upload cover"}
                  </label>
                  {coverUrl && (
                    <button
                      type="button"
                      onClick={() => setCoverUrl("")}
                      aria-label="Remove cover image"
                      className="flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[var(--danger-border)] text-[var(--danger-strong)] transition-colors hover:bg-[var(--danger-tint)]"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="m-0 text-xs text-[var(--muted)]">
                  Thumbnail / eBook mockup (auto-compressed to WebP).
                </p>
              </div>
            </div>
            <input
              ref={coverInputRef}
              id={coverInputId}
              type="file"
              accept={acceptFor("product-images")}
              className="hidden"
              onChange={handleCoverChange}
              disabled={coverUploading}
            />
            <input type="hidden" name="cover_url" value={coverUrl} />
          </div>

          <Field label="Title" htmlFor="title">
            <div className={fieldWrapClass}>
              <input
                id="title"
                name="title"
                required
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="e.g. Free social media planner"
                maxLength={80}
                className={fieldInputClass}
              />
            </div>
          </Field>

          <Field label="Description (optional)" htmlFor="description">
            <div className={fieldWrapClass}>
              <textarea
                id="description"
                name="description"
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                placeholder="What's inside, and why it's useful."
                maxLength={280}
                rows={3}
                className="h-[80px] w-full resize-none border-0 bg-transparent py-2 text-sm outline-none"
              />
            </div>
          </Field>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Badge text (optional)" htmlFor="badge_label">
              <div className={fieldWrapClass}>
                <input
                  id="badge_label"
                  name="badge_label"
                  value={badgeInput}
                  onChange={(e) => setBadgeInput(e.target.value)}
                  placeholder="Free resource"
                  maxLength={40}
                  className={fieldInputClass}
                />
              </div>
            </Field>

            <Field label="Button text (optional)" htmlFor="cta_label">
              <div className={fieldWrapClass}>
                <input
                  id="cta_label"
                  name="cta_label"
                  value={ctaInput}
                  onChange={(e) => setCtaInput(e.target.value)}
                  placeholder="Get it free"
                  maxLength={40}
                  className={fieldInputClass}
                />
              </div>
            </Field>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-[var(--ink)]">Downloadable file</span>
            <div className="flex items-center gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--bg)]/70 p-3">
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[linear-gradient(135deg,var(--violet)_0%,var(--primary)_100%)] text-white/90">
                <DocumentIcon className="h-5 w-5" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {fileUrl ? (
                  <div className="flex items-center gap-2">
                    <p className="m-0 min-w-0 flex-1 truncate text-sm font-semibold text-[var(--ink)]">
                      {fileName || "Uploaded file"}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setFileUrl("");
                        setFileName("");
                      }}
                      aria-label="Remove file"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--danger-border)] bg-white text-[var(--danger-strong)] transition-colors hover:bg-[var(--danger-tint)]"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor={fileInputId}
                      className="inline-flex min-h-[34px] w-fit cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] border-[var(--line)] bg-white px-3.5 text-xs font-semibold transition-colors hover:border-[var(--secondary-border)]"
                    >
                      <UploadIcon className="h-3.5 w-3.5" />
                      {uploading ? "Uploading…" : "Upload file"}
                    </label>
                    <span className="text-xs text-[var(--muted)]">
                      PDF, ZIP, EPUB, Docs, or image (max 20MB)
                    </span>
                  </div>
                )}
              </div>
            </div>
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept={acceptFor("lead-magnets")}
              className="hidden"
              onChange={handleFileChange}
              disabled={uploading}
            />
            <input type="hidden" name="file_url" value={fileUrl} />
            <input type="hidden" name="file_name" value={fileName} />
          </div>
        </div>

        {/* Right pane: Live preview + Visibility */}
        <div
          className={`flex flex-col gap-3 border-t border-[var(--line)] bg-[var(--bg)]/85 px-5 py-4 sm:px-6 md:overflow-y-auto md:border-t-0 md:border-l lg:px-7 ${thinScrollbarClass}`}
        >
          <div className="text-sm font-semibold text-[var(--ink)]">Live preview</div>

          <div
            className={`shrink-0 overflow-hidden rounded-[16px] border border-[var(--line)] bg-white transition-opacity ${
              isActive ? "opacity-100" : "opacity-50"
            }`}
          >
            <div className="relative flex h-[126px] shrink-0 items-center justify-center overflow-hidden bg-[var(--neutral-tint)] text-xs font-medium text-[var(--muted)]">
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL
                <img
                  src={coverUrl}
                  alt="Cover preview"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <span>Cover image (optional)</span>
              )}
              <span className="absolute top-2.5 left-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[var(--primary)] uppercase shadow-xs">
                {badgeInput.trim() || "Free resource"}
              </span>
            </div>

            <div className="flex flex-col gap-1.5 p-3.5">
              <div className="truncate text-[15px] font-bold text-[var(--ink)]">
                {titleInput.trim() || "Free social media planner"}
              </div>
              <div className="line-clamp-2 min-h-[32px] text-xs leading-[16px] text-[var(--muted)]">
                {descInput.trim() || "What's inside, and why it's useful."}
              </div>
              <div className="mt-1 flex flex-col gap-2">
                <div className="flex h-9 items-center rounded-[10px] border border-[var(--line)] bg-[var(--bg)]/60 px-3 text-xs text-[var(--muted)]">
                  Enter your email address
                </div>
                <div className="flex h-9 items-center justify-center rounded-[10px] bg-[var(--primary)] text-xs font-semibold text-white">
                  {ctaInput.trim() || "Get it free"}
                </div>
              </div>
            </div>
          </div>

          <p className="m-0 text-xs text-[var(--muted)]">
            {isActive
              ? "Visible on your public page."
              : "Hidden: not shown on your public page."}
          </p>

          <div className="flex flex-col gap-1.5">
            <div
              role="group"
              aria-label="Status"
              className="grid grid-cols-2 gap-1 rounded-[12px] bg-[var(--line)]/55 p-1"
            >
              <button
                type="button"
                aria-pressed={isActive}
                onClick={() => setIsActive(true)}
                className={`h-9 cursor-pointer rounded-[9px] border-0 text-sm font-semibold transition-colors ${
                  isActive ? "bg-white text-[var(--ink)] shadow-xs" : "bg-transparent text-[var(--muted)]"
                }`}
              >
                Active
              </button>
              <button
                type="button"
                aria-pressed={!isActive}
                onClick={() => setIsActive(false)}
                className={`h-9 cursor-pointer rounded-[9px] border-0 text-sm font-semibold transition-colors ${
                  !isActive ? "bg-white text-[var(--ink)] shadow-xs" : "bg-transparent text-[var(--muted)]"
                }`}
              >
                Hidden
              </button>
            </div>
            <input type="hidden" name="is_active" value={isActive ? "on" : ""} />
          </div>
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[var(--line)] bg-white px-5 py-3.5 sm:px-7">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="h-[44px] flex-1 cursor-pointer rounded-[12px] border border-[var(--line)] bg-white px-5 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--bg)] sm:flex-none"
          >
            Cancel
          </button>
        ) : (
          <Link
            href="/dashboard/lead-magnets"
            className="inline-flex h-[44px] flex-1 items-center justify-center rounded-[12px] border border-[var(--line)] bg-white px-5 text-sm font-semibold text-[var(--ink)] no-underline sm:flex-none"
          >
            Cancel
          </Link>
        )}
        <button
          type="submit"
          disabled={pending || uploading || coverUploading}
          className="h-[44px] flex-1 cursor-pointer rounded-[12px] border-0 bg-[var(--primary)] px-8 text-sm font-bold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
        >
          {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

function StatusSegment({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-h-[44px] cursor-pointer rounded-full border-[1.5px] px-4.5 font-bold transition-colors ${
        selected
          ? "border-[var(--ink)] bg-[var(--ink)] text-white"
          : "border-[var(--line)] bg-white text-[var(--ink)]"
      }`}
    >
      {label}
    </button>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="flex flex-col gap-2">
      <span className="font-semibold">{label}</span>
      {children}
    </label>
  );
}
