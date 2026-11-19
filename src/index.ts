import { DurableObject, WorkflowEntrypoint } from "cloudflare:workers";
import { handleTerminalApi } from "../backend/src/http";
import { teamBySlug } from "../shared/teams";
import { renderBoardPage } from "../ui/src/board.ts";

/** Optional SQLite-backed coordination and storage boundary. */
export class InterviewDurableObject extends DurableObject {
  fetch() {
    return new Response("Durable Object ready");
  }
}

/** Optional durable multi-step process. */
export class InterviewWorkflow extends WorkflowEntrypoint {
  async run() {
    return { status: "ready" };
  }
}

function html(body: string): Response {
  return new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return handleTerminalApi(request, env, url);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", {
        status: 405,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    if (url.pathname === "/" || url.pathname === "/command") {
      return html(renderBoardPage({ kind: "command" }));
    }

    const teamMatch = /^\/teams\/([a-z]+)$/.exec(url.pathname);
    if (teamMatch) {
      const team = teamBySlug(teamMatch[1]);
      if (team) {
        return html(renderBoardPage({ kind: "team", team }));
      }
    }

    return new Response("Not found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },

  // Preserve queued messages until a candidate intentionally implements them.
  queue(batch) {
    batch.retryAll();
  },
} satisfies ExportedHandler<Env>;
