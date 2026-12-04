import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { getDataset, queryFees } from "../dist/index.js";

const rentals = "auto-rental-young-driver-additional-driver-fees-index-2026";
const banks = "bank-checking-overdraft-maintenance-fees-index-2026";
const affectedRanks = [2, 3, 4, 7, 9];

test("rental authorization searches survive the live debit hold wording across SDK, CLI and MCP", async () => {
  const fixture = mkdtempSync(join(tmpdir(), "tenmomo-rental-search-"));
  try {
    for (const path of ["catalog", "datasets", "dist", "package.json"]) {
      cpSync(new URL(`../${path}`, import.meta.url), join(fixture, path), { recursive: true });
    }
    symlinkSync(fileURLToPath(new URL("../node_modules", import.meta.url)), join(fixture, "node_modules"), "junction");

    const live = getDataset(rentals);
    // These replacements reproduce the five changed debit_holds cells in both live exports.
    for (const record of live.records.filter(row => affectedRanks.includes(row.rank))) {
      record.debit_holds = record.debit_holds.replaceAll("Authorization", "Hold").replaceAll("authorization", "hold");
    }
    writeFileSync(join(fixture, "datasets", `${rentals}.json`), JSON.stringify(live));

    const { queryFees: queryLive } = await import(pathToFileURL(join(fixture, "dist", "index.js")));
    const cli = join(fixture, "dist", "cli.js");
    const client = new Client({ name: "rental-search-test", version: "1" });
    try {
      await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli], cwd: tmpdir(), env: {} }));
      for (const [args, ranks] of [
        [{ keyword: "authorization" }, affectedRanks],
        [{ fee_type: " AuThOrIzAtIoN " }, affectedRanks],
        [{ keyword: "AUTHORIZATION airport", fee_type: "authorization", provider: "hertz" }, [7]],
        [{ keyword: "authoriz" }, []],
        [{ fee_type: "authoriz" }, []],
        [{ keyword: "hold" }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
        [{ fee_type: "deposit" }, [1, 5, 6, 8]],
        [{ provider: "authorization" }, []],
        [{ category: "authorization" }, []],
        [{ dataset: banks, keyword: "authorization" }, []],
        [{ dataset: banks, fee_type: "authorization" }, []]
      ]) {
        const filters = { dataset: rentals, ...args };
        const expected = ranks.map(rank => live.records.find(record => record.rank === rank));
        const result = queryLive(filters);
        assert.equal(result.total, ranks.length, JSON.stringify(filters));
        assert.deepEqual(result.rows.map(row => row.record), expected);

        const output = spawnSync(process.execPath, [cli, "query_fees", JSON.stringify(filters)], {
          cwd: tmpdir(), encoding: "utf8"
        });
        assert.equal(output.status, 0, output.stderr);
        assert.deepEqual(JSON.parse(output.stdout), result);

        const response = await client.callTool({ name: "query_fees", arguments: filters });
        assert.ok(!response.isError, response.content[0]?.text);
        assert.deepEqual(response.structuredContent, result);
      }
    } finally {
      await client.close();
    }
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }

  for (const field of ["keyword", "fee_type"]) {
    const archived = queryFees({ dataset: rentals, [field]: "authorization" });
    assert.deepEqual(archived.rows.map(row => row.record.rank), affectedRanks);
  }
});
