import { readFile } from "node:fs/promises";

import { TemplateAnalysisProvider, validateProposal } from "@ainative/analyzer";
import { MemoryReviewStore, ReviewRepository } from "@ainative/db";
import { normalizeOpenApi } from "@ainative/openapi";
import { expect, it } from "vitest";

import { executeTool } from "../src/index.js";

const openMeteoFixture = new URL(
  "../../../fixtures/open-meteo/openapi.yml",
  import.meta.url,
);

it("ingests, analyzes, reviews, publishes, and invokes the pinned Open-Meteo interface", async () => {
  let sequence = 0;
  const repository = new ReviewRepository(new MemoryReviewStore(), {
    createId: (prefix) => `${prefix}-${++sequence}`,
    now: () => "2026-07-19T00:00:00.000Z",
  });
  const sourceText = await readFile(openMeteoFixture, "utf8");
  const catalog = normalizeOpenApi(sourceText);
  const source = await repository.ingestSource(catalog);
  const analyzing = await repository.startAnalysis(source.id);
  const candidate = await new TemplateAnalysisProvider().analyze(source.catalog);
  const proposal = validateProposal(source.catalog, candidate);
  const ready = await repository.completeAnalysis(
    analyzing.interfaceId,
    analyzing.revision,
    proposal,
  );
  const reviewed = await repository.editTool(
    ready.interfaceId,
    "current-weather",
    { title: "Current conditions" },
  );
  const deployment = await repository.publish(
    reviewed.interfaceId,
    reviewed.revision,
  );

  expect(
    deployment.definition.tools.every(
      (tool) =>
        tool.availability !== "enabled" ||
        (tool.safety.readOnly && !tool.safety.destructive),
    ),
  ).toBe(true);

  const result = await executeTool({
    deployment,
    catalog,
    toolId: "current-weather",
    input: {
      latitude: 20.3,
      longitude: 85.8,
      temperatureUnit: "celsius",
      windSpeedUnit: "kmh",
    },
    requestId: "checkpoint-b-request",
    resolveAddress: async () => [
      { address: "93.184.216.34", family: 4 },
    ],
    transport: async () => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: new TextEncoder().encode(
        JSON.stringify({
          latitude: 20.3,
          longitude: 85.8,
          current_weather: {
            time: "2026-07-19T09:00",
            temperature: 29.4,
            wind_speed: 8.1,
            wind_direction: 180,
            weather_code: 1,
          },
        }),
      ),
    }),
  });

  expect(result).toEqual({
    toolId: "current-weather",
    output: {
      currentWeather: {
        time: "2026-07-19T09:00",
        temperature: 29.4,
        wind_speed: 8.1,
        wind_direction: 180,
        weather_code: 1,
      },
      latitude: 20.3,
      longitude: 85.8,
    },
  });
});
