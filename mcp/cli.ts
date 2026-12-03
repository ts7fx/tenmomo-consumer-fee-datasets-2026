#!/usr/bin/env node
import { z } from "zod";
import { tools } from "./index.js";

async function main() {
  const [command = "stdio", ...args] = process.argv.slice(2);
  if (command === "--help" || command === "-h") {
    console.log("Usage: tenmomo-fees [stdio | TOOL '[JSON object]' | TOOL --help]\n\n" +
      Object.entries(tools).map(([name, t]) => `${name}\n  ${t.description}`).join("\n"));
    return;
  }
  if (command === "stdio" && !args.length) {
    const { createServer } = await import("./server.js");
    const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
    await createServer().connect(new StdioServerTransport());
    return;
  }
  if (!Object.hasOwn(tools, command) || args.length > 1) {
    throw new Error("Unknown command or extra arguments. See tenmomo-fees --help.");
  }
  const tool = tools[command as keyof typeof tools];
  const result = args[0] === "--help" ? z.toJSONSchema(tool.inputSchema, { io: "input" })
    : tool.run(args.length ? JSON.parse(args[0]) : {});
  console.log(JSON.stringify(result, null, 2));
}
main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
