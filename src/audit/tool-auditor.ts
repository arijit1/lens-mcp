import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { countTokens } from "../utils/token-counter.js";

export function auditTool(tool: Tool) {
  return {
    name: tool.name,

    nameTokens: countTokens(tool.name),

    descriptionTokens: countTokens(
      tool.description ?? ""
    ),

    schemaTokens: countTokens(
      JSON.stringify(tool.inputSchema)
    ),

    totalTokens: countTokens(
      JSON.stringify(tool)
    ),

    schemaBytes: Buffer.byteLength(
      JSON.stringify(tool.inputSchema),
      "utf8"
    ),
  };
}