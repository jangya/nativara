import type { OperationBinding } from "@ainative/core";
import type { OperationRecord } from "@ainative/openapi";
import { describe, expect, it } from "vitest";

import { buildOperationRequest, RuntimeError } from "../src/index.js";

const operation: OperationRecord = {
  operationKey: "GET /v1/forecast",
  method: "GET",
  path: "/v1/forecast",
  servers: [{ url: "https://api.open-meteo.com" }],
  parameters: [
    {
      name: "latitude",
      location: "query",
      required: true,
      schema: { type: "number" },
    },
    {
      name: "hourly",
      location: "query",
      required: false,
      explode: false,
      schema: { type: "array", items: { type: "string" } },
    },
  ],
  responses: [],
  security: [],
  httpEffect: {
    readOnlyCandidate: true,
    mutating: false,
    destructive: false,
  },
};

const binding: OperationBinding = {
  operationKey: operation.operationKey,
  parameterMappings: [
    { parameterName: "latitude", source: { kind: "input", path: ["latitude"] } },
    {
      parameterName: "hourly",
      source: { kind: "literal", value: ["temperature_2m", "precipitation"] },
    },
  ],
};

describe("buildOperationRequest", () => {
  it("constructs the URL only from a validated origin, operation, and mappings", () => {
    const request = buildOperationRequest({
      allowedOrigin: "https://api.open-meteo.com",
      operation,
      binding,
      input: { latitude: 20.3 },
    });

    expect(request).toEqual({
      method: "GET",
      url: "https://api.open-meteo.com/v1/forecast?latitude=20.3&hourly=temperature_2m%2Cprecipitation",
      headers: { accept: "application/json" },
    });
  });

  it("rejects operation servers outside the published origin", () => {
    expect(() =>
      buildOperationRequest({
        allowedOrigin: "https://safe.example",
        operation,
        binding,
        input: { latitude: 20.3 },
      }),
    ).toThrowError(RuntimeError);
  });

  it("rejects mutating operations and bindings to undeclared parameters", () => {
    expect(() =>
      buildOperationRequest({
        allowedOrigin: "https://api.open-meteo.com",
        operation: { ...operation, method: "POST" },
        binding: {
          ...binding,
          parameterMappings: [
            ...binding.parameterMappings,
            { parameterName: "rawUrl", source: { kind: "literal", value: "x" } },
          ],
        },
        input: { latitude: 20.3 },
      }),
    ).toThrowError(RuntimeError);
  });

  it("substitutes and percent-encodes declared path parameters", () => {
    const request = buildOperationRequest({
      allowedOrigin: "https://api.open-meteo.com",
      operation: {
        ...operation,
        operationKey: "GET /stations/{stationId}",
        path: "/stations/{stationId}",
        parameters: [
          {
            name: "stationId",
            location: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
      },
      binding: {
        operationKey: "GET /stations/{stationId}",
        parameterMappings: [
          {
            parameterName: "stationId",
            source: { kind: "input", path: ["stationId"] },
          },
        ],
      },
      input: { stationId: "north/one" },
    });

    expect(request.url).toBe(
      "https://api.open-meteo.com/stations/north%2Fone",
    );
  });
});
