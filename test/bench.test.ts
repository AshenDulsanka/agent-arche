import test from "node:test";
import assert from "node:assert";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dropOutsideLinks, findCandidates, formatReport, removeManagedBlock, type Result, writeInside } from "../bin/lib/bench.js";

const CLI = path.join(import.meta.dirname, "..", "bin", "cli.ts");
const TSX = path.join(import.meta.dirname, "..", "node_modules", "tsx", "dist", "cli.mjs");

const FAKE_CLAUDE = `#!/usr/bin/env node
const fs = require('node:fs');
const request = fs.readFileSync(0, 'utf8');
const seen = { request, args: process.argv.slice(2), history: require('node:child_process').execSync('git log --oneline').toString().trim().split('\\n').length, hidden: fs.existsSync('test/sum.test.cjs'), bash: process.env.CLAUDE_CODE_GIT_BASH_PATH, secrets: Object.keys(process.env).filter((k) => k.startsWith('ORCA_')) };
fs.writeFileSync('seen.json', JSON.stringify(seen));
if (fs.existsSync('.claude/arche/arche.cjs')) fs.writeFileSync('src/sum.cjs', 'module.exports = (a, b) => a + b;');
const signedOut = fs.existsSync('signed-out');
console.log(JSON.stringify({ total_cost_usd: signedOut ? 0 : 0.5, is_error: signedOut, result: signedOut ? 'Please run /login' : 'Done' }));
`;

function project() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bench-"));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "bench-bin-"));
  fs.writeFileSync(path.join(bin, "claude"), FAKE_CLAUDE, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "claude.cmd"), '@node "%~dp0claude" %*\r\n');
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  const git = (...args: string[]) => {
    const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: root, encoding: "utf8" });
    assert.strictEqual(run.status, 0, run.stderr);
    return run.stdout.trim();
  };
  const commit = (message: string) => {
    git("add", "--all");
    git("commit", "--quiet", "-m", message);
    return git("rev-parse", "--short=10", "HEAD");
  };
  const bench = (...args: string[]) => {
    const run = spawnSync(process.execPath, [TSX, CLI, "bench", ...args], {
      cwd: root, encoding: "utf8", env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, ORCA_TASK: "parent", NODE_TEST_CONTEXT: undefined },
    });
    return { status: run.status, output: run.stdout + run.stderr };
  };
  git("init", "--quiet", "--initial-branch=main");
  return { root, write, commit, bench };
}

function withFeature() {
  const repo = project();
  repo.write("src/sum.cjs", "module.exports = () => 0;");
  repo.write(".claude/skills/own/SKILL.md", "own");
  repo.write(".agent-arche/config.json", JSON.stringify({ checks: { fast: "node --check src/sum.cjs" } }));
  repo.write("memory/manifest.md", "Numbers are whole.");
  repo.commit("start");
  repo.write("src/sum.cjs", "module.exports = (a, b) => a + b;");
  repo.write("test/fixtures/two.json", "2");
  repo.write("test/sum.test.cjs", "require('node:test')('sum', () => require('node:assert').strictEqual(require('../src/sum.cjs')(1, 1), require('./fixtures/two.json')));");
  const feature = repo.commit("feat: add numbers");
  repo.write(".agent-arche/bench/config.json", JSON.stringify({ test: ["node", "--test", "{file}"], check: "node --check src/sum.cjs" }));
  return { ...repo, feature, request: path.join(repo.root, ".agent-arche", "bench", `${feature}.md`) };
}

test("find lists commits with both enough source and tests", () => {
  const repo = project();
  const long = "x\n".repeat(60);
  repo.write("README.md", "start");
  repo.commit("start");
  repo.write("a.ts", long);
  repo.write("b.ts", long);
  repo.commit("feat: no tests");
  repo.write("c.ts", long);
  repo.write("d.ts", long);
  repo.write("c.test.ts", "x");
  repo.commit("feat: with\ttests");
  const found = findCandidates(repo.root);
  assert.deepStrictEqual(found.map(({ subject, files, lines, tests }) => ({ subject, files, lines, tests })), [
    { subject: "feat: with\ttests", files: 2, lines: 120, tests: ["c.test.ts"] },
  ]);
});

test("add refuses a commit whose tests already passed before it", () => {
  const repo = withFeature();
  repo.write("test/sum.test.cjs", `${fs.readFileSync(path.join(repo.root, "test/sum.test.cjs"), "utf8")}\n`);
  repo.commit("test: format");
  const added = repo.bench("add", "HEAD");
  assert.strictEqual(added.status, 1);
  assert.match(added.output, /already pass/);
});

test("run compares both versions on hidden tests and never leaks the answer", () => {
  const repo = withFeature();
  const added = repo.bench("add", repo.feature);
  assert.strictEqual(added.status, 0, added.output);
  const unwritten = repo.bench("run");
  assert.strictEqual(unwritten.status, 1);
  assert.match(unwritten.output, /Write the request first/);
  fs.writeFileSync(repo.request, "Add two numbers.");

  const run = repo.bench("run", "--tries=1", "--parallel=2");
  assert.strictEqual(run.status, 0, run.output);
  assert.match(run.output, /Plain Claude\s+0\/1\s+1\/1\s+\$0\.50/);
  assert.match(run.output, /agent-arche\s+1\/1\s+1\/1\s+\$0\.50/);
  assert.match(run.output, /better on 1 tasks/);

  const results = fs.readFileSync(path.join(repo.root, ".agent-arche/bench/results.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Result);
  for (const { folder, arm } of results) {
    const seen = JSON.parse(fs.readFileSync(path.join(folder, "seen.json"), "utf8"));
    assert.strictEqual(seen.request, "Add two numbers.");
    assert.strictEqual(seen.history, 1, "only the start commit");
    assert.strictEqual(seen.hidden, false);
    assert.deepStrictEqual(seen.secrets, []);
    assert.strictEqual(seen.args[seen.args.indexOf("--disallowedTools") + 1], "PowerShell", "only the allowed shell programs run");
    if (process.platform === "win32") assert.ok(fs.existsSync(seen.bash), "Claude gets a shell");
    const settings = JSON.parse(fs.readFileSync(seen.args[seen.args.indexOf("--settings") + 1], "utf8"));
    assert.ok(settings.claudeMdExcludes.includes(`${path.dirname(path.dirname(folder)).replace(/\\/g, "/")}/.claude/**`), "instructions above the copy are left out");
    assert.strictEqual(fs.realpathSync.native(folder), folder, "no short Windows names, which Claude refuses to edit");
    assert.ok(!fs.existsSync(path.join(folder, ".claude/skills/own")), `${arm} starts without the repo's own harness`);
    for (const file of ["memory/manifest.md", ".agent-arche/config.json"]) {
      assert.strictEqual(fs.existsSync(path.join(folder, file)), arm === "arche", `${arm}: ${file}`);
    }
    if (arm === "arche") assert.strictEqual(fs.readFileSync(path.join(folder, "memory/manifest.md"), "utf8"), "Numbers are whole.");
  }

  assert.doesNotMatch(repo.bench("run", "--tries=1").output, /: solved/, "finished sessions are not repeated");
});

test("run leaves out a session that could not start, and a later run tries it again", () => {
  const repo = withFeature();
  repo.bench("add", repo.feature);
  fs.writeFileSync(repo.request, "Add two numbers.");
  for (const [setup, reason] of [["exit 3", /not counted.*failed in/], ["echo > signed-out", /not counted.*run \/login/]] as const) {
    repo.write(".agent-arche/bench/config.json", JSON.stringify({ test: ["node", "--test", "{file}"], check: "", setup }));
    const broken = repo.bench("run", "--tries=1");
    assert.strictEqual(broken.status, 1);
    assert.match(broken.output, reason);
  }
  repo.write(".agent-arche/bench/config.json", JSON.stringify({ test: ["node", "--test", "{file}"], check: "" }));
  assert.match(repo.bench("run", "--tries=1").output, /agent-arche\s+1\/1\s+-/);
});

test("report warns while too few tasks differ", () => {
  const result = (task: string, arm: "plain" | "arche", solved: boolean): Result => ({
    task, arm, attempt: 1, version: "1", solved, failedTests: [], checkPassed: null, usd: 1, minutes: 2, sessionError: null, folder: "",
  });
  const six = Array.from({ length: 6 }, (_, i) => [result(`t${i}`, "plain", false), result(`t${i}`, "arche", true)]).flat();
  assert.match(formatReport(six.slice(0, 4)), /still be chance/);
  assert.doesNotMatch(formatReport(six), /still be chance/);
  assert.match(formatReport([result("bad", "plain", true), result("bad", "arche", false)]), /Look at: bad/);
});

test("a test path with spaces and shell characters is passed on as one argument", () => {
  const repo = withFeature();
  const odd = "test/(admin) [id]/a $(touch leaked) & %PATH% b.test.cjs";
  repo.write(odd, "require('node:test')('odd', () => require('node:assert').strictEqual(require('../../src/minus.cjs')(3, 1), 2));");
  repo.write("src/minus.cjs", "module.exports = (a, b) => a - b;");
  repo.commit("feat: subtract");
  repo.write(".agent-arche/bench/config.json", JSON.stringify({ test: ["node", "{file}"] }));
  const added = repo.bench("add", "HEAD");
  assert.strictEqual(added.status, 0, added.output);
});

test("runs in clones with the same name keep separate working copies", () => {
  const repo = withFeature();
  repo.bench("add", repo.feature);
  fs.writeFileSync(repo.request, "Add two numbers.");
  const folders = () => fs.readFileSync(path.join(repo.root, ".agent-arche/bench/results.jsonl"), "utf8").trim().split("\n").map((l) => (JSON.parse(l) as Result).folder);
  repo.bench("run", "--tries=1");
  const first = folders();
  fs.rmSync(path.join(repo.root, ".agent-arche/bench/results.jsonl"));
  repo.bench("run", "--tries=1");
  for (const folder of first) {
    assert.ok(fs.existsSync(path.join(folder, "seen.json")), "an earlier run is left alone");
    assert.ok(!folders().includes(folder));
  }
});

test("files are never written through a link that leaves the working copy", () => {
  const [inside, outside] = ["in-", "out-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
  fs.writeFileSync(path.join(outside, "keep.txt"), "mine");
  fs.symlinkSync(outside, path.join(inside, "test"), "junction");
  assert.throws(() => writeInside(inside, "test/keep.txt", "changed"), /link/);
  fs.symlinkSync(path.join(outside, "keep.txt"), path.join(inside, "AGENTS.md"));
  writeInside(inside, "AGENTS.md", "changed");
  assert.strictEqual(fs.readFileSync(path.join(outside, "keep.txt"), "utf8"), "mine");
  assert.strictEqual(fs.readFileSync(path.join(inside, "AGENTS.md"), "utf8"), "changed");

  fs.linkSync(path.join(outside, "keep.txt"), path.join(inside, "hard.txt"));
  writeInside(inside, "hard.txt", "changed");
  const replacedRoot = `${inside}-root`;
  fs.symlinkSync(outside, replacedRoot, "junction");
  assert.throws(() => writeInside(replacedRoot, "keep.txt", "changed"), /link/);
  fs.mkdirSync(path.join(outside, "copy"));
  assert.throws(() => writeInside(path.join(replacedRoot, "copy"), "new.txt", "changed"), /link/);
  assert.ok(!fs.existsSync(path.join(outside, "copy", "new.txt")));
  assert.strictEqual(fs.readFileSync(path.join(outside, "keep.txt"), "utf8"), "mine");
});

test("the installer's own folders are dropped when they link out of the copy", () => {
  const [folder, outside] = ["copy-", "out-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
  fs.writeFileSync(path.join(outside, "keep"), "mine");
  fs.symlinkSync(outside, path.join(folder, ".agent-arche"), "junction");
  fs.symlinkSync(path.join(outside, "missing"), path.join(folder, "memory"), "junction");
  dropOutsideLinks(folder);
  assert.deepStrictEqual(fs.readdirSync(folder), []);
  assert.deepStrictEqual(fs.readdirSync(outside), ["keep"]);

  fs.mkdirSync(path.join(folder, ".agent-arche"));
  fs.writeFileSync(path.join(folder, ".agent-arche", "config.json"), "{}");
  fs.symlinkSync(path.join(outside, "keep"), path.join(folder, ".agent-arche", ".gitignore"));
  dropOutsideLinks(folder);
  assert.deepStrictEqual(fs.readdirSync(path.join(folder, ".agent-arche")), ["config.json"]);

  fs.mkdirSync(path.join(folder, "memory", "cards"), { recursive: true });
  fs.writeFileSync(path.join(folder, "memory", "cards", "a.md"), "card");
  fs.symlinkSync(path.join(outside, "keep"), path.join(folder, "memory", "manifest.md"));
  fs.symlinkSync(path.join(outside, "keep"), path.join(folder, "memory", "cards", "b.md"));
  fs.symlinkSync("a.md", path.join(folder, "memory", "cards", "c.md"));
  fs.mkdirSync(path.join(folder, "notes"));
  fs.symlinkSync(path.join(outside, "keep"), path.join(folder, "notes", "manifest.md"));
  fs.symlinkSync(path.join(folder, "notes"), path.join(folder, "memory", "more"), "junction");
  dropOutsideLinks(folder);
  assert.deepStrictEqual(fs.readdirSync(path.join(folder, "memory")), ["cards"]);
  assert.deepStrictEqual(fs.readdirSync(path.join(folder, "memory", "cards")).sort(), ["a.md", "c.md"]);
});

test("instruction files that link out of the copy are dropped, links inside it are kept", () => {
  const [folder, outside] = ["copy-", "out-"].map((name) => fs.mkdtempSync(path.join(os.tmpdir(), name)));
  const block = "<!-- agent-arche:start -->\nmanaged\n<!-- agent-arche:end -->";
  fs.writeFileSync(path.join(outside, "private.md"), `private\n${block}`);
  fs.symlinkSync(path.join(outside, "private.md"), path.join(folder, "AGENTS.md"));
  removeManagedBlock(folder);
  assert.ok(!fs.existsSync(path.join(folder, "AGENTS.md")));
  assert.match(fs.readFileSync(path.join(outside, "private.md"), "utf8"), /managed/);

  fs.writeFileSync(path.join(folder, "AGENTS.md"), `own rules\n${block}`);
  fs.symlinkSync("AGENTS.md", path.join(folder, "CLAUDE.md"));
  removeManagedBlock(folder);
  assert.strictEqual(fs.readFileSync(path.join(folder, "CLAUDE.md"), "utf8").trim(), "own rules");
  assert.ok(fs.lstatSync(path.join(folder, "CLAUDE.md")).isSymbolicLink());

  fs.mkdirSync(path.join(folder, "docs"));
  fs.writeFileSync(path.join(folder, "docs", "agents.md"), `shared rules\n${block}`);
  fs.rmSync(path.join(folder, "CLAUDE.md"));
  fs.symlinkSync(path.join("docs", "agents.md"), path.join(folder, "CLAUDE.md"));
  removeManagedBlock(folder);
  assert.strictEqual(fs.readFileSync(path.join(folder, "CLAUDE.md"), "utf8").trim(), "shared rules");
  assert.ok(fs.lstatSync(path.join(folder, "CLAUDE.md")).isSymbolicLink());
});
