import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { listDatasets, queryFees } from "../dist/index.js";

const directory = new URL("../datasets/", import.meta.url);
const read = name => readFileSync(new URL(name, directory), "utf8");
const catalog = listDatasets({ include_sources: true }).datasets;
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

test("catalog inventories every study and both formats in the 2026 release", () => {
  const ids = catalog.map(s => s.id);
  assert.equal(ids.length, 15);
  assert.equal(catalog.reduce((n, s) => n + s.row_count, 0), 234);
  for (const ext of [".json", ".csv"]) {
    assert.deepEqual(ids.map(id => id + ext), readdirSync(directory).filter(n => n.endsWith(ext)).sort());
  }
});

for (const s of catalog) {
  test(`${s.id} preserves every CSV cell, JSON type, citation and source label`, () => {
    const study = JSON.parse(read(s.id + ".json"));
    const [header, ...csv] = parse(read(s.id + ".csv"));
    const { rows, total } = queryFees({ dataset: s.id, limit: 50 });
    assert.equal(total, study.total_records);
    assert.equal(csv.length, total);
    assert.equal(s.row_count, total);
    assert.deepEqual(new Set(s.columns), new Set(header));
    assert.equal(header.length, s.columns.length);
    assert.equal(new Set(rows.map(r => r.record.rank)).size, total);
    assert.deepEqual(rows.map(r => r.record), study.records);
    assert.equal(study.url, "https://tenmomo.com/research/" + s.id);
    assert.ok(readme.includes(`(${study.url})`));
    assert.deepEqual(s.citation, {
      study_url: study.url, press_url: "https://tenmomo.com/press", publisher: study.publisher.name,
      license: "CC BY 4.0", license_url: "https://creativecommons.org/licenses/by/4.0/",
      attribution_html: study.attribution_html, measured_date: study.measured_date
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
        assert.equal(csv[i][col], Array.isArray(v) ? JSON.stringify(v) : String(v ?? ""), `rank ${record.rank}, column ${key}`);
      }
      const expected = [{ label: record.policy_page, url: record.policy_url }];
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
