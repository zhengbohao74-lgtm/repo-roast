import assert from "node:assert/strict";
import test from "node:test";
import { collectGitHubRepository, parseGitHubRepo, RepoRoastInputError } from "../dist/index.js";

test("parseGitHubRepo accepts common repository inputs", () => {
  assert.deepEqual(parseGitHubRepo("https://github.com/acme/repo"), { owner: "acme", repo: "repo" });
  assert.deepEqual(parseGitHubRepo("github.com/acme/repo/"), { owner: "acme", repo: "repo" });
  assert.deepEqual(parseGitHubRepo("acme/repo.git"), { owner: "acme", repo: "repo" });
  assert.deepEqual(parseGitHubRepo("git@github.com:acme/repo.git"), { owner: "acme", repo: "repo" });
});

test("parseGitHubRepo rejects unsupported inputs", () => {
  assert.throws(() => parseGitHubRepo(""), RepoRoastInputError);
  assert.throws(() => parseGitHubRepo("https://gitlab.com/acme/repo"), RepoRoastInputError);
  assert.throws(() => parseGitHubRepo("https://github.com/acme"), RepoRoastInputError);
  assert.throws(() => parseGitHubRepo("https://github.com/acme/repo/tree/main"), RepoRoastInputError);
});

test("collectGitHubRepository maps public API responses to RepoSnapshot", async () => {
  const fetchImpl = async (url) => {
    const parsed = new URL(url);
    const path = parsed.pathname;

    if (path === "/repos/acme/tool") {
      return json({
        name: "tool",
        owner: { login: "acme" },
        html_url: "https://github.com/acme/tool",
        description: "A useful tool.",
        homepage: "https://acme.github.io/tool",
        topics: ["cli", "audit", "github"],
        default_branch: "main",
        stargazers_count: 42,
        license: { spdx_id: "MIT", name: "MIT License" }
      });
    }

    if (path === "/repos/acme/tool/releases") {
      return json([{ tag_name: "v0.1.0" }]);
    }

    if (path === "/search/issues") {
      return json({ total_count: 2 });
    }

    if (path.startsWith("/repos/acme/tool/contents/")) {
      const contentPath = decodeURIComponent(path.replace("/repos/acme/tool/contents/", ""));

      if (contentPath === "README.md") {
        return content("# Tool\n\nTool helps maintainers audit repos.\n\n## Quickstart\n\n```bash\nnpm install\nnpm test\n```");
      }

      if (contentPath === "package.json") {
        return content(JSON.stringify({ scripts: { test: "node --test" }, keywords: ["cli"] }));
      }

      if (contentPath === ".github/workflows") {
        return json([{ type: "file", name: "ci.yml", path: ".github/workflows/ci.yml" }]);
      }

      if (contentPath === ".github/ISSUE_TEMPLATE") {
        return json([{ type: "file", name: "bug_report.md", path: ".github/ISSUE_TEMPLATE/bug_report.md" }]);
      }

      return new Response("not found", { status: 404 });
    }

    return new Response(`unexpected ${url}`, { status: 500 });
  };

  const snapshot = await collectGitHubRepository("https://github.com/acme/tool", { fetchImpl });

  assert.equal(snapshot.owner, "acme");
  assert.equal(snapshot.name, "tool");
  assert.equal(snapshot.description, "A useful tool.");
  assert.deepEqual(snapshot.topics, ["cli", "audit", "github"]);
  assert.equal(snapshot.releasesCount, 1);
  assert.equal(snapshot.goodFirstIssueCount, 2);
  assert.equal(snapshot.files["README.md"]?.includes("Quickstart"), true);
  assert.equal(snapshot.files["package.json"]?.includes("keywords"), true);
  assert.equal(Object.hasOwn(snapshot.files, ".github/workflows/ci.yml"), true);
  assert.equal(Object.hasOwn(snapshot.files, ".github/ISSUE_TEMPLATE/bug_report.md"), true);
  assert.equal(Object.hasOwn(snapshot.files, "LICENSE"), true);
});

test("collectGitHubRepository falls back to raw content when GitHub API is rate-limited", async () => {
  const fetchImpl = async (url) => {
    if (url === "https://api.github.com/repos/acme/fallback") {
      return new Response("rate limited", {
        status: 403,
        headers: {
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": "1893456000"
        }
      });
    }

    if (url === "https://raw.githubusercontent.com/acme/fallback/main/README.md") {
      return new Response("# Fallback\n\nFallback helps developers test raw collection.");
    }

    if (url === "https://raw.githubusercontent.com/acme/fallback/main/package.json") {
      return new Response(JSON.stringify({ scripts: { test: "node --test" } }));
    }

    return new Response("not found", { status: 404 });
  };

  const snapshot = await collectGitHubRepository("acme/fallback", { fetchImpl });

  assert.equal(snapshot.owner, "acme");
  assert.equal(snapshot.name, "fallback");
  assert.equal(snapshot.files["README.md"]?.includes("Fallback helps"), true);
  assert.equal(snapshot.files["package.json"]?.includes("node --test"), true);
  assert.equal(snapshot.collectionWarnings?.some((warning) => warning.includes("rate limit")), true);
});

test("collectGitHubRepository reports not-found repositories clearly", async () => {
  const fetchImpl = async (url) => {
    if (url === "https://api.github.com/repos/acme/missing") {
      return new Response("not found", { status: 404 });
    }

    return new Response("unexpected", { status: 500 });
  };

  await assert.rejects(
    () => collectGitHubRepository("acme/missing", { fetchImpl }),
    /GitHub repository not found: acme\/missing/
  );
});

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function content(text) {
  return json({
    type: "file",
    name: "file",
    path: "file",
    encoding: "base64",
    content: Buffer.from(text, "utf8").toString("base64")
  });
}
