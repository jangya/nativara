import { randomUUID } from "node:crypto";

import {
  AnalyzerError,
  validateProposal,
  type AnalysisProvider,
} from "@ainative/analyzer";
import {
  ErrorEnvelopeSchema,
  StructuredErrorSchema,
  type StructuredError,
} from "@ainative/core";
import {
  DatabaseError,
  DeploymentRecordSchema,
  InterfaceRevisionSchema,
  ReviewReadyInterfaceRevisionSchema,
  SourceRecordSchema,
  ToolEditSchema,
  type ReviewRepository,
} from "@ainative/db";
import {
  MAX_SOURCE_BYTES,
  normalizeOpenApi,
  OpenApiError,
} from "@ainative/openapi";
import { z } from "zod";

const IdentifierSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/u);
const IngestSourceRequestSchema = z
  .object({ source: z.string().min(1) })
  .strict();
const AnalyzeSourceRequestSchema = z
  .object({ sourceId: IdentifierSchema })
  .strict();
const PublishRequestSchema = z
  .object({ revision: z.number().int().positive() })
  .strict();
const DashboardSummarySchema = z
  .object({
    deploymentCount: z.number().int().nonnegative(),
    publishedMcpServers: z.number().int().nonnegative(),
    activeMcpCalls: z.number().int().nonnegative(),
    deployments: z.array(
      z.object({
        deploymentId: IdentifierSchema,
        createdAt: z.string(),
        enabledToolCount: z.number().int().nonnegative(),
      }).strict(),
    ),
  })
  .strict();

export const MAX_REVIEW_REQUEST_BYTES = MAX_SOURCE_BYTES + 64 * 1_024;

interface PublicError {
  status: number;
  error: StructuredError;
}

class RequestValidationError extends Error {
  public constructor() {
    super("The request could not be validated.");
    this.name = "RequestValidationError";
  }
}

export interface ReviewApiDependencies {
  repository: ReviewRepository;
  analysisProvider: AnalysisProvider;
  createRequestId?: () => string;
  getActiveMcpCalls?: () => number;
}

export interface InterfaceParams {
  id: string;
}

export interface ToolParams extends InterfaceParams {
  toolId: string;
}

function publicError(error: unknown, requestId: string): PublicError {
  if (error instanceof RequestValidationError) {
    return {
      status: 400,
      error: {
        code: "VALIDATION_ERROR",
        message: error.message,
        requestId,
      },
    };
  }
  if (error instanceof DatabaseError) {
    const status =
      error.code === "NOT_FOUND"
        ? 404
        : error.code === "INVALID_TOOL_EDIT"
          ? 400
          : 409;
    return {
      status,
      error: { code: error.code, message: error.message, requestId },
    };
  }
  if (error instanceof AnalyzerError || error instanceof OpenApiError) {
    return {
      status: 422,
      error: { code: error.code, message: error.message, requestId },
    };
  }
  return {
    status: 500,
    error: {
      code: "INTERNAL_ERROR",
      message: "The request could not be completed.",
      requestId,
    },
  };
}

async function requestBody(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new RequestValidationError();
  }
  const declaredLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_REVIEW_REQUEST_BYTES
  ) {
    throw new RequestValidationError();
  }
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > MAX_REVIEW_REQUEST_BYTES) {
      throw new RequestValidationError();
    }
    return JSON.parse(text) as unknown;
  } catch {
    throw new RequestValidationError();
  }
}

function parseInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new RequestValidationError();
  }
  return result.data;
}

function jsonOutput<T>(schema: z.ZodType<T>, value: unknown, status = 200): Response {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error("A route produced an invalid response.");
  }
  return Response.json(parsed.data, { status });
}

export function createReviewApi(dependencies: ReviewApiDependencies) {
  const createRequestId = dependencies.createRequestId ?? (() => `req-${randomUUID()}`);

  async function handle(action: (requestId: string) => Promise<Response>) {
    const requestId = createRequestId();
    try {
      return await action(requestId);
    } catch (error) {
      const mapped = publicError(error, requestId);
      const envelope = ErrorEnvelopeSchema.parse({ error: mapped.error });
      return Response.json(envelope, { status: mapped.status });
    }
  }

  return {
    ingestSource(request: Request): Promise<Response> {
      return handle(async () => {
        const input = parseInput(
          IngestSourceRequestSchema,
          await requestBody(request),
        );
        const catalog = normalizeOpenApi(input.source);
        const source = await dependencies.repository.ingestSource(catalog);
        return jsonOutput(SourceRecordSchema, source, 201);
      });
    },

    analyzeSource(request: Request): Promise<Response> {
      return handle(async (requestId) => {
        const input = parseInput(
          AnalyzeSourceRequestSchema,
          await requestBody(request),
        );
        const source = await dependencies.repository.getSource(input.sourceId);
        const analyzing = await dependencies.repository.startAnalysis(source.id);
        try {
          const candidate = await dependencies.analysisProvider.analyze(
            source.catalog,
          );
          const proposal = validateProposal(source.catalog, candidate);
          const ready = await dependencies.repository.completeAnalysis(
            analyzing.interfaceId,
            analyzing.revision,
            proposal,
          );
          return jsonOutput(ReviewReadyInterfaceRevisionSchema, ready, 201);
        } catch (error) {
          const mapped = publicError(error, requestId);
          const storedError = StructuredErrorSchema.parse({
            code: mapped.error.code,
            message: mapped.error.message,
          });
          await dependencies.repository.failAnalysis(
            analyzing.interfaceId,
            analyzing.revision,
            storedError,
          );
          throw error;
        }
      });
    },

    getInterface(_request: Request, params: InterfaceParams): Promise<Response> {
      return handle(async () => {
        const parsedParams = parseInput(
          z.object({ id: IdentifierSchema }).strict(),
          params,
        );
        const revision = await dependencies.repository.getLatestInterface(
          parsedParams.id,
        );
        return jsonOutput(InterfaceRevisionSchema, revision);
      });
    },

    editTool(request: Request, params: ToolParams): Promise<Response> {
      return handle(async () => {
        const parsedParams = parseInput(
          z
            .object({ id: IdentifierSchema, toolId: IdentifierSchema })
            .strict(),
          params,
        );
        const body = await requestBody(request);
        const edit = parseInput(ToolEditSchema, body);
        const revision = await dependencies.repository.editTool(
          parsedParams.id,
          parsedParams.toolId,
          edit,
        );
        return jsonOutput(ReviewReadyInterfaceRevisionSchema, revision);
      });
    },

    publish(request: Request, params: InterfaceParams): Promise<Response> {
      return handle(async () => {
        const parsedParams = parseInput(
          z.object({ id: IdentifierSchema }).strict(),
          params,
        );
        const input = parseInput(PublishRequestSchema, await requestBody(request));
        const deployment = await dependencies.repository.publish(
          parsedParams.id,
          input.revision,
        );
        return jsonOutput(DeploymentRecordSchema, deployment);
      });
    },

    dashboard(_request: Request): Promise<Response> {
      return handle(async () => {
        void _request;
        const deployments = await dependencies.repository.listDeployments();
        return jsonOutput(DashboardSummarySchema, {
          deploymentCount: deployments.length,
          publishedMcpServers: deployments.length,
          activeMcpCalls: dependencies.getActiveMcpCalls?.() ?? 0,
          deployments: deployments.map((deployment) => ({
            deploymentId: deployment.deploymentId,
            createdAt: deployment.createdAt,
            enabledToolCount: deployment.definition.tools.filter(
              (tool) => tool.availability === "enabled",
            ).length,
          })),
        });
      });
    },
  };
}

export type ReviewApi = ReturnType<typeof createReviewApi>;
