import { ensureTerminals, listTerminals, type TerminalRecord } from "./terminals.ts";
import { reportWindowCutoff } from "./report-window.ts";

export type QueryingResult = {
  evaluatedAt: string;
  declaredLost: string[];
  terminals: TerminalRecord[];
};

/**
 * Declares active terminals lost when their last report is older than two minutes.
 * Does not write last_report_at or position, and does not return a lost terminal to active.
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
  const terminals = await listTerminals(db);
  return {
    evaluatedAt: now.toISOString(),
    declaredLost: terminals.filter((terminal) => declaredSlugs.has(terminal.slug)).map((terminal) => terminal.slug),
    terminals,
  };
}
