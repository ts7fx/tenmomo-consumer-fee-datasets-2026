import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "csv-parse/sync";
import { getDataset, listDatasets, queryFees } from "../dist/index.js";

const directory = new URL("../datasets/", import.meta.url);
const read = name => readFileSync(new URL(name, directory), "utf8");
const { datasets: catalog, pages } = listDatasets({ include_sources: true });
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const root = new URL("../", import.meta.url);
const readRoot = path => readFileSync(new URL(path, root));
const readJSON = path => JSON.parse(readRoot(path));
const tag = `v${readJSON("package.json").version}`;
assert.match(tag, /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
const receipt = readJSON(`release/${tag}.json`);
const citationFiles = [".zenodo.json", "CITATION.cff", "LICENSE", "catalog/pages.json", "kaggle/dataset-metadata.json"];
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: fileURLToPath(root) });

function verifySnapshotFile(path, bytes, expectedDigest, taggedCommit) {
  assert.equal(sha256(bytes), expectedDigest, `${tag}: SHA-256 mismatch for ${path}`);
  if (taggedCommit) {
    const taggedBytes = git("show", `${taggedCommit}:${path}`);
    assert.ok(bytes.equals(taggedBytes), `${tag}: ${path} differs from the tagged snapshot`);
  }
}

test("release files match the reviewed checksums and published tag", () => {
  const paths = [...citationFiles, ...readdirSync(directory).map(name => `datasets/${name}`)].sort();
  assert.deepEqual(Object.keys(receipt.sha256).sort(), paths);
  const taggedCommit = git("tag", "--list", tag).toString().trim()
    ? git("rev-parse", "--verify", `refs/tags/${tag}^{commit}`).toString().trim()
    : undefined;
  if (receipt.published) {
    assert.equal(taggedCommit, receipt.published.commit, `Fetch the original ${tag} tag from origin`);
  }
  for (const path of paths) {
    verifySnapshotFile(path, readRoot(path), receipt.sha256[path], taggedCommit);
  }
});

test("published checksums reject the staged Wyndham correction in both formats", () => {
  // Item 289 verified this correction for a future release. Apply it in memory.
  const publishedTag = "v2026.12.1";
  const archived = readJSON(`release/${publishedTag}.json`);
  const oldURL = "https://www.wyndhamgrandorlando.com/faq";
  const newURL = "https://www.wyndhamgrandorlando.com/faq-hotel-policies";
  for (const extension of ["csv", "json"]) {
    const path = `datasets/hotel-resort-destination-urban-junk-fees-index-2026.${extension}`;
    const original = git("show", `${archived.published.commit}:${path}`).toString("utf8");
    assert.equal(original.split(oldURL).length, 2);
    const changed = Buffer.from(original.replace(oldURL, newURL));
    assert.throws(() => verifySnapshotFile(path, changed, archived.sha256[path]), /SHA-256 mismatch/);
    assert.throws(() => verifySnapshotFile(path, changed, sha256(changed), archived.published.commit),
      /differs from the tagged snapshot/);
  }
});

test("catalog inventories every study and both formats in the 2026 release", () => {
  const ids = catalog.map(s => s.id);
  assert.equal(ids.length, receipt.study_count);
  assert.equal(catalog.reduce((n, s) => n + s.row_count, 0), receipt.row_count);
  for (const ext of [".json", ".csv"]) {
    assert.deepEqual(ids.map(id => id + ext), readdirSync(directory).filter(n => n.endsWith(ext)).sort());
  }
});

for (const s of catalog) {
  test(`${s.id} preserves every CSV cell, JSON type, citation and source label`, () => {
    const study = JSON.parse(read(s.id + ".json"));
    assert.deepEqual(getDataset(s.id), study);
    const [header, ...csv] = parse(read(s.id + ".csv"));
    const { rows, total } = queryFees({ dataset: s.id, limit: 50 });
    assert.equal(total, study.total_records);
    assert.equal(csv.length, total);
    assert.equal(s.row_count, total);
    assert.deepEqual(s.downloads, {
      csv: `https://tenmomo.com/datasets/${s.id}.csv`, json: `https://tenmomo.com/datasets/${s.id}.json`
    });
    assert.deepEqual(new Set(s.columns), new Set(header));
    assert.equal(header.length, s.columns.length);
    assert.equal(new Set(rows.map(r => r.record.rank)).size, total);
    assert.deepEqual(rows.map(r => r.record), study.records);
    assert.equal(`${study.study_slug}-2026`, s.id);
    assert.equal(study.url, "https://tenmomo.com/research/" + s.id);
    assert.ok(readme.includes(`(${study.url})`));
    assert.deepEqual(s.citation, {
      study_url: study.url, press_url: "https://tenmomo.com/press", publisher: study.publisher.name,
      license: "CC BY 4.0", license_url: "https://creativecommons.org/licenses/by/4.0/",
      attribution_html: study.attribution_html, measured_date: study.measured_date,
      calculator_urls: pages.filter(p => p.source_url === study.url).map(p => p.url)
    });
    assert.equal(study.license, s.citation.license);
    assert.equal(study.license_url, s.citation.license_url);
    assert.ok(s.citation.attribution_html.includes(study.url));
    const allSources = new Set();
    rows.forEach(({ record, sources, citation }, i) => {
      assert.deepEqual(citation, s.citation);
      assert.equal(csv[i].length, header.length);
      for (const [col, key] of header.entries()) {
        const v = record[key];
        assert.equal(csv[i][col], v !== null && typeof v === "object" ? JSON.stringify(v) : String(v ?? ""), `rank ${record.rank}, column ${key}`);
      }
      const expected = record.policy_url ? [{ label: record.policy_page ?? record.retailer, url: record.policy_url }] : [];
      if (record.policy_extra_url) expected.push({ label: record.policy_extra_label, url: record.policy_extra_url });
      assert.deepEqual(sources, expected);
      sources.forEach(ref => {
        assert.equal(new URL(ref.url).protocol, "https:");
        assert.ok(ref.label);
        allSources.add(JSON.stringify(ref));
      });
    });
    assert.deepEqual(new Set(s.primary_sources.map(ref => JSON.stringify(ref))), allSources);
    assert.deepEqual(s.source_hosts, [...new Set(s.primary_sources.map(s => new URL(s.url).hostname))].sort());
  });
}

test("registry manifest identifies the same npm release and stdio entry", () => {
  const json = f => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
  const pkg = json("../package.json");
  const manifest = json("../server.json");
  assert.equal(pkg.mcpName, manifest.name);
  assert.equal(pkg.version, manifest.version);
  assert.deepEqual(manifest.packages, [{ registryType: "npm", identifier: pkg.name,
    version: pkg.version, transport: { type: "stdio" } }]);
});

test("archive manifests cover the release files and distinguish the concept DOI", () => {
  const readRoot = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
  const zenodo = JSON.parse(readRoot(".zenodo.json"));
  const { resources } = JSON.parse(readRoot("kaggle/dataset-metadata.json"));
  assert.deepEqual(resources.map(r => r.path).sort(), readdirSync(directory).sort());
  const { version } = JSON.parse(readRoot("package.json"));
  assert.equal(zenodo.version, "v" + version);
  assert.ok(readRoot("CITATION.cff").includes(`version: "v${version}"`));
  const doi = "10.5281/zenodo.24749358";
  assert.ok(zenodo.description.includes("https://doi.org/" + doi));
  assert.ok(readRoot("CITATION.cff").includes(doi));
  assert.ok(!Object.hasOwn(zenodo, "doi"));
  for (const study of catalog) {
    assert.ok(zenodo.related_identifiers.some(r => r.identifier === study.citation.study_url));
  }
});
