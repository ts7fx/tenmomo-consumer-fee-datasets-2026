#!/usr/bin/env bash
set -euo pipefail

workspace=$(cd "$(dirname "$0")/.." && pwd)
if [[ $# -eq 0 ]]; then
  exec node "$workspace/release/check.js"
fi
cd "$1"

cp "$workspace/examples/consumer.mts" .
node "$workspace/node_modules/typescript/bin/tsc" --strict --noUncheckedIndexedAccess \
  --module NodeNext --target ES2022 --typeRoots "$workspace/node_modules/@types" --types node consumer.mts
node consumer.mjs

"./node_modules/.bin/tenmomo-fees" list_datasets > catalog.json
"./node_modules/.bin/tenmomo-fees" query_fees '{"dataset":"hotel-resort-destination-urban-junk-fees-index-2026","limit":50}' > hotel.json
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compareMerchantOrCarrier, estimateTrueTotal, getDataset, listDatasets, parseDataset, queryFees } from "@tenmomo/consumer-fees-mcp";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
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

const args = { dataset: "hotel-resort-destination-urban-junk-fees-index-2026", limit: 50 };
const hotel = JSON.parse(readFileSync("hotel.json", "utf8"));
assert.deepEqual(hotel, queryFees(args));
const client = new Client({ name: "package-smoke", version: "1" });
try {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ["./node_modules/.bin/tenmomo-fees"] }));
  assert.deepEqual((await client.callTool({ name: "query_fees", arguments: args })).structuredContent, hotel);
} finally {
  await client.close();
}
console.log("Verified hotel query parity across installed SDK, CLI and MCP stdio");
JS

TENMOMO_TEST_CLI="$PWD/node_modules/.bin/tenmomo-fees" node --test "$workspace/test/stdio.test.js"
