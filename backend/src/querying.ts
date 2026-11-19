import { TEAMS, type TeamSlug } from "../../shared/teams.ts";
import { reportWindowCutoff } from "./report-window.ts";
import { ensureTerminals, listTerminals, type TerminalRecord } from "./terminals.ts";
import { hasVisibility, withoutVisibility } from "./visibility.ts";

export type QueryingResult = {
  evaluatedAt: string;
  declaredLost: string[];
  terminals: TerminalRecord[];
};

/**
 * Declares active terminals lost when their last report is older than two minutes.
 * Does not write last_report_at or position, and does not return a lost terminal to active.
 * A team declared lost loses every visibility it held and every visibility other teams held on it.
 * A terminal that has never reported stays active: the two-minute window starts at its last report.
 */
export async function queryingApi(db: D1Database, now: Date): Promise<QueryingResult> {
  await ensureTerminals(db);
  const cutoff = reportWindowCutoff(now);
  const declared = await db
    .prepare(
      `UPDATE terminals
       SET status = 'lost'
       WHERE status = 'active'
         AND last_report_at IS NOT NULL
         AND last_report_at < ?1
       RETURNING slug`,
    )
    .bind(cutoff)
    .all<{ slug: string }>();

  const declaredSlugs = new Set(declared.results.map((row) => row.slug));
  await removeVisibilityForLostTeams(db, [...declaredSlugs], now.toISOString());
  const terminals = await listTerminals(db);
  return {
    evaluatedAt: now.toISOString(),
    declaredLost: terminals.filter((terminal) => declaredSlugs.has(terminal.slug)).map((terminal) => terminal.slug),
    terminals,
  };
}

async function removeVisibilityForLostTeams(db: D1Database, lostSlugs: string[], performedAt: string): Promise<void> {
  if (lostSlugs.length === 0) {
    return;
  }
  const lost = new Set(lostSlugs);
  const { results } = await db
    .prepare(`SELECT slug, visibility FROM terminals`)
    .all<{ slug: string; visibility: number }>();
  const statements = [];
  for (const row of results) {
    const original = row.visibility ?? 0;
    let mask = original;
    if (lost.has(row.slug)) {
      for (const team of TEAMS) {
        if (team.slug !== row.slug && hasVisibility(original, team.slug)) {
          statements.push(lostHistory(db, row.slug, team.slug, performedAt));
        }
      }
      mask = 0;
    } else {
      for (const lostSlug of lostSlugs) {
        if (hasVisibility(original, lostSlug as TeamSlug)) {
          statements.push(lostHistory(db, row.slug, lostSlug, performedAt));
          mask = withoutVisibility(mask, lostSlug as TeamSlug);
        }
      }
    }
    if (mask !== original) {
      statements.push(db.prepare(`UPDATE terminals SET visibility = ?1 WHERE slug = ?2`).bind(mask, row.slug));
    }
  }
  if (statements.length > 0) {
    await db.batch(statements);
  }
}

function lostHistory(db: D1Database, viewer: string, target: string, performedAt: string): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO access_history (operation, viewer, target, performed_at)
       VALUES ('lost', ?1, ?2, ?3)`,
    )
    .bind(viewer, target, performedAt);
}
