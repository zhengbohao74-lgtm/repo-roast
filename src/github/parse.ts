export type ParsedGitHubRepo = {
  owner: string;
  repo: string;
};

export class RepoRoastInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RepoRoastInputError";
  }
}

const ownerPattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const repoPattern = /^[a-z\d._-]+$/i;

export function parseGitHubRepo(input: string): ParsedGitHubRepo {
  const trimmed = input.trim();

  if (!trimmed) {
    throw new RepoRoastInputError("Missing GitHub repository URL. Try: repo-roast https://github.com/owner/repo");
  }

  const gitSshMatch = trimmed.match(/^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/i);
  if (gitSshMatch) {
    return validateParts(gitSshMatch[1] ?? "", gitSshMatch[2] ?? "");
  }

  const normalized = normalizeInput(trimmed);
  const parts = normalized.split("/").filter(Boolean);

  if (parts[0]?.toLowerCase() === "github.com") {
    parts.shift();
  } else if (trimmed.includes("://") || /^[^/]+\.[^/]+\//.test(trimmed)) {
    throw new RepoRoastInputError("Only github.com repository URLs are supported.");
  }

  if (parts.length !== 2) {
    throw new RepoRoastInputError("Expected a GitHub repository in the form owner/repo or https://github.com/owner/repo.");
  }

  return validateParts(parts[0] ?? "", removeGitSuffix(parts[1] ?? ""));
}

function normalizeInput(input: string): string {
  if (/^https?:\/\//i.test(input)) {
    const url = new URL(input);
    return `${url.hostname}${url.pathname}`.replace(/\/+$/, "");
  }

  return input.replace(/^github\.com[:/]/i, "github.com/").replace(/\/+$/, "");
}

function validateParts(owner: string, repo: string): ParsedGitHubRepo {
  if (!ownerPattern.test(owner)) {
    throw new RepoRoastInputError(`Invalid GitHub owner: ${owner || "(empty)"}`);
  }

  if (!repoPattern.test(repo)) {
    throw new RepoRoastInputError(`Invalid GitHub repository name: ${repo || "(empty)"}`);
  }

  return { owner, repo };
}

function removeGitSuffix(repo: string): string {
  return repo.replace(/\.git$/i, "");
}
