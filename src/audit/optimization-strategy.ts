import type { Tool } from "@modelcontextprotocol/sdk/types.js";

export type OptimizationStrategy =
  | "original"
  | "strip-schema-descriptions"
  | "strip-all-descriptions";

function stripDescriptions(
  schema: Record<string, unknown>
) {
  delete schema.description;

  if (
    schema.properties &&
    typeof schema.properties === "object"
  ) {
    for (const value of Object.values(schema.properties)) {
      if (value && typeof value === "object") {
        stripDescriptions(
          value as Record<string, unknown>
        );
      }
    }
  }
}

export function optimizeTool(
  tool: Tool,
  strategy: OptimizationStrategy = "original"
): Tool {
  const optimized = structuredClone(tool);

  if (strategy === "original") {
    return optimized;
  }

  stripDescriptions(optimized.inputSchema);

  if (strategy === "strip-all-descriptions") {
    delete optimized.description;
  }

  return optimized;
}