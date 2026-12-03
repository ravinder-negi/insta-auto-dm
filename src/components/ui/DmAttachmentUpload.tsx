"use client";

import { useId, useRef, useState } from "react";
import { UploadIcon } from "@/components/icons";
import { useToast } from "@/components/ui/Toast";
import { createClient } from "@/lib/supabase/client";
import {
  DM_ATTACHMENTS_BUCKET,
  acceptForDmAttachment,
  prepareDmAttachmentUpload,
  type DmAttachmentKind,
} from "@/lib/storage/uploadRules";

interface DmAttachmentUploadProps {
  kind: DmAttachmentKind;
  label?: string;
  onUploaded: (publicUrl: string) => void;
}

/**
 * Compact upload pill for AutoDM & DM Flow card images and attachments.
 * Uploads directly to the public `dm-attachments` Supabase bucket and passes
 * the resulting public https:// URL back to the form.
 */
export function DmAttachmentUpload({
  kind,
  label,
  onUploaded,
}: DmAttachmentUploadProps) {
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const prepared = prepareDmAttachmentUpload(kind, file);
    if (!prepared.ok) {
      toast.error(prepared.error);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        toast.error("Please sign in again to upload files.");
        return;
      }

      const path = `${user.id}/${kind}-${Date.now()}.${prepared.ext}`;
      const { error } = await supabase.storage
        .from(DM_ATTACHMENTS_BUCKET)
        .upload(path, file, { upsert: true, contentType: prepared.contentType });

      if (error) {
        toast.error(error.message);
        return;
      }

      const { data } = supabase.storage
        .from(DM_ATTACHMENTS_BUCKET)
        .getPublicUrl(path);
      onUploaded(data.publicUrl);
      toast.success("Uploaded.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const defaultLabel = kind === "image" ? "Upload image" : "Upload file";

  return (
    <>
      <label
        htmlFor={inputId}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors hover:bg-[var(--tint-faint)] ${
          uploading ? "pointer-events-none opacity-60" : ""
        }`}
        style={{
          borderColor: "var(--line)",
          color: "var(--ink)",
          backgroundColor: "#fff",
        }}
      >
        <UploadIcon className="h-3.5 w-3.5" />
        {uploading ? "Uploading…" : (label ?? defaultLabel)}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={acceptForDmAttachment(kind)}
        className="sr-only"
        onChange={handleFileChange}
        disabled={uploading}
      />
    </>
  );
}
