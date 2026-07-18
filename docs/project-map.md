# Project Map

## Current foundation

- `AGENTS.md` — durable project constraints, commands, and engineering boundaries.
- `tasks/plan.md` — architecture, ordered tasks, and approval checkpoints.
- `tasks/todo.md` — task and checkpoint status.
- `fixtures/open-meteo/` — pinned real OpenAPI input used by the deterministic demo.
- `tests/` — workspace-level foundation and fixture checks.

## Planned applications and packages

- `apps/web` — dashboard, product API routes, and hosted MCP transport.
- `packages/core` — protocol-independent AI-native interface schemas.
- `packages/openapi` — OpenAPI parsing and deterministic normalization.
- `packages/analyzer` — analysis-provider contract and Open-Meteo template.
- `packages/runtime` — validated and constrained upstream HTTP execution.
- `packages/mcp-adapter` — core representation to MCP tools/results/resources.
- `packages/widget` — allowlisted React summary, table, and chart components.
- `packages/db` — MongoDB collections, indexes, and repositories.

Package entry points will be added here only after they exist.
