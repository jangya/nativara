import { readFile } from "node:fs/promises";

import { normalizeOpenApi } from "@ainative/openapi";
import { describe, expect, it } from "vitest";

import {
  AnalyzerError,
  TemplateAnalysisProvider,
  validateProposal,
  type UntrustedInterfaceProposal,
} from "../src/index.js";

const openMeteoFixture = new URL(
  "../../../fixtures/open-meteo/openapi.yml",
  import.meta.url,
);

async function loadCatalog() {
  return normalizeOpenApi(await readFile(openMeteoFixture, "utf8"));
}

async function loadProposal() {
  const catalog = await loadCatalog();
  const proposal = await new TemplateAnalysisProvider().analyze(catalog);
  return { catalog, proposal };
}

function cloneProposal(
  proposal: UntrustedInterfaceProposal,
): UntrustedInterfaceProposal {
  return structuredClone(proposal);
}

describe("TemplateAnalysisProvider", () => {
  it("produces the four versioned Open-Meteo tools with validated bindings", async () => {
    const { catalog, proposal } = await loadProposal();

    const result = validateProposal(catalog, proposal);

    expect(result.template).toEqual({
      id: "open-meteo",
      version: "1",
    });
    expect(result.catalogHash).toBe(catalog.catalogHash);
    expect(result.system.allowedOrigin).toBe("https://api.open-meteo.com");
    expect(result.tools.map(({ name }) => name)).toEqual([
      "get_current_weather",
      "get_daily_forecast",
      "get_hourly_forecast",
      "compare_forecasts",
    ]);
    expect(result.tools.every((tool) => tool.description.length > 0)).toBe(true);
    expect(
      result.tools.every(
        (tool) =>
          tool.availability === "enabled" &&
          tool.safety.readOnly &&
          !tool.safety.destructive &&
          tool.safety.sensitivity === "none",
      ),
    ).toBe(true);
  });

  it("leaves an unrecognized catalog inspectable and reports NO_ANALYSIS_TEMPLATE", async () => {
    const catalog = await loadCatalog();
    const unrecognizedCatalog = {
      ...catalog,
      catalogHash: "0".repeat(64),
    };

    await expect(
      new TemplateAnalysisProvider().analyze(unrecognizedCatalog),
    ).rejects.toEqual(
      expect.objectContaining<Partial<AnalyzerError>>({
        code: "NO_ANALYSIS_TEMPLATE",
        message: "No analysis template supports this operation catalog.",
      }),
    );
    expect(unrecognizedCatalog.operations).toEqual(catalog.operations);
  });
});

describe("validateProposal", () => {
  it("rejects a hallucinated operation", async () => {
    const { catalog, proposal } = await loadProposal();
    const candidate = cloneProposal(proposal);
    const firstTool = candidate.tools[0]!;
    if (firstTool.execution.kind !== "single") {
      throw new Error("Expected the current-weather tool to be a single operation.");
    }
    firstTool.execution.operation.operationKey = "GET /invented";

    expect(() => validateProposal(catalog, candidate)).toThrowError(
      expect.objectContaining({ code: "UNKNOWN_OPERATION" }),
    );
  });

  it("rejects hallucinated parameters", async () => {
    const { catalog, proposal } = await loadProposal();
    const candidate = cloneProposal(proposal);
    const firstTool = candidate.tools[0]!;
    if (firstTool.execution.kind !== "single") {
      throw new Error("Expected the current-weather tool to be a single operation.");
    }
    firstTool.execution.operation.parameterMappings[0]!.parameterName =
      "invented";

    expect(() => validateProposal(catalog, candidate)).toThrowError(
      expect.objectContaining({ code: "UNKNOWN_PARAMETER" }),
    );
  });

  it("rejects hallucinated response fields", async () => {
    const { catalog, proposal } = await loadProposal();
    const candidate = cloneProposal(proposal);
    const firstTool = candidate.tools[0]!;
    if (firstTool.execution.kind !== "single") {
      throw new Error("Expected the current-weather tool to be a single operation.");
    }
    firstTool.execution.operation.responseProjection![0]!.sourcePath = [
      "invented",
    ];

    expect(() => validateProposal(catalog, candidate)).toThrowError(
      expect.objectContaining({ code: "UNKNOWN_RESPONSE_FIELD" }),
    );
  });

  it("rejects authentication added by an untrusted provider", async () => {
    const { catalog, proposal } = await loadProposal();
    const candidate = structuredClone(proposal) as unknown as Record<
      string,
      unknown
    >;
    candidate.authentication = { bearerToken: "do-not-trust" };

    expect(() => validateProposal(catalog, candidate)).toThrowError(
      expect.objectContaining({ code: "INVALID_ANALYSIS_PROPOSAL" }),
    );
  });

  it("rejects unsafe enablement even when the provider labels it safe", async () => {
    const { catalog, proposal } = await loadProposal();
    const unsafeCatalog = structuredClone(catalog);
    unsafeCatalog.operations[0]!.httpEffect = {
      readOnlyCandidate: false,
      mutating: true,
      destructive: true,
    };

    expect(() => validateProposal(unsafeCatalog, proposal)).toThrowError(
      expect.objectContaining({ code: "UNSAFE_ENABLEMENT" }),
    );
  });
});
