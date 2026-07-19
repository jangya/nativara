import { handleReviewRoute } from "../../../server/container.js";

// Route handlers use the standard Web Request/Response APIs.
// Source: https://nextjs.org/docs/app/api-reference/file-conventions/route
export async function POST(request: Request): Promise<Response> {
  return handleReviewRoute((api) => api.ingestSource(request));
}
