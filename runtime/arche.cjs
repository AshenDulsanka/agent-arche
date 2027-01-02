#!/usr/bin/env node
'use strict';
/* eslint-disable */
// agent-arche runtime: memory, project checks, deslop state and hook handlers.
// One dependency-free file shared by Claude Code (.claude/arche/) and Codex (.codex/arche/).
// Usage: node arche.cjs <command> [args]   (run with "help" for the list)

// Node 22+: cache compiled code between hook runs (cuts startup on every hook call).
try { require('module').enableCompileCache?.(); } catch { /* older Node */ }

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const OWN_FOLDER_RULE = 'NoDefaultCurrentDirectoryInExePath';
const ownFolderRule = process.env[OWN_FOLDER_RULE];
process.env[OWN_FOLDER_RULE] = '1';

const PLATFORM = __dirname.split(/[\\/]/).includes('.codex') ? 'codex' : 'claude';
const LIMITS = {
  manifestChars: 1200,
  summaryChars: 160,
  cardBodyLines: 40,
  activeCards: 300,
  reviewDays: 90,
  handoffDays: 7,
  promptHits: 3,
  outputLines: 40,
  stopBlocks: 3,
  secondLookLines: 40,
  largeChangeLines: 200,
  lookMinutes: 30,
  projectDays: 30,
  followMs: 4000,
  gateMs: 10000,
  toolHookMs: 26000,
  looksKept: 5,
  commandPlaces: 300,
};

// ─── paths and files ─────────────────────────────────────────────────────────

function findRoot(start) {
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return path.resolve(start);
    dir = parent;
  }
}

const QUICK_HOOK = process.argv[2] === 'hook' && process.argv[3] === 'pre-tool';
let ROOT = QUICK_HOOK ? process.cwd() : findRoot(process.env.CLAUDE_PROJECT_DIR || process.cwd());
const INSTALL_ROOT = path.resolve(__dirname, '..', '..');
let HOME = null;
const p = (...parts) => path.join(ROOT, ...parts);
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
const readJson = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
function readState(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (error) { return error.code === 'ENOENT' ? { state: {} } : { broken: true, state: {} }; }
  try {
    const state = JSON.parse(text);
    return state && typeof state === 'object' ? { state } : { broken: true, state: {} };
  } catch { return { broken: true, state: {} }; }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = `${JSON.stringify(value, null, 2)}\n`;
  const part = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(part, text);
    fs.renameSync(part, file);
  } catch {
    fs.rmSync(part, { force: true });
    fs.writeFileSync(file, text);
  }
}

const shortHash = (text) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);
const inOtherProject = () => HOME !== null && ROOT !== HOME;

const STATE_FILE = () => p('.agent-arche', 'state.json');   // committed
const USER_CONFIG = () => path.join(os.homedir(), '.agent-arche', 'config.json');
const LOCAL_FILE = () => (inOtherProject() ? path.join(HOME, '.agent-arche', 'projects', `${shortHash(ROOT)}.json`) : p('.agent-arche', 'local.json'));
const CONFIG_FILE = () => p('.agent-arche', 'config.json'); // committed

let deadline = Infinity;
const outOfTime = () => Date.now() >= deadline;
function within(ms, fn) {
  const before = deadline;
  deadline = Math.min(before, Date.now() + ms);
  try { return fn(); } finally { deadline = before; }
}

function inside(folder, file) {
  const [outer, inner] = [realPath(folder), realPath(file)];
  return inner === outer || inner.startsWith(outer.endsWith(path.sep) ? outer : outer + path.sep);
}

function commandsAllowed() {
  if (!inOtherProject()) return true;
  const folders = [path.join(HOME, '.agent-arche', 'config.json'), USER_CONFIG()].flatMap((file) => readJson(file, {}).runCommandsIn || []);
  return folders.some((folder) => {
    const full = String(folder).replace(/^~(?=[\\/]|$)/, os.homedir());
    return path.isAbsolute(full) && inside(full, ROOT);
  });
}

function gitEnv(env, settings) {
  const from = Number(env.GIT_CONFIG_COUNT) || 0;
  const entries = settings.flatMap(([key, value], i) => [[`GIT_CONFIG_KEY_${from + i}`, key], [`GIT_CONFIG_VALUE_${from + i}`, value]]);
  return { ...env, ...Object.fromEntries(entries), GIT_CONFIG_COUNT: String(from + settings.length), GIT_WORK_TREE: ROOT, GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'none' };
}

function hasNoLinks(folder) {
  try { return fs.readdirSync(folder, { withFileTypes: true }).every((entry) => !entry.isSymbolicLink()); } catch { return false; }
}

function ownsGitDir(env) {
  const ask = (...args) => {
    const res = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: LIMITS.followMs, env });
    return res.status === 0 ? res.stdout.replace(/\r?\n$/, '') : null;
  };
  const [dir, common] = ['--git-dir', '--git-common-dir'].map((name) => ask('rev-parse', name)).map((found) => found && realPath(path.resolve(ROOT, found)));
  if (!dir || !common || ![dir, common, path.join(common, 'objects')].every(hasNoLinks)) return false;
  if (inside(ROOT, dir)) return inside(ROOT, common);
  const back = read(path.join(dir, 'gitdir'));
  const linked = back && realPath(path.resolve(dir, back.trim())) === realPath(p('.git'));
  const named = linked ? null : ask('config', '--file', path.join(dir, 'config'), 'core.worktree');
  return inside(common, dir) && Boolean(linked || (named && realPath(path.resolve(dir, named)) === ROOT));
}

const guards = new Map();
function guardSettings() {
  if (guards.has(ROOT)) return guards.get(ROOT);
  const base = [['core.fsmonitor', 'false'], ['core.hooksPath', '/dev/null']];
  const res = spawnSync('git', ['config', '--list', '--show-scope', '--name-only', '-z'], { cwd: ROOT, encoding: 'utf8', timeout: LIMITS.followMs, env: gitEnv(process.env, base) });
  if (res.status !== 0 || !ownsGitDir(gitEnv(process.env, base))) return null;
  const parts = res.stdout.split('\0');
  const own = parts.filter((_, i) => i % 2 === 1 && /^(local|worktree)$/.test(parts[i - 1]));
  const names = (kind) => [...new Set(own.filter((key) => key.startsWith(`${kind}.`) && key.lastIndexOf('.') > kind.length).map((key) => key.slice(0, key.lastIndexOf('.'))))];
  const filters = names('filter').flatMap((name) => [[`${name}.clean`, ''], [`${name}.smudge`, ''], [`${name}.process`, ''], [`${name}.required`, 'false']]);
  const settings = [...base, ...filters];
  guards.set(ROOT, settings);
  return settings;
}

function guardedGit(args, env) {
  const settings = guardSettings();
  if (!settings) return { args: ['--agent-arche-could-not-read-the-git-config'], env };
  const at = args.findIndex((arg) => arg === 'diff' || arg === 'status');
  const flags = args[at] === 'diff' ? ['--no-ext-diff', '--no-textconv', '--ignore-submodules=all'] : ['--ignore-submodules=all'];
  return { args: at < 0 ? args : [...args.slice(0, at + 1), ...flags, ...args.slice(at + 1)], env: gitEnv(env, settings) };
}

function readOwn(file) {
  if (!inOtherProject()) return read(file);
  const real = realPath(file);
  const text = inside(ROOT, real) ? read(real) : null;
  return realPath(file) === real ? text : null;
}

function git(args, opts = {}) {
  if (outOfTime()) return null;
  const limit = deadline === Infinity ? {} : { timeout: Math.max(1, deadline - Date.now()) };
  const guard = inOtherProject() && !commandsAllowed() ? guardedGit(args, opts.env || process.env) : {};
  const res = spawnSync('git', guard.args || args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...limit, ...opts, ...(guard.env && { env: guard.env }) });
  return res.status === 0 ? res.stdout.replace(/\s+$/, '') : null;
}

function lines(text) { return text ? text.split(/\r?\n/).filter(Boolean) : []; }

function tail(text, n = LIMITS.outputLines) {
  const all = String(text || '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).filter((l) => l.trim());
  return (all.length > n ? [`… ${all.length - n} earlier lines omitted`, ...all.slice(-n)] : all).join('\n');
}

// ─── config ──────────────────────────────────────────────────────────────────

function makeTargets() {
  const text = read(p('Makefile')) || read(p('makefile')) || '';
  return new Set([...text.matchAll(/^([A-Za-z0-9_.-]+)\s*:(?!=)/gm)].map((m) => m[1]));
}

function detectChecks() {
  const t = makeTargets();
  const parts = ['lint', 'typecheck'].filter((x) => t.has(x));
  return {
    fast: t.has('ci-fast') ? 'make ci-fast' : parts.length ? `make ${parts.join(' ')}` : null,
    full: t.has('ci') ? 'make ci' : null,
    file: t.has('lint-file') ? 'make lint-file FILE={file}' : null,
  };
}

function config() {
  const saved = readJson(CONFIG_FILE(), {});
  const none = { fast: null, full: null, file: null };
  const checks = inOtherProject() && !fs.existsSync(CONFIG_FILE()) ? none : { ...detectChecks(), ...(saved.checks || {}) };
  const allowed = commandsAllowed();
  return {
    baseBranch: saved.baseBranch || null,
    secondLookLines: saved.secondLookLines ?? LIMITS.secondLookLines,
    reviewBefore: [saved.reviewBefore || []].flat(),
    crossReview: readJson(USER_CONFIG(), {}).crossReview === true && saved.crossReview !== false,
    checks: allowed ? checks : none,
    skippedChecks: !allowed && Object.values(checks).some(Boolean),
  };
}

function baseRef() {
  const cfg = config();
  const candidates = cfg.baseBranch ? [cfg.baseBranch] : ['development', 'main', 'master'];
  for (const name of candidates) {
    for (const ref of [`origin/${name}`, name]) {
      if (git(['rev-parse', '--verify', '--quiet', ref])) return ref;
    }
  }
  return null;
}

// ─── changed files ───────────────────────────────────────────────────────────

function workingTreeFiles() {
  return lines(git(['status', '--porcelain=v1', '-uall']))
    .map((l) => l.slice(3).replace(/^.* -> /, '').replace(/^"|"$/g, ''));
}

function changedSince(ref) {
  const committed = ref ? lines(git(['diff', '--name-only', `${ref}..HEAD`])) : [];
  return [...new Set([...committed, ...workingTreeFiles()])]
    .filter((f) => !f.startsWith('.agent-arche/') && fs.existsSync(p(f)))
    .sort();
}

function branchChanged() {
  const base = baseRef();
  const mergeBase = base ? git(['merge-base', 'HEAD', base]) : null;
  return changedSince(mergeBase);
}

// ─── memory ──────────────────────────────────────────────────────────────────

// Cards follow the Open Knowledge Format (OKF 0.3): one Markdown file per fact, YAML frontmatter,
// `type` required. Our own fields start with `x-`, which OKF leaves to producers.

function parseScalar(text) {
  const v = text.trim();
  if (/^".*"$/.test(v)) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
  return /^'.*'$/.test(v) ? v.slice(1, -1).replaceAll("''", "'") : v;
}

function parseList(text) {
  try { return JSON.parse(text); } catch { /* unquoted items */ }
  return text.slice(1, -1).split(',').map(parseScalar).filter(Boolean);
}

function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text || '');
  if (!m) return null;
  const data = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    const item = /^\s*-\s+(.+)$/.exec(line);
    if (kv) {
      key = kv[1];
      const value = kv[2].trim();
      data[key] = /^\[.*\]$/.test(value) ? parseList(value) : parseScalar(value);
    } else if (item && key) data[key] = [...(Array.isArray(data[key]) ? data[key] : []), parseScalar(item[1])];
  }
  return { data, body: text.slice(m[0].length) };
}

function cardsDir() { return p('memory', 'cards'); }

function cardFiles(dir = cardsDir()) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    if (e.isDirectory()) return cardFiles(path.join(dir, e.name));
    return e.name.endsWith('.md') && !/^(index|log|readme)\.md$/i.test(e.name) ? [path.join(dir, e.name)] : [];
  });
}

const OLD_FIELDS = ['kind', 'summary', 'review_after', 'verified_commit', 'last_verified_commit', 'paths'];
const OLD_STATUS = { active: 'stable', superseded: 'deprecated' };

function loadCards() {
  return cardFiles().map((file) => ({ file, text: readOwn(file) })).filter(({ text }) => text !== null || !inOtherProject()).map(({ file, text }) => {
    const fm = parseFrontmatter(text);
    const d = fm ? fm.data : {};
    const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
    return {
      file: path.relative(ROOT, file).replace(/\\/g, '/'),
      id: d.id || path.basename(file, '.md'),
      type: d.type || d.kind || '',
      status: OLD_STATUS[d.status] || d.status || 'stable',
      summary: d.description || d.summary || d.title || '',
      tags: list(d.tags),
      paths: list(d['x-paths'] || d.paths),
      verified: d['x-verified-commit'] || d.verified_commit || d.last_verified_commit || '',
      reviewAfter: d.stale_after || d.review_after || '',
      body: fm ? fm.body : text || '',
      raw: text,
      hasFrontmatter: Boolean(fm),
      old: !d.type && OLD_FIELDS.some((k) => k in d),
    };
  });
}

// Deprecated cards and cards with a status we do not know are kept but not offered.
function isCurrent(card) { return card.status === 'stable' || card.status === 'draft'; }

const STOP = new Set('a an and are as at be by do does for from has have how i in is it its of on or our should so that the this to use was we what when where which why will with you your can into not only then them they there these those than but if about after before also any all more most just like make need want get let me my please add fix update change'.split(' '));

// Light suffix stemming so "sessions"/"session" and "expired"/"expiry" meet.
function stem(t) {
  if (t.length > 5 && t.endsWith('ing')) return t.slice(0, -3);
  if (t.length > 4 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
  if (t.length > 4 && /(?:ed|es)$/.test(t)) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

function tokens(text) {
  return String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOP.has(t)).map(stem);
}

function globToRegex(glob) {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '.*');
  return new RegExp(`^${esc}$`);
}

function pathMatches(globs, files) {
  if (!globs.length || !files.length) return false;
  const res = globs.map(globToRegex);
  return files.some((f) => res.some((r) => r.test(f.replace(/\\/g, '/').replace(/^\.\//, ''))));
}

// BM25 over summary (x3), tags and paths (x2) and body (x1); path globs that match files
// named in the query add a fixed boost.
function rank(cards, query, files = []) {
  const active = cards.filter(isCurrent);
  const q = [...new Set(tokens(query))];
  if (!active.length || (!q.length && !files.length)) return [];
  const docs = active.map((c) => {
    const terms = [
      ...Array(3).fill(tokens(c.summary)).flat(),
      ...Array(2).fill(tokens([...c.tags, ...c.paths].join(' '))).flat(),
      ...tokens(c.body),
    ];
    const tf = new Map();
    for (const t of terms) tf.set(t, (tf.get(t) || 0) + 1);
    return { card: c, tf, len: terms.length };
  });
  const avg = docs.reduce((s, d) => s + d.len, 0) / docs.length || 1;
  const df = new Map(q.map((t) => [t, docs.filter((d) => d.tf.has(t)).length]));
  const k1 = 1.2;
  const b = 0.75;
  return docs.map((d) => {
    let score = 0;
    let matched = 0;
    for (const t of q) {
      const f = d.tf.get(t) || 0;
      if (!f) continue;
      matched += 1;
      const idf = Math.log(1 + (docs.length - df.get(t) + 0.5) / (df.get(t) + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avg)));
    }
    const pathHit = pathMatches(d.card.paths, files);
    if (pathHit) score += 3;
    const summary = new Set(tokens(d.card.summary));
    const coverage = summary.size ? q.filter((t) => summary.has(t)).length / summary.size : 0;
    return { card: d.card, score, matched, pathHit, coverage };
  }).filter((r) => r.score > 0).sort((x, y) => y.score - x.score);
}

function daysSince(dateText) {
  const t = Date.parse(dateText);
  return Number.isNaN(t) ? Infinity : (Date.now() - t) / 86400000;
}

function isExpired(card) {
  if (!card.reviewAfter) return false;
  const t = Date.parse(card.reviewAfter);
  return Number.isNaN(t) || t <= Date.now();
}

function label(card) {
  const flags = [];
  if (isExpired(card)) flags.push('review due');
  const suspect = readJson(LOCAL_FILE(), {}).suspectCards || [];
  if (suspect.includes(card.id)) flags.push('code changed since verified');
  return `${card.id}  ${card.summary}${flags.length ? `  [UNVERIFIED: ${flags.join(', ')}]` : ''}`;
}

function filesInText(text) {
  return [...String(text || '').matchAll(/(?:^|[\s`'"(])((?:[\w.-]+\/)+[\w.-]+\.[A-Za-z0-9]+|[\w-]+\.(?:ts|tsx|js|jsx|cjs|mjs|py|go|rs|rb|java|kt|cs|php|sql|css|scss|html|md|json|toml|ya?ml))(?=$|[\s`'"),:])/g)]
    .map((m) => m[1]);
}

function memQuery(task, files = []) {
  const hits = rank(loadCards(), task, [...files, ...filesInText(task)]).slice(0, 8);
  return hits.length ? hits.map((h) => label(h.card)).join('\n') : 'No matching memory cards.';
}

function nextId(cards, kind) {
  const prefix = { decision: 'DEC', constraint: 'CON', pattern: 'PAT', gotcha: 'GOT' }[kind] || 'MEM';
  const nums = cards.map((c) => (new RegExp(`^${prefix}-(\\d+)$`).exec(c.id) || [])[1]).filter(Boolean).map(Number);
  return `${prefix}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
}

function isoDate(daysAhead = 0) {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
}

function yamlList(items) { return `[${items.map((x) => JSON.stringify(x)).join(', ')}]`; }

function actorEvent() {
  return `{ by: "agent-arche/${PLATFORM}", at: "${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}" }`;
}

function memAdd(kind, summary, opts) {
  const kinds = ['decision', 'constraint', 'pattern', 'gotcha'];
  if (!kinds.includes(kind)) return fail(`kind must be one of: ${kinds.join(', ')}`);
  if (!summary) return fail('summary is required');
  if (summary.length > LIMITS.summaryChars) return fail(`summary is ${summary.length} chars; keep it under ${LIMITS.summaryChars}`);
  const cards = loadCards();
  const active = cards.filter(isCurrent);
  if (active.length >= LIMITS.activeCards) return fail(`already ${active.length} active cards (limit ${LIMITS.activeCards}); retire or delete one first`);
  const dup = rank(active, summary).find((r) => r.matched >= Math.max(2, Math.ceil(tokens(summary).length * 0.6)));
  if (dup && !opts.force) return fail(`looks like ${dup.card.id} ("${dup.card.summary}"). Update that card instead, or pass --force`);
  const id = nextId(cards, kind);
  const list = (v) => yamlList((v ? v.split(',') : []).map((x) => x.trim()).filter(Boolean));
  const text = [
    '---',
    `type: ${kind[0].toUpperCase()}${kind.slice(1)}`,
    `description: ${JSON.stringify(summary.replace(/\n/g, ' '))}`,
    `tags: ${list(opts.tags)}`,
    'status: stable',
    `generated: ${actorEvent()}`,
    `stale_after: "${isoDate(LIMITS.reviewDays)}"`,
    `x-paths: ${list(opts.paths)}`,
    `x-verified-commit: "${git(['rev-parse', '--short', 'HEAD']) || ''}"`,
    '---',
    '',
    'Why it matters and the evidence (file:line, PR, incident). Keep under 40 lines.',
    '',
  ].join('\n');
  fs.mkdirSync(cardsDir(), { recursive: true });
  const file = path.join(cardsDir(), `${id}.md`);
  fs.writeFileSync(file, text);
  return `${id} created at memory/cards/${id}.md. Replace the body with the evidence.`;
}

function appended(field, value) {
  const item = /^[^\n]*\n([ \t]*-[ \t]+)/.exec(field);
  if (item) return `${field.trimEnd()}\n${item[1]}${value}`;
  const inline = /^([\w-]+:\s*\[)(.*)\]\s*$/s.exec(field);
  return inline && `${inline[1]}${[inline[2].trimEnd().replace(/,$/, ''), value].filter((part) => part.trim()).join(', ')}]`;
}

function setFrontmatterField(text, key, value) {
  const end = /\r?\n---(\r?\n|$)/.exec(text).index;
  const eol = text.slice(0, end).includes('\r\n') ? '\r\n' : '\n';
  const fields = frontmatterFields(text);
  const field = fields.find((f) => f.key === key);
  const old = field ? field.lines : [];
  const last = old.findLastIndex((line) => line.trim() && !line.startsWith('#')) + 1;
  const next = (field && key === 'verified' && appended(old.slice(0, last).join('\n'), value)) || `${key}: ${value}`;
  if (field) field.lines = [...next.split('\n'), ...old.slice(last)];
  else fields.push({ key, lines: [next] });
  return `${['---', ...fields.flatMap((f) => f.lines)].join(eol)}${text.slice(end)}`;
}

function memVerify(id) {
  const card = loadCards().find((c) => c.id === id);
  if (!card) return fail(`no card ${id}`);
  if (card.old) return fail(`${card.file} uses the old card format; run mem migrate first`);
  if (!/^---\r?\n[\s\S]*?\r?\n---(\r?\n|$)/.test(card.raw)) return fail(`${card.file} has no frontmatter; add it first`);
  const verified = frontmatterFields(card.raw).find((field) => field.key === 'verified');
  if (verified && /^verified:\s*(\[(?!.*\]\s*$)|[&*!|>#])/s.test(verified.lines.join('\n'))) return fail(`${card.file}: cannot add to its verified field; rewrite that field by hand first`);
  let text = setFrontmatterField(card.raw, 'x-verified-commit', `"${git(['rev-parse', '--short', 'HEAD']) || ''}"`);
  text = setFrontmatterField(text, 'stale_after', `"${isoDate(LIMITS.reviewDays)}"`);
  text = setFrontmatterField(text, 'verified', actorEvent());
  fs.writeFileSync(p(card.file), text);
  const local = readJson(LOCAL_FILE(), {});
  local.suspectCards = (local.suspectCards || []).filter((x) => x !== id);
  writeJson(LOCAL_FILE(), local);
  return `${id} verified at HEAD; next review ${isoDate(LIMITS.reviewDays)}.`;
}

function trackedFiles() {
  return lines(git(['ls-files']));
}

function memCheck() {
  const errors = [];
  const warnings = [];
  const manifest = read(p('memory', 'manifest.md'));
  if (manifest && manifest.length > LIMITS.manifestChars) {
    errors.push(`memory/manifest.md is ${manifest.length} chars (limit ${LIMITS.manifestChars})`);
  }
  const cards = loadCards();
  const ids = new Map();
  const files = trackedFiles();
  const suspect = [];
  for (const c of cards) {
    if (!c.hasFrontmatter) { errors.push(`${c.file}: missing frontmatter`); continue; }
    if (c.old) warnings.push(`${c.file}: old card format; run mem migrate`);
    else if (!c.type) errors.push(`${c.file}: type is required`);
    if (ids.has(c.id)) errors.push(`${c.file}: duplicate id ${c.id} (also ${ids.get(c.id)})`);
    ids.set(c.id, c.file);
    if (!c.summary) errors.push(`${c.file}: description is required`);
    if (c.summary.length > LIMITS.summaryChars) errors.push(`${c.file}: description over ${LIMITS.summaryChars} chars`);
    const bodyLines = c.body.split(/\r?\n/).filter((l) => l.trim()).length;
    if (bodyLines > LIMITS.cardBodyLines) errors.push(`${c.file}: body has ${bodyLines} lines (limit ${LIMITS.cardBodyLines})`);
    if (!isCurrent(c)) {
      if (c.status !== 'deprecated') warnings.push(`${c.file}: unknown status "${c.status}" (draft, stable or deprecated); the card is not offered`);
      continue;
    }
    if (c.paths.length && files.length && !pathMatches(c.paths, files)) errors.push(`${c.file}: paths ${c.paths.join(', ')} match no tracked file`);
    if (isExpired(c)) warnings.push(`${c.file}: review due since ${c.reviewAfter}; re-check it, then run mem verify ${c.id}`);
    if (c.verified && c.paths.length) {
      const changed = lines(git(['diff', '--name-only', `${c.verified}..HEAD`]));
      if (changed.length && pathMatches(c.paths, changed)) {
        suspect.push(c.id);
        warnings.push(`${c.file}: covered code changed since ${c.verified}; re-check it, then run mem verify ${c.id}`);
      }
    }
  }
  const active = cards.filter(isCurrent);
  if (active.length > LIMITS.activeCards) errors.push(`${active.length} active cards (limit ${LIMITS.activeCards})`);
  if (fs.existsSync(p('.agent-arche')) || fs.existsSync(p('memory'))) {
    const local = readJson(LOCAL_FILE(), {});
    local.suspectCards = suspect;
    local.expiredCards = active.filter(isExpired).map((c) => c.id);
    writeJson(LOCAL_FILE(), local);
  }
  return { errors, warnings };
}

function frontmatterFields(text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)[1];
  const fields = [];
  for (const line of front.split(/\r?\n/)) {
    const key = (/^([A-Za-z_][\w-]*):/.exec(line) || [])[1];
    if (key || !fields.length) fields.push({ key: key || '', lines: [line] });
    else fields[fields.length - 1].lines.push(line);
  }
  return fields;
}

const RENAMED = { kind: 'type', summary: 'description', review_after: 'stale_after', verified_commit: 'x-verified-commit', last_verified_commit: 'x-verified-commit', paths: 'x-paths' };
const LIST_FIELDS = ['tags', 'paths', 'x-paths'];

function isJson(text) {
  try { JSON.parse(text); return true; } catch { return false; }
}

function isSimpleField({ key, lines: [first, ...more] }) {
  const value = first.slice(key.length + 1).trim();
  const items = more.filter((line) => line.trim());
  if (items.length) return LIST_FIELDS.includes(key) && !value && items.every((line) => /^\s*-\s+[^\s|>&*!{[]/.test(line) && !/^\s*-\s+[\w-]+:(\s|$)/.test(line));
  if (/^\[.*'/.test(value) || (/^\[.*"/.test(value) && !isJson(value))) return false;
  return !/^[|>&*!{]/.test(value) && (LIST_FIELDS.includes(key) || !value.startsWith('['));
}

// Rewrites a card from before 1.6 as an OKF concept. Fields we do not know are kept.
function toOkf(card) {
  const { data, body } = parseFrontmatter(card.raw);
  const type = String(data.kind || 'note');
  const written = new Set([...OLD_FIELDS, ...Object.values(RENAMED), 'status', 'tags', ...(/^[\w.-]+$/.test(card.id) ? ['id'] : [])]);
  const fields = frontmatterFields(card.raw);
  const names = fields.filter(({ key }) => written.has(key)).map(({ key }) => RENAMED[key] || key);
  const unclear = fields.filter(({ key }, i) => !key || fields.findIndex((f) => f.key === key) !== i || (written.has(key) && !isSimpleField(fields[i])))
    .map(({ key }) => key || 'the first line');
  const twice = names.filter((name, i) => names.indexOf(name) !== i);
  if (unclear.length || twice.length) return { problem: [...new Set([...unclear, ...twice])].join(', ') };
  const rest = fields.filter(({ key, lines: text }) => !written.has(key) && !(key === 'supersedes' && /^supersedes:\s*(\[\s*\])?\s*$/.test(text.join(''))));
  const text = [
    '---',
    `type: ${type[0].toUpperCase()}${type.slice(1)}`,
    `description: ${JSON.stringify(card.summary)}`,
    `tags: ${yamlList(card.tags)}`,
    `status: ${card.status}`,
    ...(card.reviewAfter ? [`stale_after: "${card.reviewAfter}"`] : []),
    `x-paths: ${yamlList(card.paths)}`,
    ...(card.verified ? [`x-verified-commit: "${card.verified}"`] : []),
    ...rest.flatMap((field) => field.lines),
    '---',
  ].join('\n') + `\n${body}`;
  return { text };
}

// Moves cards out of the pre-1.5 vault folders and rewrites old cards as OKF.
function memMigrate() {
  const done = [];
  for (const dir of ['decisions', 'patterns', 'learnings', 'features']) {
    const from = p('memory', dir);
    if (!fs.existsSync(from)) continue;
    for (const file of fs.readdirSync(from).filter((f) => f.endsWith('.md') && !/^(readme|index)\.md$/i.test(f))) {
      const target = path.join(cardsDir(), file);
      if (!parseFrontmatter(read(path.join(from, file))) || fs.existsSync(target)) continue;
      fs.mkdirSync(cardsDir(), { recursive: true });
      fs.renameSync(path.join(from, file), target);
      done.push(`memory/${dir}/${file} moved to memory/cards/`);
    }
  }
  for (const card of loadCards().filter((c) => c.old)) {
    const { text, problem } = toOkf(card);
    if (problem) { done.push(`${card.file} left as it is, rewrite it by hand: cannot carry over ${problem}`); continue; }
    const renamed = card.id === path.basename(card.file, '.md') || !/^[\w.-]+$/.test(card.id) ? card.file : path.posix.join(path.posix.dirname(card.file), `${card.id}.md`);
    if (renamed !== card.file && fs.existsSync(p(renamed))) { done.push(`${card.file} skipped: ${renamed} exists`); continue; }
    fs.writeFileSync(p(card.file), text);
    if (renamed !== card.file) fs.renameSync(p(card.file), p(renamed));
    done.push(`${renamed} rewritten as OKF`);
  }
  return done.length ? done.join('\n') : 'Nothing to migrate.';
}

// ─── checks ──────────────────────────────────────────────────────────────────

// Identifies the exact working tree: HEAD, tracked changes (binary-safe) and untracked files.
// Returns null when git fails, so callers never cache or trust a partial key.
function treeKey() {
  const head = git(['rev-parse', 'HEAD']);
  const diff = git(['-c', 'core.quotePath=false', 'diff', 'HEAD', '--binary', '--no-ext-diff', '--no-textconv']);
  const untrackedRaw = git(['-c', 'core.quotePath=false', 'ls-files', '-z', '--others', '--exclude-standard']);
  if (head === null || diff === null || untrackedRaw === null) return null;
  const hash = crypto.createHash('sha1').update(head).update('\0').update(diff);
  for (const f of untrackedRaw.split('\0').filter(Boolean)) {
    if (outOfTime()) return null;
    hash.update(`\0${f}\0`);
    try { hash.update(fs.readFileSync(p(f))); } catch { hash.update('missing'); }
  }
  return hash.digest('hex');
}

// Untracked files git would add. Ignored files are left out; .agent-arche/.gitignore covers
// the runtime's own local state. Null when git fails.
function untrackedFiles() {
  const out = git(['-c', 'core.quotePath=false', 'ls-files', '-z', '--others', '--exclude-standard']);
  return out === null ? null : out.split('\0').filter(Boolean);
}

// Tracked changes only (staged or not). A push sends commits, so the gate needs none of these.
function trackedChanges() {
  const out = git(['status', '--porcelain=v1', '--untracked-files=no']);
  return out === null ? null : lines(out);
}

function runShell(command) {
  const env = { ...process.env, [OWN_FOLDER_RULE]: ownFolderRule };
  const res = spawnSync(command, { cwd: ROOT, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  return { ok: res.status === 0, output: `${res.stdout || ''}\n${res.stderr || ''}` };
}

function skippedNote() {
  return `agent-arche does not run the check commands of ${ROOT}, also not before a push, because the user has not allowed it. Only the user can: with "runCommandsIn": ["<this or a parent folder>"] in ${path.join(HOME, '.agent-arche', 'config.json')}.`;
}

function runCheck(full) {
  const cfg = config();
  const command = full ? cfg.checks.full || cfg.checks.fast : cfg.checks.fast;
  if (!command && cfg.skippedChecks) return { ok: true, skipped: true, message: `Nothing was run. ${skippedNote()}` };
  if (!command) return { ok: true, skipped: true, message: 'No checks configured (set checks in .agent-arche/config.json).' };
  const before = treeKey();
  const local = readJson(LOCAL_FILE(), {});
  const stampKey = full ? 'fullPassed' : 'fastPassed';
  const headBefore = git(['rev-parse', 'HEAD']);
  // An untracked file can make the check pass while the commit alone would fail, so the push
  // stamp needs none before the run (git-ignored files and files the run itself creates are fine).
  const untrackedBefore = untrackedFiles();
  const cleanBefore = (trackedChanges() || ['?']).length === 0 && untrackedBefore !== null && untrackedBefore.length === 0;
  // A cached full pass without a push stamp is rerun once the tree qualifies for one.
  const needsStamp = full && cleanBefore && local.pushPassedHead !== headBefore;
  const untrackedNote = (stamped) => (full && !stamped && untrackedBefore && untrackedBefore.length
    ? `\nNot counted for push: untracked files existed before the run (commit, ignore or remove them): ${untrackedBefore.slice(0, 5).join(', ')}`
    : '');
  if (before && local[stampKey] === before && !needsStamp) {
    return { ok: true, cached: true, message: `${command}: passed (unchanged since last run)${untrackedNote(local.pushPassedHead === headBefore)}` };
  }
  const res = runShell(command);
  if (res.ok) {
    // Stamp the tree as it is after the run, so check outputs (reports, coverage) do not
    // invalidate the stamp they just earned.
    const after = treeKey();
    const fresh = readJson(LOCAL_FILE(), {});
    if (after) {
      fresh[stampKey] = after;
      if (full) fresh.fastPassed = after;
    }
    // The push gate trusts only a full pass on a commit with nothing uncommitted around it.
    // Before 1.5.2 the stamp was `fullPassedHead` and could count untracked files; it is not read.
    const stamped = full && cleanBefore && (trackedChanges() || ['?']).length === 0 && git(['rev-parse', 'HEAD']) === headBefore;
    if (stamped) fresh.pushPassedHead = headBefore;
    writeJson(LOCAL_FILE(), fresh);
    return { ok: true, message: `${command}: passed${untrackedNote(stamped)}` };
  }
  return { ok: false, message: `${command} failed:\n${tail(res.output)}` };
}

// ─── deslop ──────────────────────────────────────────────────────────────────

function deslopState() {
  return (readJson(STATE_FILE(), {}).deslop) || { status: 'pending', baselineCommit: null, doneDirs: [] };
}

function saveDeslop(next) {
  const state = readJson(STATE_FILE(), {});
  state.deslop = { ...next, updatedAt: new Date().toISOString() };
  writeJson(STATE_FILE(), state);
}

const SOURCE_EXT = /\.(ts|tsx|js|jsx|cjs|mjs|py|go|rs|rb|java|kt|swift|cs|php|vue|svelte|astro|c|cc|cpp|h|hpp|scala|ex|exs|dart|lua|sh)$/i;
const SKIP_DIR = /(^|\/)(\.[^/]+|node_modules|dist|build|out|vendor|\.next|coverage|generated|__generated__|migrations)\//;

function sourceFiles(list) {
  return list.filter((f) => SOURCE_EXT.test(f) && !SKIP_DIR.test(f) && !/\.min\./.test(f));
}

function deslopUnits() {
  const units = new Map();
  for (const f of sourceFiles(trackedFiles())) {
    const parts = f.split('/');
    const unit = parts.length > 2 ? `${parts[0]}/${parts[1]}` : parts.length === 2 ? parts[0] : '.';
    if (!units.has(unit)) units.set(unit, []);
    units.get(unit).push(f);
  }
  return units;
}

function deslopStatus() {
  const s = deslopState();
  if (s.status === 'done') {
    const pending = deslopFilesAfterBaseline(s);
    return `done ${s.baselineCommit}; ${pending.length} changed source file(s) since then`;
  }
  const units = deslopUnits();
  const done = s.doneDirs || [];
  return `${done.length ? 'in-progress' : 'pending'}: ${done.length}/${units.size} directories cleaned`;
}

function deslopFilesAfterBaseline(s) {
  let ref = s.baselineCommit;
  if (ref && git(['merge-base', '--is-ancestor', ref, 'HEAD']) === null) {
    ref = git(['merge-base', ref, 'HEAD']);
  }
  return sourceFiles(changedSince(ref));
}

function deslopFiles() {
  const s = deslopState();
  if (s.status === 'done') {
    const files = deslopFilesAfterBaseline(s);
    return files.length
      ? `Changed since the last deslop (${s.baselineCommit}):\n${files.join('\n')}\nWhen clean, run: deslop mark --changed`
      : 'Nothing to clean: no source changes since the last deslop.';
  }
  const done = new Set(s.doneDirs || []);
  const next = [...deslopUnits()].find(([unit]) => !done.has(unit));
  if (!next) return 'Every directory is cleaned. Run: deslop mark --done';
  const [unit, files] = next;
  const shown = files.slice(0, 150);
  return `First pass, next directory: ${unit} (${files.length} files)\n${shown.join('\n')}${files.length > shown.length ? `\n… ${files.length - shown.length} more` : ''}\nWhen clean, run: deslop mark ${unit}`;
}

function deslopMark(arg) {
  const s = deslopState();
  const head = git(['rev-parse', '--short', 'HEAD']);
  if (arg === '--done' || arg === '--changed') {
    saveDeslop({ status: 'done', baselineCommit: head, doneDirs: [] });
    return `Deslop baseline set to ${head}. Commit .agent-arche/state.json with the cleanup.`;
  }
  if (!arg) return fail('usage: deslop mark <dir> | --done | --changed');
  const doneDirs = [...new Set([...(s.doneDirs || []), arg])];
  const units = deslopUnits();
  if ([...units.keys()].every((u) => doneDirs.includes(u))) {
    saveDeslop({ status: 'done', baselineCommit: head, doneDirs: [] });
    return `All ${units.size} directories cleaned. Baseline set to ${head}.`;
  }
  saveDeslop({ status: 'in-progress', baselineCommit: null, doneDirs });
  return `Marked ${arg}. ${doneDirs.length}/${units.size} directories cleaned.`;
}

// ─── hooks ───────────────────────────────────────────────────────────────────

function readStdin() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

function emit(obj) { process.stdout.write(JSON.stringify(obj)); }

function context(event, text) {
  if (!text) return emit({});
  return emit({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
}

function archeCmd() {
  if (!HOME) return `node .${PLATFORM}/arche/arche.cjs`;
  const plain = (file) => (process.platform === 'win32' ? file.replace(/\\/g, '/') : file);
  const needsCode = (text) => /[$`"\\!%]/.test(text);
  const encoded = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16)}`);
  const runtime = plain(path.join(HOME, `.${PLATFORM}`, 'arche', 'arche.cjs'));
  const project = plain(ROOT);
  const start = needsCode(runtime) ? `node -e "require(decodeURIComponent('${encoded(runtime)}')).main(process.argv.slice(1))" --` : `node "${runtime}"`;
  return `${start} --project "${needsCode(project) ? `uri:${encoded(project)}` : project}"`;
}

const STEPS = 'Every step re-sends the whole conversation, so take few, full steps: put independent searches, reads and edits in one step, read only the parts of large files you need, and run the checks once when the change is complete. Send the output of long checks to a file and search that file; never run a check again only to see more of its output.';
const TESTS = 'Every change in behaviour comes with a test that fails without it, in the nearest existing test file. Before finishing, compare the result with each point of the request.';
const LARGE_CHANGE = 'After a larger change the Stop hook asks for a second look, and the full test suites run once after it. So finish as soon as the code is complete and its own tests pass; do not run the full suites before that.';

const HOME_RULE = 'This is a home repo: agent-arche also follows the projects you change in other folders. Name the project folder in each command that changes one (`cd <folder> && ...`), so the hooks see it.';

function realPath(dir) {
  try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); }
}

function useHome() {
  HOME = readJson(path.join(INSTALL_ROOT, '.agent-arche', 'config.json'), {}).home === true ? realPath(INSTALL_ROOT) : null;
  if (HOME) ROOT = HOME;
}

function projectAt(target) {
  for (let dir = path.resolve(target); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return realPath(dir);
    if (path.dirname(dir) === dir) return null;
  }
}

function inProject(root, fn) {
  const before = ROOT;
  ROOT = root;
  try { return fn(); } finally { ROOT = before; }
}

const sessionDir = (session) => path.join(HOME, '.agent-arche', 'projects', `session-${shortHash(String(session || 'default'))}`);
const SESSION_FILE = (session) => (HOME ? path.join(sessionDir(session), `${shortHash(ROOT)}.json`) : LOCAL_FILE());

function sessionRoots(session) {
  if (!HOME) return [ROOT];
  let names = [];
  try { names = fs.readdirSync(sessionDir(session)).sort(); } catch { return [HOME]; }
  const roots = names.map((name) => readJson(path.join(sessionDir(session), name), {}).root);
  return [HOME, ...roots.filter((root) => root && root !== HOME && fs.existsSync(path.join(root, '.git')))];
}

function forgetOldProjects() {
  const dir = path.join(HOME || ROOT, '.agent-arche', 'projects');
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    if (Date.now() - fs.statSync(file).mtimeMs > LIMITS.projectDays * 86400000) fs.rmSync(file, { recursive: true, force: true });
  }
}

function skippedOnce(session) {
  if (!config().skippedChecks) return '';
  const told = SESSION_FILE(session).replace(/\.json$/, '.told');
  try {
    fs.mkdirSync(path.dirname(told), { recursive: true });
    fs.writeFileSync(told, '', { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') return '';
  }
  return skippedNote();
}

function followProject(session) {
  const start = startingPoint();
  const ready = Boolean(start?.base?.tree) && !outOfTime();
  const state = ready ? { root: ROOT, sessionStart: { [session]: start.key }, reviewBase: { [session]: start.base } } : { root: ROOT };
  const file = SESSION_FILE(session);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return {};
  }
  const manifest = readOwn(p('memory', 'manifest.md'));
  const incomplete = ready ? '' : `agent-arche could not take a full starting point of ${ROOT}, so this session gets no second look and no test guard there.`;
  return {
    warning: [incomplete, skippedOnce(session)].filter(Boolean).join('\n'),
    note: manifest ? `Memory of ${ROOT}:\n${manifest.trim().slice(0, LIMITS.manifestChars)}\nMore: \`${archeCmd()} mem query "<task>"\`.` : '',
  };
}

function followProjects(session, roots) {
  const fresh = [...roots].filter((root) => root !== HOME && inProject(root, () => !fs.existsSync(SESSION_FILE(session))));
  const results = [];
  within(LIMITS.followMs, () => {
    while (fresh.length && !outOfTime()) results.push(inProject(fresh.shift(), () => followProject(session)));
  });
  const late = fresh.length ? `agent-arche had no time to follow: ${fresh.join(', ')}. Name fewer project folders in one command before you change them.` : '';
  return {
    warning: [...results.map((result) => result.warning), late].filter(Boolean).join('\n'),
    note: results.map((result) => result.note).filter(Boolean).join('\n\n'),
  };
}

const READ_ONLY = /^(pwd|ls|dir|cat|head|tail|less|more|grep|rg|wc|stat|file|tree|which|echo|printf|test|\[|\[\[|true|false|exit|sleep|date|jq|diff|cut|nl|tr|basename|dirname|get-content|gc|get-childitem|gci|select-string|test-path|get-item|write-output|write-host)$/i;
const READ_ONLY_GIT = /^(status|log|diff|show|rev-parse|rev-list|ls-files|ls-tree|blame|grep|cat-file|merge-base|describe|shortlog|fetch|remote|config|tag|worktree|push)$/;
const COPY = /^(cp|copy|copy-item|cpi|rsync|scp|install|ln)$/i;
const CHANGE_DIR = /^(cd|chdir|pushd|set-location|sl|push-location)$/i;
const RETURN_DIR = /^(popd|pop-location)$/i;
const KEYWORD = /^(do|then|else|elif|if|while|until|!|\{|\}|done|fi|sudo|env|command|exec|time|nohup|doas|&)$/;
const INTERPRETER = /\b(python\d?|node|bash|sh|zsh|perl|ruby|pwsh|powershell)\b[^|;&]*$/;
const NO_FILE = /^(\/dev\/null|\$null|nul)$/i;

function shellTokens(segment) {
  const out = [];
  let word = null;
  let quote = null;
  const flush = () => { if (word !== null) out.push({ word }); word = null; };
  for (let i = 0; i < segment.length; i += 1) {
    const ch = segment[i];
    const escapes = ch === '\\' && quote !== "'" && (process.platform !== 'win32' || /["$`]/.test(segment[i + 1] || ''));
    if (escapes && i + 1 < segment.length) { word = (word ?? '') + segment[i + 1]; i += 1; }
    else if (quote) { if (ch === quote) quote = null; else word += ch; }
    else if (ch === '"' || ch === "'") { quote = ch; word = word ?? ''; }
    else if (/\s/.test(ch)) flush();
    else if ('<>()'.includes(ch)) {
      if (ch === '>' && /^\d$/.test(word || '')) word = null;
      flush();
      if (ch !== '>' || out[out.length - 1]?.op !== '>') out.push({ op: ch });
    } else word = (word ?? '') + ch;
  }
  flush();
  return out;
}

function withoutNotes(command) {
  return command.replace(/^(.*?)<<-?\s*(['"]?)(\w+)\2(.*)\n([\s\S]*?)\n\s*\3(?=\r?\n|$)/gm, (all, before, _quote, _mark, after) => (INTERPRETER.test(before) ? all : `${before}${after}`))
    .replace(/\d*>&\d/g, '').replace(/&>/g, '>');
}

function nativePath(word) {
  const text = word.replace(/^(.{2,}?):\/.*$/, '$1').replace(/^~(?=[\\/]|$)/, os.homedir());
  return process.platform === 'win32' ? text.replace(/^\/([a-z])(?=\/|$)/i, '$1:/') : text;
}

function expandWord(word, vars, dir) {
  const own = word.replace(/\$\{?PWD\}?(?!\w)/g, () => dir);
  const name = (/\$(?:\{(\w+)\}|(?:env:)?([A-Za-z_]\w*))/.exec(own) || []).slice(1).find(Boolean);
  if (!name) return { values: [own], known: !/\$[{(]|`/.test(own) };
  const values = vars[name] || (process.env[name] === undefined ? null : [process.env[name]]);
  if (!values) return { values: [own], known: false };
  const pattern = new RegExp(`\\$(?:\\{${name}\\}|(?:env:)?${name}(?!\\w))`, 'g');
  const all = values.map((value) => own.replace(pattern, () => value));
  return { values: all, known: all.every((value) => !/\$[A-Za-z_{(]|`/.test(value)) };
}

function placesOf(words, dir) {
  return words.flatMap((word) => [word, ...(word.includes('=') ? [word.slice(word.indexOf('=') + 1)] : [])])
    .filter((word) => word && word.length < 300 && !/[\n*?|]/.test(word))
    .map((word) => path.resolve(dir, nativePath(word)));
}

function gitCall(words, dir) {
  let where = dir;
  let clear = true;
  let i = 0;
  for (; i < words.length && words[i].startsWith('-'); i += 1) {
    if (/^--(git-dir|work-tree)/.test(words[i])) clear = false;
    if (words[i] === '-C') where = path.resolve(where, nativePath(words[i + 1] || '.'));
    if (/^(-C|-c|--git-dir|--work-tree|--namespace|--exec-path)$/.test(words[i])) i += 1;
  }
  return { where, clear, sub: words[i] || '', args: words.slice(i + 1) };
}

function gitOutputs({ sub, args }) {
  if (/^(bundle|init)$/.test(sub)) return args;
  const short = /^(archive|format-patch)$/.test(sub);
  return args.flatMap((arg, i) => {
    if (/^--output(-directory)?$/.test(arg) || (short && arg === '-o')) return args[i + 1] ? [args[i + 1]] : [];
    if (/^--(output|output-directory|prefix)=/.test(arg)) return [arg.slice(arg.indexOf('=') + 1)];
    return short && /^-o./.test(arg) ? [arg.slice(2)] : [];
  });
}

function copyTarget(name, args) {
  const named = args.findIndex((arg) => /^(-t|--target-directory|-destination)$/i.test(arg));
  if (named >= 0) return args[named + 1];
  const joined = args.find((arg) => arg.startsWith('--target-directory='));
  if (joined) return joined.slice(joined.indexOf('=') + 1);
  const moves = args.includes('--remove-source-files') || (/item|cpi/i.test(name) && args.some((arg) => /^-(filter|include|exclude|tosession|fromsession|credential)$/i.test(arg)));
  const plain = args.filter((arg) => !arg.startsWith('-'));
  return !moves && plain.length > 1 ? plain[plain.length - 1] : undefined;
}

function onlyReads(name, args) {
  if (/^sed$/i.test(name)) return !args.some((arg) => /^-[a-z]*i|^--in-place/i.test(arg));
  if (/^find$/i.test(name)) return !args.some((arg) => /^-(delete|exec|execdir|ok|okdir|fprint|fprintf|fls)/.test(arg));
  if (/^sort$/i.test(name)) return !args.some((arg) => /^-[a-z]*o|^--output/.test(arg));
  if (/^uniq$/i.test(name)) return args.filter((arg) => !arg.startsWith('-')).length < 2;
  if (/^tree$/i.test(name)) return !args.includes('-o');
  return READ_ONLY.test(name);
}

function commandEffects(command, cwd) {
  const vars = {};
  const writes = new Set();
  const mentioned = new Set([cwd]);
  const pushes = [];
  const left = [];
  const outer = [];
  let dir = cwd;
  let dirKnown = true;
  let unclearWrite = false;
  let unclearPush = false;
  const add = (set, places) => places.forEach((place) => { if (set.size < LIMITS.commandPlaces) set.add(place); });
  for (const segment of splitCommands(withoutNotes(command).replace(/\$\(pwd(?: -W)?\)/g, '$PWD'))) {
    const tokens = shellTokens(segment);
    tokens.filter(({ op }) => op === '(').forEach(() => outer.push({ dir, dirKnown }));
    const hidden = /\$\(|`/.test(segment);
    const expanded = tokens.filter(({ word }) => word !== undefined).map(({ word }) => expandWord(word, vars, dir));
    add(mentioned, placesOf(expanded.flatMap(({ values }) => values), dir));
    tokens.forEach(({ op }, i) => {
      const target = op === '>' && tokens[i + 1]?.word;
      if (!target || NO_FILE.test(target)) return;
      const { values, known } = expandWord(target, vars, dir);
      add(writes, placesOf(values, dir));
      if (!known || !dirKnown) unclearWrite = true;
    });
    const plain = tokens.filter(({ word }, i) => word !== undefined && !['<', '>'].includes(tokens[i - 1]?.op)).map(({ word }) => word);
    while (plain.length && (KEYWORD.test(plain[0]) || /^[A-Za-z_]\w*=/.test(plain[0]) || /^(timeout|nice)$/.test(plain[0]))) {
      const first = plain.shift();
      const set = /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(first);
      if (set) {
        const { values, known } = expandWord(set[2], vars, dir);
        if (known && !hidden) vars[set[1]] = values; else delete vars[set[1]];
        if (/^GIT_(DIR|WORK_TREE)$/.test(set[1])) unclearPush = true;
      } else while (plain.length && (/^-/.test(plain[0]) || (/^(timeout|nice)$/.test(first) && /^\d/.test(plain[0])))) plain.shift();
    }
    if (/^\$\w+$/.test(plain[0] || '') && plain[1] === '=' && plain.length === 3) vars[plain[0].slice(1)] = expandWord(plain[2], vars, dir).values;
    else if (plain[0] === 'for' && plain[2] === 'in') {
      const values = plain.slice(3).map((word) => expandWord(word, vars, dir));
      if (!hidden && values.every(({ known }) => known)) vars[plain[1]] = values.flatMap((item) => item.values);
    } else if (plain.length) {
      const name = path.basename(plain[0]).replace(/\.exe$/i, '').replace(/^(git|gh)$/i, (own) => own.toLowerCase());
      const args = plain.slice(1).map((word) => expandWord(word, vars, dir));
      const known = args.every((arg) => arg.known) && !hidden;
      const variants = Array.from({ length: Math.max(1, ...args.map(({ values }) => values.length)) }, (_, i) => args.map(({ values }) => values[i] ?? values[0]));
      if (CHANGE_DIR.test(name)) {
        const target = variants[0].filter((arg) => !/^(-[a-z]+|\/d)$/i.test(arg))[0];
        if (/^push/i.test(name)) left.push({ dir, dirKnown });
        if (known && target && target !== '-' && variants.length === 1) {
          const next = path.resolve(dir, nativePath(target));
          dirKnown = dirKnown || path.isAbsolute(nativePath(target));
          dir = next;
        } else dirKnown = false;
      } else if (RETURN_DIR.test(name)) {
        ({ dir, dirKnown } = left.pop() || { dir, dirKnown: false });
      } else {
        for (const list of variants) {
          if (name === 'git') {
            const call = gitCall(list, dir);
            const clear = call.clear && dirKnown && (known || args.slice(0, list.indexOf(call.sub)).every((arg) => arg.known));
            const outputs = gitOutputs(call);
            if (call.sub === 'push') { pushes.push(call.where); if (!clear) unclearPush = true; }
            add(writes, placesOf(outputs, call.where));
            if (outputs.length && !clear) unclearWrite = true;
            if (call.sub === 'clone') add(writes, placesOf([call.args.filter((arg) => !arg.startsWith('-')).slice(1).pop() || '.'], call.where));
            else if (!READ_ONLY_GIT.test(call.sub) || hidden) { add(writes, [call.where]); if (!clear) unclearWrite = true; }
          } else if (name === 'gh' && /^pr$/.test(list[0] || '') && list[1] === 'create') {
            pushes.push(dir);
            if (!dirKnown) unclearPush = true;
          } else if (hidden || !onlyReads(name, list)) {
            const target = COPY.test(name) && !hidden ? copyTarget(name, list) : undefined;
            add(writes, target ? placesOf([target], dir) : [dir, ...placesOf(list, dir)]);
            if (!known || !dirKnown) unclearWrite = true;
          }
        }
      }
    }
    tokens.filter(({ op }) => op === ')').forEach(() => { ({ dir, dirKnown } = outer.pop() || { dir, dirKnown }); });
  }
  return { writes: [...(unclearWrite ? new Set([...writes, ...mentioned]) : writes)], pushes, unclearPush, mentioned: [...mentioned] };
}

const ROUTING = {
  claude: 'Delegate to subagents only when it saves main context: Explore for wide searches or reading many files; test-runner for test/build runs with long output; reviewer for diff-review or thermo-nuclear-code-quality-review in a fresh context. Do short lookups and all implementation yourself. Run independent subagents in parallel.',
  codex: 'Spawn subagents only when it saves main context: explorer for wide searches or reading many files; test-runner for test/build runs with long output; reviewer for diff-review or thermo-nuclear-code-quality-review in a fresh context. Do short lookups and all implementation yourself.',
};

const isLink = (file) => fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

function startingPoint() {
  const key = treeKey();
  if (!key) return null;
  const head = git(['rev-parse', '--short', 'HEAD']);
  const base = head && { head, tree: snapshot(), dirtyTests: savedVersions(workingTreeFiles().filter((f) => TEST_FILE.test(f) && !isLink(p(f)))), askedTests: '' };
  return { key, base };
}

function rememberSessionStart(input) {
  const session = input.session_id;
  if (!session || !fs.existsSync(p('.git'))) return;
  const { state: local, broken } = readState(SESSION_FILE(session));
  if (broken) return;
  const starts = local.sessionStart || {};
  if (starts[session]) return;
  const start = startingPoint();
  if (!start) return;
  local.sessionStart = Object.fromEntries([...Object.entries(starts).slice(-9), [session, start.key]]);
  if (HOME) local.root = ROOT;
  if (start.base) local.reviewBase = Object.fromEntries([...Object.entries(local.reviewBase || {}).slice(-9), [session, start.base]]);
  writeJson(SESSION_FILE(session), local);
}

function hookSessionStart(input) {
  forgetOldProjects();
  rememberSessionStart(input);
  const out = [STEPS, TESTS];
  if (fs.existsSync(path.join(__dirname, '..', 'agents'))) out.push(ROUTING[PLATFORM]);
  const cfg = config();
  if (cfg.secondLookLines > 0) out.push(LARGE_CHANGE);
  if (cfg.checks.fast || cfg.checks.full) {
    out.push(`Before saying work is done, \`${archeCmd()} check\` must pass (the Stop hook enforces it).`);
  }
  const manifest = read(p('memory', 'manifest.md'));
  if (manifest) {
    out.push(`Project memory (memory/manifest.md):\n${manifest.trim().slice(0, LIMITS.manifestChars)}`);
    out.push(`More memory: \`${archeCmd()} mem query "<task>"\`, then \`mem show <ID>\`. Write a card (\`mem add\`) only for a durable decision, constraint, reusable pattern or recurring gotcha that the code does not show.`);
    const local = readJson(LOCAL_FILE(), {});
    const stale = new Set([...(local.suspectCards || []), ...loadCards().filter(isExpired).map((c) => c.id)]);
    if (stale.size) out.push(`${stale.size} memory card(s) need re-checking: ${[...stale].slice(0, 8).join(', ')}.`);
  }
  const handoff = p('.agent-arche', 'handoff.md');
  if (fs.existsSync(handoff)) {
    const age = (Date.now() - fs.statSync(handoff).mtimeMs) / 86400000;
    if (age <= LIMITS.handoffDays) out.push('A handoff from an earlier session is at .agent-arche/handoff.md; read it if the task continues that work.');
  }
  if (HOME) out.push(HOME_RULE);
  else if (fs.existsSync(path.join(__dirname, '..', 'skills', 'deslop')) || fs.existsSync(p('.agents', 'skills', 'deslop'))) {
    const s = deslopState();
    if (s.status !== 'done') out.push('The first deslop pass of this repo is not finished; offer to run the deslop skill when the user has no urgent task.');
  }
  context('SessionStart', out.join('\n'));
}

function allowNextLook(session) {
  const local = readJson(SESSION_FILE(session), {});
  const base = (local.reviewBase || {})[session];
  if (!base?.looked) return;
  local.reviewBase[session] = { ...base, looked: false, tree: snapshot() || base.tree };
  writeJson(SESSION_FILE(session), local);
}

function hookPrompt(input) {
  // Sessions resumed or started before the hooks existed get their baseline on the first prompt.
  rememberSessionStart(input);
  const prompt = String(input.prompt || '');
  const roots = sessionRoots(input.session_id);
  if (!prompt.startsWith('<task-notification>')) roots.forEach((root) => inProject(root, () => allowNextLook(input.session_id)));
  if (prompt.length < 12 || prompt.startsWith('/')) return emit({});
  const files = filesInText(prompt);
  const found = roots.map((root) => inProject(root, () => {
    const hits = rank(loadCards(), prompt, files)
      .filter((h) => h.pathHit || (h.matched >= 2 && h.coverage >= 0.34))
      .slice(0, LIMITS.promptHits);
    return hits.length ? `Possibly relevant project memory (read with \`${archeCmd()} mem show <ID>\` if needed):\n${hits.map((h) => label(h.card)).join('\n')}` : '';
  })).filter(Boolean);
  context('UserPromptSubmit', found.join('\n'));
}

// ─── command safety ──────────────────────────────────────────────────────────
// Commands are split into simple commands and each is judged on its own words, so a commit
// message that mentions "drop database" or a path containing "/s" is not mistaken for an action.

function splitCommands(command) {
  const out = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    if (quote) {
      if (ch === quote) quote = null;
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === ';' || ch === '\n' || ch === '&' || ch === '|') {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function words(segment) {
  const out = [];
  for (const m of segment.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

// Drops leading env assignments and wrappers (sudo, env, command, exec, time, nohup).
function commandWords(segment) {
  const w = words(segment);
  while (w.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]) || /^(sudo|env|command|exec|time|nohup|doas)$/i.test(w[0]))) {
    w.shift();
    while (w.length && /^-/.test(w[0])) w.shift();
  }
  return w;
}

const NARRATING = /^(git|echo|printf|write-host|write-output|gh|glab)$/i;
const UNIX_ROOT = /^(?:\/|\/\*|~|~\/|~\/\*|\$HOME|\$HOME\/|\$HOME\/\*|\$\{HOME\}\/?\*?)$/;
const WIN_ROOT = /^(?:[a-z]:\\?\*?|[a-z]:\/\*?|\\\\[^\\]+\\[^\\]+\\?\*?)$/i;

function destructiveReason(segment) {
  const w = commandWords(segment);
  const cmd = (w[0] || '').toLowerCase().replace(/\.exe$/, '');
  const args = w.slice(1);
  const lower = args.map((a) => a.toLowerCase());
  const shortFlags = lower.filter((a) => /^-[a-z]+$/.test(a)).join('');
  if (cmd === 'rm') {
    const recursive = /r/.test(shortFlags) || lower.includes('--recursive') || lower.includes('-recurse');
    const targets = args.filter((a) => !a.startsWith('-'));
    if (recursive && targets.some((t) => UNIX_ROOT.test(t) || WIN_ROOT.test(t))) return 'recursive deletion of a filesystem root or home directory';
  }
  if (['remove-item', 'ri', 'del', 'erase', 'rd', 'rmdir', 'rm'].includes(cmd)) {
    const recursive = lower.some((a) => /^-r(ecurse)?$/.test(a) || a === '/s');
    const targets = args.filter((a) => !/^[-/]/.test(a) || /^\/\*?$/.test(a));
    if (recursive && targets.some((t) => WIN_ROOT.test(t))) return 'recursive deletion of a Windows drive or share root';
  }
  if (/^mkfs(\.\w+)?$/.test(cmd) || (cmd === 'dd' && lower.some((a) => a.startsWith('of=/dev/')))) return 'formatting or overwriting a block device';
  if (cmd === 'chmod' && lower.includes('777') && args.some((a) => a === '/')) return 'world-writable permissions on a filesystem root';
  if (cmd === 'git' && lower.includes('push')) {
    const after = lower.slice(lower.indexOf('push') + 1);
    const force = after.some((a) => a === '--force' || a === '-f' || (/^-[a-z]+$/.test(a) && a.includes('f')) || (/^\+[^\s]/.test(a)));
    if (force) return 'force-pushing (use --force-with-lease if it is really needed, and ask first)';
  }
  if (cmd === 'docker' || cmd === 'docker-compose') {
    const s = lower.join(' ');
    if (/\bvolume\s+(rm|prune)\b/.test(s) || (/\bsystem\s+prune\b/.test(s) && /--volumes\b/.test(s))
      || (/\bdown\b/.test(s) && (lower.includes('-v') || lower.includes('--volumes')))) return 'removing Docker volumes';
  }
  if (!NARRATING.test(cmd) && /\bdrop\s+(database|schema)\b/i.test(segment)) return 'dropping a database or schema';
  return null;
}

const PIPE_EXEC = /\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^|\r\n]*\|\s*(?:sudo(?:\s+-\S+)*\s+)?(?:bash|sh|zsh|dash|pwsh|powershell|iex|invoke-expression)\b/i;
const SECRET_FILE = /(?:^|[\s"'=:\/\\])\.env(?:\.(?!example\b|sample\b|template\b|dist\b)[\w.-]+)?(?=$|[\s"'|;&)])/i;
const READERS = /^(cat|type|less|more|head|tail|bat|gc|get-content|nl|strings|xxd|od|base64|sed|awk|grep|rg|cut|sort|uniq|diff|cp|copy|scp|curl)$/i;
const PUSH_CMD = /\bgit(?:\.exe)?\b(?:\s+(?:-[cC]|--git-dir|--work-tree|--namespace|--exec-path)\s+(?:"[^"]*"|'[^']*'|\S+)|\s+--?[a-z][\w-]*(?:=(?:"[^"]*"|'[^']*'|\S+))?)*\s+push\b|\bgh\s+pr\s+create\b/i;

function destructive(command) {
  if (PIPE_EXEC.test(command)) return 'download-and-execute pipeline';
  for (const segment of splitCommands(command)) {
    const reason = destructiveReason(segment);
    if (reason) return reason;
  }
  return null;
}

function readsSecret(command) {
  if (/\bgit\s+show\s+\S*:(?:\S*\/)?\.env(?!\.(example|sample|template|dist)\b)/i.test(command)) return true;
  return splitCommands(command).some((segment) => {
    const w = commandWords(segment);
    if (!READERS.test(w[0] || '')) return false;
    // cp/copy only leak when the .env is the source (first non-flag argument).
    if (/^(cp|copy|scp)$/i.test(w[0])) return SECRET_FILE.test(` ${w.slice(1).filter((a) => !a.startsWith('-'))[0] || ''}`);
    return w.slice(1).some((a) => SECRET_FILE.test(` ${a}`));
  });
}

function deny(reason) {
  emit({
    systemMessage: `agent-arche blocked: ${reason}`,
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  });
}

const SHELL_TOOL = /^(Bash|PowerShell|shell|exec_command|local_shell|unified_exec)$/i;

function pushProblem() {
  if (!config().checks.full) return null;
  const changes = trackedChanges();
  if (outOfTime()) return 'git took too long to answer, so the push gate could not check this project. Try again.';
  if (changes === null || changes.length) return 'uncommitted changes. Commit or stash them, then run the full check, so the gate checks exactly what is pushed.';
  if (readJson(LOCAL_FILE(), {}).pushPassedHead === git(['rev-parse', 'HEAD'])) return null;
  return `the local CI gate has not passed on this commit. Run \`${archeCmd()} check --full\` and fix every failure first.`;
}

function lostState(session) {
  if (!HOME) return readState(LOCAL_FILE()).broken ? LOCAL_FILE() : null;
  let names;
  try { names = fs.readdirSync(sessionDir(session)); } catch (error) { return error.code === 'ENOENT' ? null : sessionDir(session); }
  const files = names.filter((name) => name.endsWith('.json')).map((name) => path.join(sessionDir(session), name));
  return files.find((file) => { const { state, broken } = readState(file); return broken || !state.root; }) || null;
}

function startOfBranch(session, known) {
  const current = git(['rev-parse', '--verify', '--quiet', 'HEAD']);
  const base = current && baseRef();
  const onlyLocal = !base || (!base.startsWith('origin/') && git(['rev-parse', base]) === current);
  const head = (!onlyLocal && git(['merge-base', 'HEAD', base])) || git(['hash-object', '-t', 'tree', '-w', '--stdin'], { input: '' });
  const tree = head && git(['rev-parse', `${head}^{tree}`]);
  if (!tree) return null;
  const start = { head, dirtyTests: {}, askedTests: '', ...known, tree };
  const { state } = readState(SESSION_FILE(session));
  writeJson(SESSION_FILE(session), { ...state, reviewBase: { ...state.reviewBase, [session]: start } });
  return start;
}

function handoverProblem(session) {
  const lost = lostState(session);
  if (lost) return `Nothing was run. agent-arche cannot read its own state in ${lost}, so it is not known whether the work was reviewed. Try again; if it stays like this, tell the user.`;
  for (const root of sessionRoots(session)) {
    const problem = inProject(root, () => {
      const { state } = readState(SESSION_FILE(session));
      const known = (state.reviewBase || {})[session];
      if (!fs.existsSync(p('.git'))) return null;
      const base = known?.tree ? known : startOfBranch(session, known);
      if (!base) return `The state of ${root} could not be read, so it is not known whether its work was reviewed. Try again; if it stays like this, tell the user.`;
      const due = (base.pending || []).find(({ before, after }) => !fs.existsSync(lookFile(before, after)));
      const question = due ? secondLook(due.before, due.after, due.count) : reviewQuestion(session);
      if (question) return `The work in ${root} gets its second look before it is handed over; do this, then run the command again.\n${question}`;
      return outOfTime() || unreadable(base) ? `The state of ${root} could not be read, so it is not known whether its work was reviewed. Try again; if it stays like this, tell the user.` : null;
    });
    if (problem) return `Nothing was run. ${problem}`;
  }
  return null;
}

function unreadable(base) {
  return config().secondLookLines > 0 && !base.looked && snapshot() === null;
}

function handsOver(command) {
  return !process.env.ARCHE_REVIEWER && handoverMarks().some((mark) => command.includes(mark));
}

const isPush = (command, effects) => PUSH_CMD.test(command) || effects.pushes?.length > 0;
const NOT_GATED = 'not gated';

function toolFolder(input) {
  const own = input.tool_input && (input.tool_input.workdir || input.tool_input.cwd);
  return path.resolve(input.cwd || (QUICK_HOOK ? process.cwd() : ROOT), own ? nativePath(String(own)) : '.');
}

function toolCommand(input) {
  return SHELL_TOOL.test(String(input.tool_name || '')) ? String((input.tool_input && (input.tool_input.command || input.tool_input.cmd)) || '') : '';
}

function pushAnswer(command, effects) {
  if (HOME && effects.unclearPush) return 'agent-arche cannot tell which project this pushes. Name the folder in the command itself: `git -C <folder> push`.';
  const dirs = effects.pushes.length ? effects.pushes : effects.mentioned;
  const targets = HOME ? [...new Set(dirs.map(projectAt).filter(Boolean))] : [ROOT];
  for (const root of targets) {
    const problem = inProject(root, pushProblem);
    if (problem) return targets.length > 1 ? `in ${root}: ${problem}` : problem;
  }
  return null;
}

function projectsAnswer(input) {
  const command = toolCommand(input);
  const cwd = toolFolder(input);
  const effects = command ? commandEffects(command, cwd) : { writes: editedFiles(input).map((file) => path.resolve(cwd, nativePath(file))) };
  const pushing = isPush(command, effects);
  const handing = handsOver(command);
  if (!pushing && !handing) fs.writeSync(2, NOT_GATED);
  const problem = (pushing && within(LIMITS.gateMs, () => pushAnswer(command, effects)))
    || (handing && within(LIMITS.gateMs, () => handoverProblem(String(input.session_id || 'default'))));
  if (problem) return deny(problem);
  if (!HOME || !input.session_id || process.env.ARCHE_REVIEWER) return emit({});
  const followed = followProjects(input.session_id, new Set(effects.writes.map(projectAt).filter(Boolean)));
  const pushed = pushing ? [...new Set((effects.pushes || []).map(projectAt).filter(Boolean))] : [];
  const skipped = pushed.map((root) => inProject(root, () => skippedOnce(input.session_id)));
  return tell({ ...followed, warning: [followed.warning, ...skipped].filter(Boolean).join('\n') });
}

function hookPreTool(input) {
  const command = toolCommand(input);
  const shell = SHELL_TOOL.test(String(input.tool_name || ''));
  if (shell) {
    const reason = destructive(command);
    if (reason) return deny(`${reason}. Use a narrower, reversible command, or ask the user to run it.`);
    if (readsSecret(command)) return deny('reading a .env file. Secrets stay out of the context; read .env.example instead.');
  }
  const effects = shell ? commandEffects(command, toolFolder(input)) : { writes: editedFiles(input) };
  if (!effects.writes.length && !isPush(command, effects)) return emit({});
  const run = spawnSync(process.execPath, [__filename, 'hook', 'pre-tool-projects'], { input: JSON.stringify(input), encoding: 'utf8', timeout: LIMITS.toolHookMs, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 });
  if (run.status === 0 && run.stdout) return process.stdout.write(run.stdout);
  const problem = `agent-arche could not read the projects of this command (${run.error?.code === 'ETIMEDOUT' ? 'it took too long' : tail((run.stderr || '').replace(NOT_GATED, ''), 1) || 'no answer'})`;
  return !(run.stderr || '').startsWith(NOT_GATED) ? deny(`${problem}, so it was not run. Try again.`) : tell({ warning: `${problem}, so changes it makes may get no second look.` });
}

function tell({ note, warning }) {
  const text = PLATFORM === 'claude' ? [warning, note].filter(Boolean).join('\n\n') : '';
  return emit({
    ...(warning && { systemMessage: warning }),
    ...(text && { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: text } }),
  });
}

// Claude edit tools carry file_path; a Codex apply_patch carries the patch text.
function editedFiles(input) {
  const ti = input.tool_input || {};
  const direct = ti.file_path || ti.path || ti.notebook_path;
  if (direct) return [direct];
  const patch = typeof ti === 'string' ? ti : String(ti.input || ti.patch || ti.command || '');
  return [...patch.matchAll(/^\*\*\* (?:(?:Update|Add|Delete) File|Move to): (.+)$/gm)].map((m) => m[1].trim());
}

function lintFailure(file) {
  const command = config().checks.file;
  if (!command) return null;
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  if (rel.startsWith('..') || !/^[\w./@+-]+$/.test(rel) || !SOURCE_EXT.test(rel) || !fs.existsSync(p(rel))) return null;
  const res = runShell(command.replaceAll('{file}', rel));
  return res.ok ? null : `${rel}:\n${tail(res.output, 20)}`;
}

function hookPostEdit(input) {
  const failures = editedFiles(input).map((file) => {
    const full = path.resolve(HOME ? toolFolder(input) : ROOT, file);
    return inProject((HOME && projectAt(full)) || ROOT, () => lintFailure(HOME ? path.join(realPath(path.dirname(full)), path.basename(full)) : full));
  }).filter(Boolean);
  if (!failures.length) return emit({});
  const reason = `Lint/format failed. Fix before continuing:\n${failures.join('\n')}`;
  return emit({ decision: 'block', reason, hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: reason } });
}

// ─── review before finishing ─────────────────────────────────────────────────

const TEST_FILE = /(?:(?:^|\/)(?:tests?|__tests__|specs?)\/.*|[._-](?:test|spec|integration|e2e)|(?:^|\/)test_[^/]*)\.(?:ts|tsx|js|jsx|cjs|mjs|py|go|rs|rb|java|kt|swift|cs|php|vue|svelte)$/i;
const shellSafe = (object) => (/^[\w./:@+-]+$/.test(object) ? object : git(['rev-parse', object]));
const NOT_A_CHECK = /^(?:$|[{}()[\];,]+$|\/\/|\/?\*|#|import\b|from\b|(?:const|let|var)\b.*\brequire\()/;

// Source lines added or removed since a commit, with new files counted in full.
function snapshot() {
  const index = path.join(os.tmpdir(), `arche-index-${process.pid}`);
  const env = { ...process.env, GIT_INDEX_FILE: index };
  try {
    const current = path.resolve(ROOT, git(['rev-parse', '--git-path', 'index']) || '');
    if (fs.existsSync(current)) fs.copyFileSync(current, index);
    const edited = git(['ls-files', '-z', '--modified', '--deleted', '--others', '--exclude-standard']);
    if (edited === null) return null;
    const input = [...new Set(sourceFiles(edited.split('\0')))].join('\0');
    const added = !input || git(['add', '--all', '--pathspec-from-file=-', '--pathspec-file-nul'], { env: { ...env, GIT_LITERAL_PATHSPECS: '1' }, input }) !== null;
    return added ? git(['write-tree'], { env }) : null;
  } catch {
    return null;
  } finally {
    if (fs.existsSync(index)) fs.rmSync(index, { force: true });
  }
}

function linesBetween(before, after) {
  if (!before || !after) return 0;
  return lines(git(['diff', '--numstat', '--no-ext-diff', before, after])).map((l) => l.split('\t'))
    .filter(([, , f]) => SOURCE_EXT.test(f)).reduce((n, [add, del]) => n + (Number(add) || 0) + (Number(del) || 0), 0);
}

// Keeps today's content of uncommitted files in the Git object store: file -> blob, null when deleted.
function savedVersions(files) {
  return Object.fromEntries(files.map((f) => [f, fs.existsSync(p(f)) ? git(['hash-object', '-w', '--', f]) : null]));
}

// Lines of existing tests that are gone since the session started. A line that only moved or was indented is kept.
function droppedChecks(base) {
  const diff = git(['-c', 'core.quotePath=false', 'diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', base.head]) || '';
  const dropped = diff.split(/^diff --git /m).slice(1).flatMap((part) => {
    const file = (/^--- a\/(.+?)\t?$/m.exec(part) || [])[1];
    return file && TEST_FILE.test(file) && !(file in base.dirtyTests) ? droppedLines(part, file, `${base.head}:${file}`) : [];
  });
  for (const [file, blob] of Object.entries(base.dirtyTests)) {
    if (!blob) continue;
    const now = fs.existsSync(p(file)) ? git(['hash-object', '-w', '--', file]) : git(['hash-object', '-w', '--stdin'], { input: '' });
    if (now && now !== blob) dropped.push(...droppedLines(git(['diff', '--unified=0', '--no-color', '--no-ext-diff', blob, now]) || '', file, blob));
  }
  return dropped;
}

function droppedLines(part, file, old) {
  const dropped = [];
  const body = part.slice(part.indexOf('\n@@') + 1).split('\n');
  const added = new Set(body.filter((l) => l.startsWith('+')).map((l) => l.slice(1).trim()));
  let line = 0;
  for (const l of body) {
    const hunk = /^@@ -(\d+)/.exec(l);
    if (hunk) line = Number(hunk[1]);
    else if (l.startsWith('-')) {
      const text = l.slice(1).trim();
      if (!NOT_A_CHECK.test(text) && !added.has(text)) dropped.push({ old, text: `${file}:${line} ${text.slice(0, 140)}` });
      line += 1;
    }
  }
  return dropped;
}

const REVIEWER = {
  claude: { name: 'Codex', command: 'codex exec -s workspace-write -m gpt-6.2-sol --effort medium --ephemeral -', env: /^(CODEX_HOME|CODEX_API_KEY|OPENAI_API_KEY|OPENAI_BASE_URL)$/i },
  codex: { name: 'Claude', command: 'claude -p --model claude-opus-5-5 --effort medium --setting-sources user --permission-mode acceptEdits', env: /^(ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN|ANTHROPIC_BASE_URL|CLAUDE_CONFIG_DIR|CLAUDE_CODE_GIT_BASH_PATH|CLAUDE_CODE_OAUTH_TOKEN)$/i },
}[PLATFORM];
const SYSTEM_ENV = /^(PATH|PATHEXT|HOME|HOMEDRIVE|HOMEPATH|USER|USERNAME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES.*|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|OS|PROCESSOR_ARCHITECTURE|NUMBER_OF_PROCESSORS|SHELL|TERM|LANG|LC_.*|TZ|TEMP|TMP|TMPDIR|XDG_.*|HTTPS?_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS|SSL_CERT_FILE)$/i;
const REVIEW_DONE = 'REVIEW DONE';
const OWN_REVIEWER = PLATFORM === 'claude' ? 'one fresh subagent (Agent tool, `general-purpose`, model: "opus", run_in_background: false)' : 'one fresh agent';

function lookTask(before, after, requests, fixes) {
  return [
    `You review work in ${HOME ? `the repository ${ROOT}; run every command there` : 'this repository'}. Another agent wrote it and you have not seen it before.`,
    fixes ? 'These findings were fixed after a first review. Only try to break the fixes and what they touch:' : 'The user\'s requests, word for word:',
    `<text>\n${requests.trim()}\n</text>`,
    `Read \`git diff ${before} ${after}\`, which is this work, and the changed files it leaves out, such as SQL or settings files (\`git status\`), then the code around them, several files per step.`,
    ...(fixes ? [] : ['Go through the requests sentence by sentence and report each point that is missing or only partly done. Follow every new or changed value, field and rule to each place that stores, checks, sends or shows it, database constraints and migrations included.']),
    'Try to break it: two people at once, retries, late or repeated calls, expired sessions and deadlines, deleted and restored records, every role, ids that belong to someone else.',
    'For each problem write a small test that states the right behaviour and fails now, all in one new test file next to the existing tests. Run that file with the project\'s own test command when you can. If you cannot, for example because the database or Docker is out of reach, say so and leave the tests: the other agent runs them. Leave the full suites, lint and type checks out.',
    'Report each problem with file:line, the steps and its test, and whether you ran it. No style remarks. Do not change the work itself. Keep only tests for problems in your file, and name the file.',
    `Write "${REVIEW_DONE}" on a line of its own only if you read the work and checked it. If you could not, say why and leave that line out.`,
  ].join('\n');
}

const lookFile = (before, after) => path.join(HOME || ROOT, '.agent-arche', 'projects', `look-${shortHash([ROOT, before, after].join(' '))}.json`);

const handoverMarks = () => inProject(HOME || ROOT, () => config().reviewBefore.filter(Boolean));
const isDone = (report) => lines(report).some((line) => line.trim() === REVIEW_DONE);

function markLook(before, after) {
  if (handoverMarks().length) writeJson(lookFile(before, after), { root: ROOT, before, after });
}

function recordLook(before, after) {
  if (!isDone(fs.readFileSync(0, 'utf8'))) return fail(`this is not a finished review: the report has no line "${REVIEW_DONE}"`);
  markLook(before, after);
  return process.stdout.write('Review recorded.\n');
}

function look(before, after, option) {
  const fixes = option === '--fixes';
  if (process.env.ARCHE_REVIEWER) return fail('a reviewer does not start another review');
  if (![before, after].every((tree) => /^[0-9a-f]{40,64}$/.test(tree || ''))) return fail(HELP);
  if (option === '--done') return recordLook(before, after);
  const fixed = fixes ? snapshot() : null;
  if (fixes && !fixed) return fail('could not take a snapshot of the fixes with git, so there is nothing to review');
  const task = fixes ? lookTask(after, fixed, fs.readFileSync(0, 'utf8'), true) : lookTask(before, after, fs.readFileSync(0, 'utf8'), false);
  const record = handoverMarks().length && !fixes ? `Then pass its whole report on standard input to \`${archeCmd()} look ${before} ${after} --done\`, which records the review. ` : '';
  if (!config().crossReview) return process.stdout.write(`${record}Give this task to ${OWN_REVIEWER}:\n\n${task}\n`);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => SYSTEM_ENV.test(name) || REVIEWER.env.test(name)));
  const run = spawnSync(REVIEWER.command, { cwd: ROOT, shell: true, encoding: 'utf8', input: task, maxBuffer: 64 * 1024 * 1024, timeout: LIMITS.lookMinutes * 60_000, env: { ...env, ARCHE_REVIEWER: '1', [OWN_FOLDER_RULE]: '1' } });
  const report = (run.stdout || '').trim();
  if (run.status === 0 && isDone(report)) {
    if (!fixes) markLook(before, after);
    return process.stdout.write(`${REVIEWER.name} reviewed this work:\n${report}\n`);
  }
  return process.stdout.write(`${record}${REVIEWER.name} could not review this (${tail(run.status === 0 ? report || 'no answer' : run.stderr || run.error?.message || 'no answer', 3)}). Give this task to ${OWN_REVIEWER} instead, and tell the user that ${REVIEWER.name} did not review it:\n\n${task}\n`);
}

function secondLook(before, after, count) {
  const command = `${archeCmd()} look ${before} ${after}`;
  return [
    `Second look before you finish: ${config().crossReview ? REVIEWER.name : OWN_REVIEWER} reviews what you wrote. Do not run the full test suites first, they come once at the end. Run \`${command}\` with the user's requests behind this work, word for word but without passwords, keys or customer data, on standard input. ${config().crossReview ? 'It takes several minutes, so give it the longest timeout or run it in the background, and wait for its report.' : 'It prints the task for the reviewer.'}`,
    `Then run the test file it names. A finding whose test fails is proven; the reviewer often cannot run tests itself, so correct a test that fails for another reason, and drop a finding only when a correct test passes.`,
    'Fix every proven finding, all in one go, until its tests pass. Then move those tests into the project\'s test files and delete the extra file. A missing request point, lost or leaked data, wrong money or a broken permission is never a decision for the user: fix it, also when it is extra work. Ask the user only when the request allows both answers and neither breaks anything. While you fix, run only the tests of what you touch.',
    count < LIMITS.largeChangeLines ? 'This change is small, so one look is enough: do not start another for the fixes.' : `If a finding was that serious, fixes can break something new: run \`${command} --fixes\` once, with each finding, what you changed for it and in which files on standard input, and handle its report the same way. There is no third look. Without such a finding, skip this.`,
    'Last, run the full test suites, integration tests included, and the checks once on the final code, in one command, and wait for it. After a failure rerun only what failed.',
  ].join('\n');
}

const FULL_REPORT = 'Your last message is the only one the user reads. End with the whole report, not only this step: what you built, how it was checked and what was not, existing tests you changed and why, and what the user has to decide.';

// What still has to be looked at before the session may finish, or null. Each question is asked once.
function reviewQuestion(session) {
  const base = (readJson(SESSION_FILE(session), {}).reviewBase || {})[session];
  if (!base) return null;
  const asks = [];
  const dropped = droppedChecks(base);
  const key = dropped.map((d) => d.text).join('\n');
  if (key && key !== base.askedTests) {
    asks.push([
      'These checks were in existing tests before your change and are gone or different now:',
      ...dropped.slice(0, 12).map((d) => `- ${d.text}`),
      ...(dropped.length > 12 ? [`- … ${dropped.length - 12} more`] : []),
      `An existing test states behaviour someone relies on, and its setup counts too: a stub or argument it now needs means the code depends on something it did not before. For each file, run the old version (for example \`git show ${shellSafe(dropped[0].old)}\`) against your code and read why it fails. Keep your edit only where the user's request names that change, and tell the user. Everywhere else, put the old lines back unchanged and fix the code until they pass.`,
    ].join('\n'));
  }
  const min = config().secondLookLines;
  const now = min > 0 && !base.looked ? snapshot() : null;
  const count = linesBetween(base.tree, now);
  const look = now !== null && count >= min;
  if (look) asks.push(secondLook(base.tree, now, count));
  if (!asks.length) return null;
  asks.push(FULL_REPORT);
  const fresh = readJson(SESSION_FILE(session), {});
  fresh.reviewBase[session] = { ...base, askedTests: key, ...(look && { looked: true, pending: [...(base.pending || []), { before: base.tree, after: now, count }].slice(-LIMITS.looksKept) }) };
  writeJson(SESSION_FILE(session), fresh);
  return asks.join('\n\n');
}

function stopAnswer(input) {
  const session = String(input.session_id || 'default');
  const local = readJson(SESSION_FILE(session), {});
  // Consecutive blocks only: a pass resets the count, so later tasks in a long session are
  // still gated, and a failure the session cannot fix holds it at most three times in a row.
  const gate = (local.stopGate || {})[session] || { blocks: 0, failedTree: null };
  const saveGate = (next) => {
    const fresh = readJson(SESSION_FILE(session), {});
    const { [session]: _, ...others } = fresh.stopGate || {};
    fresh.stopGate = Object.fromEntries([...Object.entries(others).slice(-9), [session, next]]);
    writeJson(SESSION_FILE(session), fresh);
  };
  const block = (reason, failedTree = null) => {
    saveGate({ blocks: gate.blocks + 1, failedTree });
    return { decision: 'block', reason: inOtherProject() ? `In ${ROOT} (if another chat made these changes, say so and finish):\n${reason}` : reason };
  };
  const pass = () => {
    const base = (local.reviewBase || {})[session];
    const unseen = base && !base.tree && config().secondLookLines > 0 ? { systemMessage: `agent-arche has no starting point of ${ROOT}, so its work got no second look.` } : {};
    if (gate.blocks) saveGate({ blocks: 0, failedTree: null });
    return unseen;
  };
  if (gate.blocks >= LIMITS.stopBlocks) return pass();

  // Gate only sessions that changed the code: a Q&A session in a repo with old failures passes.
  // Without a recorded start (hooks installed mid-session), there is nothing to compare: skip.
  const startKey = local.sessionStart && local.sessionStart[session];
  const tree = treeKey();
  if (!startKey || startKey === tree) return pass();
  // Nothing changed since the last failure, so the same check would fail again.
  if (tree && gate.failedTree === tree) {
    if (gate.blocks) saveGate({ blocks: 0, failedTree: tree });
    return { systemMessage: 'agent-arche: the project checks still fail; see the reply above.' };
  }
  const dirty = workingTreeFiles();

  const result = runCheck(false);
  if (!result.ok) return block(`${result.message}\nFix these, then finish. If a failure was there before your change, prove it and tell the user.`, treeKey() === tree ? tree : null);

  if (dirty.some((f) => f.startsWith('memory/'))) {
    const mem = memCheck();
    if (mem.errors.length) return block(`Memory check failed:\n${mem.errors.join('\n')}`);
  }

  const question = reviewQuestion(session);
  if (question) return block(question);

  const s = deslopState();
  const remindedFor = local.deslopReminded || '';
  if (s.status === 'done' && remindedFor !== session) {
    const files = deslopFilesAfterBaseline(s).filter((f) => dirty.includes(f));
    if (files.length) {
      const fresh = readJson(SESSION_FILE(session), {});
      fresh.deslopReminded = session;
      writeJson(SESSION_FILE(session), fresh);
      return block(`Run the deslop skill on the source files you changed (${files.slice(0, 10).join(', ')}${files.length > 10 ? ', …' : ''}), then \`${archeCmd()} deslop mark --changed\`.`);
    }
  }
  return pass();
}

function hookStop(input) {
  if (process.env.ARCHE_REVIEWER) return emit({});
  const lost = lostState(String(input.session_id || 'default'));
  let answer = lost ? { systemMessage: `agent-arche cannot read its own state in ${lost}, so work in that project got no second look. Delete that file to start over.` } : {};
  for (const root of sessionRoots(input.session_id)) {
    const next = inProject(root, () => stopAnswer(input));
    if (next.decision) return emit(next);
    answer = { ...answer, ...next };
  }
  return emit(answer);
}

function hookPreCompact() {
  process.stdout.write([
    'Keep: the current task and its acceptance criteria; decisions made and why; files changed and still to change;',
    'exact failing commands with their key error lines; open questions for the user; the next step.',
    'Drop: file contents that can be re-read, passing test output, exploration dead ends.',
  ].join(' '));
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
  return null;
}

function flag(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

const HELP = `agent-arche runtime
  --project <folder> <command>       run a command below for another project (home repo installs)
  mem query "<task>" [--paths a,b]   top memory cards for a task
  mem show <ID>                      print a card
  mem add <kind> "<summary>" [--paths globs] [--tags t] [--force]
  mem verify <ID>                    mark a card re-checked at HEAD
  mem check                          validate cards
  mem migrate                        move pre-1.5 vault cards into memory/cards/ and rewrite old cards as OKF
  look <tree> <tree> [--fixes|--done]       review the work between two snapshots, requests on stdin: prints the task for a fresh agent, or with crossReview on lets the other provider (Codex or Claude) do it
  check [--full]                     run configured project checks; prints failures only
  changed                            files changed on this branch
  deslop status | files | mark <dir>|--done|--changed
  config                             show effective config
  hook <session-start|prompt|pre-tool|post-edit|stop|pre-compact>`;

function main(args) {
  const named = args[0] === '--project';
  const argv = named ? args.slice(2) : args;
  const [cmd, sub, ...rest] = argv;
  if (cmd === 'hook') {
    const input = readStdin();
    if (!QUICK_HOOK) {
      if (input.cwd && !process.env.CLAUDE_PROJECT_DIR) ROOT = findRoot(input.cwd);
      useHome();
    }
    try {
      ({
        'session-start': hookSessionStart,
        prompt: hookPrompt,
        'pre-tool': hookPreTool,
        'pre-tool-projects': projectsAnswer,
        'post-edit': hookPostEdit,
        stop: hookStop,
        'pre-compact': hookPreCompact,
      }[sub] || (() => emit({})))(input);
    } catch (error) {
      // A hook bug must never wedge the session, except the safety gate, which fails closed.
      if (sub === 'pre-tool-projects') fail(error.message);
      else if (sub === 'pre-tool') deny(`safety hook error (${error.message}); retry or ask the user.`);
      else emit({});
    }
    return;
  }
  useHome();
  if (named) {
    const root = args[1] && projectAt(args[1].startsWith('uri:') ? decodeURIComponent(args[1].slice(4)) : args[1]);
    if (!root) return fail(`no git project at ${args[1]}`);
    ROOT = root;
  }
  const out = (text) => { if (text) process.stdout.write(`${text}\n`); };
  switch (cmd) {
    case 'mem': {
      if (sub === 'query') return out(memQuery([rest[0], ...rest.slice(1).filter((a) => !a.startsWith('--'))].filter(Boolean).join(' '), (flag(rest, '--paths') || '').split(',').filter(Boolean)));
      if (sub === 'show') {
        const card = loadCards().find((c) => c.id === rest[0]);
        return card ? out(card.raw.trim()) : fail(`no card ${rest[0]}`);
      }
      if (sub === 'add') return out(memAdd(rest[0], rest[1], { paths: flag(rest, '--paths'), tags: flag(rest, '--tags'), force: rest.includes('--force') }));
      if (sub === 'verify') return out(memVerify(rest[0]));
      if (sub === 'migrate') return out(memMigrate());
      if (sub === 'check') {
        const { errors, warnings } = memCheck();
        out([...errors.map((e) => `error: ${e}`), ...warnings.map((w) => `warn: ${w}`)].join('\n') || 'memory ok');
        if (errors.length) process.exitCode = 1;
        return undefined;
      }
      return fail(HELP);
    }
    case 'check': {
      const res = runCheck(sub === '--full');
      out(res.message);
      if (!res.ok) process.exitCode = 1;
      return undefined;
    }
    case 'look': return look(sub, rest[0], rest[1]);
    case 'changed': return out(branchChanged().join('\n') || 'No changes.');
    case 'deslop':
      if (sub === 'status') return out(deslopStatus());
      if (sub === 'files') return out(deslopFiles());
      if (sub === 'mark') return out(deslopMark(rest[0]));
      return fail(HELP);
    case 'config': return out(JSON.stringify({ root: ROOT, platform: PLATFORM, base: baseRef(), ...config() }, null, 2));
    default: return out(HELP);
  }
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { rank, tokens, globToRegex, pathMatches, parseFrontmatter, filesInText, destructive, readsSecret, commandEffects, PUSH_CMD, main };
