import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Miniflare } from "miniflare";
import { handleTerminalApi } from "./http.ts";
import { queryingApi } from "./querying.ts";
import { reportingApi } from "./reporting.ts";
import { ensureTerminals, resetTerminals as clearStoredTerminals } from "./terminals.ts";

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
  await db.prepare("UPDATE terminals SET status = 'active', last_report_at = NULL, x = NULL, y = NULL, visibility = 0").run();
  await db.prepare("DELETE FROM access_history").run();
}

async function readTerminal(slug: string): Promise<{ status: string; last_report_at: string | null }> {
  const row = await db
    .prepare("SELECT status, last_report_at FROM terminals WHERE slug = ?1")
    .bind(slug)
    .first<{ status: string; last_report_at: string | null }>();
  assert.ok(row, `expected a row for ${slug}`);
  return row;
}

test("reset returns every terminal to a fresh active row and deletes access history", async () => {
  await resetTerminals();
  await reportingApi(db, "alpha", new Date("2026-11-19T12:00:00.000Z"), { x: 4, y: 5 });
  await db.prepare("UPDATE terminals SET status = 'lost', visibility = 64 WHERE slug = 'alpha'").run();
  await db.prepare(
    "INSERT INTO access_history (operation, viewer, target, performed_at) VALUES ('grant', 'alpha', 'bravo', '2026-11-19T12:00:00.000Z')",
  ).run();

  await clearStoredTerminals(db);

  const row = await readTerminal("alpha");
  assert.deepEqual(
    { status: row.status, last_report_at: row.last_report_at },
    { status: "active", last_report_at: null },
  );
  const position = await readPosition("alpha");
  assert.deepEqual(position, { x: null, y: null, last_report_at: null });
  const visibility = await db.prepare("SELECT visibility FROM terminals WHERE slug = 'alpha'").first<{ visibility: number }>();
  assert.equal(visibility?.visibility, 0);
  const history = await db.prepare("SELECT COUNT(*) AS count FROM access_history").first<{ count: number }>();
  assert.equal(history?.count, 0);
});

test("reporting updates the stored last contact time for that team", async () => {
  await resetTerminals();
  const firstAt = new Date("2026-11-19T12:00:00.000Z");
  const secondAt = new Date("2026-11-19T12:00:30.000Z");

  const first = await reportingApi(db, "alpha", firstAt, { x: 1, y: 1 });
  assert.equal(first.ok, true);
  assert.deepEqual(await readTerminal("alpha"), {
    status: "active",
    last_report_at: "2026-11-19T12:00:00.000Z",
  });

  const second = await reportingApi(db, "alpha", secondAt, { x: 1, y: 1 });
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
  await reportingApi(db, "alpha", new Date("2026-11-19T12:00:00.000Z"), { x: 4, y: 5 });
  await reportingApi(db, "bravo", new Date("2026-11-19T12:00:30.000Z"), { x: 6, y: 7 });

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

async function postApi(path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const request = new Request(`http://example.com${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const response = await handleTerminalApi(request, { DB: db } as Env, new URL(request.url));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

async function readPosition(slug: string): Promise<{ x: number | null; y: number | null; last_report_at: string | null }> {
  const row = await db
    .prepare("SELECT x, y, last_report_at FROM terminals WHERE slug = ?1")
    .bind(slug)
    .first<{ x: number | null; y: number | null; last_report_at: string | null }>();
  assert.ok(row, `expected a row for ${slug}`);
  return row;
}

test("a reporting POST stores the interpreted coordinates in the database", async () => {
  await resetTerminals();
  const before = await readPosition("alpha");

  const rejected = await postApi("/api/v1/reporting/alpha", { x: "12", y: 20 });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.body.error, "invalid_coordinates");
  assert.deepEqual(await readPosition("alpha"), before);

  const stored = await postApi("/api/v1/reporting/alpha", { x: -8, y: 100 });
  assert.equal(stored.status, 200);
  const clamped = await readPosition("alpha");
  assert.deepEqual({ x: clamped.x, y: clamped.y }, { x: 0, y: 100 });
  assert.equal(typeof clamped.last_report_at, "string");

  const replaced = await postApi("/api/v1/reporting/alpha", { x: 140, y: 12.5 });
  assert.equal(replaced.status, 200);
  const after = await readPosition("alpha");
  assert.deepEqual({ x: after.x, y: after.y }, { x: 100, y: 12.5 });
  assert.notEqual(after.last_report_at, null);
  assert.deepEqual(await readPosition("bravo"), { x: null, y: null, last_report_at: null });
});

test("querying returns one team's coordinates or every team for Command", async () => {
  await resetTerminals();
  await reportingApi(db, "alpha", new Date("2026-11-19T12:00:00.000Z"), { x: -3, y: 150 });
  await reportingApi(db, "bravo", new Date("2026-11-19T12:00:30.000Z"), { x: 100, y: 8 });

  const alpha = await postApi("/api/v1/querying", { team: "Alpha" });
  assert.equal(alpha.status, 200);
  assert.equal(alpha.body.team, "Alpha");
  assert.deepEqual(alpha.body.locations, { Alpha: { x: 0, y: 100 } });
  assert.deepEqual(await readPosition("alpha"), {
    x: 0,
    y: 100,
    last_report_at: "2026-11-19T12:00:00.000Z",
  });

  const command = await postApi("/api/v1/querying", { team: "Command" });
  assert.equal(command.status, 200);
  const locations = command.body.locations as Record<string, { x: number | null; y: number | null }>;
  assert.deepEqual(locations.Alpha, { x: 0, y: 100 });
  assert.deepEqual(locations.Bravo, { x: 100, y: 8 });
  assert.deepEqual(locations.Charlie, { x: null, y: null });
  assert.equal(Object.keys(locations).length, 8);

  const missing = await postApi("/api/v1/querying", { team: "Zulu" });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error, "unknown_team");

  const empty = await postApi("/api/v1/querying", {});
  assert.equal(empty.status, 400);
  assert.equal(empty.body.error, "invalid_body");
});

test("querying returns the caller and every team that caller can see", async () => {
  await resetTerminals();
  const recent = new Date(Date.now() - 30_000);
  await reportingApi(db, "alpha", recent, { x: 1, y: 2 });
  await reportingApi(db, "bravo", recent, { x: 3, y: 4 });
  await reportingApi(db, "charlie", recent, { x: 5, y: 6 });
  const grant = await postApi("/api/v1/permissions", { Grant: "Alpha", VisibilityOn: "Bravo" });
  assert.equal(grant.status, 200);

  const alpha = await postApi("/api/v1/querying", { team: "Alpha" });
  assert.equal(alpha.status, 200);
  assert.deepEqual(alpha.body.locations, {
    Alpha: { x: 1, y: 2 },
    Bravo: { x: 3, y: 4 },
  });

  const bravo = await postApi("/api/v1/querying", { team: "Bravo" });
  assert.deepEqual(bravo.body.locations, { Bravo: { x: 3, y: 4 } });
});

test("a team declared lost drops visibility in both directions and keeps unrelated grants", async () => {
  await resetTerminals();
  const now = new Date();
  await reportingApi(db, "alpha", new Date(now.getTime() - 121_000), { x: 1, y: 2 });
  await reportingApi(db, "bravo", new Date(now.getTime() - 30_000), { x: 3, y: 4 });
  await reportingApi(db, "charlie", new Date(now.getTime() - 30_000), { x: 5, y: 6 });
  await postApi("/api/v1/permissions", { Grant: "Alpha", VisibilityOn: "Hotel" });
  await postApi("/api/v1/permissions", { Grant: "Bravo", VisibilityOn: "Alpha" });
  await postApi("/api/v1/permissions", { Grant: "Bravo", VisibilityOn: "Charlie" });

  const declared = await queryingApi(db, now);
  assert.deepEqual(declared.declaredLost, ["alpha"]);

  const bravo = await postApi("/api/v1/querying", { team: "Bravo" });
  assert.deepEqual(bravo.body.locations, {
    Bravo: { x: 3, y: 4 },
    Charlie: { x: 5, y: 6 },
  });
  assert.deepEqual(bravo.body.lost, ["Alpha"]);
  const alpha = await postApi("/api/v1/querying", { team: "Alpha" });
  assert.deepEqual(alpha.body.locations, { Alpha: { x: 1, y: 2 } });
  const command = await postApi("/api/v1/querying", { team: "Command" });
  assert.equal(Object.hasOwn(command.body.locations as object, "Alpha"), false);
  assert.deepEqual(command.body.lost, ["Alpha"]);

  const bravoRow = await db.prepare("SELECT visibility FROM terminals WHERE slug = 'bravo'").first<{ visibility: number }>();
  assert.equal(bravoRow?.visibility, 32);
  const { results } = await db
    .prepare("SELECT viewer, target FROM access_history WHERE operation = 'lost' ORDER BY viewer, target")
    .all<{ viewer: string; target: string }>();
  assert.deepEqual(results, [
    { viewer: "alpha", target: "hotel" },
    { viewer: "bravo", target: "alpha" },
  ]);
});
