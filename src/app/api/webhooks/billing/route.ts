import { NextResponse } from "next/server";
import {
  verifyRazorpayWebhookSignature,
  type RazorpayWebhookPayload,
} from "@/lib/billing/razorpay";
import {
  retrieveStripeSubscription,
  verifyStripeWebhookSignature,
  type StripeEvent,
  type StripeSubscription,
} from "@/lib/billing/stripe";
import {
  hasProcessedWebhookEvent,
  recordWebhookEvent,
  syncFromRazorpaySubscription,
  syncFromStripeSubscription,
  updateSubscriptionStatusByProviderId,
} from "@/lib/billing/subscriptions";

async function handleStripeEvent(event: StripeEvent) {
  const obj = event.data.object;

  switch (event.type) {
    case "checkout.session.completed": {
      const mode = typeof obj.mode === "string" ? obj.mode : null;
      const subscriptionId =
        typeof obj.subscription === "string"
          ? obj.subscription
          : obj.subscription && typeof obj.subscription === "object"
            ? ((obj.subscription as { id?: string }).id ?? null)
            : null;

      if (mode !== "subscription" || !subscriptionId) {
        return;
      }

      const metadata =
        obj.metadata && typeof obj.metadata === "object"
          ? (obj.metadata as Record<string, string>)
          : undefined;
      const clientReferenceId =
        typeof obj.client_reference_id === "string" ? obj.client_reference_id : null;

      const subscription = await retrieveStripeSubscription(subscriptionId);
      await syncFromStripeSubscription(subscription, {
        userId: metadata?.user_id ?? clientReferenceId,
        planId: metadata?.plan_id ?? null,
        billingCycle: metadata?.billing_cycle ?? null,
      });
      return;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      await syncFromStripeSubscription(obj as unknown as StripeSubscription);
      return;
    }

    case "invoice.paid":
    case "invoice.payment_succeeded":
    case "invoice.payment_failed": {
      const subscriptionId =
        typeof obj.subscription === "string"
          ? obj.subscription
          : obj.subscription && typeof obj.subscription === "object"
            ? ((obj.subscription as { id?: string }).id ?? null)
            : null;
      if (!subscriptionId) return;

      try {
        const subscription = await retrieveStripeSubscription(subscriptionId);
        await syncFromStripeSubscription(subscription);
      } catch (err) {
        if (event.type === "invoice.payment_failed") {
          await updateSubscriptionStatusByProviderId(subscriptionId, "past_due");
          return;
        }
        throw err;
      }
      return;
    }

    default:
      return;
  }
}

async function handleRazorpayEvent(payload: RazorpayWebhookPayload) {
  const subEntity = payload.payload?.subscription?.entity;
  if (!subEntity) return;

  switch (payload.event) {
    case "subscription.authenticated":
    case "subscription.activated":
    case "subscription.charged":
    case "subscription.pending":
    case "subscription.halted":
    case "subscription.cancelled":
    case "subscription.completed": {
      await syncFromRazorpaySubscription(subEntity);
      return;
    }
    default:
      return;
  }
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const stripeSignature = request.headers.get("stripe-signature");
  const razorpaySignature = request.headers.get("x-razorpay-signature");

  if (stripeSignature) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!secret) {
      console.error("[POST /api/webhooks/billing] STRIPE_WEBHOOK_SECRET is not configured.");
      return NextResponse.json(
        { error: "Stripe webhook secret is not configured." },
        { status: 500 }
      );
    }

    const event = verifyStripeWebhookSignature(rawBody, stripeSignature, secret);
    if (!event) {
      return NextResponse.json({ error: "Invalid Stripe webhook signature." }, { status: 400 });
    }

    try {
      if (await hasProcessedWebhookEvent(event.id)) {
        return NextResponse.json({ received: true, duplicate: true });
      }

      await handleStripeEvent(event);
      await recordWebhookEvent(event.id, "stripe", event.type);
      return NextResponse.json({ received: true });
    } catch (err) {
      console.error("[POST /api/webhooks/billing] Stripe processing error:", err);
      return NextResponse.json(
        { error: "Failed to process Stripe webhook." },
        { status: 500 }
      );
    }
  }

  if (razorpaySignature) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!secret) {
      console.error("[POST /api/webhooks/billing] RAZORPAY_WEBHOOK_SECRET is not configured.");
      return NextResponse.json(
        { error: "Razorpay webhook secret is not configured." },
        { status: 500 }
      );
    }

    const payload = verifyRazorpayWebhookSignature(rawBody, razorpaySignature, secret);
    if (!payload) {
      return NextResponse.json(
        { error: "Invalid Razorpay webhook signature." },
        { status: 400 }
      );
    }

    try {
      const eventId = request.headers.get("x-razorpay-event-id")?.trim();
      if (eventId && (await hasProcessedWebhookEvent(eventId))) {
        return NextResponse.json({ received: true, duplicate: true });
      }

      await handleRazorpayEvent(payload);
      if (eventId) {
        await recordWebhookEvent(eventId, "razorpay", payload.event);
      }
      return NextResponse.json({ received: true });
    } catch (err) {
      console.error("[POST /api/webhooks/billing] Razorpay processing error:", err);
      return NextResponse.json(
        { error: "Failed to process Razorpay webhook." },
        { status: 500 }
      );
    }
  }

  return NextResponse.json(
    { error: "Missing webhook signature header." },
    { status: 400 }
  );
}
