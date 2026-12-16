import { describe, it, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

import {
  countTokens,
  type OptimizationStrategy,
} from "../src/index.js";

async function testProxy(strategy: OptimizationStrategy) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [
      "dist/cli.js",
      "proxy",
      "--strategy",
      strategy,
      "--",
      process.execPath,
      "dist/server/sample-server.js",
    ],
    stderr: "pipe",
  });

  const client = new Client({
    name: "mcp-lens-test",
    version: "1.0.0",
  });

  transport.stderr?.resume();

  try {
    await client.connect(transport);

    const { tools } = await client.listTools();

    const result = await client.callTool({
      name: "get_weather",
      arguments: {
        city: "Mumbai",
      },
    });

    return {
      tools,
      result,
      catalogTokens: countTokens(
        JSON.stringify(tools)
      ),
    };
  } finally {
    await client.close();
  }
}

describe("MCP Lens Proxy Integration", () => {
  it("preserves discovery in original mode", async () => {
    const report = await testProxy("original");

    expect(report.tools).toHaveLength(3);
    expect(report.catalogTokens).toBe(374);
  }, 15000);

  it("reduces tool catalog tokens in optimized mode", async () => {
    const report = await testProxy(
      "strip-schema-descriptions"
    );

    expect(report.tools).toHaveLength(3);
    expect(report.catalogTokens).toBe(301);
  }, 15000);

  it("preserves tool execution after optimization", async () => {
    const baseline = await testProxy("original");

    const optimized = await testProxy(
      "strip-schema-descriptions"
    );

    expect(baseline.result.isError).not.toBe(true);
    expect(optimized.result.isError).not.toBe(true);

    expect(optimized.result).toEqual(
      baseline.result
    );

    expect(
      JSON.stringify(optimized.result)
    ).toContain("Mumbai");
  }, 15000);
});