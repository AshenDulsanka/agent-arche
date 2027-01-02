import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mergeJsonFile } from "../bin/lib/utils.js";

type Hook = { type: string; command: string; args?: string[] };
type Settings = { hooks: Record<string, { matcher?: string; hooks: Hook[] }[]> };

const SHIPPED = path.join(import.meta.dirname, "..", "claude", "settings.json");
const EVENTS = ["SessionStart", "UserPromptSubmit", "PreToolUse", "PostToolUse", "Stop", "PreCompact"];
const SHELL_FORM = (hook: string): Hook => ({
  type: "command", command: `node "$CLAUDE_PROJECT_DIR/.claude/arche/arche.cjs" hook ${hook}`,
});

function install(existing?: object): { settings: Settings; again: () => Settings } {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "settings-")), "settings.json");
  if (existing) fs.writeFileSync(file, JSON.stringify(existing));
  const merge = () => {
    assert.ok(mergeJsonFile(SHIPPED, file));
    return JSON.parse(fs.readFileSync(file, "utf8")) as Settings;
  };
  return { settings: merge(), again: merge };
}

const hooksOf = (settings: Settings, event: string) => (settings.hooks[event] ?? []).flatMap((group) => group.hooks);

test("Claude hooks start without a shell, so PowerShell-only Windows can run them", () => {
  const { settings } = install();
  assert.deepStrictEqual(Object.keys(settings.hooks), EVENTS);
  for (const event of EVENTS) {
    for (const hook of hooksOf(settings, event)) {
      assert.strictEqual(hook.command, "node");
      assert.strictEqual(hook.args?.[0], "${CLAUDE_PROJECT_DIR}/.claude/arche/arche.cjs");
    }
  }
});

test("an update replaces shell-form hooks and running it again changes nothing", () => {
  const { settings, again } = install({
    hooks: {
      PreToolUse: [{ matcher: "Bash|PowerShell", hooks: [SHELL_FORM("pre-tool")] }],
      Stop: [{ hooks: [SHELL_FORM("stop")] }],
    },
  });
  for (const event of EVENTS) assert.strictEqual(hooksOf(settings, event).length, 1, event);
  assert.deepStrictEqual(again(), settings);
});

test("an update keeps the user's own hooks, also when they start node directly", () => {
  const own = [
    { matcher: "Bash", hooks: [{ type: "command", command: "node", args: ["scripts/a.cjs"] }] },
    { matcher: "Bash", hooks: [{ type: "command", command: "node", args: ["scripts/b.cjs"] }] },
  ];
  const { settings, again } = install({ hooks: { PreToolUse: own } });
  assert.deepStrictEqual(settings.hooks.PreToolUse?.slice(0, 2), own);
  assert.strictEqual(settings.hooks.PreToolUse?.length, 3);
  assert.deepStrictEqual(again(), settings);
});

test("an update keeps a user's hook that shares a group with an old agent-arche hook", () => {
  const safety = { type: "command", command: "node scripts/my-safety.cjs" };
  const { settings, again } = install({
    hooks: { PreToolUse: [{ matcher: "Bash", hooks: [SHELL_FORM("pre-tool"), safety] }] },
  });
  assert.deepStrictEqual(settings.hooks.PreToolUse?.[0], { matcher: "Bash", hooks: [safety] });
  assert.strictEqual(hooksOf(settings, "PreToolUse").length, 2);
  assert.deepStrictEqual(again(), settings);
});
