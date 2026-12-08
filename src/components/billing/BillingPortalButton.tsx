"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLinkIcon, ReceiptIcon } from "@/components/icons";
import { ConfirmAction } from "@/components/ui/ConfirmAction";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import type { Subscription } from "@/types";

/**
 * Allows users with an external gateway subscription (Stripe or Razorpay)
 * to open their billing portal or cancel at period end.
 */
export function BillingPortalButton({
  subscription,
  onSuccess,
}: {
  subscription: Subscription | null;
  onSuccess?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const router = useRouter();

  const isStripe =
    subscription?.provider === "stripe" && Boolean(subscription.provider_customer_id);
  const isRazorpay =
    subscription?.provider === "razorpay" && Boolean(subscription.provider_subscription_id);

  if (!isStripe && !isRazorpay) {
    return null;
  }

  async function openPortal() {
    setLoading(true);
    try {
      const response = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open" }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        url?: string | null;
        error?: string;
      };

      if (!response.ok) {
        toast.error(data.error || "Could not open billing portal.");
        return;
      }

      if (data.url) {
        onSuccess?.();
        window.location.assign(data.url);
        return;
      }

      toast.info("No hosted billing portal URL is available for this subscription.");
    } catch {
      toast.error("Network error while opening billing portal.");
    } finally {
      setLoading(false);
    }
  }

  async function cancelRazorpayAtPeriodEnd(): Promise<boolean> {
    try {
      const response = await fetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        canceledAtPeriodEnd?: boolean;
        error?: string;
      };

      if (!response.ok) {
        toast.error(data.error || "Could not cancel subscription.");
        return false;
      }

      toast.success("Subscription will cancel at the end of the current billing period.");
      onSuccess?.();
      router.refresh();
      return true;
    } catch {
      toast.error("Network error while canceling subscription.");
      return false;
    }
  }

  if (isStripe) {
    return (
      <button
        type="button"
        onClick={openPortal}
        disabled={loading}
        className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-white px-4.5 text-sm font-bold text-[var(--ink)] transition-colors hover:border-[var(--ink)] hover:bg-[var(--bg)] disabled:opacity-60"
      >
        {loading ? (
          <Spinner className="h-3.5 w-3.5 border-[var(--muted)]/30 border-t-[var(--ink)]" />
        ) : (
          <ReceiptIcon className="h-4 w-4 text-[var(--muted)]" />
        )}
        Billing portal
        <ExternalLinkIcon className="h-3.5 w-3.5 text-[var(--muted)]" />
      </button>
    );
  }

  // Razorpay: offer cancellation confirmation if active and not yet set to cancel at period end.
  if (
    isRazorpay &&
    (subscription.status === "active" || subscription.status === "trialing") &&
    !subscription.cancel_at_period_end
  ) {
    return (
      <ConfirmAction
        action={cancelRazorpayAtPeriodEnd}
        title="Cancel subscription?"
        description="Your current plan benefits remain active until the end of this billing cycle, after which your workspace returns to the Free plan."
        confirmLabel="Cancel at period end"
        trigger={
          <button
            type="button"
            className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-full border-[1.5px] border-[var(--line)] bg-white px-4.5 text-sm font-bold text-[var(--ink)] transition-colors hover:border-[var(--danger-border)] hover:bg-[var(--danger-tint-faint)] hover:text-[var(--danger-deep)]"
          >
            <ReceiptIcon className="h-4 w-4 text-[var(--muted)]" />
            Cancel renewal
          </button>
        }
      />
    );
  }

  return null;
}
