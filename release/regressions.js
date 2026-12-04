// Run separately from Git-less source tests: these fixtures exercise the full release command.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { datasetBindingPath, resolveDatasetTag } from "./metadata.js";
import { sha256 } from "./receipts.js";

const repository = new URL("../", import.meta.url).href;
const published = "v2026.12.1";
const receiptPath = `release/${published}.json`;
const pinsPath = "release/publications.json";
const guide = "docs/registry-submissions.md";
const env = { ...process.env };
// Allow the child gate's own node --test command to run its suites normally.
delete env.NODE_TEST_CONTEXT;

function fixture(t, cloneOptions = []) {
  const directory = mkdtempSync(join(tmpdir(), "consumer-fees-regression-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const run = (command, ...args) => execFileSync(command, args, { cwd: directory, env, encoding: "utf8" });
  run("git", "clone", "--quiet", ...cloneOptions, repository, ".");
  run("npm", "ci", "--offline", "--no-audit", "--no-fund");
  const read = path => readFileSync(join(directory, path), "utf8");
  const write = (path, text) => writeFileSync(join(directory, path), text);
  const json = path => JSON.parse(read(path));
  const save = (path, value) => write(path, JSON.stringify(value, null, 2) + "\n");
  const exists = path => existsSync(join(directory, path));
  const remove = path => rmSync(join(directory, path), { recursive: true });
  function gate(expectedError) {
    const result = spawnSync("npm", ["run", "release:check"], { cwd: directory, env, encoding: "utf8" });
    if (result.error) throw result.error;
    const output = result.stdout + result.stderr;
    assert.equal(result.status, expectedError ? 1 : 0, output);
    assert.ok(output.includes(expectedError ?? "Verified hotel query parity"), output);
  }
  return { run, read, write, json, save, exists, remove, gate };
}

function changeVersion(f, from, to, paths = ["package.json", "package-lock.json", "server.json"]) {
  for (const path of paths) {
    const text = f.read(path);
    assert.ok(text.includes(from), path);
    f.write(path, text.replaceAll(from, to));
  }
}

function successor(f) {
  const { version } = f.json("package.json");
  const datasetTag = resolveDatasetTag(f.read, version);
  const receipt = f.json(`release/${datasetTag}.json`);
  // A checkout under review may already be the untagged candidate for this test.
  if (!receipt.published && !f.run("git", "tag", "--list", datasetTag).trim()) return `v${version}`;
  const [major, minor, patch] = version.split(/[.-]/);
  const next = `${major}.${minor}.${Number(patch) + 1}-fixture.0`;
  changeVersion(f, version, next);
  if (f.exists(datasetBindingPath)) f.remove(datasetBindingPath);
  changeVersion(f, datasetTag, `v${next}`, ["CITATION.cff", ".zenodo.json"]);
  delete receipt.published;
  for (const path of ["CITATION.cff", ".zenodo.json"]) receipt.sha256[path] = sha256(f.read(path));
  f.save(`release/v${next}.json`, receipt);
  return `v${next}`;
}

function bindDataset(f, datasetTag = published) {
  const { version } = f.json("package.json");
  const packageVersion = "2026.12.99-fixture.0";
  changeVersion(f, version, packageVersion);
  f.save(datasetBindingPath, { packageVersion, datasetTag });
  return packageVersion;
}

function alternateSnapshot(f) {
  const datasetTag = successor(f);
  const path = "catalog/pages.json";
  const receipt = f.json(`release/${datasetTag}.json`);
  f.write(path, f.read(path) + "\n");
  receipt.sha256[path] = sha256(f.read(path));
  f.save(`release/${datasetTag}.json`, receipt);
  return datasetTag;
}

function removePin(f) {
  const pins = f.json(pinsPath);
  delete pins[published];
  f.save(pinsPath, pins);
}

test("an untagged successor with its receipt and retained publication passes", t => {
  const f = fixture(t);
  successor(f);
  f.gate();
});

test("a successor cannot erase both the historical receipt and its pin", t => {
  const f = fixture(t);
  successor(f);
  f.remove(receiptPath);
  removePin(f);
  f.gate("retain the verified offline publication identity");
});

test("refreshed data hashes and a missing tag cannot downgrade the published version", t => {
  const f = fixture(t);
  const receipt = f.json(receiptPath);
  changeVersion(f, f.json("package.json").version, published.slice(1));
  if (f.exists(datasetBindingPath)) f.remove(datasetBindingPath);
  f.run("git", "restore", "--source", published, "--", ...Object.keys(receipt.sha256));
  f.run("git", "tag", "-d", published);
  removePin(f);
  delete receipt.published;
  for (const ext of ["csv", "json"]) {
    const path = `datasets/hotel-resort-destination-urban-junk-fees-index-2026.${ext}`;
    const input = f.read(path);
    const altered = input.replace("wyndhamgrandorlando.com/faq", "wyndhamgrandorlando.com/faq#fixture");
    assert.notEqual(input, altered);
    f.write(path, altered);
    receipt.sha256[path] = sha256(altered);
  }
  f.save(receiptPath, receipt);
  f.gate("retain the verified offline publication identity");
});

test("matching edits to the pin and receipt cannot redefine the verified deposit", t => {
  const f = fixture(t);
  const pins = f.json(pinsPath);
  const receipt = f.json(receiptPath);
  pins[published].source_archive_sha256 = "0".repeat(64);
  receipt.published = pins[published];
  f.save(pinsPath, pins);
  f.save(receiptPath, receipt);
  f.gate("retain the verified offline publication identity");
});

test("the README distribution guide is required even when the pack plan omits it", t => {
  const f = fixture(t);
  const pkg = f.json("package.json");
  assert.ok(f.read("README.md").includes(`(${guide})`));
  pkg.files = pkg.files.filter(path => path !== guide);
  f.save("package.json", pkg);
  f.gate(`Missing public package file ${guide}`);
});

test("ordinary npm test passes in a Git-less source tree", t => {
  const f = fixture(t);
  f.remove(".git");
  assert.match(f.run("npm", "test"), /pass [1-9]\d*/);
});

test("fetching the genuine tag restores the gate in a shallow clone", t => {
  const f = fixture(t, ["--depth=1", "--no-tags"]);
  f.gate(`Fetch the original ${published} tag from origin`);
  f.run("git", "fetch", "--quiet", "origin", "--tags");
  f.gate();
});

test("a package-only release uses the published receipt and its original metadata", t => {
  const f = fixture(t);
  bindDataset(f);
  f.gate();
});

test("a package-only version without the binding still needs its own receipt", t => {
  const f = fixture(t);
  const version = bindDataset(f);
  f.remove(datasetBindingPath);
  f.gate(`Missing receipt for v${version}`);
});

test("the binding fails if the published receipt is missing", t => {
  const f = fixture(t);
  bindDataset(f);
  f.remove(receiptPath);
  f.gate(`Missing receipt for ${published}`);
});

test("the binding must name the dataset release instead of the package version", t => {
  const f = fixture(t);
  const packageVersion = bindDataset(f);
  f.save(datasetBindingPath, { packageVersion, datasetTag: `v${packageVersion}` });
  f.gate("Dataset binding must name a separate published receipt");
});

test("a legacy tag format cannot be used as a receipt reference", t => {
  const f = fixture(t);
  bindDataset(f, "v2026.12");
  f.gate("v2026.12: invalid dataset receipt tag");
});

test("a well-formed reference still needs a known dataset receipt", t => {
  const f = fixture(t);
  const unknown = "v2026.12.97-fixture.0";
  bindDataset(f, unknown);
  f.gate(`Missing receipt for ${unknown}`);
});

test("a binding cannot use an untagged successor's receipt", t => {
  const f = fixture(t);
  const datasetTag = successor(f);
  bindDataset(f, datasetTag);
  f.gate(`${datasetTag}: dataset binding requires a published receipt`);
});

for (const [label, value] of [
  ["null", null], ["false", false], ["a number", 0], ["a string", "published"],
  ["an array", []], ["an incomplete object", {}],
  ["an invalid commit", { commit: "HEAD", version_doi: "10.5281/zenodo.99999999", source_archive_sha256: "9".repeat(64) }]
]) {
  test(`a binding rejects ${label} as the alternate dataset's publication identity`, t => {
    const f = fixture(t);
    const datasetTag = alternateSnapshot(f);
    bindDataset(f, datasetTag);
    f.save(pinsPath, { ...f.json(pinsPath), [datasetTag]: value });
    f.gate(`${datasetTag}: invalid publication identity in offline record`);
  });
}

test("a binding requires the receipt's publication facts to match the offline record", t => {
  const f = fixture(t);
  bindDataset(f);
  const receipt = f.json(receiptPath);
  delete receipt.published;
  f.save(receiptPath, receipt);
  f.gate(`${published}: published identity differs from offline record`);
  receipt.published = { ...f.json(pinsPath)[published], version_doi: "10.5281/zenodo.99999999" };
  f.save(receiptPath, receipt);
  f.gate(`${published}: published identity differs from offline record`);
});

test("a binding rejects a tag pointing to a different commit", t => {
  const f = fixture(t);
  const datasetTag = alternateSnapshot(f);
  bindDataset(f, datasetTag);
  const receipt = f.json(`release/${datasetTag}.json`);
  receipt.published = { commit: "9".repeat(40), version_doi: "10.5281/zenodo.99999999", source_archive_sha256: "9".repeat(64) };
  f.save(`release/${datasetTag}.json`, receipt);
  f.save(pinsPath, { ...f.json(pinsPath), [datasetTag]: receipt.published });
  f.gate(`Fetch the original ${datasetTag} tag from origin`);
  f.run("git", "tag", datasetTag, "HEAD");
  f.gate(`${datasetTag}: published tag commit`);
});

test("an alternate receipt with a null publication cannot override the same-version receipt", t => {
  const f = fixture(t);
  const datasetTag = alternateSnapshot(f);
  const packageVersion = published.slice(1);
  changeVersion(f, datasetTag.slice(1), packageVersion);
  f.save(pinsPath, { ...f.json(pinsPath), [datasetTag]: null });
  f.save(datasetBindingPath, { packageVersion, datasetTag });
  f.gate(`${published}: dataset binding conflicts with the same-version receipt`);
});

test("even a valid alternate publication cannot override the same-version receipt", t => {
  const f = fixture(t);
  const datasetTag = alternateSnapshot(f);
  const packageVersion = bindDataset(f, datasetTag);
  const path = `release/${datasetTag}.json`;
  const receipt = f.json(path);
  // Use a real Git tag and matching snapshot entirely inside the disposable clone.
  f.run("git", "add", "--", "CITATION.cff", ".zenodo.json", "catalog/pages.json");
  const tree = f.run("git", "write-tree").trim();
  const commit = f.run("git", "-c", "user.name=Release Fixture", "-c", "user.email=release-fixture@example.invalid",
    "commit-tree", tree, "-p", "HEAD", "-m", "Alternate dataset snapshot for release fixture").trim();
  f.run("git", "tag", datasetTag, commit);
  receipt.published = { commit, version_doi: "10.5281/zenodo.99999999", source_archive_sha256: "9".repeat(64) };
  f.save(path, receipt);
  f.save(pinsPath, { ...f.json(pinsPath), [datasetTag]: receipt.published });
  f.gate();

  changeVersion(f, packageVersion, published.slice(1));
  f.save(datasetBindingPath, { packageVersion: published.slice(1), datasetTag });
  f.gate(`${published}: dataset binding conflicts with the same-version receipt`);

  f.remove(datasetBindingPath);
  f.gate(`${published}: snapshot SHA-256 mismatch`);
  f.run("git", "restore", "--source", published, "--", ...Object.keys(f.json(receiptPath).sha256));
  f.gate();
});

test("a binding cannot ship in the package", t => {
  const f = fixture(t);
  bindDataset(f);
  const pkg = f.json("package.json");
  pkg.files.push(datasetBindingPath);
  f.save("package.json", pkg);
  f.gate("Dataset binding must stay in the release sources");
});

test("changing the bound npm and manifest versions together fails", t => {
  const f = fixture(t);
  const version = bindDataset(f);
  changeVersion(f, version, "2026.12.98-fixture.0");
  f.gate("Dataset binding npm package version");
});

const oldVersion = published.slice(1);
for (const [path, change, error] of [
  ["server.json", server => { server.version = oldVersion; }, "MCP manifest version"],
  ["server.json", server => { server.packages[0].version = oldVersion; }, "MCP npm package reference"],
  ["package-lock.json", lock => { lock.packages[""].version = oldVersion; }, 'package-lock.json packages[""] version'],
  ["package.json", pkg => { pkg.license = "ISC"; }, "npm license must agree with CITATION.cff"]
]) {
  test(`reject ${error} drift for a bound package`, t => {
    const f = fixture(t);
    bindDataset(f);
    const value = f.json(path);
    change(value);
    f.save(path, value);
    f.gate(error);
  });
}

test("reject a bound package whose MCP stdio reports a different version", t => {
  const f = fixture(t);
  bindDataset(f);
  const path = "mcp/server.ts";
  const source = f.read(path);
  const server = "new McpServer({ name, version },";
  assert.ok(source.includes(server));
  f.write(path, source.replace(server, 'new McpServer({ name, version: "0.0.0" },'));
  f.gate("MCP stdio package identity");
});

for (const path of ["datasets/hotel-resort-destination-urban-junk-fees-index-2026.json", "catalog/pages.json",
  "LICENSE", "CITATION.cff", ".zenodo.json", "kaggle/dataset-metadata.json"]) {
  test(`reject ${path} drift for a bound package`, t => {
    const f = fixture(t);
    bindDataset(f);
    f.write(path, f.read(path) + "\n");
    f.gate(`${published}: snapshot SHA-256 mismatch for ${path}`);
  });
}

test("changing data and refreshing the published receipt still fails against the tag", t => {
  const f = fixture(t);
  bindDataset(f);
  const path = "catalog/pages.json";
  const changed = f.read(path) + "\n";
  f.write(path, changed);
  const receipt = f.json(receiptPath);
  receipt.sha256[path] = sha256(changed);
  f.save(receiptPath, receipt);
  f.gate(`${published}: tag SHA-256 mismatch for ${path}`);
});

for (const phase of ["prepack", "postinstall"]) {
  test(`reject an unexpected dataset introduced by ${phase}`, t => {
    const f = fixture(t);
    const pkg = f.json("package.json");
    const extra = "datasets/release-fixture.json";
    const add = `echo '{}' > ${extra}`;
    if (phase === "prepack") {
      pkg.scripts.prepack += " && " + add;
      pkg.scripts.postpack = `rm ${extra}`;
    } else {
      pkg.scripts.postinstall = add;
    }
    f.save("package.json", pkg);
    f.gate(phase === "prepack" ? "Tarball member inventory" : "installed package file inventory");
  });

  test(`reject a receipted CSV changed by ${phase}`, t => {
    const f = fixture(t);
    const pkg = f.json("package.json");
    const csv = "datasets/hotel-resort-destination-urban-junk-fees-index-2026.csv";
    pkg.files.push(csv);
    const append = `echo fixture >> ${csv}`;
    if (phase === "prepack") {
      pkg.scripts.prepack += " && " + append;
      pkg.scripts.postpack = `git restore -- ${csv}`;
    } else {
      pkg.scripts.postinstall = append;
    }
    f.save("package.json", pkg);
    const tree = phase === "prepack" ? "tarball" : "installed package";
    f.gate(`${tree} SHA-256 mismatch for ${csv}`);
  });
}
