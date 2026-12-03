import { z } from "zod";
import { calculators, calculatorSchema, getStudy, hitSchema, type Hit } from "./catalog.js";

const quantities = z.int().min(1).max(10000);
const hotel = z.strictObject({
  kind: z.literal("hotel_stay"), nights: quantities.describe("Nights charged the standard resort fee for one room.")
});
const stadium = z.strictObject({
  kind: z.literal("stadium_visit"), parking: z.enum(["none", "advance", "gate"]),
  bags: z.int().min(0).max(10000).describe("Number of bags checked at the published flat rate.")
});
const carWash = z.strictObject({
  kind: z.literal("car_wash"), price: z.enum(["monthly", "single"]), quantity: quantities
});
const scenarios = {
  hotel_stay: "hotel-resort-destination-urban-junk-fees-index-2026",
  stadium_visit: "stadium-parking-tailgate-bag-locker-fees-index-2026",
  car_wash: "car-wash-membership-cancel-billing-trap-fees-index-2026"
} as const;
const scenarioSchema = z.discriminatedUnion("kind", [hotel, stadium, carWash]);
export const estimateInput = z.strictObject({
  rank: z.int().positive().describe("Exact row rank in the study selected by scenario.kind."),
  base_cents: z.int().min(0).max(100000000000).describe("Entire USD subtotal before the selected charges, in cents. Include any other known costs here."),
  scenario: scenarioSchema
});
const line = z.object({
  label: z.string(), column: z.string(), source_value: z.int(), unit: z.enum(["USD cents", "parts per million"]),
  amount_cents: z.int()
});
export const estimateOutput = z.object({
  currency: z.literal("USD"), base_cents: z.int(), fee_cents: z.int(), total_cents: z.int(),
  scenario: scenarioSchema, line_items: z.array(line), assumptions: z.string(), calculator_url: z.url(), calculator: calculatorSchema, row: hitSchema
});

export type EstimateTrueTotalInput = z.input<typeof estimateInput>;
export type EstimateTrueTotalResult = z.output<typeof estimateOutput>;

function amount(row: Hit, field: string) {
  const value = row.record[field];
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`No published numeric ${field} for ${row.record.retailer}. See the row's policy terms.`);
  }
  return value;
}
export function estimateTrueTotal(args: EstimateTrueTotalInput): EstimateTrueTotalResult {
  const { rank, base_cents, scenario } = estimateInput.parse(args);
  const dataset = scenarios[scenario.kind];
  const entry = getStudy(dataset).rows.find(r => r.hit.record.rank === rank);
  if (!entry) throw new Error(`Unknown rank ${rank} in ${dataset}.`);
  const row = entry.hit;
  const calculator = calculators.find(page => page.source_url === row.citation.study_url);
  if (!calculator) throw new Error(`Missing calculator citation for ${dataset}.`);
  const line_items: z.infer<typeof line>[] = [];
  function addCharge(field: string, label: string, quantity: number) {
    const value = amount(row, field);
    const subtotal = value * quantity;
    line_items.push({ label, column: field, source_value: value, unit: "USD cents", amount_cents: subtotal });
    return subtotal;
  }

  let assumptions: string;
  switch (scenario.kind) {
    case "hotel_stay": {
      assumptions = "One room at the standard nightly fee. Fee tax is rounded once for the stay. Add room charges and room tax to the base subtotal. Loyalty waivers and optional services are excluded.";
      const fee = addCharge("base_c", "Nightly fee × nights", scenario.nights);
      const ppm = amount(row, "tax_ppm");
      const tax = Number((BigInt(fee) * BigInt(ppm) + 500000n) / 1000000n);
      line_items.push({ label: "Tax on the stay's fees", column: "tax_ppm", source_value: ppm, unit: "parts per million", amount_cents: tax });
      break;
    }
    case "stadium_visit":
      assumptions = "One event at the selected venue. Parking covers one standard vehicle when selected. Only the selected parking and flat bag charges are added.";
      if (scenario.parking !== "none") addCharge(`parking_${scenario.parking}_c`, "Parking", 1);
      if (scenario.bags > 0) addCharge("bag_c", "Bag storage × bags", scenario.bags);
      break;
    case "car_wash":
      assumptions = "Uses the row's sample location and plan. Monthly quantity counts billing periods and single quantity counts washes. Discounts and extra charges are excluded.";
      addCharge(scenario.price === "monthly" ? "monthly_c" : "single_c", "Selected price × quantity", scenario.quantity);
      break;
  }
  const fee_cents = line_items.reduce((sum, item) => sum + item.amount_cents, 0);
  return { currency: "USD" as const, base_cents, fee_cents, total_cents: base_cents + fee_cents,
    scenario, line_items, assumptions, calculator_url: calculator.url, calculator, row };
}
