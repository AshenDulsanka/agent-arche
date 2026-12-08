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

test('skill files have no trailing whitespace', () => {
  const root = path.join(__dirname, '..', 'skills');
  const bad = [];
  for (const file of files(root)) {
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (/[ \t]+\r?$/.test(line)) bad.push(`${path.relative(root, file)}:${i + 1}`);
    });
  }
  assert.deepStrictEqual(bad, []);
});
