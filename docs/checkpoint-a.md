# Checkpoint A Review

Checkpoint A is technically verified and awaiting human approval. Task 4 has not started.

## Automated evidence

- `pnpm --filter @ainative/core test` — core contract and dependency-boundary tests pass.
- `pnpm --filter @ainative/openapi test` — 12 parser, reference, limit, fidelity, and normalization tests pass.
- `pnpm verify` — lint, workspace typecheck, 23 tests, and build pass.
- `pnpm audit --prod` — no known production-dependency vulnerabilities.

## v1 interface review target

- Contract: `packages/core/src/interface.ts`
- Valid fixture: `packages/core/test/fixtures/v1-interface.ts`
- The representation contains no MCP, OpenAI, database, or web-framework field or dependency.
- Enabled tools must be read-only, non-destructive, and must not write sensitive data.
- Execution plans resolve operation keys and declarative mappings; they contain no raw request URL, HTTP method, header, credential, or executable code.

## Open-Meteo catalog review target

- Snapshot: `packages/openapi/test/__snapshots__/normalize.test.ts.snap`
- Source SHA-256: `d007f1b50941ea6ff12329a18a902a686b0c2b645e8d268974629b9e547463dd`
- Catalog SHA-256: `5dfaa758fb1ddccf3943550ee348291e2f9abdc322d0b27ed0dbd2d50e29640b`
- Operations: one — `GET /v1/forecast`
- Parameters: 10 declared query parameters; latitude and longitude are required.
- Responses: declared `200` and `400` JSON responses.
- Server: declared path-level `https://api.open-meteo.com`.
- Authentication: none declared; normalized security schemes and requirements are empty.
- HTTP effect: read-only candidate, non-mutating, non-destructive.

## Human approval required

- [ ] Approve the `AINativeInterface` v1 contract.
- [ ] Approve the normalized Open-Meteo catalog.
- [ ] Approve starting Phase 2 with Task 4.
