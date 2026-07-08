import type { RepoFileMap, RepoSnapshot } from "../core/audit.js";
import { parseGitHubRepo, RepoRoastInputError, type ParsedGitHubRepo } from "./parse.js";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

type GitHubRepoApi = {
  name: string;
  owner: { login: string };
  html_url: string;
  description: string | null;
  homepage: string | null;
  topics?: string[];
  default_branch: string;
  stargazers_count: number;
  license?: { spdx_id?: string | null; name?: string | null } | null;
};

type GitHubContentApi = {
  type: "file" | "dir" | string;
  name: string;
  path: string;
  content?: string;
  encoding?: string;
  download_url?: string | null;
};

type GitHubSearchApi = {
  total_count?: number;
};

export type CollectOptions = {
  fetchImpl?: FetchLike;
  token?: string;
};

export async function collectGitHubRepository(input: string, options: CollectOptions = {}): Promise<RepoSnapshot> {
  const parsed = parseGitHubRepo(input);
  const fetchImpl = options.fetchImpl ?? fetch;
  const client = new GitHubClient(fetchImpl, options.token ?? process.env.GITHUB_TOKEN);
  const warnings: string[] = [];

  let repo: GitHubRepoApi;
  try {
    repo = await client.getJson<GitHubRepoApi>(apiUrl(`/repos/${parsed.owner}/${parsed.repo}`));
  } catch (error) {
    if (error instanceof GitHubHttpError && error.status === 404) {
      throw new Error(`GitHub repository not found: ${parsed.owner}/${parsed.repo}`);
    }
    warnings.push(`GitHub API metadata fetch failed; using raw-content fallback. ${errorMessage(error)}`);
    return collectRawFallback(parsed, fetchImpl, warnings);
  }

  const files: RepoFileMap = {};

  await collectKnownFiles(client, parsed, repo.default_branch, files, warnings);
  await collectDirectoryFiles(client, parsed, ".github/workflows", files, warnings);
  await collectDirectoryFiles(client, parsed, ".github/ISSUE_TEMPLATE", files, warnings);

  if (repo.license && !hasLicenseFile(files)) {
    files.LICENSE = repo.license.spdx_id ?? repo.license.name ?? "License detected by GitHub API";
  }

  const releasesCount = await optionalCount(
    () => client.getJson<unknown[]>(apiUrl(`/repos/${parsed.owner}/${parsed.repo}/releases?per_page=1`)),
    warnings,
    "Could not check releases."
  );

  const goodFirstIssueCount = await optionalSearchCount(
    () => client.getJson<GitHubSearchApi>(apiUrl(`/search/issues?q=${encodeURIComponent(`repo:${parsed.owner}/${parsed.repo} label:"good first issue" state:open`)}&per_page=1`)),
    warnings
  );

  return {
    owner: repo.owner.login,
    name: repo.name,
    url: repo.html_url,
    description: repo.description ?? "",
    homepageUrl: repo.homepage ?? "",
    topics: repo.topics ?? [],
    files,
    releasesCount,
    goodFirstIssueCount,
    defaultBranch: repo.default_branch,
    stars: repo.stargazers_count,
    collectionWarnings: warnings
  };
}

export { parseGitHubRepo, RepoRoastInputError, type ParsedGitHubRepo };

class GitHubClient {
  constructor(
    private readonly fetchImpl: FetchLike,
    private readonly token?: string
  ) {}

  async getJson<T>(url: string): Promise<T> {
    const response = await this.fetchImpl(url, {
      headers: this.headers()
    });

    if (!response.ok) {
      throw new GitHubHttpError(response.status, githubErrorMessage(response, url));
    }

    return response.json() as Promise<T>;
  }

  async getContent(owner: string, repo: string, path: string): Promise<GitHubContentApi | GitHubContentApi[] | undefined> {
    const url = apiUrl(`/repos/${owner}/${repo}/contents/${encodePath(path)}`);
    const response = await this.fetchImpl(url, {
      headers: this.headers()
    });

    if (response.status === 404) return undefined;

    if (!response.ok) {
      throw new GitHubHttpError(response.status, githubErrorMessage(response, url));
    }

    return response.json() as Promise<GitHubContentApi | GitHubContentApi[]>;
  }

  private headers(): HeadersInit {
    const headers: Record<string, string> = {
      "Accept": "application/vnd.github+json",
      "User-Agent": "repo-roast"
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    return headers;
  }
}

class GitHubHttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "GitHubHttpError";
  }
}

async function collectKnownFiles(client: GitHubClient, repo: ParsedGitHubRepo, defaultBranch: string, files: RepoFileMap, warnings: string[]): Promise<void> {
  await Promise.all(KNOWN_CONTENT_PATHS.map(async (path) => {
    try {
      const content = await client.getContent(repo.owner, repo.repo, path);
      if (!content || Array.isArray(content) || content.type !== "file") return;
      files[path] = decodeContent(content, defaultBranch, repo);
    } catch (error) {
      warnings.push(`Could not fetch ${path}: ${errorMessage(error)}`);
    }
  }));
}

const KNOWN_CONTENT_PATHS = [
    "README.md",
    "readme.md",
    "README.mdx",
    "readme.mdx",
    "README.rst",
    "readme.rst",
    "README.adoc",
    "readme.adoc",
    "package.json",
    "pyproject.toml",
    "Cargo.toml",
    "go.mod",
    "Dockerfile",
    "LICENSE",
    "LICENSE.md",
    "CONTRIBUTING.md",
    ".github/CONTRIBUTING.md",
    "CHANGELOG.md",
    "docs/demo.png",
    "docs/screenshot.png",
    "docs/logo.png",
    ".github/social-preview.png",
    ".github/preview.png",
    "social-preview.png",
    "logo.png"
  ];

const RAW_FALLBACK_PATHS = [
  ...KNOWN_CONTENT_PATHS,
  ".github/workflows/ci.yml",
  ".github/workflows/test.yml",
  ".github/workflows/node.yml",
  ".github/workflows/tests.yml",
  ".github/ISSUE_TEMPLATE/bug_report.md",
  ".github/ISSUE_TEMPLATE/feature_request.md"
];

async function collectRawFallback(parsed: ParsedGitHubRepo, fetchImpl: FetchLike, warnings: string[]): Promise<RepoSnapshot> {
  const files: RepoFileMap = {};
  const branches = ["main", "master"];

  await Promise.all(RAW_FALLBACK_PATHS.map(async (path) => {
    for (const branch of branches) {
      const url = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${branch}/${path}`;
      try {
        const response = await fetchImpl(url);
        if (response.status === 404) continue;
        if (!response.ok) {
          warnings.push(`Raw fallback failed for ${path}: ${response.status}`);
          return;
        }

        files[path] = isLikelyBinary(path) ? "" : await response.text();
        return;
      } catch (error) {
        warnings.push(`Raw fallback failed for ${path}: ${errorMessage(error)}`);
        return;
      }
    }
  }));

  return {
    owner: parsed.owner,
    name: parsed.repo,
    url: `https://github.com/${parsed.owner}/${parsed.repo}`,
    description: "",
    homepageUrl: "",
    topics: [],
    files,
    releasesCount: 0,
    goodFirstIssueCount: 0,
    defaultBranch: files["README.md"] || files["readme.md"] ? "main-or-master" : undefined,
    stars: 0,
    collectionWarnings: warnings
  };
}

async function collectDirectoryFiles(client: GitHubClient, repo: ParsedGitHubRepo, path: string, files: RepoFileMap, warnings: string[]): Promise<void> {
  try {
    const content = await client.getContent(repo.owner, repo.repo, path);
    if (!Array.isArray(content)) return;

    for (const entry of content) {
      if (entry.type === "file") {
        files[entry.path] = "";
      }
    }
  } catch (error) {
    warnings.push(`Could not list ${path}: ${errorMessage(error)}`);
  }
}

function decodeContent(content: GitHubContentApi, defaultBranch: string, repo: ParsedGitHubRepo): string {
  if (content.encoding === "base64" && content.content) {
    return Buffer.from(content.content.replace(/\s/g, ""), "base64").toString("utf8");
  }

  if (content.download_url) {
    return "";
  }

  if (isLikelyBinary(content.path)) {
    return "";
  }

  return `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/${defaultBranch}/${content.path}`;
}

async function optionalCount(fetcher: () => Promise<unknown[]>, warnings: string[], warning: string): Promise<number> {
  try {
    const items = await fetcher();
    return Array.isArray(items) ? items.length : 0;
  } catch (error) {
    warnings.push(`${warning} ${errorMessage(error)}`);
    return 0;
  }
}

async function optionalSearchCount(fetcher: () => Promise<GitHubSearchApi>, warnings: string[]): Promise<number> {
  try {
    const result = await fetcher();
    return result.total_count ?? 0;
  } catch (error) {
    warnings.push(`Could not check good first issues. ${errorMessage(error)}`);
    return 0;
  }
}

function hasLicenseFile(files: RepoFileMap): boolean {
  return Object.keys(files).some((path) => /^license(\.|$)/i.test(path.split("/").at(-1) ?? path));
}

function apiUrl(path: string): string {
  return `https://api.github.com${path}`;
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function githubErrorMessage(response: Response, url: string): string {
  const remaining = response.headers.get("x-ratelimit-remaining");
  const reset = response.headers.get("x-ratelimit-reset");
  const resetText = reset ? ` Reset at ${new Date(Number(reset) * 1000).toISOString()}.` : "";
  const rateLimit = response.status === 403
    ? ` GitHub rate limit may have been reached. Remaining: ${remaining ?? "unknown"}.${resetText}`
    : "";
  return `GitHub request failed (${response.status}) for ${url}.${rateLimit}`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isLikelyBinary(path: string): boolean {
  return /\.(?:png|jpe?g|gif|webp|svg|ico|pdf|zip|gz)$/i.test(path);
}
