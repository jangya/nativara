import { handleReviewRoute } from "../../../../server/container.js";

interface Context {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: Context): Promise<Response> {
  // Dynamic params are promises in current Next.js route handlers.
  // Source: https://nextjs.org/docs/app/api-reference/file-conventions/route#context-optional
  const params = await context.params;
  return handleReviewRoute((api) => api.getInterface(request, params));
}
