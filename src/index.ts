export { discoverTools } from "./client/mcp-client.js";

export { auditTool } from "./audit/tool-auditor.js";

export { auditServer } from "./audit/server-auditor.js";

export { analyzeSchema } from "./audit/schema-analyzer.js";

export {
  simulateOptimization
} from "./audit/schema-optimizer.js";

export {
  optimizeTool,
  type OptimizationStrategy
} from "./audit/optimization-strategy.js";

export { countTokens } from "./utils/token-counter.js";