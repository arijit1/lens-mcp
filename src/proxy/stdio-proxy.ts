import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { countTokens } from "../utils/token-counter.js";
import {
  optimizeTool,
  type OptimizationStrategy,
} from "../audit/optimization-strategy.js";

import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { logMetrics } from "../utils/metrics-logger.js";


const [command, ...args] = process.argv.slice(2);

if (!command) {
  console.error(
    "Usage: mcp-lens-proxy <command> [args...]"
  );

  process.exit(1);
}

const strategy = (
  process.env.MCP_LENS_STRATEGY ?? "original"
) as OptimizationStrategy;

const validStrategies = [
  "original",
  "strip-schema-descriptions",
  "strip-all-descriptions",
];

if (!validStrategies.includes(strategy)) {
  console.error("[MCP Lens] Invalid strategy:", strategy);
  process.exit(1);
}

console.error("[MCP Lens] Strategy:", strategy);

const upstream = spawn(command, args, {
  stdio: ["pipe", "pipe", "pipe"],
});

const pendingRequests = new Map<
  string | number,
  {
    method: string;
    startedAt: number;
    requestTokens: number;
    requestBytes: number;
    toolName?: string;
  }
>();

console.error("[MCP Lens] Proxy started");
logMetrics({
  event: "proxy_started",
  strategy,
  nodeVersion: process.version,
});

console.error("[MCP Lens] Upstream:", command, ...args);

const clientReader = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

clientReader.on("line", (line) => {
  try {
    const message = JSON.parse(line);

    if (message.method) {
      console.error(
        `[MCP Lens] Request: ${message.method}`
      );

      if (
        typeof message.id === "string" ||
        typeof message.id === "number"
      ) {
        pendingRequests.set(message.id, {
  method: message.method,
  startedAt: performance.now(),
  requestTokens: countTokens(line),
  requestBytes: Buffer.byteLength(line, "utf8"),

  toolName:
    message.method === "tools/call"
      ? message.params?.name
      : undefined,
});
      }
    }
  } catch {
    console.error("[MCP Lens] Unable to parse client message");
  }

  upstream.stdin.write(line + "\n");
});

clientReader.on("close", () => {
  upstream.stdin.end();
});

const serverReader = createInterface({
  input: upstream.stdout,
  crlfDelay: Infinity,
});

serverReader.on("line", (line) => {
  let outgoingLine = line;

  try {
    const message = JSON.parse(line);

    if (!message.method) {
      const request = pendingRequests.get(message.id);

      if (request) {
        const latency =
          performance.now() - request.startedAt;

        pendingRequests.delete(message.id);

        // Optimize tool discovery responses only
        if (
          request.method === "tools/list" &&
          Array.isArray(message.result?.tools) &&
          strategy !== "original"
        ) {
          message.result.tools = message.result.tools.map(
            (tool: Tool) => optimizeTool(tool, strategy)
          );

          outgoingLine = JSON.stringify(message);
        }

        const originalTokens = countTokens(line);

        const forwardedTokens = countTokens(outgoingLine);

        const metrics = {
            strategy,
            method: request.method,
            latencyMs: Number(latency.toFixed(2)),
            requestTokens: request.requestTokens,
            originalResponseTokens: originalTokens,
            forwardedResponseTokens: forwardedTokens,
            savedTokens: originalTokens - forwardedTokens,
            originalResponseBytes: Buffer.byteLength(line),
            forwardedResponseBytes: Buffer.byteLength(outgoingLine),
            toolName: request.toolName,
            success:
  message.error === undefined &&
  message.result?.isError !== true,
            };

            console.error(
            "[MCP Lens] Metrics:",
            JSON.stringify(metrics)
            );

            logMetrics(metrics);
      }
    }
  } catch (error) {
    outgoingLine = line;

    console.error(
      "[MCP Lens] Processing failed. Forwarding original message.",
      error instanceof Error ? error.name : "Unknown error"
    );
  }

  process.stdout.write(outgoingLine + "\n");
});

upstream.stderr.pipe(process.stderr);

upstream.on("error", (error) => {
  console.error("[MCP Lens] Upstream error:", error.message);
  process.exit(1);
});

upstream.stdin.on("error", (error) => {
  console.error(
    "[MCP Lens] Upstream input error:",
    error.message
  );
});

upstream.on("close", (code) => {
  pendingRequests.clear();

  clientReader.close();
  serverReader.close();

  process.stdin.pause();

  process.exitCode = code ?? 1;
});

process.on("SIGINT", () => {
  upstream.kill("SIGINT");
});

process.on("SIGTERM", () => {
  upstream.kill("SIGTERM");
});