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
- `packages/openapi/src/catalog.ts` — validated operation-catalog schemas and inferred types.
- `packages/openapi/test/` — normalization, reference, limit, source-fidelity, and pinned snapshot tests.
- `packages/analyzer/src/provider.ts` — strict untrusted proposal schema and pluggable `AnalysisProvider` contract.
- `packages/analyzer/src/templates/open-meteo.ts` — versioned four-tool template recognized by the pinned catalog hash.
- `packages/analyzer/src/validate-proposal.ts` — fail-closed catalog binding, safety, origin, and schema reconstruction.
- `packages/analyzer/test/` — template recognition and hallucinated binding/auth/safety rejection tests.
- `docs/checkpoint-a.md` — Foundation review evidence and human approval targets.

## Planned applications and packages

- `apps/web` — dashboard, product API routes, and hosted MCP transport.
- `packages/runtime` — validated and constrained upstream HTTP execution.
- `packages/mcp-adapter` — core representation to MCP tools/results/resources.
- `packages/widget` — allowlisted React summary, table, and chart components.
- `packages/db` — MongoDB collections, indexes, and repositories.

Remaining package entry points will be added here only after they exist.
