# Threat Model

## Scope

This review covers the public hackathon deployment: OpenAPI ingestion, deterministic interface proposals, persisted interface revisions, external API execution, the Streamable HTTP MCP endpoint, and the weather MCP App widget. Nativara does not make runtime LLM calls in this MVP.

## Assets and trust boundaries

| Boundary | Untrusted input | Asset protected | Primary controls |
| --- | --- | --- | --- |
| Source ingestion | Pasted or uploaded OpenAPI JSON/YAML | Parser availability and catalog integrity | Size, depth, reference, and parse-time bounds; local references only |
| Analysis proposal | Template/provider output | Published tool integrity | Catalog-grounded validation; unknown templates cannot publish |
| Persistence and review | Route bodies and IDs | Immutable revisions and deployment state | Zod validation, lifecycle transitions, compare-and-set persistence |
| Runtime | MCP tool arguments and upstream responses | Network boundary, credentials, output integrity | Published operation keys only, schema validation, server-side credential injection |
| Outbound HTTP | Published origin and DNS responses | Internal network and service availability | HTTPS-only, public-address validation, DNS pinning, redirects disabled, timeout and byte limit |
| MCP endpoint | JSON-RPC requests | Public endpoint availability and widget integrity | Enabled read-only tools only, fixed widget resource, 60 requests/minute/deployment in each app instance, and a bounded limiter key cache |
| Widget | Structured tool output | Host page and user | Declarative component selection, own-property path traversal, `textContent`, no generated markup |

## STRIDE review

| Threat | Abuse case | Mitigation and evidence |
| --- | --- | --- |
| Spoofing | A caller attempts to invoke an unpublished deployment or disabled tool. | Deployment/revision lookup and adapter filtering expose only immutable, enabled, read-only, non-destructive tools. |
| Tampering | A proposal invents an endpoint, parameter, output field, or unsafe enablement. | The analyzer reconstructs and validates bindings against the normalized catalog; regression tests reject hallucinated bindings and unsafe proposals. |
| Repudiation | An operator cannot determine which published operation executed. | Bounded runtime events include request ID, deployment, tool, operation key, duration, status, and response size—without bodies or secrets. |
| Information disclosure | Credentials, stack traces, request content, or upstream bodies leak through errors/logs. | Credentials are injected server-side; public errors are structured and generic; runtime tests assert secret and body omission; container debug/error logging was removed. |
| Denial of service | Oversized documents/responses, slow upstreams, redirects, or MCP request floods consume resources. | Ingestion and response byte limits, parser bounds, 8-second timeout, redirects disabled, bounded tool plans, and per-deployment MCP rate limiting. |
| Elevation of privilege | An MCP client attempts a write, supplies a raw URL, or changes an operation binding. | The runtime resolves validated operation keys only; writes/destructive/sensitive-write tools are disabled; review edits cannot alter execution bindings. |

## Residual risks and deployment posture

- The authoring dashboard is a single-owner hackathon control plane, not a multi-tenant product. Keep owner access behind Railway access controls before using it for non-demo systems.
- The in-memory MCP limiter is intentionally simple and applies per Railway application instance. It is a demo-path availability control, not distributed DDoS protection.
- Open-Meteo is a public, unauthenticated upstream. A temporary upstream outage is handled as a structured tool error; use the pinned fixture and recorded demo as the fallback.
- Runtime LLM analysis is explicitly out of scope. If introduced, model output must remain untrusted and pass the same catalog validation before publication.

## Security release checks

```bash
pnpm audit --prod
pnpm test:security
pnpm verify
```

The deployment also needs its owner access control, MongoDB credentials, and Railway environment variables managed outside the repository.
