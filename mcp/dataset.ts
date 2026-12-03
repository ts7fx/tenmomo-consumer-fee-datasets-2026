import { z } from "zod";

const columnSchema = z.union([
  z.string(), z.number(), z.boolean(), z.null(), z.array(z.number()),
  z.array(z.array(z.number().nullable())), z.record(z.string(), z.number())
]);
export const recordSchema = z.object({
  rank: z.int().positive(), retailer: z.string(), category: z.string().optional(),
  policy_page: z.string().optional(), policy_url: z.url().optional(),
  policy_extra_label: z.string().optional(), policy_extra_url: z.url().optional()
}).catchall(columnSchema);

const finding = z.object({ value: z.string(), label: z.string(), text: z.string() });
const datasetSchema = z.object({
  schema_version: z.literal("1.0"), study_slug: z.string(),
  title: z.string(), beat: z.string(), description: z.string(), url: z.url(),
  measured_date: z.iso.date(), total_records: z.int().nonnegative(),
  publisher: z.object({ name: z.string(), legal_name: z.string(), url: z.url(), press_contact: z.email() }),
  license: z.string(), license_url: z.url(), attribution_html: z.string(),
  headline: finding, key_findings: z.array(finding), records: z.array(recordSchema)
}).superRefine((study, ctx) => {
  if (study.total_records !== study.records.length) {
    ctx.addIssue({ code: "custom", path: ["total_records"], message: `Expected ${study.records.length} to match records.length.` });
  }
  const rankIndices = new Map<number, number>();
  for (const [i, row] of study.records.entries()) {
    const first = rankIndices.get(row.rank);
    if (first === undefined) rankIndices.set(row.rank, i);
    else ctx.addIssue({ code: "custom", path: ["records", i, "rank"], message: `Duplicate rank ${row.rank} from records[${first}].rank.` });
    if (!row.retailer.trim()) {
      ctx.addIssue({ code: "custom", path: ["records", i, "retailer"], message: "Expected a retailer name." });
    }
    if (row.policy_extra_url && !row.policy_extra_label?.trim()) {
      ctx.addIssue({ code: "custom", path: ["records", i, "policy_extra_label"], message: "Required when policy_extra_url is present." });
    }
    if (row.policy_extra_label !== undefined && !row.policy_extra_url) {
      ctx.addIssue({ code: "custom", path: ["records", i, "policy_extra_url"], message: "Required when policy_extra_label is present." });
    }
  }
});

export type DatasetColumn = z.output<typeof columnSchema>;
export type DatasetRecord = z.output<typeof recordSchema>;
export type Dataset = z.output<typeof datasetSchema>;

function issueDepth(issues: z.core.$ZodIssue[]) {
  return issues.reduce((depth, issue) => Math.max(depth, issue.path.length), 0);
}

function columnIssues(issue: z.core.$ZodIssue): z.core.$ZodIssue[] {
  if (issue.code !== "invalid_union") return [issue];
  // Prefer the alternative that reached a cell inside a list, matrix or numeric map.
  const alternatives = issue.errors.map(issues => ({ issues, depth: issueDepth(issues) }));
  alternatives.sort((a, b) => b.depth - a.depth || a.issues.length - b.issues.length);
  const closest = alternatives[0];
  if (!closest?.depth) {
    return [{ ...issue, message: "Expected a string, number, boolean, null, numeric list, numeric matrix or numeric map." }];
  }
  return closest.issues.map(child => ({ ...child, path: [...issue.path, ...child.path] }));
}

/** Validate a decoded Tenmomo JSON export. Use source to identify it in validation errors. */
export function parseDataset(input: unknown, source = "dataset"): Dataset {
  const result = datasetSchema.safeParse(input);
  if (result.success) return result.data;
  const issues = result.error.issues.flatMap(columnIssues);
  throw new Error(`Invalid dataset (${source})\n${z.prettifyError({ issues })}`, { cause: result.error });
}
