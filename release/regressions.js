// Run separately from Git-less source tests: these fixtures exercise the full release command.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { sha256 } from "./receipts.js";

const repository = new URL("../", import.meta.url).href;
const published = "v2026.12.1";
const receiptPath = `release/${published}.json`;
const pinsPath = "release/publications.json";
const guide = "docs/registry-submissions.md";
const env = { ...process.env };
// Allow the child gate's own node --test command to run its suites normally.
delete env.NODE_TEST_CONTEXT;

function fixture(t, cloneOptions = []) {
  const directory = mkdtempSync(join(tmpdir(), "consumer-fees-regression-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const run = (command, ...args) => execFileSync(command, args, { cwd: directory, env, encoding: "utf8" });
  run("git", "clone", "--quiet", ...cloneOptions, repository, ".");
  run("npm", "ci", "--offline", "--no-audit", "--no-fund");
  const read = path => readFileSync(join(directory, path), "utf8");
  const write = (path, text) => writeFileSync(join(directory, path), text);
  const json = path => JSON.parse(read(path));
  const save = (path, value) => write(path, JSON.stringify(value, null, 2) + "\n");
  const remove = path => rmSync(join(directory, path), { recursive: true });
  function gate(expectedError) {
    const result = spawnSync("npm", ["run", "release:check"], { cwd: directory, env, encoding: "utf8" });
    if (result.error) throw result.error;
    const output = result.stdout + result.stderr;
    assert.equal(result.status, expectedError ? 1 : 0, output);
    assert.ok(output.includes(expectedError ?? "Verified hotel query parity"), output);
  }
  return { run, read, write, json, save, remove, gate };
}

function changeVersion(f, from, to) {
  for (const path of ["package.json", "package-lock.json", "server.json", "CITATION.cff", ".zenodo.json"]) {
    const text = f.read(path);
    assert.ok(text.includes(from), path);
    f.write(path, text.replaceAll(from, to));
  }
}

function successor(f) {
  const { version } = f.json("package.json");
  const receipt = f.json(`release/v${version}.json`);
  // A checkout under review may already be the untagged candidate for this test.
  if (!receipt.published && !f.run("git", "tag", "--list", `v${version}`).trim()) return;
  const [major, minor, patch] = version.split(/[.-]/);
  const next = `${major}.${minor}.${Number(patch) + 1}-fixture.0`;
  changeVersion(f, version, next);
  delete receipt.published;
  for (const path of ["CITATION.cff", ".zenodo.json"]) receipt.sha256[path] = sha256(f.read(path));
  f.save(`release/v${next}.json`, receipt);
}

function removePin(f) {
  const pins = f.json(pinsPath);
  delete pins[published];
  f.save(pinsPath, pins);
}

test("an untagged successor with its receipt and retained publication passes", t => {
  const f = fixture(t);
  successor(f);
  f.gate();
});

test("a successor cannot erase both the historical receipt and its pin", t => {
  const f = fixture(t);
  successor(f);
  f.remove(receiptPath);
  removePin(f);
  f.gate("retain the verified offline publication identity");
});

test("refreshed data hashes and a missing tag cannot downgrade the published version", t => {
  const f = fixture(t);
  const receipt = f.json(receiptPath);
  changeVersion(f, f.json("package.json").version, published.slice(1));
  f.run("git", "restore", "--source", published, "--", ...Object.keys(receipt.sha256));
  f.run("git", "tag", "-d", published);
  removePin(f);
  delete receipt.published;
  for (const ext of ["csv", "json"]) {
    const path = `datasets/hotel-resort-destination-urban-junk-fees-index-2026.${ext}`;
    const input = f.read(path);
    const altered = input.replace("wyndhamgrandorlando.com/faq", "wyndhamgrandorlando.com/faq#fixture");
    assert.notEqual(input, altered);
    f.write(path, altered);
    receipt.sha256[path] = sha256(altered);
  }
  f.save(receiptPath, receipt);
  f.gate("retain the verified offline publication identity");
});

test("matching edits to the pin and receipt cannot redefine the verified deposit", t => {
  const f = fixture(t);
  const pins = f.json(pinsPath);
  const receipt = f.json(receiptPath);
  pins[published].source_archive_sha256 = "0".repeat(64);
  receipt.published = pins[published];
  f.save(pinsPath, pins);
  f.save(receiptPath, receipt);
  f.gate("retain the verified offline publication identity");
});

test("the README distribution guide is required even when the pack plan omits it", t => {
  const f = fixture(t);
  const pkg = f.json("package.json");
  assert.ok(f.read("README.md").includes(`(${guide})`));
  pkg.files = pkg.files.filter(path => path !== guide);
  f.save("package.json", pkg);
  f.gate(`Missing public package file ${guide}`);
});

test("ordinary npm test passes in a Git-less source tree", t => {
  const f = fixture(t);
  f.remove(".git");
  assert.match(f.run("npm", "test"), /pass [1-9]\d*/);
});

test("fetching the genuine tag restores the gate in a shallow clone", t => {
  const f = fixture(t, ["--depth=1", "--no-tags"]);
  f.gate(`Fetch the original ${published} tag from origin`);
  f.run("git", "fetch", "--quiet", "origin", "--tags");
  f.gate();
});

for (const phase of ["prepack", "postinstall"]) {
  test(`reject an unexpected dataset introduced by ${phase}`, t => {
    const f = fixture(t);
    const pkg = f.json("package.json");
    const extra = "datasets/release-fixture.json";
    const add = `echo '{}' > ${extra}`;
    if (phase === "prepack") {
      pkg.scripts.prepack += " && " + add;
      pkg.scripts.postpack = `rm ${extra}`;
    } else {
      pkg.scripts.postinstall = add;
    }
    f.save("package.json", pkg);
    f.gate(phase === "prepack" ? "Tarball member inventory" : "installed package file inventory");
  });

  test(`reject a receipted CSV changed by ${phase}`, t => {
    const f = fixture(t);
    const pkg = f.json("package.json");
    const csv = "datasets/hotel-resort-destination-urban-junk-fees-index-2026.csv";
    pkg.files.push(csv);
    const append = `echo fixture >> ${csv}`;
    if (phase === "prepack") {
      pkg.scripts.prepack += " && " + append;
      pkg.scripts.postpack = `git restore -- ${csv}`;
    } else {
      pkg.scripts.postinstall = append;
    }
    f.save("package.json", pkg);
    const tree = phase === "prepack" ? "tarball" : "installed package";
    f.gate(`${tree} SHA-256 mismatch for ${csv}`);
  });
}
