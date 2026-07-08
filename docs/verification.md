# RepoRoast Verification Notes

Date: 2026-07-08

## Environment

- OS: Windows
- Runtime used by Codex: bundled Node.js
- Package manager used locally: pnpm 11.7.0
- GitHub API caveat: unauthenticated API rate limit was exhausted during manual testing, so live CLI checks verified the raw-content fallback path.

## Commands Run

```powershell
pnpm install --frozen-lockfile
pnpm build
pnpm test
node dist/cli.js --help
node dist/cli.js https://github.com/octocat/Hello-World --out work\manual-m5-normal
node dist/cli.js https://github.com/octocat/Hello-World --out work\manual-m5-brutal --brutal
node dist/cli.js https://github.com/octocat/Hello-World --json --out work\manual-m5-json > work\manual-m5-json-output.json
node dist/cli.js not-a-repo
pnpm pack --pack-destination work\pack
pnpm publish --dry-run --no-git-checks
```

## Results

- Install with frozen lockfile: passed.
- Build: passed.
- Test suite: passed, 19 tests.
- Help output: passed.
- Normal CLI run: passed and generated all three artifacts.
- Brutal CLI run: passed and generated all three artifacts.
- JSON CLI run: passed and generated JSON plus artifacts.
- Invalid input: exited with code 1 and a clear input error.
- Pack: passed.
- Publish dry-run: passed. No package was uploaded.

## Packed Package

Tarball:

```text
work\pack\reporoast-0.1.0.tgz
```

Package name: `reporoast`

Installed bin: `repo-roast`

Important included files:

- `dist/**`
- `package.json`
- `README.md`
- `LICENSE`
- `CONTRIBUTING.md`
- `docs/PUBLISHING.md`
- `docs/verification.md`

## Tarball Consumer Check

Created a temporary consumer project:

```text
work\pack-consumer-reporoast
```

Commands:

```powershell
pnpm add ..\pack\reporoast-0.1.0.tgz
pnpm exec repo-roast --help
pnpm exec repo-roast https://github.com/octocat/Hello-World --out consumer-output --force
```

Result:

- Tarball installed as `reporoast@0.1.0`.
- `repo-roast --help` worked through the installed bin.
- Installed bin generated:
  - `consumer-output\repo-roast-report.md`
  - `consumer-output\repo-roast-card.png`
  - `consumer-output\repo-roast-fix.patch`

## Manual Artifact Check

Generated PNG card was opened and visually checked. It rendered as a readable 1200x630 share card with repo name, score, grade, and top fix.

## Additional Automated CLI Coverage

The test suite includes child-process CLI tests using a mock `fetch` injected with Node's `--import` flag:

- `CLI --json writes artifacts and prints parseable JSON`
- `CLI --brutal writes brutal wording to report`

These tests verify successful CLI paths without depending on live GitHub network access.

## Remaining Caveats

- Authenticated npm publish was not performed because it requires the user's npm account credentials.
- GitHub repository publication uses `zhengbohao74-lgtm/repo-roast`.
- Public GitHub API limits may affect live runs without `GITHUB_TOKEN`; RepoRoast has a raw-content fallback for common files.
- npm package name availability can change. Recheck `reporoast` immediately before real publishing.
