# Publishing RepoRoast

This project is prepared for publication, but authenticated publishing requires the user's npm and GitHub accounts.

For version rules and the staged release plan, see [VERSIONING.md](VERSIONING.md).

## Package Name

Checked on 2026-07-08:

- `repo-roast`: occupied on npm, latest observed version `1.0.5`
- `repo-roast-cli`: occupied on npm, latest observed version `0.1.0`
- `reporoast`: npm registry returned 404, so it appeared available at check time

Package name availability can change. Recheck immediately before publishing:

```bash
pnpm view reporoast name version --json
```

If this returns 404, the name is still likely available.

## Final Local Verification

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm pack --pack-destination work\pack
```

Inspect the tarball contents:

```bash
tar -tf work\pack\reporoast-0.1.0.tgz
```

Expected important files:

- `package/dist/**`
- `package/package.json`
- `package/README.md`
- `package/LICENSE`
- `package/CONTRIBUTING.md`
- `package/docs/verification.md`
- `package/docs/PUBLISHING.md`
- `package/docs/VERSIONING.md`

## Versioned Release Flow

Use this flow for every public version.

### 1. Choose The Version

Check [VERSIONING.md](VERSIONING.md), then choose the next version:

- `0.1.x`: MVP fixes, README/doc polish, packaging fixes
- `0.2.0`: GitHub Action and PR comment workflow
- `0.3.0`: badge endpoint and improved social/share card
- `0.4.0`: safer fix generation and optional PR workflow
- `1.0.0`: stable CLI/output contract

Update `package.json`:

```bash
pnpm version 0.1.1 --no-git-tag-version
```

Or for a minor release:

```bash
pnpm version 0.2.0 --no-git-tag-version
```

### 2. Update Release Notes

Update:

- `CHANGELOG.md`
- `README.md` if user-facing behavior changed
- `docs/verification.md` after rerunning checks

### 3. Verify The Package

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm pack --pack-destination work\pack
pnpm publish --dry-run --no-git-checks
```

### 4. Commit And Tag

```bash
git add .
git commit -m "Release v0.1.0"
git tag v0.1.0
```

### 5. Publish To npm

Requires npm authentication.

```bash
npm login
npm publish --access public
```

### 6. Push To GitHub

```bash
git push origin main
git push origin v0.1.0
```

### 7. Create GitHub Release

Use the matching changelog section as the GitHub release notes.

Attach the packed tarball only if useful for debugging; npm remains the main distribution channel.

## npm Publish

Requires npm authentication.

```bash
npm login
npm publish --access public
```

After publish:

```bash
npx reporoast https://github.com/owner/repo
```

The installed executable is:

```bash
repo-roast https://github.com/owner/repo
```

## GitHub Repository Setup

Use the repository name `repo-roast` if available.

```bash
git init
git add .
git commit -m "Initial RepoRoast MVP"
git branch -M main
git remote add origin https://github.com/zhengbohao74-lgtm/repo-roast.git
git push -u origin main
git tag v0.1.0
git push origin v0.1.0
```

Then configure GitHub:

- Add description: `A Lighthouse-style first 10 seconds score for GitHub repositories.`
- Add topics: `github`, `readme`, `cli`, `repository`, `audit`, `developer-tools`
- Add homepage if a demo site is created
- Add social preview image
- Confirm GitHub Actions CI passes

## Release Notes Draft

```markdown
## RepoRoast 0.1.0

Initial MVP:

- Deterministic first 10 seconds repository score
- GitHub URL parsing and public repo collection
- Raw-content fallback for API rate limits
- Markdown report generation
- Shareable PNG card generation
- Conservative fix patch generation
- JSON, brutal mode, output directory, no-image, and force options
```

## Version-Specific Release Notes

Use these short templates when publishing later versions.

### 0.1.x Patch Release

```markdown
## RepoRoast 0.1.x

Patch release:

- Fixes:
- Documentation:
- Verification:
```

### 0.2.0 GitHub Action Release

```markdown
## RepoRoast 0.2.0

Adds GitHub Action support:

- Run RepoRoast in CI
- Comment score changes on pull requests
- Keep CLI behavior compatible with 0.1.x
```

### 0.3.0 Badge And Share Release

```markdown
## RepoRoast 0.3.0

Improves sharing:

- Score badge endpoint
- Better share card
- More social-preview guidance
```

### 1.0.0 Stable Release

```markdown
## RepoRoast 1.0.0

Stable release:

- Stable CLI flags
- Stable JSON output shape
- Stable artifact names
- Migration notes from 0.x
```

## Do Not Commit Secrets

Do not commit npm tokens, GitHub tokens, cookies, `.env` files, or private credentials.
