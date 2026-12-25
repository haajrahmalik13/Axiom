// A standalone copy of the local exercises. No app entry, API client or analytics.
import { build } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const bundle = await build({
  root, configFile: false, publicDir: false, envDir: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    lib: { entry: resolve(root, "review/main.tsx"), formats: ["iife"], name: "AxiomReview" },
    write: false,
  },
});
const { output } = Array.isArray(bundle) ? bundle[0] : bundle;
const script = output.find(file => file.type === "chunk" && file.isEntry);
const style = output.find(file => file.type === "asset" && file.fileName.endsWith(".css"));
if (!script || !style || output.length !== 2) throw new Error("Expected just one script and one stylesheet.");
const html = `<!doctype html>
<html lang="en-CA"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; connect-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PETHS Bulletin Study Hub | Offline staff preview</title>
<style>${style.source}</style>
</head><body><div id="root"></div><script>${script.code.replaceAll("</script", "<\\/script")}</script></body></html>`;
const dir = resolve(root, "../output");
await mkdir(dir, { recursive: true });
await writeFile(resolve(dir, "Axiom-Study-Preview.html"), html);
