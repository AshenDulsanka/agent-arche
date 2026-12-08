export const META_FILE = "agent-arche.json";

export const PLATFORM_META = {
  claude: {
    label: "Claude Code",
    summary: "Installs into .claude/ with lean settings, hooks, and cheap subagents.",
  },
  codex: {
    label: "Codex",
    summary: "Installs into .codex/ and .agents/skills/.",
  },
} as const;

export type Platform = keyof typeof PLATFORM_META;

export const INSTALL_SCOPE_META = {
  skills: {
    label: "Skills only",
    summary: "Selected skills only. No hooks, memory, or subagents.",
  },
  "skills-hooks": {
    label: "Skills + hooks",
    summary: "Adds safety, check gates, deslop tracking, and the runtime.",
  },
  "skills-memory": {
    label: "Skills + hooks + memory (Recommended)",
    summary: "Adds git-reviewed project memory with expiry and automatic recall.",
  },
  subagents: {
    label: "Everything + cheap subagents",
    summary: "Adds explore, test-runner, and reviewer subagents that keep noisy output out of context.",
  },
} as const;

export type InstallScope = keyof typeof INSTALL_SCOPE_META;
export const INSTALL_SCOPES = Object.keys(INSTALL_SCOPE_META) as InstallScope[];

export function scopeHasHooks(scope: InstallScope): boolean {
  return scope !== "skills";
}

export function scopeHasMemory(scope: InstallScope): boolean {
  return scope === "skills-memory" || scope === "subagents";
}

export interface SkillOption {
  value: string;
  label: string;
  hint: string;
}

export const SKILL_GROUPS: Record<string, readonly SkillOption[]> = {
  Build: [
    { value: "implement", label: "implement", hint: "code changes end to end" },
    { value: "tdd", label: "tdd", hint: "failing test first for fixes and features" },
    { value: "diagnosing-bugs", label: "diagnosing-bugs", hint: "root-cause loop for hard bugs" },
    { value: "deslop", label: "deslop", hint: "remove AI slop; tracks what is already clean" },
    { value: "blast-radius", label: "blast-radius", hint: "prove what a change could break" },
    { value: "correct", label: "correct", hint: "turn repeated mistakes into types, lints, tests" },
  ],
  Review: [
    { value: "diff-review", label: "diff-review", hint: "correctness and spec gate" },
    { value: "thermo-nuclear-code-quality-review", label: "thermo-nuclear-code-quality-review", hint: "strict quality review after a feature is built" },
    { value: "security-audit", label: "security-audit", hint: "trust-boundary changes" },
  ],
  Planning: [
    { value: "wayfinder", label: "wayfinder", hint: "map and decide work too big for one session" },
    { value: "grilling", label: "grilling", hint: "pressure-test a plan" },
    { value: "domain-modeling", label: "domain-modeling", hint: "glossary and ADRs" },
    { value: "to-spec", label: "to-spec", hint: "conversation to spec" },
    { value: "to-tickets", label: "to-tickets", hint: "spec to vertical tickets" },
    { value: "reframe", label: "reframe", hint: "restate the goal with expert vocabulary" },
    { value: "figure-it-out", label: "figure-it-out", hint: "auditable plan, log, and verification" },
    { value: "how", label: "how", hint: "explain how part of the code works" },
  ],
  Architecture: [
    { value: "codebase-design", label: "codebase-design", hint: "deep modules and seams" },
    { value: "improve-codebase-architecture", label: "improve-codebase-architecture", hint: "find high-leverage refactors" },
  ],
  Design: [
    { value: "design", label: "design", hint: "build and polish UI" },
    { value: "motion", label: "motion", hint: "animation build, review, audit" },
    { value: "design-review", label: "design-review", hint: "ranked UI review of a screen or diff" },
    { value: "ui-workbench", label: "ui-workbench", hint: "every state, worst-case data, variants" },
    { value: "taste", label: "taste", hint: "capture a style; learn from corrections" },
  ],
  "Writing and setup": [
    { value: "writing", label: "writing", hint: "clear docs, READMEs, PR text" },
    { value: "project-startup", label: "project-startup", hint: "new or unconfigured projects" },
    { value: "migrate-oxlint-config", label: "migrate-oxlint-config", hint: "adopt the strict oxlint preset" },
    { value: "automate-me", label: "automate-me", hint: "build a personal skill from your sessions" },
  ],
  Domain: [
    { value: "postgres-patterns", label: "postgres-patterns", hint: "PostgreSQL work" },
    { value: "seo", label: "seo", hint: "crawlability and search performance" },
  ],
  Delivery: [
    { value: "git", label: "git", hint: "branches, commits, PRs" },
    { value: "handoff", label: "handoff", hint: "compact continuation notes" },
    { value: "karpathy-guidelines", label: "karpathy-guidelines", hint: "surgical coding guardrails" },
  ],
};

export const ALL_SKILLS = Object.values(SKILL_GROUPS).flatMap((group) => group.map((skill) => skill.value));

export const PROJECT_TYPE_META = {
  "full-stack": { label: "Full-stack", summary: "Frontend and backend in the same project." },
  backend: { label: "Backend", summary: "APIs, services, data, or infrastructure." },
  frontend: { label: "Frontend", summary: "UI-focused project." },
  general: { label: "General / other", summary: "CLI, library, tooling, or docs." },
} as const;

export const PROJECT_STAGE_META = {
  established: { label: "Established project", summary: "Already has code and conventions." },
  greenfield: { label: "Greenfield project", summary: "New or unconfigured project." },
} as const;

export type ProjectType = keyof typeof PROJECT_TYPE_META;
export type ProjectStage = keyof typeof PROJECT_STAGE_META;

const CORE_RECOMMENDED = [
  "implement", "tdd", "diagnosing-bugs", "deslop", "diff-review", "thermo-nuclear-code-quality-review",
  "security-audit", "git", "handoff", "karpathy-guidelines", "codebase-design", "writing",
] as const;

const PROJECT_TYPE_RECOMMENDED: Record<ProjectType, readonly string[]> = {
  "full-stack": ["design", "motion", "design-review", "seo", "postgres-patterns"],
  backend: ["postgres-patterns"],
  frontend: ["design", "motion", "design-review", "seo"],
  general: [],
};

const PROJECT_STAGE_RECOMMENDED: Record<ProjectStage, readonly string[]> = {
  established: [],
  greenfield: ["project-startup", "wayfinder", "grilling", "domain-modeling", "to-spec", "to-tickets"],
};

export function recommendedSkills(projectType: ProjectType, projectStage: ProjectStage): string[] {
  return [...new Set([...CORE_RECOMMENDED, ...PROJECT_TYPE_RECOMMENDED[projectType], ...PROJECT_STAGE_RECOMMENDED[projectStage]])];
}

// Former names: installs recorded under them move to the new name.
export const RENAMED_SKILLS: Readonly<Record<string, string>> = {
  "security-review": "security-audit",
  "code-review": "diff-review",
  "grill-with-docs": "grilling",
};

// Folders versions before 1.5.0 installed that are no longer shipped; update removes them.
export const RETIRED_SKILLS = [
  "caveman", "orchestrate", "grill-with-docs", "code-review", "security-review",
  "commerce-integration-debugging", "django-commerce-backend",
  "klaviyo-customer-agent", "klaviyo-operations", "klaviyo-product-recommendations",
  "shopify-admin", "shopify-custom-data", "shopify-dev", "shopify-liquid", "shopify-use-shopify-cli",
] as const;

export function migrateSkillNames(skills: readonly string[]): string[] {
  return [...new Set(skills.map((skill) => RENAMED_SKILLS[skill] ?? skill))].filter((skill) => ALL_SKILLS.includes(skill));
}
