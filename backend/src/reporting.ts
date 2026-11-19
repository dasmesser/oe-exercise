import { teamBySlug } from "../../shared/teams.ts";
import { ensureTerminals, toRecord, type TerminalRecord } from "./terminals.ts";

type TerminalRow = {
  slug: string;
  status: "active" | "lost";
  last_report_at: string | null;
};

export type ReportingResult =
  | { ok: true; terminal: TerminalRecord }
  | { ok: false; httpStatus: 404 | 409; error: "unknown_terminal" | "terminal_lost"; terminal: TerminalRecord | null };

/**
 * Records the time of this contact. Does not read or write lost/active.
 * A lost terminal is terminal in V1, so a later report does not refresh its time.
 */
export async function reportingApi(db: D1Database, slug: string, now: Date): Promise<ReportingResult> {
  await ensureTerminals(db);
  const team = teamBySlug(slug);
  if (!team) {
    return { ok: false, httpStatus: 404, error: "unknown_terminal", terminal: null };
  }

  const reportedAt = now.toISOString();
  const updated = await db
    .prepare(
      `UPDATE terminals
       SET last_report_at = ?1
       WHERE slug = ?2 AND status = 'active'
       RETURNING slug, status, last_report_at`,
    )
    .bind(reportedAt, team.slug)
    .all<TerminalRow>();

  const row = updated.results[0];
  if (row) {
    return { ok: true, terminal: toRecord(row) };
  }

  const existing = await db
    .prepare(`SELECT slug, status, last_report_at FROM terminals WHERE slug = ?1`)
    .bind(team.slug)
    .first<TerminalRow>();
  if (existing?.status === "lost") {
    return { ok: false, httpStatus: 409, error: "terminal_lost", terminal: toRecord(existing) };
  }
  return { ok: false, httpStatus: 404, error: "unknown_terminal", terminal: null };
}
