/**
 * What each storage bucket accepts. The same limits are enforced by the
 * buckets themselves (file_size_limit / allowed_mime_types, see
 * supabase/migrations/..._storage_upload_limits.sql); checking here too just
 * gives a friendly message before the upload starts.
 *
 * Keys are MIME types, values the extension the stored file gets — derived
 * from the type, never from the user's filename.
 */
const IMAGE_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;

const LEAD_MAGNET_TYPES = {
  "application/pdf": "pdf",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "application/epub+zip": "epub",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/plain": "txt",
  "text/csv": "csv",
  ...IMAGE_TYPES,
} as const;

const MB = 1024 * 1024;

export const UPLOAD_RULES = {
  avatars: { maxBytes: 5 * MB, types: IMAGE_TYPES, kinds: "a PNG, JPG or WebP image" },
  "link-icons": { maxBytes: 2 * MB, types: IMAGE_TYPES, kinds: "a PNG, JPG or WebP image" },
  "product-images": { maxBytes: 5 * MB, types: IMAGE_TYPES, kinds: "a PNG, JPG or WebP image" },
  "lead-magnets": {
    maxBytes: 20 * MB,
    types: LEAD_MAGNET_TYPES,
    kinds: "a PDF, ZIP, EPUB, Word, Excel, PowerPoint, text or image file",
  },
} as const;

export type UploadBucket = keyof typeof UPLOAD_RULES;

export type DmAttachmentKind = "image" | "video" | "audio" | "file";

const DM_ATTACHMENT_RULES: Record<
  DmAttachmentKind,
  { maxBytes: number; types: Record<string, string>; kinds: string }
> = {
  image: {
    maxBytes: 8 * MB,
    types: IMAGE_TYPES,
    kinds: "a PNG, JPG or WebP image",
  },
  video: {
    maxBytes: 25 * MB,
    types: {
      "video/mp4": "mp4",
      "video/ogg": "ogg",
      "video/x-msvideo": "avi",
      "video/quicktime": "mov",
      "video/webm": "webm",
    },
    kinds: "an MP4, OGG, AVI, MOV or WebM video",
  },
  audio: {
    maxBytes: 25 * MB,
    types: {
      "audio/aac": "aac",
      "audio/mp4": "m4a",
      "audio/x-m4a": "m4a",
      "audio/m4a": "m4a",
      "audio/wav": "wav",
      "audio/x-wav": "wav",
      "audio/mpeg": "mp3",
    },
    kinds: "an AAC, M4A, MP3 or WAV audio file",
  },
  file: {
    maxBytes: 25 * MB,
    types: {
      "application/pdf": "pdf",
    },
    kinds: "a PDF file",
  },
};

export const DM_ATTACHMENTS_BUCKET = "dm-attachments";

export const POST_MEDIA_BUCKET = "post-media";

const POST_VIDEO_TYPES = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
} as const;

const POST_MEDIA_RULES: Record<
  "image" | "video" | "any",
  { maxBytes: number; types: Record<string, string>; kinds: string }
> = {
  image: {
    maxBytes: 8 * MB,
    types: IMAGE_TYPES,
    kinds: "a PNG, JPG or WebP image",
  },
  video: {
    maxBytes: 50 * MB,
    types: POST_VIDEO_TYPES,
    kinds: "an MP4 or MOV video",
  },
  any: {
    maxBytes: 50 * MB,
    types: { ...IMAGE_TYPES, ...POST_VIDEO_TYPES },
    kinds: "a PNG, JPG, WebP image or MP4/MOV video",
  },
};

export function acceptForPostMedia(kind: "image" | "video" | "any"): string {
  const types = POST_MEDIA_RULES[kind].types;
  const extensions = [...new Set(Object.values(types))].map((ext) => `.${ext}`);
  return [...Object.keys(types), ...extensions].join(",");
}

export function preparePostMediaUpload(
  kind: "image" | "video" | "any",
  file: File
): { ok: true; contentType: string; ext: string; mediaType: "image" | "video" } | { ok: false; error: string } {
  const result = validateFileAgainstRule(POST_MEDIA_RULES[kind], file, "Media");
  if (!result.ok) return result;
  const mediaType = result.contentType.startsWith("video/") ? "video" : "image";
  return { ...result, mediaType };
}

export function acceptForDmAttachment(kind: DmAttachmentKind): string {
  const types = DM_ATTACHMENT_RULES[kind].types;
  const extensions = [...new Set(Object.values(types))].map((ext) => `.${ext}`);
  return [...Object.keys(types), ...extensions].join(",");
}

export function prepareDmAttachmentUpload(
  kind: DmAttachmentKind,
  file: File
): { ok: true; contentType: string; ext: string } | { ok: false; error: string } {
  return validateFileAgainstRule(DM_ATTACHMENT_RULES[kind], file, "File");
}

/** Value for an <input type="file" accept>: MIME types plus extensions, since
 *  some systems report no type for e.g. .epub or .docx. */
export function acceptFor(bucket: UploadBucket): string {
  const types = UPLOAD_RULES[bucket].types;
  const extensions = [...new Set(Object.values(types))].map((ext) => `.${ext}`);
  return [...Object.keys(types), ...extensions].join(",");
}

/** Validates a picked file for a bucket and works out the Content-Type and
 *  extension to store it with. `noun` is used in the messages ("Photo must
 *  be 5MB or smaller."). */
export function prepareUpload(
  bucket: UploadBucket,
  file: File,
  noun: string
): { ok: true; contentType: string; ext: string } | { ok: false; error: string } {
  return validateFileAgainstRule(UPLOAD_RULES[bucket], file, noun);
}

function validateFileAgainstRule(
  rule: { maxBytes: number; types: Record<string, string>; kinds: string },
  file: File,
  noun: string
): { ok: true; contentType: string; ext: string } | { ok: false; error: string } {
  const { maxBytes, types, kinds } = rule;

  if (file.size > maxBytes) {
    return { ok: false, error: `${noun} must be ${maxBytes / MB}MB or smaller.` };
  }

  let contentType = file.type;
  if (!contentType) {
    // No type reported (common for .epub/.docx on some systems): fall back to
    // the filename's extension, but only to an allowed type.
    const nameExt = file.name.split(".").pop()?.toLowerCase();
    contentType = Object.keys(types).find((type) => types[type] === nameExt) ?? "";
  }

  const ext = types[contentType];
  if (!ext) {
    return { ok: false, error: `${noun} must be ${kinds}.` };
  }
  return { ok: true, contentType, ext };
}
