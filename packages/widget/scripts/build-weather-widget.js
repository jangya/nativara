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
<style>:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;font:14px/1.4 ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#15211d;background:transparent}.weather{padding:16px}.hero{position:relative;overflow:hidden;border-radius:18px;padding:20px;color:#fff;background:linear-gradient(135deg,#195d43 0%,#237552 48%,#42a979 100%);box-shadow:0 18px 40px rgba(12,64,42,.2)}.hero:before,.hero:after{content:"";position:absolute;border-radius:999px;pointer-events:none}.hero:before{width:180px;height:180px;right:-55px;top:-70px;background:rgba(255,255,255,.13)}.hero:after{width:120px;height:120px;right:42px;bottom:-80px;border:1px solid rgba(255,255,255,.24)}.hero.sunny{background:linear-gradient(135deg,#1b6050,#317e62 52%,#e4b35c)}.hero.rainy{background:linear-gradient(135deg,#183d5a,#286584 52%,#62aac1)}.hero.snowy{background:linear-gradient(135deg,#315875,#6392ae 52%,#b5d9e5)}.weather-heading,.weather-body,.metric-grid{position:relative;z-index:1}.weather-heading{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.location-copy{display:grid;gap:3px}.eyebrow,.metric>span{font-size:10px;font-weight:750;letter-spacing:.12em;color:rgba(255,255,255,.74)}.location-copy strong{font-size:15px;letter-spacing:-.01em}.observed-at{font-size:11px;color:rgba(255,255,255,.82);white-space:nowrap}.weather-body{display:flex;align-items:center;gap:20px;margin:22px 0}.temperature-block{display:flex;align-items:flex-start;letter-spacing:-.08em}.temperature{font-size:66px;font-weight:760;line-height:.82}.degree{font-size:30px;font-weight:650;line-height:1}.condition-copy{display:grid;grid-template-columns:32px 1fr;column-gap:9px;align-items:center}.weather-icon{grid-row:span 2;display:grid;place-items:center;width:32px;height:32px;border-radius:11px;background:rgba(255,255,255,.18);font-size:19px}.condition-copy strong{font-size:15px}.condition-copy span:last-child{font-size:11px;color:rgba(255,255,255,.76)}.metric-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.metric{padding:10px 11px;border:1px solid rgba(255,255,255,.2);border-radius:11px;background:rgba(7,44,28,.16);backdrop-filter:blur(8px)}.metric strong,.metric small{display:block}.metric strong{font-size:18px;margin:3px 0 1px}.metric small{font-size:10px;color:rgba(255,255,255,.72)}.card{border:1px solid color-mix(in srgb,CanvasText 18%,transparent);border-radius:12px;padding:12px;background:color-mix(in srgb,Canvas 94%,#eef7f1)}.muted{color:color-mix(in srgb,CanvasText 60%,Canvas)}.days{display:flex;gap:8px;overflow-x:auto;padding:8px 0}.day{min-width:126px;display:grid;gap:6px}.table{width:100%;border-collapse:collapse}.table th,.table td{border-bottom:1px solid color-mix(in srgb,CanvasText 18%,transparent);padding:8px;text-align:left}@media(max-width:360px){.weather{padding:8px}.weather-heading{display:grid}.temperature{font-size:58px}.weather-body{gap:12px}}</style>
</head><body><main id="root" aria-live="polite">Loading weather…</main><script type="module">${script}</script></body></html>`,
);
