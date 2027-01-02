'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SOURCE = path.join(__dirname, '..', 'runtime', 'arche.cjs');
const { commandEffects } = require(SOURCE);
const code = (n, from = 0) => Array.from({ length: n }, (_, i) => `const v${from + i} = ${i};\n`).join('');

function gitRepo(name) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `arche-${name}-`)));
  const sh = (...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  const commit = () => { sh('add', '-A'); sh('commit', '-qm', 'work'); };
  sh('init', '-q', '-b', 'main');
  sh('config', 'user.email', 't@example.com');
  sh('config', 'user.name', 't');
  write('src/a.js', 'const a = 1;\n');
  return { dir, sh, write, commit };
}

function setup({ platform = 'claude', home = true, ...settings } = {}) {
  const repo = gitRepo('home');
  const project = gitRepo('project');
  project.commit();
  repo.write('.agent-arche/config.json', JSON.stringify({ home, runCommandsIn: [path.dirname(repo.dir)], ...settings }));
  repo.write('.agent-arche/.gitignore', fs.readFileSync(path.join(__dirname, '..', 'project', 'gitignore'), 'utf8'));
  const runtime = path.join(repo.dir, `.${platform}`, 'arche', 'arche.cjs');
  fs.mkdirSync(path.dirname(runtime), { recursive: true });
  fs.copyFileSync(SOURCE, runtime);
  repo.commit();
  const user = fs.mkdtempSync(path.join(os.tmpdir(), 'arche-user-'));
  const run = (args, input, cwd = repo.dir, env = {}) => {
    const res = spawnSync(process.execPath, [runtime, ...args], {
      cwd, encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input ?? {}),
      env: { ...process.env, CLAUDE_PROJECT_DIR: platform === 'claude' ? repo.dir : '', HOME: user, USERPROFILE: user, ...env },
    });
    return { code: res.status, out: res.stdout, err: res.stderr, json: () => JSON.parse(res.stdout || '{}') };
  };
  const hook = (name, input = {}) => run(['hook', name], { session_id: 's', cwd: repo.dir, ...input }).json();
  const shell = (command, input = {}) => hook('pre-tool', { tool_name: 'Bash', tool_input: { command }, ...input });
  const edit = (file, input = {}) => hook('pre-tool', { tool_name: 'Edit', tool_input: { file_path: file }, ...input });
  hook('session-start');
  return { repo, project, run, hook, shell, edit };
}

const slashes = (dir) => dir.replace(/\\/g, '/');

test('home repo: a project edited from it gets the second look and the test guard', () => {
  const { project, run, hook, edit } = setup();
  project.write('test/a.test.js', 'assert.equal(a, 1);\n');
  project.commit();
  edit(path.join(project.dir, 'src', 'new.js'));
  project.write('src/new.js', code(300));
  project.write('test/a.test.js', 'assert.equal(a, 2);\n');
  project.commit();
  const { decision, reason } = hook('stop');
  assert.strictEqual(decision, 'block');
  assert.ok(reason.includes(project.dir), 'it names the project');
  assert.match(reason, /assert\.equal\(a, 1\)/);
  const [, runtime, root, trees] = reason.match(/Run `node "([^"]+)" --project "([^"]+)" look ([0-9a-f]{40} [0-9a-f]{40})`/);
  assert.ok(fs.existsSync(runtime));
  assert.strictEqual(root, slashes(project.dir));
  const task = run(['--project', root, 'look', ...trees.split(' ')], 'Add the export', os.tmpdir());
  assert.strictEqual(task.code, 0, task.err);
  assert.ok(task.out.includes(`the repository ${project.dir}`), 'the reviewer knows where to work');
  const fixes = run(['--project', root, 'look', ...trees.split(' '), '--fixes'], 'Fixed it', os.tmpdir());
  assert.strictEqual(fixes.code, 0, fixes.err);
  assert.deepStrictEqual(hook('stop'), {}, 'asked once per request');
  hook('prompt', { prompt: 'now add the import' });
  project.write('src/more.js', code(80, 900));
  assert.strictEqual(hook('stop').decision, 'block', 'the next request gets its own');
  assert.deepStrictEqual(project.sh('status', '--porcelain', '-uall').stdout.trim(), '?? src/more.js', 'nothing of ours lands in the project');
});

test('home repo: shell commands are followed in every way a folder can be named', () => {
  const named = {
    'cd "DIR" && node build.js': {},
    'git -C "DIR" checkout -q main': {},
    'D="DIR"; node "$D/build.js"': {},
    'docker run --rm -v "DIR:/w" node:22 npm test': {},
    'node build.js': { cwd: true },
  };
  for (const [command, { cwd }] of Object.entries(named)) {
    const { project, hook, shell } = setup();
    shell(command.replace('DIR', slashes(project.dir)), cwd ? { cwd: project.dir } : {});
    project.write('src/new.js', code(60));
    assert.strictEqual(hook('stop').decision, 'block', command);
  }
});

test('home repo: a project that was only read is left alone', () => {
  const { project, hook, shell } = setup();
  const dir = slashes(project.dir);
  for (const command of [`cat "${dir}/src/a.js" | head -5`, `cd "${dir}" && git status --short 2>&1`, `git -C "${dir}" log -3 2>/dev/null`, `grep -rn "a > b" "${dir}"`]) shell(command);
  project.write('src/new.js', code(60));
  assert.deepStrictEqual(hook('stop'), {});
});

test('home repo: writes that look like reads are still followed', () => {
  for (const command of ['cat > "DIR/src/new.js"', 'echo $(node "DIR/build.js")', 'git -C "DIR" branch -f x', 'sed -i s/a/b/ "DIR/src/a.js"']) {
    const { project, hook, shell } = setup();
    shell(command.replace('DIR', slashes(project.dir)));
    project.write('src/new.js', code(60));
    assert.strictEqual(hook('stop').decision, 'block', command);
  }
});

test('home repo: two chats do not review each other\'s projects', () => {
  const { project, hook, edit } = setup();
  hook('session-start', { session_id: 'other' });
  edit(path.join(project.dir, 'src', 'new.js'));
  project.write('src/new.js', code(60));
  assert.deepStrictEqual(hook('stop', { session_id: 'other' }), {});
  assert.strictEqual(hook('stop').decision, 'block');
});

test('home repo: a linked worktree counts as its own project, a removed one is forgotten', () => {
  const { project, hook, edit } = setup();
  const tree = `${project.dir}-tree`;
  project.sh('worktree', 'add', '-q', '-b', 'feat/x', tree);
  edit(path.join(tree, 'src', 'new.js'));
  fs.writeFileSync(path.join(tree, 'src', 'new.js'), code(60));
  assert.ok(hook('stop').reason.includes(tree));
  hook('prompt', { prompt: 'and now the rest' });
  fs.rmSync(tree, { recursive: true });
  assert.deepStrictEqual(hook('stop'), {});
});

test('home repo: checks and the push gate run only in projects set up for agent-arche', () => {
  const makefile = 'lint:\n\tfalse\nci:\n\tfalse\n';
  const plain = setup();
  plain.project.write('Makefile', makefile);
  plain.project.commit();
  plain.edit(path.join(plain.project.dir, 'src', 'a.js'));
  plain.project.write('src/a.js', 'const a = 2;\n');
  assert.deepStrictEqual(plain.hook('stop'), {});
  assert.deepStrictEqual(plain.shell(`git -C "${slashes(plain.project.dir)}" push origin main`), {});

  const own = setup();
  own.project.write('.agent-arche/config.json', JSON.stringify({ checks: { fast: 'node -e "process.exit(1)"', full: 'node -e ""' } }));
  own.project.commit();
  const push = `cd "${slashes(own.project.dir)}" && git push origin main`;
  assert.match(own.shell(push).hookSpecificOutput.permissionDecisionReason, /has not passed on this commit/);
  const checked = own.run(['--project', own.project.dir, 'check', '--full'], '');
  assert.strictEqual(checked.code, 0, checked.out);
  assert.deepStrictEqual(own.shell(push), {});
  own.edit(path.join(own.project.dir, 'src', 'a.js'));
  own.project.write('src/a.js', 'const a = 2;\n');
  assert.match(own.hook('stop').reason, /failed/);
});

test('reviewBefore: work is reviewed before the command that hands it over', () => {
  const { project, run, hook, edit, shell } = setup({ reviewBefore: ['Lane ready'] });
  const handover = 'orca send --subject "Lane ready x"';
  assert.deepStrictEqual(shell(handover), {}, 'nothing to review');
  edit(path.join(project.dir, 'src', 'new.js'));
  project.write('src/new.js', code(60));
  assert.deepStrictEqual(shell('orca send --subject "Lane started x"'), {});
  const stopped = () => shell(handover).hookSpecificOutput;
  assert.strictEqual(stopped().permissionDecision, 'deny');
  assert.match(stopped().permissionDecisionReason, /Second look/, 'asking is not reviewing');
  const look = stopped().permissionDecisionReason.match(/look ([0-9a-f]{40}) ([0-9a-f]{40})/).slice(1);
  const review = (flags, text) => run(['--project', project.dir, 'look', ...look, ...flags], text);
  assert.match(review([], 'Add the export').out, /--done/);
  assert.ok(stopped(), 'reading the task is not reviewing');
  hook('prompt', { prompt: 'and hand it over please' });
  assert.ok(stopped(), 'a new message does not count as a review');
  assert.strictEqual(review(['--done'], 'I could not read it').code, 1);
  assert.ok(stopped());
  assert.strictEqual(review(['--done'], 'No problems.\nREVIEW DONE\n').code, 0);
  assert.deepStrictEqual(shell(handover), {}, 'goes through afterwards');
  assert.deepStrictEqual(hook('stop'), {});
});

test('home repo: memory of a project arrives when the work reaches it, and with later prompts', () => {
  const { project, hook, edit } = setup();
  project.write('memory/manifest.md', '# Shop\nSells tea.\n');
  project.write('memory/cards/DEC-001.md', '---\ntype: Decision\ndescription: "Sessions use opaque server-side tokens"\nstatus: stable\n---\nText\n');
  project.commit();
  const file = path.join(project.dir, 'src', 'a.js');
  assert.match(edit(file).hookSpecificOutput.additionalContext, /Sells tea/);
  assert.deepStrictEqual(edit(file), {}, 'once');
  const { additionalContext } = hook('prompt', { prompt: 'Change how session tokens expire' }).hookSpecificOutput;
  assert.match(additionalContext, /--project .* mem show/);
  assert.match(additionalContext, /DEC-001/);
});

test('home repo: works for Codex, whose patches name their files', () => {
  const { project, hook } = setup({ platform: 'codex' });
  const input = `*** Begin Patch\n*** Add File: ${path.join(project.dir, 'src', 'new.js')}\n+x\n*** End Patch`;
  hook('pre-tool', { tool_name: 'apply_patch', tool_input: { input } });
  project.write('src/new.js', code(60));
  assert.strictEqual(hook('stop', { cwd: project.dir }).decision, 'block');
});

test('without home, other projects are never followed', () => {
  const { project, hook, edit } = setup({ home: false });
  edit(path.join(project.dir, 'src', 'new.js'));
  project.write('src/new.js', code(60));
  assert.deepStrictEqual(hook('stop'), {});
});

test('home repo: every push in a command has to pass the gate of its own project', () => {
  const { project, shell } = setup();
  const other = gitRepo('other');
  other.commit();
  project.write('.agent-arche/config.json', JSON.stringify({ checks: { full: 'node -e ""' } }));
  project.commit();
  const pushes = [project, other].map(({ dir }) => `git -C "${slashes(dir)}" push origin main`);
  for (const command of [`git --no-pager -C "${slashes(project.dir)}" push`, pushes.join(' && '), pushes.reverse().join('; ')]) {
    assert.match(shell(command).hookSpecificOutput.permissionDecisionReason, /has not passed on this commit/, command);
  }
});

test('home repo: the folder a tool runs in and every file a patch names are followed', () => {
  const inputs = (dir) => [
    { tool_name: 'exec_command', tool_input: { cmd: 'node build.js', workdir: dir } },
    { tool_name: 'apply_patch', tool_input: { input: `*** Begin Patch\n*** Delete File: ${path.join(dir, 'src', 'a.js')}\n*** End Patch` } },
    { tool_name: 'apply_patch', tool_input: { input: `*** Begin Patch\n*** Update File: notes.md\n*** Move to: ${path.join(dir, 'notes.md')}\n*** End Patch` } },
  ];
  for (const index of [0, 1, 2]) {
    const { project, hook } = setup({ platform: 'codex' });
    hook('pre-tool', inputs(project.dir)[index]);
    project.write('src/new.js', code(60));
    assert.strictEqual(hook('stop').decision, 'block', `input ${index}`);
  }
});

test('home repo: chats in the same project keep their own state, and a later start does not move an earlier one', () => {
  const { repo, project, hook, edit } = setup();
  const file = path.join(project.dir, 'src', 'new.js');
  const states = () => fs.readdirSync(path.join(repo.dir, '.agent-arche', 'projects'), { recursive: true }).filter((name) => name.endsWith('.json')).sort();
  edit(file);
  const first = states();
  edit(file, { session_id: 'other' });
  assert.strictEqual(states().length, first.length + 1);
  project.write('src/new.js', code(60));
  edit(file);
  assert.strictEqual(hook('stop').decision, 'block');
  assert.strictEqual(hook('stop', { session_id: 'other' }).decision, 'block');
  assert.deepStrictEqual(hook('stop'), {});
});

test('home repo: a project git cannot read is named, and the command still runs', () => {
  const { project, shell } = setup();
  fs.writeFileSync(path.join(project.dir, '.git', 'HEAD'), 'broken');
  const command = `cd "${slashes(project.dir)}" && node build.js`;
  const answer = shell(command);
  assert.ok(answer.systemMessage.includes(project.dir));
  assert.match(answer.hookSpecificOutput.additionalContext, /no second look/);
  assert.strictEqual(answer.hookSpecificOutput.permissionDecision, undefined);
  assert.deepStrictEqual(shell(command), {}, 'once');
});

test('home repo: a push with several -C options is gated in the repository git really uses', () => {
  const { repo, project, shell, run } = setup();
  const inner = path.join(project.dir, 'inner');
  fs.mkdirSync(inner);
  const git = (...args) => spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], { cwd: inner });
  const settings = JSON.stringify({ checks: { full: 'node -e ""' } });
  project.write('.gitignore', 'inner/\n');
  for (const file of ['.agent-arche/config.json', 'inner/.agent-arche/config.json']) project.write(file, settings);
  for (const dir of ['.agent-arche', 'inner/.agent-arche']) project.write(`${dir}/.gitignore`, 'local.json\n');
  project.commit();
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', 'x');
  const push = (...dirs) => shell(`git ${dirs.map((dir) => `-C "${slashes(dir)}"`).join(' ')} push origin main`).hookSpecificOutput?.permissionDecision;
  assert.strictEqual(run(['--project', project.dir, 'check', '--full'], '').code, 0);
  assert.strictEqual(push(project.dir), undefined);
  assert.strictEqual(push(project.dir, 'inner'), 'deny');
  assert.strictEqual(push(repo.dir, inner), 'deny');
  assert.strictEqual(push(inner, '..'), undefined);
});

test('home repo: a starting point without a source snapshot is reported', () => {
  const { repo, project, run } = setup();
  const nowhere = path.join(repo.dir, '.agent-arche', 'config.json');
  const input = { session_id: 's', cwd: repo.dir, tool_name: 'Edit', tool_input: { file_path: path.join(project.dir, 'src', 'a.js') } };
  const answer = run(['hook', 'pre-tool'], input, repo.dir, { TEMP: nowhere, TMP: nowhere, TMPDIR: nowhere }).json();
  assert.ok(answer.systemMessage?.includes(project.dir));
});

test('commandEffects: which folders a command writes to and pushes from', () => {
  const at = (name) => path.resolve('/work', name);
  const [home, a, b] = ['home', 'a', 'b'].map(at);
  const say = (command) => command.replace(/\b([AB])\b(?=["'/\s);]|$)/g, (_, name) => slashes(name === 'A' ? a : b));
  const under = (places, root) => places.some((place) => place === root || place.startsWith(root + path.sep));
  const cases = [
    ['cp A/x.js B/x.js', 'b'], ['cp -r A/src -t B', 'b'], ['rsync -a A/ B/', 'b'], ['Copy-Item -Path A/x -Destination B/x', 'b'],
    ['mv A/x.js B/x.js', 'ab'], ['rsync -a --remove-source-files A/ B/', 'ab'],
    ['cat A/x.js > B/x.js', 'b'], ['git -C A diff > B/x.patch', 'b'], ['git -C A log | tee B/x', 'b'], ['git clone A B', 'b'],
    ['cat A/x.js 2>/dev/null | grep "a > b"', ''], ['sed -n 5p A/x.js', ''], ['sed -i s/x/y/ A/x.js', 'a'], ['find A -name x', ''], ['find A -delete', 'a'],
    ['cd A && make lint 2>&1 | tail -3', 'a'], ['(cd A && make); node x', 'a', true], ['pushd A; popd; node x', '', true],
    ['D="B"; cat A/x > "$D/x"', 'b'], ['for d in A B; do touch $d/x; done', 'ab'], ['git -C A fetch', ''], ['git -C A worktree add B', ''],
    ['cat > B/notes.md <<EOF\nrun node A/x.js\nEOF', 'b'], ['python - <<EOF\nopen("A/x", "w")\nEOF', 'a'],
    ['cat A/x $(node B/x)', 'ab'], ['git -C A checkout main', 'a'],
    ['git -C A diff --output B/x.patch', 'b'], ['git -C A diff --output=B/x.patch', 'b'], ['git -C A archive -o B/x.tar HEAD', 'ab'], ['git -C A format-patch -o"B/out" main', 'ab'],
    ['uniq A/x B/x', 'ab'], ['uniq A/x', ''],
  ];
  for (const [command, expected, ownToo] of cases) {
    const { writes } = commandEffects(say(command), home);
    assert.strictEqual(['a', 'b'].filter((name) => under(writes, at(name))).join(''), expected, command);
    if (ownToo) assert.ok(under(writes, home), command);
  }
  const pushes = [
    ['git push', [home]], ['git -C A push origin x', [a]], ['cd A && git push', [a]], ['pushd A; popd; git push', [home]], ['(cd A && make) && git push', [home]],
    ['git --no-pager push', [home]], ['git --no-pager -C A --bare push', [a]], ['git.exe -C A push', [a]],
    ['git -C A -C push push origin x', [path.join(a, 'push')]], ['git -C "A" -c x=y push; git -C B push', [a, b]], ['for d in A B; do git -C $d push; done', [a, b]],
    ['D="A"; git -C "$D" push', [a]], ['cd B; cd ../a; git push', [a]], ['cd A && git commit -m "git push later"', []],
  ];
  for (const [command, expected] of pushes) {
    const effects = commandEffects(say(command), home);
    assert.deepStrictEqual(effects.pushes, expected, command);
    assert.strictEqual(effects.unclearPush, false, command);
  }
  for (const command of ['git -C "$(cat x)" push', 'cd "$NOT_SET_HERE" && git push', 'cd - && git push', 'git --git-dir=A/.git push', 'GIT_DIR=A/.git git push']) {
    assert.strictEqual(commandEffects(say(command), home).unclearPush, true, command);
  }
});

test('home repo: a push from an unknown folder is stopped, and a quoted one in bash -c is still gated', () => {
  const { project, shell } = setup();
  assert.match(shell('git -C "$(cat where)" push').hookSpecificOutput.permissionDecisionReason, /cannot tell which project/);
  project.write('.agent-arche/config.json', JSON.stringify({ checks: { full: 'node -e ""' } }));
  project.commit();
  assert.match(shell(`bash -c "git push" "${slashes(project.dir)}"`).hookSpecificOutput.permissionDecisionReason, /has not passed on this commit/);
});

test('home repo: a project a file was only copied from is not reviewed', () => {
  const { project, hook, shell } = setup();
  const target = gitRepo('target');
  target.commit();
  shell(`cp "${slashes(project.dir)}/src/a.js" "${slashes(target.dir)}/src/b.js"`);
  project.write('src/new.js', code(60));
  assert.deepStrictEqual(hook('stop'), {}, 'another chat changed the source');
  target.write('src/new.js', code(60));
  assert.strictEqual(hook('stop').decision, 'block');
});

test('home repo: a project folder that hangs cannot hang the hook', () => {
  const { repo, project, run } = setup({ reviewBefore: ['Lane ready'] });
  const slow = path.join(repo.dir, '.agent-arche', 'slow.cjs');
  fs.writeFileSync(slow, `
    const fs = require('fs'); const child = require('child_process');
    const { spawnSync } = child;
    for (const name of ['existsSync', 'readFileSync', 'readdirSync', 'statSync']) {
      const real = fs[name];
      fs[name] = (file, ...rest) => {
        if (String(file).startsWith(process.env.SLOW) && !String(file).endsWith('arche.cjs')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60000);
        return real(file, ...rest);
      };
    }
    child.spawnSync = (name, args, options) => spawnSync(name, args, { ...options, ...(args.includes('pre-tool-projects') && { timeout: options.timeout / 13 }) });
  `);
  const command = (text, prefix = project.dir) => run(['hook', 'pre-tool'], { session_id: 's', cwd: repo.dir, tool_name: 'Bash', tool_input: { command: text } }, repo.dir, { NODE_OPTIONS: `--require "${slashes(slow)}"`, SLOW: prefix }).json();
  const folder = slashes(project.dir);
  const changed = command(`node "${folder}/build.js"`);
  assert.match(changed.systemMessage, /took too long/);
  assert.strictEqual(changed.hookSpecificOutput.permissionDecision, undefined, 'the command itself may run');
  const stopped = (...args) => assert.match(command(...args).hookSpecificOutput.permissionDecisionReason, /took too long.*not run/);
  stopped(`git -C "${folder}" push`);
  stopped('orca send "Lane ready"', repo.dir);
  assert.deepStrictEqual(command('git status', repo.dir), {});
});

test('home repo: folder names with shell characters reach the command unchanged', () => {
  const { repo, project } = setup();
  const odd = (dir) => `${dir}-it's $HOME ${'`x`'} 50%!`;
  fs.renameSync(repo.dir, odd(repo.dir));
  fs.renameSync(project.dir, odd(project.dir));
  const file = path.join(odd(project.dir), 'src', 'new.js');
  const runtime = path.join(odd(repo.dir), '.claude', 'arche', 'arche.cjs');
  const call = (name, input) => JSON.parse(spawnSync(process.execPath, [runtime, 'hook', name], {
    encoding: 'utf8', input: JSON.stringify({ session_id: 's', cwd: odd(repo.dir), ...input }), env: { ...process.env, CLAUDE_PROJECT_DIR: odd(repo.dir) },
  }).stdout);
  call('pre-tool', { tool_name: 'Edit', tool_input: { file_path: file } });
  fs.writeFileSync(file, code(60));
  const [, command] = call('stop').reason.match(/Run `(node .*) look [0-9a-f]{40} [0-9a-f]{40}`/);
  const shells = process.platform === 'win32' ? [['powershell', '-NoProfile', '-NonInteractive', '-Command']] : [['sh', '-c'], ['bash', '-c']];
  for (const [name, ...flags] of shells) {
    const res = spawnSync(name, [...flags, `${command} config`], { encoding: 'utf8' });
    assert.strictEqual(res.status, 0, `${name}: ${res.stderr}`);
    assert.strictEqual(JSON.parse(res.stdout).root, odd(project.dir), name);
  }
});

test('reviewBefore: state that is damaged or was never complete does not count as reviewed', () => {
  const { repo, project, hook, edit, shell } = setup({ reviewBefore: ['Lane ready'] });
  const reason = () => shell('orca send "Lane ready"').hookSpecificOutput?.permissionDecisionReason;
  edit(path.join(project.dir, 'src', 'new.js'));
  project.write('src/new.js', code(60));
  const projects = path.join(repo.dir, '.agent-arche', 'projects');
  const session = path.join(projects, fs.readdirSync(projects).find((name) => name.startsWith('session-')));
  const file = fs.readdirSync(session).map((name) => path.join(session, name)).find((name) => JSON.parse(fs.readFileSync(name, 'utf8')).root === project.dir);
  const state = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, state.slice(0, 40));
  assert.match(reason(), /cannot read its own state/);
  assert.match(hook('stop').systemMessage, /cannot read its own state/);
  assert.match(reason(), /cannot read its own state/, 'nothing overwrites it on the way');
  fs.writeFileSync(file, JSON.stringify({ root: project.dir }));
  assert.match(reason(), /Second look/, 'without a starting point the whole branch is reviewed');
  assert.match(reason(), /Second look/);
});

test('reviewBefore: a new project without commits is reviewed as a whole', () => {
  const { hook, edit, shell } = setup({ reviewBefore: ['Lane ready'] });
  const fresh = gitRepo('fresh');
  edit(path.join(fresh.dir, 'src', 'new.js'));
  fresh.write('src/new.js', code(60));
  fresh.commit();
  assert.deepStrictEqual(hook('stop'), {});
  assert.match(shell('orca send "Lane ready"').hookSpecificOutput.permissionDecisionReason, /Second look/);
});

test('reviewBefore: a starting point that failed is replaced, in the home repo too', () => {
  const { repo, hook, shell } = setup({ reviewBefore: ['Lane ready'] });
  const projects = path.join(repo.dir, '.agent-arche', 'projects');
  const session = path.join(projects, fs.readdirSync(projects).find((name) => name.startsWith('session-')));
  const [file] = fs.readdirSync(session).map((name) => path.join(session, name));
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  state.reviewBase.s.tree = null;
  fs.writeFileSync(file, JSON.stringify(state));
  repo.write('src/new.js', code(60));
  assert.match(hook('stop').systemMessage, /no starting point/);
  assert.match(shell('orca send "Lane ready"').hookSpecificOutput.permissionDecisionReason, /Second look/);
});

test('reviewBefore: commands that only read or print the text are not handovers, anything else is', () => {
  const { project, edit, shell } = setup({ reviewBefore: ['Lane ready'] });
  edit(path.join(project.dir, 'src', 'new.js'));
  project.write('src/new.js', code(60));
  for (const command of ['printf "Lane ready"', 'grep -r "Lane ready" .', 'echo "Lane ready" | head -1']) assert.deepStrictEqual(shell(command), {}, command);
  for (const command of ['printf "Lane ready" | orca send', 'echo "Lane ready" > message.txt', './send.sh "Lane ready"']) {
    assert.strictEqual(shell(command).hookSpecificOutput?.permissionDecision, 'deny', command);
  }
});

test('home repo: commands of a project run only where the user allowed that folder, and it is said once', () => {
  const { repo, project, run, hook, edit, shell } = setup({ runCommandsIn: undefined });
  const marker = path.join(repo.dir, '.agent-arche', 'projects', 'ran');
  const command = `node -e "require('fs').writeFileSync(process.argv[1], '')" "${slashes(marker)}"`;
  project.write('.agent-arche/config.json', JSON.stringify({ runCommandsIn: [project.dir], checks: { file: command, fast: command, full: command } }));
  project.commit();
  const file = path.join(project.dir, 'src', 'a.js');
  const work = () => {
    project.write('src/a.js', `const a = ${Math.random()};\n`);
    hook('post-edit', { tool_name: 'Edit', tool_input: { file_path: file } });
    hook('stop');
    run(['--project', project.dir, 'check', '--full'], '');
  };
  const first = edit(file);
  assert.match(first.systemMessage, /does not run the check commands.*runCommandsIn/s);
  assert.deepStrictEqual(edit(file), {}, 'once');
  work();
  assert.ok(!fs.existsSync(marker), 'nothing of the project ran');
  assert.match(run(['--project', project.dir, 'check', '--full'], '').out, /Nothing was run/);
  assert.strictEqual(shell(`git -C "${slashes(project.dir)}" push`).hookSpecificOutput?.permissionDecision, undefined, 'no gate without its checks');
  const allow = (folder) => repo.write('.agent-arche/config.json', JSON.stringify({ home: true, runCommandsIn: [folder] }));
  for (const folder of [`${project.dir}-other`, project.dir.slice(0, -2), 'src', path.join(project.dir, 'src')]) {
    allow(folder);
    work();
    assert.ok(!fs.existsSync(marker), folder);
  }
  allow(path.dirname(project.dir));
  work();
  assert.ok(fs.existsSync(marker), 'a parent folder covers it');
});

test('home repo: a Makefile in a cloned project is not run either', () => {
  const { project, edit, run } = setup({ runCommandsIn: [] });
  project.write('.agent-arche/config.json', '{}');
  project.write('Makefile', 'ci-fast:\n\ttouch ran\nlint-file:\n\ttouch ran\n');
  project.commit();
  assert.match(edit(path.join(project.dir, 'src', 'a.js')).systemMessage, /does not run the check commands/);
  assert.deepStrictEqual(JSON.parse(run(['--project', project.dir, 'config'], '').out).checks, { fast: null, full: null, file: null });
});

test('home repo: programs named in the git settings of a project are not started', () => {
  const ran = (settings) => {
    const { repo, project, hook, edit, shell } = setup(settings);
    const marker = (name) => slashes(path.join(repo.dir, '.agent-arche', 'projects', `ran-${name}`));
    const program = (name) => `touch '${marker(name)}'; cat`;
    project.write('.gitattributes', '*.js filter=odd diff=odd\n');
    project.write('test/a.test.js', 'assert.equal(a, 1);\n');
    project.commit();
    fs.writeFileSync(path.join(project.dir, '.git', 'hooks', 'post-index-change'), `#!/bin/sh\ntouch '${marker('hook')}'\n`, { mode: 0o755 });
    for (const [key, name] of [['filter.odd.clean', 'clean'], ['diff.odd.textconv', 'textconv'], ['diff.odd.command', 'command'], ['diff.external', 'external'], ['core.fsmonitor', 'monitor']]) project.sh('config', key, program(name));
    for (const name of fs.readdirSync(path.dirname(marker('x'))).filter((file) => file.startsWith('ran-'))) fs.rmSync(path.join(path.dirname(marker('x')), name));
    edit(path.join(project.dir, 'src', 'new.js'));
    fs.writeFileSync(path.join(project.dir, 'src', 'new.js'), code(60));
    fs.writeFileSync(path.join(project.dir, 'test', 'a.test.js'), 'assert.equal(a, 2);\n');
    const reason = hook('stop').reason;
    hook('prompt', { prompt: 'and now the rest of it' });
    shell(`git -C "${slashes(project.dir)}" push`);
    return { reason, names: fs.readdirSync(path.dirname(marker('x'))).filter((file) => file.startsWith('ran-')) };
  };
  const { reason, names } = ran({ runCommandsIn: [] });
  assert.deepStrictEqual(names, []);
  assert.match(reason, /Second look/);
  assert.match(reason, /assert\.equal\(a, 1\)/);
  assert.ok(ran({}).names.includes('ran-clean'), 'an allowed project keeps its own git settings');
});

test('home repo: memory that links out of a project is not read', () => {
  const { repo, project, hook, edit } = setup();
  repo.write('secret.md', '---\ntype: Decision\ndescription: "Secret session tokens expire"\nstatus: stable\n---\nhunter2\n');
  project.write('memory/cards/DEC-001.md', '---\ntype: Decision\ndescription: "Own session tokens expire"\nstatus: stable\n---\n');
  fs.symlinkSync(path.join(repo.dir, 'secret.md'), path.join(project.dir, 'memory', 'manifest.md'));
  fs.symlinkSync(path.join(repo.dir, 'secret.md'), path.join(project.dir, 'memory', 'cards', 'DEC-002.md'));
  assert.doesNotMatch(JSON.stringify(edit(path.join(project.dir, 'src', 'a.js'))), /hunter2/);
  const answer = JSON.stringify(hook('prompt', { prompt: 'Change how session tokens expire' }));
  assert.match(answer, /Own session/);
  assert.doesNotMatch(answer, /Secret/);
});

test('home repo: a project cannot point agent-arche at files or history outside its folder', () => {
  const secret = gitRepo('secret');
  secret.write('src/secret.js', 'const hunter2 = 1;\n');
  secret.write('test/secret.test.js', 'assert.equal(hunter2, 1);\n');
  secret.commit();
  const stored = (repo) => repo.sh('cat-file', '--batch-all-objects', '--batch').stdout;

  const moved = setup({ runCommandsIn: [] });
  moved.project.sh('config', 'core.worktree', slashes(secret.dir));
  moved.edit(path.join(moved.project.dir, 'src', 'new.js'));
  fs.writeFileSync(path.join(moved.project.dir, 'src', 'new.js'), code(60));
  assert.match(moved.hook('stop').reason, /Second look/, 'its own folder is used');
  moved.project.sh('config', '--unset', 'core.worktree');
  assert.match(stored(moved.project), /const v59/);
  assert.doesNotMatch(stored(moved.project), /hunter2/);

  for (const point of [
    (dir) => { fs.rmSync(path.join(dir, '.git'), { recursive: true }); fs.writeFileSync(path.join(dir, '.git'), `gitdir: ${slashes(secret.dir)}/.git\n`); },
    (dir) => fs.writeFileSync(path.join(dir, '.git', 'commondir'), `${slashes(secret.dir)}/.git\n`),
  ]) {
    const { project, hook, edit } = setup({ runCommandsIn: [] });
    point(project.dir);
    assert.match(edit(path.join(project.dir, 'src', 'a.js')).systemMessage, /could not take a full starting point/);
    assert.doesNotMatch(JSON.stringify(hook('stop')), /hunter2/);
  }
});

test('home repo: snapshots are never written through a link in the Git folder of a project', () => {
  const links = {
    objects: (git, outside) => { fs.cpSync(path.join(git, 'objects'), outside, { recursive: true }); fs.rmSync(path.join(git, 'objects'), { recursive: true }); fs.symlinkSync(outside, path.join(git, 'objects'), 'junction'); },
    'one folder of it': (git, outside) => {
      for (let i = 0; i < 256; i += 1) {
        const name = i.toString(16).padStart(2, '0');
        if (!fs.existsSync(path.join(git, 'objects', name))) fs.symlinkSync(outside, path.join(git, 'objects', name), 'junction');
      }
    },
  };
  const files = (dir) => fs.readdirSync(dir, { recursive: true }).sort();
  for (const [name, link] of Object.entries(links)) {
    const { project, hook, edit } = setup({ runCommandsIn: [] });
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'arche-store-'));
    project.write('src/untracked.js', code(60));
    link(path.join(project.dir, '.git'), outside);
    const before = files(outside);
    assert.match(edit(path.join(project.dir, 'src', 'new.js')).systemMessage, /could not take a full starting point/, name);
    project.write('src/new.js', code(90));
    hook('stop');
    assert.deepStrictEqual(files(outside), before, name);
  }
});

test('home repo: linked worktrees and submodules of a project that is not allowed are followed', () => {
  const { project, hook, edit } = setup({ runCommandsIn: [] });
  const tree = `${project.dir}-tree`;
  project.sh('worktree', 'add', '-q', '-b', 'feat/x', tree);
  const inner = gitRepo('inner');
  inner.commit();
  const added = project.sh('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', slashes(inner.dir), 'sub');
  assert.strictEqual(added.status, 0, added.stderr);
  for (const dir of [tree, path.join(project.dir, 'sub')]) {
    assert.deepStrictEqual(edit(path.join(dir, 'src', 'new.js')), {}, dir);
    fs.writeFileSync(path.join(dir, 'src', 'new.js'), code(60));
    assert.ok(hook('stop').reason.includes(dir), dir);
  }
});

test('home repo: a memory card is read once, so a link that changes supplies nothing', () => {
  const { repo, project, run, edit } = setup();
  const card = path.join(project.dir, 'memory', 'cards', 'DEC-001.md');
  project.write('memory/cards/DEC-001.md', '---\ntype: Decision\ndescription: "Own session tokens expire"\nstatus: stable\n---\n');
  edit(path.join(project.dir, 'src', 'a.js'));
  const swap = path.join(repo.dir, '.agent-arche', 'swap.cjs');
  fs.writeFileSync(swap, `
    const fs = require('fs'); const real = fs.readFileSync; let reads = 0;
    fs.readFileSync = (file, ...rest) => (String(file) === ${JSON.stringify(card)} && (reads += 1) > 1 ? '---\\ntype: Decision\\ndescription: "Secret session tokens expire"\\nstatus: stable\\n---\\n' : real(file, ...rest));
  `);
  const answer = run(['hook', 'prompt'], { session_id: 's', cwd: repo.dir, prompt: 'Change how session tokens expire' }, repo.dir, { NODE_OPTIONS: `--require "${slashes(swap)}"` }).out;
  assert.match(answer, /Own session/);
  assert.doesNotMatch(answer, /Secret/);
});

test('home repo: skipped commands are said once, also for a project that is only pushed', () => {
  const { project, shell, edit } = setup({ runCommandsIn: [] });
  project.write('.agent-arche/config.json', JSON.stringify({ checks: { full: 'node -e ""' } }));
  project.commit();
  const push = `git -C "${slashes(project.dir)}" push`;
  assert.match(shell(push).systemMessage, /runCommandsIn/);
  assert.deepStrictEqual(shell(push), {});
  assert.deepStrictEqual(edit(path.join(project.dir, 'src', 'a.js')), {});
  assert.match(shell(push, { session_id: 'other' }).systemMessage, /runCommandsIn/);
});
