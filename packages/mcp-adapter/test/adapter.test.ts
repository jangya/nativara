import { describe, expect, it } from "vitest";
import { createMcpAdapter } from "../src/index.js";
import type { AINativeInterface } from "@ainative/core";

describe("MCP adapter", () => {
  it("lists only enabled read-only tools and returns structured tool output", async () => {
    const definition = {
      schemaVersion: "1" as const, id: "test", revision: 1, system: { id: "weather", name: "Weather", allowedOrigin: "https://example.com" }, resources: [], uiComponents: [], safetyPolicies: [],
      tools: [
        { id: "blocked", name: "blocked", title: "Blocked", description: "Blocked tool", inputSchema: { type: "object" }, outputSchema: { type: "object" }, execution: { kind: "single", operation: { operationKey: "GET /blocked", parameterMappings: [] } }, safety: { readOnly: true, destructive: false, openWorld: false, sensitivity: "none" as const, rationale: "Safe." }, availability: "enabled" as const },
        { id: "forecast", name: "forecast", title: "Forecast", description: "Forecast tool", inputSchema: { type: "object" }, outputSchema: { type: "object" }, execution: { kind: "single", operation: { operationKey: "GET /forecast", parameterMappings: [] } }, safety: { readOnly: true, destructive: false, openWorld: true, sensitivity: "none" as const, rationale: "Safe." }, availability: "enabled" as const }
      ]
    } as unknown as AINativeInterface;
    definition.tools[0]!.availability = "disabled"; definition.tools[0]!.disabledReason = "review";
    const adapter = createMcpAdapter({ loadDeployment: async () => ({ deployment: { deploymentId: "deployment-test-r1", interfaceId: "test", revision: 1, catalogHash: "a".repeat(64), definition, createdAt: "2026-07-19T00:00:00.000Z" }, catalog: { catalogHash: "a".repeat(64), sourceHash: "a".repeat(64), operations: [] } as never }), execute: async () => ({ toolId: definition.tools[1]!.id, output: { forecast: "ok" } }) });
    const listed = await adapter("deployment-test-r1", { id: 1, method: "tools/list" });
    expect((listed.result as { tools: unknown[] }).tools).toHaveLength(1);
    const listedTool = (listed.result as { tools: Array<Record<string, unknown>> }).tools[0];
    expect(((listedTool?._meta as { ui?: { resourceUri?: string } } | undefined)?.ui?.resourceUri)).toBe("ui://nativara/weather.html");
    const resource = await adapter("deployment-test-r1", { id: 3, method: "resources/read", params: { uri: "ui://nativara/weather.html" } });
    const content = (resource.result as { contents: Array<{ mimeType: string; text: string }> }).contents[0];
    expect(content?.mimeType).toBe("text/html;profile=mcp-app");
    expect(content?.text).toContain('id="root"');
    const called = await adapter("deployment-test-r1", { id: 2, method: "tools/call", params: { name: definition.tools[1]!.name, arguments: {} } });
    expect((called.result as { structuredContent: unknown }).structuredContent).toEqual({ forecast: "ok" });
    expect((called.result as { content: Array<{ type: string; text: string }> }).content[0]?.text).toBe('{"forecast":"ok"}');
  });
});
