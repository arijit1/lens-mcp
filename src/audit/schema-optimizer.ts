import type { Tool } from "@modelcontextprotocol/sdk/types.js";

import { countTokens } from "../utils/token-counter.js";
import { optimizeTool } from "./optimization-strategy.js";

export function simulateOptimization(tool: Tool) {
  const originalTokens = countTokens(
    JSON.stringify(tool)
  );

  const schemaOnly = optimizeTool(
    tool,
    "strip-schema-descriptions"
  );

  const allDescriptions = optimizeTool(
    tool,
    "strip-all-descriptions"
  );

  const schemaOnlyTokens = countTokens(
    JSON.stringify(schemaOnly)
  );

  const allDescriptionsTokens = countTokens(
    JSON.stringify(allDescriptions)
  );

  return {
    tool: tool.name,
    originalTokens,
    schemaOnlyTokens,
    allDescriptionsTokens,

    schemaSavings:
      originalTokens - schemaOnlyTokens,

    maxSavings:
      originalTokens - allDescriptionsTokens,

    maxReductionPercent: originalTokens
      ? Number(
          (
            ((originalTokens - allDescriptionsTokens) /
              originalTokens) *
            100
          ).toFixed(2)
        )
      : 0,
  };
}