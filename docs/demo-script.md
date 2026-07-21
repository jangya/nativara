# Three-minute Demo Script

## 0:00–0:20 — Problem and promise

“APIs are powerful, but raw endpoints are not a safe user interface for an AI agent. Nativara converts a reviewed OpenAPI contract into safe, visual MCP tools.” Show the live landing page and the weather-result image.

## 0:20–0:55 — From contract to intent

Load the bundled Open-Meteo OpenAPI document. Explain that Nativara normalizes the contract and produces four intent-oriented tools—current, daily, hourly, and comparison—rather than exposing a raw endpoint one-to-one.

## 0:55–1:25 — Safety review

Show the review state. Say: “The demo uses a deterministic, versioned template, not an LLM at runtime. Every tool binding is reconstructed against the source catalog. Writes, destructive actions, and sensitive writes stay disabled.”

## 1:25–1:55 — Publish and connect

Publish the reviewed revision. Copy the Streamable HTTP MCP endpoint and show it in an MCP-compatible client. Briefly show `tools/list` or the connection screen.

## 1:55–2:25 — Agent-native output

Ask for weather for a location. Show the structured tool result and the rendered MCP App view. Point out that the client receives a usable visual interface, not only JSON.

## 2:25–2:55 — Codex and GPT-5.6 collaboration

“I used Codex and GPT-5.6 to iterate in verified phases: establish the product boundaries, build the validated core and safe runtime, implement the MCP adapter and visual widget, then harden and document the deployable demo. I made the product and safety decisions; Codex accelerated implementation, tests, and iteration.”

## 2:55–3:00 — Close

“Nativara makes existing systems AI-native without giving agents unconstrained access to the underlying API.”

## Recording checklist

- Record against the deployed revision verified by `pnpm test:e2e:hosted`.
- Keep narration and audio clear; stay under three minutes.
- Use only original or licensed visuals/audio; do not include third-party trademarks or copyrighted music without permission.
- Upload publicly to YouTube, then place the final URL in the README and Devpost submission.
