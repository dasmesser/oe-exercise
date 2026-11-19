import { TEAMS, teamBySlug, type TeamSlug } from "../../shared/teams.ts";

export type TerminalStatus = "active" | "lost";

export type TerminalRecord = {
  slug: TeamSlug;
  name: string;
  status: TerminalStatus;
  lastReportAt: string | null;
  x: number | null;
  y: number | null;
  visibility: number;
};

type TerminalRow = {
  slug: string;
  status: TerminalStatus;
  last_report_at: string | null;
  x: number | null;
  y: number | null;
  visibility: number;
};

export function ensureTerminals(db: D1Database): Promise<void> {
  return prepareTerminals(db);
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
  const columns = await db.prepare(`PRAGMA table_info(terminals)`).all<{ name: string }>();
  const names = new Set(columns.results.map((column) => column.name));
  if (!names.has("x")) {
    await db.prepare(`ALTER TABLE terminals ADD COLUMN x REAL`).run();
  }
  if (!names.has("y")) {
    await db.prepare(`ALTER TABLE terminals ADD COLUMN y REAL`).run();
  }
  if (!names.has("visibility")) {
    await db.prepare(`ALTER TABLE terminals ADD COLUMN visibility INTEGER NOT NULL DEFAULT 0`).run();
  }
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS access_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        operation TEXT NOT NULL CHECK (operation IN ('grant', 'deny', 'lost')),
        viewer TEXT NOT NULL,
        target TEXT NOT NULL,
        performed_at TEXT NOT NULL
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

/** Clears reports, positions, visibility, and access history so a run starts from a blank slate. */
export async function resetTerminals(db: D1Database): Promise<void> {
  await ensureTerminals(db);
  await db
    .prepare(
      `UPDATE terminals
       SET status = 'active', last_report_at = NULL, x = NULL, y = NULL, visibility = 0`,
    )
    .run();
  await db.prepare(`DELETE FROM access_history`).run();
}

export async function listTerminals(db: D1Database): Promise<TerminalRecord[]> {
  const { results } = await db
    .prepare(`SELECT slug, status, last_report_at, x, y, visibility FROM terminals`)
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
    x: row.x,
    y: row.y,
    visibility: row.visibility,
  };
}
