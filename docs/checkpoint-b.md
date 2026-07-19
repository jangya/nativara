# Checkpoint B: Non-visual vertical slice

**Status:** Approved on 2026-07-19 after human review of the runtime logs and error behavior.

## Verified flow

The pinned real Open-Meteo document is parsed and normalized, analyzed by the deterministic versioned template, edited through the safe review allowlist, published as an immutable deployment, and invoked through the core runtime with a mocked upstream response.

The runtime resolves only the published operation key. Callers cannot supply a URL, HTTP method, header, credential, or operation binding. Execution is limited to enabled, read-only, non-destructive single-operation GET tools.

## Runtime controls

- Tool input, raw upstream JSON, projected output, and the final `ToolExecutionResult` are validated.
- The deployment catalog hash must match the supplied normalized catalog.
- The published HTTPS origin must match the catalog server.
- Every DNS result must be public; one vetted address is pinned into the TLS connection while the original hostname remains the TLS server name.
- Redirects are rejected, the upstream timeout defaults to 8 seconds, and the response limit defaults to 1 MiB.
- Bearer and API-key credentials are resolved and injected server-side after input validation. Unsafe header names and CR/LF/NUL credential values are rejected.
- Public runtime errors contain stable codes and generic messages without stack traces, credentials, request bodies, or upstream response bodies.

## Operational questions and signals

The structured events answer:

1. Which deployment, tool, and operation was invoked for a correlated request?
2. Did it complete or fail, and under which stable error category?
3. For successful calls, what were the upstream status, duration, and bounded response size?

Success fields:

```json
{
  "event": "runtime_tool_completed",
  "requestId": "request-1",
  "deploymentId": "deployment-interface-1-r1",
  "toolId": "current-weather",
  "operationKey": "GET /v1/forecast",
  "durationMs": 42,
  "status": 200,
  "responseBytes": 384
}
```

Failure fields:

```json
{
  "event": "runtime_tool_failed",
  "requestId": "request-1",
  "deploymentId": "deployment-interface-1-r1",
  "toolId": "current-weather",
  "operationKey": "GET /v1/forecast",
  "durationMs": 8001,
  "errorCode": "UPSTREAM_TIMEOUT"
}
```

The field allowlist deliberately excludes URLs, headers, credential binding values, tool input, response content, stack traces, and arbitrary error messages. Telemetry sink failures do not alter tool behavior.

## Error categories for approval

- `INVALID_BINDING` — persisted deployment/catalog data cannot be executed safely.
- `INVALID_INPUT` — caller input does not match the published tool schema.
- `NETWORK_POLICY_VIOLATION` — the origin or resolved addresses violate the outbound policy.
- `TOOL_UNAVAILABLE` — the tool, execution plan, or configured credential is unavailable.
- `UPSTREAM_REDIRECT` — an upstream attempted to redirect.
- `UPSTREAM_RESPONSE_TOO_LARGE` — declared or streamed response bytes exceeded the limit.
- `UPSTREAM_TIMEOUT` — the bounded upstream request timed out.
- `UPSTREAM_SCHEMA_MISMATCH` — media type, JSON, raw response, projection, or output validation failed.
- `UPSTREAM_ERROR` — the connection failed or the upstream returned a non-success status.

## Approval checkpoint

The structured log fields and stable error behavior above were approved on 2026-07-19. Metrics/tracing and transport-level request telemetry belong with the hosted MCP endpoint in Task 7; no public execution endpoint exists yet.
