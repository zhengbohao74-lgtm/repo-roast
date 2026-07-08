import type { AuditResult } from "../core/audit.js";

export function renderFixPatch(result: AuditResult): string {
  const files: Array<{ path: string; content: string }> = [];

  if (result.findings.some((finding) => finding.message === "README is missing")) {
    files.push({
      path: "README.md",
      content: [
        `# ${result.repository.name}`,
        "",
        "One sentence: explain what this project does, who it is for, and why it matters.",
        "",
        "## Quickstart",
        "",
        "```bash",
        "# replace with the real install and run commands",
        "npm install",
        "npm test",
        "```",
        "",
        "## Demo",
        "",
        "Add one screenshot, GIF, or short video link here.",
        ""
      ].join("\n")
    });
  }

  files.push({
    path: "repo-roast-suggestions.md",
    content: renderSuggestions(result)
  });

  return files.map((file) => addedFilePatch(file.path, file.content)).join("\n");
}

function renderSuggestions(result: AuditResult): string {
  const fixes = result.findings
    .filter((finding) => finding.severity !== "pass")
    .sort((a, b) => b.impact - a.impact)
    .slice(0, 12)
    .map((finding) => `- ${finding.fix}`);

  return [
    `# RepoRoast Fix Suggestions for ${result.repository.fullName}`,
    "",
    `Current score: ${result.score} / 100 (${result.grade})`,
    "",
    `Top fix: ${result.topFix}`,
    "",
    "## Suggested changes",
    "",
    ...fixes,
    "",
    "This file is intentionally conservative. Review each suggestion before applying it to your real README or community files.",
    ""
  ].join("\n");
}

function addedFilePatch(path: string, content: string): string {
  const lines = content.endsWith("\n") ? content.slice(0, -1).split("\n") : content.split("\n");

  return [
    `diff --git a/${path} b/${path}`,
    "new file mode 100644",
    "index 0000000..1111111",
    "--- /dev/null",
    `+++ b/${path}`,
    `@@ -0,0 +1,${lines.length} @@`,
    ...lines.map((line) => `+${line}`),
    ""
  ].join("\n");
}
