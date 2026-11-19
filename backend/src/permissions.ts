import { teamByName, type Team } from "../../shared/teams.ts";
import { ensureTerminals } from "./terminals.ts";
import { withVisibility, withoutVisibility } from "./visibility.ts";

export type PermissionResult =
  | {
      ok: true;
      operation: "grant" | "deny";
      viewer: string;
      target: string;
      visibility: number;
      performedAt: string;
    }
  | {
      ok: false;
      httpStatus: 400 | 404 | 409;
      error: "invalid_body" | "unknown_team" | "deny_self" | "grant_self" | "terminal_lost";
    };

type PermissionRequest = {
  operation: "grant" | "deny";
  viewer: Team;
  target: Team;
};

/**
 * Turns one team’s visibility on or off and appends that operation to access_history.
 * Denying a team visibility of itself changes nothing and returns 400.
 * Granting the same visibility again is stored again and leaves the bit set.
 */
export async function permissionsApi(db: D1Database, now: Date, body: unknown): Promise<PermissionResult> {
  const parsed = parsePermissionBody(body);
  if (!parsed.ok) {
    return parsed;
  }
  if (parsed.request.viewer.slug === parsed.request.target.slug) {
    return {
      ok: false,
      httpStatus: 400,
      error: parsed.request.operation === "deny" ? "deny_self" : "grant_self",
    };
  }

  await ensureTerminals(db);
  const { operation, viewer, target } = parsed.request;
  const viewerRow = await db
    .prepare(`SELECT status, visibility FROM terminals WHERE slug = ?1`)
    .bind(viewer.slug)
    .first<{ status: "active" | "lost"; visibility: number }>();
  const targetRow = await db
    .prepare(`SELECT status FROM terminals WHERE slug = ?1`)
    .bind(target.slug)
    .first<{ status: "active" | "lost" }>();
  if (!viewerRow || !targetRow) {
    return { ok: false, httpStatus: 404, error: "unknown_team" };
  }
  if (operation === "grant" && (viewerRow.status === "lost" || targetRow.status === "lost")) {
    return { ok: false, httpStatus: 409, error: "terminal_lost" };
  }

  const visibility = operation === "grant"
    ? withVisibility(viewerRow.visibility, target.slug)
    : withoutVisibility(viewerRow.visibility, target.slug);
  const performedAt = now.toISOString();
  await db.batch([
    db.prepare(`UPDATE terminals SET visibility = ?1 WHERE slug = ?2`).bind(visibility, viewer.slug),
    db.prepare(
      `INSERT INTO access_history (operation, viewer, target, performed_at)
       VALUES (?1, ?2, ?3, ?4)`,
    ).bind(operation, viewer.slug, target.slug, performedAt),
  ]);

  return {
    ok: true,
    operation,
    viewer: viewer.name,
    target: target.name,
    visibility,
    performedAt,
  };
}

function parsePermissionBody(
  body: unknown,
): { ok: true; request: PermissionRequest } | { ok: false; httpStatus: 400 | 404; error: "invalid_body" | "unknown_team" } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, httpStatus: 400, error: "invalid_body" };
  }
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  const hasGrant = Object.hasOwn(record, "Grant");
  const hasDeny = Object.hasOwn(record, "Deny");
  if (hasGrant === hasDeny || !Object.hasOwn(record, "VisibilityOn")) {
    return { ok: false, httpStatus: 400, error: "invalid_body" };
  }
  if (keys.some((key) => key !== "Grant" && key !== "Deny" && key !== "VisibilityOn")) {
    return { ok: false, httpStatus: 400, error: "invalid_body" };
  }
  const viewerName = hasGrant ? record.Grant : record.Deny;
  const targetName = record.VisibilityOn;
  if (typeof viewerName !== "string" || typeof targetName !== "string") {
    return { ok: false, httpStatus: 400, error: "invalid_body" };
  }
  const viewer = teamByName(viewerName);
  const target = teamByName(targetName);
  if (!viewer || !target) {
    return { ok: false, httpStatus: 404, error: "unknown_team" };
  }
  return { ok: true, request: { operation: hasGrant ? "grant" : "deny", viewer, target } };
}
