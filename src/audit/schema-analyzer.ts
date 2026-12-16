import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { countTokens } from "../utils/token-counter.js";

export function analyzeSchema(tool: Tool) {
  const descriptions: {
    path: string;
    description: string;
    tokens: number;
  }[] = [];

  function traverse(
    node: unknown,
    path = "inputSchema"
  ) {
    if (!node || typeof node !== "object") {
      return;
    }

    for (const [key, value] of Object.entries(node)) {
      const currentPath = `${path}.${key}`;

      if (
        key === "description" &&
        typeof value === "string"
      ) {
        descriptions.push({
          path: currentPath,
          description: value,
          tokens: countTokens(value),
        });
      } else {
        traverse(value, currentPath);
      }
    }
  }

  traverse(tool.inputSchema);

  const schemaTokens = countTokens(
    JSON.stringify(tool.inputSchema)
  );

  const descriptionTokens = descriptions.reduce(
    (sum, item) => sum + item.tokens,
    0
  );

  return {
    tool: tool.name,
    schemaTokens,
    descriptionCount: descriptions.length,
    descriptionTokens,
    descriptionShare: schemaTokens
      ? Number(
          ((descriptionTokens / schemaTokens) * 100)
            .toFixed(2)
        )
      : 0,
    descriptions,
  };
}