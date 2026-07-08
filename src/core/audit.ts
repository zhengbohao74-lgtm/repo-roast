export const CATEGORY_WEIGHTS = {
  firstImpression: 25,
  quickstart: 20,
  proofDemo: 15,
  trust: 15,
  discoverability: 10,
  contributorFriendly: 10,
  shareability: 5
} as const;

export type AuditCategory = keyof typeof CATEGORY_WEIGHTS;

export type FindingSeverity = "pass" | "warn" | "fail";

export type AuditFinding = {
  id: string;
  category: AuditCategory;
  severity: FindingSeverity;
  message: string;
  reason: string;
  fix: string;
  impact: number;
};

export type CategoryResult = {
  id: AuditCategory;
  label: string;
  score: number;
  maxScore: number;
  reasons: string[];
  findings: AuditFinding[];
  recommendedFixes: string[];
};

export type RepoFileMap = Record<string, string | undefined>;

export type RepoSnapshot = {
  owner: string;
  name: string;
  url?: string;
  description?: string;
  homepageUrl?: string;
  topics?: string[];
  files: RepoFileMap;
  releasesCount?: number;
  goodFirstIssueCount?: number;
  defaultBranch?: string;
  stars?: number;
  collectionWarnings?: string[];
};

export type AuditOptions = {
  brutal?: boolean;
};

export type AuditResult = {
  repository: {
    owner: string;
    name: string;
    fullName: string;
    url?: string;
  };
  score: number;
  grade: string;
  summary: string;
  topFix: string;
  categories: CategoryResult[];
  findings: AuditFinding[];
  brutalNotes: string[];
};

type RuleResult = {
  points: number;
  max: number;
  passMessage: string;
  failMessage: string;
  reason: string;
  fix: string;
  severity?: FindingSeverity;
};

type CategoryDefinition = {
  id: AuditCategory;
  label: string;
  rules: Array<(snapshot: NormalizedSnapshot) => RuleResult>;
};

type NormalizedSnapshot = RepoSnapshot & {
  readme: string;
  fileNames: string[];
  normalizedFiles: Map<string, string>;
};

export function auditRepository(snapshot: RepoSnapshot, options: AuditOptions = {}): AuditResult {
  const normalized = normalizeSnapshot(snapshot);
  const categories = categoryDefinitions.map((category) => scoreCategory(category, normalized));
  const score = clampScore(categories.reduce((sum, category) => sum + category.score, 0));
  const findings = categories.flatMap((category) => category.findings);
  const topFix = chooseTopFix(findings);

  return {
    repository: {
      owner: snapshot.owner,
      name: snapshot.name,
      fullName: `${snapshot.owner}/${snapshot.name}`,
      url: snapshot.url
    },
    score,
    grade: gradeForScore(score),
    summary: summarize(score, topFix),
    topFix,
    categories,
    findings,
    brutalNotes: options.brutal ? brutalNotes(score, findings) : []
  };
}

export function gradeForScore(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

function normalizeSnapshot(snapshot: RepoSnapshot): NormalizedSnapshot {
  const normalizedFiles = new Map<string, string>();

  for (const [name, content] of Object.entries(snapshot.files)) {
    normalizedFiles.set(normalizePath(name), content ?? "");
  }

  const readmeName = [...normalizedFiles.keys()].find((name) => /^readme(\.[a-z0-9]+)?$/i.test(baseName(name)));

  return {
    ...snapshot,
    topics: snapshot.topics ?? [],
    readme: readmeName ? normalizedFiles.get(readmeName) ?? "" : "",
    fileNames: [...normalizedFiles.keys()],
    normalizedFiles
  };
}

function scoreCategory(definition: CategoryDefinition, snapshot: NormalizedSnapshot): CategoryResult {
  const findings: AuditFinding[] = [];
  const reasons: string[] = [];
  const recommendedFixes: string[] = [];
  let score = 0;

  for (const rule of definition.rules) {
    const result = rule(snapshot);
    const earned = clamp(result.points, 0, result.max);
    score += earned;
    const passed = earned >= result.max;
    const severity = result.severity ?? (passed ? "pass" : earned > 0 ? "warn" : "fail");
    const finding: AuditFinding = {
      id: `${definition.id}.${findings.length + 1}`,
      category: definition.id,
      severity,
      message: passed ? result.passMessage : result.failMessage,
      reason: result.reason,
      fix: result.fix,
      impact: result.max - earned
    };

    findings.push(finding);
    reasons.push(finding.reason);
    if (!passed) recommendedFixes.push(finding.fix);
  }

  return {
    id: definition.id,
    label: definition.label,
    score: clamp(score, 0, CATEGORY_WEIGHTS[definition.id]),
    maxScore: CATEGORY_WEIGHTS[definition.id],
    reasons,
    findings,
    recommendedFixes: [...new Set(recommendedFixes)]
  };
}

const categoryDefinitions: CategoryDefinition[] = [
  {
    id: "firstImpression",
    label: "First impression",
    rules: [
      (repo) => boolRule(repo.readme.length > 0, 6, "README exists", "README is missing", "The README is usually the first thing a visitor reads.", "Add a README with a one-sentence value proposition, install steps, and a demo."),
      (repo) => boolRule(hasEarlyValueProp(repo.readme), 10, "README explains the project above the fold", "README first screen does not say who this is for", "Visitors need to understand the project in the first 10 seconds.", "Put a plain-language one-sentence description directly under the title."),
      (repo) => boolRule(Boolean(repo.description?.trim()), 5, "Repository description exists", "Repository description is missing", "GitHub shows the description in search, cards, and repo lists.", "Add a concise GitHub repository description."),
      (repo) => boolRule(hasAudienceSignal(repo.readme), 4, "README names a user or use case", "README does not clearly name the target user", "A repo is easier to star when visitors can tell whether it is for them.", "Add a short 'Who this is for' or use-case sentence near the top.")
    ]
  },
  {
    id: "quickstart",
    label: "Quickstart",
    rules: [
      (repo) => boolRule(hasHeading(repo.readme, ["quickstart", "quick start", "getting started"]), 8, "Quickstart section exists", "No 30-second quickstart section", "A quickstart reduces the effort required to try the project.", "Add a 'Quickstart' section near the top."),
      (repo) => commandRule(repo),
      (repo) => boolRule(hasInstallSignal(repo), 4, "Install method is detectable", "Install command is not obvious", "Visitors need to know how to install or run the project.", "Show one copy-paste install command such as npm, pip, cargo, go install, or docker.")
    ]
  },
  {
    id: "proofDemo",
    label: "Proof / demo",
    rules: [
      (repo) => boolRule(hasVisualDemo(repo.readme), 8, "README contains a screenshot or GIF", "No demo screenshot or GIF", "Visual proof helps visitors understand the result quickly.", "Add one screenshot or GIF above the fold."),
      (repo) => boolRule(hasDemoLink(repo), 5, "Demo or homepage link exists", "No live demo, video, or homepage link", "A runnable demo proves the project is real without cloning.", "Add a demo URL, video link, or homepage."),
      (repo) => boolRule(hasHeading(repo.readme, ["example", "examples", "demo"]), 2, "Example/demo section exists", "No examples section", "Examples make the promise concrete.", "Add a small example section with expected output.")
    ]
  },
  {
    id: "trust",
    label: "Trust",
    rules: [
      (repo) => boolRule(hasAnyFile(repo, ["license", "licence"]), 4, "License exists", "No license detected", "Missing license makes reuse legally unclear.", "Add an OSI-approved license such as MIT or Apache-2.0."),
      (repo) => boolRule(hasCi(repo), 4, "CI workflow exists", "No CI workflow detected", "CI tells visitors the project is maintained and checked.", "Add a GitHub Actions workflow that runs tests."),
      (repo) => boolRule(hasTests(repo), 4, "Tests are detectable", "No tests detected", "Tests increase confidence that the project works.", "Add a small test suite and document how to run it."),
      (repo) => boolRule((repo.releasesCount ?? 0) > 0 || hasChangelog(repo), 3, "Release signal exists", "No release or changelog signal", "Release signals make the project feel maintained.", "Create a first release or add a CHANGELOG.")
    ]
  },
  {
    id: "discoverability",
    label: "Discoverability",
    rules: [
      (repo) => boolRule(Boolean(repo.description?.trim()), 3, "Description helps GitHub discovery", "Missing repository description", "GitHub uses descriptions in listings and previews.", "Add a short description that includes the main keyword."),
      (repo) => boolRule((repo.topics?.length ?? 0) >= 3, 4, "Repository topics are useful", "Missing or weak GitHub topics", "Topics help people find the repo by theme and ecosystem.", "Add at least three precise GitHub topics."),
      (repo) => boolRule(Boolean(repo.homepageUrl?.trim()), 2, "Homepage URL exists", "No homepage URL", "A homepage gives visitors a richer place to evaluate the project.", "Add a docs, demo, or landing page URL."),
      (repo) => boolRule(hasPackageKeywords(repo), 1, "Package keywords exist", "No package keywords detected", "Package keywords help npm and repository search.", "Add useful keywords to package metadata.")
    ]
  },
  {
    id: "contributorFriendly",
    label: "Contributor friendly",
    rules: [
      (repo) => boolRule(hasAnyFile(repo, ["contributing.md", ".github/contributing.md"]), 3, "CONTRIBUTING exists", "No CONTRIBUTING guide", "A contribution guide lowers the cost of helping.", "Add CONTRIBUTING.md with setup and PR expectations."),
      (repo) => boolRule(hasIssueTemplates(repo), 3, "Issue templates exist", "No issue templates detected", "Templates make useful bug reports more likely.", "Add bug report and feature request issue templates."),
      (repo) => boolRule((repo.goodFirstIssueCount ?? 0) > 0, 2, "Good first issues exist", "No good first issue signal", "Beginner-friendly issues invite contributors.", "Label one or two starter issues as good first issue."),
      (repo) => boolRule(hasHeading(repo.readme, ["support", "roadmap", "contributing"]), 2, "README points contributors somewhere", "README does not guide contributors", "Visitors need to know how to ask for help or contribute.", "Add Support, Roadmap, or Contributing links to the README.")
    ]
  },
  {
    id: "shareability",
    label: "Shareability",
    rules: [
      (repo) => boolRule(hasBadge(repo.readme), 2, "README includes badges", "No README badges", "Badges create quick trust and make screenshots more informative.", "Add CI, npm, license, or RepoRoast score badges."),
      (repo) => boolRule(hasLogoOrSocialPreview(repo), 2, "Logo or social preview signal exists", "No logo or social preview signal", "Repos shared on social platforms need a recognizable visual.", "Add a logo or social preview image under `.github` or docs assets."),
      (repo) => boolRule(hasShortTagline(repo.readme, repo.description), 1, "Short tagline is shareable", "No short shareable tagline", "A compact tagline makes the repo easier to post and remember.", "Add a short tagline near the README title.")
    ]
  }
];

function boolRule(condition: boolean, max: number, passMessage: string, failMessage: string, reason: string, fix: string): RuleResult {
  return {
    points: condition ? max : 0,
    max,
    passMessage,
    failMessage,
    reason,
    fix
  };
}

function commandRule(repo: NormalizedSnapshot): RuleResult {
  const commands = extractShellCommands(repo.readme);
  const hasCompactQuickstart = commands.length > 0 && commands.length <= 3;
  const hasAnyCommands = commands.length > 0;

  return {
    points: hasCompactQuickstart ? 8 : hasAnyCommands ? 4 : 0,
    max: 8,
    passMessage: "Quickstart commands are compact",
    failMessage: hasAnyCommands ? "Quickstart has commands but they are not compact" : "No copy-paste quickstart commands",
    reason: "Visitors should be able to try the repo with a few copy-paste commands.",
    fix: "Add three or fewer shell commands that install and run the project."
  };
}

function chooseTopFix(findings: AuditFinding[]): string {
  const candidate = findings
    .filter((finding) => finding.severity !== "pass")
    .sort((a, b) => b.impact - a.impact)[0];

  return candidate?.fix ?? "Keep the repo entrance clear, visual, and easy to try.";
}

function summarize(score: number, topFix: string): string {
  if (score >= 80) return `Strong first 10 seconds. Next improvement: ${topFix}`;
  if (score >= 60) return `Good foundation, but the repo entrance still leaks attention. Top fix: ${topFix}`;
  return `Visitors do not get enough proof or direction in the first 10 seconds. Top fix: ${topFix}`;
}

function brutalNotes(score: number, findings: AuditFinding[]): string[] {
  if (score >= 80) {
    return ["This repo has an entrance. Now make it unforgettable."];
  }

  const worst = findings.filter((finding) => finding.severity === "fail").slice(0, 3);
  const notes = worst.map((finding) => `${finding.message}. ${finding.fix}`);

  if (notes.length === 0) {
    notes.push("The repo is not bad. It is just making people work too hard before they care.");
  }

  notes.push("You built the code. Now build the entrance.");
  return notes;
}

function hasEarlyValueProp(readme: string): boolean {
  const firstScreen = stripMarkdown(readme).slice(0, 700).toLowerCase();
  if (!firstScreen.trim()) return false;
  const usefulVerbs = ["helps", "lets", "build", "generate", "create", "audit", "analyze", "monitor", "deploy", "test", "score"];
  return usefulVerbs.some((verb) => firstScreen.includes(verb)) && firstScreen.split(/\s+/).length >= 12;
}

function hasAudienceSignal(readme: string): boolean {
  const firstScreen = stripMarkdown(readme).slice(0, 1000).toLowerCase();
  return /\b(for|built for|useful for|developers|teams|maintainers|users|contributors|beginners|designers)\b/.test(firstScreen);
}

function hasHeading(readme: string, names: string[]): boolean {
  const headingPattern = /^#{1,4}\s+(.+)$/gim;
  const headings = [...readme.matchAll(headingPattern)].map((match) => match[1]?.trim().toLowerCase() ?? "");
  return headings.some((heading) => names.some((name) => heading.includes(name)));
}

function extractShellCommands(readme: string): string[] {
  const codeBlocks = [...readme.matchAll(/```(?:bash|sh|shell|zsh|powershell|console|text)?\s*([\s\S]*?)```/gi)].map((match) => match[1] ?? "");
  return codeBlocks
    .flatMap((block) => block.split(/\r?\n/))
    .map((line) => line.trim().replace(/^\$\s*/, ""))
    .filter((line) => /^(npm|pnpm|yarn|npx|pip|uv|cargo|go|docker|git|node|deno|bun)\b/.test(line));
}

function hasInstallSignal(repo: NormalizedSnapshot): boolean {
  return /(?:npm install|pnpm add|yarn add|npx|pip install|cargo install|go install|docker run|brew install)/i.test(repo.readme)
    || hasAnyFile(repo, ["package.json", "pyproject.toml", "cargo.toml", "go.mod", "dockerfile"]);
}

function hasVisualDemo(readme: string): boolean {
  return /!\[[^\]]*]\([^)]+\.(?:png|jpe?g|gif|webp|svg)(?:\?[^)]*)?\)/i.test(readme)
    || /<img\b[^>]+src=["'][^"']+\.(?:png|jpe?g|gif|webp|svg)/i.test(readme);
}

function hasDemoLink(repo: NormalizedSnapshot): boolean {
  return Boolean(repo.homepageUrl?.trim())
    || /(demo|video|youtube\.com|youtu\.be|loom\.com|vercel\.app|netlify\.app|github\.io)/i.test(repo.readme);
}

function hasCi(repo: NormalizedSnapshot): boolean {
  return repo.fileNames.some((name) => name.startsWith(".github/workflows/") && /\.(ya?ml)$/i.test(name))
    || hasAnyFile(repo, [".gitlab-ci.yml", "circle.yml", ".circleci/config.yml"]);
}

function hasTests(repo: NormalizedSnapshot): boolean {
  const hasTestFile = repo.fileNames.some((name) => /(^|\/)(test|tests|spec|__tests__)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$/i.test(name));
  const packageJson = repo.normalizedFiles.get("package.json");
  return hasTestFile || Boolean(packageJson && /"test"\s*:/.test(packageJson));
}

function hasChangelog(repo: NormalizedSnapshot): boolean {
  return hasAnyFile(repo, ["changelog.md", "changes.md", "history.md"]);
}

function hasPackageKeywords(repo: NormalizedSnapshot): boolean {
  const packageJson = repo.normalizedFiles.get("package.json");
  return Boolean(packageJson && /"keywords"\s*:\s*\[[^\]]+\]/.test(packageJson));
}

function hasIssueTemplates(repo: NormalizedSnapshot): boolean {
  return repo.fileNames.some((name) => name.startsWith(".github/issue_template/") || name === ".github/issue_template.md");
}

function hasBadge(readme: string): boolean {
  return /!\[[^\]]*(?:badge|build|ci|npm|license|coverage|score)[^\]]*]\([^)]+\)/i.test(readme)
    || /shields\.io|badgen\.net|github\/actions\/workflows/i.test(readme);
}

function hasLogoOrSocialPreview(repo: NormalizedSnapshot): boolean {
  return repo.fileNames.some((name) => /(?:logo|social|preview|banner|og-image).*\.(?:png|jpe?g|gif|webp|svg)$/i.test(name))
    || /(?:logo|social preview|og:image)/i.test(repo.readme);
}

function hasShortTagline(readme: string, description?: string): boolean {
  if (description && description.trim().split(/\s+/).length <= 18) return true;
  const plainLines = stripMarkdown(readme)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return plainLines.slice(0, 4).some((line) => line.length >= 20 && line.length <= 140);
}

function hasAnyFile(repo: NormalizedSnapshot, names: string[]): boolean {
  const wanted = names.map(normalizePath);
  return repo.fileNames.some((name) => wanted.includes(name) || wanted.includes(baseName(name)));
}

function stripMarkdown(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*]\([^)]+\)/g, " ")
    .replace(/\[[^\]]+]\([^)]+\)/g, (match) => match.replace(/^\[|\]\([^)]+\)$/g, ""))
    .replace(/[#>*_`~-]/g, " ");
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
}

function baseName(path: string): string {
  return path.split("/").at(-1) ?? path;
}

function clampScore(score: number): number {
  return Math.round(clamp(score, 0, 100));
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
