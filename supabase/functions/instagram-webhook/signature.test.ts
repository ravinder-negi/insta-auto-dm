import test from "node:test";
import assert from "node:assert/strict";
import { timingSafeEqual, verifyMetaSignature } from "./signature.ts";

test("timingSafeEqual matches identical strings and rejects mismatches", () => {
  assert.equal(timingSafeEqual("abc123", "abc123"), true);
  assert.equal(timingSafeEqual("abc123", "abc124"), false);
  assert.equal(timingSafeEqual("abc123", "abc12"), false);
});

test("verifyMetaSignature verifies valid sha256 HMAC and rejects tampered body/secret", async () => {
  const secret = "test-app-secret";
  const body = JSON.stringify({ object: "instagram", entry: [{ id: "123" }] });

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const bytes = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const hex = Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  assert.equal(await verifyMetaSignature(body, `sha256=${hex}`, secret), true);
  assert.equal(await verifyMetaSignature(body + " ", `sha256=${hex}`, secret), false);
  assert.equal(await verifyMetaSignature(body, `sha256=${hex}`, "wrong-secret"), false);
  assert.equal(await verifyMetaSignature(body, "invalid-header", secret), false);
  assert.equal(await verifyMetaSignature(body, null, secret), false);
});
