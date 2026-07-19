# Nativara

Bring your existing system. We’ll make it AI-native.

Nativara is a hackathon MVP that converts a REST/OpenAPI system into a small, safe, visual interface for AI agents. Its core representation is protocol-independent; MCP is the first output adapter.

## Current status

Tasks 1–6 and Checkpoints A–B are complete. The non-visual Open-Meteo flow now ingests, analyzes, reviews, publishes, and safely executes a validated read-only tool. Phase 3 is ready to begin with Task 7; see [`tasks/todo.md`](tasks/todo.md).

## Requirements

- Node.js 22 or newer
- pnpm 11

## Verify

```bash
pnpm install
pnpm verify
```

## Project documents

- [`tasks/plan.md`](tasks/plan.md) — approved architecture and task acceptance criteria
- [`tasks/todo.md`](tasks/todo.md) — current execution status
- [`tasks/context-workflow.md`](tasks/context-workflow.md) — thread and token-management workflow
- [`docs/project-map.md`](docs/project-map.md) — concise repository map
- [`fixtures/open-meteo/README.md`](fixtures/open-meteo/README.md) — fixture provenance and integrity details
