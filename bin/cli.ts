#!/usr/bin/env node

import { runApp } from "./App.js";
import { benchCommand } from "./lib/bench.js";
import { readPackageJson } from "./lib/utils.js";
import type { InstallScope, Platform, ProjectStage, ProjectType } from "./lib/constants.js";

function showHelp(): void {
  console.log(`
agent-arche - Lean skills, hooks, memory and cheap subagents for Claude Code and Codex

Usage
  npx agent-arche [install] [options]
  npx agent-arche update [options]
  npx agent-arche bench    Compare plain Claude with agent-arche on your own git history

Options
  --platform=<agent>      claude or codex
  --skills-only           Selected skills only
  --skills-hooks          Skills plus hooks and the runtime
  --skills-memory         Skills, hooks, runtime and project memory (recommended)
  --subagents             Everything plus cheap explore, test-runner and reviewer subagents
  --home                  Home repo: hooks only, and they follow every project you change from it
  --project-type=<type>   full-stack, backend, frontend, or general
  --project-stage=<type>  established or greenfield
  --select-skills=a,b     Install an explicit comma-separated skill set
  --all-skills            Install every skill
  --no-init               Claude Code: skip generating CLAUDE.md on first install
  -y, --yes               Accept the recommended skills
  -v, --version           Print the CLI version
  -h, --help              Show this help

Examples
  npx agent-arche
  npx agent-arche --platform=claude --skills-memory --yes
  npx agent-arche --platform=codex --subagents --project-type=backend --yes
  npx agent-arche --platform=claude --skills-only --select-skills=implement,design,git
  npx agent-arche --platform=claude --home --yes
  npx agent-arche update --platform=codex

Source
  https://github.com/AshenDulsanka/agent-arche
`);
}

const args = process.argv.slice(2);
const command = args.find((arg) => !arg.startsWith("-")) ?? "install";
const knownFlags = new Set([
  "-h",
  "--help",
  "-v",
  "--version",
  "-y",
  "--yes",
  "--skills-only",
  "--skills-hooks",
  "--skills-memory",
  "--subagents",
  "--all-skills",
  "--home",
  "--no-init",
]);
const unknownFlag = args.find((arg) => (
  arg.startsWith("-")
  && !knownFlags.has(arg)
  && !arg.startsWith("--select-skills=")
  && !arg.startsWith("--platform=")
  && !arg.startsWith("--project-type=")
  && !arg.startsWith("--project-stage=")
));
const scopeFlags = ["--skills-only", "--skills-hooks", "--skills-memory", "--subagents"]
  .filter((flag) => args.includes(flag));

function requestedScope(): InstallScope | undefined {
  if (args.includes("--home") && scopeFlags.length === 0) return "skills-hooks";
  if (args.includes("--skills-only")) return "skills";
  if (args.includes("--skills-hooks")) return "skills-hooks";
  if (args.includes("--skills-memory")) return "skills-memory";
  if (args.includes("--subagents")) return "subagents";
  return undefined;
}

function requestedPlatform(): Platform | undefined {
  const value = args.find((arg) => arg.startsWith("--platform="))?.slice("--platform=".length);
  if (!value) return undefined;
  if (["claude", "codex"].includes(value)) return value as Platform;
  throw new Error(`Unknown platform: ${value}`);
}

function requestedSkills(): string[] | undefined {
  const explicit = args.find((arg) => arg.startsWith("--select-skills="));
  if (!explicit && args.includes("--home")) return args.includes("--all-skills") ? ["*"] : [];
  if (!explicit) return args.includes("--all-skills") ? ["*"] : undefined;
  return explicit.slice("--select-skills=".length).split(",").map((skill) => skill.trim()).filter(Boolean);
}

function requestedProjectType(): ProjectType | undefined {
  const value = args.find((arg) => arg.startsWith("--project-type="))?.slice("--project-type=".length);
  if (!value) return undefined;
  if (["full-stack", "backend", "frontend", "general"].includes(value)) return value as ProjectType;
  throw new Error(`Unknown project type: ${value}`);
}

function requestedProjectStage(): ProjectStage | undefined {
  const value = args.find((arg) => arg.startsWith("--project-stage="))?.slice("--project-stage=".length);
  if (!value) return undefined;
  if (["established", "greenfield"].includes(value)) return value as ProjectStage;
  throw new Error(`Unknown project stage: ${value}`);
}

if (args.includes("--version") || args.includes("-v")) {
  console.log(readPackageJson().version);
} else if (args.includes("--help") || args.includes("-h") || command === "help") {
  showHelp();
} else if (command === "bench") {
  benchCommand(args.slice(args.indexOf("bench") + 1)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    },
  );
} else if (unknownFlag) {
  console.error(`Unknown option: ${unknownFlag}`);
  console.error("Run npx agent-arche --help for usage.");
  process.exitCode = 1;
} else if (scopeFlags.length > 1) {
  console.error(`Choose one install scope, not: ${scopeFlags.join(", ")}`);
  console.error("Run npx agent-arche --help for usage.");
  process.exitCode = 1;
} else if (args.includes("--home") && args.includes("--skills-only")) {
  console.error("--home needs the hooks, so it cannot be used with --skills-only.");
  process.exitCode = 1;
} else if (command !== "install" && command !== "update") {
  console.error(`Unknown command: ${command}`);
  console.error("Run npx agent-arche --help for usage.");
  process.exitCode = 1;
} else {
  Promise.resolve().then(() => runApp({
    force: command === "update",
    yes: args.includes("--yes") || args.includes("-y"),
    platform: requestedPlatform(),
    scope: requestedScope(),
    projectType: requestedProjectType(),
    projectStage: requestedProjectStage(),
    selectedSkills: requestedSkills(),
    home: args.includes("--home"),
    init: !args.includes("--no-init"),
  })).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Installation failed: ${message}`);
      process.exitCode = 1;
    },
  );
}
