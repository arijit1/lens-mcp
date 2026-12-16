import { describe, it, expect } from "vitest";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

import {
  auditTool,
  auditServer,
  analyzeSchema,
  countTokens,
} from "../src/index.js";

const sampleTool: Tool = {
  name: "get_weather",
  description: "Get simulated weather for a city",
  inputSchema: {
    type: "object",
    properties: {
      city: {
        type: "string",
        description: "Name of the city",
      },
    },
    required: ["city"],
  },
};

describe("Tool Auditor", () => {
  it("returns the correct tool name", () => {
    expect(auditTool(sampleTool).name).toBe("get_weather");
  });

  it("calculates total serialized tokens correctly", () => {
    expect(auditTool(sampleTool).totalTokens).toBe(
      countTokens(JSON.stringify(sampleTool))
    );
  });

  it("calculates schema bytes correctly", () => {
    expect(auditTool(sampleTool).schemaBytes).toBe(
      Buffer.byteLength(
        JSON.stringify(sampleTool.inputSchema),
        "utf8"
      )
    );
  });
});

describe("Server Auditor", () => {
  it("counts available tools correctly", () => {
    expect(auditServer([sampleTool]).totalTools).toBe(1);
  });

  it("handles an empty tool catalog", () => {
    const report = auditServer([]);

    expect(report.totalTools).toBe(0);
    expect(report.totalTokens).toBe(0);
    expect(report.averageTokensPerTool).toBe(0);
    expect(report.mostExpensiveTool).toBeNull();
  });

  it("identifies the most expensive tool", () => {
    const verboseTool: Tool = {
      ...sampleTool,
      name: "verbose_tool",
      description: "Detailed information ".repeat(100),
    };

    const report = auditServer([sampleTool, verboseTool]);

    expect(report.mostExpensiveTool).toBe("verbose_tool");
  });
});

describe("Schema Analyzer", () => {
  it("detects schema descriptions", () => {
    const report = analyzeSchema(sampleTool);

    expect(report.descriptionCount).toBe(1);
    expect(report.descriptionTokens).toBe(4);
  });

  it("identifies the description path", () => {
    const report = analyzeSchema(sampleTool);

    expect(report.descriptions[0].path).toBe(
      "inputSchema.properties.city.description"
    );
  });
});