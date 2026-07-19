import { createHash } from "node:crypto";

import type { JsonSchema, JsonValue } from "@ainative/core";

import { canonicalizeLegacySchemas } from "./canonicalize-schemas.js";
import {
  OperationCatalogSchema,
  type OperationCatalog,
  type OperationRecord,
  type ParameterRecord,
  type RequestBodyRecord,
  type ResponseRecord,
  type SecurityRequirement,
  type SecuritySchemeRecord,
  type ServerDefinition,
} from "./catalog.js";
import { OpenApiError } from "./errors.js";
import { MAX_OPERATIONS } from "./limits.js";
import { parseOpenApi } from "./parse.js";
import { resolveLocalReferences } from "./references.js";

type JsonObject = Record<string, JsonValue>;

const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
] as const;
type HttpMethod = (typeof HTTP_METHODS)[number];

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function invalid(message: string): never {
  throw new OpenApiError("INVALID_OPENAPI", message);
}

function asObject(value: JsonValue | undefined, label: string): JsonObject {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return invalid(`${label} must be an object.`);
  }
  return value;
}

function asOptionalString(
  value: JsonValue | undefined,
  label: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    return invalid(`${label} must be a string.`);
  }
  return value;
}

function asOptionalBoolean(
  value: JsonValue | undefined,
  label: string,
): boolean | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "boolean") {
    return invalid(`${label} must be a boolean.`);
  }
  return value;
}

function asStringArray(value: JsonValue | undefined, label: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    return invalid(`${label} must be an array of strings.`);
  }
  return [...value] as string[];
}

function asSchema(value: JsonValue | undefined, label: string): JsonSchema {
  return asObject(value, label);
}

function parseServers(value: JsonValue | undefined): ServerDefinition[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return invalid("OpenAPI servers must be an array.");
  }
  return value
    .map((serverValue, serverIndex) => {
      const server = asObject(serverValue, `Server ${serverIndex}`);
      const url = asOptionalString(server.url, "Server URL");
      if (url === undefined || url.length === 0) {
        return invalid("Every OpenAPI server must declare a URL.");
      }
      const description = asOptionalString(
        server.description,
        "Server description",
      );
      let variables: ServerDefinition["variables"];
      if (server.variables !== undefined) {
        const variableObject = asObject(server.variables, "Server variables");
        variables = Object.keys(variableObject)
          .sort(compareStrings)
          .map((name) => {
            const variable = asObject(
              variableObject[name],
              `Server variable ${name}`,
            );
            const defaultValue = asOptionalString(
              variable.default,
              `Default value for server variable ${name}`,
            );
            if (defaultValue === undefined) {
              return invalid(`Server variable ${name} must declare a default.`);
            }
            const enumValues =
              variable.enum === undefined
                ? undefined
                : asStringArray(variable.enum, `Enum for server variable ${name}`);
            const variableDescription = asOptionalString(
              variable.description,
              `Description for server variable ${name}`,
            );
            return {
              name,
              default: defaultValue,
              ...(enumValues === undefined ? {} : { enum: enumValues }),
              ...(variableDescription === undefined
                ? {}
                : { description: variableDescription }),
            };
          });
      }
      return {
        url,
        ...(description === undefined ? {} : { description }),
        ...(variables === undefined ? {} : { variables }),
      };
    });
}

function parseContent(value: JsonValue | undefined) {
  if (value === undefined) {
    return [];
  }
  const content = asObject(value, "Media content");
  return Object.keys(content)
    .sort(compareStrings)
    .map((mediaType) => {
      const media = asObject(content[mediaType], `Media type ${mediaType}`);
      return {
        mediaType,
        ...(media.schema === undefined
          ? {}
          : { schema: asSchema(media.schema, `Schema for ${mediaType}`) }),
      };
    });
}

function parseParameterArray(
  value: JsonValue | undefined,
  scope: string,
): ParameterRecord[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return invalid(`${scope} parameters must be an array.`);
  }
  const seen = new Set<string>();
  return value.map((parameterValue, index) => {
    const parameter = asObject(parameterValue, `${scope} parameter ${index}`);
    const name = asOptionalString(parameter.name, "Parameter name");
    const location = asOptionalString(parameter.in, "Parameter location");
    if (name === undefined || name.length === 0) {
      return invalid("Every parameter must declare a name.");
    }
    if (
      location !== "path" &&
      location !== "query" &&
      location !== "header" &&
      location !== "cookie"
    ) {
      return invalid("Parameter locations must be path, query, header, or cookie.");
    }
    const key = `${location}:${name}`;
    if (seen.has(key)) {
      throw new OpenApiError(
        "DUPLICATE_PARAMETER",
        `The ${scope} parameter list contains a duplicate parameter.`,
      );
    }
    seen.add(key);
    const declaredRequired = asOptionalBoolean(
      parameter.required,
      "Parameter required flag",
    );
    if (location === "path" && declaredRequired !== true) {
      return invalid("Path parameters must declare required: true.");
    }
    const description = asOptionalString(
      parameter.description,
      "Parameter description",
    );
    const deprecated = asOptionalBoolean(
      parameter.deprecated,
      "Parameter deprecated flag",
    );
    const style = asOptionalString(parameter.style, "Parameter style");
    const explode = asOptionalBoolean(parameter.explode, "Parameter explode flag");
    const allowReserved = asOptionalBoolean(
      parameter.allowReserved,
      "Parameter allowReserved flag",
    );
    return {
      name,
      location,
      required: declaredRequired ?? false,
      ...(description === undefined ? {} : { description }),
      ...(deprecated === undefined ? {} : { deprecated }),
      ...(style === undefined ? {} : { style }),
      ...(explode === undefined ? {} : { explode }),
      ...(allowReserved === undefined ? {} : { allowReserved }),
      ...(parameter.schema === undefined
        ? {}
        : { schema: asSchema(parameter.schema, `Schema for parameter ${name}`) }),
    };
  });
}

function mergeParameters(
  pathParameters: ParameterRecord[],
  operationParameters: ParameterRecord[],
): ParameterRecord[] {
  const merged = new Map<string, ParameterRecord>();
  pathParameters.forEach((parameter) =>
    merged.set(`${parameter.location}:${parameter.name}`, parameter),
  );
  operationParameters.forEach((parameter) =>
    merged.set(`${parameter.location}:${parameter.name}`, parameter),
  );
  const locationOrder = new Map([
    ["path", 0],
    ["query", 1],
    ["header", 2],
    ["cookie", 3],
  ]);
  return [...merged.values()].sort(
    (left, right) =>
      locationOrder.get(left.location)! - locationOrder.get(right.location)! ||
      compareStrings(left.name, right.name),
  );
}

function parseResponses(value: JsonValue | undefined): ResponseRecord[] {
  const responses = asObject(value, "Operation responses");
  return Object.keys(responses)
    .sort(compareStrings)
    .map((statusCode) => {
      const response = asObject(responses[statusCode], `Response ${statusCode}`);
      const description = asOptionalString(
        response.description,
        `Description for response ${statusCode}`,
      );
      return {
        statusCode,
        ...(description === undefined ? {} : { description }),
        content: parseContent(response.content),
      };
    });
}

function parseRequestBody(
  value: JsonValue | undefined,
): RequestBodyRecord | undefined {
  if (value === undefined) {
    return undefined;
  }
  const requestBody = asObject(value, "Request body");
  const description = asOptionalString(
    requestBody.description,
    "Request body description",
  );
  return {
    required:
      asOptionalBoolean(requestBody.required, "Request body required flag") ??
      false,
    ...(description === undefined ? {} : { description }),
    content: parseContent(requestBody.content),
  };
}

function parseSecuritySchemes(document: JsonObject): SecuritySchemeRecord[] {
  if (document.components === undefined) {
    return [];
  }
  const components = asObject(document.components, "OpenAPI components");
  if (components.securitySchemes === undefined) {
    return [];
  }
  const schemes = asObject(components.securitySchemes, "Security schemes");
  return Object.keys(schemes)
    .sort(compareStrings)
    .map((name) => {
      const scheme = asObject(schemes[name], `Security scheme ${name}`);
      const type = asOptionalString(scheme.type, `Type for security scheme ${name}`);
      if (
        type !== "apiKey" &&
        type !== "http" &&
        type !== "oauth2" &&
        type !== "openIdConnect" &&
        type !== "mutualTLS"
      ) {
        return invalid(`Security scheme ${name} has an unsupported type.`);
      }
      const description = asOptionalString(
        scheme.description,
        `Description for security scheme ${name}`,
      );
      const location = asOptionalString(
        scheme.in,
        `Location for security scheme ${name}`,
      );
      if (
        location !== undefined &&
        location !== "query" &&
        location !== "header" &&
        location !== "cookie"
      ) {
        return invalid(`Security scheme ${name} has an invalid location.`);
      }
      const parameterName = asOptionalString(
        scheme.name,
        `Parameter name for security scheme ${name}`,
      );
      const httpScheme = asOptionalString(
        scheme.scheme,
        `HTTP scheme for security scheme ${name}`,
      );
      const bearerFormat = asOptionalString(
        scheme.bearerFormat,
        `Bearer format for security scheme ${name}`,
      );
      const openIdConnectUrl = asOptionalString(
        scheme.openIdConnectUrl,
        `OpenID Connect URL for security scheme ${name}`,
      );
      if (type === "apiKey" && (location === undefined || parameterName === undefined)) {
        return invalid(`API-key security scheme ${name} must declare in and name.`);
      }
      if (type === "http" && httpScheme === undefined) {
        return invalid(`HTTP security scheme ${name} must declare a scheme.`);
      }
      if (type === "oauth2" && scheme.flows === undefined) {
        return invalid(`OAuth2 security scheme ${name} must declare flows.`);
      }
      if (type === "openIdConnect" && openIdConnectUrl === undefined) {
        return invalid(
          `OpenID Connect security scheme ${name} must declare openIdConnectUrl.`,
        );
      }
      return {
        name,
        type,
        ...(description === undefined ? {} : { description }),
        ...(location === undefined ? {} : { location }),
        ...(parameterName === undefined ? {} : { parameterName }),
        ...(httpScheme === undefined ? {} : { scheme: httpScheme }),
        ...(bearerFormat === undefined ? {} : { bearerFormat }),
        ...(openIdConnectUrl === undefined ? {} : { openIdConnectUrl }),
        ...(scheme.flows === undefined
          ? {}
          : { flows: asSchema(scheme.flows, `Flows for security scheme ${name}`) }),
      };
    });
}

function parseSecurity(
  value: JsonValue | undefined,
  knownSchemes: ReadonlySet<string>,
): SecurityRequirement[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return invalid("OpenAPI security requirements must be an array.");
  }
  return value
    .map((requirementValue, index) => {
      const requirement = asObject(
        requirementValue,
        `Security requirement ${index}`,
      );
      const schemes = Object.keys(requirement)
        .sort(compareStrings)
        .map((schemeName) => {
          if (!knownSchemes.has(schemeName)) {
            return invalid("A security requirement references an unknown scheme.");
          }
          return {
            schemeName,
            scopes: asStringArray(
              requirement[schemeName],
              `Scopes for security scheme ${schemeName}`,
            ).sort(compareStrings),
          };
        });
      return { schemes };
    })
    .sort((left, right) =>
      compareStrings(JSON.stringify(left), JSON.stringify(right)),
    );
}

function selectInherited(
  operation: JsonObject,
  pathItem: JsonObject,
  document: JsonObject,
  field: "servers" | "security",
): JsonValue | undefined {
  if (Object.hasOwn(operation, field)) {
    return operation[field];
  }
  if (field === "servers" && Object.hasOwn(pathItem, field)) {
    return pathItem[field];
  }
  return document[field];
}

function httpEffect(method: HttpMethod): OperationRecord["httpEffect"] {
  return {
    readOnlyCandidate: method === "get" || method === "head",
    mutating: method === "post" || method === "put" || method === "patch",
    destructive: method === "delete",
  };
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizeOpenApi(source: string): OperationCatalog {
  const document = resolveLocalReferences(
    canonicalizeLegacySchemas(parseOpenApi(source)),
  );
  const info = asObject(document.info, "OpenAPI info");
  const title = asOptionalString(info.title, "OpenAPI title");
  const version = asOptionalString(info.version, "OpenAPI info version");
  if (title === undefined || title.length === 0 || version === undefined || version.length === 0) {
    return invalid("OpenAPI info must declare a title and version.");
  }
  const description = asOptionalString(info.description, "OpenAPI description");
  const securitySchemes = parseSecuritySchemes(document);
  const knownSchemes = new Set(securitySchemes.map((scheme) => scheme.name));
  const paths = asObject(document.paths, "OpenAPI paths");
  const operations: OperationRecord[] = [];
  const operationKeys = new Set<string>();

  for (const path of Object.keys(paths).sort(compareStrings)) {
    if (!path.startsWith("/")) {
      return invalid("Every OpenAPI path key must begin with a slash.");
    }
    const pathItem = asObject(paths[path], `Path item ${path}`);
    for (const key of Object.keys(pathItem)) {
      if (
        HTTP_METHODS.includes(key.toLowerCase() as HttpMethod) &&
        !HTTP_METHODS.includes(key as HttpMethod)
      ) {
        return invalid("OpenAPI HTTP method keys must be lowercase.");
      }
    }
    const pathParameters = parseParameterArray(pathItem.parameters, "Path-item");
    for (const method of HTTP_METHODS) {
      if (pathItem[method] === undefined) {
        continue;
      }
      const operation = asObject(pathItem[method], `${method.toUpperCase()} ${path}`);
      const operationKey = `${method.toUpperCase()} ${path}`;
      if (operationKeys.has(operationKey)) {
        throw new OpenApiError(
          "DUPLICATE_OPERATION",
          "The OpenAPI document contains a duplicate operation key.",
        );
      }
      operationKeys.add(operationKey);
      if (operations.length >= MAX_OPERATIONS) {
        throw new OpenApiError(
          "TOO_MANY_OPERATIONS",
          "The OpenAPI document contains too many operations.",
        );
      }
      const operationParameters = parseParameterArray(
        operation.parameters,
        "Operation",
      );
      const operationId = asOptionalString(operation.operationId, "Operation ID");
      const summary = asOptionalString(operation.summary, "Operation summary");
      const operationDescription = asOptionalString(
        operation.description,
        "Operation description",
      );
      const tags =
        operation.tags === undefined
          ? undefined
          : asStringArray(operation.tags, "Operation tags");
      const deprecated = asOptionalBoolean(
        operation.deprecated,
        "Operation deprecated flag",
      );
      const requestBody = parseRequestBody(operation.requestBody);
      operations.push({
        operationKey,
        method: method.toUpperCase() as OperationRecord["method"],
        path,
        ...(operationId === undefined ? {} : { operationId }),
        ...(summary === undefined ? {} : { summary }),
        ...(operationDescription === undefined
          ? {}
          : { description: operationDescription }),
        ...(tags === undefined ? {} : { tags }),
        ...(deprecated === undefined ? {} : { deprecated }),
        servers: parseServers(
          selectInherited(operation, pathItem, document, "servers"),
        ),
        parameters: mergeParameters(pathParameters, operationParameters),
        ...(requestBody === undefined ? {} : { requestBody }),
        responses: parseResponses(operation.responses),
        security: parseSecurity(
          selectInherited(operation, pathItem, document, "security"),
          knownSchemes,
        ),
        httpEffect: httpEffect(method),
      });
    }
  }

  operations.sort((left, right) =>
    compareStrings(left.operationKey, right.operationKey),
  );
  const catalogContent = {
    schemaVersion: "1" as const,
    source: {
      openapiVersion: document.openapi,
      title,
      version,
      ...(description === undefined ? {} : { description }),
    },
    securitySchemes,
    operations,
  };
  const result = OperationCatalogSchema.safeParse({
    ...catalogContent,
    sourceHash: hash(source),
    catalogHash: hash(JSON.stringify(catalogContent)),
  });
  if (!result.success) {
    return invalid("The normalized operation catalog could not be validated.");
  }
  return result.data;
}
