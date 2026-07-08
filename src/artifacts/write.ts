import { access, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AuditResult } from "../core/audit.js";
import { renderFixPatch } from "./patch.js";
import { renderPngCard } from "./png.js";
import { renderMarkdownReport } from "./report.js";

export type ArtifactWriteOptions = {
  outputDir: string;
  noImage?: boolean;
  force?: boolean;
};

export type ArtifactPaths = {
  report: string;
  card?: string;
  patch: string;
};

export class ArtifactWriteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArtifactWriteError";
  }
}

export async function writeArtifacts(result: AuditResult, options: ArtifactWriteOptions): Promise<ArtifactPaths> {
  await mkdir(options.outputDir, { recursive: true });

  const report = join(options.outputDir, "repo-roast-report.md");
  const patch = join(options.outputDir, "repo-roast-fix.patch");
  const card = join(options.outputDir, "repo-roast-card.png");
  const pathsToWrite = [report, patch, ...(options.noImage ? [] : [card])];

  if (!options.force) {
    await assertNoExistingArtifacts(pathsToWrite);
  }

  await writeFile(report, renderMarkdownReport(result), "utf8");
  await writeFile(patch, renderFixPatch(result), "utf8");

  if (!options.noImage) {
    await writeFile(card, renderPngCard(result));
  }

  return {
    report,
    card: options.noImage ? undefined : card,
    patch
  };
}

async function assertNoExistingArtifacts(paths: string[]): Promise<void> {
  const existing: string[] = [];

  for (const path of paths) {
    try {
      await access(path);
      existing.push(path);
    } catch {
      // Missing files are expected for a normal write.
    }
  }

  if (existing.length > 0) {
    throw new ArtifactWriteError(`Refusing to overwrite existing artifact files. Re-run with --force or choose a new --out directory. Existing: ${existing.join(", ")}`);
  }
}
