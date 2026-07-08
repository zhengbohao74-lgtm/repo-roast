export {
  CATEGORY_WEIGHTS,
  auditRepository,
  gradeForScore,
  type AuditCategory,
  type AuditFinding,
  type AuditOptions,
  type AuditResult,
  type CategoryResult,
  type FindingSeverity,
  type RepoFileMap,
  type RepoSnapshot
} from "./core/audit.js";

export {
  RepoRoastInputError,
  collectGitHubRepository,
  parseGitHubRepo,
  type CollectOptions,
  type ParsedGitHubRepo
} from "./github/collect.js";

export { renderMarkdownReport } from "./artifacts/report.js";
export { renderFixPatch } from "./artifacts/patch.js";
export { renderPngCard } from "./artifacts/png.js";
export { ArtifactWriteError, writeArtifacts, type ArtifactPaths, type ArtifactWriteOptions } from "./artifacts/write.js";
