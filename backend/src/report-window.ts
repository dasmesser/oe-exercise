/** A terminal is stale only after this long with no report. Exactly two minutes is still active. */
export const REPORT_WINDOW_MS = 2 * 60 * 1000;

/** Reports strictly older than this instant are past the window. */
export function reportWindowCutoff(now: Date): string {
  return new Date(now.getTime() - REPORT_WINDOW_MS).toISOString();
}
