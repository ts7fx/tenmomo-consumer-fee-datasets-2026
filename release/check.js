import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { datasetBindingPath, resolveDatasetTag, verifyPackageMetadata } from "./metadata.js";
import { governedDirectory, sha256, verifyReceipts } from "./receipts.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "consumer-fees-release-"));
const git = (...args) => execFileSync("git", args, { cwd: root });
const run = (cwd, command, ...args) => execFileSync(command, args, { cwd, stdio: "inherit" });
const reader = dir => path => readFileSync(join(dir, path));

function sourcePaths() {
  return git("ls-files", "-z", "--cached", "--others", "--exclude-standard").toString()
    .split("\0").filter(path => path && existsSync(join(root, path))).sort();
}

function inventory(dir, prefix = "") {
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap(entry => {
    const path = join(prefix, entry.name);
    if (entry.isDirectory()) return inventory(dir, path);
    assert.ok(entry.isFile(), `Expected a regular file at ${path}`);
    return path;
  }).sort();
}

function verifyTree(dir, expected, label, version, datasetTag) {
  assert.deepEqual(inventory(dir), Object.keys(expected).sort(), `${label} file inventory`);
  const read = reader(dir);
  for (const [path, hash] of Object.entries(expected)) {
    assert.equal(sha256(read(path)), hash, `${label} SHA-256 mismatch for ${path}`);
  }
  verifyPackageMetadata(read, version, datasetTag);
  console.log(`Verified ${Object.keys(expected).length} files in ${label}`);
}

try {
  // Freeze the working sources (including a new candidate receipt) before any npm lifecycle.
  // Generate the reference dist in isolation so stale local compiler output cannot authorize itself.
  const reference = join(scratch, "reference");
  mkdirSync(reference);
  const paths = sourcePaths();
  for (const path of paths) {
    assert.ok(lstatSync(join(root, path)).isFile(), `Expected a regular source file at ${path}`);
    mkdirSync(dirname(join(reference, path)), { recursive: true });
    copyFileSync(join(root, path), join(reference, path));
  }
  symlinkSync(join(root, "node_modules"), join(reference, "node_modules"), "dir");
  run(reference, process.execPath, join(root, "node_modules/typescript/bin/tsc"));
  const read = reader(reference);
  const pkg = JSON.parse(read("package.json"));
  const datasetTag = resolveDatasetTag(read, pkg.version);
  const receipt = verifyReceipts(datasetTag, paths, read, git, { requirePublished: datasetTag !== `v${pkg.version}` });
  verifyPackageMetadata(read, pkg.version, datasetTag);
  const lock = JSON.parse(read("package-lock.json"));
  assert.equal(lock.version, pkg.version, "package-lock.json version");
  assert.equal(lock.packages[""].version, pkg.version, 'package-lock.json packages[""] version');
  assert.equal(JSON.parse(read(".zenodo.json")).version, datasetTag, "Zenodo version");
  console.log(`Verified npm/MCP ${pkg.version} against dataset receipt ${datasetTag}`);

  // Use npm's own files/ignore/default rules. Every emitted file, including optional
  // receipted CSVs, must match the reference. Governed directories admit only receipt entries.
  const [plan] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--json"], { cwd: reference }));
  const expected = Object.fromEntries(plan.files.map(({ path }) => {
    assert.notEqual(path, datasetBindingPath, "Dataset binding must stay in the release sources");
    if (governedDirectory(path)) assert.ok(Object.hasOwn(receipt.sha256, path), `Unreceipted package file ${path}`);
    return [path, receipt.sha256[path] ?? sha256(read(path))];
  }));
  const required = ["CITATION.cff", "LICENSE", "catalog/pages.json", "docs/registry-submissions.md", "server.json", "package.json",
    ...Object.keys(receipt.sha256).filter(path => path.startsWith("datasets/") && path.endsWith(".json")),
    ...inventory(reference, "dist")];
  for (const path of required) assert.ok(Object.hasOwn(expected, path), `Missing public package file ${path}`);

  run(root, "npm", "test");
  run(root, "npm", "pack", "--pack-destination", scratch);
  const archives = readdirSync(scratch).filter(name => name.endsWith(".tgz"));
  assert.equal(archives.length, 1);
  const tarball = join(scratch, archives[0]);
  const members = execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" }).trimEnd().split("\n").sort();
  assert.deepEqual(members, Object.keys(expected).map(path => "package/" + path).sort(), "Tarball member inventory");
  run(scratch, "tar", "-xzf", tarball);
  verifyTree(join(scratch, "package"), expected, "tarball", pkg.version, datasetTag);

  const consumer = join(scratch, "consumer");
  mkdirSync(consumer);
  run(consumer, "npm", "init", "--yes");
  run(consumer, "npm", "install", "--no-audit", "--no-fund", tarball);
  verifyTree(join(consumer, "node_modules", pkg.name), expected, "installed package", pkg.version, datasetTag);

  assert.deepEqual(sourcePaths(), paths, "Checkout file inventory after packaging");
  for (const path of paths) {
    assert.ok(read(path).equals(readFileSync(join(root, path))), `Checkout changed during release check: ${path}`);
  }
  run(root, "bash", join(root, "test/package-smoke.sh"), consumer);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
