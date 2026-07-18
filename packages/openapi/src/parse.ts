import { JsonSchemaSchema, type JsonValue } from "@ainative/core";
import { parseDocument } from "yaml";

import { OpenApiError } from "./errors.js";
import {
  MAX_DOCUMENT_DEPTH,
  MAX_DOCUMENT_NODES,
  MAX_SOURCE_BYTES,
  MAX_YAML_ALIASES,
} from "./limits.js";

export type ParsedOpenApi = Record<string, JsonValue> & { openapi: string };

function validateComplexity(value: JsonValue): void {
  let nodeCount = 0;
  const activeObjects = new WeakSet<object>();

  function visit(candidate: JsonValue, depth: number): void {
    if (depth > MAX_DOCUMENT_DEPTH) {
      throw new OpenApiError(
        "DOCUMENT_TOO_DEEP",
        "The OpenAPI document exceeds the maximum nesting depth.",
      );
    }
    nodeCount += 1;
    if (nodeCount > MAX_DOCUMENT_NODES) {
      throw new OpenApiError(
        "DOCUMENT_TOO_COMPLEX",
        "The OpenAPI document contains too many values.",
      );
    }
    if (candidate === null || typeof candidate !== "object") {
      return;
    }
    if (activeObjects.has(candidate)) {
      throw new OpenApiError(
        "PARSE_ERROR",
        "The OpenAPI document contains a cyclic YAML alias.",
      );
    }
    activeObjects.add(candidate);
    const children = Array.isArray(candidate)
      ? candidate
      : Object.values(candidate);
    children.forEach((child) => visit(child, depth + 1));
    activeObjects.delete(candidate);
  }

  visit(value, 0);
}

export function parseOpenApi(source: string): ParsedOpenApi {
  if (Buffer.byteLength(source, "utf8") > MAX_SOURCE_BYTES) {
    throw new OpenApiError(
      "SOURCE_TOO_LARGE",
      "The OpenAPI source exceeds the maximum allowed size.",
    );
  }

  let parsed: unknown;
  try {
    const document = parseDocument(source, { uniqueKeys: true });
    if (document.errors.length > 0) {
      throw new Error("Invalid JSON or YAML.");
    }
    parsed = document.toJS({ maxAliasCount: MAX_YAML_ALIASES });
  } catch {
    throw new OpenApiError(
      "PARSE_ERROR",
      "The source is not valid JSON or YAML with unique mapping keys.",
    );
  }

  const objectResult = JsonSchemaSchema.safeParse(parsed);
  if (!objectResult.success) {
    throw new OpenApiError(
      "INVALID_OPENAPI",
      "The OpenAPI document must be a JSON-serializable object.",
    );
  }
  validateComplexity(objectResult.data);

  const version = objectResult.data.openapi;
  if (typeof version !== "string" || !/^3\.(?:0|1)\.\d+$/u.test(version)) {
    throw new OpenApiError(
      "UNSUPPORTED_VERSION",
      "Only OpenAPI 3.0.x and 3.1.x documents are supported.",
    );
  }

  return objectResult.data as ParsedOpenApi;
}
