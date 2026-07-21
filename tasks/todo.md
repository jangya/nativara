# AI-Native Interface Platform MVP Checklist

This checklist mirrors `tasks/plan.md`. Do not begin the next phase until its checkpoint is approved.

## Phase 1: Fail-fast foundation

- [x] Task 1: Pin the official Open-Meteo fixture and create workspace quality scripts.
- [x] Task 2: Implement and test the protocol-independent `AINativeInterface` v1 contract.
  - Evidence: `pnpm --filter @ainative/core test` (9 tests passed), `pnpm --filter @ainative/core typecheck`, and `pnpm verify` (11 workspace tests passed) on 2026-07-18.
- [x] Task 3: Normalize OpenAPI 3.0/3.1 into a deterministic operation catalog.
  - Evidence: `pnpm --filter @ainative/openapi test` (12 tests passed), `pnpm --filter @ainative/openapi typecheck`, and the pinned catalog snapshot on 2026-07-18.

### Checkpoint A: Foundation

- [x] `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` pass.
  - Evidence: `pnpm verify` passed with 23 workspace tests on 2026-07-18.
- [x] Human approves the v1 IR and normalized Open-Meteo catalog.
  - Evidence: explicit request to complete Task 4 received on 2026-07-18.
- [x] `packages/core` has no MCP/OpenAI/database/framework dependency.
  - Evidence: `packages/core/test/dependencies.test.ts` passes in `pnpm verify`.
- [x] Approval received to start Phase 2.
  - Evidence: explicit request to complete Task 4 received on 2026-07-18.

## Phase 2: First complete vertical slice

- [x] Task 4: Generate the four-tool Open-Meteo proposal from a versioned template and validate every binding.
  - Evidence: `pnpm --filter @ainative/analyzer test` (7 tests passed), `pnpm --filter @ainative/analyzer typecheck`, `pnpm verify` (30 workspace tests passed), and `pnpm audit --prod` (no known vulnerabilities) on 2026-07-18.
- [x] Task 5: Persist drafts and expose review/publish API contracts.
  - Evidence: `pnpm --filter @ainative/db test` (6 tests passed), `pnpm --filter web test -- review-api` (8 tests passed), `pnpm --filter web typecheck`, `pnpm --filter web build`, `pnpm verify` (44 workspace tests passed), and `pnpm audit --prod` (no known vulnerabilities) on 2026-07-19.
- [x] Task 6: Execute a published read-only tool through the safe HTTP runtime.
  - Evidence: `pnpm --filter @ainative/runtime test` (25 tests passed), `pnpm --filter @ainative/runtime typecheck`, the fixture-driven Checkpoint B integration test, `pnpm --filter web build`, and `pnpm audit --prod` (no known vulnerabilities) on 2026-07-19.

### Checkpoint B: Non-visual vertical slice

- [x] Open-Meteo ingestion -> analysis -> review -> publish -> execution works.
  - Evidence: `packages/runtime/test/checkpoint-b.test.ts` passes with the pinned real Open-Meteo document and mocked upstream response on 2026-07-19.
- [x] Mutating, destructive, and sensitive-write proposals are disabled.
  - Evidence: analyzer safety tests and the published-interface assertion in the Checkpoint B integration test pass on 2026-07-19.
- [x] Full workspace quality commands pass.
  - Evidence: `pnpm verify` passed with 70 workspace tests on 2026-07-19.
- [x] Human approves runtime errors and logs.
  - Evidence: explicit Checkpoint B approval received after review of `docs/checkpoint-b.md` on 2026-07-19.

## Phase 3: Agent-native visual experience

- [x] Task 7: Adapt published interfaces to a hosted Streamable HTTP MCP endpoint.
  - Evidence: `pnpm --filter @ainative/mcp-adapter test`, `pnpm --filter @ainative/mcp-adapter typecheck`, `pnpm --filter web typecheck`, and `pnpm test:integration:mcp` passed on 2026-07-19.
- [x] Task 8: Render accessible chart/table/card MCP App widgets.
  - Evidence: `pnpm --filter @ainative/widget test` and `pnpm --filter @ainative/widget build` passed on 2026-07-19. The hosted adapter now exposes the official MCP Apps `ui://nativara/weather.html` resource and JSON fallback; `pnpm --filter @ainative/mcp-adapter test` and `pnpm --filter @ainative/mcp-adapter typecheck` passed on 2026-07-19. The current-conditions View was visually upgraded for the demo while preserving its validated data contract.
- [x] Task 9: Build the guided review-and-publish dashboard.
  - Evidence: redesigned the authoring workflow and added the operations dashboard for persisted deployment IDs, published MCP endpoints, and instance-local active MCP calls. `pnpm --filter web test` and `pnpm --filter web build` passed on 2026-07-19.

### Checkpoint C: Demo experience

- [x] Clean browser dashboard flow works.
  - Evidence: production Next.js build passes with the dashboard route and responsive authoring page on 2026-07-19.
- [x] MCP Inspector discovers and calls the hosted endpoint.
  - Evidence: user confirmed Inspector discovery and calls on 2026-07-19.
- [x] ChatGPT calls a template-produced tool and renders the chart inline.
  - Evidence: user confirmed inline ChatGPT rendering on 2026-07-19.
- [x] Backup screen recording captured.
  - Evidence: user confirmed the Phase 3 demo experience is complete on 2026-07-19.
- [x] Human approves visible demo experience.
  - Evidence: explicit Phase 3 completion approval received on 2026-07-19.

## Phase 4: Hardening and submission

- [x] Task 10: Deploy and verify the hosted end-to-end demo.
  - Evidence: fixed the merged Railway debug-logging build regression and removed automatic dashboard polling; `pnpm --filter web test -- page.test.ts`, `pnpm build`, and `pnpm lint` passed on 2026-07-20. On 2026-07-21, the Railway deployment returned HTTPS 200, the hosted dashboard reported one published MCP server with four enabled tools, `tools/list` and the MCP App widget resource discovery succeeded, and a real Open-Meteo `get_current_weather` call through the deployed MCP endpoint returned structured data. The public README now documents a no-rebuild judge path and connection steps.
  - Deployment contract: use `pnpm build` from the workspace root and `pnpm start` to run the web app; the build produces the widget bundle before building Next.js.
  - UI update: the authoring workspace now shares the landing-page inspection visual system and includes a weather-output example image; `pnpm build` and `pnpm lint` passed on 2026-07-21.
- [x] Task 11: Complete focused threat review and security regression tests.
  - Evidence: added `docs/threat-model.md`; added fixed-window MCP rate-limit regression tests, browser-security configuration checks, and existing OpenAPI/runtime/widget boundary suites to `pnpm test:security`. The public MCP route now enforces 60 requests/minute per deployment in each application instance; public error logging no longer emits database details; the document shell no longer loads third-party analytics; and baseline response security headers are configured. `pnpm test:security` and `pnpm audit --prod` passed on 2026-07-21. Railway deployed the revision and served the expected security headers.
- [x] Task 12: Finalize reproducible setup, architecture, verification, and demo docs.
  - Evidence: added `.env.example`, `docs/architecture.md`, `docs/verification.md`, `docs/demo-script.md`, `docs/threat-model.md`, and `pnpm test:e2e:hosted`. The hosted verifier passed against Railway on 2026-07-21, confirming the dashboard, four MCP tools, widget resource, and a real Open-Meteo call. The README now contains the public judge path and Codex/GPT-5.6 narrative.

### Checkpoint D: Complete

- [x] `pnpm verify` passes from a clean checkout.
  - Evidence: `pnpm install --frozen-lockfile` followed by `pnpm verify` passed in a temporary detached worktree on 2026-07-21 (17 test files, 81 tests, widget and Next.js production builds).
- [x] Hosted runtime behavior is verified against real Open-Meteo responses.
  - Evidence: `pnpm test:e2e:hosted` passed against Railway on 2026-07-21.
- [ ] Three-minute demo recording matches the deployed revision.
  - Evidence: public YouTube demo published at https://youtu.be/dCjVRAxmaJ8 on 2026-07-21. Confirm the recording matches the current Railway deployment before final submission.
- [x] README enables a new developer to run and test the project.
  - Evidence: README, `.env.example`, `docs/verification.md`, and `pnpm test:e2e:hosted` provide local and no-rebuild testing paths.
- [ ] Devpost submission materials are ready before July 21, 2026 at 5:00 PM PT.
  - External handoff: select the category and add the public YouTube URL to Devpost. The MIT license was committed on 2026-07-21.
