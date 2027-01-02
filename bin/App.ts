import fs from "fs";
import path from "path";
import {
  cancel,
  confirm,
  intro,
  isCancel,
  log,
  note,
  outro,
  select,
  spinner,
} from "@clack/prompts";
import pc from "picocolors";
import {
  INSTALL_SCOPE_META,
  INSTALL_SCOPES,
  PLATFORM_META,
  PROJECT_STAGE_META,
  PROJECT_TYPE_META,
  RETIRED_SKILLS,
  SKILL_GROUPS,
  migrateSkillNames,
  recommendedSkills,
  scopeHasHooks,
  type InstallScope,
  type Platform,
  type ProjectStage,
  type ProjectType,
} from "./lib/constants.js";
import { claudeCliAvailable, claudeMdExists, runClaudeInit } from "./lib/claude-init.js";
import { getPlan } from "./lib/plans.js";
import { skillMultiselect, skillSelectorCancel } from "./lib/skill-selector.js";
import type { InstallMeta, InstallPlan, InstallStepResult } from "./lib/types.js";
import {
  copyDir,
  copyFile,
  detectInstalls,
  fetchNpmHash,
  fetchNpmLatestVersion,
  isAllowedInstallPath,
  mergeJsonFile,
  readMeta,
  readPackageJson,
  removeLegacyPaths,
  summarizePlan,
  upsertManagedBlock,
  writeMeta,
} from "./lib/utils.js";

export interface AppOptions {
  force?: boolean;
  // Claude Code only: generate CLAUDE.md on first install when it is missing.
  init?: boolean;
  home?: boolean;
  yes?: boolean;
  platform?: Platform;
  scope?: InstallScope;
  projectType?: ProjectType;
  projectStage?: ProjectStage;
  selectedSkills?: readonly string[];
}

// Compares major.minor.patch; pre-release suffixes are ignored.
function olderThan(version: string, than: string): boolean {
  const [a, b] = [version, than].map((v) => v.split(/[.-]/).slice(0, 3).map((n) => Number(n) || 0));
  for (let i = 0; i < 3; i += 1) if ((a?.[i] ?? 0) !== (b?.[i] ?? 0)) return (a?.[i] ?? 0) < (b?.[i] ?? 0);
  return false;
}

function stopOnCancel(value: unknown): value is symbol {
  if (!isCancel(value)) return false;
  cancel("No files were changed.");
  return true;
}

function relativeTarget(cwd: string, target: string): string {
  const relative = path.relative(cwd, target).replace(/\\/g, "/");
  return relative || ".";
}

function formatPlan(plan: InstallPlan): string {
  const preview = summarizePlan(plan);
  if (!preview) return "Nothing to install.";

  const targets = preview.steps.map((step) => {
    const unit = step.count === 1 ? "file" : "files";
    return `${pc.cyan("◆")} ${step.label} ${pc.dim(`(${step.count} ${unit})`)}`;
  });

  if (preview.missing.length > 0) {
    targets.push(pc.yellow(`Missing: ${preview.missing.join(", ")}`));
  }

  return targets.join("\n");
}

function formatResults(results: InstallStepResult[]): string {
  return results
    .map((result) => `${pc.green("◆")} ${result.label} ${pc.dim(result.msg)}`)
    .join("\n");
}

function showExisting(existing: InstallMeta): void {
  log.warn(`Agent Arche v${existing.version} is already installed with this scope and skills.`);
  note("Run npx agent-arche update to replace the installed files.", "Existing installation");
  outro("No files were changed.");
}

async function choosePlatform(
  initialPlatform?: Platform,
  available: readonly Platform[] = Object.keys(PLATFORM_META) as Platform[],
): Promise<Platform | null> {
  if (initialPlatform) return initialPlatform;
  if (available.length === 1) return available[0] ?? null;

  const answer = await select<Platform>({
    message: "Which coding agent are you setting up?",
    initialValue: available[0],
    options: available.map((value) => ({
      value,
      label: PLATFORM_META[value].label,
      hint: PLATFORM_META[value].summary,
    })),
  });

  return stopOnCancel(answer) ? null : answer;
}

async function chooseScope(initialScope?: InstallScope): Promise<InstallScope | null> {
  if (initialScope) return initialScope;
  const answer = await select<InstallScope>({
    message: "What do you want to install?",
    initialValue: "skills-memory",
    options: INSTALL_SCOPES.map((value) => ({
      value,
      label: INSTALL_SCOPE_META[value].label,
      hint: INSTALL_SCOPE_META[value].summary,
    })),
  });
  return stopOnCancel(answer) ? null : answer;
}

async function chooseProjectType(initialType?: ProjectType): Promise<ProjectType | null> {
  if (initialType) return initialType;
  const answer = await select<ProjectType>({
    message: "What kind of project is this?",
    initialValue: "full-stack",
    options: Object.entries(PROJECT_TYPE_META).map(([value, meta]) => ({
      value: value as ProjectType,
      label: meta.label,
      hint: meta.summary,
    })),
  });
  return stopOnCancel(answer) ? null : answer;
}

async function chooseProjectStage(initialStage?: ProjectStage): Promise<ProjectStage | null> {
  if (initialStage) return initialStage;
  const answer = await select<ProjectStage>({
    message: "What stage is the project in?",
    initialValue: "established",
    options: Object.entries(PROJECT_STAGE_META).map(([value, meta]) => ({
      value: value as ProjectStage,
      label: meta.label,
      hint: meta.summary,
    })),
  });
  return stopOnCancel(answer) ? null : answer;
}

function normalizeSkills(skills: readonly string[]): string[] {
  if (skills.includes("*")) return Object.values(SKILL_GROUPS).flatMap((group) => group.map((skill) => skill.value));
  return migrateSkillNames(skills);
}

// Deletes skill folders this version no longer ships (renamed or retired).
function removeRetiredSkills(cwd: string, platform: Platform): string[] {
  const skillsDir = platform === "claude" ? path.join(cwd, ".claude", "skills") : path.join(cwd, ".agents", "skills");
  return RETIRED_SKILLS
    .filter((dir) => fs.existsSync(path.join(skillsDir, dir)))
    .map((dir) => {
      fs.rmSync(path.join(skillsDir, dir), { recursive: true, force: true });
      return dir;
    });
}

async function chooseSkills(
  projectType: ProjectType,
  projectStage: ProjectStage,
  initialSkills?: readonly string[],
  yes = false,
): Promise<string[] | null> {
  if (initialSkills) {
    const normalized = normalizeSkills(initialSkills);
    const unknown = initialSkills.filter((skill) => skill !== "*" && !normalized.includes(skill) && !normalized.includes(migrateSkillNames([skill])[0] ?? ""));
    if (unknown.length > 0) throw new Error(`Unknown skill selection: ${unknown.join(", ")}`);
    return normalized;
  }
  const defaults = recommendedSkills(projectType, projectStage);
  if (yes) return defaults;

  const answer = await skillMultiselect({
    message: "Select skills",
    items: Object.entries(SKILL_GROUPS).flatMap(([group, skills]) => skills.map((skill) => ({ ...skill, group }))),
    initialSelected: defaults,
    required: true,
    maxVisible: 14,
  });
  if (answer === skillSelectorCancel) {
    cancel("No files were changed.");
    return null;
  }
  return normalizeSkills(answer as string[]);
}

function sameSkills(left: readonly string[], right: readonly string[]): boolean {
  return [...left].sort().join("\n") === [...right].sort().join("\n");
}

async function resolveUpdate(cwd: string, requestedPlatform?: Platform, yes = false): Promise<InstallMeta | null> {
  const installs = detectInstalls(cwd);
  const platforms = installs.map((install) => install.meta.platform);

  if (requestedPlatform && !platforms.includes(requestedPlatform)) {
    log.info(`No ${PLATFORM_META[requestedPlatform].label} installation found. Run npx agent-arche install first.`);
    outro("No files were changed.");
    return null;
  }
  if (installs.length === 0) {
    log.info("No installation found. Run npx agent-arche install first.");
    outro("No files were changed.");
    return null;
  }
  if (!requestedPlatform && installs.length > 1 && yes) {
    throw new Error("Both Claude Code and Codex installs were found; pass --platform=claude or --platform=codex.");
  }

  const platform = await choosePlatform(requestedPlatform, platforms);
  const detected = installs.find((install) => install.meta.platform === platform);
  if (!detected) return null;

  // Compare with the version being run (npx agent-arche@latest update fetches the newest one).
  const current = readPackageJson().version;
  if (detected.meta.version === current) {
    log.info(`Already on v${current}.`);
    outro("Nothing to update.");
    return null;
  }
  log.step(`Updating v${detected.meta.version} → v${current}`);
  const latest = await fetchNpmLatestVersion();
  if (latest && olderThan(current, latest)) log.warn(`v${latest} is on npm; run npx agent-arche@latest update for it.`);
  return detected.meta;
}

async function installPlan(
  cwd: string,
  plan: InstallPlan,
  platform: Platform,
  scope: InstallScope,
  version: string,
): Promise<{ results: InstallStepResult[]; totalFiles: number; hash: string | null; missing: string[] }> {
  const results: InstallStepResult[] = [];
  const missing: string[] = [];
  let totalFiles = 0;
  const progress = spinner();

  progress.start("Installing Agent Arche");

  for (const step of plan.steps) {
    progress.message(`Installing ${step.label}`);

    if (!step.src || !fs.existsSync(step.src)) {
      missing.push(step.label);
      continue;
    }

    if ("destDir" in step && step.destDir) {
      if (!isAllowedInstallPath(cwd, step.destDir)) {
        results.push({ label: step.label, msg: "blocked (unsafe path)" });
        continue;
      }

      if (step.skipIfExists && fs.existsSync(step.destDir)) {
        results.push({ label: step.label, msg: "kept existing files" });
      } else {
        const count = copyDir(step.src, step.destDir, step.transform, step.exclude);
        totalFiles += count;
        results.push({ label: step.label, msg: `${count} file${count === 1 ? "" : "s"}` });
      }
      continue;
    }

    if ("destFile" in step && step.destFile) {
      if (!isAllowedInstallPath(cwd, step.destFile)) {
        results.push({ label: step.label, msg: "blocked (unsafe path)" });
        continue;
      }

      if (step.skipIfExists && fs.existsSync(step.destFile)) {
        results.push({ label: step.label, msg: "kept existing file" });
      } else if (step.mergeJson) {
        const existed = fs.existsSync(step.destFile);
        if (mergeJsonFile(step.src, step.destFile)) {
          totalFiles += 1;
          results.push({ label: step.label, msg: existed ? "merged into existing file" : "1 file" });
        } else {
          results.push({ label: step.label, msg: "kept existing file (invalid JSON, merge manually)" });
        }
      } else {
        copyFile(step.src, step.destFile);
        totalFiles += 1;
        results.push({ label: step.label, msg: "1 file" });
      }
    }
  }

  progress.message("Verifying package integrity");
  const hash = await fetchNpmHash(version);

  if (isAllowedInstallPath(cwd, plan.metaDir)) {
    writeMeta(plan.metaDir, {
      version,
      installedAt: new Date().toISOString(),
      source: "AshenDulsanka/agent-arche",
      sourceType: "npm",
      scope,
      platform,
      hash,
      selectedSkills: [...plan.selectedSkills],
    });
  }

  progress.stop(`${totalFiles} file${totalFiles === 1 ? "" : "s"} installed`);
  return { results, totalFiles, hash, missing };
}

async function generateClaudeMd(cwd: string, yes: boolean): Promise<boolean> {
  if (!claudeCliAvailable()) {
    log.info("Claude Code CLI not found on PATH, so CLAUDE.md was not generated.");
    return false;
  }

  if (!yes) {
    const approved = await confirm({
      message: "Generate CLAUDE.md from this project now? (runs Claude Code on Sonnet and uses your Claude usage)",
      initialValue: true,
    });
    if (isCancel(approved) || !approved) return false;
  }

  const progress = spinner();
  progress.start("Generating CLAUDE.md with Claude Code (this can take a few minutes)");
  const result = await runClaudeInit(cwd);
  if (result.ok) {
    progress.stop("CLAUDE.md created. Review it before committing.");
    return true;
  }
  progress.stop("CLAUDE.md was not generated");
  if (result.detail) log.warn(result.detail);
  return false;
}

function markHomeRepo(cwd: string): void {
  const file = path.join(cwd, ".agent-arche", "config.json");
  const saved = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  fs.writeFileSync(file, `${JSON.stringify({ ...saved, home: true }, null, 2)}\n`);
}

function agentsMdBlock(scope: InstallScope): string {
  return [
    "## Agent harness (agent-arche)",
    "",
    "- When reporting information to the user, be extremely concise and sacrifice grammar for the sake of concision.",
    "- Before saying work is done, `node .codex/arche/arche.cjs check` must pass.",
    ...(scope === "subagents"
      ? ["- Delegate to the explorer, test-runner and reviewer agents only when it keeps noisy output out of the main context."]
      : []),
  ].join("\n");
}

export async function runApp({
  force = false,
  yes = false,
  platform: requestedPlatform,
  scope: requestedScope,
  projectType: requestedProjectType,
  projectStage: requestedProjectStage,
  selectedSkills: requestedSkills,
  init = true,
  home = false,
}: AppOptions = {}): Promise<number> {
  const cwd = process.cwd();
  const pkg = readPackageJson();

  intro(`${pc.bgCyan(pc.black(" agent-arche "))} ${pc.dim(`v${pkg.version}`)}`);

  let platform: Platform | undefined = requestedPlatform;
  let scope = requestedScope;
  let projectType = requestedProjectType;
  let projectStage = requestedProjectStage;
  let selectedSkills = requestedSkills ? [...requestedSkills] : undefined;
  if (force) {
    const existing = await resolveUpdate(cwd, platform, yes);
    if (!existing) return 0;
    platform = existing.platform;
    scope = existing.scope;
    selectedSkills = existing.selectedSkills;
  } else {
    if (yes && !platform) throw new Error("--yes needs --platform=claude or --platform=codex.");
    platform = await choosePlatform(platform) ?? undefined;
    if (!platform) return 0;
    if (home) {
      const installed = readMeta(path.join(cwd, platform === "claude" ? ".claude" : ".codex"));
      selectedSkills ??= installed?.selectedSkills ?? [];
      scope ??= installed && scopeHasHooks(installed.scope) ? installed.scope : "skills-hooks";
    }
    scope = await chooseScope(scope ?? (yes ? "skills-memory" : undefined)) ?? undefined;
    if (!scope) return 0;
    // --yes takes the defaults for anything not given on the command line.
    if (!selectedSkills && !yes) {
      projectType = await chooseProjectType(projectType) ?? undefined;
      if (!projectType) return 0;
      projectStage = await chooseProjectStage(projectStage) ?? undefined;
      if (!projectStage) return 0;
    }
  }

  selectedSkills = await chooseSkills(projectType ?? "general", projectStage ?? "established", selectedSkills, yes) ?? undefined;
  if (!selectedSkills || (selectedSkills.length === 0 && !scopeHasHooks(scope))) return 0;

  const existing = readMeta(path.join(cwd, platform === "claude" ? ".claude" : ".codex"));
  // Installs older than 1.5.0 used the previous layout (orchestration, context compiler, commerce).
  const fromLegacy = Boolean(existing && olderThan(existing.version, "1.5.0"));
  const plan = getPlan(platform, cwd, scope, selectedSkills, fromLegacy);
  if (
    existing
    && existing.platform === platform
    && existing.scope === scope
    && existing.version === pkg.version
    && sameSkills(existing.selectedSkills, plan.selectedSkills)
    && !force
    && !home
  ) {
    showExisting(existing);
    return 0;
  }

  note(formatPlan(plan), `Install in ${relativeTarget(path.dirname(cwd), cwd)}`);
  note(`${PLATFORM_META[platform].label} · ${INSTALL_SCOPE_META[scope].label}\n${plan.selectedSkills.join(", ") || "No skills"}`, "Setup");

  if (!yes) {
    const approved = await confirm({
      message: force ? "Update these files?" : "Install these files?",
      initialValue: true,
    });
    if (stopOnCancel(approved) || !approved) {
      if (!isCancel(approved)) cancel("No files were changed.");
      return 0;
    }
  }

  const removedLegacy = removeLegacyPaths(cwd, plan.legacyPaths);
  const result = await installPlan(cwd, plan, platform, scope, pkg.version);
  if (home) markHomeRepo(cwd);
  if (plan.agentsMdBlock) {
    const status = upsertManagedBlock(path.join(cwd, "AGENTS.md"), agentsMdBlock(scope));
    if (status !== "unchanged") result.results.push({ label: "AGENTS.md", msg: `${status} agent-arche block` });
  }
  if (result.results.length > 0) note(formatResults(result.results), "Installed");
  if (result.missing.length > 0) log.warn(`Skipped missing sources: ${result.missing.join(", ")}`);
  if (!result.hash) log.warn("Package integrity could not be fetched (offline or unpublished).");

  const removed = [...(fromLegacy ? removeRetiredSkills(cwd, platform) : []), ...removedLegacy];
  if (removed.length > 0) log.info(`Removed files from earlier versions: ${removed.join(", ")}`);
  if (fs.existsSync(path.join(cwd, "memory", "decisions")) || fs.existsSync(path.join(cwd, "memory", "learnings"))) {
    log.info(`Old memory layout found. Run: node .${platform}/arche/arche.cjs mem migrate`);
  }

  const steps = [...plan.nextSteps];
  if (platform === "claude" && !existing && !claudeMdExists(cwd)) {
    const created = init && await generateClaudeMd(cwd, yes);
    if (!created) steps.unshift("Run /init in Claude Code to create CLAUDE.md");
  }

  note(steps.map((step, index) => `${index + 1}. ${step}`).join("\n"), "Next steps");
  outro(force ? "Agent Arche updated." : "Agent Arche is ready.");
  return 0;
}
