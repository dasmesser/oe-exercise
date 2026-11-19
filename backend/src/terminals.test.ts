import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Miniflare } from "miniflare";
import { queryingApi } from "./querying.ts";
import { reportingApi } from "./reporting.ts";
import { ensureTerminals } from "./terminals.ts";

let mf: Miniflare;
let db: Awaited<ReturnType<Miniflare["getD1Database"]>>;

before(async () => {
  mf = new Miniflare({
    modules: true,
    script: "export default { async fetch() { return new Response(null); } }",
    d1Databases: ["DB"],
    d1Persist: false,
    compatibilityDate: "2026-07-15",
  });
  db = await mf.getD1Database("DB");
  await ensureTerminals(db);
});

after(async () => {
  await mf.dispose();
});

async function resetTerminals(): Promise<void> {
  await db.prepare("UPDATE terminals SET status = 'active', last_report_at = NULL").run();
}

async function readTerminal(slug: string): Promise<{ status: string; last_report_at: string | null }> {
  const row = await db
    .prepare("SELECT status, last_report_at FROM terminals WHERE slug = ?1")
    .bind(slug)
    .first<{ status: string; last_report_at: string | null }>();
  assert.ok(row, `expected a row for ${slug}`);
  return row;
}

test("reporting updates the stored last contact time for that team", async () => {
  await resetTerminals();
  const firstAt = new Date("2026-11-19T12:00:00.000Z");
  const secondAt = new Date("2026-11-19T12:00:30.000Z");

  const first = await reportingApi(db, "alpha", firstAt);
  assert.equal(first.ok, true);
  assert.deepEqual(await readTerminal("alpha"), {
    status: "active",
    last_report_at: "2026-11-19T12:00:00.000Z",
  });

  const second = await reportingApi(db, "alpha", secondAt);
  assert.equal(second.ok, true);
  assert.deepEqual(await readTerminal("alpha"), {
    status: "active",
    last_report_at: "2026-11-19T12:00:30.000Z",
  });
  assert.deepEqual(await readTerminal("bravo"), {
    status: "active",
    last_report_at: null,
  });
});

test("querying declares a terminal lost after more than two minutes without a report", async () => {
  await resetTerminals();
  await reportingApi(db, "alpha", new Date("2026-11-19T12:00:00.000Z"));
  await reportingApi(db, "bravo", new Date("2026-11-19T12:00:30.000Z"));

  const atTwoMinutes = await queryingApi(db, new Date("2026-11-19T12:02:00.000Z"));
  assert.deepEqual(atTwoMinutes.declaredLost, []);
  assert.equal((await readTerminal("alpha")).status, "active");

  const pastTwoMinutes = await queryingApi(db, new Date("2026-11-19T12:02:00.001Z"));
  assert.deepEqual(pastTwoMinutes.declaredLost, ["alpha"]);
  assert.deepEqual(await readTerminal("alpha"), {
    status: "lost",
    last_report_at: "2026-11-19T12:00:00.000Z",
  });
  assert.deepEqual(await readTerminal("bravo"), {
    status: "active",
    last_report_at: "2026-11-19T12:00:30.000Z",
  });

  const again = await queryingApi(db, new Date("2026-11-19T12:02:00.001Z"));
  assert.deepEqual(again.declaredLost, []);
  assert.equal((await readTerminal("alpha")).status, "lost");
  assert.equal((await readTerminal("bravo")).status, "active");
});
