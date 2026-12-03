import { readFileSync, readdirSync } from "node:fs";
import { z } from "zod";

const source = z.object({ label: z.string(), url: z.url() });
const column = z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(z.number())]);
export const recordSchema = z.object({
  rank: z.int().positive(), retailer: z.string(), category: z.string(),
  policy_page: z.string(), policy_url: z.url(),
  policy_extra_label: z.string().optional(), policy_extra_url: z.url().optional()
}).catchall(column);
const studySchema = z.object({
  title: z.string(), beat: z.string(), description: z.string(), url: z.url(),
  measured_date: z.iso.date(), total_records: z.int(), publisher: z.object({ name: z.string() }),
  license: z.string(), license_url: z.url(), attribution_html: z.string(), records: z.array(recordSchema)
});
export const citationSchema = z.object({
  study_url: z.url(), press_url: z.url(), measured_date: z.string(), publisher: z.string(),
  license: z.string(), license_url: z.url(), attribution_html: z.string()
});
export const hitSchema = z.object({
  dataset: z.string(), record: recordSchema, citation: citationSchema, sources: z.array(source)
});
export const metadataSchema = z.object({
  id: z.string(), title: z.string(), category: z.string(), description: z.string(),
  row_count: z.int(), columns: z.array(z.string()), source_hosts: z.array(z.string()),
  resource_uri: z.string(), citation: citationSchema, primary_sources: z.array(source).optional()
});
export type Hit = z.infer<typeof hitSchema>;
type Source = z.infer<typeof source>;
type Metadata = z.infer<typeof metadataSchema>;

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

function indexStudy(file: string) {
  const id = file.slice(0, -5);
  const json = readFileSync(new URL(file, directory), "utf8");
  const study = studySchema.parse(JSON.parse(json));
  const citation = freeze({
    study_url: study.url, press_url: "https://tenmomo.com/press", measured_date: study.measured_date,
    publisher: study.publisher.name, license: study.license, license_url: study.license_url,
    attribution_html: study.attribution_html
  });
  const references = new Map<string, Source>();
  const columns = new Set<string>();
  const rows = study.records.map(record => {
    const sources = [{ label: record.policy_page, url: record.policy_url }];
    if (record.policy_extra_url && record.policy_extra_label) {
      sources.push({ label: record.policy_extra_label, url: record.policy_extra_url });
    }
    sources.forEach(item => references.set(JSON.stringify(item), item));
    const terms: string[] = [];
    for (const [key, value] of Object.entries(record)) {
      columns.add(key);
      if (value != null && !key.startsWith("policy_")) terms.push(key, String(value));
    }
    const category = normalize([study.beat, id, record.category].join(" "));
    const feeText = normalize([id, ...terms].join(" "));
    // Some card rows identify the issuer only in the policy citation.
    const issuer = id === "store-credit-card-apr-index-2026" ? record.policy_page : "";
    const provider = normalize([record.retailer, record.brand, issuer].join(" "));
    const keyword = normalize([feeText, category, ...sources.flatMap(s => [s.label, s.url])].join(" "));
    return { category, provider, feeText, keyword, hit: freeze({ dataset: id, record, citation, sources }) };
  });
  const primarySources = freeze([...references.values()]);
  const metadata: Metadata = freeze({
    id, title: study.title, category: study.beat, description: study.description,
    row_count: rows.length, columns: [...columns], source_hosts: [...new Set(primarySources.map(s => new URL(s.url).hostname))].sort(),
    resource_uri: `tenmomo://datasets/${id}`, citation
  });
  return { id, json, rows, metadata, primarySources };
}
export const studies = files.map(indexStudy);
export const allRows = studies.flatMap(study => study.rows);
const byId = new Map(studies.map(study => [study.id, study]));
export function getStudy(id: string) {
  const study = byId.get(id);
  if (!study) throw new Error(`Unknown dataset: ${id}. Use list_datasets for dataset IDs.`);
  return study;
}
