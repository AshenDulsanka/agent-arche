import type { InstallScope, Platform } from "./constants.js";

export type ContentTransform = (content: string, srcPath: string) => string;
export type PathFilter = (relPath: string) => boolean;

interface BasePlanStep {
  label: string;
  src: string;
  skipIfExists?: boolean;
}

export interface DirPlanStep extends BasePlanStep {
  destDir: string;
  destFile?: never;
  transform?: ContentTransform | null;
  exclude?: PathFilter;
  legacyMemoryDirs?: readonly string[];
}

export interface FilePlanStep extends BasePlanStep {
  destFile: string;
  destDir?: never;
  transform?: never;
  exclude?: never;
  mergeJson?: boolean;
}

export type PlanStep = DirPlanStep | FilePlanStep;

export interface InstallPlan {
  dest: string;
  metaDir: string;
  steps: PlanStep[];
  nextSteps: readonly string[];
  selectedSkills: readonly string[];
  legacyPaths: readonly string[];
  agentsMdBlock?: boolean;
}

export interface InstallMeta {
  version: string;
  installedAt: string;
  source: string;
  sourceType: string;
  scope: InstallScope;
  platform: Platform;
  hash: string | null;
  selectedSkills: string[];
}

export interface DetectedInstall {
  meta: InstallMeta;
  metaDir: string;
}

export interface PlanSummaryStep {
  label: string;
  count: number;
  kind: "dir" | "file";
}

export interface PlanSummary {
  total: number;
  steps: PlanSummaryStep[];
  missing: string[];
}

export interface InstallStepResult {
  label: string;
  msg: string;
}

export interface PackageJsonLike {
  version: string;
}
