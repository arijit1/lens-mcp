import { describe, it, expect } from "vitest";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";

import { optimizeTool } from "../src/audit/optimization-strategy.js";
import { countTokens } from "../src/utils/token-counter.js";

const sampleTool: Tool = {
  name: "get_customer",
  description: "Retrieve customer information",
  inputSchema: {
    type: "object",
    properties: {
      customerId: {
        type: "string",
        description: "Unique customer identifier",
      },
      limit: {
        type: "number",
        minimum: 1,
        maximum: 100,
        default: 10,
        description: "Maximum number of records",
      },
    },
    required: ["customerId"],
  },
};

describe("Optimization Engine", () => {
  it("preserves the original strategy", () => {
    const result = optimizeTool(sampleTool, "original");

    expect(result).toEqual(sampleTool);
  });

  it("removes input schema descriptions", () => {
    const result = optimizeTool(
      sampleTool,
      "strip-schema-descriptions"
    );

    expect(
      result.inputSchema.properties?.customerId
    ).not.toHaveProperty("description");

    expect(result.description).toBe(
      sampleTool.description
    );
  });

  it("removes all descriptions", () => {
    const result = optimizeTool(
      sampleTool,
      "strip-all-descriptions"
    );

    expect(result.description).toBeUndefined();

    expect(
      result.inputSchema.properties?.customerId
    ).not.toHaveProperty("description");
  });

  it("preserves validation constraints", () => {
    const result = optimizeTool(
      sampleTool,
      "strip-all-descriptions"
    );

    expect(result.inputSchema.required).toEqual([
      "customerId",
    ]);

    expect(
      result.inputSchema.properties?.limit
    ).toEqual({
      type: "number",
      minimum: 1,
      maximum: 100,
      default: 10,
    });
  });

  it("does not mutate the original tool", () => {
    const original = structuredClone(sampleTool);

    optimizeTool(sampleTool, "strip-all-descriptions");

    expect(sampleTool).toEqual(original);
  });

  it("reduces serialized token consumption", () => {
    const result = optimizeTool(
      sampleTool,
      "strip-all-descriptions"
    );

    expect(
      countTokens(JSON.stringify(result))
    ).toBeLessThan(
      countTokens(JSON.stringify(sampleTool))
    );
  });
});