import { createMcpAdapter } from "@ainative/mcp-adapter";
import { MongoReviewStore, ReviewRepository } from "@ainative/db";
import { MongoClient } from "mongodb";
import { trackMcpCall } from "../../../server/mcp-activity.js";
import { FixedWindowRateLimiter } from "../../../server/mcp-rate-limit.js";

interface Context { params: Promise<{ deploymentId: string }>; }

const rateLimiter = new FixedWindowRateLimiter({
  limit: 60,
  windowMs: 60_000,
});

async function loadDeployment(deploymentId: string) {
  const uri = process.env.MONGODB_URI;
  if (uri === undefined || process.env.MONGODB_DATABASE === undefined) return null;
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const repository = new ReviewRepository(new MongoReviewStore(client.db(process.env.MONGODB_DATABASE)));
    const deployment = await repository.getDeployment(deploymentId);
    const revision = await repository.getInterfaceRevision(deployment.interfaceId, deployment.revision);
    if (revision === null || revision.status !== "PUBLISHED") return null;
    const source = await repository.getSource(revision.sourceId);
    return { deployment, catalog: source.catalog };
  } catch { return null; } finally { await client.close(); }
}

async function handle(request: Request, context: Context): Promise<Response> {
  const { deploymentId } = await context.params;
  const rateLimit = rateLimiter.consume(deploymentId);
  if (!rateLimit.allowed) {
    return Response.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32000,
          message: "The MCP request rate limit has been reached.",
          data: { code: "RATE_LIMITED" },
        },
      },
      {
        status: 429,
        headers: {
          "cache-control": "no-store",
          "retry-after": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "The MCP request is invalid.", data: { code: "INVALID_REQUEST" } } }, { status: 400 }); }
  const response = await trackMcpCall(() =>
    createMcpAdapter({ loadDeployment })(deploymentId, body),
  );
  return Response.json(response, { headers: { "cache-control": "no-store" } });
}

export const POST = handle;
export const GET = handle;
