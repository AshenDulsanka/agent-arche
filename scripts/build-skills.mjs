#!/usr/bin/env node
// Generates claude/skills and codex/skills from the single source in skills/.
//
//   node scripts/build-skills.mjs          write both platform copies
//   node scripts/build-skills.mjs --check  fail if the copies are out of date
//
// Source format: see skills/README.md.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(root, "skills");
const PLATFORMS = ["claude", "codex"];
const OTHER = { claude: "codex", codex: "claude" };
const TOKENS = {
  claude: {
    AGENT_FILE: "CLAUDE.md",
    SKILLS_DIR: ".claude/skills",
    SKILL_DIR: "${CLAUDE_SKILL_DIR}",
    AGENT_NAME: "Claude Code",
    ARCHE: "node .claude/arche/arche.cjs",
  },
  codex: {
    AGENT_FILE: "AGENTS.md",
    SKILLS_DIR: ".agents/skills",
    SKILL_DIR: ".agents/skills/{{SKILL_NAME}}",
    AGENT_NAME: "Codex",
    ARCHE: "node .codex/arche/arche.cjs",
  },
};
const FRONTMATTER_KEYS = new Set([
  "name", "description", "manual", "paths", "argument-hint", "display-name", "short-description",
]);

function fail(message) {
  console.error(`build-skills: ${message}`);
  process.exit(1);
}

function parseFrontmatter(text, file) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match) fail(`${file}: missing frontmatter`);
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue;
    const kv = /^([a-z-]+):\s*(.*)$/.exec(line);
    if (!kv) fail(`${file}: unsupported frontmatter line "${line}" (keep it flat, one key per line)`);
    if (!FRONTMATTER_KEYS.has(kv[1])) fail(`${file}: unknown frontmatter key "${kv[1]}"`);
    data[kv[1]] = kv[2].trim();
  }
  if (!data.name || !data.description) fail(`${file}: name and description are required`);
  return { data, body: text.slice(match[0].length) };
}

function unquote(value) {
  return value.replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
}

function yamlString(value) {
  return JSON.stringify(unquote(value));
}

// Keeps <!-- platform --> blocks for this platform, drops the other platform's blocks,
// and replaces {{TOKENS}}.
function render(text, platform, skillName) {
  const other = OTHER[platform];
  let out = text
    .replace(new RegExp(`<!-- ${other} -->[\\s\\S]*?<!-- /${other} -->\\r?\\n?`, "g"), "")
    .replace(new RegExp(`<!-- /?${platform} -->\\r?\\n?`, "g"), "");
  for (const [key, value] of Object.entries(TOKENS[platform])) out = out.replaceAll(`{{${key}}}`, value);
  out = out.replaceAll("{{SKILL_NAME}}", skillName);
  const leftover = /\{\{[A-Z_]+\}\}|<!-- \/?(claude|codex) -->/.exec(out);
  if (leftover) fail(`${skillName}: unresolved marker ${leftover[0]}`);
  return out;
}

function claudeFrontmatter(data) {
  const lines = [`name: ${data.name}`, `description: ${data.description}`];
  if (data["argument-hint"]) lines.push(`argument-hint: ${data["argument-hint"]}`);
  if (data.paths) lines.push(`paths: ${data.paths}`);
  if (data.manual === "true") lines.push("disable-model-invocation: true");
  return `---\n${lines.join("\n")}\n---\n`;
}

function codexFrontmatter(data) {
  return `---\nname: ${data.name}\ndescription: ${data.description}\n---\n`;
}

function codexOpenAiYaml(data) {
  const display = data["display-name"] ?? data.name.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  const short = data["short-description"] ?? unquote(data.description).split(/(?<=\.)\s/)[0].slice(0, 120);
  const lines = [
    "interface:",
    `  display_name: ${yamlString(display)}`,
    `  short_description: ${yamlString(short)}`,
    `  default_prompt: ${yamlString(`Use $${data.name} for this task.`)}`,
  ];
  if (data.manual === "true") lines.push("policy:", "  allow_implicit_invocation: false");
  return `${lines.join("\n")}\n`;
}

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full, base);
    return [path.relative(base, full).replace(/\\/g, "/")];
  });
}

const TEXT = /\.(md|txt|ya?ml|json|tsv|sh|mjs|cjs|js|ts|py|toml)$/i;

function buildPlatform(platform) {
  const files = new Map();
  for (const skill of fs.readdirSync(SOURCE, { withFileTypes: true })) {
    if (!skill.isDirectory()) continue;
    const dir = path.join(SOURCE, skill.name);
    const skillFile = path.join(dir, "SKILL.md");
    if (!fs.existsSync(skillFile)) fail(`${skill.name}: missing SKILL.md`);
    const { data, body } = parseFrontmatter(fs.readFileSync(skillFile, "utf8"), `${skill.name}/SKILL.md`);
    if (data.name !== skill.name) fail(`${skill.name}: frontmatter name "${data.name}" does not match folder`);
    const head = platform === "claude" ? claudeFrontmatter(data) : codexFrontmatter(data);
    files.set(`${skill.name}/SKILL.md`, Buffer.from(head + render(body, platform, skill.name)));
    if (platform === "codex") files.set(`${skill.name}/agents/openai.yaml`, Buffer.from(codexOpenAiYaml(data)));

    for (const rel of walk(dir)) {
      if (rel === "SKILL.md") continue;
      const platformOnly = /(^|\/)_(claude|codex)\//.exec(rel);
      if (platformOnly && platformOnly[2] !== platform) continue;
      const out = rel.replace(/(^|\/)_(claude|codex)\//, "$1");
      const raw = fs.readFileSync(path.join(dir, rel));
      files.set(
        `${skill.name}/${out}`,
        TEXT.test(rel) ? Buffer.from(render(raw.toString("utf8"), platform, skill.name)) : raw,
      );
    }
  }
  return files;
}

function readTree(dir) {
  if (!fs.existsSync(dir)) return new Map();
  return new Map(walk(dir).map((rel) => [rel, fs.readFileSync(path.join(dir, rel))]));
}

const check = process.argv.includes("--check");
let stale = [];
for (const platform of PLATFORMS) {
  const target = path.join(root, platform, "skills");
  const wanted = buildPlatform(platform);
  if (check) {
    const actual = readTree(target);
    for (const [rel, content] of wanted) {
      if (!actual.has(rel) || !actual.get(rel).equals(content)) stale.push(`${platform}/skills/${rel}`);
    }
    for (const rel of actual.keys()) if (!wanted.has(rel)) stale.push(`${platform}/skills/${rel} (extra)`);
    continue;
  }
  fs.rmSync(target, { recursive: true, force: true });
  for (const [rel, content] of wanted) {
    const file = path.join(target, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  console.log(`${platform}: ${new Set([...wanted.keys()].map((rel) => rel.split("/")[0])).size} skills`);
}
if (check && stale.length) {
  console.error(`Generated skills are out of date. Run: node scripts/build-skills.mjs\n${stale.slice(0, 20).join("\n")}`);
  process.exit(1);
}
