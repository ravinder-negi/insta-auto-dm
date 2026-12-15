"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, RefreshIcon } from "@/components/icons";
import { Spinner } from "@/components/ui/Spinner";
import {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";

export type AspectPreset = "square" | "portrait" | "landscape" | "story" | "original";

interface PresetOption {
  id: AspectPreset;
  label: string;
  ratioLabel: string;
  ratio: number | null; // null = natural aspect ratio
}

const PRESETS: PresetOption[] = [
  { id: "square", label: "Square", ratioLabel: "1:1", ratio: 1 },
  { id: "portrait", label: "Portrait", ratioLabel: "4:5", ratio: 4 / 5 },
  { id: "landscape", label: "Landscape", ratioLabel: "1.91:1", ratio: 1.91 },
  { id: "story", label: "Story", ratioLabel: "9:16", ratio: 9 / 16 },
  { id: "original", label: "Original", ratioLabel: "Orig", ratio: null },
];

const STAGE_SIZE = 340;
const MAX_OUTPUT_EDGE = 1440;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function PresetGlyph({ preset }: { preset: AspectPreset }) {
  if (preset === "square") {
    return <span className="inline-block h-3.5 w-3.5 rounded-[3px] border-[1.75px] border-current" />;
  }
  if (preset === "portrait") {
    return <span className="inline-block h-4 w-3 rounded-[3px] border-[1.75px] border-current" />;
  }
  if (preset === "landscape") {
    return <span className="inline-block h-2.5 w-4 rounded-[3px] border-[1.75px] border-current" />;
  }
  if (preset === "story") {
    return <span className="inline-block h-4 w-2.5 rounded-[3px] border-[1.75px] border-current" />;
  }
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M2.5 5.5V2.5H5.5M10.5 2.5H13.5V5.5M13.5 10.5V13.5H10.5M5.5 13.5H2.5V10.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export interface ImageCropResult {
  file: File;
  aspectPreset: AspectPreset;
  aspectRatio: number;
}

export function ImageCropModal({
  open,
  imageSrc,
  fileName,
  mimeType,
  initialPreset = "square",
  queueLabel,
  allowOriginalSkip = true,
  onSkipOriginal,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  imageSrc: string | null;
  fileName: string;
  mimeType: string;
  initialPreset?: AspectPreset;
  queueLabel?: string;
  allowOriginalSkip?: boolean;
  onSkipOriginal?: () => void;
  onConfirm: (result: ImageCropResult) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [preset, setPreset] = useState<AspectPreset>(initialPreset);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const openKey = open && imageSrc ? `${imageSrc}::${initialPreset}` : null;
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(openKey);

  // Reset state whenever a new image opens (render-time prop sync avoids setState-in-effect)
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (openKey) {
      setPreset(initialPreset);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setNaturalSize(null);
      setExportError(null);
      setIsExporting(false);
    }
  }

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
  } | null>(null);

  // Escape key to close
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isExporting) {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isExporting, onCancel]);

  const targetRatio = useMemo(() => {
    const selected = PRESETS.find((p) => p.id === preset);
    if (selected?.ratio) return selected.ratio;
    if (naturalSize && naturalSize.h > 0) {
      return naturalSize.w / naturalSize.h;
    }
    return 1;
  }, [preset, naturalSize]);

  const frameSize = useMemo(() => {
    if (targetRatio >= 1) {
      return {
        w: STAGE_SIZE,
        h: Math.round(STAGE_SIZE / targetRatio),
      };
    }
    return {
      w: Math.round(STAGE_SIZE * targetRatio),
      h: STAGE_SIZE,
    };
  }, [targetRatio]);

  const layout = useMemo(() => {
    if (!naturalSize) {
      return {
        baseScale: 1,
        dispW: frameSize.w,
        dispH: frameSize.h,
        maxOffsetX: 0,
        maxOffsetY: 0,
      };
    }
    const baseScale = Math.max(
      frameSize.w / naturalSize.w,
      frameSize.h / naturalSize.h
    );
    const totalScale = baseScale * zoom;
    const dispW = naturalSize.w * totalScale;
    const dispH = naturalSize.h * totalScale;
    const maxOffsetX = Math.max(0, (dispW - frameSize.w) / 2);
    const maxOffsetY = Math.max(0, (dispH - frameSize.h) / 2);
    return { baseScale, dispW, dispH, maxOffsetX, maxOffsetY };
  }, [naturalSize, frameSize.w, frameSize.h, zoom]);

  const clampedOffset = useMemo(
    () => ({
      x: clamp(offset.x, -layout.maxOffsetX, layout.maxOffsetX),
      y: clamp(offset.y, -layout.maxOffsetY, layout.maxOffsetY),
    }),
    [offset.x, offset.y, layout.maxOffsetX, layout.maxOffsetY]
  );

  const handlePresetChange = useCallback((next: AspectPreset) => {
    setPreset(next);
    setOffset({ x: 0, y: 0 });
    setZoom(1);
    setExportError(null);
  }, []);

  const handleReset = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setExportError(null);
  }, []);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!naturalSize || isExporting) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: clampedOffset.x,
      originY: clampedOffset.y,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset({
      x: clamp(dragStartRef.current.originX + dx, -layout.maxOffsetX, layout.maxOffsetX),
      y: clamp(dragStartRef.current.originY + dy, -layout.maxOffsetY, layout.maxOffsetY),
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    dragStartRef.current = null;
  }

  function handleWheel(e: React.WheelEvent<HTMLDivElement>) {
    e.preventDefault();
    const delta = -e.deltaY * 0.0018;
    setZoom((z) => Number(clamp(z + delta, 1, 3).toFixed(2)));
  }

  async function handleConfirmCrop() {
    const img = imgRef.current;
    if (!img || !naturalSize) return;
    setExportError(null);
    setIsExporting(true);

    try {
      const totalScale = layout.baseScale * zoom;
      const cropLeftDisp = (layout.dispW - frameSize.w) / 2 - clampedOffset.x;
      const cropTopDisp = (layout.dispH - frameSize.h) / 2 - clampedOffset.y;

      const sx = clamp(cropLeftDisp / totalScale, 0, naturalSize.w);
      const sy = clamp(cropTopDisp / totalScale, 0, naturalSize.h);
      const sw = clamp(frameSize.w / totalScale, 1, naturalSize.w - sx);
      const sh = clamp(frameSize.h / totalScale, 1, naturalSize.h - sy);

      const scaleDown = Math.min(1, MAX_OUTPUT_EDGE / Math.max(sw, sh));
      const outW = Math.max(1, Math.round(sw * scaleDown));
      const outH = Math.max(1, Math.round(sh * scaleDown));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setExportError("Could not initialize image canvas.");
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      const targetMime =
        mimeType === "image/png" || mimeType === "image/webp"
          ? mimeType
          : "image/jpeg";
      const ext =
        targetMime === "image/png"
          ? "png"
          : targetMime === "image/webp"
            ? "webp"
            : "jpg";

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, targetMime, 0.92)
      );
      if (!blob) {
        setExportError("Failed to export cropped image. Try using the original.");
        return;
      }

      const baseName = fileName.replace(/\.[^.]+$/, "") || "instagram-post";
      const croppedFile = new File([blob], `${baseName}-framed.${ext}`, {
        type: targetMime,
      });

      await onConfirm({
        file: croppedFile,
        aspectPreset: preset,
        aspectRatio: outW / outH,
      });
    } catch {
      setExportError(
        "Unable to crop this image due to browser security restrictions. You can upload it as-is instead."
      );
    } finally {
      setIsExporting(false);
    }
  }

  if (!open || !imageSrc) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Frame and adjust image"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          if (!isExporting) onCancel();
        }}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />

      <div
        className="animate-fade-in-up relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-[26px] border shadow-2xl"
        style={{ backgroundColor: "var(--background)", borderColor: "var(--line)" }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: "var(--line)" }}
        >
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight" style={{ color: "var(--ink)" }}>
                Frame & adjust image
              </h3>
              {queueLabel && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: "var(--tint2)", color: "var(--violet)" }}
                >
                  {queueLabel}
                </span>
              )}
            </div>
            <p className="text-[11px]" style={{ color: "var(--muted)" }}>
              Choose Square, Portrait (4:5), Landscape, or Story and drag to reposition.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onCancel}
            disabled={isExporting}
            className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors hover:bg-black/5"
            style={{ color: "var(--muted)" }}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col items-center gap-4 overflow-y-auto px-5 py-4">
          {/* Aspect Ratio Selector */}
          <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
            {PRESETS.map((opt) => {
              const active = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handlePresetChange(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? "border-[var(--violet)] bg-[var(--tint2)] text-[var(--violet)] shadow-xs"
                      : "border-[var(--line)] bg-white/60 text-[var(--muted)] hover:border-[var(--violet)]/40 hover:text-[var(--ink)] dark:bg-zinc-900/40"
                  }`}
                >
                  <PresetGlyph preset={opt.id} />
                  <span>{opt.label}</span>
                  <span className="text-[10px] opacity-75">{opt.ratioLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Crop Stage */}
          <div
            className="flex items-center justify-center"
            style={{ minHeight: STAGE_SIZE, maxWidth: "100%" }}
          >
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              className={`relative select-none overflow-hidden rounded-xl border border-[var(--line)] shadow-md ${
                isDragging ? "cursor-grabbing" : "cursor-grab"
              }`}
              style={{
                width: frameSize.w,
                height: frameSize.h,
                touchAction: "none",
              }}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                crossOrigin={imageSrc.startsWith("blob:") ? undefined : "anonymous"}
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                    setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                  }
                }}
                className="pointer-events-none absolute top-1/2 left-1/2 max-w-none select-none"
                style={{
                  width: layout.dispW,
                  height: layout.dispH,
                  transform: `translate(calc(-50% + ${clampedOffset.x}px), calc(-50% + ${clampedOffset.y}px))`,
                }}
              />

              {/* Rule-of-thirds grid overlay */}
              <div
                className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
                  isDragging ? "opacity-90" : "opacity-40"
                }`}
              >
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/50 shadow-[0_0_2px_rgba(0,0,0,0.5)]" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/50 shadow-[0_0_2px_rgba(0,0,0,0.5)]" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/50 shadow-[0_0_2px_rgba(0,0,0,0.5)]" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/50 shadow-[0_0_2px_rgba(0,0,0,0.5)]" />
              </div>

              {!naturalSize && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                  <Spinner className="h-5 w-5 text-white" />
                </div>
              )}
            </div>
          </div>

          {/* Zoom & Reset Controls */}
          <div className="flex w-full max-w-[360px] items-center gap-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
              Zoom
            </span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom image"
              className="h-1.5 flex-1 cursor-pointer accent-[var(--violet)]"
            />
            <span className="w-10 text-right text-xs font-semibold tabular-nums text-[var(--ink)]">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={handleReset}
              title="Reset framing"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          {exportError && (
            <p
              className="w-full rounded-xl border px-3 py-2 text-xs font-semibold"
              style={{
                borderColor: "var(--danger-border)",
                backgroundColor: "var(--danger-tint-faint)",
                color: "var(--danger-deep)",
              }}
            >
              {exportError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-t px-5 py-3.5"
          style={{ borderColor: "var(--line)" }}
        >
          <div>
            {allowOriginalSkip && onSkipOriginal && (
              <button
                type="button"
                onClick={onSkipOriginal}
                disabled={isExporting}
                className="text-xs font-semibold text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
              >
                Use original
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={isExporting}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmCrop}
              disabled={isExporting || !naturalSize}
              className={primaryButtonClass}
            >
              {isExporting ? <Spinner className="h-4 w-4" /> : null}
              {isExporting ? "Applying..." : "Apply"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
