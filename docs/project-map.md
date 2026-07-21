# Project Map

## Current foundation

- `AGENTS.md` — durable project constraints, commands, and engineering boundaries.
- `tasks/plan.md` — architecture, ordered tasks, and approval checkpoints.
- `tasks/todo.md` — task and checkpoint status.
- `fixtures/open-meteo/` — pinned real OpenAPI input used by the deterministic demo.
- `tests/` — workspace-level foundation and fixture checks.
- `packages/core/src/interface.ts` — protocol-independent `AINativeInterface` v1 schemas, inferred types, and fail-closed validation.
- `packages/core/src/errors.ts` — JSON-safe structured public error contracts.
- `packages/core/src/index.ts` — public `@ainative/core` entry point.
- `packages/core/test/` — v1 contract fixtures, boundary tests, and dependency guard.
- `packages/openapi/src/parse.ts` — bounded JSON/YAML parsing for OpenAPI 3.0/3.1.
- `packages/openapi/src/normalize.ts` — deterministic operation-catalog normalization and HTTP-effect hints.
- `packages/openapi/src/canonicalize-schemas.ts` — bounded canonicalization for declared legacy component types in the pinned Open-Meteo document.
- `packages/openapi/src/catalog.ts` — validated operation-catalog schemas and inferred types.
- `packages/openapi/test/` — normalization, reference, limit, source-fidelity, and pinned snapshot tests.
- `packages/analyzer/src/provider.ts` — strict untrusted proposal schema and pluggable `AnalysisProvider` contract.
- `packages/analyzer/src/templates/open-meteo.ts` — versioned four-tool template recognized by the pinned catalog hash.
- `packages/analyzer/src/validate-proposal.ts` — fail-closed catalog binding, safety, origin, and schema reconstruction.
- `packages/analyzer/test/` — template recognition and hallucinated binding/auth/safety rejection tests.
- `packages/db/src/schema.ts` — validated source, interface-revision, deployment, and safe-edit persistence contracts.
- `packages/db/src/repositories.ts` — lifecycle enforcement, immutable published revisions, idempotent publishing, and draft creation.
- `packages/db/src/mongo-store.ts` — official MongoDB-driver persistence with unique indexes and compare-and-swap updates.
- `packages/db/src/memory-store.ts` — deterministic repository test store.
- `packages/db/test/` — lifecycle, binding immutability, concurrency, revision, and publication tests.
- `apps/web/src/server/review-api.ts` — validated ingestion, analysis, review, and publish HTTP contracts with common error envelopes.
- `apps/web/src/server/container.ts` — lazy MongoDB-backed route dependencies with sanitized initialization failures.
- `apps/web/src/app/api/` — Next.js route-handler entry points for sources and interface review/publishing.
- `apps/web/src/app/mcp/[deploymentId]/route.ts` — stateless hosted MCP JSON-RPC endpoint that resolves only persisted deployment and catalog identifiers.
- `apps/web/src/app/api/dashboard/route.ts` — operations summary for persisted deployments and the instance-local active MCP call gauge.
- `apps/web/src/server/mcp-activity.ts` — minimal active MCP request gauge for the current application instance.
- `apps/web/src/server/mcp-rate-limit.ts` — bounded fixed-window availability control for public MCP requests in one application instance.
- `apps/web/next.config.ts` — baseline response security headers for dashboard and API routes.
- `apps/web/src/server/review-api.test.ts` — public API workflow, boundary, idempotence, and error-envelope tests.
- `packages/runtime/src/build-request.ts` — constrained OpenAPI parameter mapping and request construction for published read-only GET operations.
- `packages/runtime/src/network-policy.ts` — HTTPS DNS resolution policy with private/reserved address rejection and connection pinning.
- `packages/runtime/src/http-transport.ts` — redirect-free, timeout-aware, response-bounded Node HTTPS transport.
- `packages/runtime/src/execute.ts` — catalog-bound tool orchestration, credential injection, schema validation, projection, and structured telemetry.
- `packages/runtime/test/` — request, SSRF, limit, credential, schema, telemetry, and full Checkpoint B vertical-flow tests.
- `docs/checkpoint-a.md` — Foundation review evidence and human approval targets.
- `docs/checkpoint-b.md` — non-visual vertical-slice evidence and runtime error/log approval targets.
- `docs/architecture.md` — package boundaries, data flow, and deployment explanation for evaluators.
- `docs/threat-model.md` — Phase 4 trust-boundary review, mitigations, and residual demo risks.
- `docs/verification.md` — local, hosted, and security verification steps.
- `docs/demo-script.md` — time-boxed recording plan aligned to the submission requirements.
- `scripts/verify-hosted.mjs` — repeatable Railway dashboard, MCP discovery, widget-resource, and live-tool verification.

## Planned applications and packages

- `apps/web/src/app/page.tsx` — guided accessible source, deterministic-analysis review, safety, publishing, and connection-instructions dashboard.
- `packages/mcp-adapter/src/adapter.ts` — maps enabled read-only persisted tools to MCP descriptors, standards-based `ui://` resources, JSON fallbacks, and stable public errors.
- `packages/widget/src/App.tsx` — allowlisted accessible summary, table, and keyboard-readable chart renderer using declarative mappings only.
- `packages/widget/src/bridge.ts` — own-property-only structured-content path resolver.
- `packages/widget/src/weather-app.ts` — MCP Apps SDK View that renders Open-Meteo current conditions, daily cards, or hourly tables from structured tool results.
- `packages/widget/scripts/build-weather-widget.mjs` — minimal single-file HTML widget bundle build.

Remaining package entry points will be added here only after they exist.
