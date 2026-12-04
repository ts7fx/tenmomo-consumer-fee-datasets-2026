import assert from "node:assert/strict";
import { load } from "js-yaml";

export const conceptDOI = "10.5281/zenodo.24749358";

export function verifyPackageMetadata(read, version) {
  const pkg = JSON.parse(read("package.json"));
  const server = JSON.parse(read("server.json"));
  const cff = load(read("CITATION.cff").toString("utf8"));
  assert.equal(pkg.version, version, "npm package version");
  assert.equal(server.version, version, "MCP manifest version");
  assert.ok(pkg.mcpName, "npm mcpName");
  assert.equal(server.name, pkg.mcpName, "MCP registry name");
  assert.deepEqual(server.packages, [{
    registryType: "npm", identifier: pkg.name, version, transport: { type: "stdio" }
  }], "MCP npm package reference");
  assert.equal(server._meta["io.modelcontextprotocol.registry/publisher-provided"].conceptDoi, conceptDOI);
  assert.equal(cff.version, `v${version}`, "CITATION.cff root version");
  assert.deepEqual(cff.identifiers.filter(id => id.type === "doi").map(id => id.value),
    [conceptDOI], "CITATION.cff DOI identifier");
}
