import { teamByName } from "../../shared/teams.ts";
import type { Team } from "../../shared/teams.ts";
import { permissionsApi } from "./permissions.ts";
import { queryingApi } from "./querying.ts";
import { reportingApi } from "./reporting.ts";
import { resetTerminals, type TerminalRecord } from "./terminals.ts";
import { hasVisibility } from "./visibility.ts";

type QuerySubject = { kind: "command" } | { kind: "team"; team: Team };

export async function handleTerminalApi(request: Request, env: Env, url: URL): Promise<Response> {
  if (url.pathname === "/api/v1/querying") {
    if (request.method !== "POST") {
      return methodNotAllowed();
    }
    const subject = parseQuerySubject(await readJson(request));
    if (!subject.ok) {
      const status = subject.error === "unknown_team" ? 404 : 400;
      return json({ api: "querying", error: subject.error }, status);
    }
    const result = await queryingApi(env.DB, new Date());
    return json({
      api: "querying",
      evaluatedAt: result.evaluatedAt,
      declaredLost: result.declaredLost,
      lost: result.terminals.filter((terminal) => terminal.status === "lost").map((terminal) => terminal.name),
      ...locationView(result.terminals, subject.subject),
    });
  }

  if (url.pathname === "/api/v1/permissions") {
    if (request.method !== "POST") {
      return methodNotAllowed();
    }
    const result = await permissionsApi(env.DB, new Date(), await readJson(request));
    if (!result.ok) {
      return json({ api: "permissions", error: result.error }, result.httpStatus);
    }
    return json({
      api: "permissions",
      operation: result.operation,
      viewer: result.viewer,
      target: result.target,
      visibility: result.visibility,
      performedAt: result.performedAt,
    });
  }

  if (url.pathname === "/api/v1/emulator/reset") {
    if (request.method !== "POST") {
      return methodNotAllowed();
    }
    await resetTerminals(env.DB);
    return json({ api: "emulator", reset: true });
  }

  const reportingMatch = /^\/api\/v1\/reporting\/([a-z]+)$/.exec(url.pathname);
  if (reportingMatch) {
    if (request.method !== "POST") {
      return methodNotAllowed();
    }
    const body = await readJson(request);
    const coordinates = readCoordinateInput(body);
    if (!coordinates) {
      return json({ api: "reporting", error: "invalid_coordinates", terminal: null }, 400);
    }
    const result = await reportingApi(env.DB, reportingMatch[1], new Date(), coordinates);
    if (!result.ok) {
      return json(
        { api: "reporting", error: result.error, terminal: result.terminal },
        result.httpStatus,
      );
    }
    return json({ api: "reporting", terminal: result.terminal });
  }

  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

function parseQuerySubject(body: unknown): { ok: true; subject: QuerySubject } | { ok: false; error: "invalid_body" | "unknown_team" } {
  if (typeof body !== "object" || body === null || !("team" in body) || typeof body.team !== "string") {
    return { ok: false, error: "invalid_body" };
  }
  if (body.team.toLowerCase() === "command") {
    return { ok: true, subject: { kind: "command" } };
  }
  const team = teamByName(body.team);
  if (!team) {
    return { ok: false, error: "unknown_team" };
  }
  return { ok: true, subject: { kind: "team", team } };
}

function locationView(
  terminals: TerminalRecord[],
  subject: QuerySubject,
): { team: string; locations: Record<string, { x: number | null; y: number | null }> } {
  const locations: Record<string, { x: number | null; y: number | null }> = {};
  if (subject.kind === "command") {
    for (const terminal of terminals) {
      if (terminal.status === "lost") {
        continue;
      }
      locations[terminal.name] = { x: terminal.x, y: terminal.y };
    }
    return { team: "Command", locations };
  }
  const viewer = terminals.find((terminal) => terminal.slug === subject.team.slug);
  for (const terminal of terminals) {
    const seesSelf = terminal.slug === subject.team.slug;
    const seesOther = viewer !== undefined && terminal.status !== "lost" && hasVisibility(viewer.visibility, terminal.slug);
    if (seesSelf || seesOther) {
      locations[terminal.name] = { x: terminal.x, y: terminal.y };
    }
  }
  return { team: subject.team.name, locations };
}

function readCoordinateInput(body: unknown): { x: unknown; y: unknown } | undefined {
  if (typeof body !== "object" || body === null || !("x" in body) || !("y" in body)) {
    return undefined;
  }
  return { x: body.x, y: body.y };
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function methodNotAllowed(): Response {
  return json({ error: "method_not_allowed" }, 405);
}
