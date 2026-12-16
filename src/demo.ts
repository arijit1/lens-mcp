import { discoverTools } from "./client/mcp-client.js";
import { auditServer } from "./audit/server-auditor.js";
import { analyzeSchema } from "./audit/schema-analyzer.js";
import { simulateOptimization } from "./audit/schema-optimizer.js";
import { optimizeTool } from "./audit/optimization-strategy.js";
import { countTokens } from "./utils/token-counter.js";

// const tools1 = await discoverTools("npx", [
//   "tsx",
//   "src/proxy/stdio-proxy.ts",
//   "npx",
//   "tsx",
//   "src/server/sample-server.ts",
// ]);

const tools = await discoverTools(process.execPath, [
  "dist/proxy/stdio-proxy.js",
  process.execPath,
  "dist/server/sample-server.js",
]);

const report = auditServer(tools);

const { tools: toolReports, ...summary } = report;

console.log("\n=== MCP LENS AUDIT SUMMARY ===\n");

console.table(summary);

console.log("\n=== TOOL TOKEN BREAKDOWN ===\n");

console.table(toolReports);

console.log("\n=== SCHEMA DESCRIPTION ANALYSIS ===\n");

const schemaReports = tools.map(analyzeSchema);

console.table(
  schemaReports.map(({ descriptions, ...summary }) => summary)
);

console.log("\n=== DESCRIPTION BREAKDOWN ===\n");

console.table(
  schemaReports.flatMap((report) =>
    report.descriptions.map((item) => ({
      tool: report.tool,
      ...item,
    }))
  )
);

console.log("\n=== OPTIMIZATION SIMULATION ===\n");

const optimizationReports = tools.map(
  simulateOptimization
);

console.table(optimizationReports);

console.log("\n=== OPTIMIZED TOOL CATALOG ===\n");

const optimizedTools = tools.map((tool) =>
  optimizeTool(tool, "strip-schema-descriptions")
);

const originalTokens = countTokens(
  JSON.stringify(tools)
);

const optimizedTokens = countTokens(
  JSON.stringify(optimizedTools)
);

console.table({
  originalTokens,
  optimizedTokens,
  savedTokens: originalTokens - optimizedTokens,
  reductionPercent: Number(
    (
      ((originalTokens - optimizedTokens) /
        originalTokens) *
      100
    ).toFixed(2)
  ),
});

console.log(
  JSON.stringify(optimizedTools, null, 2)
);