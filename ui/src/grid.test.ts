import assert from "node:assert/strict";
import test from "node:test";
import { GRID_SIZE, coordinateToCell } from "./grid.ts";

test("report coordinates scale onto the 50 by 50 grid", () => {
  assert.equal(GRID_SIZE, 50);
  assert.equal(coordinateToCell(0), 0);
  assert.equal(coordinateToCell(100), 49);
  assert.equal(coordinateToCell(50), 25);
  assert.equal(coordinateToCell(-10), 0);
  assert.equal(coordinateToCell(140), 49);
});
