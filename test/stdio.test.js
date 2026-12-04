import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, before, describe, it, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const cli = process.env.TENMOMO_TEST_CLI ?? fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const cliURL = pathToFileURL(realpathSync(cli));
const airlines = "airline-carryon-bag-fees-index-2026";
const hotel = "hotel-resort-destination-urban-junk-fees-index-2026";
const client = new Client({ name: "integration-test", version: "1" });

describe("MCP client using JSON-RPC over child process stdio", () => {
  before(async () => {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli], cwd: tmpdir(), env: {} }));
  });
  after(() => client.close());
  async function call(name, args) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, result.content[0]?.text);
    assert.deepEqual(result.structuredContent, JSON.parse(result.content[0].text));
    return result.structuredContent;
  }
  it("negotiates tool and resource capabilities and publishes typed contracts", async () => {
    const { name, version } = JSON.parse(readFileSync(new URL("../package.json", cliURL), "utf8"));
    assert.deepEqual(client.getServerVersion(), { name, version }, "MCP stdio package identity");
    const caps = client.getServerCapabilities();
    assert.ok(caps.tools && caps.resources);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name).sort(), ["compare_merchant_or_carrier", "estimate_true_total", "list_datasets", "query_fees"]);
    for (const t of tools) {
      assert.equal(t.inputSchema.type, "object");
      assert.equal(t.outputSchema.type, "object");
      assert.equal(t.annotations.readOnlyHint, true);
    }
  });
  it("lists measured studies with the exact primary sources", async () => {
    const { datasets } = await call("list_datasets", { include_sources: true });
    assert.equal(datasets.length, 26);
    const s = datasets.find(s => s.id === airlines);
    assert.equal(s.row_count, 11);
    assert.equal(s.citation.measured_date, "2026-11-25");
    assert.ok(s.primary_sources.some(ref => ref.url === "https://www.allegiantair.com/contract-carriage"));
    assert.equal(s.citation.study_url, "https://tenmomo.com/research/" + airlines);
  });
  it("queries and compares published records in every study", async () => {
    const { datasets } = await call("list_datasets", {});
    for (const { id, row_count } of datasets) {
      const { records, url } = JSON.parse(readFileSync(new URL(`../datasets/${id}.json`, cliURL), "utf8"));
      const providers = [...new Set(records.map(row => row.retailer))].slice(0, 2);
      const { rows, total } = await call("query_fees", { dataset: id, limit: 2 });
      assert.equal(total, row_count);
      assert.deepEqual(rows.map(r => r.record), records.slice(0, 2));
      const { comparisons } = await call("compare_merchant_or_carrier", { dataset: id, providers });
      for (const { provider, matches } of comparisons) {
        assert.ok(matches.some(m => m.record.retailer === provider && m.citation.study_url === url));
      }
    }
  });
  it("finds the annual report and every calculator with its published source", async () => {
    const { pages } = await call("list_datasets", {});
    const calculators = pages.filter(p => p.kind === "calculator");
    assert.equal(new Set(calculators.map(p => p.url)).size, 11);
    const report = pages.filter(p => p.kind === "report");
    assert.deepEqual(report.map(p => p.url), ["https://tenmomo.com/research/state-of-consumer-hidden-fees-2026"]);
    assert.deepEqual((await call("list_datasets", { keyword: "annual report" })).pages, report);
    for (const page of pages) {
      const result = await call("list_datasets", { keyword: page.title });
      assert.ok(result.pages.some(p => p.url === page.url));
      if (page.kind === "calculator") {
        const id = new URL(page.url).hash.slice(1);
        assert.equal(page.url, `https://tenmomo.com/tools#${id}`);
        assert.equal(page.embed_url, `https://tenmomo.com/embed/calculators/${id}`);
        assert.match(page.source_url, /^https:\/\/tenmomo\.com\/(research|tools)\//);
      }
    }
    assert.deepEqual(await call("list_datasets", { keyword: "time travel toll" }), { datasets: [], pages: [] });
  });
  it("searches all studies including row-level source labels", async () => {
    const result = await call("query_fees", { category: "airline", provider: "Allegiant", keyword: "contract of carriage" });
    assert.equal(result.total, 1);
    const row = result.rows[0];
    assert.equal(row.record.published_gate_amount, 75);
    assert.deepEqual(row.sources[1], { label: "Contract of carriage", url: "https://www.allegiantair.com/contract-carriage" });
  });
  it("compares two providers while preserving a third empty result", async () => {
    const { comparisons } = await call("compare_merchant_or_carrier", { dataset: hotel, providers: ["Bellagio", "Caesars Palace", "Absent hotel"] });
    assert.deepEqual(comparisons.map(p => p.matches.map(m => m.record.tot4_c)), [[24944], [24921], []]);
  });
  it("returns deterministic line items, source and calculator link", async () => {
    const args = { base_cents: 50000, rank: 2, scenario: { kind: "hotel_stay", nights: 4 } };
    const result = await call("estimate_true_total", args);
    assert.equal(result.total_cents, 74921);
    assert.deepEqual(result.scenario, args.scenario);
    assert.equal(result.calculator_url, "https://tenmomo.com/tools#hotel-resort-fee");
    assert.equal(result.calculator.url, result.calculator_url);
    assert.equal(result.calculator.source_url, result.row.citation.study_url);
    assert.deepEqual(result, await call("estimate_true_total", args));
  });
  it("lists and reads the bundled exports and catalog", async () => {
    const { resources } = await client.listResources();
    assert.equal(resources.length, 27);
    for (const resource of resources) {
      const { contents: [content] } = await client.readResource({ uri: resource.uri });
      assert.equal(content.uri, resource.uri);
      assert.equal(content.mimeType, "application/json");
      if (resource.uri === "tenmomo://datasets") assert.equal(JSON.parse(content.text).datasets.length, 26);
      else assert.equal(content.text, readFileSync(new URL(`../datasets/${resource.name}.json`, cliURL), "utf8"));
    }
    await assert.rejects(client.readResource({ uri: "tenmomo://datasets/unknown" }), /not found/i);
  });
  it("rejects invalid arguments and unavailable values and continues serving", async () => {
    for (const [name, args] of [
      ["query_fees", { limit: 0 }], ["query_fees", { typo: "United" }],
      ["list_datasets", { include_sources: "yes" }], ["compare_merchant_or_carrier", { dataset: hotel, providers: [] }],
      ["estimate_true_total", { base_cents: 10, rank: 1, scenario: { kind: "stadium_visit", parking: "advance", bags: 1 } }]
    ]) {
      const result = await client.callTool({ name, arguments: args });
      assert.equal(result.isError, true);
      assert.ok(result.content[0].text);
    }
    assert.equal((await call("query_fees", { provider: "Absent shop" })).total, 0);
  });
});

test("CLI tool calls, help and failure exits work outside the checkout", () => {
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: tmpdir(), encoding: "utf8" });
  const page = run("query_fees", JSON.stringify({ dataset: airlines, provider: "Delta" }));
  assert.equal(page.status, 0, page.stderr);
  assert.equal(JSON.parse(page.stdout).total, 1);
  assert.match(run("--help").stdout, /estimate_true_total/);
  assert.equal(JSON.parse(run("query_fees", "--help").stdout).type, "object");
  for (const args of [["toString"], ["query_fees", "{"], ["list_datasets", "{}", "extra"], ["query_fees", '{"limit":-1}']]) {
    const out = run(...args);
    assert.equal(out.status, 1);
    assert.equal(out.stdout, "");
    assert.ok(out.stderr);
  }
});
