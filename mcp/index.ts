import { z } from "zod";
import { allRows, getStudy, hitSchema, metadataSchema, normalize, pageSchema, pages, studies } from "./catalog.js";
import { estimateInput, estimateOutput, estimateTrueTotal } from "./estimate.js";
export { estimateTrueTotal };
export type { Hit } from "./catalog.js";

const term = z.string().trim().min(1).max(180).regex(/[\p{L}\p{N}]/u, "Include a letter or digit.");
const dataset = term.describe("Exact dataset ID from list_datasets.");
const listInput = z.strictObject({
  keyword: term.optional().describe("Search study metadata, annual report and calculator titles, descriptions and URLs."),
  include_sources: z.boolean().optional().describe("Include every original primary policy label and URL in the catalog.")
});
const queryInput = z.strictObject({
  dataset: dataset.optional(),
  category: term.optional().describe("Study topic, beat or row category."),
  provider: term.optional().describe("Merchant, carrier, institution, brand or issuer named in a card's policy citation."),
  fee_type: term.optional().describe("Fee or policy terminology in the dataset ID, field names or row values."),
  keyword: term.optional().describe("Free-text terms across the record, category and source labels or URLs."),
  limit: z.int().min(1).max(50).default(10),
  offset: z.int().nonnegative().default(0)
});
const compareInput = z.strictObject({
  dataset,
  providers: z.array(term).min(2).max(8).describe("Two to eight distinct names in display order. Partial names can match multiple records.")
});
export function listDatasets(args: z.input<typeof listInput> = {}) {
  const { include_sources, keyword } = listInput.parse(args);
  const terms = tokens(keyword);
  const datasets = studies.filter(({ metadata: m }) =>
    matches(normalize([m.id, m.title, m.category, m.description, m.citation.study_url].join(" ")), terms)
  ).map(s => include_sources ? { ...s.metadata, primary_sources: s.primarySources } : s.metadata);
  return { datasets, pages: pages.filter(page => matches(normalize(Object.values(page).join(" ")), terms)) };
}
function tokens(value?: string) {
  return value ? normalize(value).split(" ") : [];
}
function matches(text: string, terms: string[]) {
  return terms.every(term => text.includes(term));
}
export function queryFees(args: z.input<typeof queryInput> = {}) {
  const filter = queryInput.parse(args);
  const rows = filter.dataset ? getStudy(filter.dataset).rows : allRows;
  const category = tokens(filter.category);
  const provider = tokens(filter.provider);
  const feeType = tokens(filter.fee_type);
  const keyword = tokens(filter.keyword);
  const selected = rows.filter(row => matches(row.category, category) && matches(row.provider, provider)
    && matches(row.feeText, feeType) && matches(row.keyword, keyword));
  const end = filter.offset + filter.limit;
  return { total: selected.length, offset: filter.offset, next_offset: end < selected.length ? end : null,
    rows: selected.slice(filter.offset, end).map(row => row.hit) };
}
export function compareMerchantOrCarrier(args: z.input<typeof compareInput>) {
  const { dataset, providers } = compareInput.parse(args);
  if (new Set(providers.map(normalize)).size !== providers.length) throw new Error("Supply distinct provider names.");
  const study = getStudy(dataset);
  const comparisons = providers.map(provider => {
    const terms = tokens(provider);
    return { provider, matches: study.rows.filter(row => matches(row.provider, terms)).map(row => row.hit) };
  });
  return { dataset, comparisons };
}

// MCP discovery, CLI help and invocation all use these same contracts.
function tool<I extends z.ZodObject, O extends z.ZodObject>(
  description: string, inputSchema: I, outputSchema: O, call: (args: z.input<I>) => z.input<O>
) {
  return { description, inputSchema, outputSchema, run: (args: unknown) => call(inputSchema.parse(args) as z.input<I>) };
}
export const tools = {
  list_datasets: tool("Search the fee studies, annual report and interactive calculators. Includes citations, measurement dates and live links.", listInput,
    z.object({ datasets: z.array(metadataSchema), pages: z.array(pageSchema) }), listDatasets),
  query_fees: tool("Find cited rows. Filters combine with AND. Results preserve original units, nulls and policy terms.", queryInput,
    z.object({ total: z.int(), offset: z.int(), next_offset: z.int().nullable(), rows: z.array(hitSchema) }), queryFees),
  compare_merchant_or_carrier: tool("Compare named providers within one study. Each provider has zero or more original, cited records.", compareInput,
    z.object({ dataset: z.string(), comparisons: z.array(z.object({ provider: z.string(), matches: z.array(hitSchema) })) }), compareMerchantOrCarrier),
  estimate_true_total: tool("Add selected standard hotel, stadium or car wash costs to a USD subtotal using one audited row. Missing prices produce an error.", estimateInput,
    estimateOutput, estimateTrueTotal)
};
