import test from "node:test";
import assert from "node:assert/strict";
import {
  extractSharedMediaId,
  extractShortcode,
  hasAllowedTld,
  matchIntent,
  matchOption,
} from "./parse.ts";

test("matchIntent recognizes yes, no, and fallback", () => {
  assert.equal(matchIntent("  YES "), "yes");
  assert.equal(matchIntent("no thanks"), "no");
  assert.equal(matchIntent("tell me more"), "default");
});

test("matchOption matches 1-based number, exact label, and substring", () => {
  const options = [
    { label: "Free guide", target_step_order: 2 },
    { label: "Book a demo", target_step_order: 3 },
  ];
  assert.equal(matchOption("1", options)?.target_step_order, 2);
  assert.equal(matchOption("2️⃣", options)?.target_step_order, 3);
  assert.equal(matchOption("free guide", options)?.target_step_order, 2);
  assert.equal(matchOption("demo", options)?.target_step_order, 3);
  assert.equal(matchOption("x", options), undefined);
});

test("hasAllowedTld accepts valid TLDs and rejects junk", () => {
  assert.equal(hasAllowedTld("user@example.com"), true);
  assert.equal(hasAllowedTld("user@example.in"), true);
  assert.equal(hasAllowedTld("user@example.css"), false);
});

test("extractSharedMediaId and extractShortcode parse attachment payloads", () => {
  assert.equal(extractSharedMediaId({ ig_reel_media_id: "999" }), "999");
  assert.equal(extractSharedMediaId({}), null);
  assert.equal(extractShortcode("https://www.instagram.com/reel/Cxyz123/?igsh=abc"), "Cxyz123");
  assert.equal(extractShortcode("https://cdn.example.com/image.jpg"), null);
});
