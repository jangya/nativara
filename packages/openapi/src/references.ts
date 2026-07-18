import type { JsonValue } from "@ainative/core";

import { OpenApiError } from "./errors.js";
import { MAX_DOCUMENT_NODES, MAX_REFERENCE_COUNT } from "./limits.js";
import type { ParsedOpenApi } from "./parse.js";

function isObject(value: JsonValue): value is Record<string, JsonValue> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function decodePointerSegment(segment: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    throw new OpenApiError(
      "INVALID_REFERENCE",
      "A local reference contains an invalid JSON Pointer segment.",
    );
  }
  if (/~(?:[^01]|$)/u.test(decoded)) {
    throw new OpenApiError(
      "INVALID_REFERENCE",
      "A local reference contains an invalid JSON Pointer escape.",
    );
  }
  return decoded.replace(/~1/gu, "/").replace(/~0/gu, "~");
}

function resolvePointer(document: ParsedOpenApi, reference: string): JsonValue {
  if (!reference.startsWith("#/")) {
    throw new OpenApiError(
      "REMOTE_REFERENCE",
      "Only local JSON Pointer references are supported.",
    );
  }
  const segments = reference.slice(2).split("/").map(decodePointerSegment);
  let current: JsonValue = document;
  for (const segment of segments) {
    if (!isObject(current) || !Object.hasOwn(current, segment)) {
      throw new OpenApiError(
        "UNRESOLVED_REFERENCE",
        "A local OpenAPI reference could not be resolved.",
      );
    }
    current = current[segment]!;
  }
  return current;
}

export function resolveLocalReferences(document: ParsedOpenApi): ParsedOpenApi {
  let referenceCount = 0;
  let resolvedNodeCount = 0;

  function resolve(value: JsonValue, referenceStack: readonly string[]): JsonValue {
    resolvedNodeCount += 1;
    if (resolvedNodeCount > MAX_DOCUMENT_NODES) {
      throw new OpenApiError(
        "DOCUMENT_TOO_COMPLEX",
        "The resolved OpenAPI document contains too many values.",
      );
    }
    if (Array.isArray(value)) {
      return value.map((item) => resolve(item, referenceStack));
    }
    if (!isObject(value)) {
      return value;
    }
    if (Object.hasOwn(value, "$ref")) {
      if (typeof value.$ref !== "string") {
        throw new OpenApiError(
          "INVALID_REFERENCE",
          "Reference objects must contain a string $ref field.",
        );
      }
      referenceCount += 1;
      if (referenceCount > MAX_REFERENCE_COUNT) {
        throw new OpenApiError(
          "TOO_MANY_REFERENCES",
          "The OpenAPI document contains too many references.",
        );
      }
      if (!value.$ref.startsWith("#/")) {
        throw new OpenApiError(
          "REMOTE_REFERENCE",
          "Remote OpenAPI references are not supported.",
        );
      }
      if (referenceStack.includes(value.$ref)) {
        throw new OpenApiError(
          "CYCLIC_REFERENCE",
          "The OpenAPI document contains a cyclic reference.",
        );
      }
      const nextStack = [
        ...referenceStack,
        value.$ref,
      ];
      const referenced = resolve(resolvePointer(document, value.$ref), nextStack);
      if (document.openapi.startsWith("3.0.")) {
        return referenced;
      }
      const siblingKeys = Object.keys(value)
        .filter((key) => key !== "$ref")
        .sort(compareStrings);
      if (siblingKeys.length === 0) {
        return referenced;
      }
      if (!isObject(referenced)) {
        throw new OpenApiError(
          "INVALID_REFERENCE",
          "References with sibling fields must resolve to an object.",
        );
      }
      return {
        ...referenced,
        ...Object.fromEntries(
          siblingKeys.map((key) => [key, resolve(value[key]!, nextStack)]),
        ),
      };
    }

    return Object.fromEntries(
      Object.keys(value)
        .sort(compareStrings)
        .map((key) => [key, resolve(value[key]!, referenceStack)]),
    );
  }

  return resolve(document, []) as ParsedOpenApi;
}
