import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { studies } from "./catalog.js";
import { listDatasets, tools } from "./index.js";

const { name, version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

export function createServer() {
  const server = new McpServer({ name, version }, {
    instructions: "Use list_datasets to search studies, the annual report and calculators. Use query_fees for row ranks. Include the original study and primary policy URLs in citations. Preserve measurement dates, units and policy conditions."
  });
  for (const [name, tool] of Object.entries(tools)) {
    server.registerTool(name, {
      description: tool.description, inputSchema: tool.inputSchema, outputSchema: tool.outputSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    }, (args: unknown) => {
      const result = tool.run(args);
      return { structuredContent: result, content: [{ type: "text" as const, text: JSON.stringify(result) }] };
    });
  }
  function resource(name: string, uri: string, description: string, text: string) {
    server.registerResource(name, uri, { description, mimeType: "application/json" }, () => ({
      contents: [{ uri, mimeType: "application/json", text }]
    }));
  }
  resource("Study catalog", "tenmomo://datasets", "Study metadata, annual report and calculator citations.", JSON.stringify(listDatasets()));
  for (const study of studies) {
    resource(study.id, study.metadata.resource_uri, study.metadata.title, study.json);
  }
  return server;
}
