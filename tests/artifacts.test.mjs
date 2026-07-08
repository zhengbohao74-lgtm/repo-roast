import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  ArtifactWriteError,
  auditRepository,
  renderFixPatch,
  renderMarkdownReport,
  renderPngCard,
  writeArtifacts
} from "../dist/index.js";

function sampleResult() {
  return auditRepository({
    owner: "acme",
    name: "empty-repo",
    description: "",
    topics: [],
    files: {}
  }, { brutal: true });
}

test("renderMarkdownReport includes score, reasons, fixes, and brutal notes", () => {
  const report = renderMarkdownReport(sampleResult());

  assert.match(report, /RepoRoast Report for acme\/empty-repo/);
  assert.match(report, /Overall Score/);
  assert.match(report, /Why nobody stars this repo/);
  assert.match(report, /Top fix/);
  assert.match(report, /Brutal Mode/);
});

test("renderPngCard creates a valid PNG buffer", () => {
  const png = renderPngCard(sampleResult());

  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.includes(Buffer.from("IHDR")), true);
  assert.equal(png.includes(Buffer.from("IDAT")), true);
  assert.equal(png.includes(Buffer.from("IEND")), true);
});

test("renderFixPatch creates conservative patch suggestions", () => {
  const patch = renderFixPatch(sampleResult());

  assert.match(patch, /diff --git a\/README.md b\/README.md/);
  assert.match(patch, /diff --git a\/repo-roast-suggestions.md b\/repo-roast-suggestions.md/);
  assert.match(patch, /Top fix/);
});

test("writeArtifacts writes report, card, and patch files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "repo-roast-test-"));

  try {
    const paths = await writeArtifacts(sampleResult(), { outputDir: dir });
    const report = await readFile(paths.report, "utf8");
    const patch = await readFile(paths.patch, "utf8");
    const card = await readFile(paths.card);

    assert.match(report, /RepoRoast Report/);
    assert.match(patch, /repo-roast-suggestions/);
    assert.equal(card.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("writeArtifacts refuses overwrite unless force is enabled", async () => {
  const dir = await mkdtemp(join(tmpdir(), "repo-roast-test-"));

  try {
    await writeArtifacts(sampleResult(), { outputDir: dir });
    await assert.rejects(() => writeArtifacts(sampleResult(), { outputDir: dir }), ArtifactWriteError);
    await writeArtifacts(sampleResult(), { outputDir: dir, force: true });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
