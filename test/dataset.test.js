import assert from "node:assert/strict";
import test from "node:test";
import { parseDataset } from "../dist/index.js";

const finding = { value: "1", label: "Example", text: "Example finding" };
const fixture = {
  schema_version: "1.0", study_slug: "fixture", title: "Fixture", beat: "Examples",
  description: "Example study", url: "https://example.org/study", measured_date: "2026-11-28",
  publisher: { name: "Example", legal_name: "Example LLC", url: "https://example.org", press_contact: "press@example.org" },
  license: "CC BY 4.0", license_url: "https://creativecommons.org/licenses/by/4.0/", attribution_html: "Example",
  headline: finding, key_findings: [finding], total_records: 2,
  records: [
    { rank: 1, retailer: "Venue A", fee_cents: null, policy_url: "https://example.org/policy" },
    { rank: 2, retailer: "Venue B", fee_cents: 0, tiers: [[100, null], [200, 500]], regional_cents: { NY: 200 } }
  ]
};

test("parseDataset preserves published column values and optional source fields", () => {
  assert.deepEqual(parseDataset(fixture), fixture);
});

const malformed = [
  ["count mismatch", study => { study.total_records = 3; }, /total_records/, /Expected 2/],
  ["duplicate rank", study => { study.records[1].rank = 1; }, /records\[1\]\.rank/, /Duplicate rank 1 from records\[0\]\.rank/],
  ["missing retailer", study => { delete study.records[0].retailer; }, /records\[0\]\.retailer/, /expected string/],
  ["blank retailer", study => { study.records[0].retailer = " "; }, /records\[0\]\.retailer/, /Expected a retailer name/],
  ["nonpositive rank", study => { study.records[0].rank = 0; }, /records\[0\]\.rank/, />0/],
  ["invalid policy URL", study => { study.records[0].policy_url = "invalid"; }, /records\[0\]\.policy_url/, /Invalid URL/],
  ["missing second policy label", study => { study.records[0].policy_extra_url = "https://example.org/terms"; },
    /records\[0\]\.policy_extra_label/, /Required when policy_extra_url/],
  ["missing second policy URL", study => { study.records[0].policy_extra_label = "Terms"; },
    /records\[0\]\.policy_extra_url/, /Required when policy_extra_label/],
  ["invalid column shape", study => { study.records[0].fee_cents = { estimated: { cents: 100 } }; },
    /records\[0\]\.fee_cents\.estimated/, /expected number/],
  ["invalid matrix cell", study => { study.records[1].tiers[1][0] = "200"; },
    /records\[1\]\.tiers\[1\]\[0\]/, /expected number/],
  ["invalid measurement date", study => { study.measured_date = "2026-02-30"; }, /measured_date/, /Invalid ISO date/],
  ["unsupported schema version", study => { study.schema_version = "2.0"; }, /schema_version/, /1\.0/]
];

for (const [name, edit, path, reason] of malformed) {
  test(`parseDataset identifies ${name}`, () => {
    const study = structuredClone(fixture);
    edit(study);
    assert.throws(() => parseDataset(study, "fixture.json"), error => {
      assert.match(error.message, /fixture\.json/);
      assert.match(error.message, path);
      assert.match(error.message, reason);
      return true;
    });
  });
}
