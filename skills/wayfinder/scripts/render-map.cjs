#!/usr/bin/env node
/* eslint-disable */
// Writes work/<slug>/map.html, a visual map of the decisions, the spec or plan, and the build tickets.
//
//   node render-map.cjs work/<slug>
//
// No dependencies. This file only reads the markdown into JSON and fills map.html (the template
// beside it). Layout, rounds and hover all run in the page.
"use strict";

const fs = require("node:fs");
const path = require("node:path");

// Slash commands on Claude Code, $skill mentions on Codex.
const CMD = "{{SKILLS_DIR}}".startsWith(".claude") ? "/" : "$";
const NUMBERED = /^(\d+)-(.+)\.md$/;

const read = (file) => fs.readFileSync(file, "utf8");

// Strips the markdown a viewer would show raw.
function plain(text) {
  return text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(text, n) {
  if (text.length <= n) return text;
  const cut = text.slice(0, n - 1);
  const space = cut.lastIndexOf(" ");
  return (space === -1 ? cut : cut.slice(0, space)) + "…";
}

// "## Heading" -> body, keyed by the lower-case heading.
function sections(md) {
  const out = {};
  let cur = null;
  for (const line of md.split(/\r?\n/)) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (m) {
      cur = m[1].toLowerCase();
      out[cur] = "";
    } else if (cur !== null) {
      out[cur] += line + "\n";
    }
  }
  return out;
}

function firstPara(text) {
  for (let block of text.trim().split(/\n\s*\n/)) {
    block = block.trim();
    if (block && !block.startsWith("<!--")) return plain(block);
  }
  return "";
}

// Struck-through bullets are left out.
function bullets(text) {
  return [...text.matchAll(/^\s*-\s+(.*)/gm)].map((m) => m[1]).filter((b) => !b.startsWith("~~")).map(plain);
}

function h1(md, fallback) {
  const m = /^#\s+(.+)$/m.exec(md);
  return m ? plain(m[1]) : fallback;
}

// Wayfinder style "Key: value" or to-tickets style "**Key:** value".
function field(md, key) {
  const m = new RegExp(`^(?:\\*\\*)?${key}:(?:\\*\\*)?\\s*(.+)$`, "mi").exec(md);
  return m ? m[1].trim() : "";
}

function blockerNumbers(raw) {
  if (!raw || raw.toLowerCase().startsWith("none")) return [];
  raw = raw.replace(/\([^)]*\)/g, ""); // drop asides like "(which gates on 06, 13)"
  // to-tickets style "NN - Title; NN - Title": titles can hold numbers, so take only the leading one
  if (raw.includes(";") || raw.includes(" - ")) {
    return raw
      .split(";")
      .map((part) => /^\s*(\d+)/.exec(part))
      .filter(Boolean)
      .map((m) => Number(m[1]));
  }
  return (raw.match(/\d+/g) || []).map(Number);
}

// NN-slug.md files, in number order; anything else in the folder is skipped.
function numbered(folder) {
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return [];
  return fs
    .readdirSync(folder)
    .map((name) => [name, NUMBERED.exec(name)])
    .filter(([, m]) => m)
    .map(([name, m]) => ({ file: path.join(folder, name), name, n: Number(m[1]), slug: m[2] }))
    .sort((a, b) => a.n - b.n || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function readMap(md, slug) {
  const s = sections(md);
  const gists = {};
  for (const m of (s["decisions so far"] || "").matchAll(/^\s*-\s+\[[^\]]+\]\(([^)]+)\)\s*-\s*(.+)/gm)) {
    // drop a trailing " · [ADR-NNNN](...)"
    gists[path.basename(m[1])] = clip(plain(m[2].split(" · ")[0]), 220);
  }
  return {
    slug,
    title: h1(md, slug),
    destination: clip(firstPara(s.destination || ""), 320),
    fog: bullets(s["not yet specified"] || "").map((b) => clip(b, 200)),
    outOfScope: bullets(s["out of scope"] || "").map((b) => clip(b, 200)),
    gists,
  };
}

function readIssues(folder, gists) {
  return numbered(path.join(folder, "issues")).map(({ file, name, n, slug }) => {
    const md = read(file);
    const s = sections(md);
    const typ = (field(md, "Type") || "grilling").split(/\s+/)[0].toLowerCase();
    // the leading word only, so "Resolved." and "resolved (see answer)" still count
    const m = /^(resolved|claimed)\b/.exec(field(md, "Status").toLowerCase());
    const status = m ? m[1] : "open";
    const answer = gists[name] || clip(firstPara(s.answer || ""), 220);
    return {
      n, slug, file: `issues/${name}`, title: h1(md, slug),
      type: typ, mode: typ === "research" ? "AFK" : "HITL", status,
      blockedBy: blockerNumbers(field(md, "Blocked by")),
      q: clip(firstPara(s.question || ""), 260),
      a: status === "resolved" ? answer : null,
    };
  });
}

function ticketStage(status) {
  const low = status.toLowerCase();
  if (/reviewed:\s*\d+\s+findings?/.test(low)) return "review"; // findings still open
  if (/(?<!not )\b(done|reviewed)\b/.test(low)) return "done"; // "review not done" is not done
  return /implemented|awaiting review/.test(low) ? "review" : "todo";
}

function readTickets(folder) {
  return numbered(path.join(folder, "tickets")).map(({ file, name, n, slug }) => {
    const md = read(file);
    const status = field(md, "Status");
    const what = /\*\*What to build:\*\*\s*(.+)/.exec(md);
    return {
      n, slug, file: `tickets/${name}`,
      title: h1(md, slug).replace(/^\d+\s*[-:–—]\s*/, ""),
      stage: ticketStage(status), statusText: clip(plain(status), 160),
      blockedBy: blockerNumbers(field(md, "Blocked by")),
      checks: [(md.match(/^\s*- \[x\]/gim) || []).length, (md.match(/^\s*- \[[ x]\]/gim) || []).length],
      what: what ? clip(plain(what[1]), 300) : "",
    };
  });
}

function readDoc(file) {
  if (!fs.existsSync(file)) return null;
  const md = read(file);
  const s = sections(md);
  return {
    file: path.basename(file), title: h1(md, path.basename(file)), lines: md.split("\n").length,
    outline: [...md.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1]).slice(0, 14),
    status: plain(field(md, "Status")),
    goal: clip(firstPara(s.goal || s["problem statement"] || ""), 260),
    steps: [...(s.steps || "").matchAll(/^\d+\.\s+(.+)$/gm)].map((m) => clip(plain(m[1]), 140)),
  };
}

function extract(folder) {
  const data = readMap(read(path.join(folder, "map.md")), path.basename(path.resolve(folder)));
  data.issues = readIssues(folder, data.gists);
  delete data.gists;
  data.tickets = readTickets(folder);
  data.spec = readDoc(path.join(folder, "spec.md"));
  data.plan = readDoc(path.join(folder, "plan.md"));
  data.cmd = CMD;
  return data;
}

function render(data) {
  const html = read(path.join(__dirname, "map.html"));
  // "</" inside the JSON would close the script tag early
  const json = JSON.stringify(data).replace(/<\//g, "<\\/");
  return html.replace("/*DATA*/null", () => json);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    console.error("usage: node render-map.cjs work/<slug>");
    process.exit(1);
  }
  const folder = args[0];
  if (!fs.existsSync(path.join(folder, "map.md"))) {
    console.error(`no map.md in ${folder}`);
    process.exit(1);
  }
  const data = extract(folder);
  const out = path.join(folder, "map.html");
  fs.writeFileSync(out, render(data), "utf8");
  console.log(`wrote ${out}: ${data.issues.length} decisions, ${data.tickets.length} tickets`);
}

main();
