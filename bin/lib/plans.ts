import path from "path";
import { PACKAGE_ROOT } from "./utils.js";
import { scopeHasHooks, scopeHasMemory, type InstallScope, type Platform } from "./constants.js";
import type { InstallPlan, PlanStep } from "./types.js";

const SOURCE = {
  claude: path.join(PACKAGE_ROOT, "claude"),
  codex: path.join(PACKAGE_ROOT, "codex"),
  runtime: path.join(PACKAGE_ROOT, "runtime", "arche.cjs"),
  memory: path.join(PACKAGE_ROOT, "memory"),
  project: path.join(PACKAGE_ROOT, "project"),
};

// Files and folders earlier versions installed that this version replaces.
export const LEGACY_PATHS: Record<Platform, readonly string[]> = {
  claude: [".claude/hooks/session-start.cjs", ".claude/hooks/pre-tool-safety.cjs", ".claude/context", ".claude/agents/code-explorer.md"],
  codex: [
    ".codex/hooks/scripts/session-start.cjs", ".codex/hooks/scripts/pre-tool-safety.cjs", ".codex/context",
    ".codex/agents/orchestrator.toml", ".codex/agents/implementation-worker.toml", ".codex/agents/code-explorer.toml",
    ".codex/agents/shopify-specialist.toml", ".codex/agents/klaviyo-specialist.toml",
  ],
};

function projectSteps(cwd: string): PlanStep[] {
  return [
    { label: ".agent-arche/config.json", src: path.join(SOURCE.project, "config.json"), destFile: path.join(cwd, ".agent-arche", "config.json"), skipIfExists: true },
    { label: ".agent-arche/.gitignore", src: path.join(SOURCE.project, "gitignore"), destFile: path.join(cwd, ".agent-arche", ".gitignore") },
  ];
}

function memoryStep(cwd: string): PlanStep {
  return { label: "memory/", src: SOURCE.memory, destDir: path.join(cwd, "memory"), skipIfExists: true };
}

// fromLegacy: the project has an install older than 1.5.0. Only then are old files removed and the
// previously managed Codex config replaced; otherwise existing user files are kept.
export function getPlan(platform: Platform, cwd: string, scope: InstallScope, skills: readonly string[], fromLegacy = false): InstallPlan {
  return platform === "claude" ? claudePlan(cwd, scope, skills, fromLegacy) : codexPlan(cwd, scope, skills, fromLegacy);
}

function claudePlan(cwd: string, scope: InstallScope, skills: readonly string[], fromLegacy: boolean): InstallPlan {
  const dest = path.join(cwd, ".claude");
  const steps: PlanStep[] = skills.map((skill) => ({
    label: `.claude/skills/${skill}/`,
    src: path.join(SOURCE.claude, "skills", skill),
    destDir: path.join(dest, "skills", skill),
  }));
  if (scopeHasHooks(scope)) {
    steps.unshift(
      { label: ".claude/settings.json", src: path.join(SOURCE.claude, "settings.json"), destFile: path.join(dest, "settings.json"), mergeJson: true },
      { label: ".claude/arche/arche.cjs", src: SOURCE.runtime, destFile: path.join(dest, "arche", "arche.cjs") },
      { label: ".claude/output-styles/", src: path.join(SOURCE.claude, "output-styles"), destDir: path.join(dest, "output-styles") },
      ...projectSteps(cwd),
    );
  }
  if (scopeHasMemory(scope)) steps.push(memoryStep(cwd));
  if (scope === "subagents") {
    steps.push({ label: ".claude/agents/", src: path.join(SOURCE.claude, "agents"), destDir: path.join(dest, "agents") });
  }
  const next = ["Commit .claude/ (and .agent-arche/, memory/ if installed) to your repo"];
  if (scopeHasHooks(scope)) {
    next.push(
      "Review the hooks with /hooks; check commands are auto-detected from your Makefile (edit .agent-arche/config.json to change them)",
      "Replies use the Concise output style; switch with /output-style",
    );
  }
  if (scopeHasMemory(scope)) next.push("Fill memory/manifest.md (max 1200 characters)");
  if (scope === "subagents") next.push("Check the subagents with /agents");
  return { dest, metaDir: dest, steps, nextSteps: next, selectedSkills: [...skills], legacyPaths: fromLegacy ? LEGACY_PATHS.claude : [] };
}

function codexPlan(cwd: string, scope: InstallScope, skills: readonly string[], fromLegacy: boolean): InstallPlan {
  const dest = path.join(cwd, ".codex");
  const steps: PlanStep[] = skills.map((skill) => ({
    label: `.agents/skills/${skill}/`,
    src: path.join(SOURCE.codex, "skills", skill),
    destDir: path.join(cwd, ".agents", "skills", skill),
  }));
  if (scopeHasHooks(scope)) {
    steps.unshift(
      // Before 1.5.0 the installer owned config.toml, so upgrading from it replaces the file; otherwise the user's file stays.
      { label: ".codex/config.toml", src: path.join(SOURCE.codex, "config.toml"), destFile: path.join(dest, "config.toml"), skipIfExists: !fromLegacy },
      { label: ".codex/hooks.json", src: path.join(SOURCE.codex, "hooks.json"), destFile: path.join(dest, "hooks.json"), mergeJson: true },
      { label: ".codex/arche/arche.cjs", src: SOURCE.runtime, destFile: path.join(dest, "arche", "arche.cjs") },
      ...projectSteps(cwd),
    );
  }
  if (scopeHasMemory(scope)) steps.push(memoryStep(cwd));
  if (scope === "subagents") {
    steps.push({ label: ".codex/agents/", src: path.join(SOURCE.codex, "agents"), destDir: path.join(dest, "agents") });
  }
  const next = ["Commit .codex/ and .agents/skills/ (and .agent-arche/, memory/ if installed) to your repo"];
  if (scopeHasHooks(scope)) {
    next.push(
      "Trust the project and approve the hooks with /hooks (Codex asks again after every hook change)",
      "Start Codex from the repo root so the hooks find .codex/arche/arche.cjs",
    );
  }
  if (scopeHasMemory(scope)) next.push("Fill memory/manifest.md (max 1200 characters)");
  return {
    dest, metaDir: dest, steps, nextSteps: next, selectedSkills: [...skills], legacyPaths: fromLegacy ? LEGACY_PATHS.codex : [],
    agentsMdBlock: scopeHasHooks(scope),
  };
}
