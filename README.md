# Nativara

Bring your existing system. We’ll make it AI-native.

Nativara is a hackathon MVP that converts a REST/OpenAPI system into a small, safe, visual interface for AI agents. Its core representation is protocol-independent; MCP is the first output adapter.

## Current status

Task 1 is complete: the workspace quality gates and pinned Open-Meteo fixture are verified. Task 2—the protocol-independent interface contract—is the next implementation checkpoint. Application packages are added incrementally according to [`tasks/plan.md`](tasks/plan.md).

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
