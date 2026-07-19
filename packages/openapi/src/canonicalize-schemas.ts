import type { JsonValue } from "@ainative/core";

import { OpenApiError } from "./errors.js";
import type { ParsedOpenApi } from "./parse.js";

type JsonObject = Record<string, JsonValue>;

function isObject(value: JsonValue | undefined): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function componentSchemas(document: ParsedOpenApi): JsonObject {
  const components = isObject(document.components) ? document.components : {};
  return isObject(components.schemas) ? components.schemas : {};
}

function rewriteSchema(
  value: JsonValue,
  schemas: JsonObject,
  stack: readonly string[] = [],
): JsonValue {
  if (Array.isArray(value)) {
    return value.map((item) => rewriteSchema(item, schemas, stack));
  }
  if (!isObject(value)) {
    return value;
  }
  if (typeof value.type === "string" && Object.hasOwn(schemas, value.type)) {
    if (stack.includes(value.type)) {
      throw new OpenApiError(
        "CYCLIC_REFERENCE",
        "The OpenAPI document contains a cyclic legacy schema type.",
      );
    }
    const component = rewriteSchema(schemas[value.type]!, schemas, [
      ...stack,
      value.type,
    ]);
    if (!isObject(component)) {
      throw new OpenApiError(
        "INVALID_OPENAPI",
        "A legacy schema type must name an object schema.",
      );
    }
    return {
      ...component,
      ...Object.fromEntries(
        Object.entries(value)
          .filter(([key]) => key !== "type")
          .map(([key, child]) => [key, rewriteSchema(child, schemas, stack)]),
      ),
    };
  }
  const rewritten = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      rewriteSchema(child, schemas, stack),
    ]),
  );
  if (value.type === "float") {
    rewritten.type = "number";
  } else if (value.type === "int") {
    rewritten.type = "integer";
  }
  return rewritten;
}

function rewriteSchemaFields(
  value: JsonValue,
  schemas: JsonObject,
): JsonValue {
  if (Array.isArray(value)) {
    return value.map((item) => rewriteSchemaFields(item, schemas));
  }
  if (!isObject(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      key === "schema"
        ? rewriteSchema(child, schemas)
        : rewriteSchemaFields(child, schemas),
    ]),
  );
}

export function canonicalizeLegacySchemas(
  document: ParsedOpenApi,
): ParsedOpenApi {
  const sourceSchemas = componentSchemas(document);
  const rewritten = rewriteSchemaFields(document, sourceSchemas) as ParsedOpenApi;
  const components = isObject(rewritten.components) ? rewritten.components : undefined;
  const schemas = isObject(components?.schemas) ? components.schemas : undefined;
  if (components === undefined || schemas === undefined) {
    return rewritten;
  }
  return {
    ...rewritten,
    components: {
      ...components,
      schemas: Object.fromEntries(
        Object.entries(schemas).map(([name, schema]) => [
          name,
          rewriteSchema(schema, sourceSchemas, [name]),
        ]),
      ),
    },
  };
}
