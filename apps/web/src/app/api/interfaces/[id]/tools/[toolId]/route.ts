import { handleReviewRoute } from "../../../../../../server/container.js";

interface Context {
  params: Promise<{ id: string; toolId: string }>;
}

export async function PATCH(
  request: Request,
  context: Context,
): Promise<Response> {
  const params = await context.params;
  return handleReviewRoute((api) => api.editTool(request, params));
}
