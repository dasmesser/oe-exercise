import { DurableObject, WorkflowEntrypoint } from "cloudflare:workers";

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

export default {
  fetch() {
    return new Response("Ready");
  },

  // Preserve queued messages until a candidate intentionally implements them.
  queue(batch) {
    batch.retryAll();
  },
};
