import assert from "node:assert/strict";
import test from "node:test";
import { interpretCoordinate } from "./coordinates.ts";

test("coordinates below 0 are stored as 0", () => {
  assert.equal(interpretCoordinate(-0.1), 0);
  assert.equal(interpretCoordinate(-40), 0);
});

test("100 is stored as 100 and values above 100 are stored as 100", () => {
  assert.equal(interpretCoordinate(100), 100);
  assert.equal(interpretCoordinate(100.1), 100);
  assert.equal(interpretCoordinate(250), 100);
});

test("a finite number inside the range is kept", () => {
  assert.equal(interpretCoordinate(0), 0);
  assert.equal(interpretCoordinate(12.5), 12.5);
});

test("non-numbers are rejected", () => {
  assert.equal(interpretCoordinate("12"), undefined);
  assert.equal(interpretCoordinate(Number.NaN), undefined);
  assert.equal(interpretCoordinate(Number.POSITIVE_INFINITY), undefined);
  assert.equal(interpretCoordinate(null), undefined);
});
