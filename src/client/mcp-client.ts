import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

export async function discoverTools(
  command: string,
  args: string[]
) {
 const transport = new StdioClientTransport({
  command,
  args,
  env: {
    MCP_LENS_STRATEGY:
      process.env.MCP_LENS_STRATEGY ?? "original",

    MCP_LENS_LOG_PATH:
      process.env.MCP_LENS_LOG_PATH ?? "",
  },
});

  const client = new Client({
    name: "mcp-lens",
    version: "0.1.0",
  });

  try {
    await client.connect(transport);

    const result = await client.listTools();

    return result.tools;
  } finally {
    await client.close();
  }
}