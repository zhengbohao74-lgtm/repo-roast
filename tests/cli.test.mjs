import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);

test("CLI help documents artifacts and overwrite behavior", async () => {
  const { stdout } = await execFileAsync(process.execPath, ["dist/cli.js", "--help"]);

  assert.match(stdout, /repo-roast-report\.md/);
  assert.match(stdout, /repo-roast-card\.png/);
  assert.match(stdout, /repo-roast-fix\.patch/);
  assert.match(stdout, /--force/);
  assert.match(stdout, /GITHUB_TOKEN/);
});

test("CLI invalid input exits with actionable error", async () => {
  await assert.rejects(
    () => execFileAsync(process.execPath, ["dist/cli.js", "not-a-repo"]),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /Input error:/);
      assert.match(error.stderr, /owner\/repo/);
      return true;
    }
  );
});

test("CLI rejects unknown flags", async () => {
  await assert.rejects(
    () => execFileAsync(process.execPath, ["dist/cli.js", "acme/repo", "--jsno"]),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /Unknown option: --jsno/);
      return true;
    }
  );
});

test("CLI --json writes artifacts and prints parseable JSON", async () => {
  const dir = await mkdtemp(join(tmpdir(), "repo-roast-cli-json-"));

  try {
    const { stdout } = await execFileAsync(process.execPath, [
      "--import",
      "./tests/mock-fetch.mjs",
      "dist/cli.js",
      "https://github.com/acme/tool",
      "--json",
      "--out",
      dir
    ]);
    const payload = JSON.parse(stdout);

    assert.equal(payload.repository.fullName, "acme/tool");
    assert.equal(typeof payload.score, "number");
    assert.match(payload.artifacts.report, /repo-roast-report\.md$/);
    assert.match(await readFile(join(dir, "repo-roast-report.md"), "utf8"), /RepoRoast Report/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("CLI --brutal writes brutal wording to report", async () => {
  const dir = await mkdtemp(join(tmpdir(), "repo-roast-cli-brutal-"));

  try {
    await execFileAsync(process.execPath, [
      "--import",
      "./tests/mock-fetch.mjs",
      "dist/cli.js",
      "https://github.com/acme/tool",
      "--brutal",
      "--out",
      dir
    ]);
    const report = await readFile(join(dir, "repo-roast-report.md"), "utf8");

    assert.match(report, /Brutal Mode/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
