globalThis.fetch = async (url) => {
  const parsed = new URL(url);
  const path = parsed.pathname;

  if (path === "/repos/acme/tool") {
    return json({
      name: "tool",
      owner: { login: "acme" },
      html_url: "https://github.com/acme/tool",
      description: "A useful CLI for maintainers.",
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
    return json({ total_count: 1 });
  }

  if (path.startsWith("/repos/acme/tool/contents/")) {
    const contentPath = decodeURIComponent(path.replace("/repos/acme/tool/contents/", ""));

    if (contentPath === "README.md") {
      return content(`# Tool

Tool helps maintainers audit repository metadata.

![Demo](docs/demo.png)

## Quickstart

\`\`\`bash
npm install
npm test
\`\`\`

## Demo

https://acme.github.io/tool

## Contributing

See CONTRIBUTING.md.
`);
    }

    if (contentPath === "package.json") {
      return content(JSON.stringify({
        scripts: { test: "node --test" },
        keywords: ["cli", "github", "audit"]
      }));
    }

    if (contentPath === "LICENSE") {
      return content("MIT");
    }

    if (contentPath === "CONTRIBUTING.md") {
      return content("# Contributing");
    }

    if (contentPath === "CHANGELOG.md") {
      return content("# Changelog");
    }

    if (contentPath === "docs/demo.png" || contentPath === ".github/social-preview.png") {
      return json({ type: "file", name: "image", path: contentPath, encoding: "base64", content: "" });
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
