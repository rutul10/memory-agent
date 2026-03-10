import { createMcpServer } from "mcp-server-lib";
import { z } from "zod";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

createMcpServer({
  name: "recall-mcp",
  port: 3001,
  googleClientId: process.env.GOOGLE_CLIENT_ID!,
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET!,
  mcpApiKey: process.env.MCP_API_KEY!,
  tools: [
    {
      name: "get_user_memories",
      description: "Search user memories by semantic query",
      inputSchema: {
        query: z.string().describe("Search query to find relevant memories"),
      },
      handler: async ({ query }) => {
        const res = await fetch(`${APP_URL}/api/memories/search`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
        });
        return res.json();
      },
    },
    {
      name: "add_memory",
      description: "Manually add a fact to the user's memory",
      inputSchema: {
        text: z.string().describe("The fact to remember"),
      },
      handler: async ({ text }) => {
        const res = await fetch(`${APP_URL}/api/memories`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        return res.json();
      },
    },
    {
      name: "list_conversations",
      description: "List all past conversation sessions",
      handler: async () => {
        const res = await fetch(`${APP_URL}/api/conversations`);
        return res.json();
      },
    },
  ],
});
