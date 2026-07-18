import type { AINativeInterface } from "../../src/index.js";

export const validV1Interface = {
  schemaVersion: "1",
  id: "open-meteo",
  revision: 1,
  system: {
    id: "open-meteo-api",
    name: "Open-Meteo",
    allowedOrigin: "https://api.open-meteo.com",
  },
  tools: [
    {
      id: "current-weather",
      name: "get_current_weather",
      title: "Get current weather",
      description: "Get current weather conditions for a location.",
      inputSchema: {
        type: "object",
        properties: {
          latitude: { type: "number" },
          longitude: { type: "number" },
        },
        required: ["latitude", "longitude"],
        additionalProperties: false,
      },
      outputSchema: {
        type: "object",
        properties: {
          temperature: { type: "number" },
        },
        required: ["temperature"],
        additionalProperties: false,
      },
      execution: {
        kind: "single",
        operation: {
          operationKey: "GET /v1/forecast",
          parameterMappings: [
            {
              parameterName: "latitude",
              source: { kind: "input", path: ["latitude"] },
            },
            {
              parameterName: "longitude",
              source: { kind: "input", path: ["longitude"] },
            },
            {
              parameterName: "current",
              source: { kind: "literal", value: "temperature_2m" },
            },
          ],
          responseProjection: [
            {
              sourcePath: ["current", "temperature_2m"],
              targetPath: ["temperature"],
            },
          ],
        },
      },
      safety: {
        readOnly: true,
        destructive: false,
        openWorld: true,
        sensitivity: "none",
        rationale: "Reads public forecast data without changing upstream state.",
      },
      availability: "enabled",
      presentation: {
        kind: "summary",
        componentId: "summary-card",
        mapping: {
          fields: [{ label: "Temperature", path: ["temperature"] }],
        },
      },
    },
    {
      id: "compare-forecast",
      name: "compare_forecasts",
      title: "Compare forecasts",
      description: "Compare forecasts for two locations.",
      inputSchema: { type: "object" },
      outputSchema: { type: "object" },
      execution: {
        kind: "parallel",
        operations: [
          {
            operationKey: "GET /v1/forecast",
            parameterMappings: [
              {
                parameterName: "latitude",
                source: { kind: "input", path: ["first", "latitude"] },
              },
            ],
          },
          {
            operationKey: "GET /v1/forecast",
            parameterMappings: [
              {
                parameterName: "latitude",
                source: { kind: "input", path: ["second", "latitude"] },
              },
            ],
          },
        ],
        maxConcurrency: 2,
      },
      safety: {
        readOnly: true,
        destructive: false,
        openWorld: true,
        sensitivity: "none",
        rationale: "Runs only bounded public forecast reads.",
      },
      availability: "enabled",
      presentation: {
        kind: "chart",
        componentId: "time-series-chart",
        mapping: {
          x: ["time"],
          series: [{ label: "Temperature", path: ["temperature"] }],
        },
      },
    },
  ],
  resources: [
    {
      id: "weather-units",
      name: "Weather units",
      description: "Display labels for forecast units.",
      mimeType: "application/json",
      content: { temperature: "°C" },
    },
  ],
  uiComponents: [
    {
      id: "summary-card",
      kind: "summary",
      name: "Summary card",
      description: "Displays a compact set of labeled values.",
    },
    {
      id: "time-series-chart",
      kind: "chart",
      name: "Time-series chart",
      description: "Displays one or more series over time.",
    },
  ],
  safetyPolicies: [
    {
      id: "read-only-publication",
      name: "Read-only publication",
      description: "Only non-destructive read-only tools may be enabled.",
      rules: [
        { kind: "require_read_only" },
        { kind: "forbid_destructive" },
        { kind: "forbid_sensitivity", sensitivity: "writes_sensitive" },
      ],
    },
  ],
} satisfies AINativeInterface;
