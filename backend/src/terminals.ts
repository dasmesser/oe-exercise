import { TEAMS, teamBySlug, type TeamSlug } from "../../shared/teams.ts";

export type TerminalStatus = "active" | "lost";

export type TerminalRecord = {
  slug: TeamSlug;
  name: string;
  status: TerminalStatus;
  lastReportAt: string | null;
};

type TerminalRow = {
  slug: string;
  status: TerminalStatus;
  last_report_at: string | null;
};

let schemaReady: Promise<void> | undefined;

export function ensureTerminals(db: D1Database): Promise<void> {
  schemaReady ??= prepareTerminals(db).catch((error: unknown) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

async function prepareTerminals(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS terminals (
        slug TEXT PRIMARY KEY,
        status TEXT NOT NULL CHECK (status IN ('active', 'lost')),
        last_report_at TEXT
      )`,
    )
    .run();
  await db
    .prepare(`CREATE INDEX IF NOT EXISTS terminals_by_status ON terminals (status)`)
    .run();
  await db.batch(
    TEAMS.map((team) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO terminals (slug, status, last_report_at)
           VALUES (?1, 'active', NULL)`,
        )
        .bind(team.slug),
    ),
  );
}

export async function listTerminals(db: D1Database): Promise<TerminalRecord[]> {
  const { results } = await db
    .prepare(`SELECT slug, status, last_report_at FROM terminals`)
    .all<TerminalRow>();
  const bySlug = new Map(results.map((row) => [row.slug, row]));
  return TEAMS.map((team) => {
    const row = bySlug.get(team.slug);
    if (!row) {
      throw new Error(`missing terminal row for ${team.slug}`);
    }
    return toRecord(row);
  });
}

export function toRecord(row: TerminalRow): TerminalRecord {
  const team = teamBySlug(row.slug);
  if (!team) {
    throw new Error(`unknown terminal row ${row.slug}`);
  }
  return {
    slug: team.slug,
    name: team.name,
    status: row.status,
    lastReportAt: row.last_report_at,
  };
}
