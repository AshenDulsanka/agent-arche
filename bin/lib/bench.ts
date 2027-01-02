import spawnCommand from "cross-spawn";
import { spawn, spawnSync, type ChildProcess } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { readPackageJson } from "./utils.js";

export const ARMS = ["plain", "arche"] as const;
export type Arm = (typeof ARMS)[number];

interface Config {
  setup?: string;
  check?: string;
  test: string[];
  allow: string[];
  model?: string;
  effort?: string;
  maxUsd: number;
}

export interface Result {
  task: string;
  arm: Arm;
  attempt: number;
  version: string;
  solved: boolean;
  failedTests: string[];
  checkPassed: boolean | null;
  usd: number;
  minutes: number;
  sessionError: string | null;
  folder: string;
}

export interface Candidate {
  commit: string;
  date: string;
  subject: string;
  files: number;
  lines: number;
  tests: string[];
}

const TEST_FILE = /\.(test|spec)\.[a-z]+$|_test\.(go|py|rb|exs)$|(^|\/)test_[^/]+\.py$/;
const TEST_SUPPORT = /(^|\/)(tests?|__tests__|spec|fixtures)\//;
const NOT_SOURCE = /\.(md|json|lock|svg|snap)$|(^|\/)(pnpm-lock|package-lock|yarn\.lock)/;
const HARNESS = [".claude", ".codex", ".agents"];
const MANAGED_BLOCK = /\n*<!-- agent-arche:start -->[\s\S]*?<!-- agent-arche:end -->\n*/g;
const PARENT_SESSION = /^(ORCA_|CLAUDECODE$|CLAUDE_PROJECT_DIR$|CLAUDE_CODE_(ENTRYPOINT|SESSION_ID|CHILD_SESSION|SSE_PORT)$)/;
const TODO = "TODO";
const DEFAULT_CONFIG: Config = {
  setup: "",
  check: "make ci-fast",
  test: ["make", "test", "FILE={file}"],
  allow: ["make", "node", "git", "ls", "cat", "cd", "grep", "rg", "find", "head", "tail", "sed", "wc", "diff", "echo", "mkdir", "cp", "mv", "rm"],
  maxUsd: 10,
};

const benchDir = (cwd: string) => path.join(cwd, ".agent-arche", "bench");
const configFile = (cwd: string) => path.join(benchDir(cwd), "config.json");
const resultsFile = (cwd: string) => path.join(benchDir(cwd), "results.jsonl");
const requestFile = (cwd: string, task: string) => path.join(benchDir(cwd), `${task}.md`);

function git(cwd: string, args: string[], env: NodeJS.ProcessEnv = process.env): string {
  const run = spawnSync("git", args, { cwd, env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`git ${args[0]} failed: ${run.stderr.trim()}`);
  return run.stdout;
}

interface Output {
  ok: boolean;
  stdout: string;
  stderr: string;
}

const shell = (command: string, cwd: string) => outputOf(spawn(command, { cwd, shell: true }));

const program = ([name, ...args]: string[], cwd: string, input = "", env: NodeJS.ProcessEnv = process.env) => outputOf(spawnCommand(name, args, { cwd, env }), input);

function outputOf(child: ChildProcess, input = ""): Promise<Output> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    child.stdout?.setEncoding("utf8").on("data", (text: string) => { stdout += text; });
    child.stderr?.setEncoding("utf8").on("data", (text: string) => { stderr += text; });
    child.stdin?.on("error", () => undefined);
    child.on("error", (error) => resolve({ ok: false, stdout, stderr: error.message }));
    child.on("close", (code) => resolve({ ok: code === 0, stdout, stderr }));
    child.stdin?.end(input);
  });
}

export function findCandidates(cwd: string, limit = 20): Candidate[] {
  const found: Candidate[] = [];
  const log = git(cwd, ["log", "--no-merges", "--numstat", "--no-renames", "--format=%x00%h%x09%as%x09%s", "-n", "2000"]);
  for (const entry of log.split("\0").slice(1)) {
    const [head, ...rows] = entry.split("\n");
    const [commit, date, ...subject] = head.split("\t");
    const changes = rows.filter((row) => row.includes("\t")).map((row) => {
      const [added, removed, file] = row.split("\t");
      return { file, added: Number(added) || 0, lines: (Number(added) || 0) + (Number(removed) || 0) };
    });
    const tests = changes.filter(({ file, added }) => TEST_FILE.test(file) && added > 0).map(({ file }) => file);
    const source = changes.filter(({ file }) => !TEST_FILE.test(file) && !NOT_SOURCE.test(file));
    const lines = source.reduce((sum, change) => sum + change.lines, 0);
    if (tests.length && source.length >= 2 && lines >= 80 && lines <= 3000) {
      found.push({ commit, date, subject: subject.join("\t"), files: source.length, lines, tests });
    }
    if (found.length === limit) break;
  }
  return found;
}

function hiddenFiles(cwd: string, commit: string): { tests: string[]; support: string[] } {
  const changed = git(cwd, ["diff", "--name-only", "-z", "--no-renames", "--diff-filter=AM", `${commit}^`, commit]).split("\0").filter(Boolean);
  const tests = changed.filter((file) => TEST_FILE.test(file));
  return { tests, support: changed.filter((file) => TEST_SUPPORT.test(file) && !tests.includes(file)) };
}

function exportTree(cwd: string, ref: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  const index = `${dest}.index`;
  const env = { ...process.env, GIT_INDEX_FILE: index };
  try {
    git(cwd, ["read-tree", ref], env);
    git(cwd, ["-c", "core.autocrlf=false", "checkout-index", "--all", `--prefix=${dest.replace(/\\/g, "/")}/`], env);
  } finally {
    fs.rmSync(index, { force: true });
  }
}

export function writeInside(root: string, file: string, content: string | Buffer): void {
  const parts = path.normalize(file).split(path.sep);
  const isLink = (target: string) => fs.lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
  const folders = [path.dirname(root), ...parts.map((_, depth) => path.join(root, ...parts.slice(0, depth)))];
  if (folders.some(isLink)) throw new Error(`${file} goes through a link, so it was not written.`);
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.rmSync(target, { force: true });
  fs.writeFileSync(target, content, { flag: "wx" });
}

function addHiddenFiles(cwd: string, commit: string, files: string[], dest: string): void {
  for (const file of files) {
    const show = spawnSync("git", ["show", `${commit}:${file}`], { cwd, maxBuffer: 256 * 1024 * 1024 });
    if (show.status !== 0) throw new Error(`Cannot read ${file} at ${commit}.`);
    writeInside(dest, file, show.stdout);
  }
}

async function failingTests(config: Config, tests: string[], dest: string): Promise<string[]> {
  const failed: string[] = [];
  for (const file of tests) {
    if (!(await program(config.test.map((part) => part.replaceAll("{file}", file)), dest)).ok) failed.push(file);
  }
  return failed;
}

async function prepare(config: Config, dest: string): Promise<void> {
  if (!config.setup) return;
  const setup = await shell(config.setup, dest);
  if (!setup.ok) throw new Error(`"${config.setup}" failed in ${dest}:\n${(setup.stdout + setup.stderr).slice(-1500)}`);
}

function readConfig(cwd: string): Config {
  const file = configFile(cwd);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(benchDir(cwd), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`);
    fs.writeFileSync(path.join(benchDir(cwd), ".gitignore"), "results.jsonl\n");
    throw new Error(`Created ${path.relative(cwd, file)}. Set the commands for this project, then run this again.`);
  }
  return { ...DEFAULT_CONFIG, ...(JSON.parse(fs.readFileSync(file, "utf8")) as Partial<Config>) };
}

function newFolder(name: string): string {
  const own = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "agent-arche-bench-"));
  return path.join(own, `${name}-${own.slice(-6).toLowerCase()}`);
}

const removeFolder = (folder: string) => fs.rmSync(path.dirname(folder), { recursive: true, force: true });

export async function addTask(cwd: string, ref: string): Promise<string> {
  const config = readConfig(cwd);
  const task = git(cwd, ["rev-parse", "--short=10", `${ref}^{commit}`]).trim();
  const { tests, support } = hiddenFiles(cwd, task);
  if (!tests.length) throw new Error(`${task} adds or changes no tests.`);
  for (const [name, tree, shouldPass] of [["after", task, true], ["before", `${task}^`, false]] as const) {
    const folder = newFolder(`${task}-${name}`);
    let failed: string[];
    try {
      exportTree(cwd, tree, folder);
      await prepare(config, folder);
      addHiddenFiles(cwd, task, [...tests, ...support], folder);
      failed = await failingTests(config, tests, folder);
    } finally {
      removeFolder(folder);
    }
    if (shouldPass && failed.length) throw new Error(`Not usable: with the real solution these tests still fail: ${failed.join(", ")}`);
    if (!shouldPass && !failed.length) throw new Error("Not usable: the tests already pass on the code before this commit.");
  }
  const file = requestFile(cwd, task);
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, [
      `${TODO}: write the request as you would ask for it, then delete this line. Name every export, route and message the tests rely on: ${tests.join(", ")}`,
      "",
      git(cwd, ["log", "-1", "--format=%B", task]).trim(),
      "",
    ].join("\n"));
  }
  return file;
}

function removeHarness(folder: string): void {
  const entries = [...HARNESS, ".agent-arche"];
  if (fs.existsSync(path.join(folder, "memory", "manifest.md"))) entries.push("memory");
  for (const entry of entries) fs.rmSync(path.join(folder, entry), { recursive: true, force: true });
  removeManagedBlock(folder);
}

export function removeManagedBlock(folder: string): void {
  const root = fs.realpathSync(folder);
  for (const name of ["AGENTS.md", "CLAUDE.md"]) {
    const file = path.join(folder, name);
    if (!fs.lstatSync(file, { throwIfNoEntry: false })) continue;
    const real = fs.existsSync(file) ? fs.realpathSync(file) : "";
    if (!real.startsWith(root + path.sep)) fs.unlinkSync(file);
    else writeInside(root, path.relative(root, real), fs.readFileSync(real, "utf8").replace(MANAGED_BLOCK, "\n"));
  }
}

export function dropOutsideLinks(folder: string): void {
  const root = fs.realpathSync(folder);
  const clean = (target: string): void => {
    const entry = fs.lstatSync(target, { throwIfNoEntry: false });
    if (entry?.isDirectory()) fs.readdirSync(target).forEach((name) => clean(path.join(target, name)));
    if (!entry?.isSymbolicLink()) return;
    const real = fs.existsSync(target) ? fs.realpathSync(target) : "";
    if (!real.startsWith(root + path.sep) || fs.statSync(real).isDirectory()) fs.unlinkSync(target);
  };
  for (const entry of [".agent-arche", "memory"]) clean(path.join(folder, entry));
}

function installHarness(folder: string): void {
  for (const entry of HARNESS) fs.rmSync(path.join(folder, entry), { recursive: true, force: true });
  dropOutsideLinks(folder);
  removeManagedBlock(folder);
  const cli = [...process.execArgv, process.argv[1], "--platform=claude", "--subagents", "--yes", "--no-init"];
  const run = spawnSync(process.execPath, cli, { cwd: folder, encoding: "utf8" });
  if (run.status !== 0) throw new Error(`Installing agent-arche failed: ${(run.stdout + run.stderr).slice(-800)}`);
}

function gitBash(cwd: string): NodeJS.ProcessEnv {
  if (process.platform !== "win32" || process.env.CLAUDE_CODE_GIT_BASH_PATH) return {};
  const bash = path.resolve(git(cwd, ["--exec-path"]).trim(), "..", "..", "..", "bin", "bash.exe");
  if (!fs.existsSync(bash)) throw new Error("Git Bash not found. Install Git for Windows, or set CLAUDE_CODE_GIT_BASH_PATH to its bash.exe.");
  return { CLAUDE_CODE_GIT_BASH_PATH: bash };
}

export function instructionsAbove(folder: string): string[] {
  const above: string[] = [];
  for (let dir = path.dirname(folder); ; dir = path.dirname(dir)) {
    const base = dir.replace(/\\/g, "/").replace(/\/$/, "");
    above.push(`${base}/CLAUDE.md`, `${base}/CLAUDE.local.md`, `${base}/.claude/**`);
    if (dir === path.dirname(dir)) return above;
  }
}

function parseReport(text: string): { total_cost_usd?: number; is_error?: boolean; subtype?: string; result?: string } | null {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function session(config: Config, folder: string, request: string): Promise<Pick<Result, "usd" | "minutes" | "sessionError">> {
  const settings = `${folder}.settings.json`;
  const allow = ["Read", "Edit", "Write", "Glob", "Grep", "Skill", "Agent", "TodoWrite", ...config.allow.map((name) => `Bash(${name} *)`)];
  writeInside(path.dirname(settings), path.basename(settings), JSON.stringify({ permissions: { allow }, claudeMdExcludes: instructionsAbove(folder) }));
  const command = [
    "claude", "-p", "--output-format", "json", "--setting-sources", "project", "--strict-mcp-config", "--permission-mode", "acceptEdits", "--disallowedTools", "PowerShell",
    "--max-budget-usd", String(config.maxUsd), "--settings", settings,
    ...(config.model ? ["--model", config.model] : []),
    ...(config.effort ? ["--effort", config.effort] : []),
  ];
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !PARENT_SESSION.test(name))), ...gitBash(folder) };
  const started = Date.now();
  const run = await program(command, folder, request, env);
  const minutes = (Date.now() - started) / 60_000;
  const report = parseReport(run.stdout);
  if (!report || (report.is_error && !report.total_cost_usd)) {
    throw new Error(`Claude did not run: ${(report?.result || run.stderr || run.stdout || "no output").trim().slice(-300)}`);
  }
  return { usd: report.total_cost_usd ?? 0, minutes, sessionError: report.is_error ? report.subtype ?? "error" : null };
}

async function attempt(cwd: string, config: Config, task: string, arm: Arm, number: number, folder: string): Promise<Result> {
  exportTree(cwd, `${task}^`, folder);
  if (arm === "arche") installHarness(folder);
  else removeHarness(folder);
  git(folder, ["init", "--quiet", "--initial-branch=main"]);
  git(folder, ["add", "--all"]);
  git(folder, ["-c", "user.name=bench", "-c", "user.email=bench@example.invalid", "-c", "commit.gpgsign=false", "commit", "--quiet", "--no-verify", "-m", "start"]);
  await prepare(config, folder);
  const outcome = await session(config, folder, fs.readFileSync(requestFile(cwd, task), "utf8"));
  const checkPassed = config.check ? (await shell(config.check, folder)).ok : null;
  const { tests, support } = hiddenFiles(cwd, task);
  addHiddenFiles(cwd, task, [...tests, ...support], folder);
  const failedTests = await failingTests(config, tests, folder);
  return { task, arm, attempt: number, version: readPackageJson().version, solved: failedTests.length === 0, failedTests, checkPassed, ...outcome, folder };
}

function readResults(cwd: string): Result[] {
  const file = resultsFile(cwd);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as Result) : [];
}

function readyTasks(cwd: string): string[] {
  const tasks = fs.readdirSync(benchDir(cwd)).filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3));
  const unfinished = tasks.filter((task) => fs.readFileSync(requestFile(cwd, task), "utf8").startsWith(TODO));
  if (unfinished.length) throw new Error(`Write the request first in: ${unfinished.map((task) => path.relative(cwd, requestFile(cwd, task))).join(", ")}`);
  if (!tasks.length) throw new Error("No tasks yet. Pick a commit with `bench find`, then `bench add <commit>`.");
  return tasks.sort();
}

async function runBench(cwd: string, tries: number, parallel: number): Promise<number> {
  const config = readConfig(cwd);
  const tasks = readyTasks(cwd);
  const done = new Set(readResults(cwd).map((result) => `${result.task} ${result.arm} ${result.attempt}`));
  const queue = Array.from({ length: tries }, (_, index) => index + 1)
    .flatMap((number) => tasks.flatMap((task, index) => {
      const arms = (index + number) % 2 ? [...ARMS] : [...ARMS].reverse();
      return arms.map((arm) => ({ task, arm, number }));
    }))
    .filter(({ task, arm, number }) => !done.has(`${task} ${arm} ${number}`));
  let broken = 0;
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const name = `${job.task} ${job.arm} ${job.number}`;
      const folder = newFolder(`${job.task}-${job.arm}-${job.number}`);
      try {
        const result = await attempt(cwd, config, job.task, job.arm, job.number, folder);
        fs.appendFileSync(resultsFile(cwd), `${JSON.stringify(result)}\n`);
        console.log(`${name}: ${result.solved ? "solved" : "failed"}, $${result.usd.toFixed(2)}, ${result.minutes.toFixed(0)} min`);
      } catch (error) {
        broken += 1;
        removeFolder(folder);
        console.error(`${name}: not counted. ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: parallel }, worker));
  return broken;
}

export function formatReport(results: Result[]): string {
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
  const rows = ARMS.map((arm) => {
    const own = results.filter((result) => result.arm === arm);
    const checked = own.filter((result) => result.checkPassed !== null);
    return [
      arm === "plain" ? "Plain Claude" : "agent-arche",
      `${own.filter((result) => result.solved).length}/${own.length}`,
      checked.length ? `${checked.filter((result) => result.checkPassed).length}/${checked.length}` : "-",
      `$${mean(own.map((result) => result.usd)).toFixed(2)}`,
      `${mean(own.map((result) => result.minutes)).toFixed(1)} min`,
    ];
  });
  const header = ["", "Solved", "Checks pass", "Average cost", "Average time"];
  const widths = header.map((title, column) => Math.max(title.length, ...rows.map((row) => row[column].length)));
  const table = [header, ...rows].map((row) => row.map((cell, column) => cell.padEnd(widths[column])).join("  ").trimEnd());
  const solved = (task: string, arm: Arm) => mean(results.filter((result) => result.task === task && result.arm === arm).map((result) => Number(result.solved)));
  const both = [...new Set(results.map((result) => result.task))].filter((task) => ARMS.every((arm) => results.some((result) => result.task === task && result.arm === arm)));
  const better = both.filter((task) => solved(task, "arche") > solved(task, "plain"));
  const worse = both.filter((task) => solved(task, "arche") < solved(task, "plain"));
  const decided = better.length + worse.length;
  return [
    ...table,
    "",
    `agent-arche did better on ${better.length} tasks, worse on ${worse.length}, the same on ${both.length - decided}.`,
    ...(decided < 6 ? ["Fewer than 6 tasks differ, so this can still be chance. Add tasks before you conclude anything."] : []),
    ...(worse.length ? [`Look at: ${worse.join(", ")}`] : []),
  ].join("\n");
}

const USAGE = `agent-arche bench: compares plain Claude with agent-arche on your own git history

  bench find                   List commits that can become tasks
  bench add <commit>           Check a commit and create its request file
  bench run [--tries=2] [--parallel=1]
                               Run every task with both versions. This uses your Claude plan or API credit
  bench report                 Show the results so far`;

function wholeNumber(args: string[], name: string, fallback: number): number {
  const value = args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  if (value === undefined) return fallback;
  if (!/^[1-9]\d?$/.test(value)) throw new Error(`--${name} must be a whole number from 1 to 99.`);
  return Number(value);
}

export async function benchCommand(args: string[], cwd = process.cwd()): Promise<number> {
  const [action, ref] = args.filter((arg) => !arg.startsWith("--"));
  if (!action) {
    console.log(USAGE);
    return 0;
  }
  const root = git(cwd, ["rev-parse", "--show-toplevel"]).trim();
  if (action === "find") {
    for (const c of findCandidates(root)) console.log(`${c.commit}  ${c.date}  ${c.files} files, ${c.lines} lines, ${c.tests.length} tests  ${c.subject}`);
    return 0;
  }
  if (action === "add" && ref) {
    console.log(`Ready: ${path.relative(root, await addTask(root, ref))}\nWrite the request in it, then run \`bench run\`.`);
    return 0;
  }
  if (action === "run") {
    const broken = await runBench(root, wholeNumber(args, "tries", 2), wholeNumber(args, "parallel", 1));
    console.log(`\n${formatReport(readResults(root))}`);
    return broken ? 1 : 0;
  }
  if (action === "report") {
    console.log(formatReport(readResults(root)));
    return 0;
  }
  console.log(USAGE);
  return 1;
}
