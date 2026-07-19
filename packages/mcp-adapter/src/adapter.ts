import type { DeploymentRecord } from "@ainative/db";
import type { OperationCatalog } from "@ainative/openapi";
import { executeTool, RuntimeError, type ExecuteToolOptions } from "@ainative/runtime";

export const WIDGET_RESOURCE_URI = "ui://nativara/forecast-widget";

export interface McpAdapterDependencies {
  loadDeployment(id: string): Promise<{ deployment: DeploymentRecord; catalog: OperationCatalog } | null>;
  execute?: (options: ExecuteToolOptions) => ReturnType<typeof executeTool>;
  createRequestId?: () => string;
}

type RpcRequest = { jsonrpc?: unknown; id?: string | number | null; method?: unknown; params?: unknown };
type RpcResponse = Record<string, unknown>;

function error(id: RpcRequest["id"], code: string, message: string): RpcResponse {
  return { jsonrpc: "2.0", id: id ?? null, error: { code: -32000, message, data: { code } } };
}

function toolDescriptor(tool: DeploymentRecord["definition"]["tools"][number]) {
  return { name: tool.name, title: tool.title, description: tool.description, inputSchema: tool.inputSchema, outputSchema: tool.outputSchema,
    annotations: { readOnlyHint: tool.safety.readOnly, destructiveHint: tool.safety.destructive, openWorldHint: tool.safety.openWorld },
    _meta: tool.presentation === undefined ? undefined : { "openai/outputTemplate": WIDGET_RESOURCE_URI } };
}

export function createMcpAdapter(dependencies: McpAdapterDependencies) {
  const run = dependencies.execute ?? executeTool;
  return async (deploymentId: string, request: unknown): Promise<RpcResponse> => {
    const rpc = request as RpcRequest;
    if (rpc === null || typeof rpc !== "object" || typeof rpc.method !== "string") return error(null, "INVALID_REQUEST", "The MCP request is invalid.");
    const loaded = await dependencies.loadDeployment(deploymentId);
    if (loaded === null) return error(rpc.id, "DEPLOYMENT_NOT_FOUND", "The deployment is unavailable.");
    const tools = loaded.deployment.definition.tools.filter((tool) => tool.availability === "enabled" && tool.safety.readOnly && !tool.safety.destructive);
    if (rpc.method === "initialize") return { jsonrpc: "2.0", id: rpc.id ?? null, result: { protocolVersion: "2025-03-26", capabilities: { tools: {}, resources: {} }, serverInfo: { name: "nativara", version: "1" } } };
    if (rpc.method === "tools/list") return { jsonrpc: "2.0", id: rpc.id ?? null, result: { tools: tools.map(toolDescriptor) } };
    if (rpc.method === "resources/list") return { jsonrpc: "2.0", id: rpc.id ?? null, result: { resources: [{ uri: WIDGET_RESOURCE_URI, name: "Nativara forecast widget", mimeType: "text/html", _meta: { "openai/widgetCSP": { connect_domains: [], resource_domains: [] } } }] } };
    if (rpc.method === "resources/read") return { jsonrpc: "2.0", id: rpc.id ?? null, result: { contents: [{ uri: WIDGET_RESOURCE_URI, mimeType: "text/html", text: "<div id=\"root\"></div>" }] } };
    if (rpc.method !== "tools/call" || rpc.params === null || typeof rpc.params !== "object") return error(rpc.id, "METHOD_NOT_FOUND", "The MCP method is not supported.");
    const params = rpc.params as { name?: unknown; arguments?: unknown };
    const tool = tools.find((candidate) => candidate.name === params.name);
    if (tool === undefined) return error(rpc.id, "TOOL_NOT_FOUND", "The requested tool is unavailable.");
    try {
      const result = await run({ deployment: loaded.deployment, catalog: loaded.catalog, toolId: tool.id, input: params.arguments ?? {}, requestId: dependencies.createRequestId?.() ?? "mcp-request" });
      return { jsonrpc: "2.0", id: rpc.id ?? null, result: { content: [{ type: "text", text: `${tool.title} completed.` }], structuredContent: result.output, _meta: tool.presentation === undefined ? {} : { "openai/outputTemplate": WIDGET_RESOURCE_URI } } };
    } catch (caught) {
      const mapped = caught instanceof RuntimeError ? caught : new RuntimeError("UPSTREAM_ERROR", "The tool could not be completed.");
      return error(rpc.id, mapped.code, mapped.message);
    }
  };
}
