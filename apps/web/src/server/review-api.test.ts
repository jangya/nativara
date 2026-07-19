import { readFile } from "node:fs/promises";

import { TemplateAnalysisProvider } from "@ainative/analyzer";
import { ErrorEnvelopeSchema } from "@ainative/core";
import {
  DeploymentRecordSchema,
  MemoryReviewStore,
  ReviewReadyInterfaceRevisionSchema,
  ReviewRepository,
  SourceRecordSchema,
} from "@ainative/db";
import { describe, expect, it } from "vitest";

import {
  MAX_REVIEW_REQUEST_BYTES,
  createReviewApi,
} from "./review-api.js";
import { handleReviewRoute } from "./container.js";

const openMeteoFixture = new URL(
  "../../../../fixtures/open-meteo/openapi.yml",
  import.meta.url,
);

function jsonRequest(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function setupApi() {
  let sequence = 0;
  const repository = new ReviewRepository(new MemoryReviewStore(), {
    createId: (prefix) => `${prefix}-${++sequence}`,
    now: () => "2026-07-19T00:00:00.000Z",
  });
  const api = createReviewApi({
    repository,
    analysisProvider: new TemplateAnalysisProvider(),
    createRequestId: () => "request-1",
  });
  const sourceText = await readFile(openMeteoFixture, "utf8");
  return { api, repository, sourceText };
}

async function createReadyInterface() {
  const setup = await setupApi();
  const sourceResponse = await setup.api.ingestSource(
    jsonRequest("/api/sources", { source: setup.sourceText }),
  );
  const source = SourceRecordSchema.parse(await sourceResponse.json());
  const interfaceResponse = await setup.api.analyzeSource(
    jsonRequest("/api/interfaces", { sourceId: source.id }),
  );
  const draft = ReviewReadyInterfaceRevisionSchema.parse(
    await interfaceResponse.json(),
  );
  return { ...setup, source, draft };
}

describe("review API", () => {
  it("ingests, analyzes, and reads a validated Open-Meteo proposal", async () => {
    const { api, draft, source } = await createReadyInterface();

    const response = await api.getInterface(
      new Request(`http://localhost/api/interfaces/${draft.interfaceId}`),
      { id: draft.interfaceId },
    );
    const readDraft = ReviewReadyInterfaceRevisionSchema.parse(
      await response.json(),
    );

    expect(source.status).toBe("INGESTED");
    expect(response.status).toBe(200);
    expect(readDraft.definition.tools).toHaveLength(4);
  });

  it("allows safe review edits without changing operation bindings", async () => {
    const { api, draft } = await createReadyInterface();
    const originalExecution = structuredClone(
      draft.definition.tools[0]!.execution,
    );
    const request = jsonRequest("/edit", {
      title: "Current conditions",
      availability: "disabled",
      disabledReason: "Hidden for this deployment.",
    });

    const response = await api.editTool(request, {
      id: draft.interfaceId,
      toolId: "current-weather",
    });
    const edited = ReviewReadyInterfaceRevisionSchema.parse(
      await response.json(),
    );

    expect(edited.definition.tools[0]).toMatchObject({
      title: "Current conditions",
      availability: "disabled",
    });
    expect(edited.definition.tools[0]?.execution).toEqual(originalExecution);
  });

  it("rejects operation-binding edits with the common error envelope", async () => {
    const { api, draft } = await createReadyInterface();
    const response = await api.editTool(
      jsonRequest("/edit", {
        execution: {
          kind: "single",
          operation: { operationKey: "GET /invented", parameterMappings: [] },
        },
      }),
      { id: draft.interfaceId, toolId: "current-weather" },
    );

    const error = ErrorEnvelopeSchema.parse(await response.json());
    expect(response.status).toBe(400);
    expect(error.error).toMatchObject({
      code: "VALIDATION_ERROR",
      requestId: "request-1",
    });
  });

  it("publishes idempotently and edits a published design as revision two", async () => {
    const { api, draft } = await createReadyInterface();
    const publishRequest = () =>
      jsonRequest("/publish", { revision: draft.revision });

    const firstResponse = await api.publish(publishRequest(), {
      id: draft.interfaceId,
    });
    const secondResponse = await api.publish(publishRequest(), {
      id: draft.interfaceId,
    });
    const first = DeploymentRecordSchema.parse(await firstResponse.json());
    const second = DeploymentRecordSchema.parse(await secondResponse.json());
    const editResponse = await api.editTool(
      jsonRequest("/edit", { title: "Current conditions" }),
      { id: draft.interfaceId, toolId: "current-weather" },
    );
    const edited = ReviewReadyInterfaceRevisionSchema.parse(
      await editResponse.json(),
    );

    expect(second).toEqual(first);
    expect(edited.revision).toBe(2);
    expect(edited.definition.revision).toBe(2);
  });

  it("returns published deployment counts and active MCP calls for the dashboard", async () => {
    const { api, draft } = await createReadyInterface();
    await api.publish(jsonRequest("/publish", { revision: draft.revision }), {
      id: draft.interfaceId,
    });

    const response = await api.dashboard(new Request("http://localhost/api/dashboard"));

    await expect(response.json()).resolves.toMatchObject({
      deploymentCount: 1,
      publishedMcpServers: 1,
      activeMcpCalls: 0,
    });
  });

  it("validates malformed route input and returns no internal details", async () => {
    const { api } = await setupApi();
    const response = await api.analyzeSource(
      jsonRequest("/api/interfaces", { sourceId: "invalid id", extra: true }),
    );
    const body = ErrorEnvelopeSchema.parse(await response.json());

    expect(response.status).toBe(400);
    expect(body.error).toEqual({
      code: "VALIDATION_ERROR",
      message: "The request could not be validated.",
      requestId: "request-1",
    });
    expect(JSON.stringify(body)).not.toContain("stack");
  });

  it("rejects request bodies over the API byte limit", async () => {
    const { api } = await setupApi();
    expect(MAX_REVIEW_REQUEST_BYTES).toBeGreaterThan(0);
    const response = await api.ingestSource(
      jsonRequest("/api/sources", {
        source: " ".repeat(MAX_REVIEW_REQUEST_BYTES),
      }),
    );
    const body = ErrorEnvelopeSchema.parse(await response.json());

    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns the common error envelope when an interface is not found", async () => {
    const { api } = await setupApi();
    const response = await api.getInterface(
      new Request("http://localhost/api/interfaces/missing"),
      { id: "missing" },
    );
    const body = ErrorEnvelopeSchema.parse(await response.json());

    expect(response.status).toBe(404);
    expect(body.error).toMatchObject({
      code: "NOT_FOUND",
      requestId: "request-1",
    });
  });

  it("returns the common envelope when database initialization fails", async () => {
    expect(handleReviewRoute).toBeTypeOf("function");
    const response = await handleReviewRoute(
      () => Promise.reject(new Error("should not reach a handler")),
      () => Promise.reject(new Error("connection details must stay private")),
    );
    const body = ErrorEnvelopeSchema.parse(await response.json());

    expect(response.status).toBe(500);
    expect(body.error).toMatchObject({ code: "INTERNAL_ERROR" });
    expect(JSON.stringify(body)).not.toContain("connection details");
  });
});
