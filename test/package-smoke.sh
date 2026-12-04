#!/usr/bin/env bash
set -euo pipefail

workspace=$(cd "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT

cd "$workspace"
npm pack --pack-destination "$scratch"
mkdir "$scratch/consumer"
cd "$scratch/consumer"
npm init --yes > /dev/null
npm install "$scratch"/tenmomo-consumer-fees-mcp-*.tgz

installed="node_modules/@tenmomo/consumer-fees-mcp"
for source in "$workspace"/datasets/*.json; do
  cmp "$source" "$installed/datasets/${source##*/}"
done
for path in CITATION.cff catalog/pages.json; do
  cmp "$workspace/$path" "$installed/$path"
done

cp "$workspace/examples/consumer.mts" .
node "$workspace/node_modules/typescript/bin/tsc" --strict --noUncheckedIndexedAccess \
  --module NodeNext --target ES2022 --typeRoots "$workspace/node_modules/@types" --types node consumer.mts
node consumer.mjs

npx --offline tenmomo-fees list_datasets > catalog.json
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareMerchantOrCarrier, estimateTrueTotal, getDataset, listDatasets, parseDataset, queryFees } from "@tenmomo/consumer-fees-mcp";
import { createServer } from "@tenmomo/consumer-fees-mcp/server";

const catalog = JSON.parse(readFileSync("catalog.json", "utf8"));
assert.deepEqual(catalog, listDatasets());
assert.equal(catalog.datasets.length, 26);
assert.equal(queryFees().total, 383);
for (const { id, row_count } of catalog.datasets) {
  const study = getDataset(id);
  assert.equal(study.total_records, row_count);
  assert.deepEqual(parseDataset(study), study);
  assert.deepEqual(queryFees({ dataset: id, limit: 50 }).rows.map(hit => hit.record), study.records);
}

const dataset = "airline-carryon-bag-fees-index-2026";
const { rows } = queryFees({ dataset, provider: "Allegiant", keyword: "contract of carriage" });
assert.equal(rows.length, 1);
assert.equal(rows[0].record.published_gate_amount, 75);
const { comparisons } = compareMerchantOrCarrier({ dataset, providers: ["Allegiant", "Absent airline"] });
assert.deepEqual(comparisons.map(item => item.matches.length), [1, 0]);
assert.equal(estimateTrueTotal({ rank: 3, base_cents: 2000, scenario: { kind: "stadium_visit", parking: "gate", bags: 2 } }).total_cents, 9500);
await createServer().close();
JS

TENMOMO_TEST_CLI="$PWD/node_modules/.bin/tenmomo-fees" node --test "$workspace/test/stdio.test.js"
