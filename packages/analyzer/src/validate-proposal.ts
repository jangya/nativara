import {
  AINativeInterfaceSchema,
  type JsonSchema,
  type JsonValue,
  type OperationBinding,
  type ToolDefinition,
} from "@ainative/core";
import type {
  OperationCatalog,
  OperationRecord,
  ParameterRecord,
} from "@ainative/openapi";

import { AnalyzerError, type AnalyzerErrorCode } from "./errors.js";
import {
  UntrustedInterfaceProposalSchema,
  type ProposedTool,
  type UntrustedInterfaceProposal,
  type ValidatedInterfaceProposal,
} from "./provider.js";

type JsonObject = Record<string, JsonValue>;

function fail(code: AnalyzerErrorCode, message: string): never {
  throw new AnalyzerError(code, message);
}

function asObject(value: JsonValue | undefined): JsonObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : undefined;
}

function stableValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map(stableValue);
  }
  const object = asObject(value);
  if (object === undefined) {
    return value;
  }
  return Object.fromEntries(
    Object.keys(object)
      .sort()
      .map((key) => [key, stableValue(object[key]!)]),
  );
}

function schemasEqual(left: JsonSchema, right: JsonSchema): boolean {
  return JSON.stringify(stableValue(left)) === JSON.stringify(stableValue(right));
}

function valueMatchesSchema(value: JsonValue, schema: JsonSchema): boolean {
  const enumValues = schema.enum;
  if (
    Array.isArray(enumValues) &&
    !enumValues.some(
      (candidate) =>
        JSON.stringify(stableValue(candidate)) ===
        JSON.stringify(stableValue(value)),
    )
  ) {
    return false;
  }
  switch (schema.type) {
    case "boolean":
      return typeof value === "boolean";
    case "string":
      return typeof value === "string";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "number":
    case "float":
      return typeof value === "number";
    case "array": {
      if (!Array.isArray(value)) {
        return false;
      }
      const items = asObject(schema.items);
      return items === undefined || value.every((item) => valueMatchesSchema(item, items));
    }
    case "object":
      return asObject(value) !== undefined;
    default:
      return true;
  }
}

function addRequired(schema: JsonObject, propertyName: string): void {
  const required = Array.isArray(schema.required)
    ? schema.required.filter((item): item is string => typeof item === "string")
    : [];
  if (!required.includes(propertyName)) {
    schema.required = [...required, propertyName].sort();
  }
}

function insertSchemaAtPath(
  root: JsonObject,
  path: readonly (string | number)[],
  leaf: JsonSchema,
  required: boolean,
  errorCode: AnalyzerErrorCode,
): void {
  if (path.length === 0 || path.some((segment) => typeof segment !== "string")) {
    return fail(errorCode, "Schema paths must contain only named fields.");
  }
  let current = root;
  path.forEach((rawSegment, index) => {
    const segment = rawSegment as string;
    const properties = (asObject(current.properties) ?? {}) as JsonObject;
    current.properties = properties;
    const isLeaf = index === path.length - 1;
    if (isLeaf) {
      const existing = asObject(properties[segment]);
      if (existing !== undefined && !schemasEqual(existing, leaf)) {
        return fail(errorCode, `Field ${path.join(".")} has conflicting schemas.`);
      }
      properties[segment] = structuredClone(leaf);
      if (required) {
        addRequired(current, segment);
      }
      return;
    }
    const next = asObject(properties[segment]);
    if (next === undefined) {
      properties[segment] = {
        type: "object",
        properties: {},
        additionalProperties: false,
      };
    } else if (next.type !== "object") {
      return fail(errorCode, `Field ${path.join(".")} crosses a non-object schema.`);
    }
    if (required) {
      addRequired(current, segment);
    }
    current = asObject(properties[segment])!;
  });
}

function findParameter(
  operation: OperationRecord,
  parameterName: string,
): ParameterRecord {
  const matches = operation.parameters.filter(
    (parameter) => parameter.name === parameterName,
  );
  if (matches.length !== 1) {
    return fail(
      "UNKNOWN_PARAMETER",
      `Operation ${operation.operationKey} does not declare one unambiguous ${parameterName} parameter.`,
    );
  }
  return matches[0]!;
}

function responseSchema(operation: OperationRecord): JsonSchema {
  const response = operation.responses.find((candidate) =>
    /^2\d\d$/u.test(candidate.statusCode),
  );
  const content = response?.content.find(
    (candidate) => candidate.mediaType === "application/json",
  );
  if (content?.schema === undefined) {
    return fail(
      "UNKNOWN_RESPONSE_FIELD",
      `Operation ${operation.operationKey} has no JSON success response schema.`,
    );
  }
  return content.schema;
}

function schemaAtPath(
  schema: JsonSchema,
  path: readonly (string | number)[],
): JsonSchema | undefined {
  let current: JsonObject | undefined = schema;
  for (const segment of path) {
    if (typeof segment === "number") {
      current = asObject(current.items);
    } else {
      const properties = asObject(current.properties);
      current = properties === undefined ? undefined : asObject(properties[segment]);
    }
    if (current === undefined) {
      return undefined;
    }
  }
  return current;
}

function validateSafety(tool: ProposedTool, operations: OperationRecord[]): void {
  const readOnly = operations.every(
    (operation) =>
      operation.httpEffect.readOnlyCandidate &&
      !operation.httpEffect.mutating &&
      !operation.httpEffect.destructive,
  );
  const destructive = operations.some(
    (operation) => operation.httpEffect.destructive,
  );
  const safeToEnable = readOnly && !destructive;
  if (tool.availability === "enabled" && !safeToEnable) {
    return fail(
      "UNSAFE_ENABLEMENT",
      `Tool ${tool.name} cannot enable a mutating or destructive operation.`,
    );
  }
  if (
    tool.safety.readOnly !== readOnly ||
    tool.safety.destructive !== destructive ||
    tool.safety.openWorld !== true ||
    tool.safety.sensitivity !== "none"
  ) {
    return fail(
      "INVALID_SAFETY_CLASSIFICATION",
      `Tool ${tool.name} safety does not match its catalog operations.`,
    );
  }
}

function validateBinding(
  operation: OperationRecord,
  binding: OperationBinding,
  inputSchema: JsonObject,
): JsonSchema {
  if (operation.security.length > 0) {
    return fail(
      "UNSUPPORTED_AUTH",
      `Operation ${operation.operationKey} requires authentication that a proposal cannot supply.`,
    );
  }
  const mappedNames = new Set<string>();
  for (const mapping of binding.parameterMappings) {
    const parameter = findParameter(operation, mapping.parameterName);
    if (parameter.location === "header" || parameter.location === "cookie") {
      return fail(
        "UNSUPPORTED_PARAMETER_LOCATION",
        `Proposals cannot bind ${parameter.location} parameters.`,
      );
    }
    if (parameter.schema === undefined) {
      return fail(
        "INVALID_PARAMETER_SOURCE",
        `Parameter ${parameter.name} has no schema to validate against.`,
      );
    }
    mappedNames.add(parameter.name);
    if (mapping.source.kind === "literal") {
      if (!valueMatchesSchema(mapping.source.value, parameter.schema)) {
        return fail(
          "INVALID_PARAMETER_SOURCE",
          `Literal for ${parameter.name} does not match its catalog schema.`,
        );
      }
    } else {
      insertSchemaAtPath(
        inputSchema,
        mapping.source.path,
        parameter.schema,
        parameter.required,
        "INVALID_PARAMETER_SOURCE",
      );
    }
  }
  const missing = operation.parameters.find(
    (parameter) => parameter.required && !mappedNames.has(parameter.name),
  );
  if (missing !== undefined) {
    return fail(
      "MISSING_REQUIRED_PARAMETER",
      `Required parameter ${missing.name} is not mapped.`,
    );
  }

  const outputSchema: JsonObject = {
    type: "object",
    properties: {},
    additionalProperties: false,
  };
  const upstreamSchema = responseSchema(operation);
  for (const field of binding.responseProjection ?? []) {
    const sourceSchema = schemaAtPath(upstreamSchema, field.sourcePath);
    if (sourceSchema === undefined) {
      return fail(
        "UNKNOWN_RESPONSE_FIELD",
        `Response field ${field.sourcePath.join(".")} is not declared by ${operation.operationKey}.`,
      );
    }
    insertSchemaAtPath(
      outputSchema,
      field.targetPath,
      sourceSchema,
      true,
      "UNKNOWN_RESPONSE_FIELD",
    );
  }
  return outputSchema;
}

function operationFor(
  catalog: OperationCatalog,
  operationKey: string,
): OperationRecord {
  const operation = catalog.operations.find(
    (candidate) => candidate.operationKey === operationKey,
  );
  if (operation === undefined) {
    return fail(
      "UNKNOWN_OPERATION",
      `The proposal references unknown operation ${operationKey}.`,
    );
  }
  return operation;
}

function validateTool(
  catalog: OperationCatalog,
  tool: ProposedTool,
): { tool: ToolDefinition; operations: OperationRecord[] } {
  const inputSchema: JsonObject = {
    type: "object",
    properties: {},
    additionalProperties: false,
  };
  const bindings =
    tool.execution.kind === "single"
      ? [tool.execution.operation]
      : tool.execution.operations;
  const operations = bindings.map((binding) =>
    operationFor(catalog, binding.operationKey),
  );
  const projectedSchemas = bindings.map((binding, index) =>
    validateBinding(operations[index]!, binding, inputSchema),
  );
  validateSafety(tool, operations);

  const firstOutput = projectedSchemas[0]!;
  if (
    projectedSchemas.some((schema) => !schemasEqual(schema, firstOutput))
  ) {
    return fail(
      "UNKNOWN_RESPONSE_FIELD",
      `Parallel tool ${tool.name} must project the same output shape for every operation.`,
    );
  }
  const outputSchema: JsonSchema =
    tool.execution.kind === "single"
      ? firstOutput
      : {
          type: "object",
          properties: {
            results: {
              type: "array",
              items: firstOutput,
              minItems: bindings.length,
              maxItems: bindings.length,
            },
          },
          required: ["results"],
          additionalProperties: false,
        };
  return {
    tool: {
      ...tool,
      inputSchema,
      outputSchema,
    },
    operations,
  };
}

function allowedOrigin(operations: OperationRecord[]): string {
  const origins = new Set<string>();
  for (const operation of operations) {
    for (const server of operation.servers) {
      let url: URL;
      try {
        url = new URL(server.url);
      } catch {
        return fail("UNSUPPORTED_SERVER", "Catalog server URLs must be absolute.");
      }
      if (url.protocol !== "https:" || url.username !== "" || url.password !== "") {
        return fail(
          "UNSUPPORTED_SERVER",
          "Catalog operations must use credential-free HTTPS servers.",
        );
      }
      origins.add(url.origin);
    }
  }
  if (origins.size !== 1) {
    return fail(
      "UNSUPPORTED_SERVER",
      "All proposed operations must resolve to one HTTPS origin.",
    );
  }
  return [...origins][0]!;
}

export function validateProposal(
  catalog: OperationCatalog,
  candidate: unknown,
): ValidatedInterfaceProposal {
  const parsed = UntrustedInterfaceProposalSchema.safeParse(candidate);
  if (!parsed.success) {
    return fail(
      "INVALID_ANALYSIS_PROPOSAL",
      "The analysis provider returned an invalid proposal.",
    );
  }
  const proposal: UntrustedInterfaceProposal = parsed.data;
  const validatedTools = proposal.tools.map((tool) =>
    validateTool(catalog, tool),
  );
  const allOperations = validatedTools.flatMap((result) => result.operations);
  const interfaceCandidate = {
    schemaVersion: "1" as const,
    id: proposal.system.id,
    revision: 1,
    system: {
      ...proposal.system,
      allowedOrigin: allowedOrigin(allOperations),
    },
    tools: validatedTools.map((result) => result.tool),
    resources: [],
    uiComponents: [],
    safetyPolicies: proposal.safetyPolicies,
  };
  const result = AINativeInterfaceSchema.safeParse(interfaceCandidate);
  if (!result.success) {
    return fail(
      "INVALID_ANALYSIS_PROPOSAL",
      "The validated proposal does not satisfy the interface contract.",
    );
  }
  return {
    schemaVersion: result.data.schemaVersion,
    system: result.data.system,
    tools: result.data.tools,
    resources: result.data.resources,
    uiComponents: result.data.uiComponents,
    safetyPolicies: result.data.safetyPolicies,
    template: proposal.template,
    catalogHash: catalog.catalogHash,
  };
}
