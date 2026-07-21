import { randomUUID } from "node:crypto";

import { TemplateAnalysisProvider } from "@ainative/analyzer";
import { ErrorEnvelopeSchema } from "@ainative/core";
import { MongoReviewStore, ReviewRepository } from "@ainative/db";
import { MongoClient } from "mongodb";
import { z } from "zod";

import { createReviewApi, type ReviewApi } from "./review-api.js";
import { getActiveMcpCalls } from "./mcp-activity.js";

const EnvironmentSchema = z.object({
  MONGODB_URI: z.string().min(1),
  MONGODB_DATABASE: z.string().min(1).default("nativara"),
});

let apiPromise: Promise<ReviewApi> | undefined;

async function createApi(): Promise<ReviewApi> {
  const environment = EnvironmentSchema.parse(process.env);
  const client = new MongoClient(environment.MONGODB_URI);
  await client.connect();
  const repository = new ReviewRepository(
    new MongoReviewStore(client.db(environment.MONGODB_DATABASE)),
  );
  await repository.ensureIndexes();
  
  return createReviewApi({
    repository,
    analysisProvider: new TemplateAnalysisProvider(),
    getActiveMcpCalls,
  });
}

export function getReviewApi(): Promise<ReviewApi> {
  apiPromise ??= createApi().catch((error: unknown) => {
    console.error("[ERROR] API creation failed:", error);
    apiPromise = undefined;
    throw error;
  });
  return apiPromise;
}

export async function handleReviewRoute(
  action: (api: ReviewApi) => Promise<Response>,
  loadApi: () => Promise<ReviewApi> = getReviewApi,
): Promise<Response> {
  try {
    return await action(await loadApi());
  } catch {
    const envelope = ErrorEnvelopeSchema.parse({
      error: {
        code: "INTERNAL_ERROR",
        message: "The request could not be completed.",
        requestId: `req-${randomUUID()}`,
      },
    });
    return Response.json(envelope, { status: 500 });
  }
}
