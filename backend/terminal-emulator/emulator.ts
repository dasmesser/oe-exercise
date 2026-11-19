import { interpretCoordinate } from "../src/coordinates.ts";
import { teamBySlug } from "../../shared/teams.ts";

export type TeamSimulation = {
  team: string;
  x: number;
  y: number;
  speed: number;
  willGetLost: boolean;
  /** Reports emitted before the team stops. Used only when willGetLost is true. */
  turnsBeforeLost: number;
};

export type SimulationConfig = {
  turns: number;
  teams: TeamSimulation[];
};

export type ReportEvent = {
  team: string;
  turn: number;
  x: number;
  y: number;
};

export type ParsedArgs =
  | { ok: true; baseUrl: string; intervalMs: number; config: SimulationConfig }
  | { ok: false; error: string };

type TeamDraft = {
  team?: string;
  x?: number;
  y?: number;
  speed?: number;
  willGetLost: boolean;
  turnsBeforeLost?: number;
};

/** Plans reporting events. The first report uses the initial position. Later reports move at most `speed` on each axis. */
export function planReports(config: SimulationConfig, random: () => number = Math.random): ReportEvent[] {
  const validated = validateConfig(config);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const events: ReportEvent[] = [];
  const positions = new Map<string, { x: number; y: number }>();

  for (let turn = 1; turn <= validated.config.turns; turn += 1) {
    for (const team of validated.config.teams) {
      if (team.willGetLost && turn > team.turnsBeforeLost) {
        continue;
      }
      const current = positions.get(team.team);
      const position = current === undefined
        ? { x: team.x, y: team.y }
        : move(current, team.speed, random);
      positions.set(team.team, position);
      events.push({ team: team.team, turn, x: position.x, y: position.y });
    }
  }

  return events;
}

export async function postReports(
  events: ReportEvent[],
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const root = baseUrl.replace(/\/$/, "");
  for (const event of events) {
    const response = await fetchImpl(`${root}/api/v1/reporting/${event.team}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ x: event.x, y: event.y }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`reporting ${event.team} on turn ${event.turn} failed: ${response.status} ${detail}`);
    }
  }
}

export function parseArgs(argv: string[]): ParsedArgs {
  let baseUrl = "http://127.0.0.1:8787";
  let intervalMs = 0;
  let turns: number | undefined;
  const drafts: TeamDraft[] = [];
  let current: TeamDraft | undefined;

  const startTeam = (slug: string | undefined): void => {
    if (current) {
      drafts.push(current);
    }
    current = { team: slug, willGetLost: false };
  };

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (flag === "--team") {
      startTeam(value);
      index += 1;
      continue;
    }
    if (flag === "--base-url") {
      if (!value) {
        return { ok: false, error: "--base-url needs a value" };
      }
      baseUrl = value;
      index += 1;
      continue;
    }
    if (flag === "--interval-ms") {
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < 0) {
        return { ok: false, error: "--interval-ms must be a whole number of milliseconds" };
      }
      intervalMs = parsed;
      index += 1;
      continue;
    }
    if (flag === "--turns") {
      const parsed = parsePositiveInteger(value);
      if (parsed === undefined) {
        return { ok: false, error: "--turns must be a positive integer" };
      }
      turns = parsed;
      index += 1;
      continue;
    }
    if (!current) {
      return { ok: false, error: `${flag} must follow a --team` };
    }
    if (flag === "--x" || flag === "--y" || flag === "--speed") {
      const parsed = parseFiniteNumber(value);
      if (parsed === undefined) {
        return { ok: false, error: `${flag} must be a number` };
      }
      if (flag === "--speed" && parsed < 0) {
        return { ok: false, error: "--speed must be zero or greater" };
      }
      current[flag.slice(2) as "x" | "y" | "speed"] = parsed;
      index += 1;
      continue;
    }
    if (flag === "--will-get-lost") {
      if (value === "true" || value === "false") {
        current.willGetLost = value === "true";
        index += 1;
      } else {
        current.willGetLost = true;
      }
      continue;
    }
    if (flag === "--lost-after") {
      const parsed = parsePositiveInteger(value);
      if (parsed === undefined) {
        return { ok: false, error: "--lost-after must be a positive integer" };
      }
      current.willGetLost = true;
      current.turnsBeforeLost = parsed;
      index += 1;
      continue;
    }
    return { ok: false, error: `unknown argument ${flag}` };
  }

  if (current) {
    drafts.push(current);
  }
  if (turns === undefined) {
    return { ok: false, error: "--turns is required" };
  }
  if (drafts.length === 0) {
    return { ok: false, error: "at least one --team is required" };
  }

  const teams: TeamSimulation[] = [];
  for (const draft of drafts) {
    if (!draft.team || draft.x === undefined || draft.y === undefined || draft.speed === undefined) {
      return { ok: false, error: "each team needs --team, --x, --y, and --speed" };
    }
    teams.push({
      team: draft.team,
      x: draft.x,
      y: draft.y,
      speed: draft.speed,
      willGetLost: draft.willGetLost,
      turnsBeforeLost: draft.turnsBeforeLost ?? 1,
    });
  }

  return { ok: true, baseUrl, intervalMs, config: { turns, teams } };
}

export async function resetEmulator(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const root = baseUrl.replace(/\/$/, "");
  const response = await fetchImpl(`${root}/api/v1/emulator/reset`, { method: "POST" });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`emulator reset failed: ${response.status} ${detail}`);
  }
}

export async function main(argv: string[], fetchImpl: typeof fetch = fetch): Promise<void> {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  await resetEmulator(parsed.baseUrl, fetchImpl);
  const events = planReports(parsed.config);
  for (let turn = 1; turn <= parsed.config.turns; turn += 1) {
    const batch = events.filter((event) => event.turn === turn);
    if (batch.length > 0) {
      await postReports(batch, parsed.baseUrl, fetchImpl);
    }
    if (parsed.intervalMs > 0 && turn < parsed.config.turns) {
      await new Promise((resolve) => setTimeout(resolve, parsed.intervalMs));
    }
  }
}

function validateConfig(config: SimulationConfig): { ok: true; config: SimulationConfig } | { ok: false; error: string } {
  if (!Number.isInteger(config.turns) || config.turns < 1) {
    return { ok: false, error: "turns must be a positive integer" };
  }
  const teams: TeamSimulation[] = [];
  for (const team of config.teams) {
    const known = teamBySlug(team.team);
    if (!known) {
      return { ok: false, error: `unknown team ${team.team}` };
    }
    const x = interpretCoordinate(team.x);
    const y = interpretCoordinate(team.y);
    if (x === undefined || y === undefined) {
      return { ok: false, error: `${team.team} needs numeric coordinates` };
    }
    if (typeof team.speed !== "number" || !Number.isFinite(team.speed) || team.speed < 0) {
      return { ok: false, error: `${team.team} needs a speed of zero or greater` };
    }
    if (team.willGetLost && (!Number.isInteger(team.turnsBeforeLost) || team.turnsBeforeLost < 1)) {
      return { ok: false, error: `${team.team} needs a positive number of turns before it gets lost` };
    }
    teams.push({ ...team, team: known.slug, x, y });
  }
  return { ok: true, config: { turns: config.turns, teams } };
}

function move(current: { x: number; y: number }, speed: number, random: () => number): { x: number; y: number } {
  return {
    x: clampToArea(current.x + (random() * 2 - 1) * speed),
    y: clampToArea(current.y + (random() * 2 - 1) * speed),
  };
}

function clampToArea(value: number): number {
  const clamped = interpretCoordinate(value);
  if (clamped === undefined) {
    throw new Error("movement produced a non-finite coordinate");
  }
  return clamped;
}

function parseFiniteNumber(value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parsePositiveInteger(value: string | undefined): number | undefined {
  const parsed = parseFiniteNumber(value);
  if (parsed === undefined || !Number.isInteger(parsed) || parsed < 1) {
    return undefined;
  }
  return parsed;
}
