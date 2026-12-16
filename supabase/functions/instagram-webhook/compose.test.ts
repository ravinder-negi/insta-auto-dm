import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CARD_TITLE,
  cardCopy,
  collapseToSingleMessage,
  scheduledMessagePayloads,
  withCommenterMention,
  withOptionsList,
} from "./compose.ts";

test("cardCopy fits short message into title without separate text", () => {
  const res = cardCopy("Here is your link!", "Fallback");
  assert.deepEqual(res, {
    title: "Here is your link!",
    subtitle: null,
    sendTextSeparately: false,
  });
});

test("cardCopy splits medium message across title and subtitle on whitespace", () => {
  const msg = "Thanks for commenting on our post! Grab your free guide using the button below right now.";
  const res = cardCopy(msg, "Fallback");
  assert.equal(res.sendTextSeparately, false);
  assert.ok(res.title.length <= 80);
  assert.ok(res.subtitle && res.subtitle.length <= 80);
});

test("cardCopy sends long message separately and uses fallback card title", () => {
  const msg = "A".repeat(200);
  const res = cardCopy(msg, null);
  assert.deepEqual(res, {
    title: DEFAULT_CARD_TITLE,
    subtitle: null,
    sendTextSeparately: true,
  });
});

test("collapseToSingleMessage converts long button DM into plain text with links", () => {
  const res = collapseToSingleMessage({
    text: "A".repeat(200),
    buttons: [{ label: "Get Guide", url: "https://example.com/guide" }],
    attachmentUrl: "https://example.com/img.png",
    attachmentType: "image",
  });
  assert.equal(res.buttons.length, 0);
  assert.equal(res.attachmentUrl, null);
  assert.ok(res.text.includes("Get Guide: https://example.com/guide"));
});

test("scheduledMessagePayloads builds single template payload for short button DM", () => {
  const payloads = scheduledMessagePayloads({
    text: "Click below",
    buttons: [{ label: "Open", url: "https://example.com" }],
    cardTitle: "Title",
    attachmentUrl: null,
    attachmentType: null,
    singleMessage: true,
  });
  assert.equal(payloads.length, 1);
  assert.ok("attachment" in payloads[0]);
});

test("withCommenterMention prepends @username once", () => {
  assert.equal(withCommenterMention("Sent!", "ravi"), "@ravi Sent!");
  assert.equal(withCommenterMention("Hey @ravi!", "ravi"), "Hey @ravi!");
  assert.equal(withCommenterMention("Sent!", undefined), "Sent!");
});

test("withOptionsList appends numbered options within 1000 chars", () => {
  const out = withOptionsList("Pick one:", [
    { label: "Guide", target_step_order: 2 },
    { label: "Demo", target_step_order: 3 },
  ]);
  assert.equal(out, "Pick one:\n\n1. Guide\n2. Demo");
});
