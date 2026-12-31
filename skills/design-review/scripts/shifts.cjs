/* eslint-disable */
// Load every route on a slow connection with the cache disabled, at mobile and
// desktop widths, and record every layout shift: when it happened, how big it
// was, and which elements moved from where to where. Each page load is also
// recorded as a video with every moving element outlined in red.
//
//   node shifts.cjs run shifts.config.cjs before   -> out/layout-shift/before/
//   node shifts.cjs run shifts.config.cjs after    -> out/layout-shift/after/
//   node shifts.cjs compare before after           -> out/layout-shift/compare/*.mp4
//   node shifts.cjs login shifts.config.cjs        -> saves config.storageState
//
// `login` opens a browser at baseURL for the user to sign in themselves, then
// saves the session to the storageState file (default: a private folder in the
// user's home, ~/.cache/agent-arche/shifts, so it never lands in the repo, a Docker
// build context or a temp dir other users can read). The password stays in the
// browser and never passes through this script or the agent running it.
//
// Needs `npm i -D playwright-core`, Google Chrome (CHROME_PATH= for another
// build), and ffmpeg on the PATH for `compare`.
//
// Config (shifts.config.cjs):
//
//   module.exports = {
//     baseURL: "http://localhost:3000",
//     routes: ["/", "/pricing", "/projects"],
//     storageState: "../shifts-auth.json", // optional: where login saves the session (default: ~/.cache/agent-arche/shifts, never the repo)
//     network: "slow4g",                  // "slow4g" | "3g" | false
//     settle: 3000,                       // ms to keep watching after the load settles
//     widths: { mobile: [390, 844], desktop: [1440, 900] },  // optional
//     flows: {                            // optional: shifts after interaction
//       "invite-member": {
//         route: "/settings/members",
//         steps: async (page) => {
//           await page.getByRole("button", { name: "Invite" }).click();
//           await page.getByLabel("Email").fill("not-an-email");
//           await page.getByRole("button", { name: "Send invite" }).click();
//         },
//       },
//     },
//   };
//
// Env: CHROME_PATH, HEADED=1, NO_OUTLINES=1
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(process.cwd(), "out", "layout-shift");

// DevTools' presets. Throughput is in bytes per second.
const NETWORK = {
  slow4g: { latency: 562.5, downloadThroughput: (1.6 * 1024 * 1024 * 0.9) / 8, uploadThroughput: (750 * 1024 * 0.9) / 8 },
  "3g": { latency: 2000, downloadThroughput: (500 * 1024 * 0.8) / 8, uploadThroughput: (500 * 1024 * 0.8) / 8 },
};

const DEFAULT_WIDTHS = { mobile: [390, 844], desktop: [1440, 900] };

const slug = (s) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "home";

// Runs in the page before any of its scripts.
function observeShifts(outline) {
  window.__shifts = [];
  window.__phase = "load";
  const selector = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3) : [];
    if (cls.length) s += "." + cls.join(".");
    const testId = el.getAttribute("data-testid");
    if (testId) s += `[data-testid=${JSON.stringify(testId)}]`;
    return s;
  };
  // Elements are named by selector only, never by their text: a page can render
  // anyone's content, and the report is read by an agent. The selector path is
  // enough to find the element in the code; the video shows what it says.
  const describe = (node) => {
    if (!node) return "(removed)";
    let el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return node.nodeName;
    const parts = [];
    for (let i = 0; el && i < 3; i++, el = el.parentElement) {
      parts.unshift(selector(el));
      if (el === document.body) break;
    }
    return parts.join(" > ");
  };
  const rect = (r) => r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  const flash = (r) => {
    if (!outline || !r || !document.documentElement) return;
    const box = document.createElement("div");
    box.style.cssText = `position:fixed;left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;` +
      "outline:3px solid #ff2d2d;background:rgba(255,45,45,.15);pointer-events:none;z-index:2147483647;transition:opacity .4s .5s";
    document.documentElement.appendChild(box);
    requestAnimationFrame(() => requestAnimationFrame(() => (box.style.opacity = "0")));
    setTimeout(() => box.remove(), 1200);
  };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      window.__shifts.push({
        t: Math.round(e.startTime),
        phase: window.__phase,
        value: Number(e.value.toFixed(4)),
        afterInput: e.hadRecentInput,
        sources: (e.sources || []).map((src) => {
          const el = src.node && (src.node.nodeType === 1 ? src.node : src.node.parentElement);
          flash(src.currentRect);
          return {
            node: describe(src.node),
            interactive: !!(el && el.closest("a,button,input,select,textarea,[role=button],[role=tab],[role=link]")),
            from: rect(src.previousRect),
            to: rect(src.currentRect),
          };
        }),
      });
    }
  }).observe({ type: "layout-shift", buffered: true });
}

// CLS as Chrome scores it: the largest session window of shifts without recent
// input, where shifts are under 1s apart and the window is at most 5s long.
function cls(shifts) {
  let best = 0, sum = 0, start = -Infinity, last = -Infinity;
  for (const s of shifts.filter((s) => !s.afterInput)) {
    if (s.t - last > 1000 || s.t - start > 5000) { sum = 0; start = s.t; }
    sum += s.value; last = s.t;
    best = Math.max(best, sum);
  }
  return Number(best.toFixed(4));
}

// Signed-in session file: config.storageState, else a file in a private folder in the user's
// home, keyed by this checkout's absolute path and the site's origin, so other checkouts and
// sites never share it.
function stateFile(config) {
  if (config.storageState) return path.resolve(config.storageState);
  const key = require("crypto").createHash("sha256")
    .update(`${path.resolve(process.cwd())}\0${new URL(config.baseURL).origin}`).digest("hex").slice(0, 16);
  return path.join(require("os").homedir(), ".cache", "agent-arche", "shifts", `auth-${key}.json`);
}

// The session holds cookies, so only the user may read it: folder 700, file 600 (Windows ignores
// the modes; its home folder is already private).
function privateDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
}

// The session to measure with. A configured file must exist; the default one is optional.
function sessionFor(config) {
  const file = stateFile(config);
  if (fs.existsSync(file)) return file;
  if (config.storageState) throw new Error(`storageState ${file} does not exist: run "node shifts.cjs login <config>" first`);
  return undefined;
}

async function measure(browser, config, { name, route, steps }, [widthName, [width, height]], dir) {
  const mobile = widthName === "mobile";
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    storageState: sessionFor(config),
    recordVideo: { dir: path.join(dir, ".tmp"), size: { width, height } },
  });
  const page = await ctx.newPage();
  await page.addInitScript(observeShifts, process.env.NO_OUTLINES !== "1");

  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  const network = config.network === undefined ? "slow4g" : config.network;
  if (network) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...NETWORK[network] });
  if (mobile) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const settle = config.settle ?? 3000;
  let error = null;
  try {
    await page.goto(new URL(route, config.baseURL).href, { waitUntil: "load", timeout: 120000 });
    await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(settle);
    if (steps) {
      await page.evaluate(() => (window.__phase = "flow"));
      await steps(page);
      await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(settle);
    }
  } catch (e) {
    error = e.message.split("\n")[0];
  }
  const shifts = await page.evaluate(() => window.__shifts || []).catch(() => []);
  const video = page.video();
  await ctx.close();
  const file = `${slug(name)}-${widthName}.webm`;
  if (video) await video.saveAs(path.join(dir, file));
  return { name, route, width: widthName, video: file, error, cls: cls(shifts.filter((s) => s.phase === "load")), shifts };
}

function writeReport(dir, label, results) {
  fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify(results, null, 2));
  const lines = [`# Layout shifts: ${label}`, ""];
  lines.push("| Page | Width | CLS on load | Shifts | Moved an interactive element | After input |", "| --- | --- | --- | --- | --- | --- |");
  for (const r of results) {
    const interactive = r.shifts.filter((s) => s.sources.some((x) => x.interactive)).length;
    const afterInput = r.shifts.filter((s) => s.afterInput).length;
    lines.push(`| ${r.name} | ${r.width} | ${r.cls} | ${r.shifts.length} | ${interactive} | ${afterInput} |`);
  }
  for (const r of results) {
    lines.push("", `## ${r.name} (${r.width})`, "", `Route \`${r.route}\` · video \`${r.video}\``);
    if (r.error) lines.push("", `**Error:** ${r.error}`);
    if (!r.shifts.length) { lines.push("", "No shifts recorded."); continue; }
    for (const s of r.shifts) {
      const tags = [s.phase, s.afterInput && "after input", s.sources.some((x) => x.interactive) && "moved an interactive element"].filter(Boolean).join(", ");
      lines.push("", `- **${s.t}ms**, score ${s.value} (${tags})`);
      for (const x of s.sources) {
        const move = x.from && x.to ? `(${x.from.x},${x.from.y} ${x.from.w}×${x.from.h}) → (${x.to.x},${x.to.y} ${x.to.w}×${x.to.h})` : "";
        lines.push(`  - \`${x.node}\` ${move}`);
      }
    }
  }
  fs.writeFileSync(path.join(dir, "report.md"), lines.join("\n") + "\n");
}

async function run(configPath, label) {
  if (!configPath || !label) throw new Error("usage: node shifts.cjs run <config> <label>");
  const config = require(path.resolve(configPath));
  if (!config.baseURL) throw new Error("config.baseURL is required");
  const { chromium } = require("playwright-core");
  const dir = path.join(ROOT, slug(label));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  const targets = [
    ...(config.routes || []).map((route) => ({ name: route, route })),
    ...Object.entries(config.flows || {}).map(([name, f]) => ({ name, route: f.route, steps: f.steps })),
  ];
  const widths = Object.entries(config.widths || DEFAULT_WIDTHS);
  const browser = await chromium.launch({
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    executablePath: process.env.CHROME_PATH || undefined,
    headless: process.env.HEADED !== "1",
  });

  const results = [];
  for (const target of targets) {
    for (const w of widths) {
      const r = await measure(browser, config, target, w, dir);
      results.push(r);
      console.log(`${r.error ? "!" : r.shifts.length ? "×" : "✓"} ${r.name} ${r.width}: ${r.shifts.length} shifts, CLS ${r.cls}${r.error ? ` (${r.error})` : ""}`);
    }
  }
  await browser.close();
  fs.rmSync(path.join(dir, ".tmp"), { recursive: true, force: true });
  writeReport(dir, label, results);
  console.log(`\n${path.relative(process.cwd(), path.join(dir, "report.md"))}`);
}

async function login(configPath) {
  if (!configPath) throw new Error("usage: node shifts.cjs login <config>");
  const config = require(path.resolve(configPath));
  if (!config.baseURL) throw new Error("config.baseURL is required");
  const file = stateFile(config);
  const { chromium } = require("playwright-core");
  const browser = await chromium.launch({
    channel: process.env.CHROME_PATH ? undefined : "chrome",
    executablePath: process.env.CHROME_PATH || undefined,
    headless: false,
  });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(config.baseURL);
  console.log("Sign in in the browser window, then press Enter here.");
  await new Promise((resolve) => process.stdin.once("data", resolve));
  if (!config.storageState) privateDir(path.dirname(file));
  const umask = process.umask(0o077);
  try { await ctx.storageState({ path: file }); } finally { process.umask(umask); }
  fs.chmodSync(file, 0o600);
  await browser.close();
  console.log(`Saved the session to ${file}. Keep it out of git and Docker build contexts.`);
  process.exit(0);
}

function compare(beforeLabel, afterLabel) {
  if (!beforeLabel || !afterLabel) throw new Error("usage: node shifts.cjs compare <before> <after>");
  const before = path.join(ROOT, slug(beforeLabel));
  const after = path.join(ROOT, slug(afterLabel));
  const out = path.join(ROOT, "compare");
  fs.mkdirSync(out, { recursive: true });
  for (const file of fs.readdirSync(before).filter((f) => f.endsWith(".webm"))) {
    if (!fs.existsSync(path.join(after, file))) continue;
    const dest = path.join(out, file.replace(/\.webm$/, ".mp4"));
    // Before on the left, after on the right, a white gap between. The shorter
    // clip holds its last frame until the longer one ends.
    const r = spawnSync("ffmpeg", [
      "-y", "-loglevel", "error",
      "-i", path.join(before, file), "-i", path.join(after, file),
      "-filter_complex", "[0:v]pad=iw+24:ih:0:0:white[l];[l][1:v]hstack=inputs=2,pad=ceil(iw/2)*2:ceil(ih/2)*2",
      "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", dest,
    ], { stdio: "inherit" });
    if (r.status !== 0) throw new Error(`ffmpeg failed on ${file}`);
    console.log(path.relative(process.cwd(), dest));
  }
}

if (require.main === module) {
  const [cmd, a, b] = process.argv.slice(2);
  const usage = "usage: node shifts.cjs run <config> <label> | compare <before> <after> | login <config>";
  (cmd === "run" ? run(a, b) : cmd === "compare" ? Promise.resolve(compare(a, b)) : cmd === "login" ? login(a) : Promise.reject(new Error(usage)))
    .catch((e) => { console.error(e.message); process.exit(1); });
}

module.exports = { stateFile, sessionFor, privateDir };
