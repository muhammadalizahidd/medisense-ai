#!/usr/bin/env node
// Screenshots the running app with installed Chrome (no extra dependency) and sets each one beside
// its reference frame, for the UI parity work in docs/reference-ui-parity-plan.md.
//
// Usage: node scripts/parity-shot.mjs shots.json [--out .parity/now] [--base http://localhost:3000]
// shots.json: [{ "name": "home", "path": "/therapist/home", "as": "sarah.thompson@medisense.test",
//   "width": 1480, "theme": "clinical-ink", "type": "clinical",
//   "frame": "design-reference/workflow-video/01-before-the-visit/04_start-of-day_top.png",
//   "steps": [{ "click": "Open patient" }, { "eval": "js" }, { "wait": 500 }] }]
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const file = args.find((a) => a.endsWith(".json"));
if (!file) throw new Error("Give a shots .json file.");
const shots = JSON.parse(readFileSync(file, "utf8"));
const out = resolve(option("out", ".parity/now"));
const base = option("base", "http://localhost:3000");
mkdirSync(out, { recursive: true });

const chrome = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && existsSync(p));
if (!chrome) throw new Error("Chrome not found. Set CHROME_PATH.");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "parity-"));
const browser = spawn(
  chrome,
  [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--hide-scrollbars",
    "--no-first-run",
    "--use-fake-ui-for-media-stream",
    // Captures must never show whoever is in front of this computer's real camera.
    "--use-fake-device-for-media-stream",
    "--force-device-scale-factor=1",
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function pageSocket() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* Chrome is still starting. */
    }
    await sleep(250);
  }
  throw new Error("Chrome didn't answer.");
}

const socket = new WebSocket(await pageSocket());
await new Promise((done, fail) => {
  socket.onopen = done;
  socket.onerror = fail;
});
let next = 0;
const pending = new Map();
const busy = new Map();
let lastNetwork = Date.now();
const errors = [];
socket.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) p?.fail(new Error(m.error.message));
    else p?.done(m.result);
    return;
  }
  // A "leave this page?" prompt would otherwise stall the next navigation.
  if (m.method === "Page.javascriptDialogOpening")
    void send("Page.handleJavaScriptDialog", { accept: true });
  // Event streams never finish, so they don't count towards "the page has settled".
  if (m.method === "Network.requestWillBeSent" && m.params.type !== "EventSource") {
    busy.set(m.params.requestId, Date.now());
    lastNetwork = Date.now();
  }
  if (m.method === "Network.loadingFinished" || m.method === "Network.loadingFailed") {
    busy.delete(m.params.requestId);
    lastNetwork = Date.now();
  }
  if (m.method === "Runtime.exceptionThrown")
    errors.push(m.params.exceptionDetails.exception?.description ?? "page error");
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error")
    errors.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
};
const send = (method, params = {}) =>
  new Promise((done, fail) => {
    const id = (next += 1);
    const timer = setTimeout(() => {
      pending.delete(id);
      fail(new Error(`${method} got no answer in 60 s.`));
    }, 60_000);
    pending.set(id, {
      done: (r) => (clearTimeout(timer), done(r)),
      fail: (e) => (clearTimeout(timer), fail(e)),
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
const run = async (expression) => {
  const r = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails)
    throw new Error(r.exceptionDetails.exception?.description ?? "eval failed");
  return r.result.value;
};
async function settle(quiet = 700, limit = 20000) {
  const start = Date.now();
  await sleep(400);
  while (Date.now() - start < limit) {
    // A request still open after 6 s is a live stream or long poll; the page doesn't wait on it.
    const waiting = [...busy.values()].some((t) => Date.now() - t < 6000);
    if (!waiting && Date.now() - lastNetwork > quiet) return;
    await sleep(150);
  }
}
const size = (width, height) =>
  send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 600,
  });

await send("Page.enable");
await send("Network.enable");
await send("Runtime.enable");

const sharp = (() => {
  const require = createRequire(import.meta.url);
  for (const id of ["sharp", resolve("node_modules/next/node_modules/sharp")]) {
    try {
      return require(id);
    } catch {
      /* try the next place */
    }
  }
  try {
    const next = createRequire(require.resolve("next/package.json"));
    return next("sharp");
  } catch {
    return null;
  }
})();

/** The frame's app area (right of the narration panel) beside the capture, at the same width. */
async function compare(shot, png, target) {
  if (!sharp || !shot.frame) return;
  const left = shot.frameLeft ?? 600;
  const meta = await sharp(shot.frame).metadata();
  const frame = await sharp(shot.frame)
    .extract({ left, top: 0, width: meta.width - left, height: meta.height })
    .resize({ width: 1000 })
    .toBuffer({ resolveWithObject: true });
  const mine = await sharp(png).resize({ width: 1000 }).toBuffer({ resolveWithObject: true });
  await sharp({
    create: {
      width: 2020,
      height: Math.max(frame.info.height, mine.info.height),
      channels: 3,
      background: "#ff00ff",
    },
  })
    .composite([
      { input: frame.data, left: 0, top: 0 },
      { input: mine.data, left: 1020, top: 0 },
    ])
    .png()
    .toFile(target);
}

let signedIn = null;
const report = [];
try {
  for (const shot of shots) {
    try {
      const width = shot.width ?? 1480;
      await size(width, shot.height ?? 1000);
      const who = shot.as ?? null;
      if (who !== signedIn) {
        await send("Page.navigate", { url: `${base}/login` });
        await settle();
        await run(`fetch("/api/auth/logout",{method:"POST"}).then(()=>1)`);
        if (who) {
          const status = await run(
            // The welcome tour would cover every first screenshot, so it is marked as seen.
            `fetch("/api/auth/demo",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:${JSON.stringify(who)}})}).then(async r=>{if(r.ok){const d=await r.json();localStorage.setItem("medisense-tour:v1:"+d.user.id,"1")}return r.status})`,
          );
          if (status !== 200) throw new Error(`Sign-in as ${who} failed (${status}).`);
        }
        signedIn = who;
      }
      errors.length = 0;
      // `init` runs before the page's own scripts: used to preview states without saving them.
      const init = shot.init
        ? await send("Page.addScriptToEvaluateOnNewDocument", { source: shot.init })
        : null;
      await send("Page.navigate", { url: `${base}${shot.path}` });
      await settle();
      if (init)
        await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: init.identifier });
      if (shot.theme || shot.type || shot.nav) {
        // The app re-applies the account's saved look once it loads, so the forced one is held.
        const want = {
          ...(shot.theme && { theme: shot.theme, accent: "paired" }),
          ...(shot.type && { type: shot.type }),
          ...(shot.nav && { nav: shot.nav }),
        };
        await run(
          `(()=>{const h=document.documentElement,w=${JSON.stringify(want)};const apply=()=>{for(const [k,v] of Object.entries(w))if(h.dataset[k]!==v)h.dataset[k]=v;if(w.theme&&h.getAttribute("style")?.includes("--color-"))h.removeAttribute("style")};apply();new MutationObserver(apply).observe(h,{attributes:true})})()`,
        );
        await sleep(600);
      }
      for (const step of shot.steps ?? []) {
        if (step.click) {
          const ok = await run(
            `(()=>{const t=${JSON.stringify(step.click)};const all=[...document.querySelectorAll('button,a,[role=tab],[role=radio],summary,label')];const el=t.startsWith("css:")?document.querySelector(t.slice(4)):all.find(e=>e.textContent.trim()===t)??all.find(e=>e.textContent.trim().startsWith(t))??all.find(e=>e.getAttribute("aria-label")===t);if(!el)return false;el.click();return true})()`,
          );
          if (!ok) errors.push(`Nothing to click: ${step.click}`);
          await settle();
        }
        if (step.eval) console.log(`[${shot.name}]`, JSON.stringify(await run(step.eval)));
        if (step.wait) await sleep(step.wait);
      }
      const height = await run("Math.ceil(document.documentElement.scrollHeight)");
      await size(width, Math.min(shot.full === false ? (shot.height ?? 1000) : height, 8000));
      await sleep(350);
      const overflow = await run(
        "document.documentElement.scrollWidth - document.documentElement.clientWidth",
      );
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      const png = Buffer.from(data, "base64");
      const target = join(out, `${shot.name}.png`);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, png);
      await compare(shot, png, join(out, `${shot.name}.compare.png`));
      report.push({ name: shot.name, height, overflow, errors: [...errors] });
      console.log(
        `✓ ${shot.name} (${width}×${height})${overflow > 0 ? ` SIDEWAYS SCROLL ${overflow}px` : ""}${errors.length ? ` ERRORS: ${errors.slice(0, 3).join(" | ").slice(0, 400)}` : ""}`,
      );
    } catch (error) {
      report.push({ name: shot.name, failed: String(error) });
      console.log(`✗ ${shot.name}: ${error.message}`);
    }
  }
} finally {
  writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 2));
  socket.close();
  browser.kill();
  await sleep(500);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* Windows may still hold the profile for a moment. */
  }
}
process.exit(0);
