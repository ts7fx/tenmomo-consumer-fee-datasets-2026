import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { load } from "js-yaml";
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
  const pkg = readJSON("package.json");
  const manifest = readJSON("server.json");
  assert.equal(pkg.mcpName, manifest.name);
  assert.equal(pkg.version, manifest.version);
  const lock = readJSON("package-lock.json");
  assert.equal(lock.version, pkg.version, "package-lock.json version");
  assert.equal(lock.packages?.[""]?.version, pkg.version, "package-lock.json packages[\"\"] version");
  assert.deepEqual(manifest.packages, [{ registryType: "npm", identifier: pkg.name,
    version: pkg.version, transport: { type: "stdio" } }]);
});

test("archive manifests cover the release files and distinguish the concept DOI", () => {
  const zenodo = readJSON(".zenodo.json");
  const { resources } = readJSON("kaggle/dataset-metadata.json");
  assert.deepEqual(resources.map(r => r.path).sort(), readdirSync(directory).sort());
  assert.equal(zenodo.version, tag);
  const cff = load(readRoot("CITATION.cff").toString("utf8"));
  assert.equal(cff?.version, tag, "CITATION.cff root version");
  const doi = "10.5281/zenodo.24749358";
  assert.ok(zenodo.description.includes("https://doi.org/" + doi));
  assert.ok(readRoot("CITATION.cff").includes(doi));
  assert.ok(!Object.hasOwn(zenodo, "doi"));
  for (const study of catalog) {
    assert.ok(zenodo.related_identifiers.some(r => r.identifier === study.citation.study_url));
  }
});
