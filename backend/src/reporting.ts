import { teamBySlug } from "../../shared/teams.ts";
import { interpretCoordinate } from "./coordinates.ts";
import { ensureTerminals, toRecord, type TerminalRecord } from "./terminals.ts";

type TerminalRow = {
  slug: string;
  status: "active" | "lost";
  last_report_at: string | null;
  x: number | null;
  y: number | null;
  visibility: number;
};

export type ReportingResult =
  | { ok: true; terminal: TerminalRecord }
  | {
      ok: false;
      httpStatus: 400 | 404 | 409;
      error: "invalid_coordinates" | "unknown_terminal" | "terminal_lost";
      terminal: TerminalRecord | null;
    };

/**
 * Records this contact's time and position. Does not change lost/active.
 * A lost terminal is terminal in V1, so a later report does not refresh its time or position.
 * Coordinates below 0 are stored as 0, and coordinates above 100 are stored as 100.
 */
export async function reportingApi(
  db: D1Database,
  slug: string,
  now: Date,
  input: { x: unknown; y: unknown },
): Promise<ReportingResult> {
  await ensureTerminals(db);
  const team = teamBySlug(slug);
  if (!team) {
    return { ok: false, httpStatus: 404, error: "unknown_terminal", terminal: null };
  }

  const x = interpretCoordinate(input.x);
  const y = interpretCoordinate(input.y);
  if (x === undefined || y === undefined) {
    return { ok: false, httpStatus: 400, error: "invalid_coordinates", terminal: null };
  }

  const reportedAt = now.toISOString();
  const updated = await db
    .prepare(
      `UPDATE terminals
       SET last_report_at = ?1, x = ?2, y = ?3
       WHERE slug = ?4 AND status = 'active'
       RETURNING slug, status, last_report_at, x, y, visibility`,
    )
    .bind(reportedAt, x, y, team.slug)
    .all<TerminalRow>();

  const row = updated.results[0];
  if (row) {
    return { ok: true, terminal: toRecord(row) };
  }

  const existing = await db
    .prepare(`SELECT slug, status, last_report_at, x, y, visibility FROM terminals WHERE slug = ?1`)
    .bind(team.slug)
    .first<TerminalRow>();
  if (existing?.status === "lost") {
    return { ok: false, httpStatus: 409, error: "terminal_lost", terminal: toRecord(existing) };
  }
  return { ok: false, httpStatus: 404, error: "unknown_terminal", terminal: null };
}
