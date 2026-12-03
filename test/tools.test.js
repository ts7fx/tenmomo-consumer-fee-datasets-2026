import assert from "node:assert/strict";
import test from "node:test";
import { compareMerchantOrCarrier, estimateTrueTotal, getDataset, listDatasets, queryFees } from "../dist/index.js";

const airlines = "airline-carryon-bag-fees-index-2026";
const hotels = "hotel-resort-destination-urban-junk-fees-index-2026";

test("pagination covers each row exactly once and ends cleanly", () => {
  const keys = new Set();
  let offset = 0;
  do {
    const page = queryFees({ offset, limit: 7 });
    for (const hit of page.rows) keys.add(hit.dataset + "/" + hit.record.rank);
    offset = page.next_offset;
  } while (offset !== null);
  assert.equal(keys.size, 383);
  assert.deepEqual(queryFees({ offset: 400 }), { total: 383, next_offset: null, offset: 400, rows: [] });
});

test("provider, issuer, category, fee type and keyword filters combine", () => {
  const result = queryFees({ category: "airline", provider: "UNITED", fee_type: "gate", keyword: "lobby" });
  assert.deepEqual(result.rows.map(h => [h.dataset, h.record.retailer]), [[airlines, "United Airlines"]]);
  assert.ok(queryFees({ provider: "Synchrony" }).rows.some(h => h.record.retailer === "Amazon Store Card"));
  assert.equal(queryFees({ dataset: hotels, provider: "United" }).total, 0);
  assert.ok(queryFees({ category: "charged on points", provider: "bonvoy" }).total > 0);
  assert.ok(queryFees({ keyword: "time travel toll" }).total === 0);
});

test("comparison retains absent providers, policy conditions and unknown prices", () => {
  const { comparisons } = compareMerchantOrCarrier({ dataset: airlines, providers: ["Hawaiian", "United", "Absent Co"] });
  assert.equal(comparisons[0].matches[0].record.published_gate_amount, null);
  assert.match(comparisons[1].matches[0].record.gate, /starts at \$75/);
  assert.deepEqual(comparisons[2], { provider: "Absent Co", matches: [] });
  assert.throws(() => compareMerchantOrCarrier({ dataset: airlines, providers: ["United", "UNITED "] }), /distinct/);
});

test("shared index values resist mutation by programmatic callers", () => {
  const hit = queryFees({ limit: 1 }).rows[0];
  assert.throws(() => { hit.record.rank = 99; }, TypeError);
  assert.throws(() => { listDatasets().datasets[0].citation.license = ""; }, TypeError);
  assert.equal(queryFees({ limit: 1 }).rows[0].record.rank, 1);
});

test("reading a bundled study gives the caller an independent copy", () => {
  const study = getDataset(airlines);
  study.records[0].retailer = "Edited";
  assert.notEqual(getDataset(airlines).records[0].retailer, "Edited");
  assert.notEqual(queryFees({ dataset: airlines, limit: 1 }).rows[0].record.retailer, "Edited");
  assert.throws(() => getDataset("../package.json"), /Unknown dataset/);
});

test("hotel integer arithmetic reproduces every one- and four-night published fee", () => {
  for (const { record } of queryFees({ dataset: hotels, limit: 50 }).rows) {
    for (const nights of [1, 4]) {
      const result = estimateTrueTotal({ rank: record.rank, base_cents: 10000, scenario: { kind: "hotel_stay", nights } });
      assert.equal(result.fee_cents, record[`tot${nights}_c`]);
      assert.equal(result.total_cents, 10000 + result.fee_cents);
      assert.equal(result.calculator_url, "https://tenmomo.com/tools#hotel-resort-fee");
    }
  }
});

test("stadium estimate uses explicit parking and bag choices, including zero", () => {
  const calc = (rank, parking, bags) => estimateTrueTotal({
    rank, base_cents: 2000, scenario: { kind: "stadium_visit", parking, bags }
  });
  const result = calc(3, "gate", 2);
  assert.equal(result.total_cents, 9500);
  assert.equal(result.calculator_url, "https://tenmomo.com/tools#stadium-parking-bag-cost");
  assert.deepEqual(result.line_items.map(i => [i.column, i.amount_cents]), [["parking_gate_c", 4500], ["bag_c", 3000]]);
  assert.equal(calc(3, "advance", 0).fee_cents, 4000);
  assert.equal(calc(2, "none", 0).fee_cents, 0);
  assert.throws(() => calc(2, "gate", 0), /No published/);
  assert.throws(() => calc(2, "none", 1), /No published/);
});

test("car wash total keeps monthly and per-wash units separate", () => {
  const calc = price => estimateTrueTotal({ rank: 2, base_cents: 0, scenario: { kind: "car_wash", price, quantity: 3 } });
  assert.equal(calc("monthly").total_cents, 13497);
  assert.equal(calc("single").total_cents, 8700);
  assert.equal(calc("single").calculator_url, "https://tenmomo.com/tools#car-wash-membership-breakeven");
});

test("invalid inputs cannot select unknown rows, studies or ambiguous amounts", () => {
  for (const args of [{ limit: -1 }, { limit: 51 }, { offset: 1.5 }, { keyword: "  " }, { provider: "?" },
    { surprise: true }, { dataset: "../package.json" }]) assert.throws(() => queryFees(args));
  const args = { rank: 1, base_cents: 100, scenario: { kind: "hotel_stay", nights: 2 } };
  for (const change of [{ rank: 999 }, { rank: 0 }, { base_cents: -1 }, { base_cents: 1.5 },
    { base_cents: Number.MAX_SAFE_INTEGER }, { scenario: { kind: "hotel_stay", nights: 0 } },
    { scenario: { kind: "ticket", price: 42 } }]) assert.throws(() => estimateTrueTotal({ ...args, ...change }));
});
