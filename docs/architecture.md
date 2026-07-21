# Architecture

Nativara treats an AI-native interface as validated data, not generated integration code. The core representation can feed multiple protocols; MCP is the first adapter.

```text
OpenAPI 3.x source
  → bounded parse + local-reference resolution
  → normalized operation catalog
  → deterministic proposal + catalog validation
  → reviewed immutable interface revision (MongoDB)
  → safe runtime + Streamable HTTP MCP adapter
  → structured result + allowlisted MCP App widget
```

## Package boundaries

| Package | Responsibility |
| --- | --- |
| `@ainative/core` | Zod-backed, JSON-serializable interface contract and public error types. It imports no database, MCP, OpenAI, or web-framework dependency. |
| `@ainative/openapi` | Parses OpenAPI 3.0/3.1 inputs, resolves local references, and produces a deterministic operation catalog. |
| `@ainative/analyzer` | Provides the versioned Open-Meteo template and rejects proposals that do not ground to the catalog. |
| `@ainative/db` | Stores sources, interface revisions, deployments, and lifecycle transitions through the official MongoDB driver. |
| `@ainative/runtime` | Builds approved HTTPS requests from operation bindings, enforces network policy, validates results, and emits bounded telemetry. |
| `@ainative/mcp-adapter` | Turns enabled read-only tools into MCP descriptors, structured responses, and a stable widget resource. |
| `@ainative/widget` | Renders the weather result using the MCP Apps bridge and declarative data only. |
| `apps/web` | Hosts the dashboard, review routes, and Streamable HTTP MCP endpoint. |

## Why proposal and publication are separate

An analysis provider can propose an interface, but it cannot decide what executes. Before persistence, Nativara validates names, operations, parameters, projections, schemas, origins, and safety classification against the catalog. Publishing then produces an immutable revision. The runtime resolves that stored operation key; a tool caller cannot send a raw URL, HTTP method, or credentials.

## Deployment

One Railway Node deployment hosts the Next.js dashboard and MCP route. MongoDB stores the interface lifecycle. The production build first bundles the widget, then builds Next.js, preserving the `ui://nativara/weather.html` resource used by compatible MCP clients.
