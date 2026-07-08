import assert from "node:assert/strict";
import test from "node:test";
import { auditRepository, CATEGORY_WEIGHTS } from "../dist/index.js";

const strongReadme = `# LaunchKit

![CI](https://img.shields.io/badge/ci-passing-brightgreen)

LaunchKit helps developers create polished launch pages for open-source projects in minutes.

![Demo screenshot](./docs/demo.png)

## Quickstart

\`\`\`bash
npm install
npm test
npm start
\`\`\`

## Demo

Try the live demo at https://example.github.io/launchkit.

## Examples

Generate a launch page and customize the copy.

## Contributing

See CONTRIBUTING.md.

## Support

Open an issue if you need help.
`;

const weakReadme = `# thing

notes for myself
`;

test("category weights match the product brief", () => {
  assert.deepEqual(CATEGORY_WEIGHTS, {
    firstImpression: 25,
    quickstart: 20,
    proofDemo: 15,
    trust: 15,
    discoverability: 10,
    contributorFriendly: 10,
    shareability: 5
  });
});

test("strong fixture receives a high deterministic score", () => {
  const result = auditRepository({
    owner: "acme",
    name: "launchkit",
    url: "https://github.com/acme/launchkit",
    description: "Create polished launch pages for open-source projects.",
    homepageUrl: "https://example.github.io/launchkit",
    topics: ["launch", "github", "readme", "open-source"],
    releasesCount: 2,
    goodFirstIssueCount: 3,
    files: {
      "README.md": strongReadme,
      "LICENSE": "MIT",
      "CONTRIBUTING.md": "# Contributing",
      "CHANGELOG.md": "# Changelog",
      "package.json": JSON.stringify({
        scripts: { test: "node --test" },
        keywords: ["launch", "github"]
      }),
      ".github/workflows/ci.yml": "name: CI",
      ".github/ISSUE_TEMPLATE/bug_report.md": "bug",
      ".github/ISSUE_TEMPLATE/feature_request.md": "feature",
      "docs/demo.png": "",
      ".github/social-preview.png": ""
    }
  });

  assert.equal(result.score, 100);
  assert.equal(result.grade, "A");
  assert.equal(result.findings.every((finding) => finding.impact >= 0), true);
  assert.equal(result.categories.reduce((sum, category) => sum + category.score, 0), result.score);
});

test("weak fixture receives actionable failures", () => {
  const result = auditRepository({
    owner: "acme",
    name: "thing",
    description: "",
    topics: [],
    files: {
      "README.md": weakReadme
    }
  }, { brutal: true });

  assert.equal(result.score < 35, true);
  assert.equal(result.grade, "F");
  assert.match(result.topFix, /description|one-sentence|Quickstart|screenshot|license/i);
  assert.equal(result.brutalNotes.length > 0, true);
  assert.equal(result.categories.length, 7);
  assert.equal(result.score >= 0 && result.score <= 100, true);
});

test("middle fixture receives partial category scoring", () => {
  const result = auditRepository({
    owner: "acme",
    name: "useful-tool",
    description: "A useful CLI for maintainers.",
    topics: ["cli"],
    files: {
      "README.md": `# Useful Tool

Useful Tool helps maintainers audit project metadata.

## Quickstart

\`\`\`bash
npm install
npm start
\`\`\`
`,
      "package.json": JSON.stringify({
        scripts: { start: "node index.js" },
        keywords: ["cli"]
      })
    }
  });

  assert.equal(result.score > 35, true);
  assert.equal(result.score < 90, true);
  assert.equal(result.categories.some((category) => category.score > 0 && category.score < category.maxScore), true);
  assert.equal(result.findings.some((finding) => finding.severity === "warn" || finding.severity === "fail"), true);
});
