import test from "node:test";
import assert from "node:assert/strict";
import { eligibleGrant, voiceDecision } from "../src/voice.ts";
const offer = {
  version: "tts-1",
  enabled: true,
  revision: null,
  hash: "terms",
  language: "ig",
  snapshot: "list",
};
test("only new paid audio can carry the active grant", () => {
  const active = { ...offer, action: "grant", grantId: "current" };
  assert.equal(eligibleGrant(active, "audio", 500), "current");
  for (const state of [
    null,
    offer,
    { ...active, enabled: false },
    { ...active, action: "withdraw" },
    { ...active, version: "future" },
  ])
    assert.equal(eligibleGrant(state, "audio", 500), undefined);
  assert.equal(eligibleGrant(active, "video", 500), undefined);
  assert.equal(eligibleGrant(active, "audio", 0), undefined);
});
test("earlier audio requires a separate choice bound to the preview", () => {
  assert.throws(() => voiceDecision(offer, "grant", false, true));
  assert.equal(voiceDecision(offer, "grant", true, false).earlier, false);
  const earlier = voiceDecision(offer, "grant", true, true);
  assert.equal(earlier.earlier, true);
  assert.equal(earlier.snapshot, "list");
  assert.equal(
    voiceDecision({ ...offer, enabled: false }, "withdraw", false, true)
      .accepted,
    undefined,
  );
});
