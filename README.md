# Tenmomo Consumer Fee Datasets 2026

[![CI](https://github.com/ts7fx/tenmomo-consumer-fee-datasets-2026/actions/workflows/ci.yml/badge.svg)](https://github.com/ts7fx/tenmomo-consumer-fee-datasets-2026/actions/workflows/ci.yml)

Tenmomo's 2026 collection covers published U.S. consumer fees, prices, and policies. It contains **234 records across 15 studies**, with each dataset available in CSV and JSON. Study citations, updates, and original downloads are available at the [Tenmomo Press and Data Hub](https://tenmomo.com/press).

| Study | Records | Measured | Scope and sources | Downloads |
| --- | ---: | --- | --- | --- |
| [Airline carry-on and gate-check fees](https://tenmomo.com/research/airline-carryon-bag-fees-index-2026) | 11 | 2026-11-25 | U.S. carrier baggage policies at the lowest regular domestic fare. | [CSV](datasets/airline-carryon-bag-fees-index-2026.csv) · [JSON](datasets/airline-carryon-bag-fees-index-2026.json) |
| [Airport currency exchange and conversion fees](https://tenmomo.com/research/airport-duty-free-currency-exchange-dcc-fees-index-2026) | 16 | 2026-11-28 | Airport exchange, card and ATM disclosures with a modeled USD comparison. | [CSV](datasets/airport-duty-free-currency-exchange-dcc-fees-index-2026.csv) · [JSON](datasets/airport-duty-free-currency-exchange-dcc-fees-index-2026.json) |
| [Apartment application, move-in and pet fees](https://tenmomo.com/research/apartment-application-broker-move-in-amenity-pet-rent-fees-index-2026) | 16 | 2026-11-28 | Selected property disclosures and state or local rules for upfront and recurring charges. | [CSV](datasets/apartment-application-broker-move-in-amenity-pet-rent-fees-index-2026.csv) · [JSON](datasets/apartment-application-broker-move-in-amenity-pet-rent-fees-index-2026.json) |
| [Auto dealer documentation fees](https://tenmomo.com/research/auto-dealer-doc-fees-index-2026) | 24 | 2026-11-25 | State caps, regulatory thresholds and selected uncapped disclosure rules. | [CSV](datasets/auto-dealer-doc-fees-index-2026.csv) · [JSON](datasets/auto-dealer-doc-fees-index-2026.json) |
| [Checking account maintenance and overdraft fees](https://tenmomo.com/research/bank-checking-overdraft-maintenance-fees-index-2026) | 12 | 2026-11-26 | Official fee schedules for 12 checking products across 11 institutions. | [CSV](datasets/bank-checking-overdraft-maintenance-fees-index-2026.csv) · [JSON](datasets/bank-checking-overdraft-maintenance-fees-index-2026.json) |
| [Car wash membership billing and cancellation](https://tenmomo.com/research/car-wash-membership-cancel-billing-trap-fees-index-2026) | 15 | 2026-11-28 | Published chain terms, regular monthly prices and cancellation deadlines. | [CSV](datasets/car-wash-membership-cancel-billing-trap-fees-index-2026.csv) · [JSON](datasets/car-wash-membership-cancel-billing-trap-fees-index-2026.json) |
| [Childcare registration, waitlist and late pickup fees](https://tenmomo.com/research/childcare-daycare-registration-waitlist-late-pickup-fees-index-2026) | 12 | 2026-11-28 | Selected enrollment terms, tuition pages and agency disclosures. | [CSV](datasets/childcare-daycare-registration-waitlist-late-pickup-fees-index-2026.csv) · [JSON](datasets/childcare-daycare-registration-waitlist-late-pickup-fees-index-2026.json) |
| [Food delivery fees](https://tenmomo.com/research/food-delivery-fees-index-2026) | 8 | 2026-11-25 | Standard U.S. memberships, order minimums and disclosed delivery or service charges. | [CSV](datasets/food-delivery-fees-index-2026.csv) · [JSON](datasets/food-delivery-fees-index-2026.json) |
| [Gym cancellation and freeze fees](https://tenmomo.com/research/gym-cancellation-freeze-fees-index-2026) | 20 | 2026-11-25 | National gym and studio policies with location and plan caveats. | [CSV](datasets/gym-cancellation-freeze-fees-index-2026.csv) · [JSON](datasets/gym-cancellation-freeze-fees-index-2026.json) |
| [Hotel resort and destination fees](https://tenmomo.com/research/hotel-resort-destination-urban-junk-fees-index-2026) | 17 | 2026-11-27 | Property and loyalty disclosures, tax sources and worked stay totals. | [CSV](datasets/hotel-resort-destination-urban-junk-fees-index-2026.csv) · [JSON](datasets/hotel-resort-destination-urban-junk-fees-index-2026.json) |
| [Private student and federal Parent PLUS loan fees](https://tenmomo.com/research/private-student-parent-plus-loan-origination-autopay-late-fees-index-2026) | 12 | 2026-11-28 | Federal rate and fee windows alongside selected private lender disclosures. | [CSV](datasets/private-student-parent-plus-loan-origination-autopay-late-fees-index-2026.csv) · [JSON](datasets/private-student-parent-plus-loan-origination-autopay-late-fees-index-2026.json) |
| [Stadium parking and bag storage fees](https://tenmomo.com/research/stadium-parking-tailgate-bag-locker-fees-index-2026) | 16 | 2026-11-28 | Posted venue and operator policies, flat per-bag charges and event-day examples. | [CSV](datasets/stadium-parking-tailgate-bag-locker-fees-index-2026.csv) · [JSON](datasets/stadium-parking-tailgate-bag-locker-fees-index-2026.json) |
| [Retail store credit card APRs](https://tenmomo.com/research/store-credit-card-apr-index-2026) | 25 | 2026-11-25 | Issuer disclosures for regular purchase APRs and financing terms. | [CSV](datasets/store-credit-card-apr-index-2026.csv) · [JSON](datasets/store-credit-card-apr-index-2026.json) |
| [Live-event ticket fees](https://tenmomo.com/research/ticket-junk-fees-index-2026) | 12 | 2026-11-25 | Published fee policies for 10 ticket platforms and two cinema comparisons. | [CSV](datasets/ticket-junk-fees-index-2026.csv) · [JSON](datasets/ticket-junk-fees-index-2026.json) |
| [Trash, recycling and dumpster rental fees](https://tenmomo.com/research/trash-recycling-bulk-pickup-dumpster-rental-overage-fees-index-2026) | 18 | 2026-11-28 | Municipal and provider schedules with market-specific worked examples. | [CSV](datasets/trash-recycling-bulk-pickup-dumpster-rental-overage-fees-index-2026.csv) · [JSON](datasets/trash-recycling-bulk-pickup-dumpster-rental-overage-fees-index-2026.json) |

## Offline MCP server and CLI

Run the TypeScript package with Node.js 20 or later. From a checkout containing the package, install the dependencies and build once. All subsequent lookups read the bundled JSON and run locally without an account, API key or network request.

```sh
npm ci
npm run build
node dist/cli.js list_datasets
node dist/cli.js query_fees '{"category":"airline","provider":"United","fee_type":"gate"}'
node dist/cli.js compare_merchant_or_carrier '{"dataset":"ticket-junk-fees-index-2026","providers":["Ticketmaster","TickPick"]}'
node dist/cli.js estimate_true_total '{"rank":3,"base_cents":2000,"scenario":{"kind":"stadium_visit","parking":"gate","bags":2}}'
```

The last command uses the Dodger Stadium row. A 2,000-cent ticket subtotal, 4,500 cents for gate parking and two bags at 1,500 cents each give **9,500 cents ($95)**. The result includes each source column, its contribution, the original venue policies, the study date and the calculator link.

| Tool | Inputs and output |
| --- | --- |
| `list_datasets` | Returns IDs, row counts, original columns, source domains, study citations and the exports’ measurement dates. Set `include_sources` to `true` for the complete list of cited policy pages and URLs. |
| `query_fees` | Combine `dataset`, `category`, `provider`, `fee_type` and `keyword`. Provider matches published retailer and brand names, plus issuer names in card policy labels. Terms use case-insensitive substring matching. Each result contains the original record and its citations. Page with `limit` (1–50, default 10) and `next_offset`. |
| `compare_merchant_or_carrier` | Choose one dataset and 2–8 distinct provider names. Results follow input order. A partial name can match several rows, and a missing name returns an empty list. |
| `estimate_true_total` | Supply a row `rank`, a whole-order `base_cents` subtotal and a `scenario`. Hotel stays use `nights` and round tax once for the stay. Stadium visits use `parking` (none, advance, gate) and `bags`. Car washes use `price` (monthly or single) and `quantity`. A selected charge needs a published numeric value. |

Use `node dist/cli.js TOOL --help` to print a tool's input schema. The scenarios select the hotel, stadium or car-wash study respectively. Find the rank with `query_fees` in that study. Include any other known costs in the base subtotal. Outputs retain the sample location, plan terms and measurement date. Airline gate figures can represent a maximum, a starting price or a surcharge. The original policy text explains which applies. This release covers the studies in the table above and has no live deal inventory.

### Connect an MCP client

From the built checkout, the following command prints a ready-to-paste configuration with the correct Node executable and server path. Paste the entry into Claude Desktop’s `claude_desktop_config.json` or Cursor’s `.cursor/mcp.json`, preserving any other servers, then restart the client. The same `mcpServers` entry works in Windsurf and Antigravity local stdio configurations.

```sh
node --input-type=module -e 'import {resolve} from "node:path"; console.log(JSON.stringify({mcpServers:{"tenmomo-fees":{command:process.execPath,args:[resolve("dist/cli.js"),"stdio"]}}},null,2))'
```

VS Code accepts the same command and arguments under `servers` in `.vscode/mcp.json`. For installation via a local tarball, npx examples and the proposed registry entry, see the [distribution guide](docs/registry-submissions.md).

MCP clients can read the catalog at `tenmomo://datasets` and each original JSON export at the `resource_uri` returned by `list_datasets`. The default server command uses newline-delimited JSON-RPC on stdin and stdout. Successful tool calls include structured content and an equivalent JSON text result.

### Programmatic use

Install the package from the archive produced by `npm pack` in the checkout. The package exports typed ESM functions and a server factory at `@tenmomo/consumer-fees-mcp/server`.

```js
import { queryFees } from "@tenmomo/consumer-fees-mcp";

const { rows } = queryFees({ provider: "Allegiant", category: "airline" });
for (const { record, sources, citation } of rows) {
  console.log(record.gate, sources[0].url, citation.measured_date);
}
```

The package indexes all 234 records at startup. A warm in-process search for the keyword `service fee` took about 0.05 ms at the 95th percentile across 10,000 local calls on Node 25. Process startup, JSON serialization and transport add time. Run `npm test` to check the exports, estimator arithmetic, CLI, tools and resources.

## Methodology

Tenmomo drew on primary sources such as official fee schedules, merchant terms, public agency guidance, and statutes. The linked studies explain what each sample covers, how fees were classified, and how any worked examples were calculated. Rows describe the named product, provider, venue, market, or jurisdiction as of the measurement date. Compare like for like across rows, and check the linked source before using a historical figure as a current quote.

The CSV files contain a header and one row per record. The JSON files include a `records` array plus the measurement date, study findings, and attribution metadata. Columns vary by study. Consult the study notes before treating a blank CSV field or a JSON null as zero. This repository preserves the bytes served by the original Tenmomo exports.

## License and attribution

Tenmomo licenses these datasets under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). When sharing the data or an adaptation, credit Tenmomo, link to the original study and the license, and indicate any changes. Keep the original attribution and any notices supplied with the data.

> Source: Tenmomo (2026), [Airline carry-on and gate-check fees](https://tenmomo.com/research/airline-carryon-bag-fees-index-2026), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted by selecting a subset of the original records.

For a citation covering the full collection, use [CITATION.cff](CITATION.cff) and link to the [Tenmomo Press and Data Hub](https://tenmomo.com/press).

## Kaggle packaging

Stage the files from `datasets/` alongside `kaggle/dataset-metadata.json` in one upload folder. Set the first segment of `id` to the publishing account or organization slug. Use Kaggle's keep-tabular option to preserve the original file formats.
