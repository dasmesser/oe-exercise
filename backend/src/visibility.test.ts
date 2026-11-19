import assert from "node:assert/strict";
import test from "node:test";
import { hasVisibility, visibilityBit, withVisibility, withoutVisibility } from "./visibility.ts";

test("team bits run from Alpha at 128 down to Hotel at 1", () => {
  assert.equal(visibilityBit("alpha"), 128);
  assert.equal(visibilityBit("bravo"), 64);
  assert.equal(visibilityBit("charlie"), 32);
  assert.equal(visibilityBit("delta"), 16);
  assert.equal(visibilityBit("echo"), 8);
  assert.equal(visibilityBit("foxtrot"), 4);
  assert.equal(visibilityBit("golf"), 2);
  assert.equal(visibilityBit("hotel"), 1);
});

test("granting and denying a team only changes that bit", () => {
  const granted = withVisibility(withVisibility(0, "bravo"), "hotel");
  assert.equal(granted, 65);
  assert.equal(hasVisibility(granted, "bravo"), true);
  assert.equal(hasVisibility(granted, "hotel"), true);
  assert.equal(hasVisibility(granted, "alpha"), false);
  assert.equal(withoutVisibility(granted, "bravo"), 1);
  assert.equal(withVisibility(granted, "bravo"), 65);
});
