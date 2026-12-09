'use strict';
// Skill files are copied into every repo, where `git diff --check` and format checks run on them.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? files(full) : [full];
  });
}

test('skill files have no trailing whitespace or blank lines at the end', () => {
  const root = path.join(__dirname, '..', 'skills');
  const bad = [];
  for (const file of files(root)) {
    const text = fs.readFileSync(file, 'utf8');
    text.split('\n').forEach((line, i) => {
      if (/[ \t]+\r?$/.test(line)) bad.push(`${path.relative(root, file)}:${i + 1}`);
    });
    if (/\n[ \t]*\r?\n$/.test(text)) bad.push(`${path.relative(root, file)}: blank line at end of file`);
  }
  assert.deepStrictEqual(bad, []);
});

test('shifts.cjs: default session file is per checkout path and site; explicit files must exist', () => {
  const { stateFile, sessionFor } = require('../skills/design-review/scripts/shifts.cjs');
  const os = require('node:os');
  const cwd = process.cwd();
  const a = fs.mkdtempSync(path.join(os.tmpdir(), 'a-')), b = fs.mkdtempSync(path.join(os.tmpdir(), 'b-'));
  fs.mkdirSync(path.join(a, 'app')); fs.mkdirSync(path.join(b, 'app'));
  try {
    const site = { baseURL: 'http://localhost:3000' };
    process.chdir(path.join(a, 'app'));
    const inA = stateFile(site);
    const otherSite = stateFile({ baseURL: 'http://localhost:4000' });
    process.chdir(path.join(b, 'app'));
    const inB = stateFile(site);
    assert.notStrictEqual(inA, inB, 'same-named checkouts get different files');
    assert.notStrictEqual(inA, otherSite, 'different sites get different files');
    assert.ok(!inA.startsWith(a), 'default file is outside the checkout');
    assert.strictEqual(sessionFor(site), undefined, 'missing default session: anonymous run');
    assert.throws(() => sessionFor({ ...site, storageState: 'missing.json' }), /does not exist/);
  } finally {
    process.chdir(cwd);
  }
});

test('shifts.cjs: default session lives in a private folder in the home dir, not the temp dir', () => {
  const { stateFile, privateDir } = require('../skills/design-review/scripts/shifts.cjs');
  const os = require('node:os');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = home; process.env.USERPROFILE = home;
  try {
    const file = stateFile({ baseURL: 'http://localhost:3000' });
    assert.ok(file.startsWith(path.join(home, '.cache', 'agent-arche', 'shifts')), file);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o755 });
    privateDir(path.dirname(file));
    if (process.platform !== 'win32') assert.strictEqual(fs.statSync(path.dirname(file)).mode & 0o777, 0o700);
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
