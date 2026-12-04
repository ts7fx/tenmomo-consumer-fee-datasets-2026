# Local installation and directory submissions

## Use the package from a checkout

Run these commands from the repository root with Node.js 20 or later.

```sh
npm ci
npm test
npm pack
npm install --global ./tenmomo-consumer-fees-mcp-2026.12.2.tgz
tenmomo-fees query_fees '{"provider":"Allegiant","category":"airline"}'
```

The archive includes the compiled CLI, TypeScript declarations, the 26 JSON exports, the report and calculator catalog, their attribution and the license. Dependency installation requires network access or a populated npm cache. The installed server operates offline from any working directory.

### Claude Desktop, Cursor, Windsurf and Antigravity

With the installed executable on the client’s PATH, merge this entry into the client’s local MCP configuration. Claude Desktop uses `claude_desktop_config.json` and Cursor supports `.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "tenmomo-fees": {
      "command": "tenmomo-fees",
      "args": ["stdio"]
    }
  }
}
```

For a desktop client with a different PATH, the [README command](../README.md#connect-an-mcp-client) prints a configuration that runs Node and the built checkout directly. The checkout must remain at that location for the client to launch it.

### VS Code

Merge this entry into `.vscode/mcp.json` after installing the executable.

```json
{
  "servers": {
    "tenmomo-fees": {
      "type": "stdio",
      "command": "tenmomo-fees",
      "args": ["stdio"]
    }
  }
}
```

### npx

From the built checkout:

```sh
npx --yes --offline --package=. tenmomo-fees list_datasets
```

After a maintainer publishes version 2026.12.2 to npm, this pinned configuration can fetch the package on first use.

```json
{
  "mcpServers": {
    "tenmomo-fees": {
      "command": "npx",
      "args": ["--yes", "@tenmomo/consumer-fees-mcp@2026.12.2", "stdio"]
    }
  }
}
```

## Official MCP Registry

[server.json](../server.json) is the submission manifest. It declares npm package `@tenmomo/consumer-fees-mcp`, stdio transport and GitHub namespace `io.github.ts7fx/consumer-fees`. The package’s `mcpName` and version must match the manifest. Version 2026.12.2 is the typed SDK and MCP package release. Cite the v2026.12.1 dataset release when using the bundled data. The maintainer who controls the npm scope and GitHub namespace can publish the reviewed tarball, verify its npm integrity, then submit the matching manifest. [Registry publishing guide](https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/quickstart.mdx)

```sh
mcp-publisher validate server.json
# Maintainer release and submission
npm publish ./tenmomo-consumer-fees-mcp-2026.12.2.tgz --access public --registry=https://registry.npmjs.org/
npm view @tenmomo/consumer-fees-mcp@2026.12.2 version mcpName dist.integrity --registry=https://registry.npmjs.org/
mcp-publisher login github
mcp-publisher publish
```

## awesome-mcp-servers

Proposed section is **E-Commerce**. The directory asks for a backlink to a confirmed Glama listing before submission. Add the backlink once the listing exists. [Contribution guide](https://github.com/punkpeye/awesome-mcp-servers/blob/main/CONTRIBUTING.md)

```markdown
- [ts7fx/tenmomo-consumer-fee-datasets-2026](https://github.com/ts7fx/tenmomo-consumer-fee-datasets-2026) 📇 🏠 - Query US consumer fee schedules offline, compare providers and calculate selected totals with citations to the original policies.
```

## awesome-agentic-commerce

Proposed section is **AI & MCP Servers** in the MentionNetwork directory. Proposed PR title is “Add Tenmomo consumer fee datasets”. Shopping assistants can use the server to explain a fee and cite the policy that supports it before checkout. [Contribution guide](https://github.com/MentionNetwork/awesome-agentic-commerce/blob/main/contributing.md)

```markdown
- [Tenmomo Consumer Fees MCP](https://github.com/ts7fx/tenmomo-consumer-fee-datasets-2026) - Compare published US consumer fees and estimate hotel, stadium and car-wash costs offline with primary-source citations.
```
