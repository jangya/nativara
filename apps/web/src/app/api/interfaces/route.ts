import { handleReviewRoute } from "../../../server/container.js";

export async function POST(request: Request): Promise<Response> {
  return handleReviewRoute((api) => api.analyzeSource(request));
}
