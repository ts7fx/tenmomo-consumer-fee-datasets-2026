import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = path => readFileSync(join(root, path));
const readJSON = path => JSON.parse(read(path));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: root });
const citationFiles = [".zenodo.json", "CITATION.cff", "LICENSE", "catalog/pages.json", "kaggle/dataset-metadata.json"];
const tagPattern = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const isStudyJSON = path => path.startsWith("datasets/") && path.endsWith(".json");

function verifyReceipt(tag, receipt, datasetPaths, readFile, snapshot) {
  const paths = [...citationFiles, ...datasetPaths].sort();
  assert.deepEqual(Object.keys(receipt.sha256).sort(), paths, `${tag}: ${snapshot} file inventory`);
  const verified = {};
  let studyCount = 0;
  let rowCount = 0;
  for (const path of paths) {
    const bytes = readFile(path);
    const digest = sha256(bytes);
    assert.equal(digest, receipt.sha256[path], `${tag}: ${snapshot} SHA-256 mismatch for ${path}`);
    verified[path] = digest;
    if (isStudyJSON(path)) {
      studyCount++;
      rowCount += JSON.parse(bytes).records.length;
    }
  }
  assert.equal(studyCount, receipt.study_count, `${tag}: ${snapshot} study count`);
  assert.equal(rowCount, receipt.row_count, `${tag}: ${snapshot} row count`);
  return verified;
}

function verifySource() {
  const version = `v${readJSON("package.json").version}`;
  assert.match(version, tagPattern);
  const publications = readJSON("release/publications.json");
  const receipts = new Map(readdirSync(join(root, "release"))
    .filter(name => name.endsWith(".json"))
    .map(name => name.slice(0, -5))
    .filter(tag => tagPattern.test(tag))
    .map(tag => [tag, readJSON(`release/${tag}.json`)]));
  assert.ok(receipts.has(version), `Missing receipt for ${version}`);
  for (const tag of Object.keys(publications)) {
    assert.ok(receipts.has(tag), `Missing receipt for published ${tag}`);
  }

  // Check historical publications against the offline record and tagged files.
  for (const [tag, receipt] of receipts) {
    const published = Object.hasOwn(publications, tag);
    if (published || Object.hasOwn(receipt, "published")) {
      assert.ok(published, `${tag}: publication missing from the offline record`);
      const identity = publications[tag];
      assert.match(identity.commit, /^[a-f0-9]{40}$/);
      assert.match(identity.version_doi, /^10\.5281\/zenodo\.\d+$/);
      assert.match(identity.source_archive_sha256, /^[a-f0-9]{64}$/);
      assert.deepEqual(receipt.published, identity, `${tag}: published identity differs from the offline record`);
    }

    if (!published && tag !== version) continue;
    const tagged = git("tag", "--list", tag).toString().trim();
    assert.ok(tagged || !published, `Fetch the original ${tag} tag from origin`);
    if (!tagged) continue;

    const commit = git("rev-parse", "--verify", `refs/tags/${tag}^{commit}`).toString().trim();
    if (published) {
      assert.equal(commit, publications[tag].commit, `${tag}: tag differs from the offline publication commit`);
    }
    const paths = git("ls-tree", "-r", "--name-only", "-z", commit, "--", "datasets").toString().split("\0").filter(Boolean);
    verifyReceipt(tag, receipt, paths, path => git("show", `${commit}:${path}`), "tag");
  }

  const datasetPaths = readdirSync(join(root, "datasets")).map(name => `datasets/${name}`);
  const source = verifyReceipt(version, receipts.get(version), datasetPaths, read, "checkout");
  for (const path of ["package.json", "package-lock.json", "server.json"]) {
    source[path] = sha256(read(path));
  }
  const installed = Object.fromEntries(Object.entries(source).filter(([path]) =>
    isStudyJSON(path) || ["LICENSE", "CITATION.cff", "catalog/pages.json", "package.json", "server.json"].includes(path)));
  return { source, installed };
}

function verifyFiles(directory, files, label) {
  for (const [path, expected] of Object.entries(files)) {
    const file = join(directory, path);
    assert.equal(sha256(readFileSync(file)), expected, `${label} SHA-256 mismatch for ${path}`);
  }
}

const { source, installed } = verifySource();
const scratch = mkdtempSync(join(tmpdir(), "tenmomo-release-"));
const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: "inherit" });
try {
  run("npm", ["pack", "--pack-destination", scratch], root);
  const archives = readdirSync(scratch).filter(name => name.endsWith(".tgz"));
  assert.equal(archives.length, 1, "Expected one packed tarball");
  const consumer = join(scratch, "consumer");
  mkdirSync(consumer);
  run("npm", ["init", "--yes"], consumer);
  run("npm", ["install", join(scratch, archives[0])], consumer);
  verifyFiles(join(consumer, "node_modules/@tenmomo/consumer-fees-mcp"), installed, "Installed package");
  verifyFiles(root, source, "Checkout after packing");
  console.log(`Verified ${Object.keys(installed).length} installed files against pre-pack digests`);
  run("bash", [join(root, "test/package-smoke.sh"), consumer], root);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
