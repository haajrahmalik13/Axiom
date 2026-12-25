/**
 * Checks in a real Chrome that the school map still works when 3D can't.
 *   npm run build:web && npm run check:map
 * 1. A browser with no WebGL: opens in 2D, says why, gives routes, doesn't loop.
 * 2. WebGL lost mid-use: keeps the start, destination, route and floor; retry works.
 * Set CHROME if Chrome isn't in the usual macOS place.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed++; console.log(ok ? "ok   " : "FAIL ", name, ok ? "" : JSON.stringify(detail)); };

const site = await preview({ build: { outDir: "dist-web" }, preview: { port: 5199, strictPort: true }, logLevel: "error" });

async function browser(port, flags) {
  const dir = mkdtempSync(join(tmpdir(), "peths-map-"));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", ...flags, "about:blank"], { stdio: "ignore" });
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => null);
    if (!page) await sleep(200);
  }
  if (!page) throw new Error("Chrome didn't start. Set CHROME to its path.");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)(m.result); waiting.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 900, deviceScaleFactor: 1, mobile: false });
  const open = async () => {
    await send("Page.navigate", { url: "http://localhost:5199/privacy" }); await sleep(800);
    await run(`localStorage.setItem("axiom:display", '{"intro":"off","pip":false}')`);
    await send("Page.navigate", { url: "http://localhost:5199/map" });
    for (let i = 0; i < 50 && !(await run(`!!document.querySelector(".map-fields input")`)); i++) await sleep(200);
    await sleep(4000);
  };
  const press = (text) => run(`[...document.querySelectorAll(".school button")].find(b => b.textContent.trim() === ${JSON.stringify(text)})?.click()`);
  const pick = async (n, room) => {
    await run(`document.querySelectorAll(".map-fields input")[${n}].focus()`);
    await send("Input.insertText", { text: room }); await sleep(300);
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await sleep(400);
  };
  const state = () => run(`(() => { const on = [...document.querySelectorAll(".school button[aria-pressed=true]")].map(b => b.textContent.trim()); return {
    in3D: on.includes("3D"), floor2: on.includes("Floor 2"), says: /3D couldn/.test(document.querySelector(".school").innerText),
    from: document.querySelectorAll(".map-fields input")[0].value, to: document.querySelectorAll(".map-fields input")[1].value,
    route: document.querySelector(".walk-start")?.getAttribute("href") ?? null, canvas: !!document.querySelector(".school canvas") }; })()`);
  const close = async () => { ws.close(); chrome.kill(); await sleep(400); rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); };
  return { open, press, pick, state, run, close };
}

try {
  let b = await browser(9361, ["--disable-gpu", "--disable-3d-apis"]);
  await b.open();
  let s = await b.state();
  check("no WebGL: opens in 2D and says why", !s.in3D && s.says, s);
  await b.pick(1, "213");
  const before = await b.state();
  check("no WebGL: still gives a route", !!before.route, before);
  await b.press("3D"); await sleep(2500);
  s = await b.state();
  check("no WebGL: a retry settles back in 2D with the route kept", !s.in3D && s.says && s.route === before.route, s);
  await b.close();

  b = await browser(9362, ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]);
  await b.open();
  await b.pick(0, "118"); await b.pick(1, "213"); await b.press("Floor 2"); await sleep(400);
  const three = await b.state();
  check("3D starts", three.in3D && three.canvas && !!three.route, three);
  await b.run(`document.querySelector(".school canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`);
  await sleep(1500);
  s = await b.state();
  check("3D lost: switches to 2D and says why", !s.in3D && s.says, s);
  check("3D lost: keeps start, destination, route and floor", s.from === three.from && s.to === three.to && s.route === three.route && s.floor2, s);
  await b.press("3D"); await sleep(4000);
  s = await b.state();
  check("3D lost: retry brings it back", s.in3D && s.canvas && !s.says && s.route === three.route, s);
  await b.close();
} finally {
  await site.close();
}
process.exit(failed ? 1 : 0);
