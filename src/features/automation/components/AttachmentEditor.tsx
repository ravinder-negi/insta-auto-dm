"use client";

import type { ReactNode } from "react";
import { DmAttachmentUpload } from "@/components/ui/DmAttachmentUpload";
import { LinkInBioPicker } from "@/components/ui/LinkInBioPicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/Select";
import { fieldClass } from "@/components/ui/controls";
import {
  ATTACHMENT_SIZE_LIMITS,
  ATTACHMENT_TYPES,
  type AttachmentTypeValue,
} from "@/features/automation/constants";
import type { DmAttachmentKind } from "@/lib/storage/uploadRules";
import type { LinkInBioOptions } from "@/types";

/** Attachment type selector + URL input + upload/Link-in-Bio pickers. */
export function AttachmentEditor({
  attachmentType,
  attachmentUrl,
  onTypeChange,
  onUrlChange,
  linkInBio,
  urlPlaceholder = "https://... (public URL)",
  showSizeHint = false,
  header,
  pickerInline = false,
}: {
  attachmentType: AttachmentTypeValue;
  attachmentUrl: string;
  onTypeChange: (next: AttachmentTypeValue) => void;
  onUrlChange: (next: string) => void;
  linkInBio?: LinkInBioOptions;
  urlPlaceholder?: string;
  showSizeHint?: boolean;
  header?: ReactNode;
  pickerInline?: boolean;
}) {
  const pickers = (
    <div className="flex flex-wrap items-center gap-1.5">
      <DmAttachmentUpload
        kind={attachmentType as DmAttachmentKind}
        onUploaded={onUrlChange}
      />
      {attachmentType === "image" && (
        <LinkInBioPicker
          options={linkInBio}
          mode="image"
          onSelectUrl={onUrlChange}
        />
      )}
    </div>
  );

  return (
    <div className="flex flex-col">
      {header}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className={pickerInline ? "sm:w-32" : "sm:w-36"}>
          <Select
            value={attachmentType}
            onValueChange={(next) => onTypeChange(next as AttachmentTypeValue)}
          >
            <SelectTrigger aria-label="Attachment type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ATTACHMENT_TYPES.map((type) => (
                <SelectItem key={type.value} value={type.value}>
                  {type.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <input
          value={attachmentUrl}
          onChange={(event) => onUrlChange(event.target.value)}
          placeholder={urlPlaceholder}
          aria-label="Attachment URL"
          className={`${fieldClass} flex-1`}
        />
      </div>

      {!pickerInline && (
        <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
          {pickers}
        </div>
      )}

      {showSizeHint && attachmentUrl && (
        <p className="mt-1.5 text-xs" style={{ color: "var(--muted-soft)" }}>
          {ATTACHMENT_SIZE_LIMITS[attachmentType]}
        </p>
      )}
    </div>
  );
}
