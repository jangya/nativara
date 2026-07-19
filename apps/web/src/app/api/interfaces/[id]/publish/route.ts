import { handleReviewRoute } from "../../../../../server/container.js";

interface Context {
  params: Promise<{ id: string }>;
}

export async function POST(
  request: Request,
  context: Context,
): Promise<Response> {
  const params = await context.params;
  return handleReviewRoute((api) => api.publish(request, params));
}
