// Renders the skill selector at several terminal sizes and checks the frame always fits, so the
// redraw can return to the first line ("top of the CLI disappears", fixed in 1.5.0).
import test from "node:test";
import assert from "node:assert";
import { stripVTControlCharacters } from "node:util";
import { SKILL_GROUPS } from "../bin/lib/constants.js";
import { skillMultiselect } from "../bin/lib/skill-selector.js";

const items = Object.entries(SKILL_GROUPS).flatMap(([group, skills]) => skills.map((skill) => ({ ...skill, group })));

for (const [rows, columns] of [[24, 80], [20, 80], [30, 100], [16, 60], [40, 50]] as const) {
  test(`frame fits a ${columns}x${rows} terminal`, async () => {
    const frames: string[] = [];
    const write = process.stdout.write.bind(process.stdout);
    Object.defineProperty(process.stdout, "rows", { value: rows, configurable: true });
    Object.defineProperty(process.stdout, "columns", { value: columns, configurable: true });
    process.stdout.write = ((chunk: string) => { frames.push(String(chunk)); return true; }) as typeof process.stdout.write;
    const done = skillMultiselect({ message: "Select skills", items, initialSelected: [], maxVisible: 14 });
    for (const name of ["down", "down", "space", "down"]) process.stdin.emit("keypress", "", { name });
    process.stdin.emit("keypress", "", { name: "escape" });
    await done;
    process.stdout.write = write;
    for (const frame of frames.slice(0, -1)) {
      const body = frame.replace(/^\x1b\[\d+A\x1b\[J/, "");
      const visual = body.split("\n").slice(0, -1).reduce(
        (sum, line) => sum + Math.max(1, Math.ceil(stripVTControlCharacters(line).length / columns)), 0);
      assert.ok(visual + 1 <= rows, `frame needs ${visual + 1} rows, terminal has ${rows}`);
      assert.match(stripVTControlCharacters(body.split("\n")[0] ?? ""), /Select skills/);
      for (const line of body.split("\n")) assert.ok(stripVTControlCharacters(line).length <= columns, `line wider than ${columns}: ${line}`);
    }
  });
}
