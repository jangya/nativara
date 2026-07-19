import {
  JsonValueSchema,
  ToolExecutionResultSchema,
  type JsonPath,
  type JsonValue,
  type ToolExecutionResult,
} from "@ainative/core";
import { DeploymentRecordSchema, type DeploymentRecord } from "@ainative/db";
import {
  OperationCatalogSchema,
  type OperationCatalog,
  type OperationRecord,
} from "@ainative/openapi";

import { buildOperationRequest, type BuiltOperationRequest } from "./build-request.js";
import { RuntimeError, runtimeFail, type RuntimeErrorCode } from "./errors.js";
import { nodeHttpsTransport } from "./http-transport.js";
import {
  resolvePublicTarget,
  systemAddressResolver,
  type AddressResolver,
  type ResolvedAddress,
} from "./network-policy.js";
import { assertMatchesSchema } from "./schema-validator.js";

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_RESPONSE_BYTES = 1_024 * 1_024;

type JsonObject = Record<string, JsonValue>;

export type RuntimeCredential =
  | { kind: "bearer"; token: string }
  | { kind: "apiKey"; headerName: string; value: string };
export type CredentialResolver = (
  bindingId: string,
) => Promise<RuntimeCredential | null>;

export interface HttpTransportRequest extends BuiltOperationRequest {
  target: ResolvedAddress;
  signal: AbortSignal;
  maxResponseBytes: number;
}

export interface HttpTransportResponse {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
}

export type HttpTransport = (
  request: HttpTransportRequest,
) => Promise<HttpTransportResponse>;

export interface RuntimeLogEvent {
  event: "runtime_tool_completed" | "runtime_tool_failed";
  requestId: string;
  deploymentId: string;
  toolId: string;
  operationKey?: string;
  durationMs: number;
  status?: number;
  responseBytes?: number;
  errorCode?: RuntimeErrorCode;
}

export interface RuntimeLogger {
  log(event: RuntimeLogEvent): void;
}

export interface ExecuteToolOptions {
  deployment: DeploymentRecord;
  catalog: OperationCatalog;
  toolId: string;
  input: unknown;
  requestId: string;
  transport?: HttpTransport;
  resolveAddress?: AddressResolver;
  resolveCredential?: CredentialResolver;
  logger?: RuntimeLogger;
  timeoutMs?: number;
  maxResponseBytes?: number;
  now?: () => number;
}

function operationFor(catalog: OperationCatalog, operationKey: string) {
  const operations = catalog.operations.filter(
    (candidate) => candidate.operationKey === operationKey,
  );
  return operations.length === 1
    ? operations[0]!
    : runtimeFail("INVALID_BINDING", "The published operation binding is not resolvable.");
}

function jsonResponseSchema(operation: OperationRecord, status: number) {
  const response = operation.responses.find(
    (candidate) => candidate.statusCode === String(status),
  );
  const content = response?.content.find(
    (candidate) => candidate.mediaType === "application/json",
  );
  return content?.schema ?? runtimeFail(
    "UPSTREAM_SCHEMA_MISMATCH",
    "The upstream response has no matching published JSON schema.",
  );
}

function valueAtPath(value: JsonValue, path: JsonPath): JsonValue | undefined {
  let current: JsonValue | undefined = value;
  for (const segment of path) {
    if (current === null || typeof current !== "object") {
      return undefined;
    }
    current = Array.isArray(current)
      ? typeof segment === "number"
        ? current[segment]
        : undefined
      : typeof segment === "string"
        ? current[segment]
        : undefined;
  }
  return current;
}

function setAtPath(target: JsonObject, path: JsonPath, value: JsonValue): void {
  let current = target;
  path.forEach((segment, index) => {
    if (typeof segment !== "string") {
      runtimeFail("INVALID_BINDING", "Numeric projection targets are unsupported.");
    }
    if (index === path.length - 1) {
      current[segment] = value;
      return;
    }
    const next = current[segment];
    if (next === undefined) {
      current[segment] = {};
    } else if (next === null || typeof next !== "object" || Array.isArray(next)) {
      runtimeFail("INVALID_BINDING", "Projection targets overlap incompatibly.");
    }
    current = current[segment] as JsonObject;
  });
}

function projectResponse(
  upstream: JsonValue,
  projections: readonly { sourcePath: JsonPath; targetPath: JsonPath }[],
) {
  const output: JsonObject = {};
  for (const projection of projections) {
    const value = valueAtPath(upstream, projection.sourcePath);
    if (value === undefined) {
      runtimeFail("UPSTREAM_SCHEMA_MISMATCH", "A projected upstream field is missing.");
    }
    setAtPath(output, projection.targetPath, value);
  }
  return output;
}

async function credentialHeaders(
  deployment: DeploymentRecord,
  resolveCredential: CredentialResolver | undefined,
) {
  const bindingId = deployment.definition.system.credentialBindingId;
  if (bindingId === undefined) {
    return {};
  }
  const credential = await resolveCredential?.(bindingId);
  if (credential === undefined || credential === null) {
    return runtimeFail("TOOL_UNAVAILABLE", "The configured credential is unavailable.");
  }
  if (credential.kind === "bearer") {
    return { authorization: `Bearer ${credential.token}` };
  }
  const name = credential.headerName.toLowerCase();
  if (
    !/^[!#$%&'*+.^_`|~0-9a-z-]+$/u.test(name) ||
    ["connection", "content-length", "host", "transfer-encoding"].includes(name)
  ) {
    return runtimeFail("TOOL_UNAVAILABLE", "The configured credential header is unsafe.");
  }
  return { [name]: credential.value };
}

function parseJsonBody(response: HttpTransportResponse): JsonValue {
  const contentType = response.headers["content-type"]?.split(";", 1)[0]?.trim();
  if (contentType !== "application/json") {
    return runtimeFail("UPSTREAM_SCHEMA_MISMATCH", "The upstream response is not JSON.");
  }
  try {
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(response.body);
    return JsonValueSchema.parse(JSON.parse(decoded) as unknown);
  } catch {
    return runtimeFail("UPSTREAM_SCHEMA_MISMATCH", "The upstream response is invalid JSON.");
  }
}

function safeError(error: unknown, signal: AbortSignal): RuntimeError {
  if (signal.aborted) {
    return new RuntimeError("UPSTREAM_TIMEOUT", "The upstream request timed out.");
  }
  return error instanceof RuntimeError
    ? error
    : new RuntimeError("UPSTREAM_ERROR", "The upstream request failed.");
}

export async function executeTool(options: ExecuteToolOptions): Promise<ToolExecutionResult> {
  const now = options.now ?? Date.now;
  const startedAt = now();
  let operationKey: string | undefined;
  let signal = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const deployment = DeploymentRecordSchema.parse(options.deployment);
    const catalog = OperationCatalogSchema.parse(options.catalog);
    if (deployment.catalogHash !== catalog.catalogHash) {
      runtimeFail("INVALID_BINDING", "The deployment and operation catalog do not match.");
    }
    const tool = deployment.definition.tools.find(
      (candidate) => candidate.id === options.toolId,
    );
    if (
      tool === undefined ||
      tool.availability !== "enabled" ||
      !tool.safety.readOnly ||
      tool.safety.destructive ||
      tool.execution.kind !== "single"
    ) {
      runtimeFail("TOOL_UNAVAILABLE", "The published tool is unavailable for execution.");
    }
    operationKey = tool.execution.operation.operationKey;
    assertMatchesSchema(
      tool.inputSchema,
      options.input,
      "INVALID_INPUT",
      "The tool input does not match its published schema.",
    );
    const operation = operationFor(catalog, operationKey);
    const built = buildOperationRequest({
      allowedOrigin: deployment.definition.system.allowedOrigin,
      operation,
      binding: tool.execution.operation,
      input: options.input as JsonObject,
    });
    built.headers = {
      ...built.headers,
      ...(await credentialHeaders(deployment, options.resolveCredential)),
    };
    const target = await resolvePublicTarget(
      new URL(built.url).hostname,
      options.resolveAddress ?? systemAddressResolver,
    );
    const maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
    const response = await (options.transport ?? nodeHttpsTransport)({
      ...built,
      target,
      signal,
      maxResponseBytes,
    });
    if (response.body.byteLength > maxResponseBytes) {
      runtimeFail("UPSTREAM_RESPONSE_TOO_LARGE", "The upstream response exceeded the byte limit.");
    }
    if (response.status >= 300 && response.status < 400) {
      runtimeFail("UPSTREAM_REDIRECT", "Upstream redirects are disabled.");
    }
    if (response.status < 200 || response.status >= 300) {
      runtimeFail("UPSTREAM_ERROR", "The upstream returned an unsuccessful status.");
    }
    const upstream = parseJsonBody(response);
    assertMatchesSchema(
      jsonResponseSchema(operation, response.status),
      upstream,
      "UPSTREAM_SCHEMA_MISMATCH",
      "The upstream response violates its catalog schema.",
    );
    const output = projectResponse(
      upstream,
      tool.execution.operation.responseProjection ?? [],
    );
    assertMatchesSchema(
      tool.outputSchema,
      output,
      "UPSTREAM_SCHEMA_MISMATCH",
      "The projected response violates the published tool schema.",
    );
    const result = ToolExecutionResultSchema.parse({ toolId: tool.id, output });
    options.logger?.log({
      event: "runtime_tool_completed",
      requestId: options.requestId,
      deploymentId: deployment.deploymentId,
      toolId: tool.id,
      operationKey,
      durationMs: now() - startedAt,
      status: response.status,
      responseBytes: response.body.byteLength,
    });
    return result;
  } catch (error) {
    const mapped = safeError(error, signal);
    options.logger?.log({
      event: "runtime_tool_failed",
      requestId: options.requestId,
      deploymentId: options.deployment.deploymentId,
      toolId: options.toolId,
      ...(operationKey === undefined ? {} : { operationKey }),
      durationMs: now() - startedAt,
      errorCode: mapped.code,
    });
    throw mapped;
  }
}
