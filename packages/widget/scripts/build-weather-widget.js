import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";

const result = await build({
  bundle: true,
  entryPoints: ["src/weather-app.ts"],
  format: "esm",
  minify: true,
  platform: "browser",
  write: false,
});

const script = result.outputFiles[0]?.text;
if (script === undefined)
  throw new Error("The weather widget bundle was not created.");

await mkdir("dist", { recursive: true });
await writeFile(
  "dist/weather.html",
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Weather</title>
<style>body{margin:0;font:14px system-ui,sans-serif;color:CanvasText;background:Canvas}.weather{padding:16px}.card{border:1px solid color-mix(in srgb,CanvasText 20%,transparent);border-radius:8px;padding:12px}.conditions{display:grid;grid-template-columns:auto 1fr;gap:4px 12px}.temperature{font-size:2rem;font-weight:700}.muted{color:color-mix(in srgb,CanvasText 65%,Canvas)}.days{display:flex;gap:8px;overflow-x:auto}.day{min-width:120px}.table{width:100%;border-collapse:collapse}.table th,.table td{border-bottom:1px solid color-mix(in srgb,CanvasText 18%,transparent);padding:8px;text-align:left}</style>
</head><body><main id="root" aria-live="polite">Loading weather…</main><script type="module">${script}</script></body></html>`,
);
