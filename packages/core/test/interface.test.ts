import { describe, expect, it } from "vitest";

import {
  AINativeInterfaceSchema,
  StructuredErrorSchema,
  ToolExecutionResultSchema,
  validateAINativeInterface,
} from "../src/index.js";
import { validV1Interface } from "./fixtures/v1-interface.js";

function cloneFixture(): Record<string, unknown> {
  return structuredClone(validV1Interface) as unknown as Record<string, unknown>;
}

describe("AINativeInterfaceSchema", () => {
  it("round-trips a valid v1 interface through JSON and Zod", () => {
    const serialized = JSON.stringify(validV1Interface);
    const parsed = AINativeInterfaceSchema.parse(JSON.parse(serialized));

    expect(parsed).toEqual(validV1Interface);
    expect(JSON.parse(JSON.stringify(parsed))).toEqual(validV1Interface);
  });

  it("rejects invented execution kinds with a stable validation error", () => {
    const candidate = cloneFixture();
    const tools = candidate.tools as Array<Record<string, unknown>>;
    tools[0]!.execution = { kind: "sequential", operations: [] };

    const result = validateAINativeInterface(candidate);

    expect(result).toEqual({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "The AI-native interface could not be validated.",
        details: {
          issues: [
            {
              code: "invalid_union",
              path: ["tools", 0, "execution", "kind"],
              message: 'Invalid input: expected "single" or "parallel"',
            },
          ],
        },
      },
    });
  });

  it("rejects enabled tools that can write sensitive data", () => {
    const candidate = cloneFixture();
    const tools = candidate.tools as Array<Record<string, unknown>>;
    const safety = tools[0]!.safety as Record<string, unknown>;
    safety.readOnly = false;
    safety.sensitivity = "writes_sensitive";

    const result = validateAINativeInterface(candidate);

    expect(result).toMatchObject({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        details: {
          issues: [
            {
              code: "custom",
              path: ["tools", 0, "availability"],
              message: "Enabled tools must be read-only, non-destructive, and must not write sensitive data.",
            },
          ],
        },
      },
    });
  });

  it("rejects malformed parameter mappings", () => {
    const candidate = cloneFixture();
    const tools = candidate.tools as Array<Record<string, unknown>>;
    const execution = tools[0]!.execution as Record<string, unknown>;
    const operation = execution.operation as Record<string, unknown>;
    const mappings = operation.parameterMappings as Array<Record<string, unknown>>;
    mappings[0]!.source = { kind: "input", path: [] };

    const result = validateAINativeInterface(candidate);

    expect(result).toMatchObject({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        details: {
          issues: [
            {
              code: "too_small",
              path: [
                "tools",
                0,
                "execution",
                "operation",
                "parameterMappings",
                0,
                "source",
                "path",
              ],
              message: "A path must contain at least one segment.",
            },
          ],
        },
      },
    });
  });

  it("rejects duplicate tool names", () => {
    const candidate = cloneFixture();
    const tools = candidate.tools as Array<Record<string, unknown>>;
    tools[1]!.name = tools[0]!.name;

    const result = validateAINativeInterface(candidate);

    expect(result).toMatchObject({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        details: {
          issues: [
            {
              code: "custom",
              path: ["tools", 1, "name"],
              message: "Tool names must be unique within an interface.",
            },
          ],
        },
      },
    });
  });
});

describe("execution and error contracts", () => {
  it("accepts a JSON-serializable tool execution result", () => {
    const result = ToolExecutionResultSchema.parse({
      toolId: "current-weather",
      output: { temperature: 21.5 },
    });

    expect(result).toEqual({
      toolId: "current-weather",
      output: { temperature: 21.5 },
    });
  });

  it("rejects stack traces from structured public errors", () => {
    const result = StructuredErrorSchema.safeParse({
      code: "UPSTREAM_ERROR",
      message: "The upstream request failed.",
      stack: "secret internal stack",
    });

    expect(result.success).toBe(false);
  });
});
