import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const metadata = [".zenodo.json", "CITATION.cff", "LICENSE", "catalog/pages.json", "kaggle/dataset-metadata.json"];
const tagPattern = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export const governedDirectory = path => /^(datasets|catalog|kaggle)\//.test(path);

function checkFiles(tag, receipt, paths, read, label) {
  const datasets = paths.filter(path => path.startsWith("datasets/"));
  const inventory = [...datasets, ...metadata].sort();
  assert.deepEqual(paths.filter(governedDirectory).sort(), inventory.filter(governedDirectory),
    `${tag}: ${label} governed directory inventory`);
  assert.deepEqual(Object.keys(receipt.sha256).sort(), inventory, `${tag}: ${label} receipt inventory`);
  const studies = datasets.filter(path => path.endsWith(".json"));
  assert.deepEqual(datasets.sort(), studies.flatMap(path => [path, path.slice(0, -5) + ".csv"]).sort(),
    `${tag}: paired study exports`);
  let rows = 0;
  for (const path of inventory) {
    const bytes = read(path);
    assert.equal(sha256(bytes), receipt.sha256[path], `${tag}: ${label} SHA-256 mismatch for ${path}`);
    if (studies.includes(path)) rows += JSON.parse(bytes).records.length;
  }
  assert.equal(studies.length, receipt.study_count, `${tag}: study count`);
  assert.equal(rows, receipt.row_count, `${tag}: row count`);
}

export function verifyReceipts(tag, sourcePaths, read, git, { requirePublished = false } = {}) {
  assert.match(tag, tagPattern, `${tag}: invalid dataset receipt tag`);
  const publications = JSON.parse(read("release/publications.json"));
  // Independently verified against the deposited ZIP and Zenodo record 24794910.
  // Retain this publication even when checking an untagged successor.
  assert.deepEqual(publications["v2026.12.1"], {
    commit: "f4bebfe092dd759940888041c971464962ee6ad6",
    version_doi: "10.5281/zenodo.24794910",
    source_archive_sha256: "cd47284f36b4398bbae873a956b72595858c21a8e8debd6d8556bb5c73fd1eb3"
  }, "v2026.12.1: retain the verified offline publication identity");
  const receipts = sourcePaths.filter(path => /^release\/v.*\.json$/.test(path))
    .map(path => path.slice("release/".length, -5));
  for (const required of [tag, ...Object.keys(publications)]) {
    assert.ok(receipts.includes(required), `Missing receipt for ${required}`);
  }
  if (requirePublished) {
    assert.ok(Object.hasOwn(publications, tag), `${tag}: dataset binding requires a published receipt`);
  }

  for (const name of receipts) {
    assert.match(name, tagPattern);
    const receipt = JSON.parse(read(`release/${name}.json`));
    const hasPublication = Object.hasOwn(publications, name);
    const identity = publications[name];
    if (hasPublication) {
      const invalid = `${name}: invalid publication identity in offline record`;
      assert.ok(identity && typeof identity === "object" && !Array.isArray(identity), invalid);
      assert.deepEqual(Object.keys(identity).sort(), ["commit", "source_archive_sha256", "version_doi"], invalid);
      assert.match(identity.commit, /^[a-f0-9]{40}$/, invalid);
      assert.match(identity.version_doi, /^10\.5281\/zenodo\.\d+$/, invalid);
      assert.match(identity.source_archive_sha256, /^[a-f0-9]{64}$/, invalid);
      assert.deepEqual(receipt.published, identity, `${name}: published identity differs from offline record`);
    } else {
      assert.ok(!Object.hasOwn(receipt, "published"), `${name}: publication missing from offline record`);
    }
    if (name === tag) checkFiles(tag, receipt, sourcePaths, read, "snapshot");
    if (!git("tag", "--list", name).length) {
      assert.ok(name === tag && !hasPublication, `Fetch the original ${name} tag from origin`);
      continue;
    }
    const commit = git("rev-parse", "--verify", `refs/tags/${name}^{commit}`).toString().trim();
    if (hasPublication) assert.equal(commit, identity.commit, `${name}: published tag commit`);
    const paths = git("ls-tree", "-rz", "--name-only", commit, "--", "datasets", "catalog", "kaggle").toString().split("\0").filter(Boolean);
    checkFiles(name, receipt, paths, path => git("cat-file", "blob", `${commit}:${path}`), "tag");
  }
  return JSON.parse(read(`release/${tag}.json`));
}
