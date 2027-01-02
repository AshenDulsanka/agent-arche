import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const CLI = path.join(import.meta.dirname, "..", "bin", "cli.ts");
const TSX = import.meta.resolve("tsx");

function install(cwd: string, ...flags: string[]) {
  const result = spawnSync(process.execPath, ["--import", TSX, CLI, ...flags, "--platform=claude", "--yes", "--no-init"], { cwd, encoding: "utf8" });
  assert.strictEqual(result.status, 0, result.stderr);
  return result.stdout;
}

test("--home installs hooks without skills, keeps what is there, and an update keeps it", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "home-install-"));
  const json = (file: string) => JSON.parse(fs.readFileSync(path.join(cwd, file), "utf8"));
  fs.mkdirSync(path.join(cwd, ".agent-arche"));
  fs.writeFileSync(path.join(cwd, ".agent-arche", "config.json"), JSON.stringify({ reviewBefore: ["Lane ready"] }));
  install(cwd, "--home");
  assert.deepStrictEqual(json(".agent-arche/config.json"), { reviewBefore: ["Lane ready"], home: true });
  assert.ok(fs.existsSync(path.join(cwd, ".claude", "arche", "arche.cjs")));
  assert.ok(!fs.existsSync(path.join(cwd, ".claude", "skills")));
  assert.ok(json(".claude/settings.json").hooks.Stop);

  const meta = path.join(cwd, ".claude", fs.readdirSync(path.join(cwd, ".claude")).find((name) => name.includes("agent-arche")) ?? "");
  fs.writeFileSync(meta, JSON.stringify({ ...JSON.parse(fs.readFileSync(meta, "utf8")), version: "1.5.0" }));
  fs.writeFileSync(path.join(cwd, ".claude", "arche", "arche.cjs"), "old");
  install(cwd, "update");
  assert.notStrictEqual(fs.readFileSync(path.join(cwd, ".claude", "arche", "arche.cjs"), "utf8"), "old");
  assert.strictEqual(json(".agent-arche/config.json").home, true);
});

test("--home keeps the skills and the wider scope of an existing install unless told otherwise", () => {
  const meta = (cwd: string) => JSON.parse(fs.readFileSync(path.join(cwd, ".claude", "agent-arche.json"), "utf8"));
  const installed = () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "home-install-"));
    install(cwd, "--skills-memory", "--select-skills=git,tdd");
    return cwd;
  };
  const kept = installed();
  install(kept, "--home");
  assert.deepStrictEqual(meta(kept).selectedSkills.sort(), ["git", "tdd"]);
  assert.strictEqual(meta(kept).scope, "skills-memory");
  const named = installed();
  install(named, "--home", "--skills-hooks", "--select-skills=git");
  assert.deepStrictEqual(meta(named).selectedSkills, ["git"]);
  assert.strictEqual(meta(named).scope, "skills-hooks");
});
