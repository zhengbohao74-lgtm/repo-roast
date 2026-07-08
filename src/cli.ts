#!/usr/bin/env node
import { ArtifactWriteError, auditRepository, collectGitHubRepository, RepoRoastInputError, writeArtifacts } from "./index.js";

const args = process.argv.slice(2);
const parsed = parseArgs(args);

if (parsed.error) {
  console.error(`Input error: ${parsed.error}`);
  process.exit(1);
}

function printHelp(): void {
  console.log(`RepoRoast

A Lighthouse-style first 10 seconds score for GitHub repositories.

Usage:
  repo-roast <github-url> [options]

Options:
  --out <dir>     Directory for generated artifacts
  --brutal        Use sharper roast copy
  --json          Print machine-readable JSON
  --no-image      Skip PNG card generation
  --force         Overwrite existing artifact files in --out
  -h, --help      Show this help

Examples:
  repo-roast https://github.com/owner/repo
  repo-roast owner/repo --brutal --out ./roast

Artifacts:
  repo-roast-report.md
  repo-roast-card.png
  repo-roast-fix.patch

Notes:
  No GitHub token is required for public repositories.
  Set GITHUB_TOKEN to raise GitHub API rate limits.
  Existing artifact files are not overwritten unless --force is passed.
`);
}

if (parsed.help || args.length === 0) {
  printHelp();
  process.exit(args.length === 0 ? 1 : 0);
}

const target = parsed.target;

if (!target) {
  printHelp();
  process.exit(1);
}

try {
  const snapshot = await collectGitHubRepository(target);
  const result = auditRepository(snapshot, {
    brutal: parsed.brutal
  });
  const artifacts = await writeArtifacts(result, {
    outputDir: parsed.outputDir,
    noImage: parsed.noImage,
    force: parsed.force
  });

  if (parsed.json) {
    console.log(JSON.stringify({ ...result, artifacts }, null, 2));
  } else {
    console.log(`RepoRoast Report for ${result.repository.fullName}`);
    console.log(`Overall Score: ${result.score} / 100 (${result.grade})`);
    console.log("");
    console.log(result.summary);
    console.log("");
    console.log(`Top fix: ${result.topFix}`);
    console.log("");
    console.log("Artifacts:");
    console.log(`- ${artifacts.report}`);
    if (artifacts.card) console.log(`- ${artifacts.card}`);
    console.log(`- ${artifacts.patch}`);
  }
} catch (error) {
  if (error instanceof RepoRoastInputError) {
    console.error(`Input error: ${error.message}`);
  } else if (error instanceof ArtifactWriteError) {
    console.error(`Output error: ${error.message}`);
  } else {
    console.error(`RepoRoast failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  process.exitCode = 1;
}

function parseArgs(values: string[]): {
  target?: string;
  outputDir: string;
  brutal: boolean;
  json: boolean;
  noImage: boolean;
  force: boolean;
  help: boolean;
  error?: string;
} {
  let outputDir = "repo-roast-output";
  let target: string | undefined;
  const knownBooleanFlags = new Set(["--brutal", "--json", "--no-image", "--force", "--help", "-h"]);

  for (let index = 0; index < values.length; index++) {
    const value = values[index];

    if (value === "--out") {
      const next = values[index + 1];
      if (!next || next.startsWith("-")) {
        return baseParsed(target, outputDir, values, "--out requires a directory value.");
      }
      outputDir = next;
      index++;
      continue;
    }

    if (value?.startsWith("--out=")) {
      outputDir = value.slice("--out=".length);
      continue;
    }

    if (value?.startsWith("-") && !knownBooleanFlags.has(value)) {
      return baseParsed(target, outputDir, values, `Unknown option: ${value}`);
    }

    if (value && !value.startsWith("-") && !target) {
      target = value;
    }
  }

  return baseParsed(target, outputDir, values);
}

function baseParsed(
  target: string | undefined,
  outputDir: string,
  values: string[],
  error?: string
): {
  target?: string;
  outputDir: string;
  brutal: boolean;
  json: boolean;
  noImage: boolean;
  force: boolean;
  help: boolean;
  error?: string;
} {
  return {
    target,
    outputDir,
    brutal: values.includes("--brutal"),
    json: values.includes("--json"),
    noImage: values.includes("--no-image"),
    force: values.includes("--force"),
    help: values.includes("--help") || values.includes("-h"),
    error
  };
}
