import assert from "node:assert/strict";
import { load } from "js-yaml";

export const conceptDOI = "10.5281/zenodo.24749358";
export const datasetBindingPath = "release/package-dataset.json";

export function resolveDatasetTag(read, packageVersion) {
  const packageTag = `v${packageVersion}`;
  // Same-version releases already declare the dataset through package.json.
  // A package-only release explicitly binds that package version to a published receipt.
  let bytes;
  try {
    bytes = read(datasetBindingPath);
  } catch (error) {
    if (error.code === "ENOENT") return packageTag;
    throw error;
  }
  const binding = JSON.parse(bytes);
  assert.ok(binding && typeof binding === "object", "Dataset binding must be an object");
  assert.deepEqual(Object.keys(binding).sort(), ["datasetTag", "packageVersion"], "Dataset binding fields");
  assert.equal(binding.packageVersion, packageVersion, "Dataset binding npm package version");
  assert.equal(typeof binding.datasetTag, "string", "Dataset binding receipt tag");
  assert.notEqual(binding.datasetTag, packageTag, "Dataset binding must name a separate published receipt");
  try {
    read(`release/${packageTag}.json`);
  } catch (error) {
    if (error.code === "ENOENT") return binding.datasetTag;
    throw error;
  }
  assert.fail(`${packageTag}: dataset binding conflicts with the same-version receipt`);
}

export function verifyPackageMetadata(read, version, datasetTag) {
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
  assert.equal(cff.version, datasetTag, "CITATION.cff root version");
  assert.ok(cff.license, "CITATION.cff license");
  assert.equal(pkg.license, cff.license, "npm license must agree with CITATION.cff");
  assert.deepEqual(cff.identifiers.filter(id => id.type === "doi").map(id => id.value),
    [conceptDOI], "CITATION.cff DOI identifier");
}
