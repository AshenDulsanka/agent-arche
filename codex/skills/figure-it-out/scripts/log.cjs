#!/usr/bin/env node
/* eslint-disable */
// Appends one well-formed row to a decision log (TSV).
//
//   node log.cjs <logfile> <phase> <decision> <why> <evidence> <result>
//
// Stamps ts (UTC), writes the header on first use, keeps every cell on one line, and prefixes a
// cell that a spreadsheet would parse as a formula (=, +, -, @) with a single quote, so text from
// PR titles, file names or generated output never runs as a formula when a reviewer opens the log.
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const HEADER = "ts\tphase\tdecision\twhy\tevidence\tresult\n";
const args = process.argv.slice(2);
if (args.length !== 6) {
  console.error("usage: node log.cjs <logfile> <phase> <decision> <why> <evidence> <result>");
  process.exit(1);
}

const [logfile, ...cells] = args;
fs.mkdirSync(path.dirname(path.resolve(logfile)), { recursive: true });

// Append, never overwrite: if the size check misreads an existing log, the cost is one stray
// header line, not the rows.
let size = 0;
try {
  size = fs.statSync(logfile).size;
} catch {
  size = 0;
}
if (size === 0) fs.appendFileSync(logfile, HEADER);

function clean(value) {
  const v = String(value).replace(/[\t\r\n]/g, " ");
  return /^[=+\-@]/.test(v) ? `'${v}` : v;
}

const ts = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
fs.appendFileSync(logfile, [ts, ...cells.map(clean)].join("\t") + "\n");
