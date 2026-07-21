# Implementation Plan: AI-Native Interface Platform MVP

## Checkpoint purpose

This document is the architecture and implementation plan only. No application code is included at this checkpoint. Implementation begins after human approval. **Nativara** is the recommended working product name, pending final confirmation.

The plan optimizes for a polished OpenAI Build Week submission by July 21, 2026, not for a general-purpose enterprise gateway. The primary demo ingests the official Open-Meteo OpenAPI document, proposes four read-only tools, publishes a hosted MCP endpoint, and renders an interactive forecast chart inside ChatGPT through MCP Apps.

## Assumptions

1. This is a greenfield TypeScript project. Planning artifacts are staged in `ai-native-interface-platform/`; the implementation repository will use the confirmed product name.
2. The deployed demo uses MongoDB and a Node-compatible application on Railway.
3. Open-Meteo is the first demo because its official OpenAPI document is public and requires no API key.
4. The hackathon runtime publishes read-only tools only. Mutating, destructive, or sensitive-write operations are classified and shown in review, but are disabled rather than implementing a rushed approval system.
5. The hackathon demo uses a deterministic, versioned Open-Meteo analysis template. It does not make runtime LLM calls or generate integration code. A future `LLMAnalysisProvider` may propose the same validated intermediate representation.
6. Authentication support is limited to no authentication, a manually configured bearer token, or a manually configured API-key header. Secrets never enter the interface representation or analysis-provider input.

## Success criteria

- A user can paste, upload, or select a bundled OpenAPI 3.x document and see a normalized operation catalog; remote URL ingestion is disabled.
- The bundled Open-Meteo analysis template proposes four tools whose endpoint, parameter, and response references all validate against the source document.
- Review clearly shows safety classifications and why any tool is disabled.
- Publishing creates an immutable interface version and a working Streamable HTTP MCP URL.
- ChatGPT can call at least one template-produced tool and render an inline, interactive chart from structured tool output.
- The repository has a one-command local setup, fixtures, automated tests, and a reproducible demo script.

## Deployment convention

The workspace root is the deployment build context. `pnpm build` first builds the MCP App widget, then the Next.js application, then type-checks the workspace. `pnpm dev` and `pnpm start` delegate to `apps/web` for local development and production startup respectively.

## Architecture decisions

### 1. One deployable application, explicit package boundaries

Use a pnpm workspace with one Next.js application. Keeping dashboard routes, HTTP APIs, and the generic MCP endpoint in one deployment removes cross-service deployment risk while package boundaries preserve the protocol-independent domain.

```text
nativara/
  apps/
    web/                    # Dashboard, route handlers, hosted /mcp/:deploymentId
  packages/
    core/                   # AINativeInterface v1 schemas; no MCP imports
    openapi/                # Parse, dereference, normalize, operation catalog
    analyzer/               # Pluggable analysis provider; deterministic template for MVP
    runtime/                # Safe HTTP execution from validated operation bindings
    mcp-adapter/            # Core IR -> MCP descriptors/results/resources
    widget/                 # React MCP App chart/table/card renderer bundle
    db/                     # MongoDB repositories, collection schemas, and indexes
  fixtures/
    open-meteo/             # Pinned demo spec and expected proposals
  tasks/
    plan.md
    todo.md
```

Dependency direction is enforced:

```text
OpenAPI document -> openapi -> core <- analyzer
                               |
                               v
                             runtime
                               |
                               v
                         mcp-adapter -> widget
                               |
                               v
                            apps/web

db implements repositories consumed by apps/web; core never imports db or MCP.
```

### 2. Publish data, not generated code

Publishing stores an immutable, validated `AINativeInterface` document. A generic runtime loads that document by deployment ID and exposes it through the MCP adapter. There is no per-customer code generation or build step.

This keeps probabilistic code generation out of the MVP and makes every published behavior traceable to a validated OpenAPI operation.

### 3. Versioned protocol-independent representation

The core contract is a Zod-validated, JSON-serializable discriminated model. TypeScript types are inferred from the schemas so runtime and compile-time contracts cannot drift.

```typescript
// packages/core/src/interface.ts (planned contract; implemented in Task 2)
interface AINativeInterface {
  schemaVersion: "1";
  id: string;
  revision: number;
  system: SystemDefinition;
  tools: ToolDefinition[];
  resources: ResourceDefinition[];
  uiComponents: UIComponentDefinition[];
  safetyPolicies: SafetyPolicy[];
}

interface SystemDefinition {
  id: string;
  name: string;
  allowedOrigin: string;
  credentialBindingId?: string; // Reference only; never a secret.
}

interface ToolDefinition {
  id: string;
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  outputSchema: JsonSchema;
  execution: ExecutionPlan;
  safety: SafetyClassification;
  availability: "enabled" | "disabled";
  disabledReason?: string;
  presentation?: PresentationDefinition;
}

type ExecutionPlan =
  | { kind: "single"; operation: OperationBinding }
  | { kind: "parallel"; operations: OperationBinding[]; maxConcurrency: number };

interface OperationBinding {
  operationKey: string; // Deterministic METHOD + path identity from normalization.
  parameterMappings: ParameterMapping[];
  responseProjection?: FieldProjection[];
}

interface SafetyClassification {
  readOnly: boolean;
  destructive: boolean;
  openWorld: boolean;
  sensitivity: "none" | "reads_sensitive" | "writes_sensitive";
  rationale: string;
}

type PresentationDefinition =
  | { kind: "chart"; componentId: string; mapping: ChartMapping }
  | { kind: "table"; componentId: string; mapping: TableMapping }
  | { kind: "summary"; componentId: string; mapping: SummaryMapping };
```

An `AnalysisProvider` may propose values for these fields, but it cannot add executable code, URLs, headers, authentication, or operations. In the MVP, `TemplateAnalysisProvider` loads a versioned proposal for the recognized Open-Meteo catalog. `operationKey`, mappings, projections, and schemas are always reconstructed or checked against the normalized catalog before persistence.

### 4. Deterministic ingestion and semantic analysis

The ingestion pipeline is:

1. Accept pasted JSON/YAML, an uploaded document, or the bundled Open-Meteo sample. Remote URL fetching is not exposed in the MVP.
2. Enforce byte, content-type, nesting-depth, reference-count, and parse-time limits at the upload boundary.
3. Parse OpenAPI 3.0/3.1, resolve local references, and reject unresolved or remote references in the MVP.
4. Produce a compact operation catalog with stable operation keys, parameters, request/response schemas, security requirements, and derived HTTP effects.
5. Ask the configured `AnalysisProvider` for a proposal. `TemplateAnalysisProvider` recognizes a versioned catalog signature and returns the pinned four-tool proposal; an unrecognized spec remains inspectable but cannot be published in the demo.
6. Validate the proposal against the catalog. Reject invented operations, parameters, fields, unsafe enablement, invalid names, and unsupported execution plans. Validation fails visibly; templates are fixed in code rather than repaired at runtime.

The provider boundary is intentionally narrow:

```typescript
// packages/analyzer/src/provider.ts (planned contract)
interface AnalysisProvider {
  analyze(catalog: OperationCatalog): Promise<UntrustedInterfaceProposal>;
}
```

A future `LLMAnalysisProvider` can use structured output to implement this contract, but its result must pass the identical deterministic validator. The demo and submission must describe this as future work, not as a currently running LLM feature.

Safety classification combines deterministic HTTP signals with semantic review:

- `GET` and `HEAD` start as read-only candidates but are not automatically trusted if the description signals side effects.
- `DELETE` is destructive and disabled.
- `POST`, `PUT`, and `PATCH` are mutating and disabled in the hackathon runtime.
- Security schemes and field names contribute sensitivity flags, but never override fail-closed publication rules.

### 5. Runtime execution boundary

The runtime never accepts a raw URL or HTTP method from a model call. It resolves a validated `operationKey`, constructs a request from allowlisted mappings, and sends it only to the published system origin.

Runtime controls:

- HTTPS only; DNS/IP checks prevent loopback, link-local, private, metadata, and rebinding targets.
- Redirects are disabled by default; any enabled redirect is revalidated.
- 8-second upstream timeout, 1 MiB response limit, bounded concurrency, and per-deployment rate limiting.
- Input and upstream output schema validation; predictable structured errors with no stack traces or secret values.
- Credentials are injected server-side from `credentialBindingId` after tool input validation.
- Logs contain request IDs, operation keys, status, duration, and byte counts, but not credentials or response bodies.

### 6. MCP is an adapter

`packages/mcp-adapter` converts enabled `ToolDefinition` records into MCP tool descriptors and maps core safety fields to MCP annotations. It also exposes widget resources and converts `ToolExecutionResult` into MCP `structuredContent`, text fallback content, and UI metadata.

The core package has no dependency on `@modelcontextprotocol/*`, OpenAI metadata, transport types, or widget resource URIs. A future adapter must be able to consume the same published interface document without migration.

OpenAI's current Apps SDK guidance supports this boundary: the MCP server owns tools/data/auth, the widget runs in an iframe, and structured tool data connects the two. It also requires accurate read-only/open-world/destructive hints and warns that all returned content is user-visible. See [Build your MCP server](https://developers.openai.com/apps-sdk/build/mcp-server).

### 7. UI rendering is selected, not generated

The MVP has three allowlisted, branded React components: `summary-card`, `data-table`, and `time-series-chart`. The versioned analysis template selects components and field mappings; no HTML or JavaScript is generated at runtime.

Execution and rendering stay separate:

```text
tool call
  -> validated upstream request
  -> validated structured result data
  -> validated PresentationDefinition
  -> MCP structuredContent + widget resource
  -> allowlisted React component in the host iframe
```

The chart widget receives only data and declarative presentation settings. It escapes labels, rejects arbitrary markup and URLs, applies a restrictive CSP, and has loading, empty, error, keyboard, and reduced-motion states. OpenAI recommends the MCP Apps bridge and delivers tool results to iframe components as `structuredContent`; see [Build your ChatGPT UI](https://developers.openai.com/apps-sdk/build/chatgpt-ui).

### 8. Product API and state transitions

The dashboard uses a small contract-first API with one error envelope:

```text
POST   /api/sources                       ingest and normalize a document
POST   /api/interfaces                    analyze a normalized source
GET    /api/interfaces/:id                read proposal and validation report
PATCH  /api/interfaces/:id/tools/:toolId  approve, rename, or disable a proposal
POST   /api/interfaces/:id/publish        publish an immutable revision
GET    /api/deployments/:id               deployment status and MCP URL
ALL    /mcp/:deploymentId                 Streamable HTTP MCP endpoint
```

All mutation routes validate JSON bodies and return:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request could not be validated.",
    "requestId": "req_...",
    "details": {}
  }
}
```

Lifecycle transitions are explicit and enforced server-side:

```text
INGESTED -> ANALYZING -> REVIEW_READY -> PUBLISHED
                 |             |
                 v             v
               FAILED        REJECTED
```

Publishing is idempotent for the same interface revision. Editing a published design creates a new draft revision rather than mutating the deployed contract.

### 9. Persistence

MongoDB stores source metadata and content hashes, normalized catalogs, interface drafts, immutable published revisions, deployment slugs, and encrypted credential bindings. Use the official Node driver and Zod boundary schemas rather than adding an ODM for the MVP. Unique compound indexes enforce revision identity, deployment slugs, and idempotent publication. Compare-and-set updates enforce lifecycle transitions without relying on multi-document transactions. Large raw source documents may be omitted after normalization for the demo fixture; no user secrets are stored in interface JSON.

Authentication for the dashboard itself is deliberately omitted from the public hackathon demo. The deployed instance is single-owner, protected by an unguessable admin token or hosting-level access control. Public MCP endpoints expose only published read-only tools.

### 10. Demo API and tool proposal target

Use the official [Open-Meteo OpenAPI document](https://github.com/open-meteo/open-meteo/blob/main/openapi.yml), which declares that no API key is required. The expected semantic interface is:

1. `get_current_weather` — compact summary card.
2. `get_daily_forecast` — daily table.
3. `get_hourly_forecast` — interactive time-series chart.
4. `compare_forecasts` — parallel calls for a small bounded set of locations and a comparison chart.

All four may bind to the same forecast operation with different validated parameter mappings and projections. That is a useful demonstration that the product designs an intent-oriented interface instead of mirroring endpoints one-for-one.

## Dependency graph and implementation order

```text
Task 1 fixture/constraints
  -> Task 2 core contract
     -> Task 3 ingestion
        -> Task 4 analyzer
           -> Task 5 persistence/review
              -> Task 6 safe runtime
                 -> Task 7 MCP adapter
                    -> Task 8 widget
                       -> Task 9 dashboard
                          -> Task 10 hosted E2E
                             -> Task 11 hardening
                                -> Task 12 submission readiness
```

## Task list

### Phase 1: Fail-fast foundation

#### Task 1: Pin the demo fixture and executable constraints

**Description:** Add the official Open-Meteo document as a pinned fixture, record its source hash/license, and add the workspace/test skeleton so subsequent tasks use a stable real API.

**Acceptance criteria:**
- [ ] The pinned fixture parses as OpenAPI 3.x and its source/hash are documented.
- [ ] Workspace scripts expose `lint`, `typecheck`, `test`, and `build` without application logic.
- [ ] A fixture smoke test proves the document is readable and below the configured ingestion limit.

**Verification:** `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build`

**Dependencies:** None

**Files likely touched:** `pnpm-workspace.yaml`, `package.json`, `fixtures/open-meteo/openapi.yml`, `fixtures/open-meteo/README.md`, `vitest.workspace.ts`

**Estimated scope:** Medium

#### Task 2: Implement the versioned core contract

**Description:** Implement Zod schemas for the interface, operations, safety, presentation, execution results, and structured errors with contract fixtures and no protocol imports.

**Acceptance criteria:**
- [ ] Valid v1 interface fixtures round-trip through JSON and Zod.
- [ ] Invented execution kinds, unsafe enabled writes, and malformed mappings fail with stable errors.
- [ ] A dependency test proves `packages/core` imports no MCP, OpenAI, database, or web framework module.

**Verification:** `pnpm --filter @ainative/core test && pnpm --filter @ainative/core typecheck`

**Dependencies:** Task 1

**Files likely touched:** `packages/core/src/interface.ts`, `packages/core/src/errors.ts`, `packages/core/src/index.ts`, `packages/core/test/interface.test.ts`, `packages/core/package.json`

**Estimated scope:** Medium

#### Task 3: Normalize OpenAPI into an operation catalog

**Description:** Parse JSON/YAML OpenAPI 3.0/3.1 documents, resolve local references, and emit stable operation records with deterministic schemas and HTTP-effect hints.

**Acceptance criteria:**
- [ ] Open-Meteo normalization produces stable snapshot output and operation keys.
- [ ] Unsupported versions, remote references, duplicate keys, excessive size/depth, and unresolved references fail safely.
- [ ] No normalized field, parameter, server, or auth scheme is absent from the source document.

**Verification:** `pnpm --filter @ainative/openapi test && pnpm --filter @ainative/openapi typecheck`

**Dependencies:** Task 2

**Files likely touched:** `packages/openapi/src/parse.ts`, `packages/openapi/src/normalize.ts`, `packages/openapi/src/limits.ts`, `packages/openapi/test/normalize.test.ts`, `packages/openapi/package.json`

**Estimated scope:** Medium

### Checkpoint A: Foundation

- [ ] Tasks 1-3 tests, lint, typecheck, and build pass.
- [ ] A human reviews the v1 IR and normalized Open-Meteo catalog.
- [ ] No MCP-specific field exists in `packages/core`.
- [ ] Do not proceed until this checkpoint is approved.

### Phase 2: First complete vertical slice

#### Task 4: Propose and validate template-driven tools

**Description:** Define the `AnalysisProvider` boundary, implement the versioned Open-Meteo `TemplateAnalysisProvider`, and validate its untrusted proposal against the normalized catalog.

**Acceptance criteria:**
- [ ] The recognized Open-Meteo catalog yields four named, described, safety-classified tools.
- [ ] Hallucinated operations, parameters, response fields, auth, or unsafe enablement are rejected.
- [ ] An unrecognized catalog is inspectable but fails publication with a clear `NO_ANALYSIS_TEMPLATE` error.

**Verification:** `pnpm --filter @ainative/analyzer test && pnpm --filter @ainative/analyzer typecheck`

**Dependencies:** Task 3

**Files likely touched:** `packages/analyzer/src/provider.ts`, `packages/analyzer/src/templates/open-meteo.ts`, `packages/analyzer/src/validate-proposal.ts`, `packages/analyzer/test/analyze.test.ts`, `packages/analyzer/package.json`

**Estimated scope:** Medium

#### Task 5: Persist drafts and expose the review API

**Description:** Add MongoDB repositories, collection indexes, and route handlers for ingestion, analysis, reading a proposal, editing safe review fields, and publishing an immutable revision.

**Acceptance criteria:**
- [ ] Invalid lifecycle transitions and edits to operation bindings are rejected.
- [ ] Repeated publish for one revision is idempotent and later edits create a new draft.
- [ ] Every route validates input/output and returns the common error envelope.

**Verification:** `pnpm --filter @ainative/db test && pnpm --filter web test -- review-api`

**Dependencies:** Task 4

**Files likely touched:** `packages/db/src/schema.ts`, `packages/db/src/repositories.ts`, `packages/db/test/repositories.test.ts`, `apps/web/src/app/api/interfaces/route.ts`, `apps/web/src/app/api/interfaces/[id]/route.ts`

**Estimated scope:** Medium

#### Task 6: Execute one published read-only tool safely

**Description:** Implement request construction and outbound execution for single-operation tools, including origin enforcement, input/output validation, time/size limits, and secret injection.

**Acceptance criteria:**
- [ ] A published Open-Meteo tool returns a validated `ToolExecutionResult` from a mocked upstream.
- [ ] Private targets, redirects, unbound parameters, oversized responses, timeouts, and schema failures are rejected.
- [ ] Error logs contain correlation metadata but no request credentials or response body.

**Verification:** `pnpm --filter @ainative/runtime test && pnpm --filter @ainative/runtime typecheck`

**Dependencies:** Task 5

**Files likely touched:** `packages/runtime/src/build-request.ts`, `packages/runtime/src/execute.ts`, `packages/runtime/src/network-policy.ts`, `packages/runtime/test/execute.test.ts`, `packages/runtime/package.json`

**Estimated scope:** Medium

### Checkpoint B: Non-visual vertical slice

- [ ] A real Open-Meteo spec can be ingested, analyzed from a fixture, reviewed, published, and invoked through the core runtime.
- [ ] All writes and destructive proposals remain disabled.
- [ ] Full workspace quality commands pass.
- [ ] Human reviews runtime logs and error behavior before MCP exposure.

### Phase 3: Agent-native visual experience

#### Task 7: Adapt published interfaces to MCP

**Description:** Add a stateless Streamable HTTP MCP endpoint that lists enabled tools, invokes the core runtime, publishes widget resources, and maps safety annotations accurately.

**Acceptance criteria:**
- [ ] MCP Inspector lists exactly the enabled tools with matching input/output schemas and annotations.
- [ ] Calling a tool returns validated `structuredContent`, a text fallback, and no secret/internal metadata.
- [ ] Unknown deployments/tools and disabled tools return stable protocol errors.

**Verification:** `pnpm --filter @ainative/mcp-adapter test && pnpm test:integration:mcp`

**Dependencies:** Task 6

**Files likely touched:** `packages/mcp-adapter/src/adapter.ts`, `packages/mcp-adapter/src/result.ts`, `packages/mcp-adapter/test/adapter.test.ts`, `apps/web/src/app/mcp/[deploymentId]/route.ts`, `packages/mcp-adapter/package.json`

**Estimated scope:** Medium

#### Task 8: Render the forecast widget

**Description:** Build the allowlisted React chart/table/card renderer as an MCP App resource, with the time-series chart as the polished demo path.

**Acceptance criteria:**
- [ ] Valid chart `structuredContent` renders responsively with accessible labels and keyboard-readable values.
- [ ] Invalid mappings, empty data, host approval delay, upstream errors, and reduced motion have intentional states.
- [ ] The widget CSP and bundle contain no arbitrary HTML execution, dynamic scripts, or unapproved network origins.

**Verification:** `pnpm --filter @ainative/widget test && pnpm --filter @ainative/widget build`; manual browser accessibility check

**Dependencies:** Task 7

**Files likely touched:** `packages/widget/src/App.tsx`, `packages/widget/src/components/TimeSeriesChart.tsx`, `packages/widget/src/bridge.ts`, `packages/widget/test/App.test.tsx`, `packages/widget/package.json`

**Estimated scope:** Medium

#### Task 9: Build the review-and-publish dashboard

**Description:** Implement one guided screen for source input, analysis progress, tool/safety review, publish status, and copyable MCP connection instructions.

**Acceptance criteria:**
- [ ] A user can complete the demo setup without editing JSON or leaving the flow.
- [ ] Tool safety, disabled reasons, validation failures, and deployment status are visible and accessible.
- [ ] Loading, retry, empty, narrow-screen, and keyboard paths work in a real browser.

**Verification:** `pnpm --filter web test && pnpm --filter web build && pnpm test:e2e:dashboard`

**Dependencies:** Task 8

**Files likely touched:** `apps/web/src/app/page.tsx`, `apps/web/src/components/SourceStep.tsx`, `apps/web/src/components/ToolReview.tsx`, `apps/web/src/components/DeploymentCard.tsx`, `apps/web/test/dashboard.test.tsx`

**Estimated scope:** Medium

### Checkpoint C: Demo experience

- [ ] Dashboard flow completes in a clean browser session.
- [ ] MCP Inspector calls the hosted tool successfully.
- [ ] ChatGPT connects to the endpoint and renders the chart inline.
- [ ] Capture a backup screen recording before any further change.
- [ ] Human approves the visible experience before hardening/polish.

### Phase 4: Hardening and submission

#### Task 10: Verify the hosted end-to-end demo

**Description:** Deploy the single Node application and MongoDB on Railway, seed the pinned demo, connect ChatGPT developer mode, and automate the non-ChatGPT portions of the critical path.

**Acceptance criteria:**
- [ ] Production health, dashboard, MCP discovery, tool call, and widget asset URLs succeed over HTTPS.
- [ ] A clean account/session can follow written connection steps and reproduce the demo.
- [ ] The primary flow and a fixture-backed fallback both work without source edits.

**Verification:** `pnpm test:e2e:hosted`; manual ChatGPT tool call and widget render

**Dependencies:** Task 9

**Files likely touched:** `apps/web/src/app/api/health/route.ts`, `scripts/seed-demo.ts`, `scripts/verify-hosted.ts`, `.env.example`, `README.md`

**Estimated scope:** Medium

#### Task 11: Run focused security and failure review

**Description:** Threat-model document ingestion, untrusted analysis proposals, outbound execution, public MCP calls, widget rendering, and secret/log boundaries; add regression tests for findings.

**Acceptance criteria:**
- [ ] SSRF, stored-script injection, schema abuse, secret exposure, oversized payload, and rate-limit cases have tests or explicit mitigations.
- [ ] Public deployment exposes only immutable, enabled, read-only tools.
- [ ] No critical/high finding remains open for the demo path.

**Verification:** `pnpm test:security && pnpm audit --prod && pnpm test`

**Dependencies:** Task 10

**Files likely touched:** `docs/threat-model.md`, `packages/openapi/test/security.test.ts`, `packages/runtime/test/security.test.ts`, `packages/widget/test/security.test.tsx`, `apps/web/test/rate-limit.test.ts`

**Estimated scope:** Medium

#### Task 12: Make the submission reproducible

**Description:** Finalize setup docs, architecture summary, a three-minute demo script, verification evidence, and a rollback/fallback checklist aligned to judging criteria.

**Acceptance criteria:**
- [ ] A new developer can install, test, seed, run, and connect the app from the README.
- [ ] The demo script visibly covers problem, semantic tool design, safety review, deployment, agent call, and inline UI.
- [ ] All quality gates pass from a clean checkout and the final demo recording is saved externally.

**Verification:** clean-checkout instructions plus `pnpm verify`

**Dependencies:** Task 11

**Files likely touched:** `README.md`, `docs/architecture.md`, `docs/demo-script.md`, `docs/verification.md`, `package.json`

**Estimated scope:** Medium

### Checkpoint D: Complete

- [ ] Unit, integration, E2E, security, lint, typecheck, and production build checks pass.
- [ ] Runtime behavior is verified against the hosted deployment, not only mocks.
- [ ] Documentation and the three-minute recording match the deployed revision.
- [ ] No scope item beyond the stated MVP blocks submission.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---:|---|
| Three-day implementation window | High | One deployment, one public API, read-only tools, three fixed UI components, checkpoints that stop expansion. |
| Template drifts from the upstream OpenAPI document | High | Pin the spec and template together by source/catalog hash; reject unknown signatures; validate every binding. |
| An uploaded spec declares a private or malicious upstream origin | High | Only recognized templates can publish; runtime still enforces HTTPS, DNS/IP checks, no redirects, and private-network denial. |
| Upstream response is malicious or huge | High | Treat as untrusted, cap bytes/depth, validate schema, escape UI text, reject arbitrary URLs/HTML. |
| ChatGPT connection or widget review friction | High | Test MCP Inspector first, follow current Apps SDK contracts, keep a custom fixture preview and recorded demo fallback. |
| Open-Meteo spec changes during judging | Medium | Pin the fixture and source hash; live API calls use only validated operations from the published revision. |
| Model/API cost or transient failure | Medium | Compact operation catalog, one bounded repair, cached analysis by source hash, offline fixture path. |
| Serverless transport mismatch | Medium | Prove a stateless MCP tool call on the chosen host in Task 7 before dashboard polish; switch host, not architecture, if needed. |

## Explicit non-goals

- Database, SOAP, or GraphQL ingestion.
- Automatic discovery from prose-only REST documentation.
- OAuth/SSO or general authentication negotiation.
- Enabling mutating or destructive generated tools.
- Per-deployment generated source code or containers.
- Multiple protocol adapters, multitenancy, billing, marketplace, or branded customer component uploads.
- Runtime LLM analysis or arbitrary generated HTML, JavaScript, request code, or data transforms.

## Decisions locked for implementation

1. Deploy the Node application and MongoDB on Railway.
2. Use ChatGPT developer mode as the primary demo host.
3. Accept the bundled sample plus pasted/uploaded documents; disable remote URL ingestion.
4. Use `TemplateAnalysisProvider` for the demo and describe LLM analysis only as a future provider.

## Remaining approval

- Confirm **Nativara** as the product and repository name. After confirmation, initialize the implementation repository at `Github/nativara` and copy these approved planning artifacts into it.

## Sources checked for this plan

- [OpenAI Apps SDK: Build your MCP server](https://developers.openai.com/apps-sdk/build/mcp-server)
- [OpenAI Apps SDK: Build your ChatGPT UI](https://developers.openai.com/apps-sdk/build/chatgpt-ui)
- [OpenAI API: MCP and Connectors](https://developers.openai.com/api/docs/guides/tools-connectors-mcp)
- [OpenAI model catalog](https://developers.openai.com/api/docs/models)
- [Open-Meteo OpenAPI document](https://github.com/open-meteo/open-meteo/blob/main/openapi.yml)
- [OpenAI Build Week](https://openai.devpost.com/)
