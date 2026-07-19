import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  MAX_DOCUMENT_DEPTH,
  MAX_REFERENCE_COUNT,
  MAX_SOURCE_BYTES,
  normalizeOpenApi,
  parseOpenApi,
} from "../src/index.js";

const openMeteoFixture = new URL(
  "../../../fixtures/open-meteo/openapi.yml",
  import.meta.url,
);

function documentWithPath(operation: Record<string, unknown>): string {
  return JSON.stringify({
    openapi: "3.1.0",
    info: { title: "Example", version: "1.0.0" },
    paths: { "/forecast": { get: operation } },
  });
}

describe("OpenAPI parsing limits", () => {
  it("parses JSON and YAML OpenAPI 3.0/3.1 documents", () => {
    const json = documentWithPath({ responses: { "200": { description: "OK" } } });
    const yaml = `
openapi: 3.0.3
info:
  title: Example
  version: 1.0.0
paths: {}
`;

    expect(parseOpenApi(json).openapi).toBe("3.1.0");
    expect(parseOpenApi(yaml).openapi).toBe("3.0.3");
  });

  it("rejects unsupported OpenAPI versions", () => {
    const source = JSON.stringify({
      openapi: "2.0",
      info: { title: "Example", version: "1" },
      paths: {},
    });

    expect(() => parseOpenApi(source)).toThrowError(
      expect.objectContaining({ code: "UNSUPPORTED_VERSION" }),
    );
  });

  it("rejects duplicate mapping keys", () => {
    const source = `
openapi: 3.0.0
info:
  title: Example
  title: Duplicate
  version: "1"
paths: {}
`;

    expect(() => parseOpenApi(source)).toThrowError(
      expect.objectContaining({ code: "PARSE_ERROR" }),
    );
  });

  it("rejects sources over the byte limit", () => {
    const source = " ".repeat(MAX_SOURCE_BYTES + 1);

    expect(() => parseOpenApi(source)).toThrowError(
      expect.objectContaining({ code: "SOURCE_TOO_LARGE" }),
    );
  });

  it("rejects documents over the nesting-depth limit", () => {
    let nested: Record<string, unknown> = {};
    for (let depth = 0; depth <= MAX_DOCUMENT_DEPTH; depth += 1) {
      nested = { child: nested };
    }
    const source = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Example", version: "1" },
      paths: {},
      nested,
    });

    expect(() => parseOpenApi(source)).toThrowError(
      expect.objectContaining({ code: "DOCUMENT_TOO_DEEP" }),
    );
  });
});

describe("OpenAPI normalization", () => {
  it("resolves local parameter and response-schema references", () => {
    const source = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Referenced API", version: "1" },
      paths: {
        "/forecast": {
          get: {
            parameters: [{ $ref: "#/components/parameters/Latitude" }],
            responses: {
              "200": {
                description: "OK",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/Forecast" },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        parameters: {
          Latitude: {
            name: "latitude",
            in: "query",
            required: true,
            schema: { type: "number", minimum: -90, maximum: 90 },
          },
        },
        schemas: {
          Forecast: {
            type: "object",
            properties: { temperature: { type: "number" } },
            required: ["temperature"],
          },
        },
      },
    });

    const catalog = normalizeOpenApi(source);

    expect(catalog.operations[0]?.parameters).toEqual([
      {
        name: "latitude",
        location: "query",
        required: true,
        schema: { maximum: 90, minimum: -90, type: "number" },
      },
    ]);
    expect(catalog.operations[0]?.responses[0]?.content[0]?.schema).toEqual({
      properties: { temperature: { type: "number" } },
      required: ["temperature"],
      type: "object",
    });
  });

  it("canonicalizes declared legacy component types and primitive aliases", () => {
    const source = JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Legacy schema API", version: "1" },
      paths: {
        "/weather": {
          get: {
            responses: {
              "200": {
                description: "OK",
                content: {
                  "application/json": {
                    schema: {
                      type: "object",
                      properties: { current: { type: "CurrentWeather" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          CurrentWeather: {
            type: "object",
            properties: {
              temperature: { type: "float" },
              weather_code: { type: "int" },
            },
            required: ["temperature", "weather_code"],
          },
        },
      },
    });

    expect(
      normalizeOpenApi(source).operations[0]?.responses[0]?.content[0]?.schema,
    ).toEqual({
      type: "object",
      properties: {
        current: {
          type: "object",
          properties: {
            temperature: { type: "number" },
            weather_code: { type: "integer" },
          },
          required: ["temperature", "weather_code"],
        },
      },
    });
  });

  it("merges local reference siblings without discarding declared fields", () => {
    const source = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Referenced API", version: "1" },
      paths: {
        "/forecast": {
          get: {
            responses: {
              "200": {
                description: "OK",
                content: {
                  "application/json": {
                    schema: {
                      $ref: "#/components/schemas/Forecast",
                      description: "Forecast response",
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: { Forecast: { type: "object" } },
      },
    });

    const catalog = normalizeOpenApi(source);

    expect(catalog.operations[0]?.responses[0]?.content[0]?.schema).toEqual({
      description: "Forecast response",
      type: "object",
    });
  });

  it("ignores reference siblings under OpenAPI 3.0 semantics", () => {
    const source = JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Referenced API", version: "1" },
      paths: {
        "/forecast": {
          get: {
            responses: {
              "200": {
                description: "OK",
                content: {
                  "application/json": {
                    schema: {
                      $ref: "#/components/schemas/Forecast",
                      description: "Ignored in OpenAPI 3.0",
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: { Forecast: { type: "object" } },
      },
    });

    const catalog = normalizeOpenApi(source);

    expect(catalog.operations[0]?.responses[0]?.content[0]?.schema).toEqual({
      type: "object",
    });
  });

  it("rejects remote, unresolved, and cyclic references", () => {
    const remote = documentWithPath({
      responses: {
        "200": {
          description: "OK",
          content: {
            "application/json": {
              schema: { $ref: "https://example.com/schema.json" },
            },
          },
        },
      },
    });
    const unresolved = documentWithPath({
      responses: {
        "200": {
          description: "OK",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Missing" },
            },
          },
        },
      },
    });
    const cyclic = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Example", version: "1" },
      paths: {},
      components: {
        schemas: {
          First: { $ref: "#/components/schemas/Second" },
          Second: { $ref: "#/components/schemas/First" },
        },
      },
    });

    expect(() => normalizeOpenApi(remote)).toThrowError(
      expect.objectContaining({ code: "REMOTE_REFERENCE" }),
    );
    expect(() => normalizeOpenApi(unresolved)).toThrowError(
      expect.objectContaining({ code: "UNRESOLVED_REFERENCE" }),
    );
    expect(() => normalizeOpenApi(cyclic)).toThrowError(
      expect.objectContaining({ code: "CYCLIC_REFERENCE" }),
    );
  });

  it("rejects documents over the local-reference limit", () => {
    const source = JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Reference-heavy API", version: "1" },
      paths: {},
      components: {
        schemas: { Target: { type: "string" } },
      },
      references: Array.from({ length: MAX_REFERENCE_COUNT + 1 }, () => ({
        $ref: "#/components/schemas/Target",
      })),
    });

    expect(() => normalizeOpenApi(source)).toThrowError(
      expect.objectContaining({ code: "TOO_MANY_REFERENCES" }),
    );
  });

  it("copies only declared servers, parameters, and security schemes", () => {
    const source = JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Secured API", version: "2" },
      servers: [
        { url: "https://primary.example.com" },
        { url: "https://fallback.example.com" },
      ],
      security: [{ bearerAuth: [] }],
      paths: {
        "/items/{id}": {
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              description: "Item identifier",
              schema: { type: "string" },
            },
          ],
          get: {
            operationId: "getItem",
            responses: { "200": { description: "Found" } },
          },
        },
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
          },
        },
      },
    });

    const catalog = normalizeOpenApi(source);

    expect(catalog.securitySchemes).toEqual([
      {
        name: "bearerAuth",
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    ]);
    expect(catalog.operations[0]).toMatchObject({
      operationKey: "GET /items/{id}",
      operationId: "getItem",
      servers: [
        { url: "https://primary.example.com" },
        { url: "https://fallback.example.com" },
      ],
      security: [
        { schemes: [{ schemeName: "bearerAuth", scopes: [] }] },
      ],
      parameters: [
        {
          name: "id",
          location: "path",
          required: true,
          description: "Item identifier",
          schema: { type: "string" },
        },
      ],
      httpEffect: {
        readOnlyCandidate: true,
        mutating: false,
        destructive: false,
      },
    });
  });

  it("normalizes the pinned Open-Meteo fixture deterministically", async () => {
    const source = await readFile(openMeteoFixture, "utf8");

    const first = normalizeOpenApi(source);
    const second = normalizeOpenApi(source);

    expect(first).toEqual(second);
    expect(first.operations.map((operation) => operation.operationKey)).toEqual([
      "GET /v1/forecast",
    ]);
    expect(first).toMatchSnapshot();
  });
});
