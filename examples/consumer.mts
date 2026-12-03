import { getDataset, queryFees, type QueryFeesInput, type QueryFeesResult } from "@tenmomo/consumer-fees-mcp";

const dataset = "airline-carryon-bag-fees-index-2026";
const study = getDataset(dataset);
const filters: QueryFeesInput = { dataset, provider: "Allegiant" };
const result: QueryFeesResult = queryFees(filters);

console.log(study.title, study.measured_date);
for (const { record, sources } of result.rows) {
  const amount = record.published_gate_amount;
  if (typeof amount === "number") console.log(record.retailer, amount, sources[0]?.url);
}
