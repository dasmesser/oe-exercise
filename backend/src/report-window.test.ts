import assert from "node:assert/strict";
import test from "node:test";
import { REPORT_WINDOW_MS, reportWindowCutoff } from "./report-window.ts";

test("cutoff is exactly two minutes before now", () => {
  const now = new Date("2026-11-19T12:02:00.000Z");
  assert.equal(REPORT_WINDOW_MS, 120_000);
  assert.equal(reportWindowCutoff(now), "2026-11-19T12:00:00.000Z");
});

test("a report exactly at the cutoff is still inside the window", () => {
  const cutoff = reportWindowCutoff(new Date("2026-11-19T12:02:00.000Z"));
  assert.equal("2026-11-19T12:00:00.000Z" < cutoff, false);
});

test("a report one millisecond past the window is stale", () => {
  const cutoff = reportWindowCutoff(new Date("2026-11-19T12:02:00.000Z"));
  assert.equal("2026-11-19T11:59:59.999Z" < cutoff, true);
});
