import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "sample-mcp-server",
  version: "1.0.0",
});

server.registerTool(
  "get_weather",
  {
    description: "Get simulated weather for a given city.",
    inputSchema: {
      city: z.string().describe("Name of the city"),
    },
  },
  async ({ city }) => {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            city,
            temperature: 24,
            condition: "Cloudy",
            humidity: 65,
          }),
        },
      ],
    };
  }
);

server.registerTool(
  "search_products",
  {
    description: "Search products using category, price and sorting filters.",
    inputSchema: {
      query: z.string().describe("Product search keyword"),
      category: z.string().optional(),
      minPrice: z.number().optional(),
      maxPrice: z.number().optional(),
      sortBy: z.enum([
        "price",
        "rating",
        "popularity"
      ]).optional(),
      limit: z.number().min(1).max(100).default(10),
    },
  },
  async ({ query }) => {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            query,
            products: [
              { id: 1, name: "Headphones", price: 2999 },
              { id: 2, name: "Speaker", price: 4999 },
            ],
          }),
        },
      ],
    };
  }
);

server.registerTool(
  "get_customer",
  {
    description:
      "Retrieve comprehensive customer information including personal profile, contact information, account status, transaction history, preferences and associated metadata based on a unique customer identifier.",
    inputSchema: {
      customerId: z.string().describe(
        "The unique identifier assigned to the customer during the account registration process."
      ),
      includeTransactions: z.boolean().describe(
        "Whether to include the complete historical transaction records associated with the customer account."
      ).default(false),
      includePreferences: z.boolean().describe(
        "Whether to retrieve the customer's personalized preferences and configuration settings."
      ).default(false),
      includeMetadata: z.boolean().describe(
        "Whether to include additional system-generated metadata associated with the customer profile."
      ).default(false),
    },
  },
  async ({ customerId }) => {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            customerId,
            name: "Sample Customer",
            status: "active",
          }),
        },
      ],
    };
  }
);

const transport = new StdioServerTransport();

await server.connect(transport);

console.error("Sample MCP server started");