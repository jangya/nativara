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
  console.error("[DEBUG] Environment parsed:", {
    MONGODB_URI: environment.MONGODB_URI ? "***" : "MISSING",
    MONGODB_DATABASE: environment.MONGODB_DATABASE,
  });
  
  const client = new MongoClient(environment.MONGODB_URI);
  console.error("[DEBUG] MongoClient created, attempting connection...");
  
  try {
    await client.connect();
    console.error("[DEBUG] MongoDB connected successfully");
  } catch (err) {
    console.error("[ERROR] MongoDB connection failed:", err);
    throw err;
  }
  
  let repository: ReviewRepository;
  try {
    repository = new ReviewRepository(
      new MongoReviewStore(client.db(environment.MONGODB_DATABASE)),
    );
    console.error("[DEBUG] ReviewRepository created");
    
    await repository.ensureIndexes();
    console.error("[DEBUG] Indexes ensured");
  } catch (err) {
    console.error("[ERROR] Repository setup failed:", err);
    throw err;
  }
  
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
  } catch (error) {
    console.error("[CATCH] Route handler error:", error);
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
