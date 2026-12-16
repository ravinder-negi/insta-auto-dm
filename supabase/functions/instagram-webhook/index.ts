import { META_APP_SECRET, VERIFY_TOKEN } from "./config.ts";
import { handleMessagingEvent } from "./flows/engine.ts";
import { verifyMetaSignature } from "./signature.ts";
import { handleCommentChange } from "./triggers/comment.ts";
import type { InstagramWebhookPayload } from "./types.ts";

declare const EdgeRuntime:
  | { waitUntil(promise: Promise<unknown>): void }
  | undefined;

async function processWebhookPayload(payload: InstagramWebhookPayload) {
  for (const entry of payload.entry ?? []) {
    const instagramAccountId = entry?.id;

    for (const change of entry?.changes ?? []) {
      try {
        if (change?.field === "comments") {
          await handleCommentChange(instagramAccountId, change.value, payload);
        } else if (change?.field === "live_comments") {
          await handleCommentChange(
            instagramAccountId,
            change.value,
            payload,
            "live_comment"
          );
        }
      } catch (err) {
        console.error("Error handling webhook change:", err);
      }
    }

    for (const messagingEvent of entry?.messaging ?? []) {
      try {
        await handleMessagingEvent(instagramAccountId, messagingEvent);
      } catch (err) {
        console.error("Error handling webhook messaging event:", err);
      }
    }
  }
}

Deno.serve(async (req) => {
  try {
    // META WEBHOOK VERIFICATION (GET)
    if (req.method === "GET") {
      const url = new URL(req.url);

      const mode = url.searchParams.get("hub.mode");
      const token = url.searchParams.get("hub.verify_token");
      const challenge = url.searchParams.get("hub.challenge");

      if (mode === "subscribe" && token === VERIFY_TOKEN && challenge) {
        return new Response(challenge, { status: 200 });
      }

      return new Response("Forbidden", { status: 403 });
    }

    if (req.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    // VERIFY META SIGNATURE (must run on the raw body, before JSON.parse)
    const rawBody = await req.text();
    const signatureHeader = req.headers.get("x-hub-signature-256");

    if (!(await verifyMetaSignature(rawBody, signatureHeader, META_APP_SECRET))) {
      console.error("Invalid X-Hub-Signature-256, rejecting request");
      return new Response("Forbidden", { status: 403 });
    }

    let payload: InstagramWebhookPayload;

    try {
      payload = JSON.parse(rawBody);
    } catch {
      console.error("Malformed JSON payload");
      return new Response("Bad Request", { status: 400 });
    }

    if (payload.object !== "instagram") {
      return new Response("Ignored", { status: 200 });
    }

    // Ack-first: return 200 immediately after signature + JSON checks, and
    // run DB/Graph API work in the background via EdgeRuntime.waitUntil.
    const work = processWebhookPayload(payload).catch((err) => {
      console.error("Unhandled webhook background error:", err);
    });

    if (typeof EdgeRuntime !== "undefined" && typeof EdgeRuntime.waitUntil === "function") {
      EdgeRuntime.waitUntil(work);
    } else {
      void work;
    }

    return new Response("EVENT_RECEIVED", { status: 200 });
  } catch (error) {
    console.error("Instagram webhook error:", error);
    return new Response("Internal Server Error", { status: 500 });
  }
});
