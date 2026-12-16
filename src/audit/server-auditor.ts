import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { auditTool } from "./tool-auditor.js";
import { countTokens } from "../utils/token-counter.js";

export function auditServer(tools: Tool[]) {
  const reports = tools.map(auditTool);

  const totalTokens = reports.reduce(
    (sum, tool) => sum + tool.totalTokens,
    0
  );

  const totalSchemaTokens = reports.reduce(
    (sum, tool) => sum + tool.schemaTokens,
    0
  );

  const totalSchemaBytes = reports.reduce(
    (sum, tool) => sum + tool.schemaBytes,
    0
  );

  const rankedTools = reports
    .map((tool) => ({
      ...tool,
      tokenShare: totalTokens
        ? Number(
            ((tool.totalTokens / totalTokens) * 100).toFixed(2)
          )
        : 0,
    }))
    .sort((a, b) => b.totalTokens - a.totalTokens);

  return {
    totalTools: tools.length,
    totalTokens,
    catalogTokens: countTokens(JSON.stringify(tools)),
    totalSchemaTokens,
    totalSchemaBytes,
    averageTokensPerTool: tools.length
      ? Math.round(totalTokens / tools.length)
      : 0,
    mostExpensiveTool: rankedTools[0]?.name ?? null,
    tools: rankedTools,
  };
}