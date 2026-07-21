# Nativara

> **Bring your existing system. Make it AI-native.**

[![Live demo](https://img.shields.io/badge/live%20demo-Railway-7c3aed?style=flat-square)](https://nativara.up.railway.app/#top)
[![MCP](https://img.shields.io/badge/protocol-MCP-0d9488?style=flat-square)](https://modelcontextprotocol.io/)
[![OpenAPI](https://img.shields.io/badge/input-OpenAPI%203.x-2563eb?style=flat-square)](https://www.openapis.org/)
[![Safety](https://img.shields.io/badge/published%20tools-read--only-15803d?style=flat-square)](#safety-by-design)

Nativara turns a reviewed REST/OpenAPI contract into a safe, visual interface for AI clients. Instead of handing an agent raw URLs and hoping it selects the right endpoint, Nativara validates a compact, protocol-independent interface, publishes only approved read-only tools through MCP, and renders structured results as an MCP App.

**[Open the live demo](https://nativara.up.railway.app/#top)** · **[Try the public MCP endpoint](#judge-fast-path-no-rebuild-required)** · **[Watch the demo video](#demo-video)**

![Nativara weather result rendered as a visual AI interface](apps/web/public/weather-output-example.png)

## Why it matters

APIs are powerful, but they are not automatically safe or usable for agents. Nativara makes the handoff deliberate:

| A typical agent integration | A Nativara interface |
| --- | --- |
| Build a custom connector per API | Start with an OpenAPI 3.x contract |
| Expose raw endpoints and parameters | Validate operation bindings before publication |
| Return unstructured JSON | Return structured content with an allowlisted visual UI |
| Trust the model to avoid writes | Publish read-only tools only in this MVP |

## What the live demo does

The deployed Open-Meteo demonstration walks through a complete path:

```text
OpenAPI 3.x contract
        ↓ normalize + validate
reviewed tool proposal
        ↓ publish immutable revision
Streamable HTTP MCP endpoint
        ↓ tool call
structured weather data + MCP App widget
```

It proposes and publishes four intent-oriented weather tools:

- `get_current_weather` — concise conditions for one location
- `get_daily_forecast` — seven-day forecast data
- `get_hourly_forecast` — hourly weather data for the interactive view
- `compare_forecasts` — bounded comparison of two locations

The demo deliberately uses a versioned `TemplateAnalysisProvider` for the pinned Open-Meteo fixture. **It does not call an LLM or generate integration code at runtime.** LLM-assisted analysis for arbitrary APIs is a future direction; any future provider would still have to pass the same deterministic validation boundary.

## Judge fast path (no rebuild required)

The public Railway deployment is the fastest way to evaluate Nativara:

1. Open [nativara.up.railway.app](https://nativara.up.railway.app/#top).
2. Select **Load Open-Meteo sample**, then analyse, review, and publish the proposal in the authoring workspace.
3. Connect an MCP-compatible client to the live endpoint below, or send the sample JSON-RPC request to confirm tool discovery.

```text
https://nativara.up.railway.app/mcp/deployment-interface-40c0a0f6-940f-4751-b910-a4323dcf0d72-r1
```

```bash
curl -sS -X POST \
  -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  'https://nativara.up.railway.app/mcp/deployment-interface-40c0a0f6-940f-4751-b910-a4323dcf0d72-r1'
```

To exercise the real, read-only runtime path:

```bash
curl -sS -X POST \
  -H 'content-type: application/json' \
  --data '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_current_weather","arguments":{"latitude":28.6139,"longitude":77.209}}}' \
  'https://nativara.up.railway.app/mcp/deployment-interface-40c0a0f6-940f-4751-b910-a4323dcf0d72-r1'
```

The endpoint is seeded with one immutable interface revision and four enabled read-only tools. It is deployed on Railway with MongoDB; no API key or test account is required for the weather demo.

## Safety by design

Nativara is intentionally narrow in this hackathon MVP. The product value is not merely converting a schema—it is placing validation and safety controls between an agent and a real system.

- **Protocol-independent core:** `packages/core` defines the validated interface without importing MCP, database, OpenAI, or web-framework packages.
- **Grounded execution:** tools resolve a persisted `operationKey`; a caller never supplies a raw URL or HTTP method.
- **Fail closed:** unknown templates, invented bindings, invalid mappings, unsafe enablement, and unsupported plans are rejected.
- **Read-only publication:** `POST`, `PUT`, `PATCH`, `DELETE`, destructive, and sensitive-write operations remain disabled.
- **Constrained networking:** outbound requests require HTTPS, reject private/reserved destinations and redirects, have an 8-second timeout, and cap response size.
- **Visuals are declarative:** the widget uses allowlisted components and structured content—no generated HTML or JavaScript at runtime.
- **Secrets stay server-side:** credential references may be persisted, but secrets do not enter interface JSON, tool output, fixtures, or prompts.

<details>
<summary><strong>MVP boundaries and honest limitations</strong></summary>

<br />

- Supported source format: pasted, uploaded, or bundled **OpenAPI 3.x** only; remote specification fetching is disabled.
- The Open-Meteo template is the supported publishable demo path. Other specs can be inspected but are not published by the deterministic demo provider.
- The dashboard is a hackathon demonstration, not a multi-tenant production control plane.
- MCP is the first output adapter; the validated core was designed so additional adapters can consume the same representation later.
</details>

## Architecture at a glance

```text
OpenAPI source → @ainative/openapi → @ainative/core ← @ainative/analyzer
                                          ↓
                                  @ainative/runtime
                                          ↓
                                  @ainative/mcp-adapter → @ainative/widget
                                          ↓
                                      Next.js dashboard
                                          ↓
                                  Railway + MongoDB
```

| Area | Responsibility |
| --- | --- |
| `packages/core` | Versioned Zod schemas and protocol-independent interface contract |
| `packages/openapi` | Bounded parsing, local-reference resolution, and deterministic operation catalog |
| `packages/analyzer` | Template proposal and fail-closed validation against the catalog |
| `packages/runtime` | Safe, catalog-bound execution of approved read-only operations |
| `packages/mcp-adapter` | MCP tools, structured outputs, and `ui://` widget resource |
| `packages/widget` | Accessible summary, table, and forecast-rendering MCP App components |
| `packages/db` | MongoDB persistence, immutable revisions, and lifecycle enforcement |
| `apps/web` | Guided authoring dashboard, review API, and hosted Streamable HTTP MCP route |

For the detailed decisions and current implementation trail, see [`tasks/plan.md`](tasks/plan.md), [`tasks/todo.md`](tasks/todo.md), and [`docs/project-map.md`](docs/project-map.md).

## Run locally

### Requirements

- Node.js 22+
- pnpm 11
- MongoDB (for the authoring, publishing, dashboard, and MCP routes)

```bash
git clone https://github.com/jangya/nativara.git
cd nativara
pnpm install
```

Set the database environment variables in your shell (do not commit them):

```bash
export MONGODB_URI='mongodb://127.0.0.1:27017'
export MONGODB_DATABASE='nativara'
pnpm dev
```

Open `http://localhost:3000`, load the bundled Open-Meteo sample, and follow the workspace from **Specify** to **Publish**. The full build creates the widget bundle before building the Next.js app:

```bash
pnpm build
pnpm start
```

Copy [`.env.example`](.env.example) to `.env.local` for the local MongoDB settings. For architecture, security posture, a reproducible hosted check, and the recording script, see [`docs/architecture.md`](docs/architecture.md), [`docs/threat-model.md`](docs/threat-model.md), [`docs/verification.md`](docs/verification.md), and [`docs/demo-script.md`](docs/demo-script.md).

### Quality commands

| Command | Purpose |
| --- | --- |
| `pnpm lint` | Lint the workspace |
| `pnpm typecheck` | Type-check the workspace |
| `pnpm test` | Run the Vitest suite |
| `pnpm build` | Build the widget and production web app |
| `pnpm verify` | Run lint, typecheck, tests, and the production build |
| `pnpm test:integration:mcp` | Run MCP adapter integration tests |
| `pnpm test:e2e:hosted` | Verify the public Railway dashboard, MCP tools, widget resource, and a real weather call |

## Building with Codex and GPT-5.6

This project was built as a deliberate human-and-agent collaboration, not as a one-shot code generation exercise.

### What I decided

I set the product direction and the boundaries that mattered for a credible hackathon demo: start with REST/OpenAPI, keep the demo deterministic, use Open-Meteo because it needs no API key, deploy a single Node app with MongoDB on Railway, and never expose write-capable tools. I also chose the proof point: an agent should receive a visual weather result, not just JSON.

### Where Codex accelerated the work

Codex and GPT-5.6 helped translate that direction into small, verifiable increments: planning the package boundaries; defining the Zod-backed core contract; building the OpenAPI normalization, validation, safe runtime, MCP adapter, widget, and authoring flow; and iterating on the demo presentation. Each phase was tracked in [`tasks/todo.md`](tasks/todo.md), with targeted checks and checkpoint evidence recorded before moving forward.

### How the collaboration shaped the result

The most important technical choice came from that iterative process: separate **proposal** from **publication**. A provider may suggest an interface, but deterministic validation reconstructs and checks every exposed binding before persistence. That lets Nativara demonstrate an AI-native workflow without pretending that an LLM can safely invent executable integrations. Codex also helped turn that constraint into a visible product story—the review step, disabled unsafe operations, immutable deployment, and visual MCP output are all part of the demo rather than hidden implementation details.

**/feedback Codex Session ID:** _Add the session ID for the project thread in which the core functionality was built before submitting._

## Demo video

**YouTube video:** _Add the public, under-three-minute video URL before submitting._

Suggested recording flow:

1. Frame the problem: APIs are not automatically safe or usable for agents.
2. Show the Open-Meteo contract entering Nativara and the four intent-oriented proposals.
3. Point out the review and read-only safety controls.
4. Publish the immutable MCP endpoint and connect it in an MCP-compatible client.
5. Call a forecast tool and show the structured result rendered as the interactive MCP App.
6. Close with the human/Codex collaboration and clarify that deterministic validation—not runtime LLM code generation—protects the demo path.

## Submission snapshot

- **Category:** Choose the Devpost category that best fits an AI-native developer tool / MCP interface platform.
- **Live deployment:** [https://nativara.up.railway.app/](https://nativara.up.railway.app/#top)
- **Source repository:** [github.com/jangya/nativara](https://github.com/jangya/nativara)
- **Testing path:** Live Railway deployment and public read-only MCP endpoint; local instructions above for a full rebuild.
- **Required final additions:** public YouTube link and `/feedback` Codex Session ID.

## Project references

- [`tasks/plan.md`](tasks/plan.md) — architecture, scope, and acceptance criteria
- [`tasks/todo.md`](tasks/todo.md) — completion status and verification evidence
- [`docs/project-map.md`](docs/project-map.md) — package and entry-point map
- [`fixtures/open-meteo/README.md`](fixtures/open-meteo/README.md) — pinned demo-spec provenance and integrity details

## License

Add the project license before making the repository publicly judgeable. The bundled Open-Meteo fixture is documented separately in [`fixtures/open-meteo/README.md`](fixtures/open-meteo/README.md).
