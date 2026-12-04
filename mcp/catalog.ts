import { readFileSync, readdirSync } from "node:fs";
import { z } from "zod";
import { parseDataset, recordSchema, type Dataset } from "./dataset.js";

const source = z.object({ label: z.string(), url: z.url() });
const pageFields = { title: z.string(), description: z.string(), url: z.url() };
export const calculatorSchema = z.object({
  kind: z.literal("calculator"), ...pageFields, embed_url: z.url(), source_url: z.url()
});
export const pageSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("report"), ...pageFields }), calculatorSchema
]);
export const pages = freeze(z.array(pageSchema).parse(
  JSON.parse(readFileSync(new URL("../catalog/pages.json", import.meta.url), "utf8"))
));
export const calculators = pages.filter(page => page.kind === "calculator");

export const citationSchema = z.object({
  study_url: z.url(), press_url: z.url(), measured_date: z.string(), publisher: z.string(),
  license: z.string(), license_url: z.url(), attribution_html: z.string(), calculator_urls: z.array(z.url())
});
export const hitSchema = z.object({
  dataset: z.string(), record: recordSchema, citation: citationSchema, sources: z.array(source)
});
export const metadataSchema = z.object({
  id: z.string(), title: z.string(), category: z.string(), description: z.string(),
  row_count: z.int(), columns: z.array(z.string()), source_hosts: z.array(z.string()),
  downloads: z.object({ csv: z.url(), json: z.url() }),
  resource_uri: z.string(), citation: citationSchema, primary_sources: z.array(source).optional()
});
export type Hit = z.infer<typeof hitSchema>;
type Source = z.infer<typeof source>;
type Metadata = z.infer<typeof metadataSchema>;
type IndexedRow = { category: string; provider: string; feeText: string; keyword: string; feeAlias?: string; hit: Hit };
type IndexedStudy = {
  id: string;
  json: string;
  study: Dataset;
  rows: IndexedRow[];
  metadata: Metadata;
  primarySources: Source[];
};

// Shared return values can be passed to multiple callers without copying the index.
function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
export function normalize(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const directory = new URL("../datasets/", import.meta.url);
const files = readdirSync(directory).filter(name => name.endsWith("-2026.json")).sort();

function indexStudy(file: string): IndexedStudy {
  const id = file.slice(0, -5);
  const json = readFileSync(new URL(file, directory), "utf8");
  let input: unknown;
  try {
    input = JSON.parse(json);
  } catch (cause) {
    throw new Error(`Invalid JSON in ${file}.`, { cause });
  }
  const study = parseDataset(input, file);
  const citation = freeze({
    study_url: study.url, press_url: "https://tenmomo.com/press", measured_date: study.measured_date,
    publisher: study.publisher.name, license: study.license, license_url: study.license_url,
    attribution_html: study.attribution_html,
    calculator_urls: calculators.filter(page => page.source_url === study.url).map(page => page.url)
  });
  const references = new Map<string, Source>();
  const columns = new Set<string>();
  const rows = study.records.map(record => {
    const sources = record.policy_url ? [{ label: record.policy_page ?? record.retailer, url: record.policy_url }] : [];
    if (record.policy_extra_url && record.policy_extra_label) {
      sources.push({ label: record.policy_extra_label, url: record.policy_extra_url });
    }
    sources.forEach(item => references.set(JSON.stringify(item), item));
    const terms: string[] = [];
    for (const [key, value] of Object.entries(record)) {
      columns.add(key);
      if (value != null && !key.startsWith("policy_")) terms.push(key, typeof value === "object" ? JSON.stringify(value) : String(value));
    }
    const category = normalize([study.beat, id, record.category].join(" "));
    const feeText = normalize([id, ...terms].join(" "));
    // The live rental export calls the temporary card authorization a hold in this field.
    const feeAlias = id === "auto-rental-young-driver-additional-driver-fees-index-2026"
      && typeof record.debit_holds === "string" && normalize(record.debit_holds).split(" ").includes("hold")
      ? "authorization" : undefined;
    // Some card rows identify the issuer only in the policy citation.
    const issuer = id === "store-credit-card-apr-index-2026" ? record.policy_page : "";
    const provider = normalize([record.retailer, record.brand, issuer].join(" "));
    const keyword = normalize([feeText, category, study.title, study.description, record.policy_page, ...sources.flatMap(s => [s.label, s.url])].join(" "));
    return { category, provider, feeText, keyword, feeAlias, hit: freeze({ dataset: id, record, citation, sources }) };
  });
  const primarySources = freeze([...references.values()]);
  const metadata: Metadata = freeze({
    id, title: study.title, category: study.beat, description: study.description,
    row_count: rows.length, columns: [...columns], source_hosts: [...new Set(primarySources.map(s => new URL(s.url).hostname))].sort(),
    downloads: { csv: `https://tenmomo.com/datasets/${id}.csv`, json: `https://tenmomo.com/datasets/${id}.json` },
    resource_uri: `tenmomo://datasets/${id}`, citation
  });
  return { id, json, study, rows, metadata, primarySources };
}
export const studies = files.map(indexStudy);
export const allRows = studies.flatMap(study => study.rows);
const byId = new Map(studies.map(study => [study.id, study]));
export function getStudy(id: string) {
  const study = byId.get(id);
  if (!study) throw new Error(`Unknown dataset: ${id}. Use list_datasets for dataset IDs.`);
  return study;
}
