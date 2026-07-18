# Nativara

Bring your existing system. We’ll make it AI-native.

Nativara is a hackathon MVP that converts a REST/OpenAPI system into a small, safe, visual interface for AI agents. Its core representation is protocol-independent; MCP is the first output adapter.

## Current status

Tasks 1–3 are complete and all automated Checkpoint A gates pass. The protocol-independent v1 interface and deterministic Open-Meteo catalog now await human approval before Phase 2 begins; see [`docs/checkpoint-a.md`](docs/checkpoint-a.md). Task 4 has not started.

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
