"use client";

import { useActionState } from "react";
import { submitLeadMagnetEmail, type LeadMagnetSubmitState } from "../actions";
import { TrackedLink } from "./TrackedLink";
import { CheckIcon, DownloadIcon, GiftIcon, InstagramIcon, MailIcon } from "@/components/icons";

export function LeadMagnetCard({
  id,
  profileId,
  title,
  description,
  coverUrl,
  badgeLabel,
  ctaLabel,
  brandColor,
  buttonRadiusClass,
  tone = "light",
}: {
  id: string;
  profileId: string;
  title: string;
  description: string | null;
  coverUrl?: string | null;
  badgeLabel?: string | null;
  ctaLabel?: string | null;
  brandColor: string;
  buttonRadiusClass: string;
  /** "dark" renders on a solid brand-gradient card with white text, for templates
   *  (e.g. Noir) whose page background is dark — the default card relies on
   *  var(--ink)/var(--muted), which are near-black and unreadable there. */
  tone?: "light" | "dark";
}) {
  const boundAction = submitLeadMagnetEmail.bind(null, id);
  const [state, formAction, pending] = useActionState<LeadMagnetSubmitState, FormData>(
    boundAction,
    undefined
  );

  const unlocked = state && "success" in state;
  const dark = tone === "dark";

  return (
    <div
      className={`overflow-hidden border p-6 text-left sm:p-7 ${buttonRadiusClass}`}
      style={
        dark
          ? {
            borderColor: "rgba(255,255,255,0.2)",
            background: `linear-gradient(135deg, color-mix(in srgb, ${brandColor} 72%, black) 0%, ${brandColor} 100%)`,
          }
          : {
            borderColor: `${brandColor}33`,
            background: `linear-gradient(120deg, ${brandColor}1a, ${brandColor}0f 55%, ${brandColor}1f)`,
          }
      }
    >
      <div className="flex flex-wrap items-center gap-6">
        {coverUrl && (
          <div className={`h-44 w-full shrink-0 overflow-hidden sm:h-48 sm:w-44 ${buttonRadiusClass}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary user-uploaded URL */}
            <img src={coverUrl} alt={title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div
            className="inline-flex items-center gap-2"
            style={{ color: dark ? "rgba(255,255,255,0.85)" : `color-mix(in srgb, ${brandColor} 72%, black)` }}
          >
            <GiftIcon className="h-5 w-5" />
            <span className="text-xs font-bold tracking-[0.12em] uppercase">
              {badgeLabel?.trim() || "Free resource"}
            </span>
          </div>

          <h2
            className={`mt-2 font-display text-2xl font-extrabold tracking-tight ${dark ? "text-white" : "text-[var(--ink)]"}`}
          >
            {title}
          </h2>

          {description && (
            <p className={`mt-2 text-[15px] leading-relaxed ${dark ? "text-white/85" : "text-[var(--muted)]"}`}>
              {description}
            </p>
          )}

          {unlocked ? (
            <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-emerald-200 bg-white p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <CheckIcon className="h-5 w-5" />
              </span>
              <p className="min-w-0 flex-1 text-sm leading-tight text-[var(--muted)]">
                <strong className="block text-[var(--ink)]">It&apos;s ready</strong>
                Your download link is below.
              </p>
              <TrackedLink
                profileId={profileId}
                targetType="lead_magnet"
                targetId={id}
                href={state.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.99] ${buttonRadiusClass}`}
                style={{ backgroundColor: brandColor }}
              >
                <DownloadIcon className="h-4 w-4" />
                Download now
              </TrackedLink>
            </div>
          ) : (
            <form action={formAction} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <MailIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="email"
                  name="email"
                  aria-label="Email address"
                  required
                  placeholder="Enter your email address"
                  className={`w-full border border-black/5 bg-white py-3 pr-4 pl-10 text-sm text-[var(--ink)] shadow-sm outline-none transition-shadow placeholder:text-[var(--muted)] focus:ring-4 focus:ring-black/5 ${buttonRadiusClass}`}
                />
              </div>
              <button
                type="submit"
                disabled={pending}
                className={`inline-flex shrink-0 items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.99] disabled:opacity-60 ${buttonRadiusClass}`}
                style={{ backgroundColor: brandColor }}
              >
                <DownloadIcon className="h-4 w-4" />
                {pending ? "Sending…" : ctaLabel?.trim() || "Get it free"}
              </button>
            </form>
          )}

          {state && "error" in state && (
            <p className="mt-2 text-xs text-rose-600">{state.error}</p>
          )}

          {!unlocked && (
            <p className={`mt-3 text-xs ${dark ? "text-white/70" : "text-[var(--muted)]"}`}>
              No spam. Unsubscribe anytime.
            </p>
          )}
        </div>

        {!coverUrl && <ChecklistArtwork title={title} brandColor={brandColor} />}
      </div>
    </div>
  );
}

/** Decorative stack-of-checklists illustration beside the offer copy. */
function ChecklistArtwork({ title, brandColor }: { title: string; brandColor: string }) {
  return (
    <div className="relative hidden h-48 w-60 shrink-0 lg:block" aria-hidden="true">
      <div className="absolute top-4 right-2 h-44 w-44 rotate-6 rounded-2xl bg-white/70 shadow-md" />
      <div className="absolute top-0 right-8 h-44 w-44 -rotate-3 rounded-2xl bg-white p-4 shadow-lg">
        <div className="flex items-start gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ background: "linear-gradient(45deg, #f58529, #dd2a7b, #8134af, #515bd4)" }}
          >
            <InstagramIcon className="h-4 w-4" />
          </span>
          <p className="line-clamp-2 text-[11px] leading-tight font-bold text-[var(--ink)]">
            {title}
          </p>
        </div>

        <div className="mt-3 flex flex-col gap-2.5">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-2">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <CheckIcon className="h-2.5 w-2.5" />
              </span>
              <span className="h-1.5 flex-1 rounded-full bg-[var(--line)]" />
            </div>
          ))}
        </div>
      </div>

      <span
        className="absolute top-1 left-1 text-lg font-bold opacity-40"
        style={{ color: brandColor }}
      >
        ✦
      </span>
      <span
        className="absolute right-1 bottom-6 text-sm font-bold opacity-30"
        style={{ color: brandColor }}
      >
        ✦
      </span>
    </div>
  );
}
