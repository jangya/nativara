import { getReviewApi, handleReviewRoute } from "../../../server/container.js";

export async function GET(request: Request): Promise<Response> {
  return handleReviewRoute((api) => api.dashboard(request), getReviewApi);
}
