import { TextEncoder } from "node:util";

import type { DeploymentRecord } from "@ainative/db";
import type { OperationCatalog } from "@ainative/openapi";
import { describe, expect, it } from "vitest";

import {
  executeTool,
  RuntimeError,
  type HttpTransport,
  type RuntimeLogEvent,
} from "../src/index.js";

const encoder = new TextEncoder();
const inputSchema = {
  type: "object",
  properties: { latitude: { type: "number" } },
  required: ["latitude"],
  additionalProperties: false,
};
const upstreamSchema = {
  type: "object",
  properties: {
    current_weather: {
      type: "object",
      properties: { temperature: { type: "number" } },
      required: ["temperature"],
    },
  },
  required: ["current_weather"],
};
const outputSchema = {
  type: "object",
  properties: { currentWeather: upstreamSchema.properties.current_weather },
  required: ["currentWeather"],
  additionalProperties: false,
};

const catalog: OperationCatalog = {
  schemaVersion: "1",
  source: { openapiVersion: "3.0.3", title: "Weather", version: "1" },
  sourceHash: "a".repeat(64),
  catalogHash: "b".repeat(64),
  securitySchemes: [],
  operations: [
    {
      operationKey: "GET /forecast",
      method: "GET",
      path: "/forecast",
      servers: [{ url: "https://api.example.com" }],
      parameters: [
        {
          name: "latitude",
          location: "query",
          required: true,
          schema: { type: "number" },
        },
      ],
      responses: [
        {
          statusCode: "200",
          content: [{ mediaType: "application/json", schema: upstreamSchema }],
        },
      ],
      security: [],
      httpEffect: {
        readOnlyCandidate: true,
        mutating: false,
        destructive: false,
      },
    },
  ],
};

const deployment: DeploymentRecord = {
  deploymentId: "deployment-weather-r1",
  interfaceId: "weather",
  revision: 1,
  catalogHash: catalog.catalogHash,
  createdAt: "2026-07-19T00:00:00.000Z",
  definition: {
    schemaVersion: "1",
    id: "weather",
    revision: 1,
    system: {
      id: "weather-api",
      name: "Weather API",
      allowedOrigin: "https://api.example.com",
    },
    tools: [
      {
        id: "current-weather",
        name: "get_current_weather",
        title: "Get current weather",
        description: "Get the current temperature.",
        inputSchema,
        outputSchema,
        execution: {
          kind: "single",
          operation: {
            operationKey: "GET /forecast",
            parameterMappings: [
              {
                parameterName: "latitude",
                source: { kind: "input", path: ["latitude"] },
              },
            ],
            responseProjection: [
              { sourcePath: ["current_weather"], targetPath: ["currentWeather"] },
            ],
          },
        },
        safety: {
          readOnly: true,
          destructive: false,
          openWorld: true,
          sensitivity: "none",
          rationale: "Public weather read.",
        },
        availability: "enabled",
      },
    ],
    resources: [],
    uiComponents: [],
    safetyPolicies: [],
  },
};

const publicResolver = async () => [{ address: "93.184.216.34", family: 4 as const }];

function response(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return {
    status,
    headers: { "content-type": "application/json", ...headers },
    body: encoder.encode(JSON.stringify(body)),
  };
}

function options(transport: HttpTransport, logs: RuntimeLogEvent[] = []) {
  return {
    deployment,
    catalog,
    toolId: "current-weather",
    input: { latitude: 20.3 },
    requestId: "request-1",
    transport,
    resolveAddress: publicResolver,
    logger: { log: (event: RuntimeLogEvent) => logs.push(event) },
  };
}

describe("executeTool", () => {
  it("returns a validated tool result from a pinned mocked upstream", async () => {
    const logs: RuntimeLogEvent[] = [];
    const result = await executeTool(
      options(async (request) => {
        expect(request.target).toEqual({ address: "93.184.216.34", family: 4 });
        return response({ current_weather: { temperature: 29.4 } });
      }, logs),
    );

    expect(result).toEqual({
      toolId: "current-weather",
      output: { currentWeather: { temperature: 29.4 } },
    });
    expect(logs).toEqual([
      expect.objectContaining({
        event: "runtime_tool_completed",
        requestId: "request-1",
        operationKey: "GET /forecast",
        status: 200,
      }),
    ]);
  });

  it("rejects input fields that are not bound by the published tool schema", async () => {
    await expect(
      executeTool({
        ...options(async () => response({})),
        input: { latitude: 20.3, rawUrl: "https://internal.example" },
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  it("rejects private targets before transport", async () => {
    await expect(
      executeTool({
        ...options(async () => {
          throw new Error("transport must not run");
        }),
        resolveAddress: async () => [{ address: "127.0.0.1", family: 4 }],
      }),
    ).rejects.toMatchObject({ code: "NETWORK_POLICY_VIOLATION" });
  });

  it("rejects redirects without following their location", async () => {
    await expect(
      executeTool(
        options(async () =>
          response({}, 302, { location: "https://127.0.0.1/private" }),
        ),
      ),
    ).rejects.toMatchObject({ code: "UPSTREAM_REDIRECT" });
  });

  it("rejects responses larger than the configured byte limit", async () => {
    await expect(
      executeTool({
        ...options(async () => ({
          status: 200,
          headers: { "content-type": "application/json" },
          body: new Uint8Array(17),
        })),
        maxResponseBytes: 16,
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_RESPONSE_TOO_LARGE" });
  });

  it("aborts requests at the configured timeout", async () => {
    await expect(
      executeTool({
        ...options(
          async (request) =>
            new Promise((_, reject) => {
              request.signal.addEventListener("abort", () => reject(request.signal.reason));
            }),
        ),
        timeoutMs: 5,
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_TIMEOUT" });
  });

  it("rejects upstream JSON that violates the catalog response schema", async () => {
    await expect(
      executeTool(options(async () => response({ current_weather: { temperature: "hot" } }))),
    ).rejects.toMatchObject({ code: "UPSTREAM_SCHEMA_MISMATCH" });
  });

  it("injects credentials server-side and excludes secrets and bodies from failure logs", async () => {
    const logs: RuntimeLogEvent[] = [];
    const secret = "super-secret-token";
    const credentialed = structuredClone(deployment);
    credentialed.definition.system.credentialBindingId = "weather-credential";

    await expect(
      executeTool({
        ...options(async (request) => {
          expect(request.headers.authorization).toBe(`Bearer ${secret}`);
          throw new RuntimeError("UPSTREAM_ERROR", "Safe upstream failure.");
        }, logs),
        deployment: credentialed,
        resolveCredential: async () => ({ kind: "bearer", token: secret }),
      }),
    ).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });

    const serialized = JSON.stringify(logs);
    expect(logs).toEqual([
      expect.objectContaining({
        event: "runtime_tool_failed",
        requestId: "request-1",
        errorCode: "UPSTREAM_ERROR",
      }),
    ]);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain("current_weather");
    expect(serialized).not.toContain("authorization");
  });

  it("rejects credential values that could inject HTTP headers", async () => {
    const credentialed = structuredClone(deployment);
    credentialed.definition.system.credentialBindingId = "weather-credential";

    await expect(
      executeTool({
        ...options(async () => {
          throw new Error("transport must not run");
        }),
        deployment: credentialed,
        resolveCredential: async () => ({
          kind: "apiKey",
          headerName: "x-api-key",
          value: "secret\r\ninjected: true",
        }),
      }),
    ).rejects.toMatchObject({ code: "TOOL_UNAVAILABLE" });
  });

  it("classifies malformed persisted contracts as invalid bindings", async () => {
    const malformed = structuredClone(deployment);
    malformed.catalogHash = "not-a-hash";

    await expect(
      executeTool({ ...options(async () => response({})), deployment: malformed }),
    ).rejects.toMatchObject({ code: "INVALID_BINDING" });
  });
});
