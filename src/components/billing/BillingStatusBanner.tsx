"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, InfoIcon } from "@/components/icons";

/**
 * Displays a confirmation banner after returning from payment gateway checkout
 * and cleans the query string from the URL.
 */
export function BillingStatusBanner({
  status,
  synced,
  syncError,
}: {
  status: "success" | "canceled";
  synced: boolean;
  syncError?: string | null;
}) {
  const router = useRouter();

  useEffect(() => {
    const url = new URL(window.location.href);
    if (
      url.searchParams.has("billing") ||
      url.searchParams.has("provider") ||
      url.searchParams.has("session_id")
    ) {
      url.searchParams.delete("billing");
      url.searchParams.delete("provider");
      url.searchParams.delete("session_id");
      const cleanPath = `${url.pathname}${url.search}`;
      window.history.replaceState(null, "", cleanPath);
      if (status === "success" && synced) {
        router.refresh();
      }
    }
  }, [router, status, synced]);

  if (status === "canceled") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-white px-4 py-3 text-sm text-[var(--muted)]">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg)] text-[var(--ink)]">
          <InfoIcon className="h-4 w-4" />
        </span>
        <p className="m-0">Checkout was canceled. Your current plan remains unchanged.</p>
      </div>
    );
  }

  if (syncError) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-tint)] px-4 py-3 text-sm text-[var(--warning-text)]">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[var(--warning)]">
          <InfoIcon className="h-4 w-4" />
        </span>
        <p className="m-0">
          Payment received. Your subscription is syncing and will update shortly ({syncError}).
        </p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[var(--success-border)] bg-[var(--success-tint)] px-4 py-3 text-sm font-medium text-[var(--success-text)]">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--success)] text-white">
        <CheckIcon className="h-3.5 w-3.5" />
      </span>
      <p className="m-0">
        {synced
          ? "Your subscription is active and your plan limits have been updated."
          : "Payment complete! Your subscription will update momentarily."}
      </p>
    </div>
  );
}
