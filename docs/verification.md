# Verification Guide

## Local quality gate

```bash
pnpm install --frozen-lockfile
pnpm verify
```

Expected result: lint, TypeScript checks, all Vitest suites, widget build, and Next.js production build pass.

## Local authoring path

```bash
cp .env.example .env.local
# Set MONGODB_URI and MONGODB_DATABASE for a local MongoDB instance.
pnpm dev
```

Open `http://localhost:3000`, load the Open-Meteo sample, analyse it, review the four read-only tools, and publish the revision. Use the generated MCP endpoint in a compatible client.

## Hosted verification

```bash
pnpm test:e2e:hosted
```

The script checks the Railway dashboard, finds its published deployment, verifies MCP tool and widget-resource discovery, and makes one real read-only `get_current_weather` call. Override the target with `NATIVARA_BASE_URL` when verifying another HTTPS deployment.

## Security checks

```bash
pnpm audit --prod
pnpm test:security
```

See [`threat-model.md`](threat-model.md) for the reviewed boundaries, mitigations, and residual demo risks.
