import type {
  JsonValue,
  OperationBinding,
  ParameterMapping,
} from "@ainative/core";
import type { OperationRecord, ParameterRecord } from "@ainative/openapi";

import { runtimeFail } from "./errors.js";

type JsonObject = Record<string, JsonValue>;

export interface BuiltOperationRequest {
  method: "GET";
  url: string;
  headers: Record<string, string>;
}

export interface BuildOperationRequestInput {
  allowedOrigin: string;
  operation: OperationRecord;
  binding: OperationBinding;
  input: JsonObject;
}

function valueAtPath(input: JsonObject, path: readonly (string | number)[]) {
  let value: JsonValue | undefined = input;
  for (const segment of path) {
    if (value === null || typeof value !== "object") {
      return undefined;
    }
    value = Array.isArray(value)
      ? typeof segment === "number"
        ? value[segment]
        : undefined
      : typeof segment === "string"
        ? value[segment]
        : undefined;
  }
  return value;
}

function mappedValue(mapping: ParameterMapping, input: JsonObject) {
  return mapping.source.kind === "literal"
    ? mapping.source.value
    : valueAtPath(input, mapping.source.path);
}

function scalar(value: JsonValue): string {
  if (typeof value === "string" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return runtimeFail(
    "INVALID_BINDING",
    "Only scalar and scalar-array operation parameters are supported.",
  );
}

function parameterValues(value: JsonValue): string[] {
  return Array.isArray(value) ? value.map(scalar) : [scalar(value)];
}

function operationBaseUrl(operation: OperationRecord, allowedOrigin: string) {
  if (operation.servers.length !== 1) {
    return runtimeFail(
      "INVALID_BINDING",
      "Single-operation execution requires exactly one catalog server.",
    );
  }
  const server = new URL(operation.servers[0]!.url);
  if (
    server.protocol !== "https:" ||
    server.origin !== allowedOrigin ||
    server.username !== "" ||
    server.password !== ""
  ) {
    return runtimeFail(
      "NETWORK_POLICY_VIOLATION",
      "The catalog server is outside the published HTTPS origin.",
    );
  }
  const prefix = server.pathname === "/" ? "" : server.pathname.replace(/\/$/u, "");
  return new URL(`${prefix}${operation.path}`, allowedOrigin);
}

function declaredParameter(operation: OperationRecord, name: string) {
  const matches = operation.parameters.filter((item) => item.name === name);
  return matches.length === 1
    ? matches[0]!
    : runtimeFail("INVALID_BINDING", "A mapped operation parameter is not declared.");
}

function setPathParameter(url: URL, parameter: ParameterRecord, values: string[]) {
  if (parameter.style !== undefined && parameter.style !== "simple") {
    return runtimeFail("INVALID_BINDING", "The path parameter style is unsupported.");
  }
  const token = encodeURIComponent(`{${parameter.name}}`);
  if (!url.pathname.includes(token)) {
    return runtimeFail("INVALID_BINDING", "A path parameter has no matching template.");
  }
  url.pathname = url.pathname.replace(token, encodeURIComponent(values.join(",")));
}

function setQueryParameter(url: URL, parameter: ParameterRecord, values: string[]) {
  if (parameter.style !== undefined && parameter.style !== "form") {
    return runtimeFail("INVALID_BINDING", "The query parameter style is unsupported.");
  }
  if (values.length > 1 && parameter.explode !== true) {
    url.searchParams.append(parameter.name, values.join(","));
    return;
  }
  values.forEach((value) => url.searchParams.append(parameter.name, value));
}

export function buildOperationRequest(
  candidate: BuildOperationRequestInput,
): BuiltOperationRequest {
  if (
    candidate.operation.method !== "GET" ||
    !candidate.operation.httpEffect.readOnlyCandidate ||
    candidate.operation.httpEffect.mutating ||
    candidate.operation.httpEffect.destructive ||
    candidate.binding.operationKey !== candidate.operation.operationKey
  ) {
    return runtimeFail("INVALID_BINDING", "Only a bound read-only GET operation may execute.");
  }
  const url = operationBaseUrl(candidate.operation, candidate.allowedOrigin);
  for (const mapping of candidate.binding.parameterMappings) {
    const parameter = declaredParameter(candidate.operation, mapping.parameterName);
    if (parameter.location !== "path" && parameter.location !== "query") {
      return runtimeFail("INVALID_BINDING", "Header and cookie mappings are not supported.");
    }
    const value = mappedValue(mapping, candidate.input);
    if (value === undefined) {
      if (parameter.required) {
        return runtimeFail("INVALID_INPUT", "A required mapped input is missing.");
      }
      continue;
    }
    const values = parameterValues(value);
    if (parameter.location === "path") {
      setPathParameter(url, parameter, values);
    } else {
      setQueryParameter(url, parameter, values);
    }
  }
  if (/%7B[^/]+%7D/iu.test(url.pathname)) {
    return runtimeFail("INVALID_BINDING", "The operation path is not fully bound.");
  }
  return {
    method: "GET",
    url: url.toString(),
    headers: { accept: "application/json" },
  };
}
