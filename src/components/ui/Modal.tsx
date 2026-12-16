"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "@/components/icons";

export type ModalVariant = "wizard" | "card" | "split";

/**
 * Shared portal modal with Escape handling, body scroll lock, and
 * initial/return focus management. Keeps exact visual variants for
 * wizard dialogs, compact card dialogs, and split-pane editors.
 */
export function Modal({
  title,
  subtitle,
  variant = "card",
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  variant?: ModalVariant;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);

  if (variant === "wizard") {
    return createPortal(
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        />

        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          className="animate-fade-in-up relative flex max-h-[90vh] w-full max-w-3xl flex-col gap-3 outline-none"
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-semibold tracking-tight text-white">
              {title}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="thin-scrollbar overflow-y-auto">{children}</div>
        </div>
      </div>,
      document.body
    );
  }

  if (variant === "split") {
    return createPortal(
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--ink)]/55 p-0 sm:items-center sm:p-4 lg:p-6">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute inset-0 cursor-default border-0 bg-transparent"
        />

        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
          className="relative flex max-h-[95dvh] w-full max-w-[1080px] flex-col overflow-hidden rounded-t-[24px] bg-white shadow-[0_50px_100px_-30px_rgba(0,0,0,.6)] outline-none sm:max-h-[92dvh] sm:rounded-[24px]"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-3.5 sm:px-7">
            <div className="flex flex-col gap-0.5">
              <h3 className="m-0 text-[20px] font-extrabold tracking-[-0.02em] sm:text-[22px]">
                {title}
              </h3>
              {subtitle && (
                <p className="m-0 text-xs text-[var(--muted)] sm:text-[13px]">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border-0 bg-[var(--bg)] text-[var(--ink)] transition-colors hover:bg-[var(--secondary-soft-bg)]"
            >
              <CloseIcon className="h-[18px] w-[18px]" />
            </button>
          </div>

          {children}
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[var(--ink)]/55 p-5">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default border-0 bg-transparent"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative my-auto flex w-full max-w-xl flex-col gap-4.5 rounded-[32px] bg-white p-8 shadow-[0_50px_100px_-30px_rgba(0,0,0,.6)] outline-none"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="m-0 text-[28px] font-extrabold tracking-[-0.03em]">
            {title}
          </h3>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-[var(--line)] bg-white text-[var(--ink)] transition-colors hover:border-[var(--secondary-border)] hover:bg-[var(--secondary-soft-bg)]"
          >
            <CloseIcon className="h-[18px] w-[18px]" />
          </button>
        </div>

        {children}
      </div>
    </div>,
    document.body
  );
}
