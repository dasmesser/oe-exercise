import { queryingApi } from "./querying.ts";
import { reportingApi } from "./reporting.ts";

export async function handleTerminalApi(request: Request, env: Env, url: URL): Promise<Response> {
  if (url.pathname === "/api/v1/querying") {
    if (request.method !== "POST") {
      return methodNotAllowed();
    }
    const result = await queryingApi(env.DB, new Date());
    return json({ api: "querying", ...result });
  }

  const reportingMatch = /^\/api\/v1\/reporting\/([a-z]+)$/.exec(url.pathname);
  if (reportingMatch) {
    if (request.method !== "POST") {
      return methodNotAllowed();
    }
    const result = await reportingApi(env.DB, reportingMatch[1], new Date());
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
