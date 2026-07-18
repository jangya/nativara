# Nativara

Nativara converts existing REST/OpenAPI systems into safe, visual, AI-native interfaces. The hackathon MVP publishes a validated, protocol-independent interface through an MCP adapter and renders an embedded MCP App widget.

## MVP boundaries

- REST and OpenAPI 3.x only.
- Bundled, pasted, or uploaded specifications; no remote specification fetching.
- The Open-Meteo demo uses a deterministic `TemplateAnalysisProvider`.
- Runtime LLM analysis is future work and must never be presented as implemented.
- Publish read-only tools only. Mutating, destructive, and sensitive-write tools remain disabled.
- Generate no integration source code, HTML, or JavaScript at runtime.

## Stack

- Node.js 22+, TypeScript, pnpm workspaces.
- Next.js application and React MCP App widget.
- MongoDB through the official Node driver; no ODM unless explicitly approved.
- Railway for the Node application and MongoDB.
- Zod schemas at external and persistence boundaries.

## Commands

- Install: `pnpm install`
- Lint: `pnpm lint`
- Typecheck: `pnpm typecheck`
- Test: `pnpm test`
- Build: `pnpm build`
- Full verification: `pnpm verify`

## Architecture rules

- `packages/core` is protocol-independent and imports no MCP, OpenAI, database, or web framework package.
- Protocol adapters consume the validated core representation; MCP is an output adapter.
- External specifications, API responses, tool inputs, and widget data are untrusted.
- The runtime resolves validated operation keys; it never accepts a raw URL or HTTP method from a tool call.
- Secrets stay server-side and never enter interface JSON, tool output, logs, fixtures, or prompts.
- UI components are allowlisted and driven by declarative presentation mappings.

## Engineering conventions

- Prefer named exports and explicit types at package boundaries.
- Keep JSON-serializable contracts validated by Zod and infer TypeScript types from schemas.
- Add a failing test before implementing behavior.
- Keep changes small, focused, and rollback-friendly.
- Do not add unrelated features or refactor adjacent code.
- Use structured errors without stack traces or secret values at public boundaries.

## Workflow

- Read the active task and checkpoint in `tasks/plan.md` before editing.
- Update `tasks/todo.md` with verification evidence after completing a task.
- Update `docs/project-map.md` when package responsibilities or entry points change.
- Run targeted verification after each increment and full verification at checkpoints.
- Commit only verified increments using conventional commit messages.
- Stop at approval checkpoints; do not begin the next phase automatically.
