import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export function logMetrics(
  metrics: Record<string, unknown>
): void {
  const logPath = process.env.MCP_LENS_LOG_PATH;

  if (!logPath) return;

  try {
    mkdirSync(dirname(logPath), { recursive: true });

    const entry = {
      timestamp: new Date().toISOString(),
      sessionId: process.pid,
      ...metrics,
    };

    appendFileSync(
      logPath,
      JSON.stringify(entry) + "\n",
      "utf8"
    );
  } catch {
    console.error("[MCP Lens] Unable to write metrics");
  }
}