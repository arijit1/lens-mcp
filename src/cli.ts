#!/usr/bin/env node

import { Command } from "commander";
import { parseRequestTimeout } from "./proxy/pending-requests.js";
import {
  discoverTools,
  auditServer,
  optimizeTool,
  simulateOptimization,
  countTokens,
  type OptimizationStrategy,
} from "./index.js";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const program = new Command();

program
  .name("lens-mcp")
  .description("MCP auditing and optimization toolkit")
  .version("0.1.0");

program
  .command("audit")
  .description("Audit MCP server tool definitions")
  .argument("<command>", "MCP server executable")
  .argument("[args...]", "MCP server arguments")
  .option("--json", "Output report as JSON")
  .action(async (command, args, options) => {
    try {
      const tools = await discoverTools(command, args);
      const report = auditServer(tools);

      if (options.json) {
        console.log(JSON.stringify(report, null, 2));
        return;
      }

      const { tools: toolReports, ...summary } = report;

      console.log("\n=== MCP LENS AUDIT ===\n");
      console.table(summary);

      console.log("\n=== TOOL BREAKDOWN ===\n");
      console.table(toolReports);
    } catch (error) {
      console.error(
        "[MCP Lens]",
        error instanceof Error ? error.message : error
      );

      process.exitCode = 1;
    }
  });

  program
  .command("optimize")
  .description("Simulate MCP tool schema optimization")
  .argument("<command>", "MCP server executable")
  .argument("[args...]", "MCP server arguments")
  .option(
    "--strategy <strategy>",
    "Optimization strategy",
    "strip-schema-descriptions"
  )
  .option("--json", "Output report as JSON")
  .action(async (command, args, options) => {
    try {
      const strategy = options.strategy as OptimizationStrategy;

      const validStrategies = [
        "original",
        "strip-schema-descriptions",
        "strip-all-descriptions",
      ];

      if (!validStrategies.includes(strategy)) {
        throw new Error(`Invalid strategy: ${strategy}`);
      }

      const tools = await discoverTools(command, args);

      const optimized = tools.map((tool) =>
        optimizeTool(tool, strategy)
      );

      const originalTokens = countTokens(
        JSON.stringify(tools)
      );

      const optimizedTokens = countTokens(
        JSON.stringify(optimized)
      );

      const savedTokens =
        originalTokens - optimizedTokens;

      const report = {
        strategy,
        totalTools: tools.length,
        originalTokens,
        optimizedTokens,
        savedTokens,
        reductionPercent: originalTokens
          ? Number(
              ((savedTokens / originalTokens) * 100)
                .toFixed(2)
            )
          : 0,
        tools: tools.map(simulateOptimization),
      };

      if (options.json) {
        console.log(JSON.stringify(report, null, 2));
        return;
      }

      const { tools: breakdown, ...summary } = report;

      console.log("\n=== MCP LENS OPTIMIZATION ===\n");
      console.table(summary);

      console.log("\n=== STRATEGY COMPARISON ===\n");
      console.table(breakdown);

    } catch (error) {
      console.error(
        "[MCP Lens]",
        error instanceof Error ? error.message : error
      );

      process.exitCode = 1;
    }
  });

  program
  .command("proxy")
  .description("Run MCP Lens as runtime middleware")
  .argument("<command>", "MCP server executable")
  .argument("[args...]", "MCP server arguments")
  .option(
    "--strategy <strategy>",
    "Optimization strategy",
    "original"
  )
  .option("--log <path>", "Metrics JSONL file path")
  .option(
    "--request-timeout <ms>",
    "Request tracking timeout in milliseconds (default: 60000; does not cancel execution)"
  )
  .action((command, args, options) => {
    const validStrategies = [
      "original",
      "strip-schema-descriptions",
      "strip-all-descriptions",
    ];

    if (!validStrategies.includes(options.strategy)) {
      console.error("[MCP Lens] Invalid strategy");
      process.exitCode = 1;
      return;
    }

    let requestTimeoutMs: number;
    try {
      requestTimeoutMs = parseRequestTimeout(
        options.requestTimeout ?? process.env.MCP_LENS_REQUEST_TIMEOUT_MS
      );
    } catch (error) {
      console.error("[MCP Lens]", error instanceof Error ? error.message : "Invalid request timeout");
      process.exitCode = 1;
      return;
    }

    const proxyPath = fileURLToPath(
      new URL("./proxy/stdio-proxy.js", import.meta.url)
    );

    const child = spawn(
      process.execPath,
      [proxyPath, command, ...args],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          MCP_LENS_STRATEGY: options.strategy,
          MCP_LENS_REQUEST_TIMEOUT_MS: String(requestTimeoutMs),
          MCP_LENS_LOG_PATH:
            options.log ??
            process.env.MCP_LENS_LOG_PATH ??
            "",
        },
      }
    );

    child.on("error", (error) => {
      console.error("[MCP Lens]", error.message);
      process.exitCode = 1;
    });

    child.on("close", (code) => {
      process.exitCode = code ?? 1;
    });

    process.on("SIGINT", () => child.kill("SIGINT"));
    process.on("SIGTERM", () => child.kill("SIGTERM"));
  });

await program.parseAsync(process.argv);