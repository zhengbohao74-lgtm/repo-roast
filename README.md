# RepoRoast

Your GitHub repo is not bad. Your first 10 seconds are.

RepoRoast is a Lighthouse-style score for GitHub repositories. It audits the first impression of a repo and explains why visitors may leave without starring it: unclear README, missing demo, weak quickstart, no license, missing topics, no social preview, and more.

## Quickstart

```bash
npx reporoast https://github.com/owner/repo
```

The npm package is `reporoast`; the installed CLI command is `repo-roast`.

```bash
npm install -g reporoast
repo-roast https://github.com/owner/repo
```

## Output

RepoRoast writes three files:

```text
repo-roast-report.md
repo-roast-card.png
repo-roast-fix.patch
```

Example terminal output:

```text
RepoRoast Report for owner/repo
Overall Score: 42 / 100 (F)

Visitors do not get enough proof or direction in the first 10 seconds.

Top fix: Add a copy-paste quickstart and one visual demo above the fold.
```

## CLI

```bash
repo-roast <github-url> [options]
```

Options:

- `--out <dir>`: directory for generated artifacts
- `--brutal`: add sharper roast wording to the Markdown report
- `--json`: print machine-readable JSON to stdout while still writing artifacts
- `--no-image`: skip PNG card generation
- `--force`: overwrite existing artifact files in the output directory
- `-h, --help`: show help

Examples:

```bash
repo-roast https://github.com/owner/repo --out ./roast
repo-roast owner/repo --brutal --force
repo-roast https://github.com/owner/repo --json --out ./roast > result.json
```

## Score Categories

- First impression: 25
- Quickstart: 20
- Proof/demo: 15
- Trust: 15
- Discoverability: 10
- Contributor friendly: 10
- Shareability: 5

The score is deterministic and does not use AI. Every deduction is based on a visible repository signal.

## What It Checks

- README exists and explains the project above the fold
- Quickstart section and copy-paste commands
- Screenshot, GIF, demo, video, or homepage proof
- License, CI, tests, release or changelog
- Description, topics, homepage, package keywords
- CONTRIBUTING, issue templates, good first issues
- Badges, logo, social preview style assets, shareable tagline

## GitHub API Limits

RepoRoast does not require a token for public repositories. If unauthenticated GitHub API limits are exhausted, it falls back to raw content for common files where possible.

To improve rate limits:

```bash
GITHUB_TOKEN=ghp_xxx repo-roast https://github.com/owner/repo
```

Do not commit tokens or paste them into issues.

## Package Name Note

The ideal npm package name `repo-roast` is already occupied on npm. The publish-ready package name used here is `reporoast`, while the executable command remains `repo-roast`.

## Local Development

```bash
pnpm install
pnpm build
pnpm test
node dist/cli.js https://github.com/owner/repo --out ./roast
```

## Verification

See [docs/verification.md](docs/verification.md).

## Publishing

See [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Roadmap

- GitHub Action PR comments
- Score badge endpoint
- Better social card renderer
- Optional AI rewrite suggestions
- One-click PR workflow

## License

MIT
