import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Miniflare } from "miniflare";
import { handleTerminalApi } from "./http.ts";
import { permissionsApi } from "./permissions.ts";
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

async function reset(): Promise<void> {
  await db.prepare("UPDATE terminals SET status = 'active', visibility = 0").run();
  await db.prepare("DELETE FROM access_history").run();
}

async function visibilityOf(slug: string): Promise<number> {
  const row = await db.prepare("SELECT visibility FROM terminals WHERE slug = ?1").bind(slug).first<{ visibility: number }>();
  assert.ok(row);
  return row.visibility;
}

async function history(): Promise<Array<{ operation: string; viewer: string; target: string; performed_at: string }>> {
  const { results } = await db
    .prepare("SELECT operation, viewer, target, performed_at FROM access_history ORDER BY id")
    .all<{ operation: string; viewer: string; target: string; performed_at: string }>();
  return results;
}

async function post(body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const request = new Request("http://example.com/api/v1/permissions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const response = await handleTerminalApi(request, { DB: db } as Env, new URL(request.url));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

test("a grant stores the target bit and an access history row", async () => {
  await reset();
  const at = new Date("2026-11-19T12:00:00.000Z");
  const granted = await permissionsApi(db, at, { Grant: "Alpha", VisibilityOn: "Bravo" });
  assert.equal(granted.ok, true);
  if (!granted.ok) {
    return;
  }
  assert.equal(granted.visibility, 64);
  assert.equal(await visibilityOf("alpha"), 64);
  assert.equal(await visibilityOf("bravo"), 0);
  assert.deepEqual(await history(), [
    { operation: "grant", viewer: "alpha", target: "bravo", performed_at: at.toISOString() },
  ]);

  const again = await permissionsApi(db, new Date("2026-11-19T12:05:00.000Z"), { Grant: "alpha", VisibilityOn: "bravo" });
  assert.equal(again.ok, true);
  assert.equal(await visibilityOf("alpha"), 64);
  assert.equal((await history()).length, 2);
});

test("deny turns that team bit off and records the operation", async () => {
  await reset();
  await permissionsApi(db, new Date("2026-11-19T12:00:00.000Z"), { Grant: "Alpha", VisibilityOn: "Bravo" });
  await permissionsApi(db, new Date("2026-11-19T12:00:00.000Z"), { Grant: "Alpha", VisibilityOn: "Hotel" });
  const denied = await permissionsApi(db, new Date("2026-11-19T12:10:00.000Z"), { Deny: "Alpha", VisibilityOn: "Bravo" });
  assert.equal(denied.ok, true);
  assert.equal(await visibilityOf("alpha"), 1);
  const rows = await history();
  assert.equal(rows.at(-1)?.operation, "deny");
  assert.equal(rows.at(-1)?.viewer, "alpha");
  assert.equal(rows.at(-1)?.target, "bravo");
});

test("denying a team visibility of itself returns 400 and writes nothing", async () => {
  await reset();
  await permissionsApi(db, new Date("2026-11-19T12:00:00.000Z"), { Grant: "Alpha", VisibilityOn: "Bravo" });
  const response = await post({ Deny: "Alpha", VisibilityOn: "Alpha" });
  assert.equal(response.status, 400);
  assert.equal(response.body.error, "deny_self");
  assert.equal(await visibilityOf("alpha"), 64);
  assert.equal((await history()).length, 1);
});

test("a body that is not a single grant or deny is rejected", async () => {
  await reset();
  const both = await post({ Grant: "Alpha", Deny: "Alpha", VisibilityOn: "Bravo" });
  const missing = await post({ Grant: "Alpha" });
  assert.equal(both.status, 400);
  assert.equal(missing.status, 400);
  assert.equal(await visibilityOf("alpha"), 0);
  assert.equal((await history()).length, 0);
});

test("an unknown team and a grant for a lost terminal do not change permissions", async () => {
  await reset();
  const unknown = await post({ Grant: "Alpha", VisibilityOn: "Zulu" });
  assert.equal(unknown.status, 404);

  await db.prepare("UPDATE terminals SET status = 'lost' WHERE slug = 'bravo'").run();
  const lost = await post({ Grant: "Alpha", VisibilityOn: "Bravo" });
  assert.equal(lost.status, 409);
  assert.equal(lost.body.error, "terminal_lost");
  assert.equal(await visibilityOf("alpha"), 0);
  assert.equal((await history()).length, 0);
});
